import { PermissionFlagsBits as P } from 'discord.js';
import { adminCommands } from './definitions.js';
import { setup } from './setup.js';
import { button,row } from '../components/buttons.js';
import { inspect } from '../permissions.js';
import { audit } from '../audit.js';
import { locale } from '../../locales/index.js';
import { isGenuine } from '../../verification/challenge.js';

export async function runCommand(i,s) {
  const name = i.commandName, opts = i.options, guild = i.guildId, user = i.user.id;
  if (adminCommands.has(name) && !i.memberPermissions?.has(P.Administrator)) return locale().admin;
  if (name === 'ping') return `Pong · gateway heartbeat ${i.client.ws.ping} ms`;
  if (name === 'diagnose') {
    const [db, cache] = await Promise.allSettled([Promise.resolve().then(()=>s.store.settings(guild)),s.cacheHealth()]);
    const lines = ['SQLite: ' + (db.status === 'fulfilled' ? 'OK' : 'unavailable'),
      'Challenge store (' + s.cacheName + '): ' + (cache.status === 'fulfilled' ? 'OK' : 'unavailable')];
    if (!db.value?.channel_id) return lines.concat('Panel configuration unavailable. Check storage and /setup.').join('\n');
    const checks = await inspect(i.guild,db.value);
    const msg = checks.panel && await checks.channel.messages.fetch(db.value.panel_id).catch(()=>null);
    return lines.concat('Verified role and hierarchy: ' + (checks.role ? 'OK':'check permissions'),
      'Verification channel: ' + (checks.panel ? 'OK':'check permissions'),
      'Stored panel message: ' + (msg?.author?.id === i.client.user.id ? 'OK':'missing or inaccessible'),
      'Staff log channel: ' + (checks.log ? 'OK':'check permissions')).join('\n');
  }
  if (name === 'setup') {
    const result = await setup(i,s.store);
    if (result.startsWith('Panel published')) await audit(i.guild,s,'panel_configured',true);
    return result;
  }
  const settings = await s.store.settings(guild), t = locale(settings?.language);
  if (name === 'check') return isGenuine(opts.getString('link',true),guild,settings) ? t.genuine : t.fake;
  if (name === 'privacy') {
    const action = opts.getSubcommand();
    if (action === 'info') return t.privacy;
    if (action === 'delete') return {content:t.deletion,components:[row(button('nb:delete:' + user,t.confirm,4))]};
    return s.store.member(guild,user,async tx => {
      const grant = await tx.grant(), appeal = await tx.appealDate(), data = await s.challenges.view(guild,user);
      return [t.data,`Discord ID: ${user}`,`Server ID: ${guild}`,
        `${t.grant}: ${grant ? grant.role_id + ' · ' + (grant.completed ? t.complete : t.pending) : t.none}`,
        `${t.request}: ${appeal?.toISOString() ?? t.none}`,`${t.ttl}: ${data.challengeSeconds}`,
        `${t.tries}: ${data.remaining}`,`${t.starts}: ${data.starts}`,`${t.reset}: ${data.rateSeconds}`].join('\n');
    });
  }
  if (!settings?.channel_id) return t.noSetup;
  if (name === 'security') {
    const args = [opts.getInteger('minimum_days'),opts.getInteger('raid_threshold'),opts.getBoolean('lockdown'),opts.getBoolean('dry_run')];
    const updated = args.some(v=>v!==null);
    const p = updated ? await s.store.policy(guild,...args) : settings;
    if (updated) await audit(i.guild,s,'policy_updated',true);
    return `Minimum account age: ${p.min_days} days\nRaid threshold: ${p.raid_threshold} joins/minute\nManual lockdown: ${p.lockdown}\nRaid pause active: ${await s.challenges.raid(guild)}\nDry run: ${p.dry_run}`;
  }
  if (name === 'appeals') {
    if (opts.getSubcommand() === 'resolve') {
      const closed = await s.store.resolve(guild,opts.getUser('member',true).id);
      if (closed) await audit(i.guild,s,'review_closed');
      return closed ? 'Review request closed.' : 'No open request for this member.';
    }
    const rows = await s.store.appeals(guild);
    return rows.map(r => `<@${r.user_id}> · <t:${Math.floor(r.created_at.getTime()/1000)}:R>`).join('\n') || 'No open review requests.';
  }
  return t.error;
}

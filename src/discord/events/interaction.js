import { MessageFlags } from 'discord.js';
import { runCommand } from '../commands/run.js';
import { answerModal, answerRow, button, row } from '../components/buttons.js';
import { assignable } from '../permissions.js';
import { audit } from '../audit.js';
import { locale } from '../../locales/index.js';
import { decide } from '../../verification/flow.js';
import { policyReason } from '../../security/policy.js';
import { captchaPng } from '../../verification/image.js';

const privateReply = { flags:MessageFlags.Ephemeral };
const entry = /^nb:enter:(\d+):([a-f0-9-]{36}):(en|es)$/;
const submission = /^nb:submit:(\d+):([a-f0-9-]{36})$/;

async function verification(i,s,input) {
  const guild = i.guildId, user = i.user.id, events = new Set();
  input = {...input,guild,user,createdAt:i.user.createdTimestamp};
  let t = locale(), days = 0;
  let result = await s.store.member(guild,user,async tx => {
    t = locale(tx.settings?.language);
    days = tx.settings?.min_days;
    return decide(input,{
      ...tx,challenges:s.challenges,hasRole:role=>i.member.roles.cache.has(role),
      pending:async () => (await tx.grant())?.completed === false,
      audit:reason=>events.add(reason)
    });
  });
  if (result === 'pending') {
    result = await s.store.member(guild,user,async tx => {
      const settings = tx.settings;
      if (settings?.panel_id !== input.panel) return 'stale';
      days = settings.min_days;
      const reason = policyReason(settings,input.createdAt,await s.challenges.raid(guild));
      if (reason && !settings.dry_run) { events.add('blocked_' + reason); return reason; }
      const grant = await tx.grant();
      if (grant?.role_id !== settings.role_id) return 'expired';
      if (grant.completed) return 'already';
      try {
        const [role,me,channels] = await Promise.all([i.guild.roles.fetch(settings.role_id,{force:true}),
          i.guild.members.fetchMe({force:true}),i.guild.channels.fetch()]);
        if (!assignable(role,me,channels)) return 'role';
        await i.member.roles.add(role,'NoBots verification');
      } catch { return 'role'; }
      await tx.complete();
      return 'done';
    });
  }
  if (typeof result === 'string' && ['rate','done','role','exhausted'].includes(result)) events.add(result);
  for (const event of events) await audit(i.guild,s,event).catch(()=>console.error('Verification audit unavailable.'));
  if (typeof result === 'object') {
    const {challenge,mode} = result;
    const language = t === locale('es') ? 'es' : 'en';
    return {content:mode === 'text' ? t.sum(...challenge.operands) : t.image,
      components:[answerRow(input.panel,challenge.id,t,language)],
      files:mode === 'image' ? [{attachment:captchaPng(challenge.answer),name:'challenge.png',description:t.image}] : []};
  }
  const content = result === 'age' ? t.age(days) : t[result];
  if (['wrong1','wrong2'].includes(result)) {
    return {content,components:[answerRow(input.panel,input.id,t,t === locale('es') ? 'es':'en')]};
  }
  const review = ['age','raid','lockdown','role','exhausted','rate'].includes(result);
  return {content,components:review ? [row(button('nb:appeal:' + input.panel,t.appeal,2))] : []};
}

export async function onInteraction(i,s) {
  if (!i.inCachedGuild()) return;
  const id = i.customId ?? '';
  if (!i.isChatInputCommand() && !id.startsWith('nb:') && id !== 'nobots:verify') return;
  try {
    const open = i.isButton() && entry.exec(id);
    if (open) {
      await i.showModal(answerModal(open[1],open[2],locale(open[3])));
      return;
    }
    await i.deferReply(privateReply);
    let response;
    if (i.isChatInputCommand()) response = await runCommand(i,s);
    else if (i.isButton() && ['nb:image','nb:text'].includes(id)) {
      response = await verification(i,s,{panel:i.message.id,mode:id.slice(3)});
    } else if (i.isModalSubmit() && submission.test(id)) {
      const [,panel,challenge] = submission.exec(id);
      response = await verification(i,s,{panel,id:challenge,answer:i.fields.getTextInputValue('answer')});
    } else if (i.isButton() && id === 'nb:delete:' + i.user.id) {
      response = await s.store.member(i.guildId,i.user.id,async tx => {
        await tx.forget();
        await s.challenges.forget(i.guildId,i.user.id);
        return locale(tx.settings?.language).deleted;
      });
    } else if (i.isButton() && /^nb:appeal:\d+$/.test(id)) {
      const review = await s.store.member(i.guildId,i.user.id,async tx => {
        const t = locale(tx.settings?.language);
        if (tx.settings?.panel_id !== id.split(':')[2]) return {message:t.stale};
        return {fresh:await tx.appeal(),message:t.review};
      });
      if (review.fresh) await audit(i.guild,s,'review_requested');
      response = review.message;
    } else response = locale().stale;
    const body = typeof response === 'string' ? {content:response} : response;
    await i.editReply({...body,allowedMentions:{parse:[]}});
  } catch {
    console.error('Interaction failed.');
    const content = locale(i.locale?.startsWith('es') ? 'es':'en').error;
    if (i.deferred || i.replied) await i.editReply({content,components:[]}).catch(()=>{});
    else await i.reply({...privateReply,content}).catch(()=>{});
  }
}

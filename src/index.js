import { Client, Events, GatewayIntentBits } from 'discord.js';
import { required } from './config/env.js';
import { openStore } from './storage/sqlite.js';
import { sqliteChallenges } from './storage/attempts.js';
import { challenges } from './storage/redis.js';
import { onInteraction } from './discord/events/interaction.js';
import { audit } from './discord/audit.js';
import { startHealth } from './health.js';

const token = required('DISCORD_TOKEN');
const store = openStore();
const redis = process.env.REDIS_URL ? (await import('redis')).createClient({
  url:process.env.REDIS_URL,disableOfflineQueue:true
}) : null;
const client = new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
const attempts = redis ? challenges(redis) : sqliteChallenges(store.db);
const services = {store,challenges:attempts,cacheName:redis?'Redis':'SQLite',
  cacheHealth:async()=>redis ? redis.ping() : store.ping()};
const shard = client.shard?.ids[0] ?? 0;
const healthPort = Number(process.env.HEALTH_BASE_PORT || 9080) + shard;
const health = startHealth(healthPort,async () => {
  if (!client.isReady() || !store.ping() || (redis && !redis.isReady)) return false;
  await services.cacheHealth();
  return true;
});
let pruning;
const report = label => () => console.error(label);
redis?.on('error',report('Redis connection unavailable.'));
client.on(Events.Error,report('Discord client error.'));
client.on(Events.InteractionCreate,i=>onInteraction(i,services));
client.on(Events.GuildMemberAdd,member=>{
  (async () => {
    const settings = await store.settings(member.guild.id);
    if (settings && await attempts.joined(member.guild.id,settings.raid_threshold)) {
      await audit(member.guild,services,settings.dry_run ? 'preview_join_surge':'join_surge',true);
    }
  })().catch(report('Join monitoring unavailable.'));
});
client.on(Events.GuildMemberRemove,member=>{
  store.member(member.guild.id,member.id,async tx=>{
    await tx.forget();
    await attempts.forget(member.guild.id,member.id);
  }).catch(report('Member cleanup unavailable.'));
});
client.on(Events.GuildDelete,guild=>{
  store.forgetGuild(guild.id).catch(report('Guild cleanup unavailable.'));
});
client.once(Events.ClientReady,()=>console.log(`NoBots shard ${shard} ready.`));

async function close() {
  clearInterval(pruning);
  health.close();
  await client.destroy();
  if (redis?.isOpen) redis.destroy();
  store.close();
}
try {
  if (shard === 0) {
    await store.prune();
    pruning = setInterval(()=>Promise.resolve().then(()=>store.prune()).catch(report('Retention cleanup failed.')),60000).unref();
  }
  await redis?.connect();
  await client.login(token);
  process.once('SIGINT',close);
  process.once('SIGTERM',close);
} catch {
  console.error('Startup failed. Check configuration and service access.');
  await close();
  process.exitCode=1;
}

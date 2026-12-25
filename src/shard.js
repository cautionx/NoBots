import { ShardingManager } from 'discord.js';
import { fileURLToPath } from 'node:url';
import { required } from './config/env.js';

const count = process.env.SHARD_COUNT || 'auto';
if (count !== 'auto' && !/^[1-9]\d*$/.test(count)) throw new Error('Invalid SHARD_COUNT');
const manager = new ShardingManager(fileURLToPath(new URL('./index.js',import.meta.url)),{
  token:required('DISCORD_TOKEN'),totalShards:count === 'auto' ? count : Number(count),respawn:true
});
manager.on('shardCreate',shard=>{
  shard.on('error',()=>console.error(`Shard ${shard.id} reported an error.`));
});
await manager.spawn();

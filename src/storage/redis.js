import { memberKeys } from '../verification/challenge.js';

const startScript = `
  local member = tonumber(redis.call('GET',KEYS[2]) or 0)
  local guild = tonumber(redis.call('GET',KEYS[3]) or 0)
  if member >= 5 or guild >= 120 then return 'rate' end
  for i=2,3 do
    if redis.call('INCR',KEYS[i]) == 1 then redis.call('EXPIRE',KEYS[i],60) end
  end
  redis.call('HSET',KEYS[1],'panel',ARGV[1],'id',ARGV[2],'answer',ARGV[3],'tries',3)
  redis.call('EXPIRE',KEYS[1],120)
  return 'started'
`;
const answerScript = `
  if redis.call('HGET',KEYS[1],'panel') ~= ARGV[1] or redis.call('HGET',KEYS[1],'id') ~= ARGV[2] then
    return 'expired'
  end
  if redis.call('HGET',KEYS[1],'answer') == ARGV[3] then
    redis.call('DEL',KEYS[1])
    return 'correct'
  end
  local left = redis.call('HINCRBY',KEYS[1],'tries',-1)
  if left == 0 then redis.call('DEL',KEYS[1]) return 'exhausted' end
  return 'wrong' .. left
`;
const joinScript = `
  local hits = redis.call('INCR',KEYS[1])
  if hits == 1 then redis.call('EXPIRE',KEYS[1],60) end
  if hits >= tonumber(ARGV[1]) then
    local fresh = redis.call('EXISTS',KEYS[2]) == 0
    redis.call('SET',KEYS[2],'1','EX',300)
    if fresh then return 1 end
  end
  return 0
`;
export function challenges(redis) {
  return {
    start(guild, user, panel, challenge) {
      const keys = memberKeys(guild, user);
      return redis.eval(startScript, { keys: [keys.challenge, keys.starts, `nobots:{${guild}}:starts`],
        arguments: [panel, challenge.id, challenge.answer] });
    },
    async check(guild, user, panel, id, answer, onCorrect) {
      const status = await redis.eval(answerScript, { keys: [memberKeys(guild,user).challenge], arguments: [panel,id,answer.trim()] });
      if (status === 'correct') onCorrect();
      return status;
    },
    joined(guild, threshold) {
      return redis.eval(joinScript, { keys: [`nobots:{${guild}}:joins`, `nobots:{${guild}}:raid`],
        arguments: [String(threshold)] });
    },
    async raid(guild) { return (await redis.exists(`nobots:{${guild}}:raid`)) > 0; },
    async view(guild, user) {
      const { challenge, starts } = memberKeys(guild,user);
      const [seconds, remaining, count, rateSeconds] = await Promise.all([redis.ttl(challenge),
        redis.hGet(challenge,'tries'), redis.get(starts), redis.ttl(starts)]);
      return { challengeSeconds: Math.max(0, seconds), remaining: Number(remaining), starts: Number(count),
        rateSeconds: Math.max(0, rateSeconds) };
    },
    forget(guild, user) { return redis.del(memberKeys(guild,user).challenge); }
  };
}

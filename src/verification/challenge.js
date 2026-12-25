import { randomInt, randomUUID } from 'node:crypto';

export const alphabet = '23456789';
export function createChallenge(mode) {
  if (mode === 'text') {
    const left = randomInt(1, 10);
    const right = randomInt(1, 10);
    return { id: randomUUID(), answer: String(left + right), operands: [left, right] };
  }
  const answer = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return { id: randomUUID(), answer };
}
export function memberKeys(guild, user) {
  const prefix = `nobots:{${guild}}:member:${user}`;
  return { challenge: prefix + ':challenge', starts: prefix + ':starts' };
}
export function isGenuine(link, guild, settings) {
  const match = /^https:\/\/(?:(?:canary|ptb)\.)?discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)\/?$/.exec(link.trim());
  return Boolean(match && settings && match[1] === guild &&
    match[2] === settings.channel_id && match[3] === settings.panel_id);
}

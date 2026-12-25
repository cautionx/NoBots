import { createChallenge } from './challenge.js';
import { policyReason } from '../security/policy.js';

// The caller holds the guild settings and member transaction locks for each phase.
export async function decide(input, services) {
  const { settings, challenges, hasRole, pending, remember, audit } = services;
  const { guild, user, panel, mode, id, answer, createdAt } = input;
  if (!settings?.channel_id || settings.panel_id !== panel) return 'stale';
  const reason = policyReason(settings, createdAt, await challenges.raid(guild));
  if (reason) {
    await audit((settings.dry_run ? 'preview_' : 'blocked_') + reason);
    if (!settings.dry_run) return reason;
  }
  if (await pending()) return 'pending';
  if (await hasRole(settings.role_id)) return 'already';
  if (mode) {
    const challenge = createChallenge(mode);
    const status = await challenges.start(guild,user,panel,challenge);
    return status === 'started' ? { challenge, mode } : status;
  }
  const result = await challenges.check(guild,user,panel,id,answer,()=>remember(settings.role_id));
  if (result !== 'correct') return result;
  return 'pending';
}

export function policyReason(settings, createdAt, raid, now = Date.now()) {
  if (settings.lockdown) return 'lockdown';
  if (raid) return 'raid';
  if (now - createdAt < settings.min_days * 86400000) return 'age';
  return null;
}

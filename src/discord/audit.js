// Store anonymous daily counts and post the first occurrence per reason per day.
export async function audit(guild, services, event, alwaysNotify=false) {
  const first = await services.store.audit(guild.id,event);
  if (!first && !alwaysNotify) return;
  const settings = await services.store.settings(guild.id);
  const log = settings?.log_id && await guild.channels.fetch(settings.log_id).catch(() => null);
  if (log?.isTextBased()) await log.send({content:'NoBots audit · ' + event.replaceAll('_',' '),
    allowedMentions:{parse:[]}}).catch(() => console.error('Could not post staff audit notification.'));
}

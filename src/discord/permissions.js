import { PermissionFlagsBits as P } from 'discord.js';

// Allow ordinary participation permissions only. Newly introduced permissions require review.
const allowed = ['ViewChannel','ReadMessageHistory','SendMessages','SendMessagesInThreads','AddReactions',
  'EmbedLinks','AttachFiles','UseExternalEmojis','UseExternalStickers','Connect','Speak','Stream','UseVAD',
  'ChangeNickname','UseApplicationCommands','UseSoundboard','UseExternalSounds','CreatePublicThreads',
  'CreatePrivateThreads','SendVoiceMessages','SendPolls','UseEmbeddedActivities','UseExternalApps']
  .reduce((mask,name) => mask | (P[name] ?? 0n),0n);

export function assignable(role, me, channels) {
  if (!role || role.id === me.guild.id || role.managed || !role.editable ||
      !me.permissions.has(P.ManageRoles) || (role.permissions.bitfield & ~allowed) !== 0n) return false;
  return !channels.some(channel => {
    const overwrite = channel?.permissionOverwrites?.cache.get(role.id);
    return overwrite && (overwrite.allow.bitfield & ~allowed) !== 0n;
  });
}
export function canPost(channel, me, extra = []) {
  return Boolean(channel?.isTextBased() && channel.permissionsFor(me)?.has([P.ViewChannel,P.SendMessages,...extra]));
}
export async function inspect(guild, settings) {
  const [me,channels,role] = await Promise.all([guild.members.fetchMe({force:true}),guild.channels.fetch(),
    guild.roles.fetch(settings.role_id,{force:true})]);
  const channel = channels.get(settings.channel_id), log = channels.get(settings.log_id);
  return { role:assignable(role,me,channels), panel:canPost(channel,me,[P.ReadMessageHistory,P.AttachFiles]),
    log:canPost(log,me), channel };
}

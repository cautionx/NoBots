import { PermissionFlagsBits as P } from 'discord.js';
import { assignable, canPost } from '../permissions.js';
import { panelPayload } from '../components/buttons.js';
import { locale } from '../../locales/index.js';

export async function setup(i, store) {
  const channel = i.options.getChannel('channel',true), log = i.options.getChannel('log',true);
  const role = i.options.getRole('role',true), language = i.options.getString('language',true);
  const [me,channels] = await Promise.all([i.guild.members.fetchMe({force:true}),i.guild.channels.fetch()]);
  if (!assignable(role,me,channels)) return 'Choose a non-staff role below my highest role. Check its channel overrides and my Manage Roles permission.';
  if (!canPost(channel,me,[P.AttachFiles,P.ReadMessageHistory]) || !canPost(log,me)) {
    return 'Check View Channel and Send Messages in both channels, plus Attach Files and Read Message History in the verification channel.';
  }
  if (channel.id === log.id) return 'Choose a separate staff log channel.';
  const message = await channel.send(panelPayload(locale(language)));
  try {
    await store.configure(i.guildId,message.id,channel.id,role.id,log.id,language);
  } catch (error) {
    await message.delete().catch(() => {});
    throw error;
  }
  return `Panel published in <#${channel.id}>. Use /security to inspect or change enforcement.`;
}

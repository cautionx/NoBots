import { REST, Routes } from 'discord.js';
import { commands } from './discord/commands/definitions.js';
import { required } from './config/env.js';

const app = required('DISCORD_APPLICATION_ID'), guild = process.env.DISCORD_TEST_GUILD_ID?.trim();
const route = guild ? Routes.applicationGuildCommands(app,guild) : Routes.applicationCommands(app);
const rest = new REST().setToken(required('DISCORD_TOKEN'));
for (const command of commands) {
  const body = {...command};
  if (guild) {
    delete body.contexts;
    delete body.integration_types;
  }
  await rest.post(route,{body});
}
console.log(`Registered ${commands.length} commands.`);

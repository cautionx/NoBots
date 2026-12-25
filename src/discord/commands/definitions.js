import { ApplicationCommandOptionType as O, ChannelType, PermissionFlagsBits as P } from 'discord.js';

const field = (type,name,description,extra={}) => ({type,name,description,...extra});
const channel = (name,description) => field(O.Channel,name,description,{channel_types:[ChannelType.GuildText],required:true});
const sub = (name,description,options=[]) => field(O.Subcommand,name,description,{options});
const admin = {default_member_permissions:String(P.Administrator)};
export const commands = [
  {name:'ping',description:'Check the bot heartbeat'},
  {name:'setup',description:'Publish a verification panel',...admin,options:[
    channel('channel','Verification channel'),field(O.Role,'role','Verified member role',{required:true}),
    channel('log','Staff audit channel'),field(O.String,'language','Member-facing language',{required:true,
      choices:[{name:'English',value:'en'},{name:'Español',value:'es'}]})]},
  {name:'security',description:'View or change the security policy',...admin,options:[
    field(O.Integer,'minimum_days','Minimum Discord account age in days',{min_value:0,max_value:365}),
    field(O.Integer,'raid_threshold','Joins in one minute that trigger a five-minute pause',{min_value:2,max_value:500}),
    field(O.Boolean,'lockdown','Pause verification manually'),field(O.Boolean,'dry_run','Preview policy blocks without enforcing them')]},
  {name:'diagnose',description:'Check Discord permissions, panel and verification storage',...admin},
  {name:'check',description:'Check that a panel link belongs to this server',options:[
    field(O.String,'link','Discord message link',{required:true,max_length:200})]},
  {name:'privacy',description:'Manage your own data in this server',options:[
    sub('info','Read the privacy notice'),sub('view','View your records'),sub('delete','Delete your records')]},
  {name:'appeals',description:'Review verification appeals',...admin,options:[
    sub('list','View the oldest open requests'),sub('resolve','Close a reviewed request',[
      field(O.User,'member','Member whose request was reviewed',{required:true})])]}
].map(command => ({...command,contexts:[0],integration_types:[0]}));
export const adminCommands = new Set(commands.filter(c => c.default_member_permissions).map(c=>c.name));

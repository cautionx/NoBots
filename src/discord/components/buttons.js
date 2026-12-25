import { MessageFlags } from 'discord.js';

export function row(...buttons) { return { type: 1, components: buttons }; }
export function button(id,label,style=1) { return { type:2, style, custom_id:id, label }; }
export function panelPayload(t) {
  return { flags: MessageFlags.IsComponentsV2, components: [{
    type:17, accent_color:0xEF3340, components:[
      {type:10,content:`## ${t.title}\n${t.intro}`},
      row(button('nb:image',t.verify),button('nb:text',t.text,2))
    ]
  }] };
}
export function answerRow(panel,id,t,language) {
  return row(button(`nb:enter:${panel}:${id}:${language}`,t.enter));
}
export function answerModal(panel,id,t) {
  return { custom_id:`nb:submit:${panel}:${id}`,title:t.enter,components:[
    {type:18,label:t.answer,component:{type:4,custom_id:'answer',style:1,min_length:1,max_length:32,required:true}}
  ] };
}

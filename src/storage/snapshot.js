import { DatabaseSync } from 'node:sqlite';
import { closeSync,existsSync,mkdirSync,openSync,unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { openStore,transaction } from './sqlite.js';

// Rebuild a minimal snapshot so private rows never enter the archive or its WAL.
export function copyConfiguration(source,destination) {
  if (!existsSync(source)) throw new Error('Source database does not exist.');
  mkdirSync(dirname(destination),{recursive:true,mode:0o700});
  closeSync(openSync(destination,'wx',0o600));
  let input,output,finished=false;
  try {
    input=new DatabaseSync(source,{readOnly:true});
    input.exec('BEGIN');
    if (input.prepare('PRAGMA user_version').get().user_version!==1 ||
        input.prepare('PRAGMA quick_check').get().quick_check!=='ok') throw new Error('Invalid NoBots database.');
    output=openStore(destination);
    const count=transaction(output.db,()=>{
      const settings=input.prepare('SELECT guild_id,panel_id,channel_id,role_id,log_id,language,min_days,raid_threshold,lockdown,dry_run FROM verification_settings');
      const put=output.db.prepare('INSERT INTO verification_settings VALUES(?,?,?,?,?,?,?,?,?,?)');
      let guilds=0;
      for (const row of settings.iterate()) {
        put.run(...Object.values(row));
        guilds++;
      }
      const audit=output.db.prepare('INSERT INTO verification_audit VALUES(?,?,?,?)');
      for (const row of input.prepare('SELECT guild_id,day,event,hits FROM verification_audit').iterate()) audit.run(...Object.values(row));
      return guilds;
    });
    input.exec('COMMIT');
    finished=true;
    return count;
  } finally {
    output?.close();
    input?.close();
    if (!finished) unlinkSync(destination);
  }
}

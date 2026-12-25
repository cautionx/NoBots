import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { databasePath } from '../src/storage/sqlite.js';
import { copyConfiguration } from '../src/storage/snapshot.js';

const [action,archive,target]=process.argv.slice(2);
try {
  let source,destination;
  if (action==='backup') {
    source=databasePath();
    destination=join(process.env.BACKUP_DIR || 'backups',Date.now()+'-'+randomUUID()+'.sqlite');
  } else if (action==='restore' && archive && target) {
    source=archive;
    destination=target;
  } else throw new Error('Usage: npm run backup or npm run restore:test -- archive.sqlite new-file.sqlite');
  const guilds=copyConfiguration(source,destination);
  console.log(`${action} complete. ${guilds} server configurations in ${destination}`);
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}

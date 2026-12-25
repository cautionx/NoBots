import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

export function databasePath() {
  const root = process.env.LOCALAPPDATA || process.env.XDG_DATA_HOME || join(homedir(),'.local','share');
  return process.env.SQLITE_PATH || join(root,'NoBots','nobots.sqlite');
}
export function transaction(db,work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
export function openStore(file=databasePath()) {
  if (file !== ':memory:') mkdirSync(dirname(file),{recursive:true,mode:0o700});
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON');
    transaction(db,()=>{
      const version=db.prepare('PRAGMA user_version').get().user_version;
      if (version === 0) db.exec(readFileSync(new URL('../../migrations/001-initial.sql',import.meta.url),'utf8'));
      else if (version !== 1) throw new Error('Unsupported NoBots database version');
    });
  } catch(error) { db.close(); throw error; }
  const statements = new Map();
  function sql(query) {
    if (!statements.has(query)) statements.set(query,db.prepare(query));
    return statements.get(query);
  }
  // Discord routes each guild to one shard. Queue admin changes, deletion and
  // role delivery for that guild without holding a SQLite write lock across HTTP.
  const queues = new Map();
  async function serial(guild, work) {
    const next=(queues.get(guild) ?? Promise.resolve()).then(work);
    const tail=next.catch(()=>{});
    queues.set(guild,tail);
    try { return await next; }
    finally { if (queues.get(guild) === tail) queues.delete(guild); }
  }
  function settings(guild) {
    const value=sql('SELECT * FROM verification_settings WHERE guild_id=?').get(guild);
    if (value) return {...value,lockdown:Boolean(value.lockdown),dry_run:Boolean(value.dry_run)};
  }
  const store={
    db,settings,
    ping:()=>sql('SELECT 1 AS ok').get().ok === 1,
    close:()=>db.close(),
    configure:(guild,panel,channel,role,log,language)=>serial(guild,()=>transaction(db,()=>{
      sql(`INSERT INTO verification_settings(guild_id,panel_id,channel_id,role_id,log_id,language)
        VALUES(?,?,?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET panel_id=excluded.panel_id,
        channel_id=excluded.channel_id,role_id=excluded.role_id,log_id=excluded.log_id,language=excluded.language`)
        .run(guild,panel,channel,role,log,language);
      sql('DELETE FROM verification_grants WHERE guild_id=? AND role_id<>?').run(guild,role);
    })),
    policy:(guild,days,threshold,lockdown,dry)=>serial(guild,()=>{
      sql(`UPDATE verification_settings SET min_days=coalesce(?,min_days),raid_threshold=coalesce(?,raid_threshold),
        lockdown=coalesce(?,lockdown),dry_run=coalesce(?,dry_run) WHERE guild_id=?`)
        .run(days,threshold,lockdown==null?null:Number(lockdown),dry==null?null:Number(dry),guild);
      return settings(guild);
    }),
    member:(guild,user,work)=>serial(guild,()=>work({
      settings:settings(guild),
      grant() {
        const r=sql('SELECT role_id,completed FROM verification_grants WHERE guild_id=? AND user_id=?').get(guild,user);
        return r && {...r,completed:Boolean(r.completed)};
      },
      remember(role) {
        sql(`INSERT INTO verification_grants VALUES(?,?,?,0) ON CONFLICT(guild_id,user_id)
          DO UPDATE SET role_id=excluded.role_id,completed=0`).run(guild,user,role);
      },
      complete:()=>sql('UPDATE verification_grants SET completed=1 WHERE guild_id=? AND user_id=?').run(guild,user),
      appeal:()=>sql('INSERT OR IGNORE INTO verification_appeals VALUES(?,?,?)').run(guild,user,Date.now()).changes>0,
      appealDate() {
        const row=sql('SELECT created_at FROM verification_appeals WHERE guild_id=? AND user_id=?').get(guild,user);
        return row && new Date(row.created_at);
      },
      forget:()=>transaction(db,()=>{
        sql('DELETE FROM verification_grants WHERE guild_id=? AND user_id=?').run(guild,user);
        sql('DELETE FROM verification_appeals WHERE guild_id=? AND user_id=?').run(guild,user);
        sql('DELETE FROM challenges WHERE guild_id=? AND user_id=?').run(guild,user);
      })
    })),
    audit(guild,event) {
      const row=sql(`INSERT INTO verification_audit(guild_id,event) SELECT guild_id,? FROM verification_settings WHERE guild_id=?
        ON CONFLICT(guild_id,day,event) DO UPDATE SET hits=hits+1 RETURNING hits`).get(event,guild);
      return row?.hits===1;
    },
    appeals:guild=>sql('SELECT * FROM verification_appeals WHERE guild_id=? ORDER BY created_at,user_id LIMIT 15')
      .all(guild).map(row=>({...row,created_at:new Date(row.created_at)})),
    resolve:(guild,user)=>serial(guild,()=>sql('DELETE FROM verification_appeals WHERE guild_id=? AND user_id=?').run(guild,user).changes),
    forgetGuild:guild=>serial(guild,()=>sql('DELETE FROM verification_settings WHERE guild_id=?').run(guild)),
    prune:()=>transaction(db,()=>{
      sql('DELETE FROM challenges WHERE expires<=?').run(Date.now());
      sql('DELETE FROM windows WHERE expires<=?').run(Date.now());
      sql("DELETE FROM verification_audit WHERE day < date('now','-29 days')").run();
      sql('DELETE FROM verification_appeals WHERE created_at<=?').run(Date.now()-30*86400000);
    })
  };
  return store;
}

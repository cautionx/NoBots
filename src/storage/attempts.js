import { createHmac,randomBytes } from 'node:crypto';
import { transaction } from './sqlite.js';

// A restart invalidates outstanding codes. The database never holds their plaintext.
const secret=randomBytes(32);
function digest(id,answer) { return createHmac('sha256',secret).update(id+'|'+answer).digest('hex'); }
export function sqliteChallenges(db,now=Date.now) {
  const window=db.prepare('SELECT hits,expires FROM windows WHERE guild_id=? AND bucket=? AND expires>?');
  const setWindow=db.prepare('INSERT OR REPLACE INTO windows VALUES(?,?,?,?)');
  const read=db.prepare('SELECT * FROM challenges WHERE guild_id=? AND user_id=? AND expires>?');
  const remove=db.prepare('DELETE FROM challenges WHERE guild_id=? AND user_id=?');
  const put=db.prepare('INSERT OR REPLACE INTO challenges VALUES(?,?,?,?,?,3,?)');
  const decrement=db.prepare('UPDATE challenges SET tries=tries-1 WHERE guild_id=? AND user_id=?');
  function increment(guild,bucket,time,current) {
    const hits=(current?.hits ?? 0)+1;
    setWindow.run(guild,bucket,hits,current?.expires ?? time+60000);
    return hits;
  }
  return {
    start(guild,user,panel,challenge) {
      return transaction(db,()=>{
        const time=now(), bucket='user:'+user;
        const member=window.get(guild,bucket,time), server=window.get(guild,'starts',time);
        if (member?.hits>=5 || server?.hits>=120) return 'rate';
        increment(guild,bucket,time,member);
        increment(guild,'starts',time,server);
        put.run(guild,user,panel,challenge.id,digest(challenge.id,challenge.answer),time+120000);
        return 'started';
      });
    },
    check(guild,user,panel,id,answer,onCorrect) {
      return transaction(db,()=>{
        const record=read.get(guild,user,now());
        if (record?.panel!==panel || record.id!==id) return 'expired';
        if (digest(id,answer.trim())===record.digest) {
          remove.run(guild,user);
          onCorrect();
          return 'correct';
        }
        if (record.tries===1) { remove.run(guild,user); return 'exhausted'; }
        decrement.run(guild,user);
        return 'wrong'+(record.tries-1);
      });
    },
    joined(guild,threshold) {
      return transaction(db,()=>{
        const time=now();
        if (increment(guild,'joins',time,window.get(guild,'joins',time))<threshold) return false;
        const fresh=!window.get(guild,'raid',time);
        setWindow.run(guild,'raid',1,time+300000);
        return fresh;
      });
    },
    raid:guild=>Boolean(window.get(guild,'raid',now())),
    view(guild,user) {
      const time=now(),c=read.get(guild,user,time),r=window.get(guild,'user:'+user,time);
      return {challengeSeconds:c?Math.ceil((c.expires-time)/1000):0,remaining:c?.tries??0,
        starts:r?.hits??0,rateSeconds:r?Math.ceil((r.expires-time)/1000):0};
    },
    forget:(guild,user)=>remove.run(guild,user)
  };
}

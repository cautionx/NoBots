import { createServer } from 'node:http';

export function startHealth(port,probe) {
  const server = createServer(async (req,res) => {
    if (req.method !== 'GET' || req.url !== '/health') { res.writeHead(404).end(); return; }
    let timer;
    try {
      const timeout = new Promise((_,reject) => { timer=setTimeout(()=>reject(new Error('timeout')),2500); });
      const ready = await Promise.race([probe(),timeout]);
      res.writeHead(ready ? 200 : 503,{'Content-Type':'application/json'}).end(JSON.stringify({ready}));
    } catch { res.writeHead(503,{'Content-Type':'application/json'}).end('{"ready":false}'); }
    finally { clearTimeout(timer); }
  });
  return server.listen(port,'127.0.0.1');
}

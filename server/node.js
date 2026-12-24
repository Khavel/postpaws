// Local server: the static site and the API on one port. `npm start`, then http://localhost:8140
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { randomBytes } from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { handle, clean } from './api.js'; import { nextWaves } from './follow.js'; import { sendPostcards } from './mail.js';
const here = path.dirname(fileURLToPath(import.meta.url));
// The small part of Cloudflare's D1 interface that api.js uses, on SQLite.
export function openDB(file = ':memory:') {
  const db = new DatabaseSync(file); db.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
  const prepare = sql => { const s = db.prepare(sql); let v = []; const o = { bind: (...x) => { v = x; return o; }, first: async () => s.get(...v) ?? null, all: async () => ({ results: s.all(...v) }), run: async () => o.now(), now: () => ({ meta: { changes: Number(s.run(...v).changes) } }) }; return o; };
  return { prepare, batch: async list => { db.exec('BEGIN IMMEDIATE'); try { const r = list.map(s => s.now()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png' };
export function serve(env, site = path.join(here, '../site')) {
  return http.createServer(async (rq, rs) => {
    try {
      const url = new URL(rq.url, 'http://' + (rq.headers.host || 'localhost'));
      if (url.pathname.startsWith('/api/')) {
        const chunks = []; let size = 0; for await (const c of rq) { size += c.length; if (size > 4e6) { rs.writeHead(413).end(); return; } chunks.push(c); }
        const r = await handle(new Request(url, { method: rq.method, headers: rq.headers, body: rq.method === 'POST' ? Buffer.concat(chunks) : undefined }), env); rs.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer())); return;
      }
      const file = path.join(site, path.normalize(decodeURIComponent(url.pathname)).replace(/\/$/, '/index.html'));
      if (!file.startsWith(site + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { rs.writeHead(404).end('Not found'); return; }
      rs.writeHead(200, { 'content-type': TYPES[file.split('.').at(-1)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(fs.readFileSync(file));
    } catch (e) { if (!(e instanceof URIError)) console.error(e); if (!rs.headersSent) rs.writeHead(e instanceof URIError ? 400 : 500); rs.end(); }
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.PEPPER) console.log('No PEPPER set. Using a random one, so donor limits are forgotten on restart.');
  const port = +process.env.PORT || 8140, env = { ...process.env, DB: openDB(process.env.DB_FILE), PEPPER: process.env.PEPPER || randomBytes(24).toString('hex') };
  // The hourly job of worker.js: the next waves, the emails, and a clean-up.
  setInterval(() => nextWaves(env).then(() => sendPostcards(env)).then(() => clean(env)).catch(console.error), 36e5);
  serve(env).listen(port, () => console.log(`http://localhost:${port}`));
}

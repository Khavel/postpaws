// npm run deploy. Puts Postpaws on Cloudflare: the Worker with its database, the tables, and a random PEPPER the first time.
// PEPPER must never change afterwards, or the desk forgets who asked to stop. It is made here and never shown.
import { spawnSync } from 'node:child_process'; import { randomBytes } from 'node:crypto';
const run = (args, input) => { const r = spawnSync('npx', ['--yes', 'wrangler@4', ...args], { input, encoding: 'utf8', shell: process.platform === 'win32', stdio: [input ? 'pipe' : 'inherit', 'pipe', 'inherit'] }); process.stdout.write(r.stdout || ''); if (r.status) process.exit(r.status || 1); return r.stdout; };
run(['deploy']); run(['d1', 'execute', 'postpaws', '--remote', '--yes', '--file', 'server/schema.sql']);
const secrets = run(['secret', 'list', '--format', 'json']); if (!JSON.parse(secrets.slice(secrets.indexOf('['))).some(s => s.name === 'PEPPER')) run(['secret', 'put', 'PEPPER'], randomBytes(32).toString('hex'));

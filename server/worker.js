import { handle, clean } from './api.js'; import { nextWaves } from './follow.js'; import { sendPostcards } from './mail.js';
export default { async fetch(req, env) { if (!env.PEPPER) return new Response('PEPPER is not set', { status: 500 }); return handle(req, env); }, scheduled: (e, env) => e.cron === '17 3 * * *' ? clean(env) : nextWaves(env).then(() => sendPostcards(env, Date.now(), 2)) };

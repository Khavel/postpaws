import { handle, clean } from './api.js';
export default { async fetch(req, env) { if (!env.PEPPER) return new Response('PEPPER is not set', { status: 500 }); return handle(req, env); }, scheduled: (e, env) => clean(env) };

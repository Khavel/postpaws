// Postcards by email. They go through Amazon SES, which charges per email. Nothing is sent unless MAIL_ID and MAIL_KEY (an AWS access key), MAIL_REGION, MAIL_FROM and SITE are set. Without them, test desks show the same emails on a page (site/mailbox.html) and real animals can't be followed.
// The address is kept encrypted with the server's secret, only for people who confirmed it, and is deleted once they have stopped or follow nobody.
import { FITS } from './follow.js';
const T = {
  en: { sure: a => `Please confirm: follow ${a}?`, why: a => `Someone, we hope you, asked for ${a}’s postcards at this address. Press the button to start. If it wasn’t you, do nothing, and you will hear no more from us.`, yes: a => `Yes, follow ${a}`, news: a => `News from ${a}`, ask: (a, n) => `${a} needs help: ${n}`, open: 'Open the postcard', help: a => `Help ${a}`, so: r => `it costs RM ${r}`, foot: 'At most one request for money in 60 days, from all rescuers together.', stop: 'Stop all postcards' },
  ms: { sure: a => `Sila sahkan: ikuti ${a}?`, why: a => `Seseorang, mungkin anda, meminta poskad ${a} dihantar ke alamat ini. Tekan butang untuk bermula. Jika bukan anda, abaikan sahaja dan kami tidak akan menulis lagi.`, yes: a => `Ya, ikuti ${a}`, news: a => `Berita daripada ${a}`, ask: (a, n) => `${a} memerlukan bantuan: ${n}`, open: 'Buka poskad', help: a => `Bantu ${a}`, so: r => `kosnya RM ${r}`, foot: 'Paling banyak satu permintaan derma dalam 60 hari daripada semua penyelamat.', stop: 'Hentikan semua poskad' },
  zh: { sure: a => `请确认：关注${a}？`, why: a => `有人（希望是你）请我们把${a}的明信片寄到这个邮箱。按下按钮即可开始。如果不是你，请忽略，我们不会再写信。`, yes: a => `是的，关注${a}`, news: a => `${a}的消息`, ask: (a, n) => `${a}需要帮助：${n}`, open: '打开明信片', help: a => `帮助${a}`, so: r => `费用 RM ${r}`, foot: '所有救助人合计，60 天内最多请你捐款一次。', stop: '停止所有明信片' },
  es: { sure: a => `Confirma, por favor: ¿quieres seguir a ${a}?`, why: a => `Alguien, esperamos que tú, ha pedido recibir las postales de ${a} en esta dirección. Pulsa el botón para empezar. Si no has sido tú, no hagas nada y no volveremos a escribirte.`, yes: a => `Sí, quiero seguir a ${a}`, news: a => `Noticias de ${a}`, ask: (a, n) => `${a} necesita ayuda: ${n}`, open: 'Abrir la postal', help: a => `Ayudar a ${a}`, so: r => `cuesta RM ${r}`, foot: 'Como mucho, una petición de dinero cada 60 días entre todos los rescatadores.', stop: 'No recibir más postales' }
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), line = s => String(s).replace(/[\r\n]+/g, ' ');
const page = (lang, body, foot) => `<!doctype html><html lang="${lang}"><body style="margin:0;background:#e8edf4;font:17px/1.5 Arial,sans-serif;color:#1b2a41"><div style="max-width:520px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-top:8px solid #c1272d;border-bottom:8px solid #23508e;padding:22px">${body}</div><p style="font-size:14px;color:#50607a">${foot}</p></div></body></html>`;
const button = (href, text) => `<p><a href="${esc(href)}" style="display:inline-block;background:#bb2a22;color:#fff;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:6px">${esc(text)}</a></p>`;

export const ready = env => !!(env.MAIL_ID && env.MAIL_KEY && env.MAIL_REGION && env.MAIL_FROM && env.SITE);
export function confirmation(site, id, animal, lang) { const t = T[lang] || T.en, url = `${site}/follow.html#!${id}`; return { subject: line(t.sure(animal)), html: page(lang, `<p>${esc(t.why(animal))}</p>${button(url, t.yes(animal))}`, ''), text: `${t.why(animal)}\n\n${t.yes(animal)}: ${url}` }; }
// c: a stored card. The stop link opens a page, and the header lets a mail program stop everything with one press (RFC 8058).
export function postcard(site, c, follow) {
  const b = JSON.parse(c.body), t = T[b.w] || T.en, asks = c.mode === 'ask', inbox = `${site}/follow.html#~${follow}`, url = asks ? `${site}/card.html#~${c.id}` : inbox, so = asks ? t.so(b.r) : '';
  return { subject: line(asks ? t.ask(b.a, b.n) : t.news(b.a)), html: page(b.w, `<h1 style="font-size:24px;margin:0 0 12px">${esc(b.g)}</h1><p style="font-size:19px">${esc(b.b)}</p><p><b>${esc(b.s)}</b></p>${asks ? `<p>${esc(b.n)}: ${esc(so)}</p>` : ''}${button(url, asks ? t.help(b.a) : t.open)}`, `${esc(t.foot)} <a href="${esc(inbox)}">${esc(t.stop)}</a>`), text: `${b.g}\n\n${b.b}\n\n${b.s}\n\n${asks ? `${b.n}: ${so}\n${t.help(b.a)}` : t.open}: ${url}\n\n${t.foot}\n${t.stop}: ${inbox}`, headers: { 'List-Unsubscribe': `<${site}/api/follows/${follow}/stop>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

const b64 = u => btoa(String.fromCharCode(...u)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const secret = async env => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mail|' + env.PEPPER)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function lock(env, address) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await secret(env), new TextEncoder().encode(address)))); }
const unlock = async (env, v) => { const [iv, d] = v.split('.').map(un64); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await secret(env), d)); };
// One email through the SES API, signed the way AWS asks for (Signature Version 4).
const bytes = v => typeof v === 'string' ? new TextEncoder().encode(v) : v, hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), sum = async v => hex(await crypto.subtle.digest('SHA-256', bytes(v)));
const sign = async (key, v) => crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', bytes(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), bytes(v));
export async function sendOne(env, address, { subject, html, text, headers = {} }, now = Date.now()) {
  const part = Data => ({ Data, Charset: 'UTF-8' }), host = `email.${env.MAIL_REGION}.amazonaws.com`, path = '/v2/email/outbound-emails', stamp = new Date(now).toISOString().replace(/[-:]|\.\d+/g, ''), scope = `${stamp.slice(0, 8)}/${env.MAIL_REGION}/ses/aws4_request`;
  const body = JSON.stringify({ FromEmailAddress: env.MAIL_FROM, Destination: { ToAddresses: [address] }, Content: { Simple: { Subject: part(subject), Body: { Html: part(html), Text: part(text) }, Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })) } } });
  const signed = 'content-type;host;x-amz-date', ask = `POST\n${path}\n\ncontent-type:application/json\nhost:${host}\nx-amz-date:${stamp}\n\n${signed}\n${await sum(body)}`; let key = 'AWS4' + env.MAIL_KEY; for (const v of scope.split('/')) key = await sign(key, v);
  const r = await fetch(`https://${host}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-amz-date': stamp, authorization: `AWS4-HMAC-SHA256 Credential=${env.MAIL_ID}/${scope}, SignedHeaders=${signed}, Signature=${hex(await sign(key, `AWS4-HMAC-SHA256\n${stamp}\n${scope}\n${await sum(ask)}`))}` }, body });
  if (!r.ok) throw Object.assign(new Error('mail ' + r.status), { status: r.status });
}
// Runs every hour, after the waves. A card is marked before it is sent, so nobody gets it twice. A request that has been paid for since, or whose animal went home, is not sent. An address SES refuses is not tried again, unless it refused every one, which points to a setting. After any other failure the marks go, and later runs try for a week.
// The free plan allows 50 outgoing calls a run, so 40 emails an hour, 960 a day. On the paid plan set MAIL_PER_HOUR higher.
export async function sendPostcards(env, now = Date.now()) {
  if (!ready(env)) return 0; const q = (sql, ...v) => env.DB.prepare(sql).bind(...v), most = Math.min(+env.MAIL_PER_HOUR || 40, 900);
  const { results } = await q(`SELECT c.id,c.mode,c.body,f.id follow,m.addr FROM cards c JOIN posts p ON p.card=c.id JOIN follows f ON f.id=p.follow JOIN mails m ON m.space=f.space AND m.k=f.k LEFT JOIN sent s ON s.card=c.id WHERE c.made>? AND s.card IS NULL AND (c.mode='news' OR c.mode='ask' AND ${FITS('p.upd')}) AND c.answer IS NULL AND f.ended IS NULL AND NOT EXISTS (SELECT 1 FROM marks x WHERE x.space=f.space AND x.k=f.k AND x.kind='stop' AND x.until>?) ORDER BY c.mode='ask' DESC,c.made,c.id LIMIT ?`, now - 7 * 864e5, 1, now, most).all(); if (!results.length) return 0;
  await q('INSERT INTO sent (card,made) SELECT value,? FROM json_each(?) WHERE true ON CONFLICT DO NOTHING', now, JSON.stringify(results.map(c => c.id))).run();
  const again = [], bad = [], left = [...results]; let n = 0, down = false;
  const work = async () => { for (let c; c = left.shift();) { if (down) { again.push(c.id); continue; } try { await sendOne(env, await unlock(env, c.addr), postcard(env.SITE, c, c.follow)); n++; } catch (e) { console.error(e.message); if (e.status === 400) bad.push(c.id); else { down = true; again.push(c.id); } } } };
  await Promise.all([1, 2, 3, 4, 5].map(work)); if (!n) again.push(...bad); if (again.length) await q('DELETE FROM sent WHERE card IN (SELECT value FROM json_each(?))', JSON.stringify(again)).run();
  return n;
}

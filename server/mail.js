// Postcards by email. Nothing is sent unless MAIL_KEY (a Resend key), MAIL_FROM and SITE are set. Without them, test desks show the same emails on a page (site/mailbox.html) and real animals can't be followed.
// The address is kept encrypted with the server's secret, only for people who confirmed it, and is deleted once they have stopped or follow nobody.
const T = {
  en: { sure: a => `Please confirm: follow ${a}?`, why: a => `Someone, we hope you, asked for ${a}’s postcards at this address. Press the button to start. If it wasn’t you, do nothing, and you will hear no more from us.`, yes: a => `Yes, follow ${a}`, news: a => `News from ${a}`, ask: (a, n) => `${a} needs help: ${n}`, open: 'Open the postcard', help: a => `Help ${a}`, so: r => `it costs RM ${r}`, foot: 'At most one request for money in 60 days, from all rescuers together.', stop: 'Stop all postcards' },
  ms: { sure: a => `Sila sahkan: ikuti ${a}?`, why: a => `Seseorang, mungkin anda, meminta poskad ${a} dihantar ke alamat ini. Tekan butang untuk bermula. Jika bukan anda, abaikan sahaja dan kami tidak akan menulis lagi.`, yes: a => `Ya, ikuti ${a}`, news: a => `Berita daripada ${a}`, ask: (a, n) => `${a} memerlukan bantuan: ${n}`, open: 'Buka poskad', help: a => `Bantu ${a}`, so: r => `kosnya RM ${r}`, foot: 'Paling banyak satu permintaan derma dalam 60 hari daripada semua penyelamat.', stop: 'Hentikan semua poskad' },
  zh: { sure: a => `请确认：关注${a}？`, why: a => `有人（希望是你）请我们把${a}的明信片寄到这个邮箱。按下按钮即可开始。如果不是你，请忽略，我们不会再写信。`, yes: a => `是的，关注${a}`, news: a => `${a}的消息`, ask: (a, n) => `${a}需要帮助：${n}`, open: '打开明信片', help: a => `帮助${a}`, so: r => `费用 RM ${r}`, foot: '所有救助人合计，60 天内最多请你捐款一次。', stop: '停止所有明信片' }
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), line = s => String(s).replace(/[\r\n]+/g, ' ');
const page = (lang, body, foot) => `<!doctype html><html lang="${lang}"><body style="margin:0;background:#e8edf4;font:17px/1.5 Arial,sans-serif;color:#1b2a41"><div style="max-width:520px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-top:8px solid #c1272d;border-bottom:8px solid #23508e;padding:22px">${body}</div><p style="font-size:14px;color:#50607a">${foot}</p></div></body></html>`;
const button = (href, text) => `<p><a href="${esc(href)}" style="display:inline-block;background:#bb2a22;color:#fff;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:6px">${esc(text)}</a></p>`;

export const ready = env => !!(env.MAIL_KEY && env.MAIL_FROM && env.SITE);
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
// Up to 100 emails in one call. The key makes a repeated call harmless for a day.
async function post(env, list, key) { const r = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { authorization: 'Bearer ' + env.MAIL_KEY, 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(list.map(m => ({ from: env.MAIL_FROM, ...m }))) }); if (!r.ok) throw new Error('mail ' + r.status); }
export const sendOne = async (env, address, mail, key) => post(env, [{ to: [address], ...mail }], key);
// Runs every hour, after the waves. A card is marked before it is sent. If sending fails the mark goes, and the next run tries again for two days.
export async function sendPostcards(env, now = Date.now(), rounds = 5) {
  if (!ready(env)) return 0; const q = (sql, ...v) => env.DB.prepare(sql).bind(...v); let n = 0;
  for (let i = 0; i < rounds; i++) {
    const { results } = await q("SELECT c.id,c.mode,c.body,f.id follow,m.addr FROM cards c JOIN posts p ON p.card=c.id JOIN follows f ON f.id=p.follow JOIN mails m ON m.space=f.space AND m.k=f.k LEFT JOIN sent s ON s.card=c.id WHERE c.made>? AND s.card IS NULL AND c.mode<>'gift' AND c.answer IS NULL AND f.ended IS NULL AND NOT EXISTS (SELECT 1 FROM marks x WHERE x.space=f.space AND x.k=f.k AND x.kind='stop' AND x.until>?) ORDER BY c.made,c.id LIMIT 100", now - 2 * 864e5, now).all(); if (!results.length) break;
    const ids = JSON.stringify(results.map(c => c.id)); await q('INSERT INTO sent (card,made) SELECT value,? FROM json_each(?) WHERE true ON CONFLICT DO NOTHING', now, ids).run();
    try { await post(env, await Promise.all(results.map(async c => ({ to: [await unlock(env, c.addr)], ...postcard(env.SITE, c, c.follow) }))), 'cards-' + results[0].id + results.length); n += results.length; } catch (e) { console.error(e.message); await q('DELETE FROM sent WHERE card IN (SELECT value FROM json_each(?))', ids).run(); break; }
  }
  return n;
}

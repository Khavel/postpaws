// The shared desk: short card links, answers that come back by themselves, and one 60-day limit across every rescuer in a space.
// Runs on Cloudflare Workers with D1 (worker.js) or on Node with SQLite (node.js). `env` needs DB, PEPPER and, to issue real desks, ADMIN_KEY.
import { follow, matching, matchGift, CLEAN, FITS, clock } from './follow.js';
export const DAY = 864e5, WINDOW = 60 * DAY, REST = 182 * DAY, SANDBOX_DAYS = 7;
const FOREVER = 9e15, LIMIT = { cards: 500, desksPerDay: 300, desksPerAddress: 20, body: 6000, people: 2500 };

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (status, error, more) => json({ error, ...more }, status);
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const token = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
// Hashing a phone number alone can be reversed by trying them all, so the stored key also needs the server's secret.
async function keyed(env) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return async (space, h) => hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(space + '|' + h)));
}
const isId = v => typeof v === 'string' && /^[\w-]{20}$/.test(v);
const text = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const isHash = h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
// A donor arrives as the hashes of their phone and email. `also` holds hashes that count when looking but are not written.
const hashes = v => Array.isArray(v) ? [...new Set(v.filter(isHash))].slice(0, 8) : [];
const cleanCard = b => JSON.stringify({ g: text(b.g, 90), b: text(b.b, 420), s: text(b.s, 70), a: text(b.a, 60), k: text(b.k, 10), w: text(b.w, 2), d: text(b.d, 8), ...(b.p === 1 ? { p: 1 } : {}), l: Array.isArray(b.l) ? b.l.filter(v => Number.isInteger(v) && v > 0 && v <= 1e4).slice(0, 3) : 0, ...(text(b.n, 60) && b.r > 0 ? { n: text(b.n, 60), r: +b.r, f: +b.f || 0 } : {}) });

// Test data goes a week after its space was opened: when someone opens a test desk, and once a day (worker.js).
export async function clean(env, now = Date.now()) {
  const old = now - SANDBOX_DAYS * DAY, stale = 'SELECT space FROM desks WHERE sandbox=1 GROUP BY space HAVING min(made)<?', del = t => env.DB.prepare(`DELETE FROM ${t}`).bind(old);
  // Addresses go as soon as they are of no use: never confirmed, stopped, or following nobody.
  await env.DB.batch([env.DB.prepare('DELETE FROM waits WHERE made<?').bind(now - 2 * DAY), env.DB.prepare('DELETE FROM sent WHERE made<?').bind(now - 14 * DAY), env.DB.prepare("DELETE FROM mails WHERE EXISTS (SELECT 1 FROM marks m WHERE m.space=mails.space AND m.k=mails.k AND m.kind='stop') OR NOT EXISTS (SELECT 1 FROM follows f WHERE f.space=mails.space AND f.k=mails.k AND f.ended IS NULL)")]);
  await env.DB.batch([...CLEAN.map(t => del(`${t} (${stale}))`)), ...['cards', 'marks', 'desks'].map(t => del(`${t} WHERE space IN (${stale})`))]);
}

export async function handle(req, env, real = Date.now()) {
  let now = real;
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\//, '').split('/'), db = env.DB, q = (sql, ...v) => db.prepare(sql).bind(...v);
  let body = {};
  if (req.method === 'POST') {
    const raw = await req.text(); if (raw.length > (path[0] === 'people' ? 2e6 : path[0] === 'animals' && !path[1] ? 1.2e5 : LIMIT.body)) return fail(413, 'too large');
    try { body = path[0] === 'follows' && path[2] === 'stop' ? {} : JSON.parse(raw || '{}'); } catch { return fail(400, 'bad json'); }
    if (!body || typeof body !== 'object') return fail(400, 'bad json');
  }
  path.site = url.origin;
  const route = `${req.method} ${path[0]}${path[2] ? '/' + path[2] : ''}`, mac = await keyed(env);
  const mark = (space, k, kind, desk, card, until) => q('INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET until=excluded.until', space, k, kind, desk, card, until);

  if (route === 'GET health') return json({ ok: true });

  // A test desk can jump ahead in time (POST skip). Everything about it then happens on its own date.
  if (path[1] && ['cards', 'follows', 'animals'].includes(path[0])) now += await clock(q, `(SELECT space FROM ${path[0]} WHERE id=?)`, path[1]);

  // Anyone can open a sandbox desk to try it. A real desk, with a name donors can trust, is issued by the platform.
  if (route === 'POST desks') {
    const issued = !!env.ADMIN_KEY && req.headers.get('x-admin-key') === env.ADMIN_KEY, key = token(), id = token(), from = req.headers.get('cf-connecting-ip'), ip = from ? await mac('ip', from) : null;
    if (issued && (!text(body.name, 60) || !text(body.space, 40))) return fail(400, 'a real desk needs a name and a space');
    if (!issued) {
      await clean(env, now);
      const n = await q('SELECT count(*) n, coalesce(sum(ip=?),0) mine FROM desks WHERE sandbox=1 AND made>?', ip, now - DAY).first(); if (n.n >= LIMIT.desksPerDay || n.mine >= LIMIT.desksPerAddress) return fail(429, 'too many test desks today');
      if (body.space && !await q('SELECT 1 x FROM desks WHERE space=? AND sandbox=1', text(body.space, 40)).first()) return fail(404, 'that test space has expired');
    }
    const space = text(body.space, 40) || 'sandbox-' + token(); if (issued && space.startsWith('sandbox-')) return fail(400, 'bad space');
    await q('INSERT INTO desks (id,key_hash,space,name,sandbox,ip,made) VALUES (?,?,?,?,?,?,?)', id, await sha(key), space, text(body.name, 60) || 'Test shelter', issued ? 0 : 1, ip, now).run();
    return json({ key, space, sandbox: !issued });
  }

  // The donor's side. The card id is the only secret, 120 random bits.
  if (path[0] === 'cards' && path[1] && (route === 'GET cards' || route === 'POST cards/answer')) {
    const c = await q('SELECT c.*, d.name desk_name, d.sandbox FROM cards c JOIN desks d ON d.id=c.desk WHERE c.id=?', path[1]).first(); if (!c) return fail(404, 'no such card');
    if (req.method === 'POST') {
      const what = body.what, a = Math.round(+body.amount * 100) / 100, monthly = body.monthly === true;
      if (!['GAVE', 'STOP', 'LATE', 'UNDO'].includes(what) || what === 'GAVE' && !(a >= 1 && a <= 1e4) || what === 'UNDO' && !['STOP', 'LATE'].includes(body.of)) return fail(400, 'bad answer');
      if (what === 'GAVE' && c.who.startsWith('f:') && c.answer !== 'GAVE') { if (c.mode !== 'ask') return fail(400, 'bad answer'); const m = await matching(q, c); if (m.closed) return json({ recorded: false, ...m }); if (what === 'GAVE' && m.rest && a > m.rest) return fail(400, 'more than is needed', { rest: m.rest }); } // the need was met, or the animal went home, while the card was open
      if (c.mode === 'preview' && !c.sandbox) return json({ recorded: false }); // staff looking at a card must not answer for the donor
      if (c.answer === 'GAVE' && what !== 'STOP' && what !== 'UNDO') return json({ recorded: true, answer: 'GAVE', amount: c.amount, monthly: c.monthly === 1, stopped: !!c.stopped }); // a gift counts once, but a stop is always heard
      // UNDO names the answer it takes back. An old tab going back on "not now" must not lift a stop made since.
      const undoStop = what === 'UNDO' && body.of === 'STOP', undoLate = what === 'UNDO' && body.of === 'LATE', keep = "answer='GAVE'" + (undoStop || undoLate ? ` OR ${undoStop ? 1 : 0}` : '');
      // Checked again inside the transaction: two people giving at the same moment cannot pay more than is missing.
      const fits = what === 'GAVE' && c.who.startsWith('f:') && c.answer !== 'GAVE' ? FITS('(SELECT upd FROM posts WHERE card=?)') : '';
      const reason = what === 'STOP' ? ['stop', FOREVER] : what === 'LATE' ? ['later', now + REST] : what === 'GAVE' && monthly ? ['monthly', FOREVER] : null;
      await db.batch([
        what === 'STOP' ? q('UPDATE cards SET stopped=?, answered=coalesce(answered,?) WHERE id=?', now, now, c.id)
          : q(`UPDATE cards SET stopped=${undoStop ? 'NULL' : 'stopped'}, answer=CASE WHEN ${keep} THEN answer ELSE ? END, amount=CASE WHEN ${keep} THEN amount ELSE ? END, monthly=CASE WHEN ${keep} THEN monthly ELSE ? END, answered=CASE WHEN ${keep} THEN answered ELSE ? END WHERE id=?${fits ? ` AND ${fits}` : ''}`, what === 'UNDO' ? null : what, what === 'GAVE' ? a : null, what === 'GAVE' && monthly ? 1 : 0, now, c.id, ...(fits ? [a, c.id] : [])),
        ...(what === 'GAVE' && c.who.startsWith('f:') ? [matchGift(q, c.id)] : []),
        ...(what === 'STOP' ? [] : [q('DELETE FROM marks WHERE card=? AND kind=?', c.id, undoStop ? 'stop' : 'later')]),
        ...(reason ? c.donor.split(',').map(k => mark(c.space, k, reason[0], c.desk, c.id, reason[1])) : [])
      ]);
      const d = await q('SELECT answer,amount,monthly,stopped FROM cards WHERE id=?', c.id).first(); if (fits && d.answer !== 'GAVE') { await q("DELETE FROM marks WHERE card=? AND kind='monthly'", c.id).run(); const m = await matching(q, c); return m.closed ? json({ recorded: false, ...m }) : fail(400, 'more than is needed', { rest: m.rest }); }
      return json({ recorded: true, answer: d.answer, amount: d.amount, monthly: d.monthly === 1, stopped: !!d.stopped, ...await matching(q, c) });
    }
    return json({ ...JSON.parse(c.body), answer: c.answer, stopped: !!c.stopped, amount: c.amount, monthly: c.monthly === 1, sandbox: !!c.sandbox, preview: c.mode === 'preview', from: c.sandbox ? '' : c.desk_name, ref: c.id.slice(0, 6).toUpperCase(), ...await matching(q, c) });
  }

  const shared = { env, sha, ip: req.headers.get('cf-connecting-ip'), route, path, body, q, db, mac, now, json, fail, text, hashes, token }, open = await follow(shared); if (open) return open;

  // Everything below belongs to one desk.
  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), desk = key && await q('SELECT * FROM desks WHERE key_hash=?', await sha(key)).first();
  if (!desk) return fail(401, 'unknown desk'); if (desk.sandbox) now = real + await clock(q, '?', desk.space);
  const own = await follow({ ...shared, now, desk }); if (own) return own;
  const keysOf = list => Promise.all(list.map(h => mac(desk.space, h)));

  if (route === 'POST cards') {
    const b = body.card || {}, mode = body.mode, donors = hashes(body.donors); if (!donors.length || typeof body.who !== 'string' || !/^[0-9a-f]{20}$/.test(body.who) || !['ask', 'thanks', 'preview'].includes(mode) || !text(b.g, 90) || !text(b.b, 420)) return fail(400, 'bad card');
    if (desk.sandbox && (await q('SELECT count(*) n FROM cards WHERE desk=? AND substr(who,1,2)<>\'f:\'', desk.id).first()).n >= LIMIT.cards) return fail(429, 'this test desk is full');
    const keys = await keysOf(donors), look = [...keys, ...await keysOf(hashes(body.also))], id = isId(body.id) ? body.id : token(), holes = look.map(() => '?').join(',');
    const twin = await q('SELECT desk,made,mode FROM cards WHERE id=?', id).first(); if (twin) return twin.mode === 'gone' ? fail(410, 'taken back') : twin.desk === desk.id ? json({ id, made: twin.made }) : fail(400, 'bad id'); // the desk is asking again because our first reply got lost
    const insert = 'INSERT INTO cards (id,desk,space,donor,who,mode,body,made) SELECT ?,?,?,?,?,?,?,?', row = [id, desk.id, desk.space, keys.join(','), body.who, mode, cleanCard(mode === 'thanks' ? { ...b, l: 0, n: '' } : b), now];
    if (mode === 'preview') { await q(insert, ...row).run(); return json({ id }); }
    // One transaction checks every reason and takes the donor's next 60 days, or takes nothing. Two rescuers pressing Send together cannot both win.
    const busy = `FROM marks WHERE space=? AND k IN (${holes}) AND until>?${mode === 'thanks' ? " AND kind='stop'" : ''}`, seen = [desk.space, ...look, now];
    const [made] = await db.batch([q(`${insert} WHERE NOT EXISTS (SELECT 1 ${busy})`, ...row, ...seen), ...(mode === 'ask' ? keys.map(k => q("INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,?,'ask',?,?,? WHERE EXISTS (SELECT 1 FROM cards WHERE id=?)", desk.space, k, desk.id, id, now + WINDOW, id)) : [])]);
    if (made.meta.changes) return json({ id, made: now });
    const d = await q(`SELECT max(kind='stop') stop, max(until) until, min(desk=?) mine ${busy}`, desk.id, ...seen).first(); return fail(409, 'blocked', { stop: !!d.stop, until: d.until, mine: !!d.mine });
  }

  // Not sent after all: give the donor's 60 days back, unless they already answered. The card itself stays, because the message may have gone out: if the donor opens it and says stop, that still counts.
  if (route === 'POST cards/cancel') {
    const c = await q('SELECT desk FROM cards WHERE id=?', path[1]).first(); if (!c) return json({ ok: true, gone: true }); if (c.desk !== desk.id) return fail(404, 'nothing to undo');
    const [off] = await db.batch([q("UPDATE cards SET mode='gone' WHERE id=? AND answer IS NULL AND stopped IS NULL", path[1]), q("DELETE FROM marks WHERE card=? AND kind='ask' AND EXISTS (SELECT 1 FROM cards WHERE id=? AND mode='gone')", path[1], path[1])]);
    return off.meta.changes ? json({ ok: true }) : fail(404, 'nothing to undo');
  }

  // Did the money arrive? A monthly gift that never came does not protect the donor from later asks.
  if (route === 'POST cards/checked') {
    const own = 'SELECT id FROM cards WHERE id=? AND desk=?'; await db.batch([q("UPDATE cards SET checked=? WHERE id=? AND desk=? AND answer='GAVE'", body.arrived ? 1 : 0, path[1], desk.id), ...(body.arrived ? [] : [q(`DELETE FROM marks WHERE kind='monthly' AND card IN (${own})`, path[1], desk.id)])]); return json({ ok: true });
  }

  // Everything this desk has sent and heard, so a list opened again next week catches up without anyone pasting replies.
  if (route === 'GET cards') {
    const { results } = await q("SELECT id,who,mode,made,answer,amount,monthly,answered,stopped,checked FROM cards WHERE desk=? AND who NOT LIKE 'f:%' AND (mode='ask' OR answered IS NOT NULL) ORDER BY made", desk.id).all(); return json({ cards: results });
  }

  // The shelter's own knowledge goes in (who asked to stop, who gives monthly); who to leave alone comes out, without saying which rescuer wrote.
  if (route === 'POST people') {
    const list = (Array.isArray(body.people) ? body.people : []).slice(0, LIMIT.people).map(p => ({ own: hashes(p?.donors), also: hashes(p?.also), stop: p?.stop === true, monthly: p?.monthly === true, hold: +p?.hold > now - WINDOW && +p.hold <= now + DAY ? +p.hold : 0, lift: p?.lift === true })).filter(p => p.own.length), away = {};
    for (const p of list) { p.k = await keysOf(p.own); p.a = await keysOf(p.also); }
    // A list speaks for the people on it and for nobody else, so opening another list frees no one. Each kind is one statement, however long the list.
    const own = (kind, on, until) => { const yes = list.filter(on), no = list.filter(p => !on(p)); return [q("DELETE FROM marks WHERE space=? AND desk=? AND card='' AND kind=? AND k IN (SELECT value FROM json_each(?))", desk.space, desk.id, kind, JSON.stringify(no.flatMap(p => p.k))), q("INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,json_extract(value,'$[0]'),?,?,'',json_extract(value,'$[1]') FROM json_each(?) WHERE true ON CONFLICT DO UPDATE SET until=excluded.until", desk.space, kind, desk.id, JSON.stringify(yes.flatMap(p => p.k.map(k => [k, until(p)]))))]; };
    const part = body.first === undefined ? 1 : 0; // one person looked up on their own is not a list
    await db.batch([...own('hold', p => p.hold, p => p.hold + WINDOW).slice(part), ...own('monthly', p => p.monthly, () => FOREVER).slice(part), ...own('stop', p => p.stop, () => FOREVER).slice(1), q("DELETE FROM marks WHERE space=? AND desk=? AND card='' AND kind='stop' AND k IN (SELECT value FROM json_each(?))", desk.space, desk.id, JSON.stringify(list.filter(p => p.lift).flatMap(p => p.k)))]);
    const { results } = await q('SELECT k,kind,desk,CASE WHEN card=\'\' OR EXISTS (SELECT 1 FROM cards c WHERE c.id=card AND substr(c.who,1,2)<>\'f:\') THEN card ELSE \'*\' END card,until FROM marks WHERE space=? AND until>?', desk.space, now).all(), by = new Map(); for (const r of results) by.set(r.k, [...(by.get(r.k) || []), r]);
    const mine = x => x.kind === 'stop' && x.card && x.card !== '*' && x.desk === desk.id; // '*' is a follower's own link, which no rescuer may learn
    for (const p of list) { const r = [...p.k, ...p.a].flatMap(k => by.get(k) || []); if (r.length) away[p.own[0]] = { stop: r.some(x => x.kind === 'stop' && !mine(x)), cards: [...new Set(r.filter(mine).map(x => x.card))], until: Math.max(0, ...r.filter(x => x.kind !== 'stop' && x.desk !== desk.id).map(x => x.until)) }; }
    return json({ away });
  }
  return fail(404, 'no such route');
}

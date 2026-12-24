// Following an animal. A visitor presses Follow; every update the rescuer writes reaches each follower as a postcard.
// Postcards are ordinary cards (api.js), so an answer, a stop and the 60-day limit work the same for followers and past donors.
import { ready, confirmation, postcard, lock, sendOne } from './mail.js';
import { ladder, learn, enough, wave, WAVES, WAIT, hash } from '../site/engine.js';
export const WINDOW = 60 * 864e5, FOREVER = 9e15, LADDER = [10, 25, 50]; // for people who have never given
const MAX = { animals: 30, test: 500, followers: 2000, updates: 60, news: 5, gifts: 10 }, KINDS = ['news', 'ask', 'home'], LANGS = ['en', 'ms', 'zh', 'es'];
const HI = { en: n => `Hello, it's ${n}`, ms: n => `Hai, ini ${n}`, zh: n => `你好！我是${n}`, es: n => `Hola, soy ${n}` }, SIGN = { en: d => `With love from ${d}`, ms: d => `Salam sayang daripada ${d}`, zh: d => `${d} 敬上`, es: d => `Con cariño, ${d}` };
const MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '), money = v => Math.round(+v * 100) / 100;
export const CLEAN = ['wider WHERE (space IN', 'photos WHERE animal IN (SELECT id FROM animals WHERE space IN', 'posts WHERE follow IN (SELECT id FROM follows WHERE space IN', 'updates WHERE animal IN (SELECT id FROM animals WHERE space IN', 'follows WHERE (space IN', 'animals WHERE (space IN'];

// The photo of an animal: its id if the rescuer added one, 'demo' for an invented animal on a test desk (site/stock.js), otherwise nothing and the animal is drawn.
const PIC = (id, desk) => `coalesce((SELECT animal FROM photos WHERE animal=${id}),(SELECT 'demo' FROM desks WHERE id=${desk} AND sandbox=1),'')`;

// What one request for money has raised. The sponsor doubles gifts until the cap is used up or the need is met, whichever comes first.
// The same need sent again counts as one request: every repeat names the first update as its root.
const SAME = u => `(SELECT s.id FROM updates s JOIN updates o ON o.animal=s.animal WHERE o.id=${u} AND s.ask IS NOT NULL AND coalesce(json_extract(s.ask,'$.root'),s.id)=coalesce(json_extract(o.ask,'$.root'),o.id))`;
const SUMS = `SELECT coalesce(sum(c.amount),0) sum, coalesce(sum(p.match),0) used, count(c.id) gave FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('?')} AND c.answer='GAVE'`;
const progress = (ask, { sum, used, gave }) => { const f = money(ask.had + sum + used), short = Math.max(0, ask.goal - f); return { f, left: money(Math.max(0, Math.min(ask.cap - used, short / 2))), cap: money(Math.max(0, ask.cap - used)), gave }; };
const met = (goal, f) => goal - f < 1; // nobody can give less than RM 1, so a need short of that is paid for
// True while `amount` still fits in what the need lacks. For use inside a transaction, with the update's id and the amount as values.
export const FITS = u => `(SELECT a.home IS NULL AND json_extract(u.ask,'$.goal')-json_extract(u.ask,'$.had')-(SELECT coalesce(sum(c.amount),0)+coalesce(sum(p.match),0) FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('u.id')} AND c.answer='GAVE')>=?-.005 FROM updates u JOIN animals a ON a.id=u.animal WHERE u.id=${u})`;
// Updates reach everybody, also people who may not be asked. So an account number, a link or a plain request for money has no place in one: the card adds the cost and the button itself. This can't catch every wording.
const PLEA = /\d(?:[ -]?\d){7,}|https?:|www\.|\b[\w.]+@\w|\b\w+\.(com|my|ly|me|link)\b|\b(paypal|paynow|duitnow|maybank|cimb|bank in|qr|gofundme|chip in)\b|\b(please|kindly|pls|can you|could you)\b.{0,20}\b(donate|pay|give (rm|money|what|any)|send (us |me )?(rm|money)|support me financially|transfer (rm|money))|\bhelp (me|us) (pay|with (rm|money))|\b(your|any|every) (donation|ringgit|gift)s? (help|count|will|would)|\bneed(s|ed)? (rm ?\d|money|cash|funds|your donation)|^\W*(donate|give (rm|money))\b|\b(donate|give) (rm ?\d|now|today|here)|\b(sila|tolong|mohon|perlukan|bantu)\b.{0,20}\b(derma|sumbang|duit|wang|bayar|rm ?\d)|\b(por favor|porfa|puedes|pod[eé]is|pueden|podr[ií]as?)\b.{0,20}\b(dona\w*|dar(me|nos)? (rm|dinero)|pagar?|aporta\w*|transf\w+|bizum)\b|\b(ayúda(me|nos)|ayuda(dme|dnos)) a pagar\b|\b(necesit(o|a|amos)|falta|hace falta) (rm ?\d|dinero|fondos|tu (donativo|donación|dinero))|\b(tu|cada|cualquier) (donativo|donación|ringgit) (ayuda|cuenta|sirve)|^\W*(dona|done|donad|donen)\b|\b(dona|done|donad|haz un donativo) (rm ?\d|ya|hoy|ahora|aquí)|\bbizum\b|捐款|请捐|請捐|转账|轉帳|转帐|[帮幫].{0,3}付|需要.{0,4}(\d+ ?(令吉|块|元)|钱|錢)/i;
const BEGS = { test: v => PLEA.test(v.replace(/\b\d{4}-\d\d?-\d\d?\b|\b\d\d?[/.-]\d\d?[/.-]\d{2,4}\b/g, '')) }; // dates are not account numbers
export async function matching(q, card) {
  const u = await q(`SELECT u.id,u.ask,p.match,a.home,a.id pet,${PIC('a.id', 'a.desk')} photo FROM posts p JOIN follows f ON f.id=p.follow LEFT JOIN updates u ON u.id=p.upd JOIN animals a ON a.id=coalesce(u.animal,f.animal) WHERE p.card=?`, card.id).first(); if (!u) return {};
  if (!u.ask || card.mode !== 'ask') return { follower: true, pet: u.pet, photo: u.photo };
  const a = JSON.parse(u.ask), { f, left, cap } = progress(a, await q(SUMS, u.id).first()); return { follower: true, pet: u.pet, photo: u.photo, rest: money(a.goal - f), f, left, cap, sponsor: a.sponsor, match: u.match || 0, closed: u.home ? 'home' : met(a.goal, f) ? 'funded' : '' };
}
// Runs in the same transaction as the gift, after it, so the amount shown to the giver never changes later.
export const matchGift = (q, id) => q(`UPDATE posts SET match=(SELECT round(max(0,min(me.amount, json_extract(u.ask,'$.cap')-t.used, json_extract(u.ask,'$.goal')-json_extract(u.ask,'$.had')-t.sum-t.used)),2) FROM updates u, cards me, (SELECT coalesce(sum(c.amount),0) sum, coalesce(sum(p.match),0) used FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('(SELECT upd FROM posts WHERE card=?1)')} AND c.answer='GAVE') t WHERE u.id=posts.upd AND me.id=?1) WHERE card=?1 AND match IS NULL AND EXISTS (SELECT 1 FROM cards WHERE id=?1 AND answer='GAVE')`, id);


// How many people the next wave goes to. Every earlier wave in this space teaches the reply rate once it is five days old.
// The same need sent again within five days asks nobody: the news goes out, and the next wave keeps its day.
async function size(q, space, ask, root, free, now) {
  const { results } = await q("SELECT u.id,u.ask,a.home,c.made t,coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) sum,coalesce(sum(p.match),0) used,sum(c.mode='ask') asks,sum(f.grp=1 AND c.mode='ask') n,coalesce(sum(f.grp=1 AND c.mode='ask' AND c.answer='GAVE'),0) yes,coalesce(sum(CASE WHEN f.grp=1 AND c.mode='ask' AND c.answer='GAVE' THEN c.amount END),0) got FROM updates u JOIN animals a ON a.id=u.animal JOIN posts p ON p.upd=u.id JOIN cards c ON c.id=p.card AND (c.mode='ask' OR c.mode='gift') JOIN follows f ON f.id=p.follow WHERE a.space=? GROUP BY u.id,CASE WHEN c.mode='ask' THEN c.made ELSE 0 END ORDER BY u.id=? OR coalesce(json_extract(u.ask,'$.root'),'')=? DESC,c.made DESC LIMIT 400", space, root, root).all(), needs = {};
  for (const w of results) { const o = JSON.parse(w.ask), d = needs[o.root || w.id] ??= { ask: o, home: w.home, sum: 0, used: 0, gave: 0, waves: [] }; d.sum += w.sum; d.used += w.used; if (w.asks) d.waves.push(w); }
  const past = Object.values(needs).flatMap(d => d.waves).filter(w => w.n && w.t <= now - WAIT).map(w => ({ asked: w.n, gave: w.yes, sum: w.got }));
  const own = needs[root] || { sum: 0, used: 0, gave: 0, waves: [] }, { f, cap } = progress(ask, own), rest = Math.max(1, ask.goal - f), mine = Math.max(rest / 2, rest - cap), know = learn(past); // `mine` is what followers must give once the sponsor has doubled what it can
  const lately = own.waves.filter(w => w.t > now - WINDOW).length, n = own.waves.some(w => w.t > now - WAIT) || lately >= WAVES ? { n: 0, covered: false } : ask.urgent && !own.waves.length ? enough(mine, know, free) : { n: wave(mine, know, lately, free), covered: false };
  return { ...n, wave: own.waves.length + 1, done: met(ask.goal, f), from: past.reduce((t, d) => t + d.asked, 0), rate: +know.rate.toFixed(5), hope: Math.round(free * know.rate * know.gift + Math.min(cap, free * know.rate * know.gift)), rest: money(rest) };
}
// Someone who has given is offered amounts around their last gift. On real donors that predicted the next gift better than our model did (analysis/train.py).
// Only gifts made from this same inbox count: whoever follows with someone else's address must not learn what that person gave.
const lastGifts = async (q, animal) => new Map((await q("SELECT follow,amount FROM (SELECT p.follow,c.amount,row_number() OVER (PARTITION BY p.follow ORDER BY c.answered DESC,c.id) n FROM posts p JOIN cards c ON c.id=p.card JOIN follows f ON f.id=p.follow WHERE f.animal=? AND c.answer='GAVE') WHERE n=1", animal).all()).results.map(g => [g.follow, g.amount]));
const FOLLOWERS = "SELECT id,k,lang,grp,EXISTS (SELECT 1 FROM posts p WHERE p.follow=f.id AND p.upd<>'' AND NOT EXISTS (SELECT 1 FROM cards c WHERE c.id=p.card AND c.mode='gift')) had,EXISTS (SELECT 1 FROM marks m WHERE m.space=f.space AND m.k=f.k AND m.until>? AND m.kind<>'quiet') busy FROM follows f WHERE animal=? AND ended IS NULL AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=f.space AND m.k=f.k AND m.kind='stop' AND m.until>?)";
// Which ones is a draw, so nobody is picked for having given before. Whoever tries the demo by hand comes first, or they might never see a request.
const free = (to, id) => to.filter(f => f.grp > 0 && f.had && !f.busy).sort((x, y) => (y.grp === 2) - (x.grp === 2) || hash(x.id + id) - hash(y.id + id));
// An animal with few followers can rarely pay for a need alone. Once its own have been asked, the waves go on to people who follow other animals in the same space and ticked the box that allows it.
const OTHERS = `SELECT min(f.id) id,f.k,f.lang,f.grp,1 had,0 busy,1 other FROM follows f JOIN wider w ON w.space=f.space AND w.k=f.k WHERE f.space=? AND f.animal<>? AND f.ended IS NULL AND f.grp>0 AND EXISTS (SELECT 1 FROM posts p JOIN cards c ON c.id=p.card WHERE p.follow=f.id AND p.upd<>'' AND c.mode<>'gift') AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=f.space AND m.k=f.k AND m.until>?) AND NOT EXISTS (SELECT 1 FROM follows g WHERE g.animal=? AND g.k=f.k) GROUP BY f.k ORDER BY f.grp=2 DESC, random() LIMIT 4000`; // a draw, so the same people don't always come first
const reachable = async (q, to, id, space, animal, now) => [...free(to, id), ...free((await q(OTHERS, space, animal, now, animal).all()).results, id)];
// How many milliseconds a test desk has jumped ahead. Real desks have no such mark.
export const clock = async (q, space, v) => (await q(`SELECT until FROM marks WHERE space=${space} AND k='' AND kind='clock'`, v).first())?.until || 0;
const planOf = (s, to, may) => ({ wave: s.wave, covered: s.covered, spare: may.length - s.n, first: to.filter(x => x.grp > 0 && !x.had).length, busy: to.filter(x => x.grp > 0 && x.had && x.busy).length, quiet: to.filter(x => !x.grp).length, from: s.from, rate: s.rate, hope: s.hope, rest: s.rest, others: may.slice(0, s.n).filter(f => f.other).length });
const v = i => `json_extract(value,'$[${i}]')`, day = now => { const d = new Date(now); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
// One row per follower: [follow, card, person, news card, request card or nothing].
const rowsFor = (a, desk, say, ask, to, chosen, last, date, token) => JSON.stringify(to.map(f => { const base = { g: HI[f.lang](a.name).slice(0, 90), b: say, s: SIGN[f.lang](desk).slice(0, 70), a: a.name, k: a.kind, w: f.lang, d: day(date) }; return [f.id, token(), f.k, JSON.stringify({ ...base, l: 0 }), chosen.has(f.id) ? JSON.stringify({ ...base, l: last.has(f.id) ? ladder(last.get(f.id)) : LADDER, n: ask.need, r: ask.goal, f: ask.had }) : '']; }));
const put = (mode, i, where) => `INSERT INTO cards (id,desk,space,donor,who,mode,body,made) SELECT ${v(1)},?,?,${v(2)},'f:'||${v(0)},'${mode}',${v(i)},? FROM json_each(?) WHERE ${where}`;
// The request goes to followers who may be asked, have had a postcard before, and whom nobody has asked in 60 days. `live` is one more condition, with its own values.
const requests = (q, desk, space, rows, now, live, ...values) => [
  q(put('ask', 4, `${v(4)}<>'' AND EXISTS (SELECT 1 FROM follows f JOIN posts p ON p.follow=f.id WHERE f.id=${v(0)} AND f.ended IS NULL AND f.grp>0 AND p.upd<>'' AND NOT EXISTS (SELECT 1 FROM cards c WHERE c.id=p.card AND c.mode='gift')) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=? AND m.k=${v(2)} AND m.until>?) AND ${live}`), desk, space, now, rows, space, now, ...values),
  q(`INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,${v(2)},'ask',?,${v(1)},? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM cards WHERE id=${v(1)})`, space, desk, now + WINDOW, rows)];
const deliver = (q, id, rows, now) => q(`INSERT INTO posts (card,follow,upd,made) SELECT ${v(1)},${v(0)},?,? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM cards WHERE id=${v(1)})`, id, now, rows);

// Runs every hour (worker.js). A request that is still short five days after its last wave goes to a few more followers. Four needs a run: the free plan allows 50 queries.
export async function nextWaves(env, now = Date.now(), space = '') {
  const q = (sql, ...x) => env.DB.prepare(sql).bind(...x), token = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_'), sent = [];
  const { results } = await q(`SELECT u.id,u.ask,u.body,a.id animal,a.name,a.kind,a.desk,a.space,d.name desk_name FROM updates u JOIN animals a ON a.id=u.animal JOIN desks d ON d.id=a.desk WHERE u.ask IS NOT NULL AND json_extract(u.ask,'$.over') IS NULL AND coalesce(json_extract(u.ask,'$.wait'),0)<=?3 AND a.home IS NULL AND (?1='' OR a.space=?1) AND coalesce((SELECT max(c.made) FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd=u.id AND c.mode='ask'),u.made)<=?2 ORDER BY a.space LIKE 'sandbox-%',u.made LIMIT 4`, space, now - WAIT, now).all();
  for (const u of results) {
    const ask = JSON.parse(u.ask), a = { id: u.animal, name: u.name, kind: u.kind }, { results: to } = await q(FOLLOWERS, now, a.id, now).all(), may = await reachable(q, to, u.id, u.space, a.id, now), s = await size(q, u.space, ask, ask.root || u.id, may.length, now);
    if (s.done) { await q("UPDATE updates SET ask=json_set(ask,'$.over',1) WHERE id=?", u.id).run(); sent.push({ id: u.id, animal: a.id, need: ask.need, asked: 0, over: 'funded' }); continue; }
    if (!s.n) { await q("UPDATE updates SET ask=json_set(ask,'$.wait',?) WHERE id=?", now + 2 * WAIT, u.id).run(); sent.push({ id: u.id, animal: a.id, need: ask.need, asked: 0, over: 'nobody left' }); continue; } // everyone has been asked: look again in ten days, when some have had their 60 days of rest
    // The new text of the request carries a word of its own. If two runs meet, only the one whose word was saved sends anything.
    const run = token(), next = JSON.stringify({ ...ask, wait: 0, run, plan: planOf(s, to, may) }), some = may.slice(0, s.n), rows = rowsFor(a, u.desk_name, u.body, ask, some, new Set(some.map(f => f.id)), await lastGifts(q, a.id), now, token);
    await env.DB.batch([q('UPDATE updates SET ask=? WHERE id=? AND ask=?', next, u.id, u.ask), ...requests(q, u.desk, u.space, rows, now, "EXISTS (SELECT 1 FROM updates u JOIN animals a ON a.id=u.animal WHERE u.id=? AND a.home IS NULL AND json_extract(u.ask,'$.run')=?)", u.id, run), deliver(q, u.id, rows, now)]);
    sent.push({ id: u.id, animal: a.id, need: ask.need, asked: some.length, wave: s.wave, others: some.filter(f => f.other).length });
  }
  return sent;
}

const SAMENEED = "SELECT 1 FROM updates WHERE animal=? AND lower(json_extract(ask,'$.need'))=lower(?) AND json_extract(ask,'$.goal')=? AND made>?";
// Coming back lifts the stops this person made from a followed animal, not one they gave a shelter some other way.
const unstop = (q, space, k) => [q("DELETE FROM marks WHERE space=? AND k=? AND kind='stop' AND card IN (SELECT id FROM follows WHERE k=? AND space=? UNION SELECT p.card FROM posts p JOIN follows g ON g.id=p.follow WHERE g.k=? AND g.space=?)", space, k, k, space, k, space), q('UPDATE cards SET stopped=NULL WHERE id IN (SELECT p.card FROM posts p JOIN follows g ON g.id=p.follow WHERE g.k=? AND g.space=?)', k, space)];
export async function follow({ env, sha, ip, route, path, body, q, db, mac, desk, now, json, fail, text, hashes, token }) {
  const animal = async id => q(`SELECT a.*, d.name desk_name, d.sandbox, ${PIC('a.id', 'a.desk')} photo FROM animals a JOIN desks d ON d.id=a.desk WHERE a.id=?`, id || '').first();
  const pub = a => ({ id: a.id, name: a.name, kind: a.kind, about: a.about, home: !!a.home, photo: a.photo, from: a.sandbox ? '' : a.desk_name });
  const join = async (a, k, lang, demo, wide) => {
    if (a.home) return fail(409, 'already home');
    const n = await q('SELECT count(*) n FROM follows WHERE animal=?', a.id).first(); if (n.n >= (a.sandbox ? MAX.test : MAX.followers)) return fail(429, 'this animal has enough followers');
    // One person in five is never asked, by any rescuer. The draw comes from the person, so following a second animal does not change it.
    // Whoever tries the demo by hand can be asked but is not counted, or one visitor in five would never see a request.
    const old = await q('SELECT grp FROM follows WHERE space=? AND k=? LIMIT 1', a.space, k).first(), grp = old ? old.grp : demo && a.sandbox ? 2 : parseInt(k.slice(-8), 16) % 5 ? 1 : 0, id = token();
    const [made] = await db.batch([q(`INSERT INTO follows (id,animal,desk,space,k,grp,lang,made) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (animal,k) DO NOTHING`, id, a.id, a.desk, a.space, k, grp, lang, now),
      ...(grp ? [] : [q("INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,?,'quiet','','',?) ON CONFLICT DO NOTHING", a.space, k, FOREVER)]), ...(wide ? [q('INSERT INTO wider (space,k) VALUES (?,?) ON CONFLICT DO NOTHING', a.space, k)] : [])]);
    // Someone who only knows the address must not be handed that person's inbox, not even by way of a second animal. Coming back to an animal is done from its own inbox.
    return made.meta.changes ? json({ inbox: (await q('SELECT id FROM follows WHERE animal=? AND k=?', a.id, k).first()).id }) : fail(409, 'already following');
  };

  if (route === 'GET animals/photo') {
    const p = await q('SELECT data FROM photos WHERE animal=?', path[1]).first(); if (!p) return fail(404, 'no photo');
    return new Response(Uint8Array.from(atob(p.data), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' } });
  }
  // What a sponsor's money did. The update's id is the secret in the link. It shows sums, never people.
  if (route === 'GET sponsors') {
    const u = await q(`SELECT u.id,u.ask,u.made,a.id pet,a.name,a.kind,a.home,d.name desk_name,d.sandbox,${PIC('a.id', 'a.desk')} photo FROM updates u JOIN animals a ON a.id=u.animal JOIN desks d ON d.id=a.desk WHERE u.id=?`, path[1] || '').first(), ask = u?.ask && JSON.parse(u.ask); if (!ask?.sponsor) return fail(404, 'no such sponsor');
    const s = await q(SUMS, u.id).first(), t = await q(`SELECT count(*) n FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('?')} AND c.mode='ask'`, u.id).first();
    return json({ sponsor: ask.sponsor, name: u.name, kind: u.kind, photo: u.photo, home: !!u.home, need: ask.need, goal: ask.goal, had: ask.had, cap: ask.cap, given: money(s.sum), used: money(s.used), gave: s.gave, told: t.n, open: !u.home && !met(ask.goal, progress(ask, s).f), sandbox: !!u.sandbox, from: u.sandbox ? '' : u.desk_name });
  }
  if (route === 'GET animals' && path[1]) {
    const a = await animal(path[1]); if (!a) return fail(404, 'no such animal');
    const { results } = await q("SELECT body,kind,made FROM updates WHERE animal=? ORDER BY made DESC LIMIT 5", a.id).all(); return json({ ...pub(a), news: results });
  }
  if (route === 'POST animals/follow') {
    const a = await animal(path[1]); if (!a) return fail(404, 'no such animal');
    if (!a.sandbox) { // anyone could type someone else's address, so a real follower starts only from the link in an email
      if (!ready(env)) return fail(501, 'real followers must confirm their address by email first'); if (a.home) return fail(409, 'already home');
      const to = text(body.email, 120).trim().toLowerCase(); if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(to)) return fail(400, 'bad email');
      const k = await mac(a.space, await sha('e:' + to)), from = ip ? await mac('ip', ip) : null, id = token(), lang = LANGS.includes(body.lang) ? body.lang : 'en', n = await q('SELECT coalesce(sum(k=?),0) same, coalesce(sum(ip=?),0) mine, coalesce(sum(k=? AND animal=?),0) this FROM waits WHERE made>?', k, from, k, a.id, now - 864e5).first();
      if (n.this || n.same >= 3) return json({ confirm: true }); if (n.mine >= 20) return fail(429, 'too many addresses today'); // nobody's inbox can be filled with confirmations
      await q('INSERT INTO waits (id,animal,space,k,lang,wide,addr,ip,made) VALUES (?,?,?,?,?,?,?,?,?)', id, a.id, a.space, k, lang, body.wider === true ? 1 : 0, await lock(env, to), from, now).run();
      try { await sendOne(env, to, confirmation(env.SITE, id, a.name, lang)); } catch (e) { console.error(e.message); await q('DELETE FROM waits WHERE id=?', id).run(); return fail(502, 'email not sent'); } return json({ confirm: true });
    }
    const h = hashes([body.who])[0]; if (!h) return fail(400, 'bad follower');
    return join(a, await mac(a.space, h), LANGS.includes(body.lang) ? body.lang : 'en', body.demo === true, body.wider === true);
  }

  // The button in the confirmation email. Whoever presses it can read that address, so a link that got lost is handed back too.
  if (route === 'POST follows/confirm') {
    const w = await q('SELECT * FROM waits WHERE id=? AND made>?', path[1], now - 2 * 864e5).first(), a = w && await animal(w.animal); if (!a) return fail(404, 'no such link');
    const r = await join(a, w.k, w.lang, false, !!w.wide), old = r.status === 409 && await q('SELECT id FROM follows WHERE animal=? AND k=?', a.id, w.k).first(); if (r.status !== 200 && !old) return r;
    await db.batch([q('INSERT INTO mails (space,k,addr) VALUES (?,?,?) ON CONFLICT DO UPDATE SET addr=excluded.addr', w.space, w.k, w.addr), q('DELETE FROM waits WHERE id=?', w.id), ...(old ? [q('UPDATE follows SET ended=NULL WHERE id=?', old.id)] : []), ...unstop(q, w.space, w.k)]); return old ? json({ inbox: old.id }) : r; // whoever stopped and now confirms again wants the postcards back
  }
  // The follower's side. The inbox id is the only secret, 120 random bits.
  if (path[0] === 'follows') {
    const f = await q('SELECT * FROM follows WHERE id=?', path[1] || '').first(); if (!f) return fail(404, 'no such inbox'); const a = await animal(f.animal), lost = async () => !a.sandbox && !await q('SELECT 1 x FROM mails WHERE space=? AND k=?', f.space, f.k).first(); // a stop deletes the address, so coming back later means confirming it again
    if (route === 'GET follows') {
      const [cards, others, stop, wide] = await Promise.all([
        q(`SELECT c.id,c.mode,c.body,c.made,c.answer,c.amount,c.monthly,p.match,u.kind,u.animal,${PIC('coalesce(u.animal,?)', 'c.desk')} photo FROM posts p JOIN cards c ON c.id=p.card LEFT JOIN updates u ON u.id=p.upd WHERE p.follow=? ORDER BY c.made DESC, c.id`, f.animal, f.id).all(),
        q(`SELECT id,name,kind,about,${PIC('animals.id', 'animals.desk')} photo FROM animals WHERE space=? AND home IS NULL AND id NOT IN (SELECT animal FROM follows WHERE k=?) ORDER BY made LIMIT 6`, f.space, f.k).all(), q("SELECT 1 x FROM marks WHERE space=? AND k=? AND kind='stop' AND until>?", f.space, f.k, now).first(), q('SELECT 1 x FROM wider WHERE space=? AND k=?', f.space, f.k).first()]);
      // The latest request stays within reach until it is answered or closed, however much news came after it.
      const last = cards.results.find(c => c.mode === 'ask'), ask = last ? await matching(q, last) : {}; return json({ animal: pub(a), open: last && !last.answer && !ask.closed ? last.id : '', closed: ask.closed || '', sponsor: ask.sponsor || '', lang: f.lang, test: !!a.sandbox, ended: !!f.ended, stopped: !!stop, wider: !!wide, cards: cards.results.map(c => ({ id: c.id, mode: c.mode, kind: c.kind, other: !!c.animal && c.animal !== f.animal, photo: c.photo || '', made: c.made, answer: c.answer, amount: c.amount, monthly: c.monthly === 1, over: c.monthly === 2, match: c.match || 0, ...JSON.parse(c.body) })), others: others.results });
    }
    // Test desks only: the emails this follower would have had, exactly as they would be sent.
    if (route === 'GET follows/mail') {
      if (!a.sandbox) return fail(404, 'no such route'); const site = path.site, { results } = await q("SELECT c.id,c.mode,c.body,c.made FROM posts p JOIN cards c ON c.id=p.card WHERE p.follow=? AND c.mode<>'gift' ORDER BY c.made DESC, c.id LIMIT 50", f.id).all();
      return json({ mails: [...results.map(c => ({ made: c.made, ...postcard(site, c, f.id) })), { made: f.made, first: true, ...confirmation(site, 'test', a.name, f.lang) }] });
    }
    if (route === 'POST follows/leave') { await q('UPDATE follows SET ended=? WHERE id=?', now, f.id).run(); return json({ ok: true }); }
    if (route === 'POST follows/stop') { await q("INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,?,'stop',?,?,?) ON CONFLICT DO NOTHING", f.space, f.k, f.desk, f.id, FOREVER).run(); return json({ ok: true }); }
    if (route === 'POST follows/resume') { if (await lost()) return fail(409, 'confirm again'); await db.batch([q('UPDATE follows SET ended=NULL WHERE id=?', f.id), ...unstop(q, f.space, f.k)]); return json({ ok: true }); }
    if (route === 'POST follows/next') { const n = await animal(text(body.animal, 20)); if (n && await lost()) return fail(409, 'confirm again'); return n && n.space === f.space ? join(n, f.k, f.lang) : fail(404, 'no such animal'); }
    if (route === 'POST follows/wider') { await (body.on === true ? q('INSERT INTO wider (space,k) VALUES (?,?) ON CONFLICT DO NOTHING', f.space, f.k) : q('DELETE FROM wider WHERE space=? AND k=?', f.space, f.k)).run(); return json({ ok: true }); }
    if (route === 'POST follows/unmonthly') { const own = 'SELECT card FROM posts WHERE follow=?'; await db.batch([q(`UPDATE cards SET monthly=0 WHERE id IN (${own})`, f.id), q(`DELETE FROM marks WHERE kind='monthly' AND card IN (${own})`, f.id)]); return json({ ok: true }); }
    // A gift nobody asked for. Open to everyone, also to the people who are never asked. If the animal has an open need the gift fits in, it counts towards it and the sponsor doubles it.
    if (route === 'POST follows/give') {
      const v = money(body.amount), id = /^[\w-]{20}$/.test(body.id) ? body.id : token(); if (!(v >= 1 && v <= 1e4)) return fail(400, 'bad amount'); if ((await q("SELECT count(*) n FROM cards c JOIN posts p ON p.card=c.id WHERE p.follow=? AND c.mode='gift' AND c.made>?", f.id, now - 864e5).first()).n >= MAX.gifts) return fail(429, 'too many gifts today');
      const last = a.home ? null : await q('SELECT id,ask FROM updates WHERE animal=? AND ask IS NOT NULL ORDER BY made DESC LIMIT 1', a.id).first(), o = last && JSON.parse(last.ask), left = o ? o.goal - progress(o, await q(SUMS, last.id).first()).f : 0, to = left >= 1 && v <= left ? last.id : '';
      await db.batch([q("INSERT INTO cards (id,desk,space,donor,who,mode,body,made,answer,amount,monthly,answered) VALUES (?,?,?,?,?,'gift',?,?,'GAVE',?,0,?) ON CONFLICT DO NOTHING", id, f.desk, f.space, f.k, 'f:' + f.id, JSON.stringify({ a: a.name, k: a.kind, w: f.lang }), now, v, now), q("INSERT INTO posts (card,follow,upd,made) SELECT id,?," + (to ? `CASE WHEN ${FITS('?')} THEN ? ELSE '' END` : '?') + ",? FROM cards WHERE id=? AND who=? ON CONFLICT DO NOTHING", f.id, ...(to ? [v, to, to] : [to]), now, id, 'f:' + f.id), ...(to ? [matchGift(q, id)] : [])]);
      const c = await q("SELECT amount FROM cards WHERE id=? AND who=? AND mode='gift'", id, 'f:' + f.id).first(); return c ? json({ ok: true, amount: c.amount }) : fail(400, 'bad id');
    }
    return fail(404, 'no such route');
  }

  if (!desk) return null;
  if (route === 'POST animals') {
    if (!text(body.name, 40).trim()) return fail(400, 'an animal needs a name'); if (BEGS.test(text(body.about, 300)) || BEGS.test(text(body.name, 40))) return fail(400, 'words ask for money'); if (desk.sandbox && (await q('SELECT count(*) n FROM animals WHERE desk=?', desk.id).first()).n >= MAX.animals) return fail(429, 'this test desk is full');
    const photo = typeof body.photo === 'string' ? body.photo : ''; if (photo && !(photo.length <= 1e5 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo) && photo.length % 4 === 0)) return fail(400, 'bad photo');
    const id = token(); await db.batch([q('INSERT INTO animals (id,desk,space,name,kind,about,made) VALUES (?,?,?,?,?,?,?)', id, desk.id, desk.space, text(body.name, 40).trim(), body.kind === 'cat' ? 'cat' : 'dog', text(body.about, 300), now), ...(photo ? [q('INSERT INTO photos (animal,data) VALUES (?,?)', id, photo)] : [])]); return json({ id });
  }
  if (route === 'GET animals') {
    const [list, tally, asks] = await Promise.all([
      q(`SELECT a.id,a.name,a.kind,a.about,a.home,${PIC('a.id', 'a.desk')} photo,(SELECT count(*) FROM follows f WHERE f.animal=a.id AND f.ended IS NULL) followers,(SELECT coalesce(sum(c.amount),0) FROM follows f JOIN posts p ON p.follow=f.id JOIN cards c ON c.id=p.card LEFT JOIN updates u ON u.id=p.upd WHERE f.desk=a.desk AND coalesce(u.animal,f.animal)=a.id AND c.answer='GAVE') raised FROM animals a WHERE a.desk=? ORDER BY a.made`, desk.id).all(),
      // Counted per person, however many animals they follow.
      q("SELECT f.grp, count(DISTINCT f.k) people, count(DISTINCT CASE WHEN c.answer='GAVE' THEN f.k END) gave, coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) amount FROM follows f LEFT JOIN posts p ON p.follow=f.id LEFT JOIN cards c ON c.id=p.card WHERE f.desk=? GROUP BY f.grp", desk.id).all(),
      q("SELECT u.id,u.animal,u.ask,coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) sum,coalesce(sum(p.match),0) used,coalesce(sum(c.answer='GAVE'),0) gave,coalesce(sum(c.mode='ask'),0) asked,count(DISTINCT CASE WHEN c.mode='ask' THEN c.made END) waves,max(CASE WHEN c.mode='ask' THEN c.made END) last,u.made FROM updates u JOIN animals a ON a.id=u.animal LEFT JOIN posts p ON p.upd=u.id LEFT JOIN cards c ON c.id=p.card AND c.mode<>'news' WHERE a.desk=? AND u.ask IS NOT NULL GROUP BY u.id ORDER BY u.made", desk.id).all()]);
    // The newest request of each animal comes first. Older ones stay on the list while money is still missing.
    const tot = {}, needs = {}; for (const u of asks.results) { const a = JSON.parse(u.ask), root = a.root || u.id, t = tot[root] ??= { sum: 0, used: 0, gave: 0, asked: 0, waves: 0, last: 0 }; for (const k of ['sum', 'used', 'gave', 'asked', 'waves']) t[k] += u[k]; t.last = Math.max(t.last, u.last || 0); (needs[u.animal] ??= new Map()).delete(root); needs[u.animal].set(root, { id: u.id, need: a.need, goal: a.goal, sponsor: a.sponsor, used: money(t.used), asked: t.asked, waves: t.waves, spare: a.plan?.spare || 0, next: a.over ? 0 : Math.max(a.wait || 0, (t.last || u.made) + WAIT), waiting: !!a.wait, full: met(a.goal, progress(a, t).f), ...progress(a, t) }); }
    const need = { get: id => { const [first, ...rest] = [...(needs[id]?.values() || [])].reverse(); return first && { ...first, more: rest.filter(n => !n.full) }; } };
    const g = n => { const r = tally.results.find(x => x.grp === n) || {}; return { people: r.people || 0, gave: r.gave || 0, amount: r.amount || 0 }; }; return json({ today: now, animals: list.results.map(a => ({ ...a, need: need.get(a.id) || null })), asked: g(1), never: g(0), you: g(2) });
  }
  if (route === 'POST animals/updates') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id) return fail(404, 'no such animal');
    const id = /^[\w-]{20}$/.test(body.id) ? body.id : token(), kind = body.kind, say = text(body.body, 260).trim(), goal = money(body.goal), had = money(body.had || 0), cap = money(body.cap || 0), sponsor = text(body.sponsor, 60).trim();
    // On a test desk, the inbox of one made-up follower who got this, so the rescuer can look at it. Someone who was asked, if anyone was.
    const seen = async id => desk.sandbox ? { seen: (await q("SELECT p.follow FROM posts p JOIN cards c ON c.id=p.card JOIN follows f ON f.id=p.follow WHERE p.upd=? AND f.animal=? AND f.grp<2 ORDER BY c.mode='ask' DESC,p.follow LIMIT 1", id, a.id).first())?.follow || '' } : {};
    const old = await q('SELECT animal FROM updates WHERE id=?', id).first();
    if (!old) {
      if (!KINDS.includes(kind) || !say) return fail(400, 'bad update'); if ([say, ...(kind === 'ask' ? [text(body.need, 60), sponsor] : [])].some(BEGS.test)) return fail(400, 'words ask for money'); if (a.home) return fail(409, 'already home');
      if (kind === 'ask' && !(text(body.need, 60).trim() && goal >= 1 && goal <= 1e6 && had >= 0 && had < goal && cap >= 0 && cap <= 1e6)) return fail(400, 'a request needs what it is for and a cost');
      if (kind !== 'home' && (await q('SELECT count(*) n FROM updates WHERE animal=?', a.id).first()).n >= MAX.updates) return fail(429, 'too many updates');
       if (kind !== 'home' && (await q("SELECT count(*) n FROM updates WHERE animal=? AND kind<>'home' AND made>?", a.id, now - 864e5).first()).n >= MAX.news) return fail(429, 'too much news today');
      // Two tabs, or two people at the same desk: one need goes out once a minute at most.
      if (kind === 'ask' && await q(SAMENEED, a.id, text(body.need, 60).trim(), goal, now - 6e4).first()) return fail(409, 'just sent');
    } else if (old.animal !== a.id) return fail(400, 'bad id');
    else return json({ id, ...await reach(q, id), ...await seen(id) }); // the first reply got lost
    const ask = kind === 'ask' ? { need: text(body.need, 60).trim(), goal, had, cap: sponsor ? cap : 0, sponsor: cap ? sponsor : '', ...(body.urgent === true ? { urgent: 1 } : {}) } : null, prior = ask && await q('SELECT id,ask FROM updates WHERE animal=? AND ask IS NOT NULL ORDER BY made DESC LIMIT 1', a.id).first();
    const { results: to } = await q(FOLLOWERS, now, a.id, now).all(), chosen = new Set(); let guests = [];
    if (prior) { const o = JSON.parse(prior.ask); if (o.need.toLowerCase() === ask.need.toLowerCase() && o.goal === goal && !met(goal, progress(o, await q(SUMS, prior.id).first()).f)) { ask.root = o.root || prior.id; ask.had = o.had; } }
    if (ask) { const may = await reachable(q, to, id, a.space, a.id, now), s = await size(q, a.space, ask, ask.root || id, may.length, now); may.slice(0, s.n).forEach(x => chosen.add(x.id)); guests = may.slice(0, s.n).filter(x => x.other); ask.plan = planOf(s, to, may); }
    // One transaction. Everyone who is not asked gets the same news without the request.
    // Whatever changed since the list was read counts: a person who left or stopped gets nothing, and an animal that found a home sends nothing more.
    const rows = rowsFor(a, a.desk_name, say, ask, to, chosen, ask ? await lastGifts(q, a.id) : new Map(), now, token), more = rowsFor(a, a.desk_name, say, ask, guests, chosen, new Map(), now, token), live = `EXISTS (SELECT 1 FROM updates WHERE id=?) AND EXISTS (SELECT 1 FROM follows WHERE id=${v(0)} AND ended IS NULL)`, run = () => db.batch([
      q('INSERT INTO updates (id,animal,kind,body,ask,made) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM animals WHERE id=? AND home IS NULL)' + (ask ? ` AND NOT EXISTS (${SAMENEED})` : ''), id, a.id, kind, say, ask && JSON.stringify(ask), now, a.id, ...(ask ? [a.id, ask.need, goal, now - 6e4] : [])), ...(kind === 'home' ? [q('UPDATE animals SET home=? WHERE id=? AND home IS NULL', now, a.id), q("UPDATE cards SET monthly=2 WHERE monthly=1 AND id IN (SELECT p.card FROM posts p JOIN follows f ON f.id=p.follow LEFT JOIN updates u ON u.id=p.upd WHERE coalesce(u.animal,f.animal)=?)", a.id), q("DELETE FROM marks WHERE kind='monthly' AND space=? AND card IN (SELECT p.card FROM posts p JOIN follows f ON f.id=p.follow LEFT JOIN updates u ON u.id=p.upd WHERE coalesce(u.animal,f.animal)=?)", a.space, a.id)] : []), // a monthly gift was for this animal, so it ends too
      ...(ask?.root ? [q("UPDATE updates SET ask=json_set(ask,'$.over',1) WHERE animal=? AND id<>? AND ask IS NOT NULL AND coalesce(json_extract(ask,'$.root'),id)=?", a.id, id, ask.root)] : []), // the newest one carries the need on
      ...(ask ? requests(q, desk.id, desk.space, rows, now, live, id) : []),
      q(put('news', 3, `${live} AND NOT EXISTS (SELECT 1 FROM cards WHERE id=${v(1)}) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=? AND m.k=${v(2)} AND m.kind='stop' AND m.until>?)`), desk.id, desk.space, now, rows, id, desk.space, now),
      deliver(q, id, rows, now), ...(guests.length ? [...requests(q, desk.id, desk.space, more, now, live, id), deliver(q, id, more, now)] : []) // people who follow other animals get the request, not the news
    ]);
    try { if (!(await run())[0].meta.changes) return fail(409, (await q('SELECT home FROM animals WHERE id=?', a.id).first()).home ? 'already home' : 'just sent'); } catch (e) { if ((await q('SELECT animal FROM updates WHERE id=?', id).first())?.animal !== a.id) throw e; } // the same update twice at once: the other one went out
    return json({ id, ...await reach(q, id), ...await seen(id) });
  }
  // A pledge whose money never came. The rescuer takes it back, the sponsor's part goes with it, and the request opens again.
  if (route === 'GET animals/gifts' || route === 'POST animals/unpaid') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id) return fail(404, 'no such animal'); const ours = "SELECT p.card FROM posts p JOIN follows f ON f.id=p.follow LEFT JOIN updates u ON u.id=p.upd WHERE coalesce(u.animal,f.animal)=?";
    if (route === 'GET animals/gifts') return json({ gifts: (await q(`SELECT c.id,c.amount,c.answered,c.monthly,p.match FROM cards c JOIN posts p ON p.card=c.id WHERE c.answer='GAVE' AND c.id IN (${ours}) ORDER BY c.answered DESC LIMIT 50`, a.id).all()).results.map(g => ({ ...g, ref: g.id.slice(0, 6).toUpperCase() })) });
    const card = text(body.card, 20), [off] = await db.batch([q(`UPDATE cards SET answer=CASE WHEN mode='gift' THEN 'UNPAID' END, amount=NULL, monthly=0, answered=NULL WHERE id=? AND answer='GAVE' AND id IN (${ours})`, card, a.id), q(`UPDATE posts SET match=NULL WHERE card=? AND card IN (${ours})`, card, a.id), q(`DELETE FROM marks WHERE kind='monthly' AND card=? AND card IN (${ours})`, card, a.id), q("UPDATE updates SET ask=json_remove(ask,'$.over') WHERE ask IS NOT NULL AND id=(SELECT upd FROM posts WHERE card=?) AND animal=?", card, a.id)]); return off.meta.changes ? json({ ok: true }) : fail(404, 'no such gift');
  }
  // Three helpers for trying it out, on test desks only: made-up followers, a jump in time in which some of them answer, and the hourly job run by hand.
  if (route === 'POST animals/crowd') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id || !desk.sandbox) return fail(404, 'no such animal'); if (a.home) return fail(409, 'already home');
    const lang = LANGS.includes(body.lang) ? body.lang : 'en', n = (await q('SELECT count(*) n FROM follows WHERE animal=?', a.id).first()).n; let add = Math.min(body.past ? 160 : 100, MAX.test - n); if (add < 1 || body.past && n) return fail(429, 'this animal has enough followers');
    // The free database allows 100,000 rows written a day, and the opening example writes about 2,000. On a busy day it is smaller, never empty.
    if (body.past && (await q('SELECT count(*) n FROM desks WHERE sandbox=1 AND made>?', Date.now() - 864e5).first()).n > 15) add = 60;
    const some = Array.from({ length: add }, () => { const k = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); return [token(), k, parseInt(k.slice(-8), 16) % 5 ? 1 : 0]; }), rows = JSON.stringify(some), then = now - 90 * 864e5;
    const list = [q(`INSERT INTO follows (id,animal,desk,space,k,grp,lang,made) SELECT ${v(0)},?,?,?,${v(1)},${v(2)},?,? FROM json_each(?)`, a.id, a.desk, a.space, lang, body.past ? then : now, rows), q(`INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,${v(1)},'quiet','','',? FROM json_each(?) WHERE ${v(2)}=0`, a.space, FOREVER, rows), q(`INSERT INTO wider (space,k) SELECT ?,${v(1)} FROM json_each(?) WHERE key%2=0`, a.space, rows)];
    if (body.past) { // a request from three months ago: 100 made-up followers asked, one in ten gave
      const id = token(), es = lang === 'es', ask = { need: es ? 'Primera visita al veterinario' : 'First vet visit', goal: 250, had: 0, cap: 0, sponsor: '', over: 1 }, say = es ? 'Hoy he ido al veterinario. He sido muy valiente hasta que ha sacado el termómetro.' : 'I saw the vet today. I was very brave until the thermometer.', asked = new Set(some.filter(f => f[2]).slice(0, 100).map(f => f[0])), to = some.map(f => ({ id: f[0], k: f[1], lang })), old = JSON.parse(rowsFor(a, a.desk_name, say, ask, to, asked, new Map(), then, token)), yes = old.filter(o => o[4]).slice(0, Math.ceil(asked.size / 10)).map(o => o[1]), all = JSON.stringify(old);
      list.push(q('INSERT INTO updates (id,animal,kind,body,ask,made) VALUES (?,?,?,?,?,?)', id, a.id, 'ask', say, JSON.stringify(ask), then), q(put('ask', 4, `${v(4)}<>''`), a.desk, a.space, then, all), q(put('news', 3, `${v(4)}=''`), a.desk, a.space, then, all), deliver(q, id, all, then), q("UPDATE cards SET answer='GAVE',amount=25,monthly=0,answered=? WHERE id IN (SELECT value FROM json_each(?))", then + 2 * 864e5, JSON.stringify(yes)));
    }
    await db.batch(list); return json({ added: add });
  }
  if (route === 'POST waves') return desk.sandbox ? json({ sent: await nextWaves({ DB: db }, now, desk.space) }) : fail(404, 'no such route');
  if (route === 'POST skip') {
    if (!desk.sandbox) return fail(404, 'no such route'); const by = body.days === 5 ? WAIT : WINDOW, pets = {}; let gave = 0;
    // One in ten made-up followers says yes, most of them within five days. That is far more than real ones would, so that a small test shows something.
    const { results } = await q("SELECT c.id,u.id upd,u.ask,u.animal,json_extract(c.body,'$.l[1]') amount,c.made FROM cards c JOIN posts p ON p.card=c.id JOIN follows f ON f.id=p.follow JOIN updates u ON u.id=p.upd JOIN animals a ON a.id=u.animal WHERE c.space=? AND c.mode='ask' AND c.answer IS NULL AND c.stopped IS NULL AND f.grp=1 AND a.home IS NULL ORDER BY c.id", desk.space).all();
    // One query per need and one write for all of them: the free plan allows 50 queries a request.
    const said = results.filter(c => hash(c.id) < (by === WAIT && c.made > now - 864e5 ? .08 : .1)), state = {}, rows = [];
    for (const c of said) { const a = JSON.parse(c.ask), key = a.root || c.upd, s = state[key] ??= Object.keys(state).length < 12 ? { a, ...await q(SUMS, c.upd).first() } : { a, sum: a.goal, used: 0 }, { f } = progress(s.a, s), rest = money(s.a.goal - f); if (rest < 1) continue; const v = Math.min(c.amount || 25, rest), m = money(Math.max(0, Math.min(v, s.a.cap - s.used, rest - v))); s.sum += v; s.used += m; rows.push([c.id, v, m]); gave++; pets[c.animal] = (pets[c.animal] || 0) + 1; }
    const pay = JSON.stringify(rows), of = (i, id) => `(SELECT json_extract(value,'$[${i}]') FROM json_each(?1) WHERE json_extract(value,'$[0]')=${id})`; if (rows.length) await db.batch([q(`UPDATE cards SET answer='GAVE',monthly=0,answered=?2,amount=${of(1, 'cards.id')} WHERE answer IS NULL AND id IN (SELECT json_extract(value,'$[0]') FROM json_each(?1))`, pay, now), q(`UPDATE posts SET match=${of(2, 'posts.card')} WHERE card IN (SELECT json_extract(value,'$[0]') FROM json_each(?1))`, pay)]);
    await q("INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,'','clock','','',?) ON CONFLICT DO UPDATE SET until=until+excluded.until", desk.space, by).run(); return json({ gave, by: pets });
  }
  return null;
}
const reach = async (q, id) => { const r = await q("SELECT count(DISTINCT p.follow) sent, coalesce(sum(c.mode='ask'),0) asked, (SELECT json_extract(ask,'$.plan') FROM updates WHERE id=?1) plan FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd=?1", id).first(); return { sent: r.sent, asked: r.asked, ...(r.plan ? { plan: JSON.parse(r.plan) } : {}) }; };

// Following an animal. A visitor presses Follow; every update the rescuer writes reaches each follower as a postcard.
// Postcards are ordinary cards (api.js), so an answer, a stop and the 60-day limit work the same for followers and past donors.
import { ladder, learn, enough, hash } from '../site/engine.js';
export const WINDOW = 60 * 864e5, FOREVER = 9e15, LADDER = [10, 25, 50]; // for people who have never given
const SETTLED = 14 * 864e5, MAX = { animals: 30, followers: 500, updates: 60 }, KINDS = ['news', 'ask', 'home'], LANGS = ['en', 'ms', 'zh'];
const HI = { en: n => `Hello, it's ${n}`, ms: n => `Hai, ini ${n}`, zh: n => `你好！我是${n}` }, SIGN = { en: d => `With love from ${d}`, ms: d => `Salam sayang daripada ${d}`, zh: d => `${d} 敬上` };
const MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '), money = v => Math.round(+v * 100) / 100;
export const CLEAN = ['photos WHERE animal IN (SELECT id FROM animals WHERE space IN', 'posts WHERE follow IN (SELECT id FROM follows WHERE space IN', 'updates WHERE animal IN (SELECT id FROM animals WHERE space IN', 'follows WHERE (space IN', 'animals WHERE (space IN'];

// What one request for money has raised. The sponsor doubles gifts until the cap is used up or the need is met, whichever comes first.
// The same need sent again counts as one request: every repeat names the first update as its root.
const SAME = u => `(SELECT s.id FROM updates s JOIN updates o ON o.animal=s.animal WHERE o.id=${u} AND s.ask IS NOT NULL AND coalesce(json_extract(s.ask,'$.root'),s.id)=coalesce(json_extract(o.ask,'$.root'),o.id))`;
const SUMS = `SELECT coalesce(sum(c.amount),0) sum, coalesce(sum(p.match),0) used, count(c.id) gave FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('?')} AND c.answer='GAVE' AND c.mode='ask'`;
const progress = (ask, { sum, used, gave }) => { const f = money(ask.had + sum + used), short = Math.max(0, ask.goal - f); return { f, left: money(Math.max(0, Math.min(ask.cap - used, short / 2))), cap: money(Math.max(0, ask.cap - used)), gave }; };
export async function matching(q, card) {
  const u = await q('SELECT u.id,u.ask,p.follow,p.match,a.home,a.id pet,(SELECT 1 FROM photos WHERE animal=a.id) photo FROM posts p JOIN follows f ON f.id=p.follow JOIN animals a ON a.id=f.animal LEFT JOIN updates u ON u.id=p.upd WHERE p.card=?', card.id).first(); if (!u) return {};
  if (!u.ask || card.mode !== 'ask') return { inbox: u.follow, photo: u.photo ? u.pet : '' };
  const a = JSON.parse(u.ask), { f, left, cap } = progress(a, await q(SUMS, u.id).first()); return { inbox: u.follow, photo: u.photo ? u.pet : '', rest: money(a.goal - f), f, left, cap, sponsor: a.sponsor, match: u.match || 0, closed: u.home ? 'home' : f >= a.goal ? 'funded' : '' };
}
// Runs in the same transaction as the gift, after it, so the amount shown to the giver never changes later.
export const matchGift = (q, id) => q(`UPDATE posts SET match=(SELECT round(max(0,min(me.amount, json_extract(u.ask,'$.cap')-t.used, json_extract(u.ask,'$.goal')-json_extract(u.ask,'$.had')-t.sum-t.used)),2) FROM updates u, cards me, (SELECT coalesce(sum(c.amount),0) sum, coalesce(sum(p.match),0) used FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('(SELECT upd FROM posts WHERE card=?1)')} AND c.answer='GAVE' AND c.mode='ask') t WHERE u.id=posts.upd AND me.id=?1) WHERE card=?1 AND match IS NULL AND EXISTS (SELECT 1 FROM cards WHERE id=?1 AND answer='GAVE' AND mode='ask')`, id);

export async function follow({ route, path, body, q, db, mac, desk, now, json, fail, text, hashes, token }) {
  const animal = async id => q('SELECT a.*, d.name desk_name, d.sandbox, (SELECT 1 FROM photos WHERE animal=a.id) photo FROM animals a JOIN desks d ON d.id=a.desk WHERE a.id=?', id || '').first();
  const pub = a => ({ id: a.id, name: a.name, kind: a.kind, about: a.about, home: !!a.home, photo: a.photo ? a.id : '', from: a.sandbox ? '' : a.desk_name });
  const join = async (a, k, lang, demo) => {
    if (a.home) return fail(409, 'already home');
    const n = await q('SELECT count(*) n FROM follows WHERE animal=?', a.id).first(); if (n.n >= MAX.followers) return fail(429, 'this test animal has enough followers');
    // One person in five is never asked, by any rescuer. The draw comes from the person, so following a second animal does not change it.
    // Whoever tries the demo by hand can be asked but is not counted, or one visitor in five would never see a request.
    const old = await q('SELECT grp FROM follows WHERE space=? AND k=? LIMIT 1', a.space, k).first(), grp = old ? old.grp : demo && a.sandbox ? 2 : parseInt(k.slice(-8), 16) % 5 ? 1 : 0, id = token();
    const [made] = await db.batch([q(`INSERT INTO follows (id,animal,desk,space,k,grp,lang,made) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (animal,k) DO NOTHING`, id, a.id, a.desk, a.space, k, grp, lang, now),
      ...(grp ? [] : [q("INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,?,'quiet','','',?) ON CONFLICT DO NOTHING", a.space, k, FOREVER)])]);
    // Someone who only knows the address must not be handed that person's inbox, not even by way of a second animal. Coming back to an animal is done from its own inbox.
    return made.meta.changes ? json({ inbox: (await q('SELECT id FROM follows WHERE animal=? AND k=?', a.id, k).first()).id }) : fail(409, 'already following');
  };

  if (route === 'GET animals/photo') {
    const p = await q('SELECT data FROM photos WHERE animal=?', path[1]).first(); if (!p) return fail(404, 'no photo');
    return new Response(Uint8Array.from(atob(p.data), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400' } });
  }
  // What a sponsor's money did. The update's id is the secret in the link. It shows sums, never people.
  if (route === 'GET sponsors') {
    const u = await q('SELECT u.id,u.ask,u.made,a.id pet,a.name,a.kind,a.home,d.name desk_name,d.sandbox,(SELECT 1 FROM photos WHERE animal=a.id) photo FROM updates u JOIN animals a ON a.id=u.animal JOIN desks d ON d.id=a.desk WHERE u.id=?', path[1] || '').first(), ask = u?.ask && JSON.parse(u.ask); if (!ask?.sponsor) return fail(404, 'no such sponsor');
    const s = await q(SUMS, u.id).first(), t = await q(`SELECT count(*) n FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd IN ${SAME('?')} AND c.mode='ask'`, u.id).first();
    return json({ sponsor: ask.sponsor, name: u.name, kind: u.kind, photo: u.photo ? u.pet : '', home: !!u.home, need: ask.need, goal: ask.goal, had: ask.had, cap: ask.cap, given: money(s.sum), used: money(s.used), gave: s.gave, told: t.n, open: !u.home && progress(ask, s).f < ask.goal, sandbox: !!u.sandbox, from: u.sandbox ? '' : u.desk_name });
  }
  if (route === 'GET animals' && path[1]) {
    const a = await animal(path[1]); if (!a) return fail(404, 'no such animal');
    const { results } = await q("SELECT body,kind,made FROM updates WHERE animal=? ORDER BY made DESC LIMIT 5", a.id).all(); return json({ ...pub(a), news: results });
  }
  if (route === 'POST animals/follow') {
    const a = await animal(path[1]), h = hashes([body.who])[0]; if (!a) return fail(404, 'no such animal'); if (!h) return fail(400, 'bad follower');
    if (!a.sandbox) return fail(501, 'real followers must confirm their address by email first'); // anyone could type someone else's address
    return join(a, await mac(a.space, h), LANGS.includes(body.lang) ? body.lang : 'en', body.demo === true);
  }

  // The follower's side. The inbox id is the only secret, 120 random bits.
  if (path[0] === 'follows') {
    const f = await q('SELECT * FROM follows WHERE id=?', path[1] || '').first(); if (!f) return fail(404, 'no such inbox'); const a = await animal(f.animal), mine = "kind='stop' AND card IN (SELECT id FROM follows WHERE k=? AND space=? UNION SELECT p.card FROM posts p JOIN follows g ON g.id=p.follow WHERE g.k=? AND g.space=?)";
    if (route === 'GET follows') {
      const [cards, others, stop] = await Promise.all([
        q('SELECT c.id,c.mode,c.body,c.made,c.answer,c.amount,c.monthly,p.match,u.kind FROM posts p JOIN cards c ON c.id=p.card LEFT JOIN updates u ON u.id=p.upd WHERE p.follow=? ORDER BY c.made DESC, c.id', f.id).all(),
        q('SELECT id,name,kind,about,(SELECT animal FROM photos WHERE animal=animals.id) photo FROM animals WHERE space=? AND home IS NULL AND id NOT IN (SELECT animal FROM follows WHERE k=?) ORDER BY made LIMIT 6', f.space, f.k).all(), q("SELECT 1 x FROM marks WHERE space=? AND k=? AND kind='stop' AND until>?", f.space, f.k, now).first()]);
      // The latest request stays within reach until it is answered or closed, however much news came after it.
      const last = cards.results.find(c => c.mode === 'ask'), ask = last ? await matching(q, last) : {}; return json({ animal: pub(a), open: last && !last.answer && !ask.closed ? last.id : '', closed: ask.closed || '', sponsor: ask.sponsor || '', lang: f.lang, ended: !!f.ended, stopped: !!stop, cards: cards.results.map(c => ({ id: c.id, mode: c.mode, kind: c.kind, made: c.made, answer: c.answer, amount: c.amount, monthly: c.monthly === 1, over: c.monthly === 2, match: c.match || 0, ...JSON.parse(c.body) })), others: others.results });
    }
    if (route === 'POST follows/leave') { await q('UPDATE follows SET ended=? WHERE id=?', now, f.id).run(); return json({ ok: true }); }
    if (route === 'POST follows/stop') { await q("INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,?,'stop',?,?,?) ON CONFLICT DO NOTHING", f.space, f.k, f.desk, f.id, FOREVER).run(); return json({ ok: true }); }
    // Coming back lifts the stops this person made from a followed animal, not one they gave a shelter some other way.
    if (route === 'POST follows/resume') { await db.batch([q('UPDATE follows SET ended=NULL WHERE id=?', f.id), q(`DELETE FROM marks WHERE space=? AND k=? AND ${mine}`, f.space, f.k, f.k, f.space, f.k, f.space), q('UPDATE cards SET stopped=NULL WHERE id IN (SELECT p.card FROM posts p JOIN follows g ON g.id=p.follow WHERE g.k=? AND g.space=?)', f.k, f.space)]); return json({ ok: true }); }
    if (route === 'POST follows/next') { const n = await animal(text(body.animal, 20)); return n && n.space === f.space ? join(n, f.k, f.lang) : fail(404, 'no such animal'); }
    if (route === 'POST follows/unmonthly') { const own = 'SELECT card FROM posts WHERE follow=?'; await db.batch([q(`UPDATE cards SET monthly=0 WHERE id IN (${own})`, f.id), q(`DELETE FROM marks WHERE kind='monthly' AND card IN (${own})`, f.id)]); return json({ ok: true }); }
    // A gift nobody asked for. Open to everyone, also to the people who are never asked.
    if (route === 'POST follows/give') {
      const v = money(body.amount), id = /^[\w-]{20}$/.test(body.id) ? body.id : token(); if (!(v >= 1 && v <= 1e4)) return fail(400, 'bad amount');
      await db.batch([q("INSERT INTO cards (id,desk,space,donor,who,mode,body,made,answer,amount,monthly,answered) VALUES (?,?,?,?,?,'gift',?,?,'GAVE',?,0,?) ON CONFLICT DO NOTHING", id, f.desk, f.space, f.k, 'f:' + f.id, JSON.stringify({ a: a.name, k: a.kind, w: f.lang }), now, v, now), q("INSERT INTO posts (card,follow,upd,made) SELECT id,?,'',? FROM cards WHERE id=? AND who=? ON CONFLICT DO NOTHING", f.id, now, id, 'f:' + f.id)]);
      const c = await q("SELECT amount FROM cards WHERE id=? AND who=? AND mode='gift'", id, 'f:' + f.id).first(); return c ? json({ ok: true, amount: c.amount }) : fail(400, 'bad id');
    }
    return fail(404, 'no such route');
  }

  if (!desk) return null;
  if (route === 'POST animals') {
    if (!text(body.name, 40).trim()) return fail(400, 'an animal needs a name'); if (desk.sandbox && (await q('SELECT count(*) n FROM animals WHERE desk=?', desk.id).first()).n >= MAX.animals) return fail(429, 'this test desk is full');
    const photo = typeof body.photo === 'string' ? body.photo : ''; if (photo && !(photo.length <= 1e5 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo) && photo.length % 4 === 0)) return fail(400, 'bad photo');
    const id = token(); await db.batch([q('INSERT INTO animals (id,desk,space,name,kind,about,made) VALUES (?,?,?,?,?,?,?)', id, desk.id, desk.space, text(body.name, 40).trim(), body.kind === 'cat' ? 'cat' : 'dog', text(body.about, 300), now), ...(photo ? [q('INSERT INTO photos (animal,data) VALUES (?,?)', id, photo)] : [])]); return json({ id });
  }
  if (route === 'GET animals') {
    const [list, tally, asks] = await Promise.all([
      q("SELECT a.id,a.name,a.kind,a.about,a.home,(SELECT animal FROM photos WHERE animal=a.id) photo,(SELECT count(*) FROM follows f WHERE f.animal=a.id AND f.ended IS NULL) followers,(SELECT coalesce(sum(c.amount),0) FROM follows f JOIN posts p ON p.follow=f.id JOIN cards c ON c.id=p.card WHERE f.animal=a.id AND c.answer='GAVE') raised FROM animals a WHERE a.desk=? ORDER BY a.made", desk.id).all(),
      // Counted per person, however many animals they follow.
      q("SELECT f.grp, count(DISTINCT f.k) people, count(DISTINCT CASE WHEN c.answer='GAVE' THEN f.k END) gave, coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) amount FROM follows f LEFT JOIN posts p ON p.follow=f.id LEFT JOIN cards c ON c.id=p.card WHERE f.desk=? GROUP BY f.grp", desk.id).all(),
      q("SELECT u.id,u.animal,u.ask,coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) sum,coalesce(sum(p.match),0) used,coalesce(sum(c.answer='GAVE'),0) gave FROM updates u JOIN animals a ON a.id=u.animal LEFT JOIN posts p ON p.upd=u.id LEFT JOIN cards c ON c.id=p.card AND c.mode='ask' WHERE a.desk=? AND u.ask IS NOT NULL GROUP BY u.id ORDER BY u.made", desk.id).all()]);
    const tot = {}, need = new Map(asks.results.map(u => { const a = JSON.parse(u.ask), s = tot[a.root || u.id] ??= { sum: 0, used: 0, gave: 0 }; for (const k in s) s[k] += u[k]; return [u.animal, { id: u.id, need: a.need, goal: a.goal, sponsor: a.sponsor, used: money(s.used), ...progress(a, s) }]; })); // the latest request of each animal
    const g = n => { const r = tally.results.find(x => x.grp === n) || {}; return { people: r.people || 0, gave: r.gave || 0, amount: r.amount || 0 }; }; return json({ animals: list.results.map(a => ({ ...a, need: need.get(a.id) || null })), asked: g(1), never: g(0), you: g(2) });
  }
  if (route === 'POST animals/updates') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id) return fail(404, 'no such animal');
    const id = /^[\w-]{20}$/.test(body.id) ? body.id : token(), kind = body.kind, say = text(body.body, 260).trim(), goal = money(body.goal), had = money(body.had || 0), cap = money(body.cap || 0), sponsor = text(body.sponsor, 60).trim();
    const old = await q('SELECT animal FROM updates WHERE id=?', id).first();
    if (!old) {
      if (!KINDS.includes(kind) || !say) return fail(400, 'bad update'); if (a.home) return fail(409, 'already home');
      if (kind === 'ask' && !(text(body.need, 60).trim() && goal >= 1 && goal <= 1e6 && had >= 0 && had < goal && cap >= 0 && cap <= 1e6)) return fail(400, 'a request needs what it is for and a cost');
      if (kind !== 'home' && (await q('SELECT count(*) n FROM updates WHERE animal=?', a.id).first()).n >= MAX.updates) return fail(429, 'too many updates');
    } else if (old.animal !== a.id) return fail(400, 'bad id');
    else return json({ id, ...await reach(q, id) }); // the first reply got lost
    const ask = kind === 'ask' ? { need: text(body.need, 60).trim(), goal, had, cap: sponsor ? cap : 0, sponsor: cap ? sponsor : '' } : null, prior = ask && await q('SELECT id,ask FROM updates WHERE animal=? AND ask IS NOT NULL ORDER BY made DESC LIMIT 1', a.id).first(), date = new Date(now), d = `${date.getUTCDate()} ${MON[date.getUTCMonth()]}`;
    const { results: to } = await q("SELECT id,k,lang,grp,EXISTS (SELECT 1 FROM posts p WHERE p.follow=f.id AND p.upd<>'') had,EXISTS (SELECT 1 FROM marks m WHERE m.space=f.space AND m.k=f.k AND m.until>? AND m.kind<>'quiet') busy FROM follows f WHERE animal=? AND ended IS NULL AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=f.space AND m.k=f.k AND m.kind='stop' AND m.until>?)", now, a.id, now).all();
    if (prior) { const o = JSON.parse(prior.ask); if (o.need.toLowerCase() === ask.need.toLowerCase() && o.goal === goal && progress(o, await q(SUMS, prior.id).first()).f < goal) { ask.root = o.root || prior.id; ask.had = o.had; } }
    // Only as many people are asked as the need should take. Which ones is a draw, so nobody is picked for having given before. Whoever tries the demo by hand comes first, or they might never see a request.
    const chosen = new Set(); if (ask) {
      const may = to.filter(f => f.grp > 0 && f.had && !f.busy).sort((x, y) => (y.grp === 2) - (x.grp === 2) || hash(x.id + id) - hash(y.id + id)), { results } = await q("SELECT u.id,u.ask,a.home,coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) sum,coalesce(sum(p.match),0) used,sum(f.grp=1) n,coalesce(sum(f.grp=1 AND c.answer='GAVE'),0) yes,coalesce(sum(CASE WHEN f.grp=1 AND c.answer='GAVE' THEN c.amount END),0) got FROM updates u JOIN animals a ON a.id=u.animal JOIN posts p ON p.upd=u.id JOIN cards c ON c.id=p.card AND c.mode='ask' JOIN follows f ON f.id=p.follow WHERE a.space=? AND u.made<? GROUP BY u.id ORDER BY u.made DESC LIMIT 200", a.space, now - SETTLED).all();
      const needs = {}; for (const u of results) { const o = JSON.parse(u.ask), d = needs[o.root || u.id] ??= { ask: o, home: u.home, sum: 0, used: 0, n: 0, yes: 0, got: 0 }; for (const k of ['sum', 'used', 'n', 'yes', 'got']) d[k] += u[k]; }
      const past = Object.values(needs).map(d => ({ asked: d.n, gave: d.yes, sum: d.got, closed: !!d.home || progress(d.ask, d).f >= d.ask.goal }));
      const s = prior && ask.root ? await q(SUMS, prior.id).first() : { sum: 0, used: 0, gave: 0 }, { f, cap: pot } = progress(ask, s), rest = Math.max(1, goal - f), mine = Math.max(rest / 2, rest - pot), know = learn(past), size = enough(mine, know, may.length); // `mine` is what followers must give once the sponsor has doubled what it can
      may.slice(0, size.n).forEach(x => chosen.add(x.id)); ask.plan = { covered: size.covered, spare: may.length - size.n, first: to.filter(x => x.grp > 0 && !x.had).length, busy: to.filter(x => x.grp > 0 && x.had && x.busy).length, quiet: to.filter(x => !x.grp).length, from: past.reduce((n, d) => n + d.asked, 0), rate: +know.rate.toFixed(5) };
    }
    // Someone who has given is offered amounts around their last gift. On real donors that predicted the next gift better than our model did (analysis/train.py).
    // Only gifts made from this same inbox count: whoever follows with someone else's address must not learn what that person gave.
    const { results: gave } = ask ? await q("SELECT follow,amount FROM (SELECT p.follow,c.amount,row_number() OVER (PARTITION BY p.follow ORDER BY c.answered DESC,c.id) n FROM posts p JOIN cards c ON c.id=p.card JOIN follows f ON f.id=p.follow WHERE f.animal=? AND c.answer='GAVE') WHERE n=1", a.id).all() : { results: [] }, last = new Map(gave.map(g => [g.follow, g.amount]));
    const rows = JSON.stringify(to.map(f => { const base = { g: HI[f.lang](a.name).slice(0, 90), b: say, s: SIGN[f.lang](a.desk_name).slice(0, 70), a: a.name, k: a.kind, w: f.lang, d }; return [f.id, token(), f.k, JSON.stringify({ ...base, l: 0 }), chosen.has(f.id) ? JSON.stringify({ ...base, l: last.has(f.id) ? ladder(last.get(f.id)) : LADDER, n: ask.need, r: goal, f: ask.had }) : '']; }));
    const v = i => `json_extract(value,'$[${i}]')`, put = (mode, i, where) => `INSERT INTO cards (id,desk,space,donor,who,mode,body,made) SELECT ${v(1)},?,?,${v(2)},'f:'||${v(0)},'${mode}',${v(i)},? FROM json_each(?) WHERE ${where}`;
    // One transaction. The request goes to followers who may be asked, have had a postcard before, and whom nobody has asked in 60 days. Everyone else gets the same news without it.
    // Whatever changed since the list was read counts: a person who left or stopped gets nothing, and an animal that found a home sends nothing more.
    const live = `EXISTS (SELECT 1 FROM updates WHERE id=?) AND EXISTS (SELECT 1 FROM follows WHERE id=${v(0)} AND ended IS NULL)`, run = () => db.batch([
      q('INSERT INTO updates (id,animal,kind,body,ask,made) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM animals WHERE id=? AND home IS NULL)', id, a.id, kind, say, ask && JSON.stringify(ask), now, a.id), ...(kind === 'home' ? [q('UPDATE animals SET home=? WHERE id=? AND home IS NULL', now, a.id), q("UPDATE cards SET monthly=2 WHERE monthly=1 AND id IN (SELECT p.card FROM posts p JOIN follows f ON f.id=p.follow WHERE f.animal=?)", a.id), q("DELETE FROM marks WHERE kind='monthly' AND space=? AND card IN (SELECT p.card FROM posts p JOIN follows f ON f.id=p.follow WHERE f.animal=?)", a.space, a.id)] : []), // a monthly gift was for this animal, so it ends too
      ...(ask ? [q(put('ask', 4, `${v(4)}<>'' AND ${live} AND EXISTS (SELECT 1 FROM follows f JOIN posts p ON p.follow=f.id WHERE f.id=${v(0)} AND f.grp>0 AND p.upd<>'') AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=? AND m.k=${v(2)} AND m.until>?)`), desk.id, desk.space, now, rows, id, desk.space, now),
        q(`INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,${v(2)},'ask',?,${v(1)},? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM cards WHERE id=${v(1)})`, desk.space, desk.id, now + WINDOW, rows)] : []),
      q(put('news', 3, `${live} AND NOT EXISTS (SELECT 1 FROM cards WHERE id=${v(1)}) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=? AND m.k=${v(2)} AND m.kind='stop' AND m.until>?)`), desk.id, desk.space, now, rows, id, desk.space, now),
      q(`INSERT INTO posts (card,follow,upd,made) SELECT ${v(1)},${v(0)},?,? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM cards WHERE id=${v(1)})`, id, now, rows)
    ]);
    try { if (!(await run())[0].meta.changes) return fail(409, 'already home'); } catch (e) { if ((await q('SELECT animal FROM updates WHERE id=?', id).first())?.animal !== a.id) throw e; } // the same update twice at once: the other one went out
    return json({ id, ...await reach(q, id) });
  }
  // A pledge whose money never came. The rescuer takes it back, the sponsor's part goes with it, and the request opens again.
  if (route === 'GET animals/gifts' || route === 'POST animals/unpaid') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id) return fail(404, 'no such animal'); const ours = "SELECT p.card FROM posts p JOIN follows f ON f.id=p.follow WHERE f.animal=?";
    if (route === 'GET animals/gifts') return json({ gifts: (await q(`SELECT c.id,c.amount,c.answered,c.monthly,p.match FROM cards c JOIN posts p ON p.card=c.id WHERE c.answer='GAVE' AND c.id IN (${ours}) ORDER BY c.answered DESC LIMIT 50`, a.id).all()).results });
    const [off] = await db.batch([q(`UPDATE cards SET answer=CASE WHEN mode='gift' THEN 'UNPAID' END, amount=NULL, monthly=0, answered=NULL WHERE id=? AND answer='GAVE' AND id IN (${ours})`, text(body.card, 20), a.id), q(`UPDATE posts SET match=NULL WHERE card=? AND card IN (${ours})`, text(body.card, 20), a.id), q(`DELETE FROM marks WHERE kind='monthly' AND card=? AND card IN (${ours})`, text(body.card, 20), a.id)]); return off.meta.changes ? json({ ok: true }) : fail(404, 'no such gift');
  }
  // Two helpers for trying it out, on test desks only: made-up followers, and a jump of 60 days in which some of them answer.
  if (route === 'POST animals/crowd') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id || !desk.sandbox) return fail(404, 'no such animal'); if (a.home) return fail(409, 'already home');
    const n = (await q('SELECT count(*) n FROM follows WHERE animal=?', a.id).first()).n, add = Math.min(100, MAX.followers - n); if (add < 1) return fail(429, 'this test animal has enough followers');
    const rows = await Promise.all(Array.from({ length: add }, async () => { const k = await mac(a.space, token()); return [token(), k, parseInt(k.slice(-8), 16) % 5 ? 1 : 0]; })), v = i => `json_extract(value,'$[${i}]')`;
    await db.batch([q(`INSERT INTO follows (id,animal,desk,space,k,grp,lang,made) SELECT ${v(0)},?,?,?,${v(1)},${v(2)},'en',? FROM json_each(?)`, a.id, a.desk, a.space, now, JSON.stringify(rows)), q(`INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,${v(1)},'quiet','','',? FROM json_each(?) WHERE ${v(2)}=0`, a.space, FOREVER, JSON.stringify(rows))]); return json({ added: add });
  }
  if (route === 'POST skip') {
    if (!desk.sandbox) return fail(404, 'no such route'); let gave = 0;
    // One in ten made-up followers says yes. That is far more than real ones would, so that a small test shows something.
    const { results } = await q("SELECT c.id,u.id upd,u.ask,json_extract(c.body,'$.l[1]') amount FROM cards c JOIN posts p ON p.card=c.id JOIN follows f ON f.id=p.follow JOIN updates u ON u.id=p.upd JOIN animals a ON a.id=u.animal WHERE c.space=? AND c.mode='ask' AND c.answer IS NULL AND c.stopped IS NULL AND f.grp=1 AND a.home IS NULL ORDER BY c.id", desk.space).all();
    // One query per need and one write for all of them: the free plan allows 50 queries a request.
    const said = results.filter(c => hash(c.id) < .1), state = {}, rows = [];
    for (const c of said) { const a = JSON.parse(c.ask), key = a.root || c.upd, s = state[key] ??= Object.keys(state).length < 20 ? { a, ...await q(SUMS, c.upd).first() } : { a, sum: a.goal, used: 0 }, { f } = progress(s.a, s), rest = money(s.a.goal - f); if (rest < 1) continue; const v = Math.min(c.amount || 25, rest), m = money(Math.max(0, Math.min(v, s.a.cap - s.used, rest - v))); s.sum += v; s.used += m; rows.push([c.id, v, m]); gave++; }
    const pay = JSON.stringify(rows), of = (i, id) => `(SELECT json_extract(value,'$[${i}]') FROM json_each(?1) WHERE json_extract(value,'$[0]')=${id})`; if (rows.length) await db.batch([q(`UPDATE cards SET answer='GAVE',monthly=0,answered=?2,amount=${of(1, 'cards.id')} WHERE answer IS NULL AND id IN (SELECT json_extract(value,'$[0]') FROM json_each(?1))`, pay, now), q(`UPDATE posts SET match=${of(2, 'posts.card')} WHERE card IN (SELECT json_extract(value,'$[0]') FROM json_each(?1))`, pay)]);
    const mine = 'space=?', back = (t, col, w = mine) => q(`UPDATE ${t} SET ${col}=${col}-? WHERE ${col} IS NOT NULL AND ${w}`, WINDOW, desk.space), pets = 'animal IN (SELECT id FROM animals WHERE space=?)';
    await db.batch([...['made', 'answered', 'stopped'].map(c => back('cards', c)), ...['made', 'ended'].map(c => back('follows', c)), back('animals', 'made'), back('animals', 'home'), back('updates', 'made', pets), back('posts', 'made', 'follow IN (SELECT id FROM follows WHERE space=?)'), q('UPDATE marks SET until=until-? WHERE space=? AND until<?', WINDOW, desk.space, 4e15)]); return json({ gave });
  }
  return null;
}
const reach = async (q, id) => { const r = await q("SELECT count(*) sent, coalesce(sum(c.mode='ask'),0) asked, (SELECT json_extract(ask,'$.plan') FROM updates WHERE id=?1) plan FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd=?1", id).first(); return { sent: r.sent, asked: r.asked, ...(r.plan ? { plan: JSON.parse(r.plan) } : {}) }; };

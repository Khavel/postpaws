// Following an animal. A visitor presses Follow; every update the rescuer writes reaches each follower as a postcard.
// Postcards are ordinary cards (api.js), so an answer, a stop and the 60-day limit work the same for followers and past donors.
export const WINDOW = 60 * 864e5, FOREVER = 9e15, LADDER = [10, 25, 50];
const MAX = { animals: 30, followers: 500, updates: 60 }, KINDS = ['news', 'ask', 'home'], LANGS = ['en', 'ms', 'zh'];
const HI = { en: n => `Hello, it's ${n}`, ms: n => `Hai, ini ${n}`, zh: n => `你好!我是${n}` }, SIGN = { en: d => `With love from ${d}`, ms: d => `Salam sayang daripada ${d}`, zh: d => `${d} 敬上` };
const MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '), money = v => Math.round(+v * 100) / 100;
export const CLEAN = ['posts WHERE follow IN (SELECT id FROM follows WHERE space IN', 'updates WHERE animal IN (SELECT id FROM animals WHERE space IN', 'follows WHERE (space IN', 'animals WHERE (space IN'];

// What one request for money has raised. The sponsor doubles gifts in the order they came until the cap is used up.
export async function matching(q, card) {
  const u = await q('SELECT u.id,u.ask,p.follow FROM posts p LEFT JOIN updates u ON u.id=p.upd WHERE p.card=?', card.id).first(); if (!u) return {};
  if (!u.ask || card.mode !== 'ask') return { inbox: u.follow };
  const a = JSON.parse(u.ask), { results } = await q("SELECT c.id,c.amount FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd=? AND c.answer='GAVE' ORDER BY c.answered,c.id", u.id).all();
  let sum = 0, used = 0, match = 0; for (const g of results) { const m = Math.min(g.amount, Math.max(0, a.cap - used)); if (g.id === card.id) match = m; sum += g.amount; used += m; }
  return { inbox: u.follow, f: money(a.had + sum + used), sponsor: a.sponsor, left: money(Math.max(0, a.cap - used)), match: money(match) };
}

export async function follow({ route, path, body, q, db, mac, desk, now, json, fail, text, hashes, token }) {
  const animal = async id => q('SELECT a.*, d.name desk_name, d.sandbox FROM animals a JOIN desks d ON d.id=a.desk WHERE a.id=?', id || '').first();
  const pub = a => ({ id: a.id, name: a.name, kind: a.kind, about: a.about, home: !!a.home, from: a.sandbox ? '' : a.desk_name });
  const join = async (a, k, lang, demo) => {
    if (a.home) return fail(409, 'already home');
    const n = await q('SELECT count(*) n FROM follows WHERE animal=?', a.id).first(); if (n.n >= MAX.followers) return fail(429, 'this test animal has enough followers');
    // One person in five is never asked. The draw comes from the person, not the animal, so following a second animal does not change it.
    // Whoever tries the demo by hand is always in the group that can be asked, or one visitor in five would never see a request.
    const grp = demo && a.sandbox || parseInt(k.slice(-8), 16) % 5 ? 1 : 0;
    await q('INSERT INTO follows (id,animal,desk,space,k,grp,lang,made) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (animal,k) DO UPDATE SET ended=NULL', token(), a.id, a.desk, a.space, k, grp, lang, now).run();
    return json({ inbox: (await q('SELECT id FROM follows WHERE animal=? AND k=?', a.id, k).first()).id });
  };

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
        q('SELECT c.id,c.mode,c.body,c.made,c.answer,c.amount,u.kind FROM posts p JOIN cards c ON c.id=p.card LEFT JOIN updates u ON u.id=p.upd WHERE p.follow=? ORDER BY c.made DESC, c.id', f.id).all(),
        q('SELECT id,name,kind,about FROM animals WHERE space=? AND home IS NULL AND id NOT IN (SELECT animal FROM follows WHERE k=? AND ended IS NULL) ORDER BY made LIMIT 6', f.space, f.k).all(), q("SELECT 1 x FROM marks WHERE space=? AND k=? AND kind='stop' AND until>?", f.space, f.k, now).first()]);
      return json({ animal: pub(a), lang: f.lang, ended: !!f.ended, stopped: !!stop, cards: cards.results.map(c => ({ id: c.id, mode: c.mode, kind: c.kind, made: c.made, answer: c.answer, amount: c.amount, ...JSON.parse(c.body) })), others: others.results });
    }
    if (route === 'POST follows/leave') { await q('UPDATE follows SET ended=? WHERE id=?', now, f.id).run(); return json({ ok: true }); }
    if (route === 'POST follows/stop') { await q("INSERT INTO marks (space,k,kind,desk,card,until) VALUES (?,?,'stop',?,?,?) ON CONFLICT DO NOTHING", f.space, f.k, f.desk, f.id, FOREVER).run(); return json({ ok: true }); }
    // Coming back lifts the stops this person made from a followed animal, not one they gave a shelter some other way.
    if (route === 'POST follows/resume') { await db.batch([q('UPDATE follows SET ended=NULL WHERE id=?', f.id), q(`DELETE FROM marks WHERE space=? AND k=? AND ${mine}`, f.space, f.k, f.k, f.space, f.k, f.space), q('UPDATE cards SET stopped=NULL WHERE id IN (SELECT p.card FROM posts p JOIN follows g ON g.id=p.follow WHERE g.k=? AND g.space=?)', f.k, f.space)]); return json({ ok: true }); }
    if (route === 'POST follows/next') { const n = await animal(text(body.animal, 20)); return n && n.space === f.space ? join(n, f.k, f.lang, f.grp === 1) : fail(404, 'no such animal'); }
    // A gift nobody asked for. Open to everyone, also to the people who are never asked.
    if (route === 'POST follows/give') {
      const v = money(body.amount), id = /^[\w-]{20}$/.test(body.id) ? body.id : token(); if (!(v >= 1 && v <= 1e4)) return fail(400, 'bad amount');
      await db.batch([q("INSERT INTO cards (id,desk,space,donor,who,mode,body,made,answer,amount,monthly,answered) VALUES (?,?,?,?,?,'gift',?,?,'GAVE',?,0,?) ON CONFLICT DO NOTHING", id, f.desk, f.space, f.k, 'f:' + f.id, JSON.stringify({ a: a.name, k: a.kind, w: f.lang }), now, v, now), q("INSERT INTO posts (card,follow,upd,made) VALUES (?,?,'',?) ON CONFLICT DO NOTHING", id, f.id, now)]); return json({ ok: true, amount: v });
    }
    return fail(404, 'no such route');
  }

  if (!desk) return null;
  if (route === 'POST animals') {
    if (!text(body.name, 40).trim()) return fail(400, 'an animal needs a name'); if (desk.sandbox && (await q('SELECT count(*) n FROM animals WHERE desk=?', desk.id).first()).n >= MAX.animals) return fail(429, 'this test desk is full');
    const id = token(); await q('INSERT INTO animals (id,desk,space,name,kind,about,made) VALUES (?,?,?,?,?,?,?)', id, desk.id, desk.space, text(body.name, 40).trim(), body.kind === 'cat' ? 'cat' : 'dog', text(body.about, 300), now).run(); return json({ id });
  }
  if (route === 'GET animals') {
    const [list, tally] = await Promise.all([
      q("SELECT a.id,a.name,a.kind,a.about,a.home,(SELECT count(*) FROM follows f WHERE f.animal=a.id AND f.ended IS NULL) followers,(SELECT coalesce(sum(c.amount),0) FROM follows f JOIN posts p ON p.follow=f.id JOIN cards c ON c.id=p.card WHERE f.animal=a.id AND c.answer='GAVE') raised FROM animals a WHERE a.desk=? ORDER BY a.made", desk.id).all(),
      // Counted per person, however many animals they follow.
      q("SELECT f.grp, count(DISTINCT f.k) people, count(DISTINCT CASE WHEN c.answer='GAVE' THEN f.k END) gave, coalesce(sum(CASE WHEN c.answer='GAVE' THEN c.amount END),0) amount FROM follows f LEFT JOIN posts p ON p.follow=f.id LEFT JOIN cards c ON c.id=p.card WHERE f.desk=? GROUP BY f.grp", desk.id).all()]);
    const g = n => { const r = tally.results.find(x => x.grp === n) || {}; return { people: r.people || 0, gave: r.gave || 0, amount: r.amount || 0 }; }; return json({ animals: list.results, asked: g(1), never: g(0) });
  }
  if (route === 'POST animals/updates') {
    const a = await animal(path[1]); if (!a || a.desk !== desk.id) return fail(404, 'no such animal');
    const id = /^[\w-]{20}$/.test(body.id) ? body.id : token(), kind = body.kind, say = text(body.body, 260).trim(), goal = money(body.goal), had = money(body.had || 0), cap = money(body.cap || 0), sponsor = text(body.sponsor, 60).trim();
    const old = await q('SELECT animal FROM updates WHERE id=?', id).first();
    if (!old) {
      if (!KINDS.includes(kind) || !say) return fail(400, 'bad update'); if (a.home) return fail(409, 'already home');
      if (kind === 'ask' && !(text(body.need, 60).trim() && goal >= 1 && goal <= 1e6 && had >= 0 && had < goal && cap >= 0 && cap <= 1e6)) return fail(400, 'a request needs what it is for and a cost');
      if ((await q('SELECT count(*) n FROM updates WHERE animal=?', a.id).first()).n >= MAX.updates) return fail(429, 'too many updates');
    } else if (old.animal !== a.id) return fail(400, 'bad id');
    else return json({ id, ...await reach(q, id) }); // the first reply got lost
    const ask = kind === 'ask' ? { need: text(body.need, 60).trim(), goal, had, cap: sponsor ? cap : 0, sponsor: cap ? sponsor : '' } : null, date = new Date(now), d = `${date.getUTCDate()} ${MON[date.getUTCMonth()]}`;
    const { results: to } = await q("SELECT id,k,lang FROM follows f WHERE animal=? AND ended IS NULL AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=f.space AND m.k=f.k AND m.kind='stop' AND m.until>?)", a.id, now).all();
    const rows = JSON.stringify(to.map(f => { const base = { g: HI[f.lang](a.name).slice(0, 90), b: say, s: SIGN[f.lang](a.desk_name).slice(0, 70), a: a.name, k: a.kind, w: f.lang, d }; return [f.id, token(), f.k, JSON.stringify({ ...base, l: 0 }), ask ? JSON.stringify({ ...base, l: LADDER, n: ask.need, r: goal, f: had }) : '']; }));
    const v = i => `json_extract(value,'$[${i}]')`, put = (mode, i, where) => `INSERT INTO cards (id,desk,space,donor,who,mode,body,made) SELECT ${v(1)},?,?,${v(2)},'f:'||${v(0)},'${mode}',${v(i)},? FROM json_each(?) WHERE ${where}`;
    // One transaction. The request goes to followers who may be asked, have had a postcard before, and whom nobody has asked in 60 days. Everyone else gets the same news without it.
    await db.batch([
      q('INSERT INTO updates (id,animal,kind,body,ask,made) VALUES (?,?,?,?,?,?)', id, a.id, kind, say, ask && JSON.stringify(ask), now), ...(kind === 'home' ? [q('UPDATE animals SET home=? WHERE id=?', now, a.id)] : []),
      ...(ask ? [q(put('ask', 4, `EXISTS (SELECT 1 FROM follows f JOIN posts p ON p.follow=f.id WHERE f.id=${v(0)} AND f.grp=1) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=? AND m.k=${v(2)} AND m.until>?)`), desk.id, desk.space, now, rows, desk.space, now),
        q(`INSERT INTO marks (space,k,kind,desk,card,until) SELECT ?,${v(2)},'ask',?,${v(1)},? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM cards WHERE id=${v(1)})`, desk.space, desk.id, now + WINDOW, rows)] : []),
      q(put('news', 3, `NOT EXISTS (SELECT 1 FROM cards WHERE id=${v(1)}) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.space=? AND m.k=${v(2)} AND m.kind='stop' AND m.until>?)`), desk.id, desk.space, now, rows, desk.space, now),
      q(`INSERT INTO posts (card,follow,upd,made) SELECT ${v(1)},${v(0)},?,? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM cards WHERE id=${v(1)})`, id, now, rows)
    ]);
    return json({ id, ...await reach(q, id) });
  }
  return null;
}
const reach = async (q, id) => { const r = await q("SELECT count(*) sent, coalesce(sum(c.mode='ask'),0) asked FROM posts p JOIN cards c ON c.id=p.card WHERE p.upd=?", id).first(); return { sent: r.sent, asked: r.asked }; };

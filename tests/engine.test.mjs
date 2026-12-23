import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as E from '../site/engine.js';
const M = JSON.parse(fs.readFileSync(new URL('../site/model.json', import.meta.url))), P = JSON.parse(fs.readFileSync(new URL('../analysis/parity.json', import.meta.url)));
const now = new Date(2026, 11, 23).getTime();
const load = (t, o) => { const r = E.splitRows(t), c = E.guessColumns(r[0]); return E.readGifts(r, c, now); };
test('browser scores equal the notebook scores', () => { for (const r of P) { const g = E.predict(M, r.x); assert.ok(Math.abs(g.p - r.p) < 1e-4 && Math.abs(g.q - r.q) < 2e-3 * Math.max(1, r.q), JSON.stringify([g, r])); } assert.ok(P.length > 45); });
test('dates', () => { const d = (y, m, x) => new Date(y, m - 1, x).getTime(); assert.equal(E.readDate('03/04/2025'), d(2025, 4, 3)); assert.equal(E.readDate('03/04/2025', true), d(2025, 3, 4)); assert.equal(E.readDate('2025-4-3'), d(2025, 4, 3)); assert.equal(E.readDate('3 Mac 2025'), d(2025, 3, 3)); assert.equal(E.readDate('Mar 3, 2025'), d(2025, 3, 3)); assert.ok(isNaN(E.readDate('31/02/2025'))); assert.ok(isNaN(E.readDate('soon'))); });
test('amounts', () => { assert.equal(E.readAmount('RM 1,250.50'), 1250.5); assert.equal(E.readAmount('50,00'), 50); assert.equal(E.readAmount('1.250,00'), 1250); assert.equal(E.readAmount('1,000'), 1000); assert.ok(isNaN(E.readAmount('-20'))); assert.ok(isNaN(E.readAmount('(20)'))); assert.ok(isNaN(E.readAmount('free'))); });
test('time of day survives', () => assert.equal(E.readDate('2025-04-03 14:05'), new Date(2025, 3, 3, 14, 5).getTime()));
test('messy file', () => { const r = load('Name;Date;Amount (RM);Pet;Phone\n"Tan, Mei";03/04/2025;RM 50;Milo;012-345 6789\nTan Mei;13/05/2025;20;Milo;+60123456789\n;1/1/2025;5;;\nAli;99/99/2025;5;;\nAli;1/1/2030;5;;\nAli;1/1/2025;zero;;\n'); assert.equal(r.people.length, 1); assert.equal(r.people[0].gifts.length, 2); assert.deepEqual(r.skipped.map(s => s.line), [4, 5, 6, 7]); });
test('quoted newline and quotes', () => assert.deepEqual(E.splitRows('a,b\n"x\ny","say ""hi"""'), [['a', 'b'], ['x\ny', 'say "hi"']]));
const mk = (id, months, a, n = 1, x = {}) => ({ id, name: id, asks: [], holds: [], thanked: 0, pause: 0, stop: false, gifts: Array.from({ length: n }, (_, i) => ({ t: now - (months + (n - 1 - i) * 3) * E.MONTH, a, animal: '' })), ...x });
const by = L => Object.fromEntries(E.sortDonors(L, M, { now }).donors.map(d => [d.id, d])), count = (L, k, o) => E.sortDonors(L, M, { now, ...o }).donors.filter(d => d.pile === k).length;
test('piles', () => {
  const g = by([mk('new', 1, 50), mk('thanked', 1, 50, 1, { thanked: now }), mk('stop', 14, 500, 5, { stop: true }), mk('asked', 14, 500, 5, { asks: [now - 10 * E.DAY] }), mk('later', 14, 500, 5, { pause: now + 9 * E.DAY }), mk('good', 14, 100, 6), mk('old', 60, 100, 6), ...Array.from({ length: 30 }, (_, i) => mk('z' + i, 14, 30, 2))]);
  assert.equal(g.new.pile, 'thank'); for (const k of ['thanked', 'stop', 'later']) assert.equal(g[k].pile, 'rest', k); assert.equal(g.asked.pile, 'sent'); assert.equal(g.good.pile, 'write'); assert.ok(g.old.old);
});
test('one-time donors are not an empty week', () => assert.ok(Object.values(by(Array.from({ length: 30 }, (_, i) => mk('d' + i, 14, 50)))).every(d => d.pile === 'write')));
test('capacity reaches zero and counts this week', () => {
  const L = Array.from({ length: 300 }, (_, i) => mk('d' + i, 5 + i % 20, 20 + i % 60, 1 + i % 8));
  assert.equal(count(L, 'write', { capacity: 25 }), 25); assert.equal(count(L, 'write', { capacity: 0 }), 0); assert.ok(count(L, 'held', { capacity: 200 }) > 8);
  L.slice(0, 5).forEach(p => p.asks.push(now)); assert.equal(count(L, 'write', { capacity: 25 }), 20);
});
test('phones', () => { for (const s of ['012-345 6789', '+60 12-345 6789', '0060123456789', '60123456789', '123456789']) assert.equal(E.normPhone(s), '60123456789', s); assert.equal(E.normPhone('1123456789'), '601123456789'); assert.equal(E.normPhone('12'), ''); });
test('opt-outs', () => {
  for (const [h, v] of [['Stop', 'Do not contact'], ['Unsubscribed', 'unsubscribed'], ['停止联系', '是'], ['Berhenti', 'ya']]) assert.ok(load(`Name,Date,Amount,${h}\nAli,1/1/2025,50,${v}`).people[0].stop, h);
  assert.ok(!load('Name,Date,Amount,Stop\nAli,1/1/2025,50,No').people[0].stop);
  const r = load('Name,Date,Amount,Phone,Stop\nAli,1/1/2025,50,0123456789,\nAli,,,,yes'); assert.equal(r.people.length, 1); assert.ok(r.people[0].stop);
});
test('headings', () => { const c = E.guessColumns(['Form No', 'Name', 'Location', 'Date', 'Amount', 'Email', 'Phone']); assert.deepEqual([c.donor, c.date, c.amount, c.animal, c.email, c.phone], [1, 3, 4, -1, 5, 6]); });
test('statement lines', () => {
  const r = E.readStatement('12/03/2025 DUITNOW QR TAN MEI LING 50.00 CR\n2025-04-01 INSTANT TRF FROM AISYAH BINTI RAHMAN RM 1,200.00 5,432.10\n02/04/2025 TNB BILL 80.00 DR\nTotal 99.00\n03 Apr 2025 GRAB -15.00');
  assert.deepEqual(r.rows.slice(1), [['Tan Mei Ling', '12/03/2025', '50.00'], ['Aisyah Binti Rahman', '2025-04-01', 'RM 1,200.00']]); assert.equal(r.left.length, 3);
});
test('replies in many shapes', () => { const R = s => E.readReplies(s).found.map(x => [x.code, x.what, x.a, !!x.monthly]);
  for (const [s, w] of [['PP0A1B2C3 GAVE RM 50.5 thanks', ['GAVE', 50.5, false]], ['PP0A1B2C3: STOP', ['STOP', 0, false]], ['stop PP0A1B2C3', ['STOP', 0, false]], ['pp0a1b2c3 please stop', ['STOP', 0, false]], ['PP0A1B2C3 BERHENTI', ['STOP', 0, false]], ['PP0A1B2C3 GAVE 50', ['GAVE', 50, false]], ['PP0A1B2C3 GAVE RM 1,000 MONTHLY', ['GAVE', 1000, true]], ['PP0A1B2C3 LATER', ['LATE', 0, false]], ['PP0A1B2C3 GAVE RM 999999999', ['', 0, false]], ['PP0A1B2C3 hello', ['', 0, false]]]) assert.deepEqual(R(s), [['PP0A1B2C3', ...w]], s);
  assert.deepEqual(R('PP0A1B2C3 STOP\nPP0A1B3C3 GAVE RM 20').map(x => x[1]), ['STOP', 'GAVE']); assert.ok(E.readReplies('STOP').loose);
  const two = E.readReplies('Mei: PP0A1B2C3 GAVE RM 50\nAli: STOP'); assert.deepEqual([two.found.map(x => x.what), two.loose], [['GAVE'], true]); assert.deepEqual(R("PP0A1B2C3 GAVE RM 50. Please don't stop the good work").map(x => x[1]), ['GAVE']); assert.deepEqual(R('PP0A1B2C3 GAVE RM 50 but please stop').map(x => x[1]), ['GAVE', 'STOP']); for (const [s, w] of [['GAVE RM 50. See you next month!', ['GAVE', 50, false]], ["I don't want you to stop", ['', 0, false]], ["can't stop smiling, gave RM 20", ['GAVE', 20, false]], ['GAVE RM 5O', ['', 0, false]], ['do not write to me, stop', ['STOP', 0, false]], ['derma RM 30 setiap bulan', ['GAVE', 30, true]]]) assert.deepEqual(R('PP0A1B2C3 ' + s), [['PP0A1B2C3', ...w]], s); for (const [s, w] of [['I did not give RM 50', ''], ["haven't paid RM 50 yet", ''], ['will give 50 when salary comes', ''], ['GAVE RM 1.000', ''], ['GAVE RM 1 000', ''], ['gave 2 bags of food and RM 50', ''], ['no need to stop', ''], ["I didn't ask you to stop", ''], ['不要紧', ''], ["I don't want it\nSTOP", 'STOP'], ['GAVE RM 1,50', 'GAVE'], ['paid RM50 today', 'GAVE']]) assert.deepEqual(R('PP0A1B2C3 ' + s).map(x => x[1]), [w], s); assert.equal(E.readReplies('PP0A1B2C3 GAVE RM 50, not monthly').found[0].monthly, false); assert.deepEqual(R('Please STOP. PP0A1B2C3 GAVE RM 20').map(x => x[1]), ['GAVE', 'STOP']);
  assert.deepEqual(R('PP0A1B2C3\nstop').map(x => x[1]), ['STOP']); });
test('amounts are never guessed', () => { for (const s of ['RM 50 (2 cats)', 'RM50 x 2', '999999999']) assert.ok(isNaN(E.readAmount(s)), s); assert.equal(E.readAmount('RM. 50'), 50); });
test('phone extras', () => { for (const s of ['+60 (0)12-345 6789', '0123456789.0', '012-3456789 ext 2']) assert.equal(E.normPhone(s), '60123456789', s); });
test('donation headings are not opt-outs', () => { const c = E.guessColumns(['Donor ID', 'Donor Name', 'Donation Date', 'Donation Type', 'Donation Amount', 'Do not contact']); assert.deepEqual([c.donor, c.date, c.amount, c.stop], [1, 2, 4, 5]); });
test('a nameless or split opt-out reaches everyone it could mean', () => {
  const two = load('Name,Date,Amount,Phone,Stop\nSiti,1/1/2025,50,0123456781,\nSiti,1/1/2025,50,0123456782,\nSiti,,,,yes'); assert.ok(two.people.every(p => p.stop) && two.people.length === 2);
  const early = load('Name,Date,Amount,Phone,Stop\nSiti,,,,yes\nSiti,1/1/2025,50,0123456781,'); assert.ok(early.people[0].stop);
  const mail = load('Name,Date,Amount,Phone,Email,Stop\nAli,1/1/2025,50,0123456781,a@b.my,\nAli,1/2/2025,50,,a@b.my,yes'); assert.equal(mail.people.length, 1); assert.ok(mail.people[0].stop);
  assert.equal(load('Name,Date,Amount,Stop\nAli,1/1/2025,50,\nBo,,,yes').mute.length, 1); assert.ok(load('Name,Date,Amount,Consent\nAli,1/1/2025,50,No').people[0].stop);
});
test('harder statements', () => {
  const g = s => E.readStatement(s, now).rows.slice(1);
  assert.deepEqual(g('12MAR2025 RPP INST MBBEMYKL TAN MEI LING RM50'), [['Tan Mei Ling', '12 MAR 2025', 'RM50']]); assert.deepEqual(g('12/03 DUITNOW 012-3456789 SITI AMINAH 30.00 CR'), [['Siti Aminah', '12/03/2026', '30.00']]); assert.deepEqual(g('12-03-2025 13-03-2025 IBG LIM AH KOW 20.00'), [['Lim Ah Kow', '12-03-2025', '20.00']]); assert.deepEqual(g('12/03/2025 DUITNOW CR 40.00\nPRIYA NAIR'), [['Priya Nair', '12/03/2025', '40.00']]);
  assert.deepEqual(g('Date\tDetails\tDebit\tCredit\n12/03/2025\tKEDAI RAMLI\t80.00\t\n12/03/2025\tWONG LI\t\t25.00'), [['Wong Li', '12/03/2025', '25.00']]); assert.deepEqual(g('01/03/2025 Opening Balance 900.00\n02/03/2025 TAN MEI LING (50.00)\n02/03/2025 TNB BILL 80.00'), []);
});
test('monthly givers are never asked', () => assert.equal(by([mk('m', 14, 50, 4, { monthly: 30 }), mk('x', 14, 50)]).m.pile, 'rest'));
test('ladder', () => { assert.deepEqual(E.ladder(50), [30, 50, 75]); assert.deepEqual(E.ladder(1), [5, 15]); });
test('when asking changes nothing, a year of weekly rounds says so', () => {
  const s = { n: 0, gave: 0 }, h = { n: 0, gave: 0 }, start = now - 420 * E.DAY; let exp = 0;
  for (let run = 0; run < 12; run++) {
    let seed = run + 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const L = Array.from({ length: 500 }, (_, i) => mk(`r${run}-${i}`, 0, 30, 1, { gifts: Array.from({ length: 1 + i % 5 }, (_, j) => ({ t: start - (4 + i % 20 + (i % 5 - j) * 3) * E.MONTH, a: 30, animal: '' })) })), P = new Map(L.map(p => [p.id, p])); let t = start;
    for (let w = 0; w < 52; w++, t += 7 * E.DAY) { for (const p of L) if (rnd() < .006) p.gifts.push({ t: t - rnd() * 6 * E.DAY, a: 30, animal: '' }); for (const d of E.sortDonors(L, M, { now: t, capacity: 40 }).donors) { const p = P.get(d.id); if (d.pile === 'write') p.asks.push(t); if (d.pile === 'held' && !(p.holds.length && t - p.holds.at(-1) < E.WINDOW)) p.holds.push(t); } }
    const r = E.outcomes(L, M, 30, t); for (const [a, b] of [[s, r.sent], [h, r.held]]) { a.n += b.n; a.gave += b.gave; } exp += r.expected;
  }
  const a = s.gave / s.n, b = h.gave / h.n, z = (a - b) / Math.sqrt(a * (1 - a) / s.n + b * (1 - b) / h.n); console.log(`no-effect check: sent ${a.toFixed(4)} of ${s.n}, held ${b.toFixed(4)} of ${h.n}, z ${z.toFixed(2)}`); assert.ok(Math.abs(z) < 3 && h.n > 500);
});
const stopped = (t, o) => { const r = load(t); return E.sortDonors(r.people, M, { now, holdout: false, mute: r.mute, ...o }).donors.filter(d => /asked you to stop|never messaged/i.test(d.why)).map(d => d.name); };
test('a yes in any opt-out column counts, and so does a status or a note', () => {
  assert.deepEqual(stopped('Name,Date,Amount,Do not mail,Do not contact\nAnn,1/2/2025,50,No,Yes\nBen,1/2/2025,50,No,No'), ['Ann']);
  assert.deepEqual(stopped('Name,Date,Amount,Status,Notes\nAnn,1/2/2025,50,Unsubscribed,\nBen,1/2/2025,50,Active,nice chat\nCat,1/2/2025,50,Active,asked to stop in May'), ['Ann', 'Cat']);
});
test('a stop follows a shared email, and a namesake is pointed out', () => {
  assert.deepEqual(stopped('Name,Date,Amount,Phone,Email,Stop\nAnn,1/2/2020,50,0121111111,ann@x.my,yes\nAnn,1/2/2025,50,0122222222,ann@x.my,').length, 2);
  assert.deepEqual(load('Name,Date,Amount,Phone,Email,Stop\nBob,,,,bob@x.my,yes\nBob,1/2/2025,50,0122222222,,').sameName, ['Bob']);
});
test('a stray quote does not swallow the list', () => {
  const row = i => `Donor ${i},1/2/2025,50`; assert.equal(load(['Name,Date,Amount', '"Ann,1/2/2025,50', ...Array.from({ length: 50 }, (_, i) => row(i))].join('\n')).people.length, 51);
  assert.equal(load('Name,Date,Amount,Note\n"Ann,1/2/2025,50,\nBen,1/2/2025,50,"a, b"\nCat,1/2/2025,50,').people.length, 3);
  assert.deepEqual(E.splitRows('a,b\n"x\ny","he said ""hi"""\n1,2'), [['a', 'b'], ['x\ny', 'he said "hi"'], ['1', '2']]);
});
test('a bank export with headings gives clean names and leaves charges out', () => {
  const r = load('Tarikh,Keterangan,Jumlah\n01/02/2025,DUITNOW TRF AHMAD BIN ALI,50.00\n02/02/2025,BANK CHARGES FEE,1.00\n03/02/2025,INSTANT TRANSFER FROM TAN MEI LING REF 8812,30.00'); assert.deepEqual(r.people.map(p => p.name), ['Ahmad Bin Ali', 'Tan Mei Ling']); assert.equal(r.skipped[0].why, 'not a gift');
});

test('a stop is heard however it is written, and ordinary notes are not stops', () => {
  for (const s of ['STOP!', 'please stop messaging me', 'asked not to be contacted', 'opt out', 'DNC', 'do not text', "doesn't want to be contacted", 'no longer wants messages', 'berhenti', 'tidak mahu dihubungi', 'jangan hantar mesej', '不要再联系', '请勿打扰', '退订', '停止', 'asked to stop in May']) assert.ok(E.saysStop(s), s);
  for (const s of ['no contact number', 'wants to stop by the shelter', 'do not call before 9am', 'not opted out', "don't stop writing", 'found at a bus stop', 'did not get the receipt we sent', 'Call after 5pm', '不要紧']) assert.ok(!E.saysStop(s), s);
});
test('opt-out headings and refused consent are read in any style', () => {
  for (const [h, yes, no] of [['do_not_contact', 'TRUE', 'FALSE'], ['DoNotContact', '1', 'N/A'], ['DNC', 'Y', 'No.'], ['Subscribed', 'No', 'Yes'], ['退订', '是', '无'], ['WhatsApp consent', 'Withdrawn', 'yes'], ['Contact status', 'Unsubscribed', 'Active'], ['Last contacted', 'asked to stop 3/3/2025', '3/3/2025']]) assert.deepEqual(stopped(`Name,Date,Amount,${h},Phone\nAnn,1/2/2025,50,${yes},0123456789\nBen,1/2/2025,50,${no},0123456788`), ['Ann'], h);
  assert.deepEqual(stopped('Name,Date,Amount,Consent,Mail consent\nAnn,1/2/2025,50,yes,no\nBen,1/2/2025,50,yes,yes'), ['Ann']);
});
test('one person is known by every phone and email on their rows', () => {
  assert.equal(E.normPhone('+60 012-345 6789'), E.normPhone('012-345 6789'));
  assert.equal(stopped('Name,Date,Amount,Phone,Stop\nAnn,1/2/2025,50,012-3456789 / 019-8765432,yes\nAnnie,1/2/2025,50,0198765432,').length, 2);
});
test('last-asked dates are read in lists, without a year, and on rows without a gift', () => {
  const at = Date.UTC(2026, 11, 23), last = v => { const r = E.splitRows(`Name,Date,Amount,Last asked\nAnn,1/2/2025,50,\nAnn,,,${v}`), p = E.readGifts(r, E.guessColumns(r[0]), at).people[0]; return new Date(p.asks.at(-1)).toDateString(); };
  for (const v of ['"01/03/2026, 10/12/2026"', '10 Dec', '10th Dec 2026', '"Dec 10, 2026"', '10/12']) assert.equal(last(v), 'Thu Dec 10 2026', v);
  const r = E.splitRows('Name,Date,Amount,Last asked\nAnn,1/2/2025,50,last week'); assert.equal(E.readGifts(r, E.guessColumns(r[0])).badAsk, 1);
});
test('a title above the headings is stepped over', () => { const r = E.splitRows('Our donors 2026\nName,Date,Amount,Stop\nAnn,1/2/2025,50,yes'); assert.equal(E.headAt(r), 1); });

test('the ways shelters write "leave them alone" are all heard', () => {
  for (const s of ['removed at own request', 'deceased', 'no whatsapp', 'tak nak dah', 'Not interested', 'Blocked us', 'PDPA withdrawn', 'jgn hantar', 'hentikan mesej', 'padam nombor', 'buang nama saya', 'tidak berminat', '不再联系', '別再發', 'DND', 'asked to be removed', 'withdrew consent', 'wants no further communication', 'passed away 2025', 'meninggal dunia', '已去世']) assert.ok(E.saysStop(s), s);
  for (const s of ['prefers WhatsApp', 'met at the bus stop', 'gave twice', 'no contact number', 'likes cats', 'wants a receipt', 'Interested in Milo', 'nota resit dihantar']) assert.ok(!E.saysStop(s), s);
});
test('any other note is kept for a person to read', () => { const r = load('Name,Date,Amount,Phone,Notes\nAnn,1/2/2025,50,0123456789,call her daughter instead\nBen,1/2/2025,50,0123456780,-'); assert.equal(r.people[0].remark, 'call her daughter instead'); assert.equal(r.people[1].remark, undefined); });
test('totals and nameless gifts are not donors, Malay headings are read', () => {
  const r = load('Nama Penderma,Tarikh,Jumlah Derma\nAli,1/2/2025,50\nHamba Allah,2/2/2025,20\nHamba Allah,3/2/2025,30\nTotal,3/2/2025,9999\nJumlah Besar,3/2/2025,9999'); assert.deepEqual(r.people.map(p => p.name), ['Ali']); assert.match(r.skipped[0].why, /without a name/); assert.match(r.skipped[2].why, /total/);
});
test('more ways to write a date and an amount', () => { const d = new Date(2025, 2, 12).getTime(); for (const s of ['2025年3月12日', '45728', 'Wednesday, 12 March 2025', 'Rabu 12/03/2025']) assert.equal(E.readDate(s), d, s); for (const s of ['RM 50/-', '50 ringgit', '50元', '50.00 CR']) assert.equal(E.readAmount(s), 50, s); });
test('money going out is not a gift', () => { const r = E.readStatement('12/03/2025 TRF TO KLINIK HAIWAN 300.00\n12/03/2025 GRAB*RIDE 12.00\n12/03/2025 PAYMENT TO PET FOOD SHOP 80.00\n12/03/2025 DUITNOW QR TAN MEI LING 50.00'); assert.deepEqual(r.rows.slice(1).map(x => x[0]), ['Tan Mei Ling']); });

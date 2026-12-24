// Postpaws engine: reads a messy gift list, scores past donors, sorts them into piles. No network, no DOM.
export const DAY = 864e5, MONTH = 30.4375 * DAY;
export function splitRows(text) {
  text = text.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/, 40).filter(l => l.trim()), first = lines.slice(0, 6).find(l => /[\t;,]/.test(l)) || ''; // a title may stand above the headings
  const sep = ['\t', ';', ','].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false, from = null; const plain = new Set(); // a quote that is never closed properly is just a character: go back and read on from it
  const back = () => { rows.length = from.rows; row = from.row; cell = ''; q = false; plain.add(from.i); return from.i - 1; };
  for (let i = 0; i <= text.length; i++) {
    const c = text[i]; if (c === undefined) { if (q) { i = back(); continue; } break; }
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else if (cell.includes('\n') && !/^ *(\r|\n|$)/.test(text.slice(i + 1, i + 9)) && !text.slice(i + 1).trimStart().startsWith(sep.trim() || sep) && text[i + 1] !== sep) i = back(); else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim() && !plain.has(i)) { q = true; cell = ''; from = { i, rows: rows.length, row: [...row] }; }
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
const NAMES = {
  stop: /(\bstop|opt.?(ed)?.?out|do.?not|\bdon['’]?t\b|\bdn[cm]\b|unsub|no.?contact|berhenti|jangan|停止|不要|拒绝|退订|勿|no (contactar|escribir|molestar|llamar)|\bbaja\b)/i, pause: /not.?before|pause/i, left: /left.?alone/i, thanked: /thanked/i, consent: /(consent|opt.?(ed.?)?in\b|^((e.?)?mail |news ?letter |sms |whats.?app )?subscribed|ok to contact|can contact|persetujuan|izin|同意)/i, claimed: /^checked/i, card: /^card ref/i, restcard: /^rest from card/i, listkey: /^list key/i, monthly: /^monthly/i, asked: /(last.?asked|\basked|last.?contact|messaged)/i,
  phone: /(phone(?!.*type)|mobile|whats.?app|tel[eé]fono|telefon|m[oó]vil|\btel\b|\bhp\b|contact(?!.*(status|pref|by|method|person|note))|电话|手机)/i, email: /(e.?mail|emel|correo|邮箱|电邮)/i,
  date: /(\bdate|tarikh|\bwhen\b|日期|fecha)/i, amount: /(amount|importe|cantidad|cuant[ií]a|amaun|jumlah|\bgift\b|\brm\b|\bmyr\b|\bsum\b|donation(?!.*(type|date|to|for|id|no))|(?<!pen)derma\b|金额|捐款额)/i, note: /(note|remark|comment|\bstatus\b|catatan|\bnota\b|ulasan|备注|備註|附注)/i,
  donor: /(donor.?name|^donor$|penderma|supporter|^donor(?!.?(id|no|code|type))|^donante|^nombre|捐款人|捐款者|^(full ?)?name|^nama|^from|姓名|名字)/i, animal: /(\banimals?\b|\bpets?\b|haiwan|\bcats?\b|\bdogs?\b|\bcase\b|动物|宠物|mascota|\bperros?\b|\bgatos?\b)/i
};
export const ANON = /^((an )?anonymous|anon\.?|hamba allah|tanpa nama|tidak dinamakan|no name|n\/?a|-+|无名氏|無名氏|匿名|善心人士?)$/i, SUM = /^((grand|sub|running)[ -]?)?total\b|^(jumlah|baki|balance|总计|合计|總計|合計)/i;
const DETAIL = /(keterangan|butiran|description|particulars|details|交易说明|摘要)/i;
// "do_not_contact" and "DoNotContact" read as the words they are made of.
const plainHead = h => (h || '').replace(/_+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
// The row that holds the headings, when a title stands above it.
export function headAt(rows) { const i = rows.slice(0, 6).findIndex(r => { const c = guessColumns(r); return c.donor >= 0 && c.date >= 0 && c.amount >= 0 && !DETAIL.test(r[c.donor]); }); return Math.max(0, i); }
export function guessColumns(head) {
  head = head.map(plainHead);
  const out = {}, used = new Set();
  for (const k of Object.keys(NAMES)) {
    const i = head.findIndex((h, j) => !used.has(j) && NAMES[k].test(h.trim()));
    if (i >= 0) { out[k] = i; used.add(i); } else out[k] = -1;
    if (k === 'stop') { out.stops = head.map((h, j) => NAMES.stop.test(h.trim()) ? j : -1).filter(j => j >= 0); out.stops.forEach(j => used.add(j)); } if (k === 'consent') { out.consents = head.map((h, j) => !out.stops.includes(j) && NAMES.consent.test(h) ? j : -1).filter(j => j >= 0); out.consents.forEach(j => used.add(j)); } // a list can hold one column for mail and another for calls
  }
  if (out.donor < 0) out.donor = head.findIndex((h, j) => !used.has(j) && DETAIL.test(h.trim())); // a bank export: the name is inside the description
  return out;
}
const MON = { jan: 0, feb: 1, mar: 2, mac: 2, apr: 3, may: 4, mei: 4, jun: 5, jul: 6, julai: 6, aug: 7, ogo: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, dis: 11, ene: 0, abr: 3, ago: 7, dic: 11 };
function ymd(y, m, d) { if (y < 100) y += 2000; const t = new Date(y, m, d); return y > 1990 && t.getMonth() === m && t.getDate() === d ? t.getTime() : NaN; }
export function readDate(s, monthFirst = false) { // keeps the clock time when there is one
  s = (s || '').trim(); const c = s.match(/[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/), d = dayOf(s, monthFirst);
  return c ? d + ((+c[1] * 60 + +c[2]) * 60 + +(c[3] || 0)) * 1000 : d;
}
function dayOf(s, monthFirst) {
  let m; const mon = w => MON[w.slice(0, 3).toLowerCase()]; s = s.replace(/ del? /gi, ' ').replace(/^(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun|isnin|selasa|rabu|khamis|jumaat|sabtu|ahad)(day)?,?\s+/i, '');
  if ((m = s.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/))) return ymd(+m[1], m[2] - 1, +m[3]);
  if (/^[34]\d{4}(\.\d+)?$/.test(s)) { const t = new Date(1899, 11, 30 + Math.floor(+s)); return t.getTime(); } // a spreadsheet's own day number
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return ymd(+m[1], m[2] - 1, +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?!\d)/))) return monthFirst ? ymd(+m[3], m[1] - 1, +m[2]) : ymd(+m[3], m[2] - 1, +m[1]);
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]{3,})\.?[ ,-]+(\d{2,4})/i)) && mon(m[2]) !== undefined) return ymd(+m[3], mon(m[2]), +m[1]);
  if ((m = s.match(/^([a-z]{3,})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})/i)) && mon(m[1]) !== undefined) return ymd(+m[3], mon(m[1]), +m[2]);
  return NaN;
}
export function readAmount(s) { // one plain number, or nothing: "50 (2 cats)" and "50 x 2" are not guessed at
  s = (s || '').trim().replace(/^(rm|myr)\.?\s*|\s*(rm|myr|ringgit|cr|元|令吉|\/-)\.?$/gi, '').replace(/\/-$/, ''); if (/^(\d{1,3}(\.\d{3})+|\d+),\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  const v = /^\d+(\.\d*)?$|^\.\d+$/.test(s) ? parseFloat(s) : NaN; return v <= 1e6 ? v : NaN;
}
export const normPhone = s => { let d = (s || '').replace(/\(0\)/, '').replace(/^\s*(\+|00)60[\s-]*0/, '60').replace(/(\.0+|\s*(ext|x)\.?\s*\d+)$/i, '').replace(/\D/g, '').replace(/^00/, ''); if (/^0\d{8,10}$/.test(d)) d = '6' + d; else if (/^1\d{8,9}$/.test(d)) d = '60' + d; return /^[1-9]\d{9,14}$/.test(d) ? d : ''; };
// Words that ask us to stop, wherever a shelter writes them down. When in doubt a donor is left alone: that costs one card, and the page says why.
const NEVERSTOP = /\b(\w+n['’]t|dont|wont|cant|cannot|not|never|no|jangan)[ \t]+((want|wish|like|need|ask|asking|you|u|me|us|them|it|to|ever|think|should|please)[ \t]+){0,5}(stop|berhenti)\b|不要停|别停|不要紧|\b(bus|lrt|mrt|truck|rest|pit)[ -]stops?\b|\bstop(ped|ping)?[ -](by|over)\b|\b(not|never|hasn['’]t|didn['’]t)( yet)? (opted?|opting)[ -]?out\b|\bno contact (number|no\b|phone|details?|info|given|yet)|\b(do not|don['’]?t) (call|phone|ring) (before|after|during|on|at|between|until)\b/gi;
const REACH = '(contact(ed)?|call(ed|s|ing)?|phone|ring|text(ed|s)?|sms|messag(e|es|ed|ing)|e?-?mail(ed|s|ing)?|writ(e|ing|ten)|whats ?app(ed|s)?|disturb(ed)?|solicit(ed)?|approach(ed)?|ask(ed)?|send|sent|hubungi|dihubungi|mesej|hantar|ganggu|diganggu)';
const OUT = new RegExp(String.raw`\b(stop|berhenti|unsubscribed?|dn[cm]|opt(ed|ing|s)?[ -]?out|(remove|take|delete) (me|him|her|them|us|name)?\s*(off|from)\b.{0,20}\b(list|contacts?|database)|(leave|left) (me|him|her|them) alone|no (more|further) (contact|messages?|calls?|e?-?mails?|texts?|letters?|asks?|cards?)|no (contact|messages|calls))\b|\b(do ?n[o']?t|don[’']?t|never|not( to)?( be)?|no longer|\w+n[’']?t (want|wish|like)|jangan|tidak|tak|taknak|x nak|xnak)\s+(\S+\s+){0,3}?${REACH}\b|\b(blocked( us| me)?|not interested|no longer interested|tidak berminat|tak berminat|tak nak( dah| lagi)?|dnd|pdpa|withdr[ae]wn?( consent)?|deceased|passed away|died|dead|r\.?i\.?p|meninggal( dunia)?|arwah|allahyarham(ah)?|complain(ed|t|s)?|(asked|wants?|requested|request) (to be |for |a )?(removed|removal|deleted|deletion)|removed? (at|on|by|per|from)\b|own request|jgn|hentikan|henti|padam|buang (nama|nombor|no)|no (whats ?app|wa|sms|phone calls?|further|more)|(?:no|not) (?:further )?communications?)\b|停止|不要|不想|别再|別再|不再|勿|拒绝|拒絕|退订|退訂|取消订阅|打扰|打擾|去世|过世|過世|已故|删除|刪除|没兴趣|沒興趣|\bno (quiere|quiero|desea|deseo|me|le|les|nos|contactar|escribir(le|me|les)?|llamar(le|me|les)?|molestar|enviar(le|me|les)?|mandar(le|me|les)?|volver a)\b.{0,24}\b(contact\w*|escrib\w*|llam\w*|molest\w*|env[ií]\w*|mand\w*|recib\w*|m[aá]s|mensajes?|correos?|whats ?app)|\bno (contactar|escribir|llamar|molestar|enviar|mandar)|\b(dar(se|le|me)? de |de |pide (la )?|solicita (la )?)baja\b|^\s*baja\s*$|\b(falleci[oó]|fallecid[oa]|difunt[oa]|muri[oó])|\b(borrar|eliminar|quitar) (de la lista|sus datos|mis datos)|\bdej(ar|ad|en|e) de (escribir|llamar|enviar|contactar)`, 'i');
export const saysStop = s => { const t = (s || '').replace(NEVERSTOP, ' '); return OUT.test(t); };
const NO = /^(|-+|n|no|0|false|n\/?a|none|nil|never|tidak|tak|tiada|否|没有|无|没)\.?$/i, REFUSED = /^(withdrawn|declined?|refused|revoked|denied|expired|off|opted.?out|unsub\w*|tidak setuju|不同意|拒绝)\b|^(不同意|拒绝)/i;
const phonesOf = s => { const all = s.split(/[/,;&|\n]|\bor\b|\bdan\b|\batau\b/i).map(normPhone).filter(Boolean), one = normPhone(s); return all.length > 1 || !one ? [...new Set(all)] : [one]; };
export function readGifts(rows, col, now = Date.now()) {
  const body = rows.slice(1), skipped = [], at = (r, k) => (col[k] >= 0 ? r[col[k]] || '' : '').trim(), stops = [...new Set([col.stop, ...(col.stops || [])])].filter(i => i >= 0), bank = DETAIL.test(rows[0][col.donor] || ''), free = rows[0].map((_, i) => i).filter(i => i !== col.donor && !stops.includes(i)), consents = [...new Set([col.consent, ...(col.consents || [])])].filter(i => i >= 0), noted = bank ? free : rows[0].map((_, i) => i).filter(i => !stops.includes(i) && i !== col.date && i !== col.amount), skip = rows.skip || 0, notes = bank ? [] : rows[0].map((h, i) => NAMES.note.test(plainHead(h)) && !stops.includes(i) && !consents.includes(i) && ![col.donor, col.date, col.amount, col.animal, col.phone, col.email].includes(i) ? i : -1).filter(i => i >= 0), askOf = x => { x = x.trim(); const q = readDate(x, monthFirst); if (q) return q; for (const y of [new Date(now).getFullYear(), new Date(now).getFullYear() - 1]) { const t = readDate(`${x}${/[/.-]/.test(x) ? x.match(/[/.-]/)[0] : ' '}${y}`, monthFirst); if (t && t <= now + DAY) return t; } return NaN; };
  const offOf = r => stops.map(i => (r[i] || '').trim()).filter(v => !NO.test(v)).join(' ') || (noteOf(r) ? 'yes' : ''), noteOf = r => (noted.map(i => r[i] || '').find(saysStop) || '').slice(0, 60);
  const nums = body.map(r => at(r, 'date').match(/^(\d{1,2})[-/.](\d{1,2})[-/.]/)).filter(Boolean), monthFirst = nums.some(m => +m[2] > 12) && !nums.some(m => +m[1] > 12);
  const people = new Map(), byName = new Map(), seen = new Set(), names = new Map(); const stopLater = new Set(); let repeats = 0, badPhone = 0, badAsk = 0, key = '';
  const lines = body.map((r, i) => ({ r, n: i + 2 + skip, name: bank ? titled(bankName(at(r, 'donor'))) : at(r, 'donor').replace(/^'(?=[=+@-])/, '').replace(/\s+/g, ' '), phones: phonesOf(at(r, 'phone')), emails: at(r, 'email').replace(/^'(?=[=+@-])/, '').toLowerCase().split(/[\s,;/|]+/).filter(Boolean) })).map(l => ({ ...l, phone: l.phones[0] || '', email: l.emails[0] || '' }));
  const into = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  const owner = new Map(); for (const l of lines) if (l.phone) for (const e of l.emails) owner.set(e, l.phone);
  for (const l of lines) if (l.phone || l.email) into(byName, l.name.toLowerCase(), l.phone || l.email); // a row without a phone belongs to the one person of that name who has one
  for (const { r, n, name, phone, email, phones, emails } of lines) {
    const known = byName.get(name.toLowerCase()), id = phone || owner.get(email) || email || (known?.size === 1 ? [...known][0] : name.toLowerCase());
    const t = readDate(at(r, 'date'), monthFirst), a = readAmount(at(r, 'amount')), animal = at(r, 'animal');
    const why = bank && NOTGIFT.test(at(r, 'donor')) ? 'not a gift' : SUM.test(name) && !phone && !email ? 'a total, not a gift' : ANON.test(name) && !phone && !email ? 'gave without a name' : !name ? 'no name' : isNaN(t) ? `can't read the date "${at(r, 'date')}"` : t > now + DAY ? 'date is in the future' : r.length > rows[0].length && /^\d{3}(\.\d+)?$/.test((r[col.amount + 1] || '').trim()) ? 'an amount split by its own comma, write 1000.50 or "1,000.50"' : !(a > 0) ? `can't use the amount "${at(r, 'amount')}"` : '';
    const p = people.get(id) || { id, name, phone, email, emails: new Set(), phones: new Set(), note: '', gifts: [], stop: false, asks: [], holds: [], thanked: 0, pause: 0, monthly: 0, stopTyped: false, stopCards: new Set(), pauseCard: '' }; if (at(r, 'restcard')) p.pauseCard = at(r, 'restcard'); if (at(r, 'listkey')) key = at(r, 'listkey');
    for (const e of emails) p.emails.add(e); for (const x of phones) p.phones.add(x); if (!p.note && !stops.some(i => !NO.test((r[i] || '').trim()))) p.note = noteOf(r); const off = offOf(r); if (off) { p.stop = true; for (const v of /^(yes|card:[\w-]{20}|desk:\w+|heard)( (yes|card:[\w-]{20}|desk:\w+|heard))*$/.test(off) ? off.split(' ') : ['yes']) { if (v.startsWith('card:')) p.stopCards.add(v.slice(5)); else if (v.startsWith('desk:')) { p.deskStop = true; p.deskTag = v.slice(5); } else if (v === 'heard') p.heardStop = true; else p.stopTyped = true; } if (!phone && !email) for (const k of known || []) if (people.get(k)) people.get(k).stop = people.get(k).stopTyped = true; else stopLater.add(k); } if (consents.some(i => { const v = (r[i] || '').trim(); return v && (NO.test(v) || REFUSED.test(v)); })) p.stop = p.stopTyped = true; if (stopLater.has(id)) p.stop = p.stopTyped = true; // an opt-out counts even on a row that is otherwise unreadable
    const extra = [...new Set(notes.map(i => (r[i] || '').trim()).filter(v => v && !NO.test(v) && !/^(active|ok|paid|received|yes|ya|完成|已收)$/i.test(v)))].join('; ').slice(0, 120); if (extra && !p.remark?.includes(extra)) p.remark = (p.remark ? p.remark + '; ' : '') + extra;
    if (name || phone || email) people.set(id, p);
    for (const [k, f] of [['asked', 'asks'], ['left', 'holds']]) for (const x of at(r, k).split(/[;|\n]|,(?=\s*\d{1,4}[-/. ]\s*\w)/)) { const q = askOf(x); if (q) { if (!p[f].includes(q)) p[f].push(q); } else if (k === 'asked' && x.trim() && !NO.test(x.trim()) && !saysStop(x)) badAsk++; } // also on a row that holds no gift
    for (const k of ['thanked', 'pause']) { const q = readDate(at(r, k), monthFirst); if (q > p[k]) p[k] = q; }
    if (why) { skipped.push({ line: n, why }); continue; }
    if (at(r, 'phone') && !phone) badPhone++;
    const dup = [id, t, a, animal].join('|'); if (seen.has(dup)) repeats++; seen.add(dup);
    if (phone) into(names, phone, name.toLowerCase());
    p.gifts.push({ t, a, animal, ...(/^claimed/i.test(at(r, 'claimed')) ? { claimed: true } : {}), ...(at(r, 'card') ? { ref: at(r, 'card') } : {}) }); if (readAmount(at(r, 'monthly')) > 0) p.monthly = readAmount(at(r, 'monthly')); if (phone) p.phone = phone; if (email) p.email = email;
  }
  const list = [...people.values()].filter(p => p.gifts.length), up = (a, b) => a - b;
  for (const p of list) { p.gifts.sort((x, y) => x.t - y.t); p.asks.sort(up); p.holds.sort(up); }
  const mute = [...people.values()].filter(p => !p.gifts.length && p.stop), low = p => p.name.toLowerCase(), offNames = new Set([...people.values()].filter(p => p.stop && p.name).map(low)), sameName = [...new Set(list.filter(p => !p.stop && offNames.has(low(p))).map(p => p.name))];
  return { people: list, mute, sameName, key, skipped, repeats, badPhone, badAsk, shared: [...names.values()].filter(v => v.size > 1).length, gifts: list.reduce((s, p) => s + p.gifts.length, 0), monthFirst };
}
// Bank or e-wallet statement lines pasted as text: "12/03/2025 DUITNOW QR TAN MEI LING 50.00 CR"
const BANK = /\b(duitnow|qr|transfer|trf|fund|instant|ibg|ibft|giro|cr|credit|debit|fpx|payment|pymt|tng|ewallet|received|from|to|ref|donation|derma|sumbangan|online|bank|maybank|cimb|rhb|public|inward|inst|rpp|mbb|pbb|mbbemykl|cibbmykl|[a-z]{4}mykl[a-z0-9]*|a\/c|acc)\b/gi, NOTGIFT = /\b(DR|opening|closing|balance|baki|reversal|bill|tnb|fee|charge|charges|withdrawal|atm|interest|faedah|total|jumlah|dividend|salary|gaji|(payment|pymt|trf|transfer|duitnow|paid) to (?!a\/?c|acc|your)|grab|petrol|shopee|lazada)\b/i, MONEY = /(?<![\d/.-])(?:RM ?)?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?!\d)|\bRM ?\d+(?![\d.,])/gi;
const bankName = l => l.replace(MONEY, ' ').replace(BANK, ' ').replace(/\S*\d\S*/g, ' ').replace(/[^\p{L}'’@/. -]/gu, ' ').replace(/\s+/g, ' ').replace(/^[ ./-]+|[ ./-]+$/g, ''), titled = s => s.toLowerCase().replace(/(^|[ '’/-])\p{L}/gu, c => c.toUpperCase());
export function readStatement(text, now = Date.now()) {
  const rows = [['Name', 'Date', 'Amount']], left = [], year = new Date(now).getFullYear(), D = /\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2} ?[a-z]{3,9} ?\d{2,4}|^\d{1,2}[/.-]\d{1,2}(?=\s)/i, lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean); let debitAt = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], d = l.match(D); if (!d) { if (/debit/i.test(l) && /credit/i.test(l)) debitAt = l.split(/\t|,/).findIndex(x => /debit/i.test(x)); left.push(l); continue; }
    const cells = l.split(/\t|,(?!\d{3}\b)/), rest = l.replace(new RegExp(D.source, 'gi'), ' '), a = rest.match(MONEY), taken = debitAt >= 0 && /\d/.test(cells[debitAt] || '');
    let name = bankName(rest); if (name.length < 3 && lines[i + 1] && !D.test(lines[i + 1]) && !lines[i + 1].match(MONEY)) name = bankName(lines[++i]);
    if (!a || taken || NOTGIFT.test(rest) || /\(\s?(RM ?)?[\d,]+\.\d{2}\s?\)|(^|\s)-\s?(RM ?)?\d+[.,]|\d-(\s|$)/i.test(rest) || name.length < 3) { left.push(l); continue; }
    let when = d[0].replace(/^(\d{1,2}) ?([a-z]{3,9}) ?(\d{2,4})$/i, '$1 $2 $3'); if (/^\d{1,2}[/.-]\d{1,2}$/.test(when)) { when += '/' + year; if (readDate(when) > now + DAY) when = when.replace(/\d{4}$/, year - 1); }
    rows.push([titled(name), when, a[0]]);
  }
  return { rows, left };
}
export const median = v => { const s = [...v].sort((a, b) => a - b), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
export function features(p, unit, now) {
  const g = p.gifts, n = g.length, amt = g.map(x => x.a), avg = amt.reduce((a, b) => a + b, 0) / n, last = g[n - 1];
  const rec = Math.round((now - last.t) / MONTH), ten = Math.max(Math.round((now - g[0].t) / MONTH), rec), gap = (ten - rec) / Math.max(n - 1, 1);
  return { rec, ten, n, avg: avg / unit, last: last.a / unit, mx: Math.max(...amt) / unit, mn: Math.min(...amt) / unit, lr: last.a / avg, rate: n / (ten + 1), gap, over: rec / (gap + 1), n24: g.filter(x => { const m = Math.round((now - x.t) / MONTH); return m >= 4 && m <= 24; }).length || +(rec <= 24) };
}
export function predict(M, x) { // x: array in M.feats order. Two short sums, so every score can be explained.
  const z = M.feats.map((f, i) => ((M.log.includes(f) ? Math.log1p(x[i]) : Math.min(Math.max(x[i], 0), 240) / 12) - M.mu[i]) / M.sd[i]);
  return { p: 1 / (1 + Math.exp(-z.reduce((s, v, i) => s + v * M.p[i], M.p0))), q: Math.exp(z.reduce((s, v, i) => s + v * M.q[i], M.q0)) * M.smear };
}
const STEPS = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 100, 120, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000];
export const nearest = a => STEPS.reduce((b, s) => Math.abs(Math.log(s / a)) < Math.abs(Math.log(b / a)) ? s : b);
export function ladder(a) { const m = nearest(Math.min(Math.max(a, 5), 10000)), i = STEPS.indexOf(m); return [STEPS[Math.max(i - 2, 0)], m, STEPS[Math.min(i + 2, STEPS.length - 1)]].filter((v, j, r) => r.indexOf(v) === j); }
export const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
export const WINDOW = 60 * DAY;
export const reachOf = p => [...new Set([p.phone, ...(p.phones || []), p.email, ...(p.emails || [])])].filter(Boolean);
const score = (p, M, unit, now) => { const f = features(p, unit, now), rec = Math.min(Math.max(f.rec, M.range.rec[0]), M.range.rec[1]), x = { ...f, rec, over: rec / (f.gap + 1) }; return { f, ...predict(M, M.feats.map(k => x[k])) }; };
const last = v => v.length ? v.at(-1) : 0, day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const weekOf = t => Math.floor((t / DAY + 3) / 7);
// goal 'money' ranks by the gift each ask is expected to bring; 'people' by the chance of any gift at all.
export function sortDonors(people, M, o = {}) {
  const now = o.now ?? Date.now(), unit = median(people.map(p => p.gifts.at(-1).a)) || 1, cost = o.cost ?? .5, scale = o.scale ?? 1, cap = o.capacity ?? Infinity, wk = weekOf(now), sentNow = people.filter(p => weekOf(last(p.asks)) === wk).length;
  const off = new Set([...people, ...(o.mute || [])].filter(p => p.stop).flatMap(reachOf)); // one person can be on the list under two phone numbers
  const out = people.map(p => {
    const { f, p: pr, q } = score(p, M, unit, now), prob = Math.min(pr * scale, 1), value = prob * q * unit, d = { ...p, f, prob, value, rank: o.goal === 'people' ? prob : value, old: f.rec > M.range.rec[1], ask: ladder(p.gifts.at(-1).a) };
    if (p.stop) return { ...d, pile: 'rest', why: p.note ? `Your list says “${p.note}”, so they are never messaged.` : 'Asked you to stop. Never message them.' };
    if (reachOf(p).some(e => off.has(e))) return { ...d, pile: 'rest', why: 'Someone with the same phone or email asked you to stop.' };
    if (p.away > now) return { ...d, pile: 'rest', why: p.away > now + 400 * DAY ? 'They give every month through another rescuer, or follow an animal and are never asked. Send news, never an ask.' : `Another rescuer wrote to them lately. Free again on ${day(p.away)}.` };
    if (p.monthly) return { ...d, pile: 'rest', why: `Gives RM ${p.monthly} every month. Send news, never an ask.` };
    if (p.pause > now) return { ...d, pile: 'rest', why: `They said not now. Wait until ${day(p.pause)}.` };
    if (last(p.holds) && now - last(p.holds) < WINDOW && last(p.holds) >= last(p.asks)) return { ...d, pile: 'held', why: 'Left alone on purpose, to compare with the people you write to.' };
    if (f.rec < M.range.rec[0]) return p.thanked > p.gifts.at(-1).t - DAY ? { ...d, pile: 'rest', why: 'Thanked. Let them be for a while.' } : { ...d, pile: 'thank', why: 'Gave in the last few months. Send thanks and news, no ask.' };
    if (p.asks.length && now - last(p.asks) < WINDOW) return { ...d, pile: 'sent', why: `You asked ${Math.max(0, Math.round((now - last(p.asks)) / DAY))} days ago. Give it 60.` };
    if (value <= cost) return { ...d, pile: 'rest', why: 'An ask is likely to cost more than it brings in.' };
    return { ...d, pile: 'later', why: 'Worth writing to, after this week.' };
  });
  // The week's batch is the best people for the room left. A fixed hash leaves one in ten of that same batch alone, so the two groups are alike.
  const first = d => o.first && d.gifts.some(g => g.animal === o.first) ? 1 : 0, able = out.filter(d => d.pile === 'later').sort((a, b) => first(b) - first(a) || b.rank - a.rank), room = Math.max(0, cap - sentNow), draw = o.holdout !== false && people.length >= 100; let k = 0;
  for (const d of able) { if (k >= room) break; if (draw && hash(d.id + '|' + wk) < .1) { d.pile = 'held'; d.why = 'Left alone on purpose, to compare with the people you write to.'; } else { d.pile = 'write'; d.why = ''; k++; } }
  return { donors: out, unit, cost, sentNow };
}
export function lift(sent, held) { // difference in reply rate, 95% Newcombe interval
  const w = (g, n) => { const z = 1.96, p = g / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [p, c - h, c + h]; };
  if (!sent.n || !held.n) return null;
  const [a, al, ah] = w(sent.gave, sent.n), [b, bl, bh] = w(held.gave, held.n);
  return { diff: a - b, lo: a - b - Math.sqrt((a - al) ** 2 + (bh - b) ** 2), hi: a - b + Math.sqrt((ah - a) ** 2 + (b - bl) ** 2) };
}
// Every ask and every hold is one row. It counts only once its 60 days are up, so quick givers are not counted before slow ones.
export function outcomes(people, M, unit, now = Date.now()) {
  const none = () => ({ n: 0, gave: 0, money: 0 }), sent = none(), held = none(), early = none(); let expected = 0;
  for (const p of people) for (const [g, log] of [[sent, p.asks], [held, p.holds]]) for (const t0 of log) {
    const b = now - t0 >= WINDOW ? g : g === sent ? early : null; if (!b) continue;
    const got = p.gifts.filter(x => x.t > t0 && x.t - t0 <= WINDOW); b.n++; if (got.length) { b.gave++; b.money += got.reduce((s, x) => s + x.a, 0); }
    const before = p.gifts.filter(x => x.t <= t0); if (b === sent && before.length) expected += score({ gifts: before }, M, unit, t0).p;
  }
  return { sent, held, early, expected };
}
// How many people one request should go to (analysis/enough.py). Whoever is not needed stays free for another animal. `enough` is for a need that cannot wait: the fewest people who should cover it at once, 8 times in 10. Every other need goes out in waves, below.
// One reply rate and one typical gift are learned from earlier waves: people who gave over people asked. Both start from a guess worth a single giver. `sure` is how many givers they rest on.
// A Bayesian model with a proper likelihood for needs that close early was tried in its place and paid for no more needs.
export const GUESS = { rate: .0065, gift: 25 }, SPREAD = 1.63; // 0.65 %: the better of two yearly email appeals of a Danish charity. The spread of gifts comes from the KDD Cup 1998 learning file.
export function learn(waves, g = GUESS) { const sum = k => waves.reduce((a, d) => a + d[k], 0), gave = sum('gave') + 1; return { rate: gave / (sum('asked') + 1 / g.rate), gift: (sum('sum') + g.gift) / gave, sure: gave }; }
export function enough(need, { rate, gift, sure }, most) {
  const covers = n => { const m = n * rate * gift; return m - .8416 * Math.sqrt(m * gift * SPREAD + m * m / sure) >= need; };
  if (!covers(most)) return { n: most, covered: false }; let lo = 0, hi = most; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (covers(mid)) hi = mid; else lo = mid; } return { n: hi, covered: true };
}
// One wave of a request: ask enough people for part of what is missing, wait, count, and ask again only while money is still missing.
// While the rate is uncertain, a wave counts on a better one than seen so far, by HOPE over the square root of the givers. Too few people asked can be mended in five days, too many can't. Shares and hope were chosen on the learning file.
// While nobody has given, a wave goes to 400 people at most, after one gift 800, and so on: a first guess can be far too low. No wave takes more than half of the people who are left (or 20), or more than 2,000.
export const SHARE = [.7, .7, 1, 1.5], HOPE = 2, WAVES = 6, WAIT = 5 * 864e5;
export const wave = (rest, { rate, gift, sure }, i, free) => Math.min(free, Math.max(1, Math.ceil(SHARE[Math.min(i, SHARE.length - 1)] * rest / (rate * (1 + HOPE / Math.sqrt(sure)) * gift))), Math.floor(400 * sure), Math.max(20, Math.ceil(free / 2)), 2000);
export const learnedScale = (gave, expected) => (gave + 5) / (expected + 5); // starts at 1 and moves only as fast as finished replies come in
// The key is a random word kept with the list. Without it, a code could be traced back to a phone number by trying them all.
export const codeOf = (id, key = '') => 'PP' + Math.floor(hash(`${id}#${key}`) * 36 ** 7).toString(36).toUpperCase().padStart(7, '0');
// donors' WhatsApp replies, pasted by the shelter. A line belongs to the code on it; a line without a code belongs to the code above only if nobody new is speaking.
const SPEAKER = /^\s*(\[[^\]]*\d[^\]]*\]|\d{1,2}[/.:-]\d|[^\s:][^:\n]{0,40}:\s)/;
const says = saysStop;
// Only a plain "gave RM 50" counts. "Will give", "haven't paid" or an amount that could be read two ways is left for a person to check.
function readAnswer(s) {
  const out = [], g = s.match(/\b(gave|derma|paid)\b[\s:]*(rm|myr)?\s*(\d[\d.,]*)/i);
  if (g) {
    const before = s.slice(0, g.index), after = s.slice(g.index + g[0].length), n = g[3].replace(/[.,]+$/, ''), doubt = /\b(\w+n['’]t|not|never|no|will|would|belum|tak|tidak|akan)\b[^.,!?\n]*$|[没未]\S{0,4}$/i.test(before) || /^(\w|\s?\d)/.test(after) || /[.,]\d{3}$/.test(n) && !/^\d{1,3}(,\d{3})+$/.test(n) || !g[2] && /^\s+(?!monthly|every|each|per\b|a month|ringgit|rm\b|setiap|tiap|for\b|to\b|today|yesterday|just|now|thank|terima|and\b|but\b|please|stop)\p{L}/iu.test(after), a = doubt ? NaN : readAmount(n);
    if (a > 0 && a <= 1e4) out.push({ what: 'GAVE', a, monthly: /\bmonthly\b|\b(every|each|per|a) month\b|\b(setiap|tiap) bulan\b|\bsebulan\b|每月/i.test(s) && !/\b(not|no|bukan)\s+(monthly|every month|each month|a month|setiap bulan)/i.test(s) });
  }
  if (says(s)) out.push({ what: 'STOP', a: 0 }); if (!out.length && !g && /\b(later|not now|nanti)\b|以后|暂时/i.test(s)) out.push({ what: 'LATE', a: 0 }); return out;
}
export function readReplies(text) {
  const found = [], CODE = /\bPP[0-9A-Z]{7}\b/gi; let loose = false, open = null;
  const close = () => { if (open) { const r = readAnswer(open.s); found.push(...(r.length ? r : [{ what: '', a: 0 }]).map(x => ({ code: open.code, ...x }))); open = null; } };
  for (const line of text.split(/\r?\n/)) {
    const hits = [...line.matchAll(CODE)];
    if (!hits.length) { if (open && line.trim() && !SPEAKER.test(line) && !readAnswer(open.s).length) { open.s += '\n' + line; continue; } close(); if (says(line)) loose = true; continue; }
    close(); hits.forEach((m, i) => { close(); const after = line.slice(m.index + m[0].length, hits[i + 1]?.index), before = i ? '' : line.slice(0, m.index); open = { code: m[0].toUpperCase(), s: readAnswer(after).length && !says(before) ? after : `${after}\n${before}` }; });
  }
  close(); return { found, loose };
}

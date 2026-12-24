import { drawCard, photoURL } from './art.js'; import { W, dec } from './words.js'; import { call, sum } from './shared.js';
const isBox = v => typeof v === 'string' && /^[\w-]{20}$/.test(v), m = document.querySelector('#m'), el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k.filter(x => x != null)); return n; }, str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
// Two kinds of link. "#~id" is a card held by the shared desk, so the answer goes straight back. Anything else carries the whole card and the answer returns by WhatsApp.
const raw = location.hash.slice(1), id = /^~([\w-]{20})$/.exec(raw)?.[1]; let c = null, why = '';
try { const x = id ? await call('GET', 'cards/' + id) : dec(raw); if (id && x.status === 0) why = 'off'; if (typeof x.g === 'string' && x.g && typeof x.b === 'string' && x.b && Object.hasOwn(W, x.w) && (id || /^PP[0-9A-Z]{7}$/.test(x.i))) c = x; } catch { }
if (!c) m.replaceChildren(el('h1', { textContent: why ? 'The postcard did not load.' : id ? 'This postcard is no longer here.' : 'This postcard link is incomplete.' }), el('p', { textContent: why ? 'Check your connection and reload the page.' : id ? 'Test cards are deleted after a week. Ask the shelter to send a new one.' : 'Ask the shelter to send it again, and copy the whole link.' }));
else {
  const t = W[c.w], who = str(c.a, 60) || t.us, canvas = el('canvas'), box = el('section'), tel = !id && /^\d{10,15}$/.test(c.t) ? c.t : '', KEY = `pp:${c.i}:${c.m || c.d}`;
  const state = () => c.stopped ? 's' : given() || (c.answer === 'LATE' ? 'l' : ''), given = () => c.answer === 'GAVE' ? 'g' + c.amount + (c.monthly ? 'm' : '') : ''; let was = '', twice = false; if (id) was = state(); else try { was = localStorage.getItem(KEY) || ''; } catch { }
  const small = !id ? t.sim : c.sandbox ? t.test : c.preview ? `${t.demo} ${t.preview}` : t.demo;
  // Saves the answer, and says so only if it was saved.
  const put = async v => {
    if (!id) { try { localStorage.setItem(KEY, v); } catch { } return true; }
    const r = await call('POST', `cards/${id}/answer`, v ? { what: { g: 'GAVE', s: 'STOP', l: 'LATE' }[v[0]], ...(v[0] === 'g' ? { amount: parseFloat(v.slice(1)), monthly: v.endsWith('m') } : {}) } : { what: 'UNDO', of: was === 's' ? 'STOP' : 'LATE' }); if (r.status !== 200) return false; if (r.closed && !r.recorded) { Object.assign(c, { closed: r.closed, f: r.f ?? c.f, left: r.left, cap: r.cap }); was = state(); } else if (r.recorded) { twice = v[0] === 'g' && (c.answer === 'GAVE' || r.amount !== parseFloat(v.slice(1)) || r.monthly !== v.endsWith('m')); Object.assign(c, { answer: r.answer, amount: r.amount, monthly: r.monthly, stopped: r.stopped, ...(r.inbox ? { f: r.f ?? c.f, left: r.left, cap: r.cap, match: r.match, closed: r.closed } : {}) }); was = state(); } else was = v; parent !== window && parent.postMessage('pp-answer', location.origin); return true;
  };
  document.documentElement.lang = c.w; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${str(c.g, 90)}. ${str(c.b, 420)}. ${str(c.s, 70)}`); m.replaceChildren(...(id && c.from ? [el('p', { className: 'note', textContent: c.from })] : []), canvas, box);
  drawCard(canvas, { photo: c.p === 1 || c.photo === 'demo' ? 'demo' : isBox(c.photo) && photoURL(c), animal: str(c.a, 60) || 'Shelter', kind: str(c.k, 10), greeting: str(c.g, 90), body: str(c.b, 420), sender: str(c.s, 70), date: str(c.d, 8), tall: innerWidth < 620 }).then(() => canvas.classList.add('pop'));
  const ladder = Array.isArray(c.l) ? c.l.filter(v => Number.isInteger(v) && v >= 1 && v <= 1e4).slice(0, 3) : [], goal = str(c.n, 60) && c.r > 0 && c.r <= 1e6 ? +c.r : 0, had = () => Math.min(Math.max(+c.f || 0, 0), goal), inbox = !!c.follower;
  const end = (h, code, tellWhy, noTel, undo) => {
    const x = el('h1', { textContent: h, tabIndex: -1 }); box.replaceChildren(x);
    if (id) box.append(el('p', { textContent: c.preview && !c.sandbox ? t.preview : t.heard + (code.startsWith('GAVE') ? ' ' + (twice ? t.twice : t.news) : code === 'STOP' && c.answer === 'GAVE' ? ' ' + t.ok(who, c.amount) : ''), style: 'margin-top:10px' }));
    else if (tel) box.append(el('p', { textContent: tellWhy, style: 'margin:10px 0 14px' }), el('a', { className: 'btn main', target: '_blank', rel: 'noopener', href: `https://wa.me/${tel}?text=${encodeURIComponent(`${c.i} ${code}`)}`, textContent: t.tell }));
    else if (noTel) box.append(el('p', { style: 'margin-top:10px' }, noTel, ' ', el('b', { textContent: `${c.i} ${code}` })));
    if (inbox && code.startsWith('GAVE') && c.match > 0) box.append(el('p', { textContent: t.doubled(str(c.sponsor, 60), sum(c.match)), style: 'margin-top:10px;font-weight:700' })); if (inbox && code === 'LATER') box.append(el('p', { textContent: t.stay(who), style: 'margin-top:10px' }));
    if (id && c.ref && code.startsWith('GAVE')) box.append(el('p', { textContent: `${t.ref} ${c.ref}`, className: 'note', style: 'margin-top:10px' }));
    if (small) box.append(el('p', { textContent: small, className: 'note', style: 'margin-top:12px' }));
    if (undo) box.append(el('div', { className: 'quiet' }, el('button', { textContent: t.undo, onclick: e => save(e.target, '', () => start()) }))); x.focus({ preventScroll: true });
  };
  const save = async (b, v, then) => { b.disabled = true; const ok = await put(v); b.disabled = false; if (ok) { if (!id) { was = v; then(); } else start(); } // with the shared desk, show what it holds, not what this tab last knew
    else { box.querySelector('.lost')?.remove(); box.append(el('p', { className: 'lost', role: 'alert', textContent: t.lost })); } };
  const bar = v => { if (!goal) return null; const p = el('progress', { max: goal, value: Math.min(v, goal) }); p.setAttribute('aria-label', t.goal(sum(v), sum(goal))); return el('div', { className: 'need' }, el('b', { textContent: str(c.n, 60)[0].toUpperCase() + str(c.n, 60).slice(1) }), p, el('span', { textContent: t.goal(sum(v), sum(goal)) })); };
  const done = { g: (v, m) => { end(inbox ? t.ty(who, sum(v), m) : t.ok(who, v) + (m ? ` ${t.month}.` : ''), `GAVE RM ${v}${m ? ' MONTHLY' : ''}`, t.tellGift, t.tellGift); if (id) box.append(el('div', { className: 'quiet' }, stopper())); }, l: () => end(inbox ? t.rest : id ? t.laterOk : t.nearly, 'LATER', t.tellLater, t.replyLater, true), s: () => end(inbox ? t.allOk : id ? t.stopOk : t.nearly, 'STOP', t.tellStop, t.replyStop, true) };
  const stopper = () => el('button', { textContent: inbox ? t.stopAll : t.stop, onclick: e => save(e.target, 's', done.s) });
  function ask() {
    if (inbox && c.closed) return box.replaceChildren(el('h1', { textContent: c.closed === 'home' ? t.gotHome(who) : t.met }), ...[bar(had())].filter(Boolean), el('div', { className: 'quiet' }, stopper()));
    // Never suggest more than what is still missing.
    const rest = goal - had(), top = inbox && goal ? Math.min(1e4, rest) : 1e4, fit = inbox && goal ? ladder.filter(a => a <= rest) : ladder, steps = fit.length ? fit : [Math.max(1, Math.ceil(rest))], first = steps[Math.min(1, steps.length - 1)], spon = el('p', { style: 'margin:10px 0;font-weight:700' }); spon.setAttribute('role', 'status'); let v = first; const oth = el('input', { id: 'oth', type: 'number', min: 1, max: top, inputMode: 'decimal' }), msg = el('p', { id: 'msg' }), pay = el('button', { id: 'pay', className: 'main' }), mon = el('input', { type: 'checkbox', id: 'mon', onchange: () => up() }), bs = steps.map(a => el('button', { textContent: 'RM ' + a, onclick: () => { v = a; oth.value = ''; up(); } })); msg.setAttribute('role', 'alert');
    const up = () => { bs.forEach((b, i) => b.setAttribute('aria-pressed', !oth.value && steps[i] === v)); const good = v >= 1 && v <= top, x = good ? Math.max(0, Math.min(v, +c.cap || 0, goal - had() - v)) : 0; pay.textContent = good ? t.giveBtn(sum(v), mon.checked) : t.give; msg.textContent = ''; spon.textContent = !(c.cap > 0) ? t.gone(str(c.sponsor, 60)) : x >= .01 ? t.adds(str(c.sponsor, 60), sum(v), sum(x)) : good ? t.covers : ''; }; oth.oninput = () => { v = oth.value === '' ? first : Math.round(+oth.value * 100) / 100; up(); };
    pay.onclick = () => { if (!(v >= 1 && v <= top)) { msg.textContent = v > top && top < 1e4 ? t.most(who, sum(top)) : t.bad; oth.focus(); return; } const m = mon.checked, a = v; save(pay, 'g' + a + (m ? 'm' : ''), () => done.g(a, m)); };
    box.replaceChildren(el('h1', { textContent: (inbox ? t.ask1 : t.ask)(who) }), ...[bar(had()), ].filter(Boolean), el('div', { className: 'amts' }, ...bs), ...(inbox && c.sponsor ? [spon] : []), el('label', { htmlFor: 'oth', textContent: t.other + ' (RM)' }), oth, el('label', { className: 'mon' }, mon, ' ' + t.month), msg, pay, el('p', { className: 'note', style: 'margin-top:8px', textContent: t.pay + (c.w === 'zh' ? '。' : '. ') + small }), el('div', { className: 'quiet' }, el('button', { textContent: t.later, onclick: e => save(e.target, 'l', done.l) }), stopper())); up();
  }
  // The follower's own page can stop and change everything, so a forwarded card doesn't lead there. It is linked only on the device that already knows it.
  let mine = ''; try { mine = localStorage.getItem('pp-follow:' + c.pet) || ''; } catch { }
  if (inbox && isBox(mine)) m.append(el('p', {}, el('a', { href: `follow.html#~${mine}`, textContent: t.inbox(who), style: 'color:var(--blue)' })));
  function start() { if (done[was[0]]) done[was[0]](parseFloat(was.slice(1)), was.endsWith('m')); else if (ladder.length) ask(); else box.replaceChildren(el('div', { className: 'quiet' }, stopper()), el('p', { className: 'note', textContent: small })); }
  start();
}
if (parent !== window) addEventListener('keydown', e => { if (e.key === 'Escape') parent.postMessage('pp-close', location.origin); });
addEventListener('hashchange', () => location.reload());
// On the test desk this page sits in the follower's phone. When something changes there, an unanswered card is drawn again.
addEventListener('message', e => { if (e.origin === location.origin && e.data === 'pp-new' && document.querySelector('#pay')) location.reload(); });

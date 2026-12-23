// What a visitor sees. "#id" is an animal's listing, "#~id" is a follower's own inbox. The email is hashed here and never sent.
import { animalURL, drawCard } from './art.js'; import { call, sha } from './shared.js';
const m = document.querySelector('#m'), el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k.filter(x => x != null)); return n; }, note = t => el('p', { className: 'note', textContent: t }), row = (...k) => el('div', { className: 'row' }, ...k);
const raw = location.hash.slice(1), box = /^~([\w-]{20})$/.exec(raw)?.[1], pet = /^[\w-]{20}$/.test(raw) ? raw : '', day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const WAIT = 'That did not go through. Check your connection and try again.', msg = el('p', { className: 'bad' }); msg.setAttribute('role', 'alert');
const press = (text, go, main) => { const b = el('button', { textContent: text, className: main ? 'main' : '' }); b.onclick = async () => { b.disabled = true; msg.textContent = ''; const bad = await go(); b.disabled = false; if (bad) { msg.textContent = bad; b.after(msg); } }; return b; };
const say = r => r.status === 200 ? '' : r.status === 429 ? 'This test animal has all the followers it can take.' : r.status === 409 ? 'This animal has just found a home.' : r.status === 501 ? 'Following real animals is not open yet. Addresses need to be confirmed first.' : r.status === 400 ? 'Something in that was not right.' : WAIT;
const go = id => { location.hash = '~' + id; }, gone = (h, p) => m.replaceChildren(el('h1', { textContent: h }), el('p', { textContent: p }), el('p', {}, el('a', { href: 'rescue.html', target: '_top', textContent: 'Open the rescuer’s page', style: 'color:var(--blue)' })));

async function listing() {
  const a = await call('GET', 'animals/' + pet); if (a.status !== 200) return a.status === 404 ? gone('This animal is no longer here.', 'Test animals are deleted after a week.') : gone('The page did not load.', WAIT);
  document.title = a.name; const mail = el('input', { type: 'email', id: 'mail', autocomplete: 'email', maxLength: 120 }), key = 'pp-follow:' + pet; let mine = ''; try { mine = localStorage.getItem(key) || ''; } catch { }
  const join = async () => {
    const v = mail.value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { mail.focus(); return 'Enter an email address. Any made-up one works here.'; }
    const r = await call('POST', `animals/${pet}/follow`, { who: await sha('e:' + v), demo: true }); if (r.status === 200) { try { localStorage.setItem(key, r.inbox); } catch { } parent !== window && parent.postMessage('pp-follow', location.origin); go(r.inbox); } return say(r);
  };
  mail.onkeydown = e => { if (e.key === 'Enter') form.querySelector('.main').click(); };
  const form = a.home ? el('p', { textContent: `${a.name} has a home.` }) : /^[\w-]{20}$/.test(mine) ? press(`Open ${a.name}’s postcards`, () => go(mine), true) : el('div', { className: 'stack' }, el('label', { htmlFor: 'mail', textContent: `Get a postcard when ${a.name} has news` }), mail, press(`Follow ${a.name}, free`, join, true), note('Mostly news. At most one request for money in 60 days, from all rescuers together. This is a demo: your address stays in this browser, and postcards arrive on this page instead of by email.'));
  m.replaceChildren(el('div', { className: 'pet' }, el('img', { src: animalURL(a.name, a.kind), alt: `Drawing of ${a.name}` }), el('div', { className: 'stack' }, el('h1', { textContent: a.name }), el('p', { textContent: a.about }), form)), ...(a.news.length ? [el('section', {}, el('h2', { textContent: 'Latest news' }), ...a.news.map(n => el('div', { className: 'old' }, el('span', { className: 'note', textContent: day(n.made) }), n.body)))] : []));
}

let seen = '';
async function inbox(quiet) {
  const d = await call('GET', 'follows/' + box); if (d.status !== 200) return quiet ? 0 : d.status === 404 ? gone('This inbox is no longer here.', 'Test inboxes are deleted after a week.') : gone('Your postcards did not load.', WAIT);
  const now = JSON.stringify([d.animal, d.cards, d.ended, d.stopped, d.others]); if (quiet && (now === seen || m.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return; seen = now;
  const a = d.animal, act = (what, body = {}) => async () => { const r = await call('POST', `follows/${box}/${what}`, body); if (r.status === 200) { if (r.inbox) go(r.inbox); else await inbox(); } return say(r); }, cards = d.cards.filter(c => c.mode !== 'gift'), gifts = d.cards.filter(c => c.answer === 'GAVE').reduce((s, c) => s + c.amount, 0); document.title = `${a.name}’s postcards`; document.documentElement.lang = 'en';
  if (d.stopped || d.ended) return m.replaceChildren(el('h1', { textContent: d.stopped ? 'You have stopped all postcards.' : `You no longer follow ${a.name}.` }), el('p', { textContent: d.stopped ? 'No rescuer here will write to you.' : 'Other animals you follow are not affected.' }), press(d.stopped ? 'Start the postcards again' : `Follow ${a.name} again`, act('resume'), true));
  const [c, ...old] = cards, post = c && el('canvas'); if (c) { post.setAttribute('role', 'img'); post.setAttribute('aria-label', `${c.g}. ${c.b}`); drawCard(post, { animal: c.a, kind: c.k, greeting: c.g, body: c.b, sender: c.s, date: c.d, tall: innerWidth < 620 }).then(() => quiet && post.classList.add('pop')); }
  const amount = el('input', { type: 'number', id: 'amt', min: 1, max: 10000, value: 25, inputMode: 'decimal', style: 'width:110px' }); let giftId = '';
  const give = press('Give', async () => { const v = Math.round(+amount.value * 100) / 100; if (!(v >= 1 && v <= 1e4)) { amount.focus(); return 'Enter an amount from RM 1 to RM 10,000.'; } giftId ||= btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_'); return act('give', { amount: v, id: giftId })(); });
  m.replaceChildren(...[
    el('h1', { textContent: a.home ? `${a.name} has a home.` : c ? `News from ${a.name}` : `You follow ${a.name}.` }), !c && el('p', { textContent: 'The first postcard comes when the rescuer writes an update.' }),
    c && el('div', { className: 'post' }, post, c.mode === 'ask' ? c.answer === 'GAVE' ? el('p', { textContent: `You gave RM ${c.amount}. Thank you.` }) : c.answer === 'LATE' ? el('p', { textContent: 'You said not now. The news keeps coming.' }) : el('a', { className: 'btn main', href: 'card.html#~' + c.id, textContent: `Help ${a.name}` }) : null),
    d.others.length > 0 && a.home && el('section', { className: 'stack' }, el('h2', { textContent: 'Who would you like to follow next?' }), el('div', { className: 'next' }, ...d.others.map(o => { const b = press('', act('next', { animal: o.id })); b.append(el('img', { src: animalURL(o.name, o.kind), alt: '' }), o.name); return b; }))),
    old.length > 0 && el('section', {}, el('h2', { textContent: 'Earlier postcards' }), ...old.map(x => el('div', { className: 'old' }, el('span', { className: 'note', textContent: day(x.made) + (x.answer === 'GAVE' ? `. You gave RM ${x.amount}` : '') }), x.b))),
    !a.home && el('details', {}, el('summary', { textContent: `Give to ${a.name} without being asked` }), el('div', { className: 'row', style: 'margin-top:10px' }, el('label', { htmlFor: 'amt', textContent: 'Amount (RM)' }), amount, give), note('Demo only. No money moves.')), gifts > 0 && note(`You have given ${a.name} RM ${gifts} in all.`),
    el('div', { className: 'row quiet' }, a.home ? null : press(`Stop following ${a.name}`, act('leave')), press('Stop all postcards, from every rescuer', act('stop')))
  ].filter(Boolean));
}
if (box) { inbox(); setInterval(() => document.hidden || inbox(true), 4000); } else if (pet) listing(); else gone('This link is incomplete.', 'Copy the whole link and try again.');
addEventListener('hashchange', () => location.reload());

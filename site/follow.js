// What a visitor sees. "#id" is an animal's listing, "#~id" is a follower's own inbox. The email is hashed here and never sent.
import { animalURL, drawCard } from './art.js'; import { call, sha, freshId, sum } from './shared.js'; import { LANG } from './words.js'; import { F } from './follow-words.js';
const m = document.querySelector('#m'), el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k.filter(x => x != null && x !== false)); return n; }, note = t => el('p', { className: 'note', textContent: t }), row = (...k) => el('div', { className: 'row' }, ...k);
const raw = location.hash.slice(1), box = /^~([\w-]{20})$/.exec(raw)?.[1], pet = /^[\w-]{20}$/.test(raw) ? raw : ''; let lang = 'en'; try { lang = localStorage.getItem('pp-lang') || (navigator.language || '').slice(0, 2); } catch { } if (!Object.hasOwn(F, lang)) lang = 'en'; let t = F[lang];
const day = x => new Date(x).toLocaleDateString({ en: 'en-GB', ms: 'ms-MY', zh: 'zh-CN' }[lang], { day: 'numeric', month: 'short' }), msg = el('p', { className: 'bad' }); msg.setAttribute('role', 'alert');
const press = (text, go, main) => { const b = el('button', { textContent: text, className: main ? 'main' : '' }); b.onclick = async () => { b.disabled = true; msg.textContent = ''; const bad = await go(); b.disabled = false; if (bad) { msg.textContent = bad; b.after(msg); } }; return b; };
const say = r => r.status === 200 ? '' : { 429: t.full, 409: r.error === 'already following' ? t.twice : t.nowHome, 501: t.closed, 400: t.wrong }[r.status] || t.lost, go = id => { location.hash = '~' + id; };
const show = (h, ...rest) => { const x = el('h1', { textContent: h, tabIndex: -1 }); document.documentElement.lang = lang; m.replaceChildren(x, ...rest.filter(Boolean)); return x; }, gone = (h, p) => show(h, el('p', { textContent: p }), el('p', {}, el('a', { href: 'rescue.html', target: '_top', textContent: t.desk, style: 'color:var(--blue)' })));

async function listing() {
  const a = await call('GET', 'animals/' + pet); if (a.status !== 200) return a.status === 404 ? gone(t.noPet, t.noPetWhy) : gone(t.noLoad, t.lost);
  const key = 'pp-follow:' + pet; let mine = ''; try { mine = localStorage.getItem(key) || ''; } catch { }
  const draw = typed => {
    document.title = a.name; document.documentElement.lang = lang; const mail = el('input', { type: 'email', id: 'mail', autocomplete: 'email', maxLength: 120, value: typed || '' }), pick = el('select', { id: 'lang', onchange: () => { lang = pick.value; t = F[lang]; try { localStorage.setItem('pp-lang', lang); } catch { } draw(mail.value); m.querySelector('#lang').focus(); } }, ...Object.entries(LANG).map(([v, n]) => el('option', { value: v, textContent: n, selected: v === lang })));
    const join = press(t.follow(a.name), async () => {
      const v = mail.value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { mail.focus(); return t.badMail; }
      const r = await call('POST', `animals/${pet}/follow`, { who: await sha('e:' + v), lang, demo: true }); if (r.status === 200) { try { localStorage.setItem(key, r.inbox); } catch { } parent !== window && parent.postMessage('pp-follow', location.origin); go(r.inbox); } return say(r);
    }, true); mail.onkeydown = e => { if (e.key === 'Enter') join.click(); };
    const form = a.home ? [el('p', { textContent: t.home(a.name) })] : /^[\w-]{20}$/.test(mine) ? [press(t.open(a.name), () => go(mine), true)] : [el('h2', { textContent: t.get(a.name) }), el('label', { htmlFor: 'mail', textContent: t.mail }), mail, el('label', { htmlFor: 'lang', textContent: t.lang }), pick, join, el('p', { textContent: t.promise }), a.from ? null : note(t.demo)];
    m.replaceChildren(el('div', { className: 'pet' }, el('img', { src: animalURL(a.name, a.kind), alt: a.name }), el('div', { className: 'stack' }, el('h1', { textContent: a.name }), el('p', { textContent: a.about }), ...form)), ...(a.news.length ? [el('section', {}, el('h2', { textContent: t.latest }), ...a.news.map(n => el('div', { className: 'old' }, el('span', { className: 'note', textContent: day(n.made) }), n.body)))] : []));
  }; draw();
}

let seen = '', thanked = 0;
async function inbox(quiet) {
  const d = await call('GET', 'follows/' + box); if (d.status !== 200) return quiet ? 0 : d.status === 404 ? gone(t.noBox, t.noBoxWhy) : gone(t.noLoad, t.lost); if (Object.hasOwn(F, d.lang)) { lang = d.lang; t = F[lang]; }
  const now = JSON.stringify([d.animal, d.cards, d.ended, d.stopped, d.others, d.closed]); if (quiet && (now === seen || document.activeElement?.tagName === 'INPUT')) return; seen = now;
  const a = d.animal, act = (what, body = {}) => async () => { const r = await call('POST', `follows/${box}/${what}`, body); if (r.status === 200) { if (r.inbox) { try { localStorage.setItem('pp-follow:' + body.animal, r.inbox); } catch { } parent !== window && parent.postMessage('pp-answer', location.origin); go(r.inbox); } else { if (what === 'give') thanked = r.amount; parent !== window && parent.postMessage('pp-answer', location.origin); await inbox(); m.querySelector('h1').focus(); if (thanked) m.querySelector('.thanks')?.scrollIntoView({ block: 'nearest' }); } } return say(r); };
  const cards = d.cards.filter(c => c.mode !== 'gift'), gifts = d.cards.filter(c => c.answer === 'GAVE').reduce((s, c) => s + c.amount, 0); document.title = t.title(a.name);
  if (d.stopped || d.ended) return show(d.stopped ? t.allDone : t.left(a.name), el('p', { textContent: d.stopped ? t.allWhy : t.leftWhy }), press(d.stopped ? t.back : t.again(a.name), act('resume'), true));
  const [c, ...old] = cards, post = c && el('canvas'); if (c) { post.setAttribute('role', 'img'); post.setAttribute('aria-label', `${c.g}. ${c.b}`); drawCard(post, { animal: c.a, kind: c.k, greeting: c.g, body: c.b, sender: c.s, date: c.d, tall: innerWidth < 620 }).then(() => quiet && post.classList.add('pop')); }
  const amount = el('input', { type: 'number', id: 'amt', min: 1, max: 10000, value: 25, inputMode: 'decimal', style: 'width:110px' }); let giftId = '';
  const give = press(t.give, async () => { const v = Math.round(+amount.value * 100) / 100; if (!(v >= 1 && v <= 1e4)) { amount.focus(); return t.badSum; } giftId ||= freshId(); return act('give', { amount: v, id: giftId })(); }), monthly = d.cards.some(x => x.monthly);
  show(a.home ? t.home(a.name) : c ? t.news(a.name) : t.you(a.name), !c && el('p', { textContent: t.first }),
    c && el('div', { className: 'post' }, post, c.mode === 'ask' && (c.answer === 'GAVE' ? el('p', { textContent: t.gave(sum(c.amount), c.monthly) + (c.match ? ' ' + t.added(d.sponsor, sum(c.match)) : '') }) : c.answer === 'LATE' ? el('p', { textContent: t.late }) : d.closed ? el('p', { textContent: d.closed === 'home' ? t.home(a.name) : t.funded }) : el('a', { className: 'btn main', href: 'card.html#~' + c.id, textContent: t.help(a.name) }))),
    a.home && d.others.length > 0 && el('section', { className: 'stack' }, el('h2', { textContent: t.next }), el('div', { className: 'next' }, ...d.others.map(o => { const b = press('', act('next', { animal: o.id })); b.append(el('img', { src: animalURL(o.name, o.kind), alt: '' }), o.name); return b; }))),
    old.length > 0 && el('section', {}, el('h2', { textContent: t.older }), ...old.map(x => el('div', { className: 'old' }, el('span', { className: 'note', textContent: day(x.made) + (x.answer === 'GAVE' ? `. ${t.oldGift(sum(x.amount))}` : '') }), x.b))),
    thanked ? el('p', { className: 'thanks', textContent: t.thanks(a.name, sum(thanked)) }) : !a.home && el('details', {}, el('summary', { textContent: t.free(a.name) }), el('div', { className: 'row', style: 'margin:10px 0' }, el('label', { htmlFor: 'amt', textContent: t.amount }), amount, give), note(t.noMoney)), gifts > 0 && note(t.total(a.name, sum(gifts))),
    el('div', { className: 'row quiet' }, monthly && press(t.unmonth, act('unmonthly')), !a.home && press(t.leave(a.name), act('leave')), press(t.all, act('stop'))));
}
if (box) { inbox(); setInterval(() => document.hidden || inbox(true), 4000); addEventListener('message', e => { if (e.origin === location.origin && e.data === 'pp-new') inbox(true); }); } else if (pet) listing(); else gone(t.noLink, t.noLinkWhy);
addEventListener('hashchange', () => location.reload());

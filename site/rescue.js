// The rescuer's side of following. One update per animal goes to everyone who follows it. The phone beside it shows what one follower sees.
import { animalURL } from './art.js'; import { call, sha } from './shared.js';
const root = document.querySelector('#r'), el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k.filter(x => x != null)); return n; }, note = t => el('p', { className: 'note', textContent: t }), KEY = 'pp-rescue', rm = v => 'RM ' + (+v).toLocaleString('en-MY');
const get = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, put = v => { try { localStorage.setItem(KEY, v); } catch { } }, people = n => n === 1 ? '1 follower' : n + ' followers';
const PETS = [['Bobby', 'dog', 'Dog, 4 years, Petaling Jaya. Found by a drain with a skin infection. Still waiting for a home.'], ['Mochi', 'cat', 'Cat, 2 years, Klang. Very shy. Came out from under the cupboard after nine weeks.'], ['Lucky', 'dog', 'Dog, 6 years, Shah Alam. Had an eye infection. Has just found out what a ball is for.']];
const TEXT = { news: 'My skin has stopped itching and my fur is growing back. I sleep on the good cushion now.', ask: 'The vet says one more month of treatment and I am done.', home: 'I have a home! There is a garden, and a very patient cat.' };
const WAIT = 'That did not go through. Check your connection and try again.'; let key = get(), at = '', data;
const fail = (h, p, again) => root.replaceChildren(el('h1', { textContent: h }), el('p', { textContent: p }), again ? el('button', { className: 'main', textContent: 'Try again', onclick: () => location.reload() }) : '');

async function open() {
  if (key) { data = await call('GET', 'animals', null, key); if (data.status !== 401) return data.status === 200 ? (data.animals.length ? draw() : seed()) : fail('The desk did not open.', WAIT, true); }
  const d = await call('POST', 'desks', { name: 'Kampung Paws' }); if (!d.key) return d.status === 429 ? fail('No more test desks today.', 'Try again tomorrow.') : fail('The desk did not open.', d.plain ? 'Following needs the shared desk, and this copy of the site runs without one.' : WAIT, !d.plain);
  key = d.key; put(key); return seed();
}
async function seed() { for (const [name, kind, about] of PETS) { const r = await call('POST', 'animals', { name, kind, about }, key); if (r.status !== 200) return fail('The desk did not open.', WAIT, true); } data = await call('GET', 'animals', null, key); return data.status === 200 ? draw() : fail('The desk did not open.', WAIT, true); }

let frame, top, form, nums;
function draw() {
  at = data.animals.find(a => !a.home)?.id || data.animals[0].id; top = el('div', { className: 'pets', role: 'group' }); top.setAttribute('aria-label', 'Animals'); form = el('div'); nums = el('section', { className: 'stack' }); frame = el('iframe', { title: 'What a follower sees' });
  root.removeAttribute('role'); root.replaceChildren(el('div', { className: 'desk' }, el('div', { className: 'stack', style: 'justify-items:stretch;gap:20px' }, el('h1', { textContent: 'Write one update. Everyone who follows the animal gets a postcard.' }), top, form, nums), el('div', { className: 'stack', style: 'justify-items:stretch' }, el('h2', { textContent: 'A follower’s phone' }), note('Follow the animal here first, then send an update.'), el('div', { className: 'phone' }, frame))));
  pick(at);
}
function pick(id) { at = id; let mine = ''; try { mine = localStorage.getItem('pp-follow:' + id) || ''; } catch { } const f = el('iframe', { title: 'What a follower sees', src: `follow.html#${/^[\w-]{20}$/.test(mine) ? '~' + mine : id}` }); frame.replaceWith(f); frame = f; animals(); compose(); numbers(); }
const animals = () => top.replaceChildren(...data.animals.map(a => { const b = el('button', { onclick: () => pick(a.id) }, el('img', { src: animalURL(a.name, a.kind), alt: '' }), el('span', {}, a.name, el('small', { textContent: a.home ? 'Has a home' : people(a.followers) }))); b.setAttribute('aria-pressed', a.id === at); return b; }));
async function reload() { const d = await call('GET', 'animals', null, key); if (d.status === 200) { data = d; const f = document.activeElement, i = [...top.children].indexOf(f); animals(); top.children[i]?.focus(); numbers(); } }

function compose() {
  const a = data.animals.find(x => x.id === at); if (a.home) return form.replaceChildren(el('div', { className: 'write' }, el('h2', { textContent: `${a.name} has a home.` }), el('p', { textContent: 'Followers got the good news and can choose who to follow next.' })));
  let kind = 'news', id = ''; const fresh = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_');
  const words = el('textarea', { id: 'words', rows: 3, maxLength: 260, value: TEXT.news }), field = (id, label, p) => { const i = el('input', { id, ...p }); return el('div', {}, el('label', { htmlFor: id, textContent: label }), i); }, num = { type: 'number', min: 0, inputMode: 'decimal' };
  const more = el('div', { hidden: true, className: 'two' }, field('need', 'What the money is for', { value: 'Last month of treatment', maxLength: 60 }), field('goal', 'What it costs (RM)', { ...num, value: 240 }), field('sponsor', 'Sponsor who doubles gifts (optional)', { value: 'Sample Pet Shop', maxLength: 60 }), field('cap', 'Sponsor pays up to (RM)', { ...num, value: 500 }));
  const out = el('p'), send = el('button', { className: 'main', textContent: 'Send this news' }), why = note(''), v = i => form.querySelector('#' + i).value; out.setAttribute('role', 'status'); out.tabIndex = -1;
  const set = k => { if (words.value === TEXT[kind]) words.value = TEXT[k]; kind = k; id = ''; more.hidden = k !== 'ask'; send.textContent = { news: 'Send this news', ask: 'Send this news and ask for help', home: 'Tell everyone, and close the listing' }[k]; why.textContent = { news: '', ask: 'You do not choose who is asked. Only followers who have had a postcard before, and whom no rescuer has asked in 60 days, see the request. One in five is never asked. Everyone else gets the news alone.', home: 'This is the last postcard. Followers can then choose another animal.' }[k]; };
  const kinds = el('fieldset', { className: 'kinds' }, el('legend', { textContent: 'This update is' }), ...[['news', 'Just news'], ['ask', 'News and a need'], ['home', 'Adopted']].map(([k, t]) => el('label', {}, el('input', { type: 'radio', name: 'kind', value: k, checked: k === 'news', onchange: () => set(k) }), t)));
  send.onclick = async () => {
    out.className = 'bad'; if (!words.value.trim()) { out.textContent = 'Write a sentence or two first.'; return words.focus(); } if (kind === 'ask' && !(v('need').trim() && +v('goal') >= 1)) { out.textContent = 'Say what the money is for and what it costs.'; return form.querySelector(v('need').trim() ? '#goal' : '#need').focus(); } if (kind === 'ask' && v('sponsor').trim() && !(+v('cap') >= 1)) { out.textContent = 'Say how much the sponsor pays, or clear the sponsor’s name.'; return form.querySelector('#cap').focus(); }
    send.disabled = true; out.textContent = ''; id ||= fresh(); const was = at, r = await call('POST', `animals/${at}/updates`, { id, kind, body: words.value, ...(kind === 'ask' ? { need: v('need'), goal: +v('goal'), sponsor: v('sponsor'), cap: v('sponsor').trim() ? +v('cap') : 0 } : {}) }, key); send.disabled = false; if (at !== was) return reload();
    if (r.status !== 200) { out.textContent = r.status === 409 ? 'This animal already has a home.' : r.status === 429 ? 'This test animal has had all the updates it can take.' : r.status === 401 ? 'This test desk has expired. Reload the page for a new one.' : r.status === 400 ? 'Check the amounts and try again.' : WAIT; return; }
    id = ''; out.className = ''; const text = !r.sent ? 'Saved on the listing. Nobody follows this animal yet.' : `Sent to ${people(r.sent)}.` + (kind === 'ask' ? r.asked ? ` ${r.asked} of them ${r.asked === 1 ? 'was' : 'were'} asked for money.` : ' Nobody was asked for money this time: it was their first postcard, they were asked in the last 60 days, or they are in the group that is never asked.' : ''); await reload();
    if (kind === 'home') { compose(); form.firstChild.append(el('p', { textContent: text })); } else { out.textContent = text; }
  };
  const add = el('button', { textContent: 'Add 20 test followers', onclick: async () => { add.disabled = true; let n = 0; const rs = await Promise.all(Array.from({ length: 20 }, async () => call('POST', `animals/${at}/follow`, { who: await sha('e:' + fresh()) }))); n = rs.filter(r => r.status === 200).length; out.className = n ? '' : 'bad'; out.textContent = n ? `${n} made-up followers added. They never answer.` : 'No more test followers can be added.'; add.disabled = false; reload(); } });
  form.replaceChildren(el('div', { className: 'write' }, el('h2', { textContent: `Update for ${a.name}` }), kinds, el('div', {}, el('label', { htmlFor: 'words', textContent: `What ${a.name} says` }), words), more, why, el('div', { className: 'row' }, send, add), out));
}
function numbers() {
  const { asked: a, never: n } = data, line = (t, g) => el('tr', {}, el('td', { textContent: t }), el('td', { textContent: g.people }), el('td', { textContent: g.gave }), el('td', { textContent: g.people ? rm(Math.round(g.amount / g.people * 100) / 100) : '' }));
  nums.replaceChildren(el('h2', { textContent: 'Does asking bring more than news alone?' }), el('table', {}, el('tr', {}, ...['Followers', 'People', 'Gave', 'Per person'].map(x => el('th', { textContent: x }))), line('Can be asked', a), line('Never asked', n)), note('One follower in five, picked at random, is never asked but can still give. The gap between the two rows is what asking really adds. It takes thousands of followers to read it with confidence.'));
}
addEventListener('message', e => { if (e.origin === location.origin && ['pp-follow', 'pp-answer'].includes(e.data)) reload(); });
open();

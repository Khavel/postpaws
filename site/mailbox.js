// The emails a test follower would have had. The server writes them with the same code it uses for real ones (server/mail.js).
import { call } from './shared.js';
const m = document.querySelector('#m'), box = /^#~([\w-]{20})$/.exec(location.hash)?.[1], el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k.filter(Boolean)); return n; };
const r = box ? await call('GET', `follows/${box}/mail`) : {}, day = x => new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
if (r.status !== 200) m.replaceChildren(el('h1', { textContent: 'This mailbox did not open.' }), el('p', { textContent: 'Test mailboxes are deleted after a week. Open it again from the follower’s page.' }));
else m.replaceChildren(el('h1', { textContent: 'Test mailbox' }), el('p', { textContent: 'Nothing here was sent. On a real desk these emails go to the follower’s address, and postcards start only after the first one is confirmed.' }), ...r.mails.map((x, i) => {
  // The email is shown in a frame that can run nothing and open links only in a new tab.
  const f = el('iframe', { title: x.subject, className: 'mail', srcdoc: x.html.replace('<head>', '').replace('<body', '<head><base target="_blank"></head><body') }); f.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
  return el('details', { open: i === 0 }, el('summary', {}, el('b', { textContent: x.subject }), ` ${day(x.made)}`), f, x.first ? el('p', { className: 'note', textContent: 'The button in this copy does nothing: a test desk follows at once.' }) : el('p', { className: 'note', textContent: `Hidden in the email: ${Object.keys(x.headers).join(' and ')}. They let Gmail and others show their own “Unsubscribe” button, which stops every rescuer at once.` }));
}));

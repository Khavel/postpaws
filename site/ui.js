// The language of the pages themselves: English unless the visitor chooses Spanish with the button or with ?lang=es. The postcards have their own language (words.js, follow-words.js).
import { translator } from './translate.js';
const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch { } }, asked = new URLSearchParams(location.search).get('lang');
if (asked === 'es' || asked === 'en') { put('pp-ui', asked); put('pp-lang', asked); }
export const ui = (asked || get('pp-ui')) === 'es' ? 'es' : 'en';
export const missed = new Set(); // phrases without a translation, for tests
let find = s => s;
if (ui === 'es') { const lists = [(await import('./es.js')).ES]; if (location.pathname.includes('evidence')) lists.push((await import('./es-evidence.js')).EVIDENCE); const t = translator(...lists); find = s => { const no = []; const r = t(s, no); no.forEach(x => /[a-z]{2}/i.test(x) && missed.add(x)); return r; }; }
export const tr = v => ui === 'en' ? v : typeof v === 'string' ? find(v) : Array.isArray(v) ? v.map(tr) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tr(x)])) : v;

const button = document.createElement('button'); button.className = 'uilang'; button.lang = ui === 'es' ? 'en' : 'es'; button.textContent = ui === 'es' ? 'English' : 'Español';
button.onclick = () => { const to = button.lang; put('pp-ui', to); put('pp-lang', to); const u = new URL(location.href); u.searchParams.delete('lang'); if (get('pp-ui') !== to) u.searchParams.set('lang', to); u.href === location.href ? location.reload() : location.replace(u.href); };
const head = document.querySelector('body>header'); if (head) head.append(button); else { const p = document.createElement('p'); p.className = 'uibar'; p.append(button); document.querySelector('.airmail').after(p); }

if (ui === 'es') {
  document.documentElement.lang = 'es'; const done = new WeakMap(), NAMES = ['placeholder', 'aria-label', 'title', 'alt'], skip = n => n.closest?.('script,style,textarea,.uilang,[translate=no]');
  const text = n => { if (done.get(n) === n.data || !n.data.trim() || skip(n.parentElement || document.body)) return; const t = find(n.data); done.set(n, t); if (t !== n.data) n.data = t; };
  const names = e => { for (const k of NAMES) { const v = e.getAttribute(k); if (!v || e.closest('.uilang')) continue; const was = done.get(e) || {}; if (was[k] === v) continue; const t = find(v); done.set(e, { ...was, [k]: t }); if (t !== v) e.setAttribute(k, t); } };
  const all = n => { if (n.nodeType === 3) return text(n); if (n.nodeType !== 1) return; names(n); const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); while (w.nextNode()) w.currentNode.nodeType === 3 ? text(w.currentNode) : names(w.currentNode); };
  all(document.documentElement);
  new MutationObserver(list => { for (const m of list) m.type === 'childList' ? m.addedNodes.forEach(all) : m.type === 'attributes' ? names(m.target) : text(m.target); }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NAMES });
}

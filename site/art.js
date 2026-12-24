// Drawn animals, so the demo ships no one's photos. Same name, same animal.
import { hash } from './engine.js';
const COATS = [['#d98b3f', '#f6e3c5'], ['#3a3a42', '#e9e6e1'], ['#a9764b', '#f1dfc8'], ['#8d949c', '#eef0f1'], ['#f0e2cc', '#ffffff'], ['#5b4334', '#d8b48c']];
const GROUNDS = ['#8fc1b5', '#f2b84b', '#e58c7a', '#9db7e0', '#c7b2dd', '#b9cf7a'];
export const isDog = (name, kind = '') => /dog|anjing|pup|狗/i.test(kind) || (!/cat|kucing|kitten|猫/i.test(kind) && hash(name + 'k') > .5);
export function animalSVG(name, kind = '') {
  const h = k => hash(name + k), [c, l] = COATS[h('c') * 6 | 0], bg = GROUNDS[h('g') * 6 | 0], dog = isDog(name, kind), patch = h('p') > .5, line = '#26262c';
  const ears = dog ? `<path d="M62 78C38 74 30 108 40 138c6 14 20 8 24-6zM138 78c24-4 32 30 22 60-6 14-20 8-24-6z" fill="${patch ? line : c}" opacity="${patch ? .82 : 1}"/><path d="M62 78C38 74 30 108 40 138c6 14 20 8 24-6zM138 78c24-4 32 30 22 60-6 14-20 8-24-6z" fill="none" stroke="${line}" stroke-width="3"/>`
    : `<path d="M54 104 50 48l38 24zM146 104l4-56-38 24z" fill="${c}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/><path d="M60 80l-3-20 14 9zM140 80l3-20-14 9z" fill="#eaa29a"/>`;
  const marks = dog ? (patch ? `<ellipse cx="124" cy="104" rx="17" ry="20" fill="${line}" opacity=".5"/>` : '') : `<path d="M100 66v17M88 69l3 14M112 69l-3 14" stroke="${line}" stroke-width="4" stroke-linecap="round" opacity=".45"/>`;
  const whisk = dog ? '' : `<path d="M62 124l-26-5M62 131l-25 5M138 124l26-5M138 131l25 5" stroke="${line}" stroke-width="2" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400"><rect width="200" height="200" fill="${bg}"/><path d="M42 200c2-34 24-50 58-50s56 16 58 50z" fill="${c}" stroke="${line}" stroke-width="3"/><path d="M78 200c0-22 8-34 22-34s22 12 22 34z" fill="${l}"/>${dog ? '' : ears}<ellipse cx="100" cy="112" rx="52" ry="48" fill="${c}" stroke="${line}" stroke-width="3"/>${marks}<ellipse cx="100" cy="132" rx="${dog ? 27 : 23}" ry="${dog ? 23 : 18}" fill="${l}"/>${dog ? ears : ''}<circle cx="79" cy="106" r="7.5" fill="${line}"/><circle cx="121" cy="106" r="7.5" fill="${line}"/><circle cx="82" cy="103" r="2.6" fill="#fff"/><circle cx="124" cy="103" r="2.6" fill="#fff"/><path d="M${dog ? '90 120h20l-10 11z' : '93 122h14l-7 8z'}" fill="${line}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/><path d="M100 131v5M100 136c-4 7-13 7-16 1M100 136c4 7 13 7 16 1" fill="none" stroke="${line}" stroke-width="3" stroke-linecap="round"/>${whisk}</svg>`;
}
export const photoURL = a => a.photo ? `api/animals/${a.photo}/photo` : animalURL(a.name, a.kind);
export const animalURL = (n, k) => 'data:image/svg+xml;utf8,' + encodeURIComponent(animalSVG(n, k));
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const HAND = 'Hand, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif', HEAD = 'Head, "Noto Sans SC", "PingFang SC", sans-serif';
function lines(ctx, text, w) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = ''; const units = para.split(/(?<= )|(?<=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])(?![\u3000-\u303f\uff00-\uffef])/).flatMap(u => ctx.measureText(u).width > w ? [...u] : [u]);
    for (const u of units) { if (line && ctx.measureText((line + u).trimEnd()).width > w) { out.push(line); line = u; } else line += u; } out.push(line);
  }
  return out;
}
// shrinks the type until the words fit the box, so nothing is cut or printed over
function fit(ctx, text, font, size, x, y, w, h, lh = 1.3, least = 15) {
  let ls; for (; ; size -= 1) { ctx.font = font(size); ls = lines(ctx, text, w); if (ls.length * size * lh <= h || size <= least) break; }
  ls.forEach((l, i) => ctx.fillText(l.trimEnd(), x, y + size + i * size * lh)); return y + ls.length * size * lh;
}
export async function drawCard(canvas, { animal, kind, photo, greeting, body, sender, date, tall }) {
  if (tall) return tallCard(canvas, { animal, kind, photo, greeting, body, sender, date });
  canvas.width = 1200; canvas.height = 800; const c = canvas.getContext('2d'); await document.fonts.ready;
  await Promise.all([document.fonts.load('34px Hand'), document.fonts.load('700 40px Head')]).catch(() => {});
  c.fillStyle = '#fff'; c.fillRect(0, 0, 1200, 800);
  for (let i = -1; i < 60; i++) { c.fillStyle = ['#c8372d', '#fff', '#24508c', '#fff'][(i + 4) % 4]; for (const y of [0, 778]) { c.beginPath(); c.moveTo(i * 30, y); c.lineTo(i * 30 + 30, y); c.lineTo(i * 30 + 18, y + 22); c.lineTo(i * 30 - 12, y + 22); c.fill(); } }
  const im = await load(photo || animalURL(animal, kind)), s = Math.max(520 / im.width, 756 / im.height); c.save(); c.beginPath(); c.rect(0, 22, 520, 756); c.clip(); c.drawImage(im, 260 - im.width * s / 2, 400 - im.height * s / 2, im.width * s, im.height * s); c.restore();
  // stamp and postmark
  const st = await load(animalURL(animal, kind)); c.fillStyle = '#fff'; c.shadowColor = '#0003'; c.shadowBlur = 8; c.fillRect(1010, 58, 138, 162); c.shadowBlur = 0; c.fillStyle = '#fff'; c.drawImage(st, 1020, 68, 118, 118); c.fillStyle = '#1b2a41'; c.font = '700 20px Head'; c.textAlign = 'center'; c.fillText('POSTPAWS', 1079, 210);
  c.strokeStyle = c.fillStyle = '#1b2a41b0'; c.lineWidth = 3; c.beginPath(); c.arc(965, 140, 56, 0, 7); c.stroke(); c.beginPath(); c.arc(965, 140, 42, 0, 7); c.stroke(); c.font = '700 17px Head'; c.fillText(date, 965, 146); c.textAlign = 'left';
  c.fillStyle = '#1b2a41'; fit(c, greeting, z => `700 ${z}px ${HEAD}`, 44, 566, 76, 330, 150, 1.1);
  fit(c, body, z => `${z}px ${HAND}`, 34, 566, 256, 580, 430); fit(c, sender, z => `700 ${z}px ${HEAD}`, 26, 566, 700, 580, 36);
}

const edge = (c, w, h) => { for (let i = -1; i < w / 30 + 1; i++) { c.fillStyle = ['#c8372d', '#fff', '#24508c', '#fff'][(i + 4) % 4]; for (const y of [0, h - 22]) { c.beginPath(); c.moveTo(i * 30, y); c.lineTo(i * 30 + 30, y); c.lineTo(i * 30 + 18, y + 22); c.lineTo(i * 30 - 12, y + 22); c.fill(); } } };
async function tallCard(canvas, { animal, kind, photo, greeting, body, sender, date }) { // same card, for phones
  canvas.width = 800; canvas.height = 1120; const c = canvas.getContext('2d'); await document.fonts.ready; await Promise.all([document.fonts.load('40px Hand'), document.fonts.load('700 40px Head')]).catch(() => {});
  c.fillStyle = '#fff'; c.fillRect(0, 0, 800, 1120); const im = await load(photo || animalURL(animal, kind)), s = Math.max(800 / im.width, 470 / im.height); c.save(); c.beginPath(); c.rect(0, 0, 800, 490); c.clip(); c.drawImage(im, 400 - im.width * s / 2, 20 + (470 - im.height * s) * .7, im.width * s, im.height * s); c.restore(); edge(c, 800, 1120);
  c.fillStyle = '#1b2a41'; fit(c, greeting, z => `700 ${z}px ${HEAD}`, 52, 44, 512, 560, 125, 1.08); c.strokeStyle = c.fillStyle = '#1b2a41b0'; c.lineWidth = 3; for (const r of [62, 47]) { c.beginPath(); c.arc(700, 580, r, 0, 7); c.stroke(); } c.font = '700 19px Head'; c.textAlign = 'center'; c.fillText(date, 700, 587); c.textAlign = 'left';
  c.fillStyle = '#1b2a41'; fit(c, body, z => `${z}px ${HAND}`, 41, 44, 660, 712, 360); fit(c, sender, z => `700 ${z}px ${HEAD}`, 30, 44, 1036, 712, 42);
}

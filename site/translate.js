// Turns the English of these pages into another language, from a list of phrases. English stays in the code, and a phrase that is not on the list stays in English.
// In a phrase, {} stands for anything within one sentence, {*} for anything at all, {n} for a number and {l} for a list with commas. What they catch is translated too, so "12 gifts" can stand inside a longer phrase.
const MON = 'January February March April May June July August September October November December'.split(' '), MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const HOLE = /\{([*nl]?)\}/g, PART = { '': '((?:(?![.?!]\\s)[^])+?)', '*': '([^]+?)', n: '(\\d[\\d,]*(?:\\.\\d+)?)', l: '([^]+?)' }, safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const numbers = s => s.replace(/\d[\d,]*(?:\.\d+)?/g, x => x.replace(/[.,]/g, c => c === ',' ? '.' : ','));
const plain = /^(about )?[-+]?(RM ?|\$)?\d[\d,]*(\.\d+)?%?$/, date = /^(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)( \d{4})?$/;
export function translator(...lists) {
  const exact = new Map(), shapes = [];
  for (const [en, to] of lists.flatMap(l => Object.entries(l))) {
    if (!/\{[*nl]?\}/.test(en)) { exact.set(en, to); continue; }
    const kinds = []; let re = '', at = 0; for (const m of en.matchAll(HOLE)) { re += safe(en.slice(at, m.index)) + PART[m[1]]; kinds.push(m[1]); at = m.index + m[0].length; }
    shapes.push({ re: new RegExp(`^${re}${safe(en.slice(at))}$`), to, kinds, size: en.replace(HOLE, '').length });
  }
  shapes.sort((a, b) => b.size - a.size); // the phrase that says most goes first
  const one = s => {
    if (exact.has(s)) return exact.get(s); if (plain.test(s)) return numbers(s);
    const d = s.match(date); if (d) { const i = MON.findIndex(m => m.startsWith(d[2].slice(0, 3))), full = MON[i] === d[2]; return full ? `${d[1]} de ${MES[i]}${d[3] ? ` de${d[3]}` : ''}` : `${d[1]} ${MES[i].slice(0, 3)}${d[3] || ''}`; }
    for (const x of shapes) { const m = s.match(x.re); if (!m) continue; let i = 0; const got = x.kinds.map((k, j) => k === 'n' ? numbers(m[j + 1]) : k === 'l' ? m[j + 1].split(', ').map(v => run(v) ?? v).join(', ') : run(m[j + 1]) ?? m[j + 1]); return x.to.replace(/\{(\d?)\}/g, (_, n) => got[n ? n - 1 : i++]); }
  };
  // The whole text first, then sentence by sentence. Nothing is returned when no part of it was found.
  const run = (s, missed) => {
    const whole = one(s) ?? (s.endsWith('.') ? (w => w && w + '.')(one(s.slice(0, -1))) : undefined); if (whole !== undefined) return whole;
    const parts = s.split(/(?<=[.?!][”"]?)(\s+)/); if (parts.length < 2) { missed?.push(s); return; }
    let any = false; const out = parts.map((p, i) => { if (i % 2 || !p) return p; const t = run(p, missed); if (t === undefined) return p; any = true; return t; }).join(''); return any ? out : undefined;
  };
  return (s, missed) => { const t = s.trim().replace(/\s+/g, ' '); if (!t) return s; const r = run(t, missed); return r === undefined ? s : s.match(/^\s*/)[0] + r.replace(/(\d) %/g, '$1\u00a0%') + s.match(/\s*$/)[0]; };
}

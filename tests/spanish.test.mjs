import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { translator, numbers } from '../site/translate.js'; import { ES } from '../site/es.js'; import { EVIDENCE } from '../site/es-evidence.js'; import { F } from '../site/follow-words.js'; import { W, when } from '../site/words.js'; import { NEWS, NEEDS } from '../site/sample.js'; import { saysStop, guessColumns, readDate } from '../site/engine.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), es = translator(ES), all = translator(ES, EVIDENCE);
const SAME = /^(Postpaws|Bobby|RM|KDD|CC BY 2\.0|PP1A2B3C4 GAVE RM 50)$/, gaps = (t, list) => list.flatMap(s => { const no = []; t(s, no); return no; }).filter(x => /[a-z]{2}/i.test(x) && !SAME.test(x));
const texts = html => { const b = html.replace(/<(script|style)[^]*?<\/\1>/g, '').replace(/&#9;/g, '\t'), un = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'"); return [...b.matchAll(/>([^<]+)</g), ...b.matchAll(/ (?:aria-label|alt|title|placeholder)="([^"]+)"/g)].map(m => un(m[1])).filter(s => s.trim()); };
test('every word on the fixed pages has a Spanish version', () => {
  for (const f of ['index', 'rescue', 'platform', 'photos', 'sponsor', 'mailbox', 'listing']) assert.deepEqual(gaps(es, texts(read(`site/${f}.html`))), [], f);
  assert.deepEqual(gaps(all, texts(read('site/evidence.html'))), []);
});
test('every fixed phrase the pages write by themselves has a Spanish version', () => {
  for (const f of ['app', 'rescue', 'sponsor', 'mailbox']) {
    const src = read(`site/${f}.js`), found = [...src.matchAll(/(?:textContent|placeholder|title|alt|ariaLabel): '((?:[^'\\]|\\.)+)'|(?:toast|fail|bad|note|say|tell)\('((?:[^'\\]|\\.)+)'/g)].map(m => (m[1] || m[2]).replace(/\\'/g, "'"));
    assert.ok(found.length > 1); assert.deepEqual(gaps(es, found), [], f);
  }
  assert.deepEqual(gaps(es, [...Object.values(NEWS), ...Object.values(NEEDS).map(n => n[0])]), []);
});
test('numbers, dates and phrases inside phrases are translated', () => {
  assert.equal(numbers('1,234.5'), '1.234,5'); assert.equal(es('RM 17,762'), 'RM 17.762'); assert.equal(es('24 December'), '24 de diciembre'); assert.equal(es('6 May 2026'), '6 de mayo de 2026'); assert.equal(es('24 Dec'), '24 dic');
  assert.equal(es('Read 812 gifts from 258 donors. Skipped 2 rows: line 42 (no name), line 92 (can\'t read the date "last Tuesday").'), 'Leídos 812 donativos de 258 donantes. 2 filas sin leer: línea 42 (sin nombre), línea 92 (no se entiende la fecha «last Tuesday»).');
  assert.equal(es('The next wave goes out on 29 December, if money is still missing.'), 'La próxima tanda sale el 29 de diciembre, si todavía falta dinero.');
  assert.equal(es('Not asked: 3 have never had a postcard before, 1 is in the group that is never asked.'), 'No se ha pedido a: 3 que todavía no habían recibido ninguna postal, 1 del grupo al que nunca se pide.');
  assert.equal(es('My own words, as I wrote them.'), 'My own words, as I wrote them.');
});
test('the postcards have the same words in every language', () => {
  for (const l of ['ms', 'zh', 'es']) { assert.deepEqual(Object.keys(F[l]).sort(), Object.keys(F.en).sort(), l); assert.deepEqual(Object.keys(W[l]).sort(), Object.keys(W.en).sort(), l); for (const [d, x] of [[F.en, F[l]], [W.en, W[l]]]) for (const k in d) assert.equal(typeof x[k], typeof d[k], k); }
  assert.equal(when(new Date(2025, 2, 9), 'es'), 'marzo de 2025'); assert.equal(W.es.goal('1,250.50', '2,000'), 'RM 1.250,50 de RM 2.000 hasta ahora');
});
test('a gift list written in Spanish is read, and a wish to stop is respected', () => {
  const c = guessColumns(['Nombre', 'Fecha', 'Importe', 'Mascota', 'Teléfono', 'Correo', 'No contactar']); assert.deepEqual([c.donor, c.date, c.amount, c.animal, c.phone, c.email, c.stop], [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(readDate('15 de enero de 2025'), new Date(2025, 0, 15).getTime());
  for (const s of ['No quiere que le escriban más', 'no contactar', 'Pidió darse de baja', 'Falleció en marzo', 'No escribir', 'dejad de escribirme']) assert.ok(saysStop(s), s);
  for (const s of ['Le encantan los gatos', 'Vive en la planta baja', 'Donó dos veces', 'Prefiere WhatsApp']) assert.ok(!saysStop(s), s);
});

'use strict';
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const U = require('../../static/js/oznake-lista.js'), R = f => fs.readFileSync(path.join(__dirname, '../../', f), 'utf8');
const t = (n, f) => { try { f(); console.log('  ✔ ' + n); } catch (e) { console.error('  ✘ ' + n + '\n      ' + e.message); process.exitCode = 1; } };
console.log('Oznake (lista po blizini):');
const C = [44.7, 16.5], kv = (la, lo, r) => [[la - r, lo - r], [la - r, lo + r], [la + r, lo + r], [la + r, lo - r]];
const S = (id, d, o = {}) => ({ id, b: U.okvir(d), geo: () => d, ...o });
t('unutar poligona = 0 m, u rupi nije unutra', () => {
  assert.strictEqual(U.najblize(C, [kv(44.7, 16.5, 0.01)], true).d, 0);
  const r = U.najblize(C, [kv(44.7, 16.5, 0.01), kv(44.7, 16.5, 0.001)], true); assert.ok(r.d > 70 && r.d < 115, r.d);
});
t('linija koja obilazi centar nije „unutra”; udaljenost i smjer su do najbliže tačke', () => {
  assert.ok(U.najblize(C, [kv(44.7, 16.5, 0.01)], false).d > 700);
  const s = U.najblize(C, [[[44.71, 16.4], [44.71, 16.6]]], false); assert.ok(Math.abs(s.d - 1113.2) < 1); assert.strictEqual(U.strelica(s.az), '↑');
  assert.strictEqual(U.strelica(U.najblize(C, [[[44.7, 16.6]]], false).az), '→');
});
t('redoslijed: najbliže prvo, a unutar više poligona manji prije većeg', () => {
  const l = [S('daleko', [[[44.8, 16.5]]]), S('odjel', [kv(44.7, 16.5, 0.02)], { pol: true, ha: 900 }), S('odsjek', [kv(44.7, 16.5, 0.005)], { pol: true, ha: 50 }), S('blizu', [[[44.701, 16.5]]])];
  assert.deepStrictEqual(U.najblizih(l, C, 9).map(x => x.s.id), ['odsjek', 'odjel', 'blizu', 'daleko']);
});
t('rani prekid daje isti rezultat kao puni račun (3000 oblika)', () => {
  let g = 7; const rnd = () => (g = g * 16807 % 2147483647) / 2147483647;
  const l = Array.from({ length: 3000 }, (_, i) => S(i, [kv(44.5 + rnd() * 0.4, 16.3 + rnd() * 0.4, 0.001 + rnd() * 0.01)], { pol: true, ha: rnd() }));
  const puni = l.map(s => ({ s, ...U.najblize(C, s.geo(), true) })).sort((a, b) => a.d - b.d || a.s.ha - b.s.ha).slice(0, 40).map(x => x.s.id);
  assert.deepStrictEqual(U.najblizih(l, C, 40).map(x => x.s.id), puni);
});
t('uključeno u app, SW i APK; Nazad zatvara listu; dugme je ispod dugmeta za karte', () => {
  const H = R('index.html');
  assert.ok(H.includes('src="static/js/oznake-lista.js"') && R('sw.js').includes('oznake-lista.js') && R('android/copy-assets.sh').includes('oznake-lista.js') && /KARTICE = \[[^\]]*'ozn-list'/.test(R('static/js/nazad.js')));
  assert.ok(/id="ozn-btn"[^\n]*<span>Oznake<\/span>/.test(H) && /id="slj-btn"[^\n]*<span>Sekcije<\/span>/.test(H), 'dugmad se razlikuju i natpisom');
  assert.ok(H.indexOf('id="layer-btn"') < H.indexOf('id="ozn-btn"') && H.indexOf('id="ozn-btn"') < H.indexOf('id="tem-x"'));
});
t('kartica poligona ima Sakrij i Isključi klik; objekat bez klika ne otvara karticu', () => {
  const H = R('index.html'); assert.ok(H.includes('_kmlObjSakrij(${id})') && H.includes('_kmlObjKlik(${id})') && H.includes('_kmlObjBezKlika(l) || !map.hasLayer(l)) return;') && H.includes('else if (!_kmlObjBezKlika(l)) _kmlOpenPopup'));
});
t('glavno dugme: cijeli sloj Granica taksacije, sakrije i pojedinačno prikazane', () => { const S = R('static/js/oznake-lista.js'); assert.ok(S.includes('data-gl') && S.includes('_kmlSamoOdabir(k.id, !on)') && S.includes('_kmlObjBezP(k, true)')); });

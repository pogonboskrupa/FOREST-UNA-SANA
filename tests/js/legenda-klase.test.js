'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../', cit = f => fs.readFileSync(R + f, 'utf8');
const { napravi } = require(R + 'static/js/legenda-klase.js'), { zaUkljuciti } = require(R + 'static/js/slojevi-brzo.js');
// ── evidencija kvačica
let sac = null; const K = napravi(() => ({ visina: ['2'] }), s => { sac = JSON.parse(JSON.stringify(s)); }), log = [];
K.na('visina', id => log.push(id)); K.na('klima', id => log.push(id));
assert(!K.vidi('visina', 2) && K.vidi('visina', 1), 'broj i tekst su isti ključ, pamti se između pokretanja');
K.postavi('visina', 1, false); assert.deepStrictEqual(sac.visina, ['2', '1']); assert.strictEqual(K.brojSkrivenih('visina'), 2);
K.sve('visina', [0, 1, 2], true); assert(!('visina' in sac)); K.sve('visina', [0, 1], false); assert(!K.vidi('visina', 0) && K.vidi('visina', 2));
K.postavi('klima:t', 3, false); assert(K.vidi('klima:p', 3) && !K.vidi('klima:t', 3), 'svaka veličina ima svoj izbor'); assert.strictEqual(log.pop(), 'klima:t', 'crta se osnovni sloj');
// cijela vrsta (*) ne dira pojedinačne izbore
K.postavi('tacke', 'suho', false); K.postaviSav('tacke', false); assert(!K.sav('tacke') && !K.vidi('tacke', 'imela')); assert.strictEqual(K.brojSkrivenih('tacke'), 1);
K.vrati('tacke'); assert(!K.sav('tacke'), 'Vrati sve boje ne uključuje sklonjenu vrstu'); K.postavi('tacke', 'suho', false);
K.otkrij('tacke', 'suho'); assert(K.sav('tacke') && K.vidi('tacke', 'suho'), 'nova tačka se mora vidjeti');
// sloj koji već čuva svoj izbor (godine otvorenog sklopa) nema drugu kopiju
const skr = new Set(); K.izvor('sjece', { vidi: g => !skr.has(+g), postavi: (g, on) => on ? skr.delete(+g) : skr.add(+g) }); K.sve('sjece', [2018, 2019], false); assert(skr.size === 2 && !('sjece' in (sac || {})) && !K.vidi('sjece', 2018));
// ── brzi slojevi
assert.deepStrictEqual(zaUkljuciti(['susa'], ['karta'], ['karta', 'susa']), ['susa'], 'vrati zadnje'); assert.deepStrictEqual(zaUkljuciti(['x'], ['karta'], ['karta']), ['karta']); assert.deepStrictEqual(zaUkljuciti(undefined, ['karta'], ['karta']), ['karta']);
// ── ugradnja: svaka legenda ima ključ, svaki sloj ga pita pri crtanju
const H = cit('index.html'), L = cit('static/js/legenda.js'), S = cit('static/js/slojevi-brzo.js'), J = f => cit('static/js/' + f + '.js');
assert(H.indexOf('legenda-klase.js') < H.indexOf('deadtrees-layer.js') && H.includes('id="slj-btn"') && J('nazad').includes("'slj-list'"));
for (const f of ['legenda-klase.js', 'slojevi-brzo.js']) assert(cit('sw.js').includes(f) && cit('android/copy-assets.sh').includes(f) && H.includes('src="static/js/' + f), f);
for (const [f, id] of [['potkornjak', 'potk'], ['pozar-opasnost', 'fwi'], ['pozari-povrsine', 'pozgod'], ['otvorenost', 'otv'], ['usk-slojevi', 'tlo'], ['usk-slojevi', 'granice']]) assert(J(f).includes(`vidi('${id}'`), f);
for (const f of ['sjekacke', 'primka', 'inventura', 'tacke']) assert(/KLS\.sav\('/.test(J(f)) && /KLS\.vidi\('/.test(J(f)) && /KLS\.otkrij\('/.test(J(f)), f);
for (const id of ['pozopoz', 'pozziv', 'pozgod', 'pozsl', 'trasa', 'susproj', 'tem', 'trag', 'msr', 'poremecaji']) assert(new RegExp(`USFKlase\\.(na|izvor)\\('${id}'`).test(H), id);
assert(!/id="poz-(opoz|god)-legend"[^>]*pointer-events:none/.test(H), 'kvačice u legendi požara moraju primiti dodir');
// zaštićene sekcije se ni odavde ne otvaraju bez PIN-a
for (const k of ['pozari', 'klima', 'susenje', 'sumarstvo', 'vitalnost']) assert(new RegExp(`k: '${k}', n: '[^']+', b: '[^']+', pin: 1`).test(S), k); assert(S.includes('_pinOtkljucano()') && S.includes('_pinTrazi('));
console.log('legenda-klase ok');

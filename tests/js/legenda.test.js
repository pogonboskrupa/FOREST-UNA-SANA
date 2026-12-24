'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../', cit = f => fs.readFileSync(R + f, 'utf8');
const { vidljivi, ocistiSkrivene } = require(R + 'static/js/legenda.js');
const O = [{ id: 'visina' }, { id: 'potk' }];
assert.deepStrictEqual(vidljivi(O, ['visina']).map(o => o.id), ['potk'], '✕ važi samo za tadašnje prikaze');
assert.deepStrictEqual(ocistiSkrivene(['visina', 'cet'], ['visina']), ['visina'], 'ugašen prikaz se pri novom uključivanju opet objašnjava');
const L = cit('static/js/legenda.js'), H = cit('index.html'), U = cit('static/js/usk-slojevi.js');
// svaki sloj USKSlojevi i Šumarstva mora imati objašnjenje (novi sloj bez legende = pad testa)
const svi = U.match(/const SVI = \[([^\]]+)\]/)[1].match(/\w+/g);
for (const k of svi) assert(new RegExp(`\\b${k}: \\[|on\\('${k}'\\)`).test(L), 'nema legende za sloj ' + k);
for (const k of ['pokrivac', 'gubitak', 'rast', 'poremecaji', 'susenje']) assert(L.includes(`sm('${k}')`), k);
for (const [f, m] of [['klima', 'USFKlima'], ['pozar-opasnost', 'USFOpasnost'], ['otvorenost', 'USFOtv'], ['primka', 'USFPrimka'], ['sjekacke', 'USFSjek'], ['inventura', 'USFInv'], ['tacke', 'USFTacke']]) assert(L.includes(m + '.legenda(') && /\blegenda(\(|:|,)/.test(cit(`static/js/${f}.js`)), m);
assert(H.includes('function _temLegenda()') && !/_temLegSkr|tem-leg-chip/.test(H));
// ▾ i ✕ na svim legendama
assert(L.includes('class="ul-m"') && L.includes('class="ul-x"') && H.includes('id="poz-leg-mini"') && H.includes('_poziLegendaUgasi()'));
assert(cit('static/js/terrain-layers.js').includes('data-leg="skupi"') && cit('static/js/vegetacija.js').includes('vml-saz') && cit('static/js/teren3d.js').includes("legDugmad(lg, S.nacin === 'nagib'"));
assert(H.includes('USFLeg.izbornik(box)') && H.indexOf('src="static/js/legenda.js"') > H.indexOf('src="static/js/potkornjak.js"'));
assert(cit('sw.js').includes('static/js/legenda.js') && cit('android/copy-assets.sh').includes('static/js/legenda.js'));
console.log('legenda ok');

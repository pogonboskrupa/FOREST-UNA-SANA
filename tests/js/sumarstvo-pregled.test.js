'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../', cit = f => fs.readFileSync(R + f, 'utf8');
const { izborGodina, najvece } = require(R + 'static/js/sumarstvo.js'), { SJECE, klasa } = require(R + 'static/js/sastojina.js');
// izbor godina: prvi dodir izdvaja, sljedeći dodaju, prazan izbor = sve
const G = [2018, 2019, 2020];
assert.deepStrictEqual(izborGodina(G, [], 2019), [2018, 2020]);
assert.deepStrictEqual(izborGodina(G, [2018, 2020], 2018), [2020]);
assert.deepStrictEqual(izborGodina(G, [2018, 2020], 2019), [], 'bez ijedne godine vraćaju se sve');
const P = [[2018, 0, 0, 2, 0], [2019, 0, 0, 5, 1], [2020, 0, 0, 9, 0]];
assert.deepStrictEqual(najvece(P, [2020], -1, 5).map(p => p[3]), [5, 2]); assert.deepStrictEqual(najvece(P, [], 0, 1).map(p => p[3]), [9]);
// kod rastera = godina − 2017
assert.strictEqual(klasa(SJECE, 0), -1); assert.strictEqual(klasa(SJECE, 255), -1); assert.strictEqual(SJECE[klasa(SJECE, 9)].naziv, '2026');
// podaci: kanton = zbir općina, plohe u kantonu, godine = klase
const d = JSON.parse(cit('static/data/sume_usk.json')), U = d.opcine[d.opcine.length - 1], zb = k => d.opcine.slice(0, -1).reduce((a, o) => a + k(o), 0);
assert(d.opcine.length === 9 && U.ime === 'USK' && d.god.length === SJECE.length);
assert(Math.abs(zb(o => o.suma) - U.suma) < 10 && d.god.every((g, i) => Math.abs(zb(o => o.sj[i]) - U.sj[i]) < 6));
d.opcine.forEach(o => assert(o.suma < o.ha && Math.abs(o.vis.reduce((a, b) => a + b, 0) - o.suma) < 5, o.ime));
assert(d.plohe.every(p => d.god.includes(p[0]) && p[1] > 44.2 && p[1] < 45.3 && p[2] > 15.7 && p[2] < 17 && p[3] >= .5 && d.opcine[p[4]]));
// ožičenje i ID-ovi panela koje koristi ostatak aplikacije
const H = cit('index.html'), S = H.slice(H.indexOf('id="sumarstvo-panel"'), H.indexOf('id="klima-panel"'));
for (const k of ['granice', 'visina', 'cet', 'tlo', 'zima', 'sjece']) for (const x of ['switch', 'opts', 'op']) assert(S.includes(`id="uk-${k}-${x}"`), k + x);
for (const k of ['pokrivac', 'gubitak', 'rast', 'poremecaji']) assert(S.includes(`id="sum-${k}-switch"`), k);
for (const k of ['sum-por-uzroci', 'sum-por-od', 'sum-por-stat', 'zp-pod', 'zp-zoom', 'zp-preuzmi', 'zp-napredak', 'zp-lista', 'su-kratko', 'su-sjece']) assert(S.includes(`id="${k}"`), k);
assert(/'susab', 'sjece'\]\.forEach/.test(H), 'gasi se i dugmetom ✕ na karti');
for (const f of ['static/js/sumarstvo.js', 'static/data/sume_usk.json', 'static/data/sjece_usk.tif']) { assert(cit('sw.js').includes(f) && cit('android/copy-assets.sh').includes(f) && fs.statSync(R + f).size > 1000, f); }
console.log('sumarstvo ok');

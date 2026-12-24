'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../', J = f => JSON.parse(fs.readFileSync(R + 'static/data/' + f));
const { VEL, boja, razdoblje, klizni, trend, bilin } = require(R + 'static/js/klima.js'), { SUSA, SUSA_MM, klasaSuse, klasa } = require(R + 'static/js/sastojina.js');
assert.deepStrictEqual(boja([[0, 0, 0, 0], [1, 100, 200, 50]], .5), [50, 100, 25]); assert.deepStrictEqual(boja([[0, 0, 0, 0], [1, 100, 200, 50]], 9), [100, 200, 50]);
assert.deepStrictEqual(klizni([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]); assert.strictEqual(razdoblje({ 1961: { t: 1 }, 1962: { t: 3 }, 1999: { t: 90 } }, 1961, 1990, 't'), 2);
const x = Array.from({ length: 60 }, (_, i) => 1961 + i); let t = trend(x, x.map((q, i) => q * .03 + (i % 2 ? .3 : -.3))); assert(t.jasan && Math.abs(t.dec - .3) < .02); t = trend(x, x.map((_, i) => i % 2 ? 100 : -100)); assert(!t.jasan, 'šum nije trend');
const a = [0, 10, 20, 30]; assert(bilin(a, 2, 2, 1, 1) === 15 && bilin(a, 2, 2, .5, .5) === 0 && bilin(a, 2, 2, 9, 9) === 30);
// pragovi stresa: isti u karti (kod), kartici (mm) i zbiru po općinama
const Q = J('susa_usk.json'); assert(Q.kod === SUSA_MM && SUSA.slice(1).every((k, i) => k.od * SUSA_MM === Q.prag[i]));
for (let k = 0; k <= 252; k += 4) assert(klasa(SUSA, k) >= 0 && klasa(SUSA, k) === klasaSuse(k * SUSA_MM)); assert(klasaSuse(9999) === 3 && klasaSuse(null) === -1 && klasa(SUSA, 255) === -1);
const zb = l => l.reduce((p, q) => p + q, 0); assert.strictEqual(Q.opcine.length, 8);
for (const k of ['sada', 'buduce', 'cet', 'cetB']) for (let i = 0; i < 4; i++) assert(Math.abs(zb(Q.opcine.map(o => o[k][i])) - Q.usk[k][i]) <= Math.max(60, Q.usk[k][i] * .01), k + i);
for (const o of Q.opcine.concat(Q.usk)) assert(Math.abs(zb(o.sada) - zb(o.buduce)) < 5 && o.buduce[3] > o.sada[3], 'ista šuma, veći stres');
const K = J('klima_usk.json'), N = J('klima_niz.json'); assert(K.stanja.length === 5 && K.velicine.every(v => VEL[v]) && K.mnozitelj.length === K.velicine.length && K.mjesecno.length === 5);
assert(K.prosjek[0].t > 8 && K.prosjek[0].t < 12 && K.prosjek[0].p > 1000 && K.prosjek[0].p < 1700 && Math.abs(zb(K.mjesecno[0].p) - K.prosjek[0].p) < 10);
K.raspon.forEach((r, i) => { if (r) for (const v of K.velicine) assert(K.prosjek[i][v] >= r[v][0] - .011 && K.prosjek[i][v] <= r[v][1] + .011, v); });
for (const m of N.mjesta) { const g = Object.keys(m.godine).map(Number); assert(g[0] === 1961 && g.length === g[g.length - 1] - 1960, 'bez rupa'); assert(razdoblje(m.godine, 2016, 2025, 't') - razdoblje(m.godine, 1961, 1990, 't') > .8); }
const H = fs.readFileSync(R + 'index.html', 'utf8'); for (const q of ['id="mc-klima"', 'id="klima-panel"', "'klima-panel'", 'id="uk-susa-switch"', 'id="uk-susab-switch"', 'static/js/klima.js', "USFKlima.izKml(", '_pinTrazi(openKlimaSection)']) assert(H.includes(q), q);
for (const f of ['klima_usk.tif', 'klima_usk.json', 'klima_niz.json', 'susa_usk.tif', 'susab_usk.tif', 'susa_usk.json']) assert(fs.readFileSync(R + 'android/copy-assets.sh', 'utf8').includes(f), f); assert(fs.readFileSync(R + 'sw.js', 'utf8').includes('static/js/klima.js'));
console.log('klima ok');

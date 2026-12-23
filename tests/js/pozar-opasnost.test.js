'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../';
const P = require(R + 'static/js/pozar-opasnost.js'), bl = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} ≠ ${b}`);
// Referentni niz iz Van Wagner & Pickett 1985 (standardna provjera svake FWI implementacije)
const r = P.niz([{ d: '2026-04-13', t: 17, h: 42, w: 25, r: 0 }, { d: '2026-04-14', t: 20, h: 21, w: 25, r: 2.4 }, { d: '2026-04-15', t: 8.5, h: 40, w: 17, r: 0 }, { d: '2026-04-16', t: 6.5, h: 25, w: 6, r: 0 }, { d: '2026-04-17', t: 13, h: 34, w: 24, r: 0 }]);
[[87.7, 8.5, 19, 10.9, 8.5, 10.1], [86.2, 10.4, 23.6, 8.8, 10.4, 9.3], [87, 11.8, 26.1, 6.5, 11.7, 7.6], [88.8, 13.2, 28.2, 4.9, 13.1, 6.2], [89.1, 15.4, 31.5, 12.6, 15.3, 14.8]].forEach((e, i) => ['ffmc', 'dmc', 'dc', 'isi', 'bui', 'fwi'].forEach((k, j) => bl(r[i][k], e[j], 0.11, 'dan ' + (i + 1) + ' ' + k)));
assert.strictEqual(P.niz([{ d: '2026-07-01', t: null, h: 1, w: 1, r: 0 }]).length, 0);
assert(P.klasa(3) === 0 && P.klasa(21.3) === 3 && P.klasa(80) === 5);
// podne: kiša = 24 h do 12 h; prvi nepotpun dan otpada
const T = [], V = []; for (let d = 1; d <= 3; d++) for (let h = 0; h < 24; h++) { T.push(`2026-07-0${d}T${String(h).padStart(2, '0')}:00`); V.push(d === 1 && h === 13 ? 5 : 0); }
const pd = P.podne({ time: T, precipitation: V, temperature_2m: T.map(() => 20), relative_humidity_2m: T.map(() => 50), wind_speed_10m: T.map(() => 10) });
assert.deepStrictEqual(pd.map(x => [x.d, x.r]), [['2026-07-02', 5], ['2026-07-03', 0]]);
// širenje: četinari brže od lišćara, uzbrdo brže, vjetar iz zapada gura na istok, jači vjetar uža elipsa
const o = { ffmc: 92, vjetar: 20, vjetarOd: 270, nagib: 0, uz: null }, c = P.sirenje({ ...o, cet: 100 }), l = P.sirenje({ ...o, cet: 0 });
assert(c.ros > l.ros && c.smjer === 90 && c.lb > 1.5); assert(P.sirenje({ ...o, cet: 100, nagib: 40, uz: 90 }).ros > 2 * c.ros); bl(P.sirenje({ ...o, cet: 100, nagib: 40, uz: 270 }).ros, c.ros, 1e-9, 'nizbrdo bez ubrzanja');
assert.strictEqual(P.sirenje({ ...o, vjetar: 2, cet: 50, nagib: 30, uz: 10 }).smjer, 10, 'bez vjetra ide uzbrdo');
const e = P.elipsa(44.8, 16.2, c, 60), ist = Math.max(...e.map(q => (q[1] - 16.2) * 111320 * Math.cos(44.8 * Math.PI / 180))), zap = -Math.min(...e.map(q => (q[1] - 16.2) * 111320 * Math.cos(44.8 * Math.PI / 180)));
bl(ist, c.ros * 60, 1, 'čelo'); bl(zap, c.ros * 60 / c.hb, 1, 'začelje');
console.log('požar opasnost ok');

const assert = require('assert');
require('../../static/js/teren3d.js');
const T = globalThis.USFTeren3D;
const ring = [[43.0, 16.0], [43.0, 16.01], [43.01, 16.01], [43.01, 16.0], [43.0, 16.0]];
const bb = T.bbox(ring), d = T.dimMreze(bb);
assert(bb.n > 43.01 && bb.s < 43.0 && d.nx * d.ny <= 64000 && d.nx >= 2);
assert(T.uPoligonu(43.005, 16.005, ring) && !T.uPoligonu(43.02, 16.005, ring));
const h = new Float32Array([NaN, 5, 7, 9]); assert(T.popuniRupe(h) && h[0] === 5);
assert(!T.popuniRupe(new Float32Array([NaN, NaN])));
// nagib: padina 10 m na 30 m ⇒ ~33 %
const nag = T.nagibi(new Float32Array([0, 10, 0, 10]), 2, 2, 30, 30); assert(Math.abs(nag[0] - 33.3) < 1);
const n = T.normale(new Float32Array([0, 0, 0, 0]), 2, 2, 10, 10, 2); assert(Math.abs(n[1] - 1) < 1e-6);
assert(T.indeksi(3, 3).length === 24 && Math.max(...T.indeksi(3, 3)) === 8);
assert.deepStrictEqual(T.bojaNagiba(5).length, 3); assert(T.bojaVisine(0)[1] > 0.4);
const gj = { geometry: { type: 'Polygon', coordinates: [[[16, 43], [16.01, 43], [16.01, 43.01], [16, 43]]] } };
assert.strictEqual(T.prstenIz(gj)[0][0], 43);
const m = T.mul(T.perspektiva(1, 1, 1, 100), T.lookAt([0, 0, 5], [0, 0, 0], [0, 1, 0])); assert(m.length === 16 && m.every(Number.isFinite));
console.log('teren3d ok');

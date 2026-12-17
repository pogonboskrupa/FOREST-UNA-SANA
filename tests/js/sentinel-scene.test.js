const assert = require('assert');
const { filtrirajScene, izostri } = require('../../static/js/sentinel-scene.js');
const f = (id, dt, cc) => ({ id, properties: { datetime: dt, 'eo:cloud_cover': cc } });
const r = filtrirajScene([
  f('S2A_MSIL2A_20260610_T33TXL', '2026-06-10T10:00:00Z', 12),
  f('S2B_MSIL2A_20260610_T33TXK', '2026-06-10T10:00:00Z', 4),
  f('S2A_MSIL1C_20260612_T33TXL', '2026-06-12T10:00:00Z', 1),
  f('S2A_MSIL2A_20260620_T33TXL', '2026-06-20T10:00:00Z', 55),
  f('S2A_MSIL2A_20260701_T33TXL', '2026-07-01T10:00:00Z', 18),
  { id: 'S2_MSIL2A_x', properties: { datetime: '2026-07-05T10:00:00Z' } }
], 20);
assert.deepStrictEqual(r.map(x => x.datum + ':' + x.cc), ['2026-07-01:18', '2026-06-10:4']);
// izoštravanje: ravna površina ostaje ista, rub dobija preskok, a = 0 ne mijenja ništa, alfa netaknut
const mk = (vals) => { const w = vals[0].length, h = vals.length, data = new Uint8ClampedArray(w * h * 4); vals.forEach((r, y) => r.forEach((v, xx) => { const i = (y * w + xx) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 200; })); return { width: w, height: h, data }; };
const ravno = mk([[90, 90, 90, 90], [90, 90, 90, 90], [90, 90, 90, 90], [90, 90, 90, 90]]); izostri(ravno, 1);
assert.ok(ravno.data.every((v, i) => i % 4 === 3 ? v === 200 : v === 90), 'ravno ostaje ravno');
const rub = mk([[50, 50, 200, 200], [50, 50, 200, 200], [50, 50, 200, 200], [50, 50, 200, 200]]); izostri(rub, 1);
assert.ok(rub.data[(1 * 4 + 1) * 4] < 50 && rub.data[(1 * 4 + 2) * 4] > 200 && rub.data[(1 * 4 + 1) * 4 + 3] === 200, 'rub: tamna strana tamnija, svijetla svjetlija');
const nula = mk([[50, 200], [50, 200]]); izostri(nula, 0); assert.strictEqual(nula.data[0], 50);
const H = require('fs').readFileSync('static/js/sentinel-scene.js', 'utf8');
assert.ok(H.includes("UPSAMPLING: 'BICUBIC'") && H.includes("usf_s2_ostrina") && H.includes('s2-ostrina'));
console.log('sentinel-scene ok');

'use strict';
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const U = require('../../static/js/put-stampa.js'), R = f => fs.readFileSync(path.join(__dirname, '../../', f), 'utf8');
const t = (n, f) => { try { f(); console.log('  ✔ ' + n); } catch (e) { console.error('  ✘ ' + n + '\n      ' + e.message); process.exitCode = 1; } };
console.log('Štampa trase:');
const T = Array.from({ length: 401 }, (_, i) => ({ d: i * 15, y: 5600000 + i * 12, x: 4950000 + i * 9 })); // 6 km ukoso
t('listovi: svaki komad staje na list, pokrivaju cijelu trasu i preklapaju se', () => {
  const w = 1000, h = 600, l = U.listovi(T, w, h, 60); assert.ok(l.length > 3); assert.strictEqual(l[0].od, 0); assert.strictEqual(l[l.length - 1].do, 400);
  l.forEach((q, i) => { const k = T.slice(q.od, q.do + 1); assert.ok(k.every(p => Math.abs(p.y - q.cy) <= w / 2 + 1e-6 && Math.abs(p.x - q.cx) <= h / 2 + 1e-6)); if (i) assert.ok(T[l[i - 1].do].d - T[q.od].d >= 60 - 1e-6); });
});
t('listovi: segment duži od lista ne pravi beskonačnu petlju', () => assert.strictEqual(U.listovi([{ d: 0, y: 0, x: 0 }, { d: 5000, y: 5000, x: 0 }, { d: 9000, y: 9000, x: 0 }], 100, 100, 60).length <= 3, true));
t('automatska razmjera: najkrupnija standardna koja stane na jedan list', () => {
  const r = U.autoRazmjera(T, 245, 150); assert.ok(U.RAZMJERE.includes(r)); assert.ok(4800 * 1000 / r <= 245 && 3600 * 1000 / r <= 150);
  const m = U.RAZMJERE[U.RAZMJERE.indexOf(r) - 1]; assert.ok(4800 * 1000 / m > 245 || 3600 * 1000 / m > 150);
});
t('dionice nagiba: lom na pravom mjestu, zbir dužina tačan', () => {
  const D = Array.from({ length: 21 }, (_, i) => i * 50), H = D.map(d => d <= 500 ? d * 0.06 : 30 - (d - 500) * 0.04), q = U.dionice(D, H, 0.5);
  assert.strictEqual(q.length, 2); assert.strictEqual(q[0].do, 500); assert.ok(Math.abs(q[0].n - 6) < 1e-9 && Math.abs(q[1].n + 4) < 1e-9);
});
t('uvećanje visina staje na list', () => { assert.strictEqual(U.uvecanje(40, 5000, 100), 10); assert.strictEqual(U.uvecanje(400, 5000, 100), 1); });
t('granica odjela se vidi i kad su sva tjemena van lista', () => {
  assert.strictEqual(U.isjeciPoligon([[-10, -10], [50, -10], [50, 90], [-10, 90]], 0, 0, 100, 80).length, 4);
  assert.strictEqual(U.isjeciPoligon([[200, 0], [300, 0], [300, 50]], 0, 0, 100, 80).length, 0);
});
t('PDF: broj i veličina stranica, bez skaliranja pri štampi, xref tačan', () => {
  const s = (w, h) => ({ w, h, pw: 2, ph: 2, bajti: new Uint8Array(12), filter: 'FlateDecode' }), p = Buffer.from(U.pdf([s(297, 210), s(420, 297)], 'Šumski put')).toString('latin1');
  assert.ok(/\/Count 2/.test(p) && p.includes('/MediaBox [0 0 841.89 595.28]') && p.includes('/MediaBox [0 0 1190.55 841.89]') && p.includes('/PrintScaling /None'));
  const x = +p.match(/startxref\n(\d+)/)[1], z = p.slice(x).split('\n'); assert.strictEqual(z[0], 'xref'); const n = +z[1].split(' ')[1]; assert.strictEqual(n, 10);
  for (let i = 1; i < n; i++) assert.ok(p.slice(+z[2 + i].slice(0, 10)).startsWith(i + ' 0 obj'), 'objekat ' + i);
});
t('uključeno u app, SW, APK; Nazad zatvara; Java metoda je na mostu koji JS zove', () => {
  const H = R('index.html'), M = R('android/app/src/main/java/ba/spd/usf/forest/MainActivity.java'), S = R('static/js/put-stampa.js');
  assert.ok(H.includes('src="static/js/put-stampa.js"') && R('sw.js').includes('put-stampa.js') && R('android/copy-assets.sh').includes('put-stampa.js') && /PROZORI = \[[^\]]*'rd-print'/.test(R('static/js/nazad.js')));
  assert.ok((H.match(/USFPutStampa\.otvori\(/g) || []).length >= 3); const a = M.indexOf('class DownloadBridge'), b = M.indexOf('class AppNotifBridge'), i = M.indexOf('boolean printPdf('); assert.ok(i > a && i < b); assert.ok(/D = root\.AndroidDownload/.test(S) && S.includes('D.printPdf('));
});
t('propusti: zadano bez oznaka na karti', () => { const P = R('static/js/put-teren.js'); assert.ok(P.includes("citaj('usf_rd_prop_karta', false)") && !P.includes('💧') && !/propustiMarkeri\(/.test(R('index.html'))); });

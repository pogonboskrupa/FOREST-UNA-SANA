'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../';
const { VISINE, TIPOVI, klasa, piksel, pikseliPoligona, zbir, mx, my } = require(R + 'static/js/sastojina.js');
// klase bez rupa i preklapanja; 255 = nema podatka
for (let v = 2; v < 255; v++) assert(klasa(VISINE, v) >= 0, 'visina ' + v);
for (let v = 0; v <= 100; v++) assert(klasa(TIPOVI, v) >= 0, 'udio ' + v);
assert(klasa(VISINE, 255) === -1 && klasa(VISINE, 0) === -1 && klasa(TIPOVI, 255) === -1);
assert(TIPOVI[klasa(TIPOVI, 100)].naziv === 'Četinari' && TIPOVI[klasa(TIPOVI, 0)].naziv === 'Lišćari');
// mreža: gornji lijevi ugao = piksel (0,0); kvadrat 10×10 piksela ima tačno 100 piksela, s rupom 4×4 manje 16
const O = 20037508.342789244, g = { ox: mx(16), oy: my(45), res: 19.109257, W: 100, H: 100 };
const p0 = piksel(g, 45, 16); assert(Math.abs(p0[0]) < 1e-6 && Math.abs(p0[1]) < 1e-6);
const ll = (x, y) => [(2 * Math.atan(Math.exp((g.oy - y * g.res) * Math.PI / O)) - Math.PI / 2) * 180 / Math.PI, (g.ox + x * g.res) * 180 / O];
const kv = (a, b) => [ll(a, a), ll(b, a), ll(b, b), ll(a, b)], broj = pr => { let n = 0; pikseliPoligona(g, pr, () => n++); return n; };
assert.strictEqual(broj([kv(20.1, 30.1)]), 100); assert.strictEqual(broj([kv(20.1, 30.1), kv(23.1, 27.1)]), 84);
assert.strictEqual(broj([kv(95.1, 130.1)]), 25, 'rub rastera'); assert.strictEqual(broj([kv(200, 210)]), 0);
// zbir: prosjek samo za šumu ≥ 5 m, podmladak ne ulazi u udio četinara
const z = zbir([...Array(10).fill({ v: 20, c: 80 }), ...Array(10).fill({ v: 10, c: 60 }), ...Array(10).fill({ v: 3, c: 255 }), ...Array(10).fill({ v: 0, c: 255 })]);
assert(z.visina === 15 && z.cet === 70 && z.tip === 'Četinari' && z.suma === 0.5 && z.bez === 0.25 && !z.premalo);
assert.strictEqual(zbir([{ v: 255, c: 255 }]), null); assert(zbir([{ v: 0, c: 255 }]).visina === null);
// ožičenje
const H = fs.readFileSync(R + 'index.html', 'utf8'), U = fs.readFileSync(R + 'static/js/usk-slojevi.js', 'utf8');
assert(H.indexOf('static/js/sastojina.js') < H.indexOf('static/js/usk-slojevi.js') && /class="sas-host"|sas-host/.test(H));
for (const k of ['visina', 'cet']) assert(H.includes(`id="uk-${k}-switch"`) && U.includes(`crtajSast('${k}')`));
for (const f of ['visina_usk.tif', 'cetinari_usk.tif']) { assert(fs.statSync(R + 'static/data/' + f).size > 1e6, f); assert(fs.readFileSync(R + 'android/copy-assets.sh', 'utf8').includes(f)); }
console.log('sastojina ok');

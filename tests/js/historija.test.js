'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../';
const { referenca, ocjena, TEKST } = require(R + 'static/js/historija.js'), { TREND, klasa } = require(R + 'static/js/sastojina.js');
const G = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], ref = G.map((g, i) => 0.33 - (i === 7 ? 0.05 : 0)); // 2024: suša cijelog kantona
const red = [0.33, 0.36, 0.39, 0.34]; assert(referenca(red, 0) === 0.33 && referenca(red, 100) === 0.39 && Math.abs(referenca(red, 50) - 0.36) < 1e-9 && referenca(red, null) === 0.34);
let o = ocjena(G, ref.slice(), ref); assert(o.k === 3 && o.pad === null, 'suša koja pogodi sve nije pad');
o = ocjena(G, ref.map((v, i) => i >= 6 ? v - 0.2 : v), ref); assert(o.k === 0 && o.pad.god === 2023 && !o.oporavak, 'sječa 2023');
o = ocjena(G, ref.map((v, i) => v - (i === 3 ? 0.2 : i === 4 ? 0.12 : i === 5 ? 0.05 : 0)), ref); assert(o.k === 3 && o.pad.god === 2020 && o.oporavak, 'oporavak');
o = ocjena(G, ref.map((v, i) => i % 3 === 1 ? null : i >= 8 ? v - 0.09 : v), ref); assert(o.k === 1, 'rupe u nizu');
o = ocjena(G, ref.map((v, i) => i === 8 ? v - 0.23 : v), ref); assert(o.k === 3 && o.oporavak && o.pad.god === 2025, 'jednogodišnji pad pa oporavak'); assert(ocjena(G, ref.map((v, i) => i === 9 ? v - 0.2 : v), ref).k === 0, 'svježa sječa zadnjeg ljeta');
assert.strictEqual(ocjena(G, G.map((_, i) => i < 4 ? 0.3 : null), ref), null); assert.strictEqual(TEKST.length, 5);
// klase karte = isti pragovi kao ocjena; kod = (Δ + 0,5)·200
const kod = d => Math.round((d + 0.5) * 200); for (let v = 0; v <= 200; v++) assert(klasa(TREND, v) >= 0, 'kod ' + v);
assert(klasa(TREND, kod(-0.16)) === 0 && klasa(TREND, kod(-0.1)) === 1 && klasa(TREND, kod(-0.05)) === 2 && klasa(TREND, kod(0)) === 3 && klasa(TREND, kod(0.05)) === 4 && klasa(TREND, kod(0.2)) === 5 && klasa(TREND, 255) === -1);
const m = JSON.parse(fs.readFileSync(R + 'static/data/historija_usk.json')); assert(m.godine.length >= 10 && m.ndmi.length === m.godine.length && m.ndmi.every(r => r.length === 4 && r.every(v => v > 0.1 && v < 0.6)) && m.ndvi.every(r => r.every(v => v > 0.7 && v < 1)));
const H = fs.readFileSync(R + 'index.html', 'utf8'); assert(/id="uk-trend-switch"/.test(H) && H.includes('USFHist.izaberi()') && H.includes('static/js/historija.js') && H.includes('value="ndre"') && H.includes('value="ndsi"'));
for (const f of ['historija_usk.tif', 'trend_usk.tif', 'historija_usk.json']) assert(fs.readFileSync(R + 'android/copy-assets.sh', 'utf8').includes(f) && fs.statSync(R + 'static/data/' + f).size > 300, f);
console.log('historija ok');

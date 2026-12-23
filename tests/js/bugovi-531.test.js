'use strict';
// v5.3.1: regresije nađene pregledom koda
const assert = require('assert'), fs = require('fs');
const S = fs.readFileSync(__dirname + '/../../static/js/sjekacke.js', 'utf8'), H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
// heartbeat mora stići prije nego preglednik uspava service worker (30 s)
const hb = H.match(/type:'gps-heartbeat' \}\);\s*\}, (\d+)\)/); assert(hb && +hb[1] < 30000, 'SW heartbeat < 30 s');
// upozorenje „ažuriraj aplikaciju” samo ako se Java nije nijednom javila, poslije 60 s
assert(/_dkNapredak\[id\] === poc[\s\S]{0,260}\}, 60000\);/.test(H));
// L.map opcije: bez dupliranih ključeva (kasniji je gazio štedljivi način)
const o = H.slice(H.indexOf("const map = L.map('map', {"), H.indexOf("const map = L.map('map', {") + 1500);
assert.strictEqual((o.match(/^\s*zoomAnimation:/gm) || []).length, 1); assert(/zoomAnimation: !_LITE/.test(o));
assert.strictEqual((o.match(/^\s*markerZoomAnimation:/gm) || []).length, 1);
// id linije ne zavisi od smjera ⇒ pri okretanju se stanje ne smije prenijeti
const { slLinije } = require('../../static/js/sjekacke.js'), sq = [[44.8, 16.2], [44.806, 16.2], [44.806, 16.209], [44.8, 16.209]];
const id = az => slLinije(sq, az, 60, true, [], false).linije.map(x => x.k + '.' + x.dio), A = id(324), B = id(294);
assert(A.some(x => B.includes(x)), 'isti id-ovi u dva smjera — razlog za noviSmjer');
assert(/if \(p\.az !== prije\) noviSmjer\(p\)/.test(S) && /if \(!potvrdjeno && saStanjem\(p\)\)/.test(S));
// alati koji hvataju dodir se međusobno gase
assert(/function crtPocni\(\) \{[\s\S]{0,120}izbKraj\(\)/.test(S) && /_t3pIzbirKraj\(\); try \{ USFSjek\.izbOdustani\(\)/.test(H));
assert((S.match(/smijeSirina\(p, /g) || []).length === 2, 'promjena širine pita prije brisanja statusa');
console.log('bugovi 5.3.1 ok');

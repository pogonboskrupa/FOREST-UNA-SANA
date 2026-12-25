'use strict';
const fs = require('fs'), assert = require('assert'), H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
const P = H.slice(H.indexOf('<div id="karte-panel"'), H.indexOf('<!-- Postavke panel -->'));
assert(!/id="kh-pregled"|class="kh-sek|class="set-nav"/.test(P), 'pregled, ugniježđene harmonike i prečice su uklonjeni');
for (const id of ['kh-kml-trazi', 'kh-rez', 'kh-gran', 'kh-offline-kartica', 'karta-base-list', 'kh-server', 'kh-lista', 'kh-b-kml', 'kh-kml', 'kh-slojevi', 'nagib-hub-stat', 'terrain-aspect', 'terrain-shade', 'terrain-legend', 'terrain-status', 'kh-razmjera']) assert.strictEqual(P.split('id="' + id + '"').length, 2, id);
for (const t of ['div', 'section', 'details', 'button', 'label']) assert.strictEqual((P.match(new RegExp('<' + t + '[ >]', 'g')) || []).length, (P.match(new RegExp('</' + t + '>', 'g')) || []).length, t);
// pretraga
const uzmi = (a, b) => H.slice(H.indexOf(a), H.indexOf(b)), O = (n, o, s) => ({ _kmlName: n, _kmlExtData: { ODJEL: o, ODSJEK: s, HA: '12,4', GODINA: '2021', usf_stil: 'x9' } });
const S = [{ name: 'Granice taksacije 2021.kml', o: [O('120', '120', 'a'), O('p1', '12', 'b'), O('p2', '12', 'a'), O('p3', '7', 'a')] }, { name: 'Vlake Grmeč.kml', o: [{ _kmlName: 'Čorkova uvala', _kmlExtData: {} }] }];
const f = new Function('kmlLs', '_kmlObjekti', '_odjelOznaka', 'const _kmlVanOpcina = () => false;' + uzmi('const _kmlNorm = ', '// Svaka riječ upita') + uzmi('function _kmlPogodak(', 'function _kmlTraziHtml(') + 'return _kmlNadji;')(S, k => k.o, (l, r) => l._kmlExtData.ODJEL ? l._kmlExtData.ODJEL + ' · ' + l._kmlExtData.ODSJEK : r);
const n = (q, m = 25) => f(q, m).nadjeno.map(x => x.l._kmlName);
assert.deepStrictEqual(n('12 a'), ['p2'], 'broj i slovo iz dva polja'); assert.deepStrictEqual(n('odjel 12 b'), ['p1']); assert.deepStrictEqual(n('a 12'), ['p2']);
assert.deepStrictEqual(n('12').slice(0, 2).sort(), ['p1', 'p2'], 'tačan broj odjela ispred površine 12,4 i odjela 120'); assert(n('12').includes('120'));
assert.deepStrictEqual(n('corkova'), ['Čorkova uvala'], 'bez kvačica'); assert.deepStrictEqual(n('vlake'), ['Čorkova uvala'], 'po imenu sloja'); assert.deepStrictEqual(n('x9'), [], 'interna polja se ne traže'); assert.deepStrictEqual(n('  '), []); assert.strictEqual(f('12', 1).ukupno > 1 && f('12', 1).nadjeno.length, 1);
assert(H.includes("try { off = _sqlmapHasActive(); } catch (e) {}"), 'prvi poziv je prije let _sqlLayers');
console.log('karte-pregled ok');

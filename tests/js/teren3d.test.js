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
// dva prsta: zakretanje za 90° bez pomaka, raširenje 2×, pomak središta
{ const g = T.dvaPrsta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 10 }); if (Math.abs(g.ugao - Math.PI / 2) > 1e-9) throw new Error('ugao'); }
{ const g = T.dvaPrsta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: -5, y: 0 }, { x: 15, y: 0 }); if (Math.abs(g.k - 2) > 1e-9 || g.dx !== 0) throw new Error('zum'); }
{ const g = T.dvaPrsta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 7 }, { x: 10, y: 7 }); if (g.dy !== 7 || Math.abs(g.ugao) > 1e-9) throw new Error('nagib'); }
{ const r = T.rubIndeksi(3, 3); if (r.length !== 8 || new Set(r).size !== 8 || r.includes(4)) throw new Error('rub'); }
// sjever: pogled s juga (yaw 0) ⇒ sjever gore (ugao ≈ 0)
{ const m = T.mul(T.perspektiva(1, 1, 1, 1000), T.lookAt([0, 50, 100], [0, 0, 0], [0, 1, 0])); if (Math.abs(T.ugaoSjevera(m, [0, 0, 0], 10)) > 1e-6) throw new Error('sjever'); }
console.log('teren3d gestovi ok');
// v4.9.5: udio unutra, traka obruba, izohipse, merkator/uv teksture
{
  const bb2 = T.bbox(ring), d2 = T.dimMreze(bb2, 20), u = T.udioUnutra(bb2, d2.nx, d2.ny, ring);
  const sred = u[Math.floor(d2.ny / 2) * d2.nx + Math.floor(d2.nx / 2)];
  if (sred !== 1 || u[0] !== 0 || !u.some(v => v > 0 && v < 1)) throw new Error('udio');
  const hh = new Float32Array(4).fill(0); hh[3] = 10;
  if (Math.abs(T.visinaMreze(hh, 2, 2, { W: 10, H: 10, dx: 10, dy: 10 }, 0, 0) - 2.5) > 1e-9) throw new Error('bilinear');
  const tr = T.traka([[0, 0], [10, 0], [10, 10], [0, 10]], 2);
  if (tr.length !== 5 || tr[4] !== tr[0]) throw new Error('traka');
  if (T.intervalIzohipsi(150) !== 10 || T.intervalIzohipsi(30) !== 2) throw new Error('iso');
  const [mx0, my0] = T.merkator(0, 0, 0); if (Math.abs(mx0 - 128) > 1e-9 || Math.abs(my0 - 128) > 1e-9) throw new Error('merkator');
  const z = T.zoomTeksture(bb2, 8, 18); if (z < 12 || z > 18) throw new Error('zoom ' + z);
  const a = T.merkator(bb2.n, bb2.w, z), b = T.merkator(bb2.s, bb2.e, z);
  const uv = T.uvMreze(bb2, d2.nx, d2.ny, { z, x0: a[0], y0: a[1], w: b[0] - a[0], h: b[1] - a[1] });
  if (Math.abs(uv[0]) > 1e-9 || Math.abs(uv[uv.length - 1] - 1) > 1e-6) throw new Error('uv');
  if (!T.fs(true).includes('fwidth') || T.fs(false).includes('fwidth')) throw new Error('shader');
}
console.log('teren3d v4.9.5 ok');
// v4.9.6: ulazi u 3D iz crtanja, pogleda karte i sačuvane površine
{
  const H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8');
  for (const t of ['function _teren3dNacrtaj', 'USFPrimka.nacrtaj({ naslov: \'🏔 Područje za 3D teren\'', 'function _teren3dPogled', 'function _teren3dMsr', '_teren3dMsr(\'${m.id}\')', 'onclick="_teren3dNacrtaj()"'])
    if (!H.includes(t)) throw new Error('nema: ' + t);
}
console.log('teren3d ulazi ok');
// v4.9.7: trasa puta u 3D + redizajn sekcije
{
  const tr = T.trakaOtvorena([[0, 0], [10, 0], [20, 0]], 4);
  if (tr.length !== 3 || tr[0][1] !== 2 || tr[0][3] !== -2) throw new Error('traka otvorena');
  const H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8');
  for (const t of ['function _rd3d(src)', "_rd3d('rez')", "_rd3d('koridor')", "_rd3d('${r.id}')", 'class="rd-tabs"', 'data-rdp="sacuvane"', 'data-rdp="otv"', 'id="rd-generate-btn" class="rd-gen-k"', 'id="rd-ideal-r"', 'id="otv-sekcija"', 'id="rd-saved-routes-list"', 'bezPoligona: true'])
    if (!H.includes(t)) throw new Error('nema: ' + t);
}
console.log('teren3d put ok');
// v4.9.8: obris trase (3D i karta), tab Trasa, zbir sačuvanih
{
  const J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8'), H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8');
  for (const t of ['crtajL(', 'ALIASED_POINT_SIZE_RANGE', 'id="t3-lobris"', 'id="t3-lboja"', "querySelectorAll('.t3-sw[data-g]')"]) if (!J.includes(t)) throw new Error('3d nema: ' + t);
  for (const t of ['function _rdSacuvanaSloj', 'function _rdSveNaKarti', 'rd-sac-zbir', "color: '#0b1220', weight: 12"]) if (!H.includes(t)) throw new Error('put nema: ' + t);
}
console.log('teren3d obris ok');
// v4.9.9: linije konstantne širine u pikselima (bez prelamanja trake)
{
  const g = T.linijaGeom([[0, 0, 0], [10, 0, 0], [10, 0, 10]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], false);
  if (g.n !== 12 || g.nt !== 3 || g.P.length !== 36 || g.S.length !== 24) throw new Error('geom');
  // drugi segment nosi boju svog kraja (plava), prvi zelenu
  if (g.C[2] !== 0 || g.C[1] !== 1 || g.C[6 * 3 + 2] !== 1) throw new Error('boja segmenta');
  // tjeme na kraju segmenta ima obrnut smjer (S.y = -1) i „drugi” = početak
  if (g.S[2 * 2 + 1] !== -1 || g.O[2 * 3] !== 0) throw new Error('smjer');
  const z = T.linijaGeom([[0, 0, 0], [1, 0, 0], [1, 0, 1]], null, true);
  if (z.n !== 18 || z.nt !== 4) throw new Error('zatvorena');
  const J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  if (!/maxPx: Math\.min\(pr\.maxTex/.test(J)) throw new Error('tekstura 4096');
}
console.log('teren3d linije px ok');
// v5.0.0: 3D u Sjekačkim linijama + računar (pan, tastatura, raspored)
{
  const fs = require('fs'), J = fs.readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  const S = fs.readFileSync(__dirname + '/../../static/js/sjekacke.js', 'utf8'), H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
  // pan: povlačenje desno ⇒ cilj ide lijevo (yaw 0: x negativan), dolje ⇒ cilj ide naprijed (prema −z kamere)
  const [x, z] = T.pomakCilja(0, 100, 100, 10, 0); assert(x < 0 && Math.abs(z) < 1e-9);
  const [x2, z2] = T.pomakCilja(0, 100, 100, 0, 10); assert(Math.abs(x2) < 1e-9 && z2 < 0);
  // oznake: preklop unutar ~42 px širine
  assert(T.preklapa([[100, 100]], [120, 110], 22) && !T.preklapa([[100, 100]], [150, 100], 22));
  assert(/data-a="3d"/.test(S) && /function teren3d\(p\)/.test(S) && /'slika-sac', '3d'\]\.includes\(a\)/.test(S), 'sjekačke 3D dugme');
  assert(/USFTeren3D\.otvori\(p\.ring, p\.naziv, \{ linije, tacke, legenda, linijeNaslov/.test(S));
  assert(/bojeFiksne/.test(J) && /linijeNaslov/.test(J) && /document\.removeEventListener\('keydown', _otvoren\.tipke, true\)/.test(J));
  assert(/#t3d\.t3-desk \{ display:grid/.test(H) && /html\.desk #dlg-sheet \{ top: 50%/.test(H));
}
console.log('teren3d v5.0.0 ok');

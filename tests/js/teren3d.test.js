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
// zum i okretanje oko tačke: W ostaje na istom mjestu ekrana, bilo gdje na maketi
{ const oko = (t, y, p, d) => [t[0] + d * Math.cos(p) * Math.sin(y), t[1] + d * Math.sin(p), t[2] + d * Math.cos(p) * Math.cos(y)];
  const ekran = (t, y, p, d, W) => { const m = T.mul(T.perspektiva(0.87, 1.4, 1, 9000), T.lookAt(oko(t, y, p, d), t, [0, 1, 0])), k = r => m[r] * W[0] + m[4 + r] * W[1] + m[8 + r] * W[2] + m[12 + r]; return [k(0) / k(3), k(1) / k(3)]; };
  const t = [10, 40, -20], W = [420, 95, 310], a = ekran(t, 0.7, 0.6, 1500, W), b = ekran(T.zumOko(t, W, 0.2), 0.7, 0.6, 300, W);
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6) throw new Error('zum pomjera mjesto');
  const c = ekran(T.okreniOko(t, W, 0.5), 1.2, 0.6, 1500, W); if (Math.hypot(a[0] - c[0], a[1] - c[1]) > 1e-6) throw new Error('okretanje pomjera mjesto'); }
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
  assert(/tipka\('3d'/.test(S) && /function teren3d\(p\)/.test(S) && /'slika-sac', '3d', 'lf'\]\.includes\(a\)/.test(S), 'sjekačke 3D dugme');
  assert(/USFTeren3D\.otvori\(p\.ring, p\.naziv, \{ linije, tacke, legenda, linijeNaslov/.test(S));
  assert(/bojeFiksne/.test(J) && /linijeNaslov/.test(J) && /document\.removeEventListener\('keydown', _otvoren\.tipke, true\)/.test(J));
  assert(/#t3d\.t3-desk \{ display:grid/.test(H) && /html\.desk #dlg-sheet \{ top: 50%/.test(H));
}
console.log('teren3d v5.0.0 ok');
// v5.0.1: sunce, bačene sjene, profil, inverz matrice, 32-bitni indeksi, Esri
{
  // sunce: azimut 90° (istok) na horizontu ⇒ +x; 180° (jug) ⇒ +z (z raste prema jugu)
  const e = T.smjerSunca(90, 0), j = T.smjerSunca(180, 0), g = T.smjerSunca(0, 90);
  assert(Math.abs(e[0] - 1) < 1e-9 && Math.abs(j[2] - 1) < 1e-9 && Math.abs(g[1] - 1) < 1e-9);
  // sjene: zid visok 100 m u sredini, sunce sa zapada nisko ⇒ istočno od zida sjena, zapadno svjetlo
  const nx = 21, ny = 5, hh = new Float32Array(nx * ny); for (let y = 0; y < ny; y++) hh[y * nx + 10] = 100;
  const s = T.sjene(hh, nx, ny, 10, 10, 1, 270, 10);
  assert(s[2 * nx + 13] < 0.6 && s[2 * nx + 5] > 0.95, 'sjena iza zida');
  assert(T.sjene(hh, nx, ny, 10, 10, 1, 270, 89).every(v => v === 1));
  // inverz: M · M⁻¹ = I
  const M = T.mul(T.perspektiva(0.8, 1.5, 1, 1000), T.lookAt([10, 50, 80], [0, 0, 0], [0, 1, 0])), I = T.mul(M, T.inv4(M));
  for (let k = 0; k < 16; k++) assert(Math.abs(I[k] - (k % 5 === 0 ? 1 : 0)) < 1e-3, 'inv4 ' + k);
  // profil po ravnoj padini 10 %: dužina 100 m, uspon 10 m, nagib ~10 %
  const d2 = { W: 100, H: 100, dx: 10, dy: 10 }, h2 = new Float32Array(121); for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) h2[y * 11 + x] = x * 1;
  const P = T.profilLinije(h2, 11, 11, d2, [-50, 0], [50, 0]);
  assert(Math.abs(P.L - 100) < 1e-6 && Math.abs(P.up - 10) < 1e-6 && P.dn === 0 && Math.abs(P.maxNag - 10) < 0.5 && Math.abs(P.srNag - 10) < 1e-6);
  // 32-bitni indeksi preko 65 535 tjemena; dimMreze poštuje maxVert
  assert(T.indeksi(300, 300) instanceof Uint32Array && T.indeksi(200, 200) instanceof Uint16Array);
  const bbV = T.bbox([[44.8, 16.1], [44.8, 16.2], [44.9, 16.2], [44.9, 16.1]]), dv = T.dimMreze(bbV, 400, 250000);
  assert(dv.nx * dv.ny <= 250000 && dv.nx * dv.ny > 64000 && T.dimMreze(bbV, 400).nx * T.dimMreze(bbV, 400).ny <= 64000);
  assert(/^https:\/\/server\.arcgisonline\.com\/.*World_Imagery/.test(T.ESRI_URL));
  const J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  assert(/webglcontextrestored/.test(J) && /e\.preventDefault\(\)/.test(J) && /gl\.isContextLost\(\)/.test(J), 'oporavak konteksta');
  assert(/OES_element_index_uint/.test(J) && /teren\.tip \|\| gl\.UNSIGNED_SHORT/.test(J));
  assert(/captureStream/.test(J) && /jeApk/.test(J), 'video samo na webu');
}
console.log('teren3d v5.0.1 ok');
// v5.1.0: 3D teren je posebna sekcija u Meniju, odmah ispod Sjekačkih linija
{
  const H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8');
  const i = H.indexOf('id="mc-sjekacke"'), j = H.indexOf('id="mc-teren3d"'), k = H.indexOf('<h3>Planiranje</h3>');
  if (!(i > 0 && j > i && j < k)) throw new Error('kartica 3D teren nije ispod Sjekačkih linija');
  for (const t of ['id="teren3d-panel"', "'sjekacke-panel','teren3d-panel'", 'function openTeren3dSection', 'function _teren3dOkoMene', 'function _t3pGranice', 'function _t3pIzaberiOdjel', 'function _t3pOdjelNaTacki', 'function _t3dNedavnoDodaj', 'id="t3p-gran"', "_t3dOtvori(ring, typeof _odjelOznaka"])
    if (!H.includes(t)) throw new Error('nema: ' + t);
  if (H.includes('<section class="karta-hub-card t3-hub">')) throw new Error('stara kartica u Karte → Teren nije uklonjena');
}
console.log('teren3d sekcija ok');
// v5.0.9: bez liste odjela — izbor dodirom na karti iz „Granice taksacije”
{
  const H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8');
  if (H.includes('t3p-odjeli') || H.includes('function _t3pOdjeli(')) throw new Error('lista odjela nije uklonjena');
  const f = H.slice(H.indexOf('function _t3pTackaUPrstenu'), H.indexOf('// Najmanji poligon odjela'));
  const T = new Function(f + '; return _t3pTackaUPrstenu;')();
  const r = [[0, 0], [0, 2], [2, 2], [2, 0]];
  if (!T(1, 1, r) || T(3, 1, r) || T(1, -1, r)) throw new Error('tačka u prstenu');
}
console.log('teren3d izbor odjela ok');
// v5.1.0: „Vertikalno uvećanje” je prvo u tabu Teren
{
  const J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  const i = J.indexOf('<div class="t3-tab" data-t="teren"'), z = J.indexOf('id="t3-zr"'), sun = J.indexOf('<div class="t3-lab">Sunce</div>');
  if (!(i > 0 && z > i && z < sun)) throw new Error('vertikalno uvećanje nije na vrhu taba Teren');
}
console.log('teren3d vertikalno na vrhu ok');
// v5.1.1: realizam, mjerenje, voda, visine
{
  const nx = 9, ny = 9, ravno = new Float32Array(nx * ny).fill(100);
  // ambijentalno: ravan teren = otvoreno (1); jama u sredini je tamnija od ruba
  assert(T.ambijentalno(ravno, nx, ny, 10, 10, 1).every(v => Math.abs(v - 1) < 1e-6), 'ravan teren bez AO');
  const jama = Float32Array.from(ravno); for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) jama[y * nx + x] = 60;
  const ao = T.ambijentalno(jama, nx, ny, 10, 10, 1); assert(ao[4 * nx + 4] < 0.9 && ao[0] > ao[4 * nx + 4], 'jama tamni');
  // glađenje: šiljak se smanji, konstanta ostaje
  const sil = Float32Array.from(ravno); sil[4 * nx + 4] = 200;
  assert(T.glatkiReljef(sil, nx, ny, 1)[4 * nx + 4] < 200 && T.glatkiReljef(ravno, nx, ny, 2).every(v => v === 100) && T.glatkiReljef(sil, nx, ny, 0)[40] === 200);
  // horizont: ravno gledanje = sredina ekrana, strmo = iznad ekrana; sunce samo kad je u vidu
  assert(Math.abs(T.horizontNebo(0) - 0.5) < 1e-9 && T.horizontNebo(1.0) < 0);
    const sn = T.sunceNaEkranu(0, 0, 20, 0.1, 1); assert(sn && Math.abs(sn[0] - 0.5) < 1e-6, 'sunce ravno ispred');
  assert(T.sunceNaEkranu(0, 180, 20, 0.1, 1) === null, 'sunce iza kamere');
  // mjerenje: nagnuta ravan 10 % ⇒ stvarna površina = ravna × √1,01; udaljenost po terenu duža od horizontalne
  const d = { dx: 10, dy: 10, W: 80, H: 80 }, kos = new Float32Array(nx * ny); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) kos[y * nx + x] = x * 1; // 1 m na 10 m
  const u = T.mjeriUdaljenost(kos, nx, ny, d, [[-30, 0], [30, 0]]);
  assert(Math.abs(u.horiz - 60) < 1e-6 && Math.abs(u.teren - 60 * Math.sqrt(1.01)) < 0.05 && Math.abs(u.up - 6) < 1e-6 && u.dn === 0 && Math.abs(u.dh - 6) < 1e-6);
  const pv = T.mjeriPovrsinu(kos, nx, ny, d, [[-30, -30], [30, -30], [30, 30], [-30, 30]]);
  assert(Math.abs(pv.ravna - 3600) < 1e-6 && pv.teren > pv.ravna && Math.abs(pv.teren / pv.ravna - Math.sqrt(1.01)) < 0.03 && Math.abs(pv.nag - 10) < 0.5, JSON.stringify(pv));
  assert(T.mjeriPovrsinu(kos, nx, ny, d, [[0, 0], [1, 1]]).ravna === 0);
  // linije izrezane na obuhvat (segment koji izlazi se reže na rubu), voda iz Overpass odgovora
  const obv = { s: 0, n: 1, w: 0, e: 1 };
  assert(JSON.stringify(T.izrezi([[-1, 0.5], [2, 0.5]], obv)) === '[[[0,0.5],[1,0.5]]]' && T.izrezi([[2, 2], [3, 3]], obv).length === 0);
  const vv = T.voda({ elements: [{ type: 'way', tags: { waterway: 'river' }, geometry: [{ lat: 0.2, lon: 0.1 }, { lat: 0.4, lon: 0.5 }] }, { type: 'way', tags: { natural: 'water' }, geometry: [{ lat: 5, lon: 5 }, { lat: 6, lon: 6 }] }, { type: 'node' }] }, obv);
  assert(vv.length === 1 && vv[0].voda && vv[0].sir > 4 && vv[0].fiksna, 'samo rijeka unutar obuhvata');
  assert(/waterway/.test(T.overpassUpit(obv)) && /\(0,0,1,1\)/.test(T.overpassUpit(obv)));
  // bilinearno + Terrarium piksel
  assert(T.bilinearno(0.5, 0.5, (x, y) => x + 2 * y) === 1.5);
  const [px, py] = T.terPiksel(14, 0, 0); assert(Math.abs(px - (256 * 2 ** 14 / 2 - 0.5)) < 1e-6 && Math.abs(py - (256 * 2 ** 14 / 2 - 0.5)) < 1e-6);
}
console.log('teren3d realizam i mjerenje ok');
// v5.1.1: shader ima maglu, šumu i AO; kontrole i pinovi tačaka postoje
{
  const J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  for (const t of ['uFogK', 'uSuma', 'vAO', 'ucitajVisine2', 'mjeriPovrsinu', 'tkPins', 'id="t3-mjb"', 'id="t3-dem"', 'overpass-api.de', 'ucitajVlastitiDem', 'neboCss', 'id="t3-tkcb"', 'id="t3-gl"', 'id="t3-mg"'])
    if (!J.includes(t)) throw new Error('nema: ' + t);
  if (!/nacin: 'karta'/.test(J) || !/nacinIzbor/.test(J)) throw new Error('zadano nije satelit/karta');
}
console.log('teren3d v5.1.1 ok');
// v5.1.2: izbor više odsjeka / poligona odjednom
{
  const H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8'), J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  for (const t of ['function _t3pNazivSkupa', 'data-a="cijeli"', 'odabrano.has(x.kljuc)', 'dodatni: l.slice(1)', 'dod: dd'])
    if (!H.includes(t)) throw new Error('nema u index.html: ' + t);
  for (const t of ['opc.dodatni', 'st.prstenovi', 'obrubL.forEach'])
    if (!J.includes(t)) throw new Error('nema u teren3d.js: ' + t);
}
console.log('teren3d više poligona ok');
// v5.1.3: „Nedavno otvoreno” zadano sklopljeno
{
  const H = require('fs').readFileSync(__dirname + '/../../index.html', 'utf8');
  if (!H.includes('let _t3pNedOtv = false') || !H.includes('<details class="t3p-ned"') || !H.includes('</div></details>')) throw new Error('Nedavno nije sklopljivo');
}
console.log('teren3d nedavno sklopljeno ok');
// v5.1.4: način „Realno” — nezasićeni prirodni tonovi, bez ispune/zatamnjenja
{
  const a = T.bojaRealno(0.5, 5), b = T.bojaRealno(0.5, 60), sat = c => Math.max(...c) - Math.min(...c);
  if (!(sat(a) < 0.12 && sat(b) < 0.12)) throw new Error('realna paleta je previše zasićena');
  if (!(b[0] > a[0])) throw new Error('strmo treba biti više stijena');
  const J = require('fs').readFileSync(__dirname + '/../../static/js/teren3d.js', 'utf8');
  for (const t of ['data-n="real"', "S.nacin === 'real'", 'id="t3-real-nap"', 'real ? 0 : S.ispunaOp', 'real ? 1 : 1 - S.izvan'])
    if (!J.includes(t)) throw new Error('nema: ' + t);
}
console.log('teren3d realno ok');

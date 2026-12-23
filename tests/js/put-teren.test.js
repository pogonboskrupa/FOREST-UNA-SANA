'use strict';
const assert = require('assert'), fs = require('fs'), R = __dirname + '/../../';
const P = require(R + 'static/js/put-teren.js'), RD = require(R + 'static/js/road-design.js');
const la0 = 44.8, lo0 = 16.2, mLo = 111320 * Math.cos(la0 * Math.PI / 180);
const T = (x, y) => ({ lat: la0 + y / 111320, lon: lo0 + x / mLo }), X = lo => (lo - lo0) * mLo, Y = la => (la - la0) * 111320;
const prst = pts => pts.map(([x, y]) => { const q = T(x, y); return [q.lat, q.lon]; });
// ── zone: tačka unutra, segment koji je samo presijeca (oba kraja vani), segment pored
const Z = P.zonaTest([{ naziv: 'Izvor', ring: prst([[200, -300], [260, -300], [260, 100], [200, 100]]) }]);
assert(Z.u(T(230, 0).lat, T(230, 0).lon) === 'Izvor' && Z.u(T(100, 0).lat, T(100, 0).lon) === null);
assert(Z.sijece(T(150, 0), T(300, 0)) === 'Izvor' && Z.sijece(T(150, 150), T(300, 150)) === null);
// pretraga zaobilazi zonu (blaga ravnina 2 %); bez zone ide kroz nju
const par = { ...RD.RD_DEFAULT_PARAMS }, ravan = (la, lo) => 500 + X(lo) * 0.02, A = T(0, 0), B = T(600, 0);
const trazi = z => { const s = z ? (la, lo) => z.u(la, lo) ? null : ravan(la, lo) : ravan; const r = RD.rdFindRoute({ startLat: A.lat, startLon: A.lon, endLat: B.lat, endLon: B.lon, sampleElev: s, params: par, maxIterations: 40000, blok: z ? z.sijece : null }); assert(r.ok, r.reason); return RD.rdZaobli(r.path, s, par, z ? z.sijece : null); };
assert.deepStrictEqual(P.presjeciZona(trazi(null), Z), ['Izvor']); assert.deepStrictEqual(P.presjeciZona(trazi(Z), Z), []);
// uska zona (5 m) uža od koraka pretrage se ne preskoči
const uska = P.zonaTest([{ naziv: 'Uska', ring: prst([[300, -200], [305, -200], [305, 200], [300, 200]]) }]);
assert.deepStrictEqual(P.presjeciZona(trazi(uska), uska), []);
// idealna trasa takođe
const id = RD.rdFindIdeal({ startLat: A.lat, startLon: A.lon, endLat: B.lat, endLon: B.lon, sampleElev: (la, lo) => Z.u(la, lo) ? null : ravan(la, lo), params: par, zonaR: 60, blok: Z.sijece });
assert(id.ok); assert.deepStrictEqual(P.presjeciZona(id.path, Z), []);
// ── propusti: V-dolina duž y, pada prema jugu; trasa je siječe okomito na x = 0
const dol = (la, lo) => 600 + Math.abs(X(lo)) * 0.25 + Y(la) * 0.05;
const tr = [T(-300, 0), T(300, 0)].map(q => ({ ...q, elev: dol(q.lat, q.lon) }));
let pr = P.propusti(tr, dol); assert.strictEqual(pr.length, 1, JSON.stringify(pr)); assert(Math.abs(pr[0].dist - 300) < 45, 'na dnu jarka ' + pr[0].dist); assert(pr[0].ha > 20 && !pr[0].do);
// dijagonalan tok (dolina 45°) i dijagonalna trasa okomito na njega
const dij = (la, lo) => { const x = X(lo), y = Y(la); return 600 + Math.abs(x - y) * 0.2 + (x + y) * 0.04; };
const td = [T(-250, 250), T(250, -250)].map(q => ({ ...q, elev: dij(q.lat, q.lon) })); assert.strictEqual(P.propusti(td, dij).length, 1, 'dijagonala');
// dva jarka na razmaku 200 m ⇒ dva propusta, iako je i padina između iznad praga
const dva = (la, lo) => 600 + Math.min(Math.abs(X(lo) + 100), Math.abs(X(lo) - 100)) * 0.25 + Y(la) * 0.05, p2 = P.propusti(tr, dva);
assert.strictEqual(p2.length, 2, JSON.stringify(p2)); assert(Math.abs(p2[0].dist - 200) < 45 && Math.abs(p2[1].dist - 400) < 45);
// greben: nema propusta; postojeći put (ex) se preskače
assert.strictEqual(P.propusti([T(-300, 0), T(300, 0)].map(q => ({ ...q, elev: 0 })), (la, lo) => 600 - Math.abs(X(lo)) * 0.25).length, 0);
assert.strictEqual(P.propusti(tr.map(q => ({ ...q, ex: true })), dol).length, 0);
// vrtača uzvodno (30 m duboka) guta svoj sliv ⇒ sliv ispod nje je manji nego bez nje
const vr = (la, lo) => dol(la, lo) - 30 * Math.exp(-(X(lo) ** 2 + (Y(la) - 500) ** 2) / (2 * 90 ** 2)); const pv = P.propusti(tr, vr);
assert(pv.length === 1 && pv[0].ha < pr[0].ha * 0.6, 'ponor ' + (pv[0] && pv[0].ha) + ' / ' + pr[0].ha);
// cijev: raste sa slivom, iznad najveće ⇒ null (most / ploča)
const c1 = P.cijev(5, 60), c2 = P.cijev(50, 60); assert(c1.d === 500 && c2.d > c1.d && P.cijev(500, 60).d === null && Math.abs(c2.q - 0.35 * 60 * 50 / 360) < 1e-9);
// ── iskolčenje
const os = [T(0, 0), T(100, 0), T(100, 105)].map((q, i) => ({ ...q, elev: [500, 506, 506][i] }));
const k = P.kolci(os, 20, [{ dist: 50, lat: 0, lon: 0, elev: 503, ha: 9 }]);
assert.strictEqual(k.length, 11 + 1 + 1); assert(k[0].nagib > 5.9 && k[0].nagib < 6.1 && k[k.length - 1].kraj && k[k.length - 1].nagib === undefined); assert(k.find(q => q.propust).id === '500'); assert.strictEqual(new Set(k.map(q => q.id)).size, k.length);
const l = P.polozaj(os, T(50, 4).lat, T(50, 4).lon), d = P.polozaj(os, T(50, -4).lat, T(50, -4).lon);
assert(l.strana === 'L' && d.strana === 'D' && Math.abs(l.r - 4) < 0.1 && Math.abs(l.dist - 50) < 0.5);
const F = (x, ac) => ({ la: T(x, 0).lat, lo: T(x, 0).lon, ac }), m = P.prosjek([F(-30, 4), F(0, 3), F(3, 30), F(0, 4)]);
assert(m.n === 3 && Math.abs(X(m.lo)) < 0.1, 'hodanje (−30 m) odbačeno, loš fiks jedva utiče'); assert.strictEqual(P.prosjek([]), null);
// ── ožičenje
const H = fs.readFileSync(R + 'index.html', 'utf8');
assert(H.includes('static/js/put-teren.js') && /id="rd-zone"/.test(H) && /id=\"rd-propusti\"|id="rd-propusti"/.test(H) && /_rdSaveRoute\(true\)/.test(H));
assert((H.match(/blok: Z\.blok/g) || []).length === 2, 'obje pretrage znaju za područja'); assert(/if \(!_rdSetSavedRoutes\(routes\)\) return;/.test(H));
assert(RD.rdKml([{ lat: 1, lon: 1, elev: 1 }, { lat: 1.1, lon: 1, elev: 1 }], 'x', [], '#fff', [{ dist: 340, lat: 1, lon: 1, ha: 9, otvoren: true }]).includes('Propust 0+340'));
for (const f of ['sw.js', 'android/copy-assets.sh']) assert(fs.readFileSync(R + f, 'utf8').includes('static/js/put-teren.js'), f);
console.log('put-teren ok');

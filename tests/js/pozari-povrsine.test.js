// Opožarene površine po godini: raspakivanje, dodir (rupe), udio u odsjeku, podaci i legenda koja se može ugasiti.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../..'), cita = f => fs.readFileSync(path.join(R, f), 'utf8');
const T = require('../../static/js/pozari-povrsine.js')._test, HTML = cita('index.html');
let ok = 0; const t = (n, f) => { f(); ok++; console.log('  ✔ ' + n); };

const kvadrat = (la, lo, d) => [Math.round(la * 1e5), Math.round(lo * 1e5), 0, d, -d, 0, 0, -d];
t('prsten se raspakuje iz razlika u 1e-5 stepena', () => {
  const p = T.prsten(kvadrat(44.5, 16.5, 1000));
  assert.strictEqual(p.length, 4); assert.deepStrictEqual(p[0], [44.5, 16.5]);
  assert.ok(Math.abs(p[2][0] - 44.49) < 1e-9 && Math.abs(p[2][1] - 16.51) < 1e-9);
});
t('dodir u rupi (neizgorjelo ostrvo) nije pogodak; rupa u izvozu pripada svom prstenu', () => {
  const v = T.prsten(kvadrat(44.5, 16.5, 1000)), r = T.prsten(kvadrat(44.497, 16.503, 400)), d = T.prsten(kvadrat(44.6, 16.6, 500));
  assert.ok(T.unutra(44.4985, 16.5015, [v, r])); assert.ok(!T.unutra(44.495, 16.505, [v, r])); assert.ok(!T.unutra(44.52, 16.5, [v, r]));
  const pl = T.poligoni([v, r, d]); assert.deepStrictEqual(pl.map(x => x.length), [2, 1]); assert.strictEqual(pl[0][1], r);
});
t('udio odsjeka koji je izgorio, po godini', () => {
  const j = { opcine: ['X'], godine: {}, p: [[2022, 80, 85, 10, 5, 0, 0, 3, [kvadrat(44.5, 16.5, 1000)]], [2020, 70, 70, 1, 0, 0, 0, 1, [kvadrat(45, 16, 100)]]] };
  const o = T.uPoligonu(T.raspakuj(j).pozari, [[[44.5, 16.495], [44.5, 16.505], [44.49, 16.505], [44.49, 16.495]]]);
  assert.strictEqual(o.length, 1); assert.strictEqual(o[0].g, 2022); assert.ok(Math.abs(o[0].udio - 0.5) < 0.04);
});
t('godine od 2017. imaju različite boje, datumi i hektari su čitljivi', () => {
  const b = []; for (let g = 2017; g <= 2026; g++) b.push(T.boja(g)); assert.strictEqual(new Set(b).size, 10);
  assert.strictEqual(T.datumi({ g: 2022, od: 79, do: 85 }), '20. 3. – 26. 3. 2022.'); assert.strictEqual(T.datumi({ g: 1985, od: 0, do: 0 }), '1985. godina');
  assert.strictEqual(T.haTxt(7118.6), '7.119'); assert.strictEqual(T.haTxt(3.25), '3,3');
});
t('ugrađeni podaci: 2017–2026 izmjereno, zbir po godini = zbir požara, sve u kantonu', () => {
  const j = JSON.parse(cita('static/data/pozari_usk.json')), d = T.raspakuj(j);
  assert.strictEqual(j.opcine.length, 8);
  for (let g = 2017; g <= 2026; g++) {
    assert.ok(d.godine[g] && d.godine[g].iz === 0, 'nema ' + g);
    const z = d.pozari.filter(p => p.g === g).reduce((a, p) => a + p.ha, 0);
    assert.ok(Math.abs(z - d.godine[g].ha) <= 0.02 * z + 5, g + ': ' + z + ' / ' + d.godine[g].ha);
  }
  d.pozari.forEach(p => { assert.ok(p.bb.s > 44 && p.bb.n < 45.4 && p.bb.w > 15.5 && p.bb.e < 17.2, 'van kantona'); assert.ok(p.suma <= p.ha + 0.1); assert.ok(p.iz !== 0 || (p.od >= 1 && p.do >= p.od && p.do <= 366)); });
  assert.ok(Object.keys(d.tacke).every(g => g >= 2001));
});
t('požar 2026. kod odjela 18–27 (potvrđen s terena): čistina izgorjela, u 26/27 prizemna vatra', () => {
  const d = T.raspakuj(JSON.parse(cita('static/data/pozari_usk.json')));
  const na = (la, lo) => d.pozari.filter(p => p.g === 2026 && T.unutra(la, lo, p.prsteni));
  assert.ok(na(44.8942, 16.0669).some(p => p.iz === 3), 'plamen 24. 8. u odjelu 27');
  const a = d.pozari.filter(p => p.g === 2026 && p.iz === 0 && p.ha > 20 && p.ha < 25 && p.bb.s < 44.896 && p.bb.n > 44.892 && p.bb.w > 16.04 && p.bb.e < 16.08);
  assert.strictEqual(a.length, 1, 'ljetni požar ne smije ispasti (filter za snijeg)');
});
t('Plješevica, avgust–septembar 2026. (dojava korisnika: preko 100 ha šume): spora prizemna vatra je na karti', () => {
  const d = T.raspakuj(JSON.parse(cita('static/data/pozari_usk.json')));
  const pz = d.pozari.filter(p => p.g === 2026 && p.od > 220 && p.bb.s > 44.78 && p.bb.n < 44.86 && p.bb.w > 15.72 && p.bb.e < 15.82);
  const ha = pz.reduce((a, p) => a + p.ha, 0), su = pz.reduce((a, p) => a + p.suma, 0);
  console.log('    ', Math.round(ha), 'ha, šuma', Math.round(su), pz.map(p => p.od + ':' + p.ha + '/' + p.opc).join(' '));
  assert.ok(ha > 450 && su > 300, ha + ' / ' + su);
  assert.ok(d.pozari.some(p => p.g === 2026 && T.unutra(44.8331, 15.7497, p.prsteni)), 'odjel 34');
});
t('odjel 87 (dojava korisnika, proljeće 2026.): požar bez satelitske detekcije je na karti', () => {
  const d = T.raspakuj(JSON.parse(cita('static/data/pozari_usk.json')));
  const p = d.pozari.find(p => p.g === 2026 && T.unutra(44.8864, 16.2236, p.prsteni)); assert.ok(p && p.ha > 2.5 && p.ha < 6 && p.od > 60 && p.do <= 75, JSON.stringify(p && [p.ha, p.od, p.do, p.iz]));
  assert.strictEqual(T.datumi({ g: 2026, iz: 4, od: 67, do: 73 }), 'između 8. 3. i 14. 3. 2026.');
  d.pozari.filter(p => p.iz === 4).forEach(p => assert.ok(p.ha >= 1 && p.det === 0 && p.do <= 106));
});
t('legenda požara: ✕ je gasi do kraja (bez zaostalog dugmeta) i sloj se gasi s karte', () => {
  assert.ok(!HTML.includes('poz-leg-chip'), 'čip se nije mogao skloniti');
  assert.ok(/aria-label="Sakrij legendu" onclick="_poziLegendaUgasi\(\)"/.test(HTML));
  const f = HTML.slice(HTML.indexOf('function _tematskiUkljuceni'), HTML.indexOf("map.on('layeradd layerremove'"));
  assert.ok(f.includes("out.push('pozari')") && f.includes("a === 'pozari') _poziToggle(false)"));
});
t('fajlovi su u index.html, sw.js i APK paketu', () => {
  assert.ok(HTML.includes('static/js/pozari-povrsine.js'));
  ['sw.js', 'android/copy-assets.sh'].forEach(f => ['static/js/pozari-povrsine.js', 'static/data/pozari_usk.json'].forEach(x => assert.ok(cita(f).includes(x), f + ' ' + x)));
});
console.log('\n' + ok + ' prošlo — pozari-povrsine');

// Izbor općina (static/js/podrucje.js): zbir, pripadnost, isječak karte i povezanost sa svim sekcijama
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = path.join(__dirname, '../..'), citaj = f => fs.readFileSync(path.join(K, f), 'utf8'), json = f => JSON.parse(citaj('static/data/' + f));
const gj = json('opcine_usk.geojson');
global.fetch = async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(gj)) });
const P = require('../../static/js/podrucje.js');
(async () => {
  assert.deepStrictEqual(P.IMENA, gj.features.map(f => f.properties.ime), 'imena = granice');
  for (const [f, uzmi] of [['sume_usk.json', d => d.opcine], ['potk_usk.json', d => d.opcine], ['susa_usk.json', d => d.opcine], ['pozari_usk.json', d => d.opcine.map(ime => ({ ime }))]])
    P.IMENA.forEach(i => assert(uzmi(json(f)).some(o => o.ime === i), f + ' nema ' + i));

  assert.deepStrictEqual(P.ocisti(['Cazin', 'x', 'Bihać', 'Cazin']), ['Bihać', 'Cazin']);
  assert.deepStrictEqual(P.ocisti(P.IMENA), [], 'sve općine = cijeli kanton');
  assert.strictEqual(P.nazivOd([]), 'Cijeli kanton'); assert.strictEqual(P.nazivOd(['Bihać', 'Cazin']), 'Bihać i Cazin'); assert.strictEqual(P.nazivOd(P.IMENA.slice(0, 3)), '3 općine'); assert.strictEqual(P.nazivOd(P.IMENA.slice(0, 5)), '5 općina');

  // bez izbora sve prolazi
  assert(P.ima('Bihać') && P.unutra(0, 0) && P.dio([[0, 0]]));
  await P.granice();
  P._S.izbor = ['Bihać'];
  assert(P.unutra(44.817, 15.87) && !P.unutra(44.967, 15.943), 'Bihać da, Cazin ne');
  assert(P.dio([[44.817, 15.87], [44.818, 15.87], [44.967, 15.943]]) && !P.dio([[44.817, 15.87], [44.967, 15.943], [44.968, 15.943]]), 'poligon: većina tačaka');
  assert(P.dio([[44.817, 15.87], [44.967, 15.943], [44.968, 15.943]], true), 'put koji prolazi kroz općinu ostaje');

  // zbir svih općina mora dati kanton
  const S = json('sume_usk.json'), usk = S.opcine[S.opcine.length - 1], z = P.zbroji(S.opcine.slice(0, -1), { visina: 'suma' });
  assert(Math.abs(z.suma - usk.suma) <= usk.suma * .005 && Math.abs(z.sj[3] - usk.sj[3]) <= Math.max(3, usk.sj[3] * .02) && Math.abs(z.visina - usk.visina) < .15, JSON.stringify([z.suma, usk.suma, z.visina, usk.visina]));
  assert.deepStrictEqual(P.zbroji([{ m: { t: [1, 3] }, n: 1 }, { m: { t: [5, 7] }, n: 3 }], { m: 'n' }).m, { t: [4, 6] }, 'ponderisan prosjek u dubinu');

  // skup: jedna izabrana ⇒ nema šta birati; dvije ⇒ zbir ili pojedinačno
  let k = P.skup(S.opcine, usk, 'Cazin', { visina: 'suma' }); assert(k.jedna && k.naziv === 'Bihać' && !k.cip.length && k.idx.has(0));
  P._S.izbor = ['Bihać', 'Cazin'];
  k = P.skup(S.opcine, usk, '', { visina: 'suma' }); assert(!k.jedna && k.o.suma === S.opcine[0].suma + S.opcine.find(o => o.ime === 'Cazin').suma && k.cip.length === 3 && k.cip[0].t === 'Sve izabrane' && k.idx.size === 2);
  k = P.skup(S.opcine, usk, 'Ključ'); assert(!k.jedna, 'ranije izabrana općina van područja se ne računa');
  P._S.izbor = []; k = P.skup(S.opcine, usk, ''); assert(k.o === usk && k.idx === null && k.cip.length === 9);

  // isječak: unutra = bez isječka; dvije susjedne pokrivaju; van = ništa
  const kv = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
  assert.strictEqual(P.isjecak([kv(-100, -100, 100, 100)], [0, 0, 10, 10]), null);
  assert.strictEqual(P.isjecak([kv(-100, -100, 5, 100), kv(5, -100, 100, 100)], [0, 0, 10, 10]), null);
  assert.strictEqual(P.isjecak([kv(50, 50, 60, 60)], [0, 0, 10, 10]), 'path("M0 0Z")');
  assert(/^path\("M[-\d ]+L.*Z"\)$/.test(P.isjecak([kv(-5, -5, 5, 5)], [0, 0, 10, 10])));
  assert.strictEqual(P.povrsina, undefined); assert(P.odrezi(kv(-5, -5, 5, 5), [0, 0, 10, 10]).every(q => q[0] >= 0 && q[1] >= 0));

  // sve što moduli zovu mora postojati na window.USFOpc
  const svi = fs.readdirSync(path.join(K, 'static/js')).map(f => citaj('static/js/' + f)).concat(citaj('index.html')).join('\n');
  for (const m of new Set([...svi.matchAll(/USFOpc\.(\w+)\(/g)].map(x => x[1]))) assert.strictEqual(typeof global.USFOpc[m], 'function', 'USFOpc.' + m);

  // svaka sekcija pita USFOpc i sluša promjenu
  for (const f of ['sumarstvo', 'potkornjak', 'klima', 'pozar-opasnost', 'pozari-povrsine', 'usk-slojevi']) { const s = citaj(`static/js/${f}.js`); assert(/USFOpc/.test(s) && /usf-opcine/.test(s), f); }
  const h = citaj('index.html'); assert(h.includes("addEventListener('usf-opcine'") && h.includes('id="set-opcine"') && h.includes('USFOpc.vezi(map)'));
  assert(h.indexOf('static/js/podrucje.js') < h.indexOf('function _uskUnutar'), 'učitava se prije glavne skripte');
  for (const f of ['sw.js', 'android/copy-assets.sh']) assert(citaj(f).includes('static/js/podrucje.js'), f);
  // svaki rasterski pane koji sloj pravi mora biti u spisku za isječak
  const pan = citaj('static/js/podrucje.js').match(/PANOVI = \[([^\]]+)\]/)[1]; ['ukSastPane', 'klimaPane', 'ukVegPane', 'sumarstvoPane', 'terrainColor'].forEach(p => assert(pan.includes(p), p));
  // požar u blizini se javlja bez obzira na izbor
  assert(/const svi = USFOpc\.aktivan\(\) \? _poziGrupeBlizu\(_poziGrupisi\(_poziSvi\)/.test(h));
  // klima po općinama
  const Kl = json('klima_usk.json'), N = json('klima_niz.json');
  P.IMENA.forEach(i => { assert(N.mjesta.some(m => m.ime === i), 'niz ' + i); const o = Kl.opcine[i]; assert(o.prosjek.length === 5 && o.celija > 50 && (!o.mjesecno || o.mjesecno.length === 5), i); });
  const s = P.zbroji(Object.values(Kl.opcine), { prosjek: 'celija' }); assert(Math.abs(s.prosjek[0].t - Kl.prosjek[0].t) < .1 && Math.abs(s.prosjek[2].p - Kl.prosjek[2].p) < 12, 'zbir općina = kanton');
  console.log('✓ područje rada');
})().catch(e => { console.error(e); process.exit(1); });

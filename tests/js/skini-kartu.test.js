const assert = require('assert'), fs = require('fs'), path = require('path');
const cit = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const D = require('../../static/js/drive-karte.js'), S = require('../../static/js/skini-kartu.js');
(async () => {
  const id = 'x'.repeat(33), kljuc = await D.kljucIzPina('0000');
  const lista = [{ naziv: 'K', enc: await D.sifruj(kljuc, { fileId: id }) }];
  assert.deepStrictEqual(await S.linkovi(lista, kljuc), [{ naziv: 'K', opis: '', url: 'https://drive.google.com/file/d/' + id + '/view' }]);
  assert.deepStrictEqual(await S.linkovi(lista, await D.kljucIzPina('0001')), []);
  const zapisi = JSON.parse(cit('static/data/karta_desktop.json'));
  assert.ok(zapisi.length && zapisi.every(z => z.enc && !z.fileId && !z.url), 'samo šifrat');
  assert.ok(!cit('static/data/karta_desktop.json').includes('drive.google'));
  const H = cit('index.html');
  assert.ok(H.includes('id="kh-skini-tijelo"') && H.includes('html.desk #kh-skini { display:block'), 'samo na računaru');
  assert.ok(H.includes('static/js/skini-kartu.js') && H.includes("removeItem('usf_skini_kljuc')"));
  for (const f of ['sw.js', 'android/copy-assets.sh']) assert.ok(cit(f).includes('static/js/skini-kartu.js') && cit(f).includes('static/data/karta_desktop.json'), f);
  console.log('skini-kartu: ok');
})().catch(e => { console.error(e); process.exit(1); });

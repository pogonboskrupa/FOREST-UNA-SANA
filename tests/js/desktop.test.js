'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');

let pass = 0;
const t = (ime, fn) => { fn(); pass++; console.log('  ✔ ' + ime); };
console.log('Desktop verzija (GitHub Pages / PWA):');

t('pages.yml: isti paket kao APK (copy-assets.sh), objavljuje taj folder, build-apk.yml netaknut', () => {
  const y = R('.github/workflows/pages.yml');
  assert.ok(y.includes('branches: [codex-forest]') && y.includes('bash android/copy-assets.sh'));
  assert.ok(y.includes('path: android/app/src/main/assets') && y.includes('actions/deploy-pages@v4') && y.includes('pages: write') && y.includes('id-token: write'));
  assert.ok(y.includes('.nojekyll'));
  assert.ok(!R('.github/workflows/build-apk.yml').includes('deploy-pages'), 'APK workflow ne objavljuje Pages');
});

t('manifest: instalabilan na podputanji (vlastiti id, relativni start_url/scope), ikone i maskable', () => {
  const m = JSON.parse(R('manifest.json'));
  // id se računa od korijena adrese: './' i '/' su isti kao US-SUME, pa bi preglednik obje vidio kao jednu aplikaciju
  const id = u => new URL(u, new URL(m.start_url, 'https://pogonboskrupa.github.io/FOREST-UNA-SANA/manifest.json').origin).href;
  assert.strictEqual(id(m.id), 'https://pogonboskrupa.github.io/FOREST-UNA-SANA/'); assert.notStrictEqual(id(m.id), id('/'));
  const H0 = R('index.html'); assert.ok(H0.includes('beforeinstallprompt') && !/usf_\|tvlake_/.test(H0), 'dugme za instalaciju; kopija ne dira podatke US-SUME'); assert.strictEqual(m.start_url, './index.html'); assert.strictEqual(m.scope, './');
  assert.strictEqual(m.display, 'standalone');
  assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512') && m.icons.some(i => i.purpose === 'maskable'));
  assert.ok(!/(src|href)="\/[a-z]/.test(R('index.html')) && !/'\/static|"\/static/.test(R('sw.js')), 'nema apsolutnih putanja koje bi pukle na /FOREST-UNA-SANA/');
  assert.ok(R('index.html').includes("navigator.serviceWorker.register('./sw.js')"));
});

t('veliki ekran: zaglavlje panela i donja navigacija poravnati s već centriranim tijelom (680 px)', () => {
  const H = R('index.html'), i = H.indexOf('@media (min-width: 700px) {\n  .usf-panel .up-hdr');
  assert.ok(i > 0, 'media query postoji');
  const blok = H.slice(i, H.indexOf('\n}\n', i) + 3);
  assert.ok(blok.includes('.usf-panel .up-hdr') && blok.includes('#main-tabs') && blok.includes('calc((100% - 680px) / 2)') && !blok.includes('.up-body'), 'tijelo se ne dira (već ima width:min(680px…))');
  assert.ok(i > H.indexOf('#main-tabs {') && i > H.indexOf('.usf-panel .up-hdr {'), 'poslije osnovnih pravila (inače ih ona nadjačaju)');
  assert.ok(H.includes('.usf-panel .up-body { width:min(680px,calc(100% - 32px)); margin:0 auto; box-sizing:border-box; }'), 'postojeće centriranje tijela ostaje');
  assert.ok(H.includes('.usf-panel .up-body { flex:1; overflow-y:auto; padding:14px 14px calc(86px'), 'osnovni (mobilni) padding isti');
});

t('Drive preuzimanje: APK most ima prednost, na računaru direktan link u novom tabu', () => {
  const H = R('index.html');
  for (const [fn, most] of [['_dkPreuzmi', 'AndroidKarta.preuzmi)'], ['_dkmlPreuzmi', 'AndroidKarta.preuzmiKml)']]) {
    const f = H.slice(H.indexOf('async function ' + fn + '('), H.indexOf('\n}\n', H.indexOf('async function ' + fn + '(')));
    const iDesk = f.indexOf('_dkRacunar('), iApk = f.indexOf('AndroidKarta.' + (fn === '_dkmlPreuzmi' ? 'preuzmiKml' : 'preuzmi') + '(id');
    assert.ok(iDesk > 0 && iApk > iDesk && f.includes("typeof AndroidKarta === 'undefined' || !" + most), fn + ': desktop grana samo kad nema mosta');
  }
  const r = H.slice(H.indexOf('function _dkRacunar('), H.indexOf('async function _dkPreuzmi('));
  assert.ok(r.includes("a.target = '_blank'") && r.includes("rel = 'noopener noreferrer'") && r.includes('USFDriveKarte.urlPreuzimanja(fileId)') && !r.includes('fetch('));
});

t('desktop prikaz: automatski (≥ 1100 px + miš) ili ručno u Postavkama, paneli kao bočni stupac', () => {
  const H = R('index.html');
  const glava = H.slice(0, H.indexOf('</head>'));
  assert.ok(glava.includes("localStorage.getItem('usf_prikaz')") && glava.includes("(min-width: 1100px) and (pointer: fine)") && glava.includes("classList.add('desk')"), 'klasa prije prvog crtanja');
  assert.ok(H.includes("const _PRIKAZ_MQ = '(min-width: 1100px) and (pointer: fine)'"), 'isto pravilo u glavi i u kodu');
  ['auto', 'desktop', 'mobilni'].forEach(v => assert.ok(H.includes(`data-v="${v}" onclick="_prikazPostavi('${v}')"`), v));
  assert.ok(/html\.desk \.usf-panel, html\.desk #tragovi-panel \{ left:var\(--dn\);[^}]*width:var\(--desk-w\)/.test(H) && H.includes('html.desk #map { left:var(--dl); }') && /html\.desk :is\(#main-tabs,[^)]*\) \{ display:none/.test(H), 'navigacija, sekcija pa karta; bez telefonskih tabova');
  const D = require('../../static/js/desktop.js'), J = R('static/js/desktop.js'), mgi = { y: 5597027, x: 4972208 }, wgs = { la: 44.8877, lo: 16.2236 };
  ['5597027 4972208', 'MGI 5 Y 5597027, X 4972208', 'X 4972208 Y 5597027'].forEach(x => assert.deepStrictEqual(D.procitajKoord(x), mgi, x)); ['44.8877, 16.2236', '44,8877 16,2236', '44.8877° N 16.2236° E'].forEach(x => assert.deepStrictEqual(D.procitajKoord(x), wgs, x));
  ['12 a', '12', '68 69', 'odjel 12', ''].forEach(x => assert.strictEqual(D.procitajKoord(x), null, x + ' je pretraga odjela'));
  assert.deepStrictEqual([D.oznaka('🔒', false), D.oznaka('Uključeno', true), D.oznaka('12 tragova', false), D.oznaka('', false)], ['🔒', '●', '12', '']); assert.ok(D.jeKarta('A.MBTiles') && D.jeVektor('g.kmz') && !D.jeKarta('g.kml'));
  assert.ok(J.includes('#meni-panel .meni-grp') && H.includes('src="static/js/desktop.js"') && R('sw.js').includes('desktop.js') && R('android/copy-assets.sh').includes('desktop.js'), 'navigacija se pravi iz Menija');
  assert.ok(!/#sl-izb \.sl-v-dug button:last-child/.test(H), '„Završi izbor” ne smije biti stisnuto');
  assert.ok(/\.meni-grp \{ display:grid; grid-template-columns:1fr 1fr;/.test(H) && !H.includes('html.desk .meni-grp'), 'meni: ista mreža na telefonu i u stupcu');
  assert.ok(/e\.target\.closest\('input[^']*textarea, select, \[contenteditable\]'\)\) \{ e\.target\.blur\(\); return; \}/.test(R('static/js/nazad.js')), 'Esc u polju ne zatvara panel');
  const src = H.slice(H.indexOf("const _PRIKAZ_KEY"), H.indexOf('function _prikazUi()'));
  const ls = {}; let mq = false;
  const f = new Function('localStorage', 'matchMedia', src + '\nreturn { _prikazNacin, _prikazJeDesktop };')(
    { getItem: k => ls[k] ?? null }, () => ({ matches: mq }));
  assert.strictEqual(f._prikazNacin(), 'auto'); assert.strictEqual(f._prikazJeDesktop(), false);
  mq = true; assert.strictEqual(f._prikazJeDesktop(), true, 'auto prati ekran');
  ls.usf_prikaz = 'mobilni'; assert.strictEqual(f._prikazJeDesktop(), false, 'ručno Telefon');
  mq = false; ls.usf_prikaz = 'desktop'; assert.strictEqual(f._prikazJeDesktop(), true, 'ručno Računar');
  ls.usf_prikaz = 'x'; assert.strictEqual(f._prikazNacin(), 'auto');
});

console.log('\n' + pass + ' prošlo, 0 palo — desktop');

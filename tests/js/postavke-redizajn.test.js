'use strict';
// v5.0.4: Postavke — pločice za skok, sekcije s ikonom, korisnik (ime i prezime) na dnu
const assert = require('assert'), fs = require('fs');
const H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
const P = H.match(/<div id="postavke-panel"[\s\S]*?(?=<!-- Požari sekcija)/)[0];
assert(!/class="set-nav"/.test(P), 'chip traka zamijenjena pločicama');
const ciljevi = [...P.matchAll(/class="set-pl"[\s\S]*?<\/nav>/g)][0][0].match(/_setSkok\('([^']+)'\)/g).map(x => x.slice(10, -2));
assert(ciljevi.length === 8);
ciljevi.forEach(id => assert(P.includes(`id="${id}"`), 'cilj pločice postoji: ' + id));
// svaka harmonika ima ikonu i opis; sve ranije sekcije su ostale
['set-s-razmjera', 'set-s-ui', 'set-s-prikaz', 'set-s-trag', 'set-s-gps', 'set-s-podaci', 'set-s-karte', 'set-s-napredno'].forEach(id => {
  const m = P.match(new RegExp(`<details class="ng-card set-acc" id="${id}"[^>]*>\\s*<summary>([\\s\\S]*?)</summary>`));
  assert(m && /class="set-ik"/.test(m[1]) && /<small>/.test(m[1]), 'sekcija s ikonom i opisom: ' + id);
});
// ime i prezime: ZADNJE u tabu (poslije Naprednog), ne gore pod zaglavljem aplikacije
const iProfil = P.indexOf('id="set-profil"'), iDno = P.indexOf('id="set-korisnik-dno"'), iNapr = P.indexOf('id="set-s-napredno"'), iApp = P.indexOf('class="ng-card set-app"');
assert(iApp > 0 && iNapr > 0 && iProfil > iNapr && iDno > iProfil, 'korisnik na dnu taba');
assert(P.trimEnd().endsWith('</div>') && P.slice(iProfil).indexOf('id="set-s-') === -1, 'poslije korisnika nema sekcija');
console.log('postavke redizajn ok');

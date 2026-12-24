'use strict';
// v5.8.0: Postavke — redovi sa živim stanjem, upozorenja na vrhu, fotografije posebno, korisnik na dnu
const assert = require('assert'), fs = require('fs');
const H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
const P = H.match(/<div id="postavke-panel"[\s\S]*?(?=<!-- Požari sekcija)/)[0];
assert(!/class="set-nav"|class="set-pl"/.test(P), 'prečice koje ponavljaju sekcije su uklonjene');
const SEK = ['razmjera', 'ui', 'prikaz', 'trag', 'gps', 'podaci', 'karte', 'napredno'];
SEK.forEach(k => {
  const m = P.match(new RegExp(`<details class="set-acc" id="set-s-${k}"[^>]*>\\s*<summary>([\\s\\S]*?)</summary>`));
  assert(m && /class="set-ik"><svg/.test(m[1]) && m[1].includes(`<small id="set-sz-${k}">`), 'sekcija s ikonom i stanjem: ' + k);
  assert(new RegExp(`  s\\('${k}', `).test(H) || H.includes(` s('${k}', `), 'stanje se računa: ' + k);
});
assert.strictEqual((P.match(/<div class="set-okvir">/g) || []).length, 4); assert.strictEqual((P.match(/<div[\s>]/g) || []).length, (P.match(/<\/div>/g) || []).length, 'div-ovi zatvoreni');
const iProfil = P.indexOf('id="set-profil"'), iDno = P.indexOf('id="set-korisnik-dno"'), iNapr = P.indexOf('id="set-s-napredno"'), iApp = P.indexOf('class="set-app"');
assert(iApp > 0 && iNapr > 0 && iProfil > iNapr && iDno > iProfil, 'korisnik na dnu taba'); assert(P.slice(iProfil).indexOf('id="set-s-') === -1, 'poslije korisnika nema sekcija');
// kopija
const src = H.slice(H.indexOf('const _SET_KOPIJA_KEY'), H.indexOf("let _setZauzece = ''")), f = new Function(src + '\nreturn _setKopijaStanje;')(), S = Date.parse('2026-12-24T12:00:00Z');
assert.deepStrictEqual(f(null, 0, S), { dana: null, txt: 'Kopija još nije napravljena', upozori: false }, 'nova instalacija bez podataka ne upozorava'); assert(f(null, 3, S).upozori);
let k = f('2026-12-24T08:00:00Z', 3, S); assert(k.txt.endsWith('danas') && !k.upozori); assert(f('2026-12-23T08:00:00Z', 3, S).txt.endsWith('jučer')); k = f('2026-11-01T08:00:00Z', 3, S); assert(k.dana === 53 && k.upozori); assert(f('smeće', 1, S).dana === null);
const bez = new Function('return ' + H.match(/const _SET_BACKUP_BEZ = (\/.*\/);/)[1])(); ['usf_poz_fwi', 'usf_tlo_klima_44.8', 'usf_wb_meta', 'usf_kopija_zadnja'].forEach(x => assert(bez.test(x), x)); ['usf_tacke', 'usf_sjekacke', 'usf_primka', 'usf_inventura', 'usf_kml_layers', 'usf_wb', 'usf_tragovi', 'usf_korisnik'].forEach(x => assert(!bez.test(x), 'mora u kopiju: ' + x));
assert(P.includes('Fotografije s tačaka') && P.includes('USFTacke.izvozKmz()'));
console.log('postavke redizajn ok');

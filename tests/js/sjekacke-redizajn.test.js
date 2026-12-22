'use strict';
// v5.0.6: Sjekačke linije — redizajn: radnje se prelamaju (ništa van ekrana), zaglavlje s napretkom, sklopive sekcije, filter linija
const assert = require('assert'), fs = require('fs');
const S = fs.readFileSync(__dirname + '/../../static/js/sjekacke.js', 'utf8'), H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
// radnje: mreža 2 kolone umjesto reda od 6–8 dugmadi bez prelamanja; tekstualno dugme „opasno” više nije 48 px
assert(/\.sl-akc-mreza \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/.test(H));
assert(/\.sl-dug \{ flex-wrap: wrap; \}/.test(H) && /\.sl-dug button\.opasno \{ flex: 0 0 auto; min-width: 48px; padding: 0 14px; \}/.test(H));
for (const a of ['slika-sac', '3d', 'kml', 'vid', 'linije-brisi', 'brisi', 'kml-gotove', 'vrati']) assert(S.includes(`tipka('${a}'`), 'radnja ' + a);
assert(!/<div class="sl-dug">\$\{brojIzbrisanih/.test(S), 'stari red dugmadi je uklonjen');
// opasne radnje su zasebno, na dnu, iza sekcija
assert(S.indexOf('sl-akc-dno') > S.indexOf('data-det="ter:') && S.indexOf('class="sl-akc">') < S.indexOf('data-det="lin:'), 'brze radnje iznad liste, opasne na dnu');
// zaglavlje: traka napretka i brojke po statusu; sekcije sa stanjem otvorenosti
assert(/class="sl-traka"/.test(S) && /class="sl-brojke"/.test(S) && /class="sl-pct"/.test(S));
assert(/const jeOtv = \(k, def\)/.test(S) && /data-det="par:\$\{p\.id\}"/.test(S) && /data-det="ter:\$\{p\.id\}"/.test(S) && /jeOtv\('lin:' \+ p\.id, true\)/.test(S));
// filter linija ne mijenja plan
assert(/'3d', 'lf'\]\.includes\(a\)\) planIzmjena\(p\)/.test(S) && /if \(a === 'lf'\) \{ filtL\[p\.id\] = el\.dataset\.v; render\(\); return; \}/.test(S));
// novi projekat: sklopiva kartica, prazno stanje
assert(/<details class="sl-nov" id="sl-nov" open>/.test(H) && /izaberiNaKarti/.test(H) && !/id="sl-izvor"/.test(H) && /id="sl-status"/.test(H) && /class="sl-prazno"/.test(S));
console.log('sjekacke redizajn ok');

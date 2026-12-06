const fs = require('fs'), assert = require('assert');
const H = fs.readFileSync('index.html', 'utf8');
assert(!H.includes('id="kh-pregled"') && H.includes('class="kh-sek') && H.includes('id="kh-offline-kartica"') && H.includes('id="kh-server"') && H.includes('id="kh-b-kml"'));
const f = H.slice(H.indexOf('function _khStat() {'), H.indexOf('function _khKmlTrazi()'));
console.log('karte-pregled ok');

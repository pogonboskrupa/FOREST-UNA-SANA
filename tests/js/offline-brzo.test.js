'use strict';
// v5.0.2: offline karta na računaru — pločice jednom u IndexedDB, poslije bez čitanja cijelog fajla
const assert = require('assert'), fs = require('fs');
const H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
assert(/const _IdbTileLayer = L\.GridLayer\.extend/.test(H), 'sloj iz IndexedDB pločica');
assert(/if \(!st\.step\(\)\) \{ kraj = true; break; \}/.test(H), 'sql.js step() ne smije krenuti ispočetka');
assert(/_sqlTmsY\(z, y\)/.test(H) && /sema\.inv \? 17 - zz : zz/.test(H), 'MBTiles TMS i BigPlanet z u XYZ ključ');
assert(/rec\.plocice = n; rec\.blob = null;/.test(H), 'sirovi fajl se briše tek poslije uspješne pripreme');
assert(/if \(rec\.plocice\) _sqlmapAddIdbLayer\(rec/.test(H), 'pokretanje bez sql.js za pripremljenu kartu');
assert(/await _sqlIdbDelete\(r\.name\); try \{ await _plObrisi\(r\.name\); \}/.test(H), 'brisanje karte briše i pločice');
assert(/_plPretvori\(name, db, meta\);/.test(H));
console.log('offline brzo ok');
// v5.0.3: velike karte (> 150 MB) na računaru kroz USFSqliteStream — bez učitavanja fajla u RAM
{
  const I = fs.readFileSync(__dirname + '/../../index.html', 'utf8'), W = fs.readFileSync(__dirname + '/../../sw.js', 'utf8'), C = fs.readFileSync(__dirname + '/../../android/copy-assets.sh', 'utf8');
  assert(/<script src="static\/js\/sqlite-stream\.js"><\/script>/.test(I) && /sqlite-stream\.js/.test(W) && /sqlite-stream\.js/.test(C), 'skripta registrovana (index, sw, copy-assets)');
  assert(/!_nativeSqlmapAvailable\(\) && window\.USFSqliteStream && file\.size > _PL_STREAM_OD/.test(I), 'stream samo bez Android mosta i za velike fajlove');
  assert(/if \(!e\.nepodrzano\) throw e;/.test(I) && /1\.4 \* 1073741824/.test(I), 'nepodržan format: sql.js samo do 1,4 GB');
  assert(/this\.options\.inv \? 17 - coords\.z : coords\.z/.test(I) && /inv: !!meta\.inv/.test(I), 'BigPlanet zoom u sloju');
  assert(/beforeunload/.test(I) && /_plUvoz\+\+/.test(I) && /await _plObrisi\(name\); \} catch\(_\) \{\} throw e;/.test(I), 'zaštita zatvaranja i čišćenje pri grešci');
}
console.log('offline brzo (stream) ok');

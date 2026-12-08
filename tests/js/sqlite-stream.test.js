'use strict';
// v5.0.3: čitač SQLite fajla bez učitavanja u RAM — poređenje s pravim SQLite fajlovima (Python sqlite3)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const S = require('../../static/js/sqlite-stream.js');
const py = spawnSync('python3', ['-c', 'import sqlite3']);
if (py.status !== 0) { console.log('sqlite-stream: preskočeno (nema python3 sqlite3)'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sqs-'));

// pomoćni File: slice().arrayBuffer() kao u pregledniku; broji pročitane bajtove
function File(p) {
  const buf = fs.readFileSync(p), f = { size: buf.length, ime: 'x', citano: 0, slice(a, b) { return { arrayBuffer: async () => { f.citano += b - a; return buf.buffer.slice(buf.byteOffset + a, buf.byteOffset + b); } }; } };
  return f;
}
function napravi(ime, kod) {
  const p = path.join(dir, ime);
  execFileSync('python3', ['-c', 'import sqlite3, os, random, json, sys\nrandom.seed(7)\np=sys.argv[1]\n' + kod, p]);
  return p;
}
const ocekivano = p => JSON.parse(execFileSync('python3', ['-c', `
import sqlite3, sys, json
c = sqlite3.connect(sys.argv[1]); t = sys.argv[2]
rows = {}
if t == 'mb':
    for z, x, y, d in c.execute('select zoom_level, tile_column, tile_row, tile_data from tiles'): rows[f'{z}/{x}/{y}'] = d.hex()
else:
    for z, x, y, d in c.execute('select z, x, y, image from tiles'): rows[f'{z}/{x}/{y}'] = d.hex()
print(json.dumps(rows))`, p, p.includes('mb') ? 'mb' : 'sq'], { maxBuffer: 1 << 29 }).toString());
const hexOf = b => Buffer.from(b).toString('hex');

(async () => {
  // 1) MBTiles, strana 4096: 3000 pločica različitih veličina (i preko 1 overflow stranice) ⇒ interior + overflow
  for (const ps of [1024, 4096, 65536]) {
    const p = napravi(`mb-${ps}.mbtiles`, `
c=sqlite3.connect(p); c.execute('pragma page_size=${ps}')
c.execute('create table metadata (name text, value text)'); c.execute('create table tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob)')
c.execute('create unique index tile_index on tiles (zoom_level, tile_column, tile_row)')
c.executemany('insert into metadata values (?,?)', [('format','png'),('minzoom','10'),('maxzoom','12'),('bounds','16.0,44.7,16.3,44.9')])
n=0
for z in (10,11,12):
    for x in range(40):
        for y in range(25):
            c.execute('insert into tiles values (?,?,?,?)', (z,x,y, bytes(random.getrandbits(8) for _ in range(random.choice([50,900,5000,20000]))))); n+=1
c.commit()`);
    const f = File(p), s = await S.otvori(f), ocek = ocekivano(p), videno = {};
    assert.strictEqual(s.sema.tip, 'mbtiles'); assert.strictEqual(s.metadata.format, 'png');
    let zadnji = 0;
    await s.plocice(async (z, x, y, b, ud) => { videno[`${z}/${x}/${y}`] = hexOf(b); assert(ud >= zadnji - 1e-9 && ud <= 1); zadnji = ud; });
    assert.deepStrictEqual(videno, ocek, 'sve pločice identične, ps=' + ps);
    const k = s.zakljuci(); assert.strictEqual(k.meta.minzoom, '10'); assert.strictEqual(k.meta.bounds, '16.0,44.7,16.3,44.9'); assert.strictEqual(k.meta.inv, false); assert(k.pregled.length > 0);
    assert(f.citano < f.size * 2.5, 'fajl se čita sekvencijalno u blokovima');
  }
  console.log('sqlite-stream: MBTiles (1024/4096/65536) ok');

  // 2) .sqlitedb (RMaps/Locus): z = 17 − zoom, tabela tiles(x,y,z,s,image) + info; bounds se računaju
  const q = napravi('sq-bp.sqlitedb', `
c=sqlite3.connect(p)
c.execute('create table tiles (x int, y int, z int, s int, image blob, primary key (x,y,z,s))'); c.execute('create table info (maxzoom int, minzoom int, tilenumbering text)')
c.execute("insert into info values (17-14, 17-10, 'BigPlanet')")
for rz, nx in ((7,2),(5,8),(3,32)):
    for x in range(nx):
        for y in range(nx): c.execute('insert into tiles values (?,?,?,0,?)', (x+1000,y+700,rz,bytes(random.getrandbits(8) for _ in range(random.choice([300,3000,9000])))))
c.commit()`);
  {
    const s = await S.otvori(File(q)), ocek = ocekivano(q), videno = {};
    assert.strictEqual(s.sema.tip, 'sqlitedb');
    await s.plocice(async (z, x, y, b) => { videno[`${z}/${x}/${y}`] = hexOf(b); });
    assert.deepStrictEqual(videno, ocek);
    const k = s.zakljuci();
    assert.strictEqual(k.meta.inv, true); assert.strictEqual(k.meta.minzoom, '10'); assert.strictEqual(k.meta.maxzoom, '14');
    assert.strictEqual(k.meta.bounds.split(',').length, 4);
    console.log('sqlite-stream: .sqlitedb (BigPlanet 17 − z) ok');
  }

  // 3) INTEGER PRIMARY KEY alias i nepodržani formati
  const w = napravi('mb-without.mbtiles', `
c=sqlite3.connect(p); c.execute('create table tiles (zoom_level int, tile_column int, tile_row int, tile_data blob, primary key (zoom_level,tile_column,tile_row)) without rowid')
c.execute('insert into tiles values (1,0,0,x\\'00\\')'); c.commit()`);
  await assert.rejects(S.otvori(File(w)), e => e.nepodrzano || /Nema tabele/.test(e.message));
  const v = napravi('mb-view.mbtiles', `
c=sqlite3.connect(p); c.execute('create table map (zoom_level int, tile_column int, tile_row int, tile_id text)'); c.execute('create table images (tile_id text, tile_data blob)')
c.execute('create view tiles as select m.zoom_level as zoom_level, m.tile_column as tile_column, m.tile_row as tile_row, i.tile_data as tile_data from map m join images i on i.tile_id = m.tile_id'); c.commit()`);
  await assert.rejects(S.otvori(File(v)), e => e.nepodrzano === true);
  await assert.rejects(S.otvori({ size: 10, slice: () => ({ arrayBuffer: async () => new ArrayBuffer(10) }) }), /Nije SQLite/);
  // kolone(): citati, ograničenja, alias
  const k = S.kolone('CREATE TABLE "t" (id INTEGER PRIMARY KEY, "zoom level" int, `x` int, [y] int, tile_data BLOB, PRIMARY KEY (x, y), UNIQUE(x))');
  assert.deepStrictEqual(k.map(c => c.ime), ['id', 'zoom level', 'x', 'y', 'tile_data']); assert.strictEqual(k[0].alias, true);
  assert.deepStrictEqual(S.varint(new Uint8Array([0x81, 0x00]), 0), [128, 2]);
  console.log('sqlite-stream ok');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1); });

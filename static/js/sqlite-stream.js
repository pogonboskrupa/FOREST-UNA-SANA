'use strict';
// Čitač SQLite fajla (MBTiles / .sqlitedb) BEZ učitavanja fajla u memoriju: stranice se čitaju u blokovima od ~2 MB preko
// File.slice(), B-stablo tabele se obilazi redom, a pločice se predaju pozivaocu (koji ih odmah upisuje u IndexedDB).
// Zato radi i za karte od više GB (sql.js traži cijeli fajl u RAM-u, a to je na računaru ~1,5 GB granica).
// Podržano: rowid tabele (tiles / z-x-y-image), UTF-8, overflow stranice. Nije podržano: WITHOUT ROWID, UTF-16,
// MBTiles s `tiles` kao POGLEDOM nad map/images (greška s `nepodrzano = true` ⇒ pozivalac pada na sql.js).
(function (root) {
  const TD = new TextDecoder('utf-8');
  const u16 = (b, o) => (b[o] << 8) | b[o + 1];
  const u32 = (b, o) => b[o] * 16777216 + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const nepod = poruka => Object.assign(new Error(poruka), { nepodrzano: true });

  // SQLite varint (1–9 bajtova) → [vrijednost, dužina]
  function varint(b, o) {
    let v = 0;
    for (let i = 0; i < 8; i++) { const c = b[o + i]; v = v * 128 + (c & 127); if (!(c & 128)) return [v, i + 1]; }
    return [v * 256 + b[o + 8], 9];
  }

  // Zapis (record) iz payload-a: niz vrijednosti; blob se KOPIRA (view bi u IndexedDB povukao cijeli blok).
  function zapis(p, alias, rowid) {
    const [hs, l0] = varint(p, 0), tipovi = [];
    let o = l0;
    while (o < hs) { const [t, l] = varint(p, o); tipovi.push(t); o += l; }
    let d = hs;
    const out = [], dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
    for (const t of tipovi) {
      let v = null;
      if (t >= 1 && t <= 6) {
        const n = [0, 1, 2, 3, 4, 6, 8][t];
        if (n === 8) v = Number(dv.getBigInt64(d));
        else { v = 0; for (let i = 0; i < n; i++) v = v * 256 + p[d + i]; if (p[d] & 128) v -= 2 ** (8 * n); }
        d += n;
      } else if (t === 7) { v = dv.getFloat64(d); d += 8; }
      else if (t === 8) v = 0;
      else if (t === 9) v = 1;
      else if (t >= 12 && t % 2 === 0) { const n = (t - 12) / 2; v = p.slice(d, d + n); d += n; }
      else if (t >= 13) { const n = (t - 13) / 2; v = TD.decode(p.subarray(d, d + n)); d += n; }
      out.push(v);
    }
    if (alias >= 0 && out[alias] === null) out[alias] = rowid;
    return out;
  }

  // Nazivi kolona iz CREATE TABLE (prve riječi definicija, bez ograničenja); alias = INTEGER PRIMARY KEY (vrijednost je rowid)
  function kolone(sql) {
    if (!sql) return [];
    const a = sql.indexOf('('), b = sql.lastIndexOf(')');
    if (a < 0 || b < a) return [];
    const dijelovi = []; let cur = '', dub = 0, q = null;
    for (const ch of sql.slice(a + 1, b)) {
      if (q) { cur += ch; if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { q = ch; cur += ch; continue; }
      if (ch === '[') { q = ']'; cur += ch; continue; }
      if (ch === '(') dub++; else if (ch === ')') dub--;
      if (ch === ',' && dub === 0) { dijelovi.push(cur); cur = ''; } else cur += ch;
    }
    if (cur.trim()) dijelovi.push(cur);
    const out = [];
    for (const d of dijelovi) {
      const t = d.trim();
      if (/^(primary|unique|foreign|check|constraint)\b/i.test(t)) continue;
      const m = t.match(/^(?:"((?:[^"]|"")+)"|`([^`]+)`|\[([^\]]+)\]|'([^']+)'|([^\s,]+))/);
      if (!m) continue;
      out.push({ ime: String(m[1] || m[2] || m[3] || m[4] || m[5]).replace(/""/g, '"').toLowerCase(), alias: /\binteger\s+primary\s+key\b/i.test(t) });
    }
    return out;
  }

  function Citac(file, ps, usable) {
    const blok = Math.max(ps, Math.floor(2 * 1048576 / ps) * ps), kes = new Map();
    async function blokBr(i) {
      let b = kes.get(i);
      if (b) { kes.delete(i); kes.set(i, b); return b; }
      const a = i * blok;
      b = new Uint8Array(await file.slice(a, Math.min(file.size, a + blok)).arrayBuffer());
      kes.set(i, b);
      if (kes.size > 24) kes.delete(kes.keys().next().value);
      return b;
    }
    async function stranica(n) {
      const off = (n - 1) * ps, i = Math.floor(off / blok), b = await blokBr(i), r = off - i * blok;
      if (n < 1 || r + ps > b.length) throw new Error('Fajl je skraćen ili oštećen (stranica ' + n + ')');
      return b.subarray(r, r + ps);
    }
    // ćelija lista tabele: payload (sa overflow stranicama) + rowid
    async function celija(pg, off) {
      const [P, l1] = varint(pg, off), [rowid, l2] = varint(pg, off + l1), p = off + l1 + l2, X = usable - 35;
      if (P <= X) return { rowid, payload: pg.subarray(p, p + P) };
      const M = Math.floor((usable - 12) * 32 / 255) - 23, K = M + ((P - M) % (usable - 4)), lokalno = K <= X ? K : M;
      const out = new Uint8Array(P); out.set(pg.subarray(p, p + lokalno), 0);
      let imam = lokalno, sljedeca = u32(pg, p + lokalno);
      while (imam < P && sljedeca) {
        const o = await stranica(sljedeca), uzmi = Math.min(P - imam, usable - 4);
        out.set(o.subarray(4, 4 + uzmi), imam); imam += uzmi; sljedeca = u32(o, 0);
      }
      return { rowid, payload: out };
    }
    // obilazak B-stabla tabele redom po rowid-u
    async function* tabela(root, dubina = 0) {
      if (dubina > 40) throw new Error('B-stablo je preduboko (oštećen fajl)');
      const pg = await stranica(root), h = root === 1 ? 100 : 0, tip = pg[h], n = u16(pg, h + 3);
      if (tip === 0x0D) {
        for (let i = 0; i < n; i++) { const c = await celija(pg, u16(pg, h + 8 + 2 * i)); c.strana = root; yield c; }
      } else if (tip === 0x05) {
        const desno = u32(pg, h + 8), djeca = [];
        for (let i = 0; i < n; i++) djeca.push(u32(pg, u16(pg, h + 12 + 2 * i)));
        djeca.push(desno);
        for (const d of djeca) yield* tabela(d, dubina + 1);
      } else throw nepod('Tabela nije rowid B-stablo (WITHOUT ROWID?)');
    }
    return { tabela, stranica };
  }

  async function otvori(file) {
    const h = new Uint8Array(await file.slice(0, 100).arrayBuffer());
    if (h.length < 100 || String.fromCharCode(...h.subarray(0, 15)) !== 'SQLite format 3') throw new Error('Nije SQLite fajl');
    let ps = u16(h, 16); if (ps === 1) ps = 65536;
    const usable = ps - h[20];
    if (u32(h, 56) !== 1) throw nepod('Kodiranje teksta nije UTF-8');
    const brStr = Math.floor(file.size / ps), citac = Citac(file, ps, usable);

    const master = [];
    for await (const c of citac.tabela(1)) { const r = zapis(c.payload, -1, c.rowid); master.push({ tip: r[0], ime: r[1], root: r[3], sql: r[4] }); }
    const tabeleSve = master.filter(m => m.tip === 'table' && !/^sqlite_/i.test(m.ime));
    let sema = null;
    for (const t of tabeleSve) {
      const k = kolone(t.sql), imena = k.map(x => x.ime), alias = k.findIndex(x => x.alias);
      if (/without\s+rowid/i.test(t.sql || '')) continue;
      if (['zoom_level', 'tile_column', 'tile_row', 'tile_data'].every(c => imena.includes(c)))
        { sema = { tip: 'mbtiles', tabela: t.ime, root: t.root, alias, iz: imena.indexOf('zoom_level'), ix: imena.indexOf('tile_column'), iy: imena.indexOf('tile_row'), ib: imena.indexOf('tile_data') }; break; }
      const slika = ['image', 'tile_data', 'data', 'tile', 'blob'].find(c => imena.includes(c));
      if (slika && ['x', 'y', 'z'].every(c => imena.includes(c)))
        { sema = { tip: 'sqlitedb', tabela: t.ime, root: t.root, alias, iz: imena.indexOf('z'), ix: imena.indexOf('x'), iy: imena.indexOf('y'), ib: imena.indexOf(slika) }; break; }
    }
    if (!sema) {
      if (master.some(m => m.tip === 'view' && /^tiles$/i.test(m.ime))) throw nepod('MBTiles s pogledom nad map/images');
      throw nepod('Nema tabele pločica');
    }

    // mala tabela (metadata, info) → niz redova
    async function malaTabela(ime) {
      const t = tabeleSve.find(x => x.ime.toLowerCase() === ime); if (!t) return null;
      const k = kolone(t.sql).map(x => x.ime), alias = kolone(t.sql).findIndex(x => x.alias), redovi = [];
      for await (const c of citac.tabela(t.root)) { const r = zapis(c.payload, alias, c.rowid), o = {}; k.forEach((n, i) => { o[n] = r[i]; }); redovi.push(o); }
      return redovi;
    }
    const meta = {};
    try { (await malaTabela('metadata') || []).forEach(r => { if (r.name != null) meta[r.name] = r.value == null ? '' : String(r.value); }); } catch (e) {}
    let numeracija = null;
    try { const inf = await malaTabela('info'); if (inf && inf[0] && inf[0].tilenumbering != null) numeracija = String(inf[0].tilenumbering); } catch (e) {}

    const stat = { broj: {}, x0: {}, x1: {}, y0: {}, y1: {}, prvi: {}, ukupno: 0 };
    // cb(z, x, y, bytes, udio 0–1); z/y su SIROVI iz fajla (MBTiles: TMS y; .sqlitedb: z možda 17 − zoom)
    async function plocice(cb) {
      for await (const c of citac.tabela(sema.root)) {
        const r = zapis(c.payload, sema.alias, c.rowid), z = r[sema.iz], x = r[sema.ix], y = r[sema.iy], b = r[sema.ib];
        if (!(b instanceof Uint8Array) || !b.length || !Number.isFinite(z)) continue;
        stat.broj[z] = (stat.broj[z] || 0) + 1; stat.ukupno++;
        if (stat.x0[z] === undefined || x < stat.x0[z]) stat.x0[z] = x; if (stat.x1[z] === undefined || x > stat.x1[z]) stat.x1[z] = x;
        if (stat.y0[z] === undefined || y < stat.y0[z]) stat.y0[z] = y; if (stat.y1[z] === undefined || y > stat.y1[z]) stat.y1[z] = y;
        if (!stat.prvi[z]) stat.prvi[z] = b;
        await cb(z, x, y, b, Math.min(1, c.strana / brStr));
      }
    }
    const lon = (x, n) => x / n * 360 - 180, lat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
    // poslije obilaska: stvarni zoom, orijentacija, granice i pločica za pregled
    function zakljuci() {
      const zs = Object.keys(stat.broj).map(Number).sort((a, b) => a - b);
      if (!zs.length) throw new Error('Karta nema nijednu pločicu');
      const zMin = zs[0], zMax = zs[zs.length - 1];
      let inv = false;
      if (sema.tip === 'sqlitedb' && zMin >= 0 && zMax <= 17) {
        const cMin = stat.broj[zMin], cMax = stat.broj[zMax];
        inv = (zMin !== zMax && cMin !== cMax) ? cMin > cMax : (!numeracija || !numeracija.trim() || /^bigplanet$/i.test(numeracija.trim()));
      }
      const real = z => inv ? 17 - z : z;
      const minzoom = Math.min(real(zMin), real(zMax)), maxzoom = Math.max(real(zMin), real(zMax));
      const zNaj = inv ? zMax : zMin, zr = real(zNaj), n = 2 ** zr;
      let bounds = meta.bounds || '';
      if (!bounds) {
        // y u XYZ: MBTiles je TMS
        const ya = sema.tip === 'mbtiles' ? n - 1 - stat.y1[zNaj] : stat.y0[zNaj], yb = sema.tip === 'mbtiles' ? n - 1 - stat.y0[zNaj] : stat.y1[zNaj];
        bounds = [lon(stat.x0[zNaj], n), lat(yb + 1, n), lon(stat.x1[zNaj] + 1, n), lat(ya, n)].map(v => v.toFixed(6)).join(',');
      }
      return {
        meta: { format: meta.format || '', minzoom: String(meta.minzoom != null && meta.minzoom !== '' ? meta.minzoom : minzoom), maxzoom: String(meta.maxzoom != null && meta.maxzoom !== '' ? meta.maxzoom : maxzoom), bounds, inv },
        pregled: stat.prvi[zNaj] || stat.prvi[zMin]
      };
    }
    return { sema, metadata: meta, stat, brStranica: brStr, plocice, zakljuci };
  }

  root.USFSqliteStream = { otvori, varint, zapis, kolone };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.USFSqliteStream;
})(typeof window !== 'undefined' ? window : globalThis);

// Visina krošnje (Meta CHMv2, 95. percentil, 10 m → 19,1 m mercator ≈ 13,7 m na terenu) i udio četinara (zimski
// Sentinel-2 NDVI) za Unsko-sanski kanton. Fajlovi su u static/data (APK), pa rade bez interneta; prave ih
// tools/visina_priprema.py i tools/cetinari_priprema.py. Oba rastera su EPSG:3857 na ISTOJ mreži (piksel = z13),
// pa pločice idu direktno po pikselima, bez reprojekcije. Vrijednost 255 = nema podatka / van kantona.
(function (root) {
  'use strict';
  const O = 20037508.342789244, NEMA = 255, B = 256;
  const FAJL = { visina: 'static/data/visina_usk.tif', cet: 'static/data/cetinari_usk.tif', trend: 'static/data/trend_usk.tif', susa: 'static/data/susa_usk.tif', susab: 'static/data/susab_usk.tif', sjece: 'static/data/sjece_usk.tif', potk: 'static/data/potk_usk.tif' };
  const SUMA_OD = 5; // m — niže od ovoga se ne računa kao sastojina
  const VISINE = [ // od, do (m, do nije uključeno)
    { od: 2, do: 5, boja: [254, 240, 138], naziv: '2–5 m', opis: 'podmladak, šikara' },
    { od: 5, do: 10, boja: [190, 227, 120], naziv: '5–10 m', opis: 'mlada šuma' },
    { od: 10, do: 15, boja: [110, 195, 95], naziv: '10–15 m', opis: '' },
    { od: 15, do: 20, boja: [40, 150, 80], naziv: '15–20 m', opis: '' },
    { od: 20, do: 25, boja: [10, 105, 85], naziv: '20–25 m', opis: '' },
    { od: 25, do: 255, boja: [30, 58, 138], naziv: '≥ 25 m', opis: 'visoka sastojina' }
  ];
  const TIPOVI = [ // udio četinara u %
    { od: 0, do: 30, boja: [217, 160, 60], naziv: 'Lišćari', opis: 'četinara < 30 %' },
    { od: 30, do: 70, boja: [45, 170, 165], naziv: 'Mješovito', opis: '30–70 %' },
    { od: 70, do: 101, boja: [22, 78, 50], naziv: 'Četinari', opis: '≥ 70 %' }
  ];
  // Promjena NDMI prema šumama istog tipa (zadnja 2 ljeta − početak niza), kod = (Δ + 0,5)·200 (tools/historija_spoji.py)
  const TREND = [
    { od: 0, do: 70, boja: [165, 0, 38], naziv: 'Jak pad', opis: 'sječa, vjetroizvala, sušenje' },
    { od: 70, do: 86, boja: [244, 109, 67], naziv: 'Izražen pad', opis: 'sušenje, prorjeda' },
    { od: 86, do: 93, boja: [254, 217, 118], naziv: 'Blag pad', opis: 'pratiti' },
    { od: 93, do: 107, boja: [148, 163, 150], naziv: 'Bez bitne promjene', opis: '' },
    { od: 107, do: 120, boja: [120, 198, 121], naziv: 'Rast', opis: 'oporavak, sklapanje sklopa' },
    { od: 120, do: 255, boja: [0, 104, 55], naziv: 'Jak rast', opis: 'obnova na sječini' }
  ];
  // Manjak vode u sušnoj vegetaciji (mm), kod = mm / 2,5 (tools/susni_stres.py); isti pragovi danas i 2041–2070
  const SUSA_MM = 2.5, SUSA = [
    { od: 0, do: 50, boja: [70, 130, 180], naziv: 'Nizak', opis: 'manjak < 125 mm' },
    { od: 50, do: 100, boja: [250, 220, 130], naziv: 'Umjeren', opis: '125–250 mm' },
    { od: 100, do: 150, boja: [240, 130, 50], naziv: 'Visok', opis: '250–375 mm' },
    { od: 150, do: 255, boja: [165, 15, 35], naziv: 'Vrlo visok', opis: '≥ 375 mm' }
  ];
  const klasaSuse = mm => mm == null ? -1 : SUSA.findIndex(k => mm >= k.od * SUSA_MM && mm < (k.do === 255 ? Infinity : k.do * SUSA_MM));
  // Otvorena krošnja po godini, kod = godina − 2017 (tools/sjece); svijetlo = starije, tamno = novije
  const SJECE = [[254, 240, 160], [254, 217, 118], [254, 178, 76], [253, 141, 60], [252, 90, 50], [227, 30, 40], [235, 20, 120], [225, 50, 205], [165, 70, 255]]
    .map((boja, i) => ({ od: i + 1, do: i + 2, boja, naziv: String(2018 + i), opis: '' }));
  // Pad vlage krošnje u zrelim četinarima 2025–2026 (tools/potkornjak), isti pragovi u iz.py
  const POTK = [{ od: 1, do: 2, boja: [250, 204, 21], naziv: 'Blag pad', opis: 'pratiti' }, { od: 2, do: 3, boja: [251, 146, 60], naziv: 'Izražen pad', opis: 'obići' }, { od: 3, do: 4, boja: [239, 68, 68], naziv: 'Jak pad', opis: 'obići prvo' }];
  const LISTE = { visina: VISINE, cet: TIPOVI, trend: TREND, susa: SUSA, susab: SUSA, sjece: SJECE, potk: POTK };
  const klasa = (lista, v) => v === NEMA || !(v >= 0) ? -1 : lista.findIndex(k => v >= k.od && v < k.do);

  // ── Geometrija mreže (čiste funkcije, test sastojina.test.js) ─────────
  const mx = lng => lng * O / 180;
  const my = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * O / Math.PI;
  const piksel = (g, lat, lng) => [(mx(lng) - g.ox) / g.res, (g.oy - my(lat)) / g.res];
  // Pikseli čiji je CENTAR u poligonu (scanline, par/nepar pa rupe rade) → fn(x, y). prsteni: [[[lat, lng], …], …]
  function pikseliPoligona(g, prsteni, fn) {
    const P = prsteni.map(r => r.map(([la, lo]) => piksel(g, la, lo)));
    let y0 = Infinity, y1 = -Infinity;
    P.forEach(r => r.forEach(q => { if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }));
    for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y <= Math.min(g.H - 1, Math.floor(y1 - 0.5)); y++) {
      const c = y + 0.5, xs = [];
      P.forEach(r => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > c) !== (b[1] > c)) xs.push(a[0] + (c - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } });
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(g.W - 1, Math.ceil(xs[k + 1] - 0.5) - 1); x++) fn(x, y);
    }
  }
  // Zbir po odsjeku iz parova {v: visina, c: % četinara}; prosjek visine i četinara samo za piksele ≥ 5 m
  function zbir(parovi) {
    const kl = VISINE.map(() => 0); let n = 0, ima = 0, suma = 0, zv = 0, nc = 0, zc = 0, niza = 0;
    for (const { v, c } of parovi) {
      n++; if (v === NEMA) continue; ima++;
      const k = klasa(VISINE, v); if (k < 0) niza++; else kl[k]++;
      if (v >= SUMA_OD) { suma++; zv += v; if (c !== NEMA) { nc++; zc += c; } }
    }
    if (!ima) return null;
    const cet = nc ? zc / nc : null;
    return { n, pokriveno: ima / n, suma: suma / ima, bez: niza / ima, visina: suma ? zv / suma : null, klase: kl.map(x => x / ima), cet, tip: cet == null ? null : TIPOVI[klasa(TIPOVI, cet)].naziv, premalo: suma < 8 };
  }
  if (typeof module !== 'undefined') module.exports = { SJECE, VISINE, TIPOVI, TREND, SUSA, SUSA_MM, klasaSuse, klasa, piksel, pikseliPoligona, zbir, my, mx };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ── Čitanje: cijeli fajl u memoriji (komprimovan), blokovi 256×256 po potrebi ──
  const izvori = {}, spremno = {}; // spremno = nivoi čim se učitaju (za odmah)
  function ucitaj(k) {
    if (izvori[k]) return izvori[k];
    const p = izvori[k] = (async () => {
      const G = await root.USFDeadtrees.ucitajLib(), r = await fetch(FAJL[k]);
      if (!r.ok) throw new Error('nema podataka (' + r.status + ')');
      const t = await G.fromArrayBuffer(await r.arrayBuffer()), n = await t.getImageCount(), nivoi = [];
      const i0 = await t.getImage(0), [ox, oy] = i0.getOrigin(), res = i0.getResolution()[0], W0 = i0.getWidth();
      for (let i = 0; i < n; i++) { const im = await t.getImage(i); nivoi.push({ im, ox, oy, res: res * W0 / im.getWidth(), W: im.getWidth(), H: im.getHeight(), kes: new Map() }); }
      return nivoi;
    })();
    p.then(n => { spremno[k] = n; }, () => { delete izvori[k]; });
    return p;
  }
  function blok(g, bx, by) {
    if (bx < 0 || by < 0 || bx * B >= g.W || by * B >= g.H) return Promise.resolve(null);
    const kl = bx + ',' + by; let p = g.kes.get(kl);
    if (p) { g.kes.delete(kl); g.kes.set(kl, p); return p; }
    const w = Math.min(B, g.W - bx * B), h = Math.min(B, g.H - by * B);
    p = g.im.readRasters({ window: [bx * B, by * B, bx * B + w, by * B + h], samples: [0], interleave: false }).then(r => (p.val = { d: r[0], w, h }));
    p.catch(() => g.kes.delete(kl));
    g.kes.set(kl, p); if (g.kes.size > 96) g.kes.delete(g.kes.keys().next().value); // ≤ ~6 MB po nivou
    return p;
  }
  async function prozor(g, x0, y0, x1, y1) { // [x0, x1) × [y0, y1) → vrijednost(x, y)
    const m = new Map(), z = [];
    for (let by = Math.floor(y0 / B); by * B < y1; by++) for (let bx = Math.floor(x0 / B); bx * B < x1; bx++) z.push(blok(g, bx, by).then(b => { if (b) m.set(bx + ',' + by, b); }));
    await Promise.all(z);
    return (x, y) => { const b = m.get((x >> 8) + ',' + (y >> 8)); return b ? b.d[(y & 255) * b.w + (x & 255)] : NEMA; };
  }

  // ── Sloj ─────────────────────────────────────────────────────────────
  function napraviSloj(k, opc) {
    const lista = LISTE[k], pal = new Uint8ClampedArray(256 * 4);
    for (let v = 0; v < 255; v++) { const i = klasa(lista, v); if (i >= 0 && !(opc && opc.vidi && !opc.vidi(i))) pal.set([...lista[i].boja, 255], v * 4); }
    const Sloj = L.GridLayer.extend({
      createTile(c, done) {
        const cv = document.createElement('canvas'), T = 256; cv.width = cv.height = T;
        ucitaj(k).then(async niv => {
          const resPl = 2 * O / 2 ** c.z / T; // m po pikselu pločice
          let g = niv[0]; for (const q of niv) if (q.res <= resPl * 1.01 && q.res > g.res) g = q;
          const X0 = (c.x * T * resPl - O - g.ox) / g.res, Y0 = (g.oy - (O - c.y * T * resPl)) / g.res, s = resPl / g.res;
          if (X0 >= g.W || Y0 >= g.H || X0 + T * s <= 0 || Y0 + T * s <= 0) return done(null, cv);
          const f = await prozor(g, Math.floor(X0), Math.floor(Y0), Math.ceil(X0 + T * s), Math.ceil(Y0 + T * s));
          const ctx = cv.getContext('2d'), im = ctx.createImageData(T, T), p = im.data;
          for (let y = 0; y < T; y++) {
            const sy = Math.floor(Y0 + (y + 0.5) * s);
            for (let x = 0; x < T; x++) { const v = f(Math.floor(X0 + (x + 0.5) * s), sy) * 4, o = (y * T + x) * 4; p[o] = pal[v]; p[o + 1] = pal[v + 1]; p[o + 2] = pal[v + 2]; p[o + 3] = pal[v + 3]; }
          }
          ctx.putImageData(im, 0, 0); done(null, cv);
        }).catch(e => { if (opc && opc.onGreska) opc.onGreska(e); done(e, cv); });
        return cv;
      }
    });
    return new Sloj({ minZoom: 8, maxZoom: 22, updateWhenIdle: false, ...opc });
  }

  // ── Očitanja ─────────────────────────────────────────────────────────
  async function naTacki(lat, lng) {
    const [a, b] = await Promise.all([ucitaj('visina'), ucitaj('cet')]), g = a[0], [x, y] = piksel(g, lat, lng).map(Math.floor);
    if (x < 0 || y < 0 || x >= g.W || y >= g.H) return null;
    const [f, h] = await Promise.all([prozor(g, x, y, x + 1, y + 1), prozor(b[0], x, y, x + 1, y + 1)]), v = f(x, y);
    return v === NEMA ? null : { v, c: h(x, y) };
  }
  async function zaPrstene(prsteni) {
    const [a, b] = await Promise.all([ucitaj('visina'), ucitaj('cet')]), g = a[0], px = [];
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    pikseliPoligona(g, prsteni, (x, y) => { px.push([x, y]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    if (!px.length) return null;
    const [f, h] = await Promise.all([prozor(g, x0, y0, x1 + 1, y1 + 1), prozor(b[0], x0, y0, x1 + 1, y1 + 1)]);
    const z = zbir(px.map(([x, y]) => ({ v: f(x, y), c: h(x, y) })));
    if (z) z.sj = await sjece(prsteni).catch(() => null);
    return z;
  }
  // Površina (ha) po klasi promjene u poligonu
  async function promjena(prsteni) {
    const g = (await ucitaj('trend'))[0], px = []; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    pikseliPoligona(g, prsteni, (x, y) => { px.push([x, y]); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    if (!px.length) return null;
    const f = await prozor(g, x0, y0, x1 + 1, y1 + 1), ha = (g.res * Math.cos(prsteni[0][0][0] * Math.PI / 180)) ** 2 / 1e4, n = TREND.map(() => 0);
    px.forEach(([x, y]) => { const k = klasa(TREND, f(x, y)); if (k >= 0) n[k]++; });
    return { jak: n[0] * ha, izr: n[1] * ha, ha: n.reduce((a, b) => a + b, 0) * ha };
  }
  // Prosječan manjak vode (mm) danas i 2041–2070: u poligonu, a bez njega na tački
  async function susa(prsteni, c) {
    const [g, h] = (await Promise.all([ucitaj('susa'), ucitaj('susab')])).map(q => q[0]), px = [];
    if (prsteni) pikseliPoligona(g, prsteni, (x, y) => px.push([x, y]));
    if (!px.length) { const q = piksel(g, c[0], c[1]).map(Math.floor); if (q[0] < 0 || q[1] < 0 || q[0] >= g.W || q[1] >= g.H) return null; px.push(q); }
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; px.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    const [a, b] = await Promise.all([prozor(g, x0, y0, x1 + 1, y1 + 1), prozor(h, x0, y0, x1 + 1, y1 + 1)]); let n = 0, s = 0, t = 0, v = 0;
    px.forEach(([x, y]) => { const p = a(x, y), q = b(x, y); if (p === NEMA || q === NEMA) return; n++; s += p; t += q; if (p >= SUSA[2].od) v++; });
    return n ? { sada: s / n * SUSA_MM, bud: t / n * SUSA_MM, visok: v / n, ha: !!prsteni } : null;
  }
  // Očitanje bez čekanja (samo već dekodirani blokovi) — klik na kartu mora odmah znati pogađa li plohu
  const sjecaOdmah = (lat, lng) => odmah('sjece', lat, lng);
  function odmah(k, lat, lng) {
    for (const g of spremno[k] || []) {
      const [x, y] = piksel(g, lat, lng).map(Math.floor), p = g.kes.get((x >> 8) + ',' + (y >> 8)), b = p && p.val;
      if (b) { const v = b.d[(y & 255) * b.w + (x & 255)]; return v === NEMA ? 0 : v || 0; }
    }
    return 0;
  }
  // Ploha iste godine oko tačke (povezani pikseli) → { god, ha }; tačka smije promašiti za 2 piksela
  async function sjecaPloha(lat, lng) {
    const g = (await ucitaj('sjece'))[0], [x, y] = piksel(g, lat, lng).map(Math.floor), R = 60, f = await prozor(g, Math.max(0, x - R), Math.max(0, y - R), Math.min(g.W, x + R), Math.min(g.H, y + R));
    const cit = (a, b) => { if (Math.abs(a - x) >= R || Math.abs(b - y) >= R || a < 0 || b < 0 || a >= g.W || b >= g.H) return 0; const v = f(a, b); return v === NEMA ? 0 : v; };
    let p = null, np = 99; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (cit(x + a, y + b) && a * a + b * b < np) { np = a * a + b * b; p = [x + a, y + b]; }
    if (!p) return null;
    const v = cit(...p), vid = new Set([p.join()]), red = [p];
    for (let i = 0; i < red.length; i++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = [red[i][0] + a, red[i][1] + b], k = q.join(); if (!vid.has(k) && cit(...q) === v) { vid.add(k); red.push(q); } }
    return { god: 2017 + v, ha: red.length * haPiksela(g, lat) };
  }
  const haPiksela = (g, lat) => (g.res * Math.cos(lat * Math.PI / 180)) ** 2 / 1e4;
  // Hektari otvorene krošnje po godini u poligonu: [{ god, ha }], prazno = ništa nije viđeno
  async function sjece(prsteni) {
    const g = (await ucitaj('sjece'))[0], px = []; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    pikseliPoligona(g, prsteni, (x, y) => { px.push([x, y]); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    if (!px.length) return [];
    const f = await prozor(g, x0, y0, x1 + 1, y1 + 1), n = SJECE.map(() => 0), ha = haPiksela(g, prsteni[0][0][0]);
    px.forEach(([x, y]) => { const i = klasa(SJECE, f(x, y)); if (i >= 0) n[i]++; });
    return n.map((q, i) => ({ god: 2018 + i, ha: q * ha })).filter(q => q.ha > 0);
  }
  function prsteniGj(gj) {
    const g = gj.geometry || gj, pl = g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
    return pl.flat().map(r => r.map(([lo, la]) => [la, lo]));
  }

  // ── HTML ─────────────────────────────────────────────────────────────
  const rgb = b => 'rgb(' + b.join(',') + ')';
  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const NAPOMENA = 'Procjena iz satelitskih snimaka, greška visine nekoliko metara. Za poređenje odsjeka, ne za zapreminu ili doznaku.';
  function legenda(k) {
    return LISTE[k].map(q => `<div class="uk-leg-red"><i style="background:${rgb(q.boja)}"></i><span>${q.naziv}${q.opis ? ` <small>${q.opis}</small>` : ''}</span><b></b></div>`).join('');
  }
  function html(z) {
    if (!z) return '';
    if (!(z.pokriveno >= 0.5)) return '<div class="sas"><small>Visina krošnje: nema dovoljno podataka za ovaj poligon.</small></div>';
    const bez = z.bez, traka = [{ u: bez, b: 'rgb(71,85,105)', n: 'bez drveća' }].concat(VISINE.map((q, i) => ({ u: z.klase[i], b: rgb(q.boja), n: q.naziv }))).filter(q => q.u >= 0.005);
    return `<div class="sas"><div class="sas-kpi"><div><b>${z.visina == null ? '–' : br(z.visina) + ' m'}</b><small>Ø visina krošnje</small></div><div><b>${z.cet == null ? '–' : br(z.cet) + ' %'}</b><small>četinari${z.tip ? ' · ' + z.tip.toLowerCase() : ''}</small></div><div><b>${br(z.suma * 100)} %</b><small>pod šumom ≥ 5 m</small></div></div>
      <div class="sas-traka">${traka.map(q => `<i style="flex:${q.u};background:${q.b}" title="${q.n}"></i>`).join('')}</div>
      <div class="sas-leg">${traka.map(q => `<span><i style="background:${q.b}"></i>${q.n} <b>${br(q.u * 100)} %</b></span>`).join('')}</div>
      ${z.sj ? `<div class="sas-sj"><b>Otvoren sklop 2018–2026:</b> ${z.sj.length ? z.sj.map(q => `<span><i style="background:${rgb(SJECE[q.god - 2018].boja)}"></i>${q.god}. <b>${br(q.ha, 1)} ha</b></span>`).join('') : 'nije zabilježen'}</div>` : ''}
      <small>${z.premalo ? 'Mala površina — vrijednosti su nesigurne. ' : ''}${NAPOMENA}</small></div>`;
  }
  // Popuni <div class="sas-host"> u kartici poligona / izvještaju; van kantona ostaje prazan
  async function popuni(el, prsteni) {
    if (!el) return;
    try { const h = html(await zaPrstene(prsteni)); if (el.isConnected) el.innerHTML = h; } catch (e) { if (el.isConnected) el.innerHTML = ''; console.warn('sastojina', e); }
  }
  function popup(at) {
    return naTacki(at.lat, at.lng).then(r => {
      if (!r) return;
      const sum = r.v >= SUMA_OD, t = sum && r.c !== NEMA ? TIPOVI[klasa(TIPOVI, r.c)] : null;
      L.popup({ maxWidth: 300, minWidth: 220, className: 'pk-pop' }).setLatLng(at).setContent(_popKartica({
        ikona: '🌲', boja: '#16a34a', naslov: t ? t.naziv : sum ? 'Šuma' : r.v >= 2 ? 'Podmladak / šikara' : 'Bez drveća', tip: 'Sastojina', meta: 'satelitska procjena',
        redovi: [['Visina krošnje', r.v >= 2 ? '~ ' + r.v + ' m' : '< 2 m']].concat(t ? [['Udio četinara', '~ ' + r.c + ' %']] : []), vise: '<div class="sas"><small>' + NAPOMENA + '</small></div>' })).openOn(map);
    }).catch(() => {});
  }
  root.USFSastojina = { LISTE, SJECE, sjece, sjecaOdmah, odmah, sjecaPloha, VISINE, TIPOVI, rgb, ucitaj, napraviSloj, naTacki, zaPrstene, promjena, susa, SUSA, klasaSuse, geo: { piksel, pikseliPoligona }, prsteniGj, legenda, html, popuni, popup };
})(typeof window !== 'undefined' ? window : globalThis);

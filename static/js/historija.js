// Vitalnost šume kroz godine (v5.5.0): ljetni NDMI/NDVI 2017– po odsjeku, izračunat unaprijed iz Sentinel-2 za cijeli USK
// (tools/historija_priprema.py na data grani) — bez interneta i bez CDSE kvote. Vrijednost se poredi s medijanom ISTOG tipa
// šume u istoj godini, pa sušna godina ne izgleda kao oštećenje. Karta promjene (`trend`) je u sastojina.js / usk-slojevi.js.
(function (root) {
  'use strict';
  const FAJL = 'static/data/historija_usk.tif', META = 'static/data/historija_usk.json';
  const sr = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  const med = l => { const s = l.slice().sort((a, b) => a - b), n = s.length; return n ? n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 : null; };
  // referenca za omjer četinara (null = nepoznat ⇒ prosjek svih šuma); red = [lišćari, mješovito, četinari, sve]
  function referenca(red, cet) { if (cet == null) return red[3]; return cet <= 50 ? red[0] + (red[1] - red[0]) * cet / 50 : red[1] + (red[2] - red[1]) * (cet - 50) / 50; }
  // vr, ref: niz po godinama (null = bez podatka) → ocjena
  function ocjena(god, vr, ref) {
    const o = vr.map((v, i) => v == null ? null : v - ref[i]), ima = o.map((x, i) => x == null ? -1 : i).filter(i => i >= 0);
    if (ima.length < 5) return null;
    const poc = med(ima.slice(0, 3).map(i => o[i])), [z1, z2] = ima.slice(-2).map(i => o[i]), kraj = Math.abs(z2 - z1) > 0.1 ? z2 : (z1 + z2) / 2, d = kraj - poc; // nagla promjena zadnjeg ljeta (sječa / oporavak): važi zadnje
    let pad = null; for (let k = 1; k < ima.length; k++) { const x = o[ima[k]] - o[ima[k - 1]]; if (x <= -0.05 && (!pad || x < pad.d)) pad = { god: god[ima[k]], d: x }; }
    const oporavak = pad && kraj - o[god.indexOf(pad.god)] >= 0.04 && d > -0.07;
    const k = d <= -0.15 ? 0 : d <= -0.07 ? 1 : d <= -0.035 ? 2 : d < 0.035 ? 3 : 4;
    return { d, k, pad, oporavak: !!oporavak, odst: o };
  }
  const TEKST = [['Jak pad vitalnosti', '#ef4444', 'Tipično za sječu, vjetroizvalu ili masovno sušenje.'], ['Izražen pad vitalnosti', '#f97316', 'Moguće sušenje, potkornjak ili prorjeda — provjeri na terenu.'],
    ['Blag pad vitalnosti', '#facc15', 'Prati sljedećeg ljeta; ako se nastavi, obiđi odsjek.'], ['Bez bitne promjene', '#4ade80', 'Kreće se kao i ostale šume istog tipa u kantonu.'], ['Vitalnost raste', '#22c55e', 'Obnova, sklapanje sklopa ili oporavak poslije oštećenja.']];
  if (typeof module !== 'undefined') module.exports = { referenca, ocjena, TEKST };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let iz = null;
  function ucitaj() {
    if (!iz) iz = (async () => {
      const G = await root.USFDeadtrees.ucitajLib(), [r, m] = await Promise.all([fetch(FAJL), fetch(META)]); if (!r.ok || !m.ok) throw new Error('nema podataka o godinama');
      const meta = await m.json(), im = await (await G.fromArrayBuffer(await r.arrayBuffer())).getImage(0), [ox, oy] = im.getOrigin();
      return { im, meta, ox, oy, res: im.getResolution()[0], W: im.getWidth(), H: im.getHeight() };
    })();
    iz.catch(() => { iz = null; });
    return iz;
  }
  async function zaPrstene(prsteni) {
    const g = await ucitaj(), G = root.USFSastojina.geo, px = []; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    G.pikseliPoligona(g, prsteni, (x, y) => { px.push([x, y]); });
    if (!px.length) { const q = prsteni[0], c = [sr(q.map(a => a[0])), sr(q.map(a => a[1]))], [x, y] = G.piksel(g, c[0], c[1]).map(Math.floor); if (x < 0 || y < 0 || x >= g.W || y >= g.H) return null; px.push([x, y]); } // odsjek manji od piksela
    px.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    const R = await g.im.readRasters({ window: [x0, y0, x1 + 1, y1 + 1], interleave: false }), w = x1 - x0 + 1, n = g.meta.godine.length;
    const niz = b => g.meta.godine.map((_, i) => { const l = []; px.forEach(([x, y]) => { const v = R[b + i][(y - y0) * w + x - x0]; if (v !== 255) l.push(v / 50 - 0.3); }); return l.length ? sr(l) : null; });
    const sas = await root.USFSastojina.zaPrstene(prsteni).catch(() => null), cet = sas ? sas.cet : null, prom = await root.USFSastojina.promjena(prsteni).catch(() => null);
    const o = { god: g.meta.godine, px: px.length, cet, prom, ndmi: niz(0), ndvi: niz(n) };
    o.rNdmi = g.meta.ndmi.map(r => referenca(r, cet)); o.rNdvi = g.meta.ndvi.map(r => referenca(r, cet)); o.oc = ocjena(o.god, o.ndmi, o.rNdmi);
    return o;
  }

  function grafik(god, v, ref) {
    const W = 340, H = 170, l = 34, d = 8, g = 10, dn = 22, sve = v.concat(ref).filter(x => x != null); let mn = Math.min(...sve), mx = Math.max(...sve); if (mx - mn < 0.12) { const s = (mx + mn) / 2; mn = s - 0.06; mx = s + 0.06; }
    mn = Math.floor(mn * 20) / 20; mx = Math.ceil(mx * 20) / 20; const X = i => l + i / (god.length - 1) * (W - l - d), Y = q => g + (mx - q) / (mx - mn) * (H - g - dn);
    const put = a => { let s = '', p = false; a.forEach((q, i) => { if (q == null) { p = false; return; } s += (p ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(q).toFixed(1); p = true; }); return s; };
    const kor = mx - mn > 0.31 ? 0.1 : 0.05; let mr = ''; for (let q = mn; q <= mx + 1e-9; q += kor) mr += `<line x1="${l}" x2="${W - d}" y1="${Y(q)}" y2="${Y(q)}" stroke="#23382d"/><text x="${l - 5}" y="${Y(q) + 3.5}" text-anchor="end">${br(q, 2)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="his-svg" role="img" aria-label="Vrijednost po godinama">${mr}${god.map((q, i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${String(q).slice(2)}.</text>`).join('')}
      <path d="${put(ref)}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 4"/><path d="${put(v)}" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linejoin="round"/>${v.map((q, i) => q == null ? '' : `<circle cx="${X(i)}" cy="${Y(q)}" r="4" fill="#4ade80" stroke="#0b1812" stroke-width="2"><title>${god[i]}: ${br(q, 2)} (ostali ${br(ref[i], 2)})</title></circle>`).join('')}</svg>`;
  }
  let akt = null, ind = 'ndmi';
  function crtaj() {
    const el = document.getElementById('his-tij'); if (!el || !akt) return; const { naziv, r } = akt;
    if (!r || !r.oc) { el.innerHTML = `<div class="his-zag"><b>📈 ${esc(naziv)}</b><button onclick="USFHist.zatvori()" aria-label="Zatvori">✕</button></div><p>${r === undefined ? '⏳ Računam…' : 'Nema dovoljno podataka: mjesto je van Unsko-sanskog kantona ili nije šuma.'}</p>`; return; }
    const o = r.oc, t = TEKST[o.k], p = r.prom;
    el.innerHTML = `<div class="his-zag"><b>📈 ${esc(naziv)}</b><button onclick="USFHist.zatvori()" aria-label="Zatvori">✕</button></div>
      <div class="his-oc" style="--c:${t[1]}"><b>${t[0]}</b><span>${t[2]}</span>${o.pad ? `<span>Najveći pad: ljeto <b>${o.pad.god}.</b>${o.oporavak ? ', kasnije oporavak' : ''}</span>` : ''}</div>
      <div class="his-tab"><button class="${ind === 'ndmi' ? 'on' : ''}" onclick="USFHist.indeks('ndmi')">Voda u krošnji (NDMI)</button><button class="${ind === 'ndvi' ? 'on' : ''}" onclick="USFHist.indeks('ndvi')">Zelenilo (NDVI)</button></div>
      ${grafik(r.god, r[ind], ind === 'ndmi' ? r.rNdmi : r.rNdvi)}
      <div class="his-leg"><span><i></i>ovaj odsjek</span><span><i class="r"></i>ista vrsta šume u USK</span></div>
      ${p && p.ha > 0 ? `<div class="his-ha"><span>Jak pad<b>${br(p.jak, 1)} ha</b></span><span>Izražen pad<b>${br(p.izr, 1)} ha</b></span><span>Šume ukupno<b>${br(p.ha, 1)} ha</b></span></div>` : ''}
      <p>Ocjena poredi zadnja dva ljeta s početkom niza (${r.god[0]}–${r.god[2]}.), u odnosu na šume istog tipa${r.cet == null ? '' : ' (ovdje ' + br(r.cet) + ' % četinara)'}.${r.px < 4 ? ' <b>Mala površina — nesigurno.</b>' : ''} Ne govori uzrok: sječa po planu izgleda isto kao vjetroizvala.</p>`;
  }
  async function otvori(prsteni, naziv) {
    let ov = document.getElementById('his-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'his-ov'; ov.innerHTML = '<div id="his-tij" role="dialog" aria-label="Vitalnost kroz godine"></div>'; ov.addEventListener('click', e => { if (e.target === ov) zatvori(); }); document.body.appendChild(ov); L.DomEvent.disableClickPropagation(ov); }
    try { map.closePopup(); } catch (e) {}
    const a = akt = { naziv: naziv || 'Mjesto na karti', r: undefined }; ov.classList.add('show'); crtaj();
    try { a.r = await zaPrstene(prsteni); } catch (e) { a.r = null; console.warn('historija', e); }
    if (akt === a) crtaj();
  }
  function zatvori() { akt = null; document.getElementById('his-ov')?.classList.remove('show'); }
  function indeks(k) { ind = k; crtaj(); }
  function izKml(id) { let n = null; kmlLs.forEach(k => k && k.grp && _kmlObjekti(k).forEach(l => { if (L.stamp(l) === id) n = l; })); if (n) otvori(root.USFSastojina.prsteniGj(n.toGeoJSON()), n._kmlName || 'Odsjek'); }

  // ── Izbor dodirom: najmanji poligon „Granica taksacije” ispod prsta, a bez njega kvadrat 200 × 200 m ──
  let I = null, cilj = null;
  const uP = (r, y, x) => { let u = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > y) !== (r[j][0] > y) && x < (r[j][1] - r[i][1]) * (y - r[i][0]) / (r[j][0] - r[i][0]) + r[i][1]) u = !u; return u; };
  function naMjestu(la, lo, otv = otvori) {
    let naj = null, np = Infinity; try { _kmlPoligoniOdabir().forEach(p => { if (!uP(p.ring, la, lo)) return; const a = npPovrsina(p.ring); if (a < np) { np = a; naj = p; } }); } catch (e) {}
    if (naj) return otv([naj.ring], naj.odjel ? 'Odjel ' + naj.odjel + (naj.odsjek ? ' · ' + naj.odsjek : '') : naj.naziv);
    const d = 100 / 111320, e = d / Math.cos(la * Math.PI / 180); return otv([[[la - d, lo - e], [la + d, lo - e], [la + d, lo + e], [la - d, lo + e]]], 'Oko dodirnutog mjesta (4 ha)');
  }
  function izbKraj() { if (!I) return; const k = map.getContainer(); k.removeEventListener('pointerdown', I.dn, true); k.removeEventListener('click', I.kl, true); document.getElementById('his-izb')?.remove(); I.vrati.forEach(id => { try { _kmlSamoOdabir(id, true); } catch (e) {} }); I = null; }
  function izaberi(fn, natpis) {
    izbKraj(); cilj = typeof fn === 'function' ? fn : otvori; try { USFSjek.izbOdustani(); _t3pIzbirKraj(); } catch (e) {}
    const vrati = []; kmlLs.forEach(k => { if (k && k.samoOdabir) { try { _kmlSamoOdabir(k.id, false); vrati.push(k.id); } catch (e) {} } });
    switchMainTab('karta'); let p0 = null; const k = map.getContainer();
    I = { vrati, dn: e => { p0 = [e.clientX, e.clientY]; }, kl: e => { if (e.target.closest && e.target.closest('.leaflet-control')) return; e.stopPropagation(); e.preventDefault(); if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 10) return; const q = map.mouseEventToLatLng(e); izbKraj(); naMjestu(q.lat, q.lng, cilj); } };
    k.addEventListener('pointerdown', I.dn, true); k.addEventListener('click', I.kl, true);
    const b = document.createElement('div'); b.id = 'his-izb'; b.innerHTML = '<span>' + (natpis || '📈 Dodirni odsjek ili mjesto u šumi') + '</span><button aria-label="Odustani">✕</button>'; b.lastChild.onclick = izbKraj; document.body.appendChild(b); L.DomEvent.disableClickPropagation(b);
  }
  root.USFHist = { otvori, zatvori, indeks, izKml, izaberi, izbKraj, naMjestu, zaPrstene };
})(typeof window !== 'undefined' ? window : globalThis);

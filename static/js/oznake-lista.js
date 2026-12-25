// Oznake: jedna lista svega što je na karti ili sakriveno (KML objekti, putevi, tragovi, sjekačke linije, Primka, mjerenja,
// tačke, inventura), od centra karte prema van. Svaka stavka se prikaže ili sakrije odavde; podaci ostaju u svojim modulima.
(function (root) {
  'use strict';
  const M = 111320;
  // Najbliža tačka oblika centru c = [la, lo] → { d (m), az (° ili null kad je centar unutar poligona) }; dijelovi: [[la, lo]…]
  function najblize(c, dijelovi, poligon) {
    const kx = M * Math.cos(c[0] * Math.PI / 180); let d2 = Infinity, nx = 0, ny = 0, unutra = false;
    dijelovi.forEach(p => {
      const n = p.length; if (!n) return;
      let ax = (p[poligon ? n - 1 : 0][1] - c[1]) * kx, ay = (p[poligon ? n - 1 : 0][0] - c[0]) * M;
      for (let i = 0; i < n; i++) {
        const bx = (p[i][1] - c[1]) * kx, by = (p[i][0] - c[0]) * M, dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0, x = ax + t * dx, y = ay + t * dy, q = x * x + y * y;
        if (q < d2) { d2 = q; nx = x; ny = y; }
        if (poligon && (ay > 0) !== (by > 0) && 0 < ax - ay * dx / dy) unutra = !unutra;
        ax = bx; ay = by;
      }
    });
    return unutra ? { d: 0, az: null } : { d: Math.sqrt(d2), az: (Math.atan2(nx, ny) * 180 / Math.PI + 360) % 360 };
  }
  // Donja granica udaljenosti iz okvira [s, w, n, e]
  function doOkvira(c, b) { const dy = Math.max(b[0] - c[0], 0, c[0] - b[2]) * M, dx = Math.max(b[1] - c[1], 0, c[1] - b[3]) * M * Math.cos(c[0] * Math.PI / 180); return Math.hypot(dx, dy); }
  // Prvih n stavki po udaljenosti: tačan račun samo dok okvir sljedeće može biti bliži od n-te (hiljade poligona)
  function najblizih(stavke, c, n) {
    const l = stavke.map(s => ({ s, lb: doOkvira(c, s.b) })).sort((a, b) => a.lb - b.lb), out = []; let gr = Infinity;
    for (let i = 0; i < l.length && l[i].lb <= gr; i++) {
      out.push({ s: l[i].s, ...najblize(c, l[i].s.geo(), l[i].s.pol) });
      if (out.length >= n && out.length % 20 === 0) gr = out.map(x => x.d).sort((a, b) => a - b)[n - 1];
    }
    return out.sort((a, b) => a.d - b.d || (a.s.ha || 0) - (b.s.ha || 0)).slice(0, n); // unutar više poligona: manji (odsjek) prije većeg
  }
  const okvir = d => { let s = 90, w = 180, n = -90, e = -180; d.forEach(p => p.forEach(q => { if (q[0] < s) s = q[0]; if (q[0] > n) n = q[0]; if (q[1] < w) w = q[1]; if (q[1] > e) e = q[1]; })); return [s, w, n, e]; };
  const strelica = az => az == null ? '' : ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][Math.round(az / 45) % 8];
  if (typeof module !== 'undefined') module.exports = { najblize, doOkvira, najblizih, okvir, strelica };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VRSTE = { kml: 'KML', put: 'Putevi', trag: 'Tragovi', sjek: 'Sjekačke linije', primka: 'Primka', msr: 'Mjerenja', nagib: 'Nagib', tacka: 'Tačke', inv: 'Inventura' };
  const F = { sta: 'sve', vrsta: '', q: '', n: 40 };
  let otv = false, tek = [], taj = 0;
  const lls = a => a.map(q => [q.lat, q.lng]), haT = h => h >= 100 ? Math.round(h) + ' ha' : h.toFixed(1).replace('.', ',') + ' ha', kmT = m => m >= 1000 ? (m / 1000).toFixed(2).replace('.', ',') + ' km' : Math.round(m) + ' m';
  const st = (o, dij) => dij.some(p => p.length) ? [{ ...o, b: okvir(dij), geo: () => dij }] : [];
  // KML: okvir i dijelovi po objektu se pamte dok sloj živi
  function kmlOblik(l) {
    if (l._oz) return l._oz;
    if (l._kmlIsPoint || !l.getLatLngs) { const q = l.getLatLng(); return (l._oz = { b: [q.lat, q.lng, q.lat, q.lng], d: [[[q.lat, q.lng]]] }); }
    const d = [], hod = a => { if (!a.length) return; if (Array.isArray(a[0])) a.forEach(hod); else d.push(lls(a)); }; hod(l.getLatLngs()); const b = okvir(d); let ha = 0;
    if (l._kmlIsPolygon && d[0]) { const kx = M * Math.cos(b[0] * Math.PI / 180); d.forEach((p, k) => { let a = 0; p.forEach((q, i) => { const r = p[(i + p.length - 1) % p.length]; a += (r[1] - b[1]) * (q[0] - b[0]) - (q[1] - b[1]) * (r[0] - b[0]); }); ha += (k ? -1 : 1) * Math.abs(a / 2) * kx * M / 1e4; }); }
    return (l._oz = { b, d, ha: Math.abs(ha) });
  }
  const IZVORI = [
    () => kmlLs.flatMap(k => k && k.grp ? (_kmlObjVezi(k), _kmlObjekti(k).filter(l => !_kmlVanOpcina(k, l)).map(l => { const o = kmlOblik(l); return { v: 'kml', id: 'kml:' + L.stamp(l), l, k, naziv: l, pol: !!l._kmlIsPolygon, tac: !!l._kmlIsPoint, boja: (l.options && l.options.color) || k.col, b: o.b, geo: () => o.d, ha: o.ha, vid: _kmlObjUkljucen(k, l), bez: _kmlObjBezKlika(l) }; })) : []),
    () => _rdGetSavedRoutes().flatMap(r => st({ v: 'put', id: 'put:' + r.id, naziv: r.nm, op: 'projektovani put · ' + kmT(r.totalDist || 0), boja: r.color || '#f97316', vid: !!_rdShownRouteLayers[r.id] }, [(r.pts || []).map(p => [p.la, p.lo])])),
    () => _tragRegistry.flatMap(t => st({ v: 'trag', id: 'trag:' + t.id, naziv: t.name || t.naziv || 'Trag', op: 'trag · ' + kmT(_tragCalcLen(t.pts || [])), boja: t.color || '#f97316', vid: t.visible !== false }, [(t.pts || []).map(p => [p[0], p[1]])])),
    () => window.USFSjek ? USFSjek.stavke().flatMap(p => st({ v: 'sjek', id: 'sjek:' + p.id, naziv: p.naziv, op: 'sjekačke linije · ' + p.linije.length, boja: '#facc15', vid: p.vid }, p.linije.length ? p.linije : [p.ring || []])) : [],
    () => window.USFPrimka ? USFPrimka.stavke().flatMap(p => st({ v: 'primka', id: 'primka:' + p.id, naziv: p.naziv, op: 'Primka', boja: '#22c55e', pol: true, vid: p.vid }, p.prsteni)) : [],
    () => (_msrRegistry || []).flatMap(m => { const a = (m.mode || 'dist') === 'area'; return (m.pts || []).length < 2 ? [] : st({ v: 'msr', id: 'msr:' + m.id, naziv: m.name || m.naziv || 'Mjerenje', op: 'mjerenje · ' + (a ? 'površina' : m.mode === 'nagib' ? 'nagib' : 'udaljenost'), boja: m.color || '#fbbf24', pol: a, vid: m.vis !== false }, [lls(m.pts)]); }),
    () => window.npSvStavke ? npSvStavke().flatMap(z => st({ v: 'nagib', id: 'nagib:' + z.id, naziv: z.naziv, op: 'nagib poligona', ha: z.ha, boja: '#fb923c', pol: true, vid: z.vid }, [z.ring])) : [],
    () => window.USFTacke ? USFTacke.citaj().flatMap(t => { const kt = USFTacke.KATEGORIJE.find(x => x.k === t.kat); return st({ v: 'tacka', id: 'tacka:' + t.id, naziv: t.naziv || (kt && kt.t) || 'Tačka', op: 'tačka' + (kt ? ' · ' + kt.t : ''), boja: (kt && kt.boja) || '#ec4899', tac: true, vid: t.vis !== false }, [[[t.la, t.lo]]]); }) : [],
    () => window.USFInv ? USFInv.stavke().flatMap(s => st({ v: 'inv', id: 'inv:' + s.id, naziv: s.naziv, op: 'inventura · ' + s.tacke.length + ' ploha', boja: '#f97316', tac: true, vid: s.vid }, s.tacke.map(t => [[t.la, t.lo]]))) : [],
  ];
  // Cijela vrsta sklonjena u brzim slojevima: stavke se vode kao sakrivene; dodir na oko vrati vrstu na kartu
  const MASKA = { trag: 'trag', sjek: 'sjek', primka: 'primka', msr: 'msr', tacka: 'tacke', inv: 'inv' }, maska = v => !!MASKA[v] && !USFKlase.sav(MASKA[v]);
  const sve = () => IZVORI.flatMap(f => { try { return f().map(s => { if (s.vid && maska(s.v)) { s.vid = false; s.ispod = true; } return s; }); } catch (e) { console.warn('oznake', e); return []; } });
  const ime = s => s.v === 'kml' ? _kmlObjIme(s.l) : (s.naziv || '(bez imena)');
  const opis = s => s.v === 'kml' ? (s.pol ? haT(s.ha) + ' · ' : s.tac ? '' : 'linija · ') + s.k.name.replace(/\.(kml|kmz|shp)$/i, '') : s.op + (s.ha ? ' · ' + haT(s.ha) : '');
  function filtrirane(l) {
    const r = F.q ? _kmlNorm(F.q).split(/\s+/).filter(Boolean) : [];
    return l.filter(s => (!F.vrsta || s.v === F.vrsta) && (F.sta === 'sve' || (F.sta === 'klik' ? s.bez : s.vid === (F.sta === 'vid'))) && (!r.length || (t => r.every(q => t.includes(q)))(_kmlNorm(ime(s) + ' ' + opis(s)))));
  }
  const ik = s => `<svg viewBox="0 0 24 24" fill="none" stroke="${/^#[0-9a-f]{3,8}$/i.test(s.boja) ? s.boja : '#e2e8f0'}" stroke-width="2.4" stroke-linejoin="round">${s.pol ? '<path d="M4 8l8-4 8 5-3 10-11 1z" fill="currentColor" fill-opacity=".08"/>' : s.tac ? '<circle cx="12" cy="12" r="5"/>' : '<path d="M3 18l6-9 5 5 7-10"/>'}</svg>`;
  function kutija() {
    let e = document.getElementById('ozn-list'); if (e) return e;
    e = document.createElement('section'); e.id = 'ozn-list'; e.setAttribute('aria-label', 'Oznake na karti');
    e.innerHTML = `<header><div><b>Oznake</b><small id="oz-sum"></small></div><button class="oz-rasiri" aria-label="Raširi listu">▴</button><button aria-label="Zatvori" data-x>✕</button></header>
      <button class="oz-gl" data-gl></button>
      <div class="oz-fil"><button data-f="sve">Sve</button><button data-f="vid">Na karti</button><button data-f="skr">Sakriveno</button><button data-f="klik">Bez klika</button><select aria-label="Vrsta"></select></div><input class="oz-tr" type="search" placeholder="Traži po nazivu" aria-label="Traži po nazivu"><div id="oz-red"></div>`;
    document.body.appendChild(e); L.DomEvent.disableClickPropagation(e);
    const kr = document.createElement('div'); kr.id = 'ozn-kriz'; kr.innerHTML = '<svg viewBox="0 0 26 26"><g fill="none" stroke-linecap="round"><path d="M13 2v7M13 17v7M2 13h7M17 13h7" stroke="#052e16" stroke-width="5"/><path d="M13 2v7M13 17v7M2 13h7M17 13h7" stroke="#4ade80" stroke-width="2.4"/></g></svg>'; document.body.appendChild(kr);
    e.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if ('x' in b.dataset) zatvori();
      else if ('gl' in b.dataset) granice();
      else if (b.classList.contains('oz-rasiri')) { const v = e.classList.toggle('vis'); b.textContent = v ? '▾' : '▴'; b.setAttribute('aria-label', v ? 'Smanji listu' : 'Raširi listu'); if (!v && F.q) { F.q = ''; e.querySelector('.oz-tr').value = ''; crtaj(); } }
      else if (b.dataset.f) { F.sta = b.dataset.f; F.n = 40; crtaj(true); }
      else if (b.dataset.vid) prebaciVid(b.dataset.vid);
      else if (b.dataset.klik) { const s = tek.find(x => x.id === b.dataset.klik); if (s) _kmlObjPostavi(s.k, s.l, s.bez ? '' : 'k', s.bez ? 'k' : ''); }
      else if (b.dataset.idi) idi(b.dataset.idi);
      else if (b.classList.contains('oz-jos')) { F.n += 60; crtaj(); }
    });
    e.querySelector('select').addEventListener('change', ev => { F.vrsta = ev.target.value; F.n = 40; crtaj(true); });
    let tt = 0; e.querySelector('.oz-tr').addEventListener('input', ev => { clearTimeout(tt); tt = setTimeout(() => { F.q = ev.target.value; F.n = 40; crtaj(true); }, 180); });
    return e;
  }
  // Glavno dugme: svi poligoni sloja „Granice taksacije” jednim dodirom (sakriveni i dalje služe za izbor odjela)
  const slojGranica = () => kmlLs.find(k => k && k.grp && _kmlJePoligonski(k.name));
  function granice() {
    const k = slojGranica(), z = _khGranicaZapis();
    if (!k) { if (z) _khSrvAkcija(z.id); else { zatvori(); openUcitajKmlSection(); } return; }
    const on = !_kmlNaKarti(k); if (!on) _kmlObjBezP(k, true);
    _kmlSamoOdabir(k.id, !on); crtaj();
    showToast(!on ? '🙈 Granice taksacije sakrivene' : _razmjeraSkriva('kml') ? '👁 Granice taksacije uključene: približi kartu da se vide' : '👁 Granice taksacije prikazane');
  }
  function glavno(e) {
    const b = e.querySelector('.oz-gl'), k = slojGranica(), on = !!k && _kmlNaKarti(k);
    b.classList.toggle('na', on); b.innerHTML = k ? _okoIkona(on) + `<span>${on ? 'Sakrij' : 'Prikaži'} granice taksacije</span>` : `<span>${_khGranicaZapis() ? (_dkKljuc() ? '⬇ Preuzmi' : '🔒 Otključaj i preuzmi') : 'Učitaj'} granice taksacije</span>`;
  }
  function crtaj(vrh) {
    if (!otv) return; const e = kutija(), svi = sve(), f = filtrirane(svi), c = map.getCenter(), z = map.getContainer().getBoundingClientRect(), kr = document.getElementById('ozn-kriz');
    kr.style.left = z.left + z.width / 2 + 'px'; kr.style.top = z.top + z.height / 2 + 'px';
    glavno(e); const l = najblizih(f, [c.lat, c.lng], F.n); tek = l.map(x => x.s);
    const vid = svi.filter(s => s.vid).length; e.querySelector('#oz-sum').textContent = vid + ' na karti · ' + (svi.length - vid) + ' sakriveno · najbliže centru prvo';
    e.querySelectorAll('[data-f]').forEach(b => { const on = b.dataset.f === F.sta; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const ima = new Set(svi.map(s => s.v)); if (F.vrsta) ima.add(F.vrsta); const sel = e.querySelector('select'), op = '<option value="">Sve vrste</option>' + Object.keys(VRSTE).filter(v => ima.has(v)).map(v => `<option value="${v}">${VRSTE[v]}</option>`).join(''); if (sel._op !== op) { sel.innerHTML = sel._op = op; } sel.value = F.vrsta; sel.classList.toggle('on', !!F.vrsta);
    const razm = [['kml', 'kml'], ['tragovi', 'trag'], ['mjerenja', 'msr'], ['slike', 'tacka']].filter(([r, v]) => _razmjeraSkriva(r) && l.some(x => x.s.v === v && x.s.vid)).map(([, v]) => VRSTE[v]);
    const red = e.querySelector('#oz-red');
    red.innerHTML = (razm.length ? `<div class="oz-nap">🔭 ${razm.join(', ')}: ne vidi se na ovoj razmjeri, približi kartu</div>` : '') + l.map(({ s, d, az }) => {
      const n = esc(ime(s)); return `<div class="oz-r${s.vid ? '' : ' skr'}"><button class="oz-i" data-idi="${s.id}">${ik(s)}<span><b>${n}</b><small>${esc(opis(s))}</small></span></button><span class="oz-d">${s.pol && !d ? 'ovdje' : kmT(d) + ' ' + strelica(az)}</span>${s.v === 'kml' && s.pol ? `<button class="oz-k${s.bez ? ' off' : ''}" data-klik="${s.id}" aria-pressed="${!s.bez}" aria-label="${s.bez ? 'Uključi' : 'Isključi'} klik: ${n}" title="${s.bez ? 'Klik je isključen' : 'Klik je uključen'}">${s.bez ? '🚫' : '👆'}</button>` : ''}<button class="oz-k" data-vid="${s.id}" aria-pressed="${s.vid}" aria-label="${s.vid ? 'Sakrij' : 'Prikaži'}: ${n}" title="${s.vid ? 'Sakrij' : 'Prikaži'}">${_okoIkona(!s.vid)}</button></div>`;
    }).join('') + (l.length ? '' : `<div class="oz-nap">${svi.length ? 'Ništa ne odgovara ovom filteru.' : 'Još nema oznaka. Učitaj KML ili snimi trag, mjerenje ili tačku.'}</div>`) + (f.length > l.length ? `<button class="oz-jos">Prikaži još (${f.length - l.length})</button>` : '');
    if (vrh) red.scrollTop = 0;
  }
  function prebaciVid(id) {
    const s = tek.find(x => x.id === id); if (!s) return; const on = !s.vid, i = id.slice(id.indexOf(':') + 1);
    postavi(s, i, on); crtaj();
  }
  function postavi(s, i, on) {
    if (on && maska(s.v)) { USFKlase.otkrij(MASKA[s.v]); showToast('Na karti su opet: ' + VRSTE[s.v]); if (s.ispod) return; }
    if (s.v === 'kml') _kmlObjVid(s.k, s.l, on);
    else if (s.v === 'put') { const b = _rdBezFokusa; _rdBezFokusa = true; try { _rdToggleSavedRouteOnMap(i); } finally { _rdBezFokusa = b; } _rdRenderSavedRoutes(); }
    else if (s.v === 'trag') _tragRegToggle(_tragRegistry.find(t => String(t.id) === i).id);
    else if (s.v === 'sjek') USFSjek.vidljiv(i, on);
    else if (s.v === 'primka') USFPrimka.vidljiv(i, on);
    else if (s.v === 'msr') _msrVid(_msrRegistry.find(m => String(m.id) === i).id, on);
    else if (s.v === 'nagib') npSv('prikaz', i);
    else if (s.v === 'tacka') USFTacke.prikazi(i);
    else if (s.v === 'inv') { if (on) USFInv.prikaz(true); USFInv.vidljiv(i, on); }
  }
  // Dodir na naziv: karta ide na objekat i kratko ga istakne; sakriveno ostaje sakriveno
  function idi(id) {
    const s = tek.find(x => x.id === id); if (!s) return; zatvori();
    const o = { color: '#facc15', weight: 5, opacity: 1, fillOpacity: 0.12, dashArray: s.vid ? null : '7 7', interactive: false }, g = L.featureGroup(s.geo().filter(p => p.length).map(p => p.length === 1 ? L.circleMarker(p[0], { ...o, radius: 14 }) : s.pol ? L.polygon(p, o) : L.polyline(p, o))).addTo(map);
    setTimeout(() => g.remove(), 5000); map.fitBounds([[s.b[0], s.b[1]], [s.b[2], s.b[3]]], { padding: [50, 90], maxZoom: 17 });
    if (!s.vid) showToast('Ovdje je: ' + ime(s) + ' (sakriveno)');
  }
  function otvori() {
    if (window.USFSlojevi) USFSlojevi.zatvori();
    const e = kutija(), t = document.getElementById('main-tabs'); if (typeof _closeLayerSwitch === 'function') _closeLayerSwitch(); map.closePopup();
    e.style.setProperty('--ozn-b', (t ? t.offsetHeight : 76) + 'px'); otv = true; e.classList.add('show'); document.getElementById('ozn-kriz').classList.add('show'); document.body.classList.add('ozn-on'); dugme(); crtaj(true);
  }
  function zatvori() { otv = false; document.getElementById('ozn-list')?.classList.remove('show'); document.getElementById('ozn-kriz')?.classList.remove('show'); document.body.classList.remove('ozn-on'); dugme(); }
  function dugme() { const b = document.getElementById('ozn-btn'); if (b) { b.classList.toggle('on', otv); b.setAttribute('aria-expanded', String(otv)); } }
  const osvjezi = () => { if (!otv) return; clearTimeout(taj); taj = setTimeout(crtaj, 150); };
  map.on('moveend layeradd layerremove', osvjezi); window.addEventListener('resize', osvjezi);
  root.USFOznake = { otvori, zatvori, osvjezi, prebaci: () => otv ? zatvori() : otvori() };
})(typeof window !== 'undefined' ? window : globalThis);

// Područje rada: općine/gradovi koje je korisnik izabrao u Postavkama. Prazan izbor = cijeli kanton.
// Jedino mjesto koje zna šta je izabrano — moduli pitaju ima(ime) / unutra(la, lo), brojke sabira skup(…), a rasterske slojeve
// isječe rezPanova(…). Promjena stiže događajem window 'usf-opcine'.
(function (root) {
  'use strict';
  const IMENA = ['Bihać', 'Bosanska Krupa', 'Bosanski Petrovac', 'Bužim', 'Cazin', 'Ključ', 'Sanski Most', 'Velika Kladuša'];
  // Sve općine ili nijedna = cijeli kanton
  const ocisti = l => { const o = IMENA.filter(i => Array.isArray(l) && l.includes(i)); return o.length === IMENA.length ? [] : o; };
  const uPrstenu = (la, lo, r) => { let u = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [x, y] = r[i], [p, q] = r[j]; if ((y > la) !== (q > la) && lo < (p - x) * (la - y) / (q - y) + x) u = !u; } return u; }; // prsten [lo, la]
  // Zbir više općina: brojevi i nizovi se sabiraju, prosjeci (tez: { polje: polje težine }) ponderišu
  function zbroji(l, tez = {}) {
    const o = {}, saberi = (a, b) => Array.isArray(b) ? b.map((v, i) => saberi(a ? a[i] : undefined, v)) : (a || 0) + b;
    l.forEach(q => Object.keys(q).forEach(k => { if (tez[k] || typeof q[k] === 'string') return; o[k] = saberi(o[k], q[k]); }));
    Object.entries(tez).forEach(([k, t]) => { const uk = l.reduce((s, q) => s + q[t], 0); const sr = v => { const p = v[0]; if (p == null) return null; if (Array.isArray(p)) return p.map((_, i) => sr(v.map(x => x[i]))); if (typeof p === 'object') { const r = {}; Object.keys(p).forEach(z => { r[z] = sr(v.map(x => x[z])); }); return r; } return v.reduce((s, x, i) => s + x * l[i][t], 0) / (uk || 1); }; o[k] = sr(l.map(q => q[k])); });
    return o;
  }
  const nazivOd = l => !l.length ? 'Cijeli kanton' : l.length < 3 ? l.join(' i ') : l.length + (l.length < 5 ? ' općine' : ' općina');
  // Presjek prstena s pravougaonikom [x0, y0, x1, y1] (Sutherland–Hodgman)
  function odrezi(p, [x0, y0, x1, y1]) {
    [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]].forEach(([os, g, s]) => { const o = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i], ua = (a[os] - g) * s >= 0, ub = (b[os] - g) * s >= 0; if (ua !== ub) { const t = (g - a[os]) / (b[os] - a[os]); o.push(os ? [a[0] + t * (b[0] - a[0]), g] : [g, a[1] + t * (b[1] - a[1])]); } if (ub) o.push(b); } p = o; });
    return p;
  }
  const povrsina = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
  // Isječak pane-a: null = sve je u izabranom (nema isječka, nema ni troška crtanja), inače CSS clip-path
  function isjecak(prsteni, okvir) {
    const d = prsteni.map(p => odrezi(p, okvir)).filter(p => p.length > 2), uk = (okvir[2] - okvir[0]) * (okvir[3] - okvir[1]);
    if (d.reduce((s, p) => s + povrsina(p), 0) >= uk * .99999) return null;
    return `path("${d.length ? d.map(p => 'M' + p.map(q => Math.round(q[0]) + ' ' + Math.round(q[1])).join('L') + 'Z').join('') : 'M0 0Z'}")`;
  }

  const KLJ = 'usf_opcine', S = { izbor: [] }; let gj = null, uToku = null, M = null, obris = null;
  const citaj = () => { try { return ocisti(JSON.parse(localStorage.getItem(KLJ) || '[]')); } catch (e) { return []; } };
  const aktivan = () => S.izbor.length > 0, ima = ime => !aktivan() || S.izbor.includes(ime);
  const izabrani = () => gj ? gj.features.filter(f => S.izbor.includes(f.properties.ime)) : [];
  function granice() {
    if (gj) return Promise.resolve(gj);
    if (!uToku) uToku = fetch('static/data/opcine_usk.geojson').then(r => { if (!r.ok) throw new Error('nema granica općina'); return r.json(); }).then(d => { d.features.forEach(f => { const c = f.geometry.coordinates[0], x = c.map(q => q[0]), y = c.map(q => q[1]); f._bb = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }); return (gj = d); }).finally(() => { uToku = null; });
    return uToku;
  }
  // Dok granice nisu učitane ništa se ne krije; po učitavanju stiže 'usf-opcine'
  const unutra = (la, lo) => !aktivan() || !gj || izabrani().some(f => { const b = f._bb; return lo >= b[0] && lo <= b[2] && la >= b[1] && la <= b[3] && uPrstenu(la, lo, f.geometry.coordinates[0]); });
  // Poligon pripada izboru ako mu je bar pola uzorka tačaka unutra; linija čim je dotakne
  function dio(tacke, linija) {
    if (!aktivan() || !gj || !tacke.length) return true;
    const k = Math.max(1, Math.floor(tacke.length / 16)), u = tacke.filter((_, i) => i % k === 0), n = u.filter(q => unutra(q[0], q[1])).length;
    return linija ? n > 0 : n * 2 >= u.length;
  }
  // Podaci po općinama → šta prikazati. sve: [{ ime, … }], usk: zapis kantona, zeli: ime izabrano u samoj sekciji, tez: vidi zbroji
  // vraća { o: zapis, idx: Set indeksa ili null (sve), jedna, naziv, cip: [{ ime, t, on }] (prazno kad nema šta birati) }
  function skup(sve, usk, zeli, tez) {
    const l = sve.filter(q => q !== usk && q.ime !== 'USK' && ima(q.ime)), j = l.find(q => q.ime === zeli) || (l.length === 1 ? l[0] : null), i = q => sve.indexOf(q);
    return { o: j || (aktivan() ? zbroji(l, tez) : usk), idx: j ? new Set([i(j)]) : aktivan() ? new Set(l.map(i)) : null, jedna: !!j, naziv: j ? j.ime : naziv(), lista: l,
      cip: l.length < 2 ? [] : [{ ime: 'USK', t: aktivan() ? 'Sve izabrane' : 'Cijeli kanton', on: !j }, ...l.map(q => ({ ime: q.ime, t: q.ime, on: q === j }))] };
  }
  const naziv = () => nazivOd(S.izbor);
  // „u kantonu” / „u općini” / „u izabranim općinama”
  const gdje = () => !aktivan() ? 'u kantonu' : S.izbor.length === 1 ? 'u izabranoj općini' : 'u izabranim općinama';

  root.USFOpc = { IMENA, izbor: () => S.izbor.slice(), aktivan, ima, unutra, dio, skup, zbroji, naziv, gdje, granice, spremno: () => !!gj, postavi, prebaci, vezi, okvir, pokazi, ui };
  if (typeof module !== 'undefined') module.exports = { ...root.USFOpc, ocisti, uPrstenu, zbroji, nazivOd, odrezi, isjecak, _S: S };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ── Karta: isječak rasterskih slojeva i obris izabranog ──────────────
  // Vektorski slojevi se ne isijecaju — njihovi moduli izostavljaju cijele objekte, da se npr. požar na granici ne presiječe
  const PANOVI = ['ukZimaPane', 'ukSastPane', 'ukTloPane', 'klimaPane', 'ukVegPane', 'sumarstvoPane', 'waybackPane', 'waybackPane2', 'sentinelPane', 'terrainShade', 'terrainColor'];
  function rez(e) {
    if (!M) return;
    const p = PANOVI.map(i => M.getPane(i)).filter(Boolean); let c = '';
    if (aktivan() && gj) {
      const zum = e && e.type === 'zoomanim', tac = zum ? (la, lo) => M._latLngToNewLayerPoint(L.latLng(la, lo), e.zoom, e.center) : (la, lo) => M.latLngToLayerPoint([la, lo]);
      const v = M.getSize(), g = zum ? M._getNewPixelOrigin && M.project(e.center, e.zoom).subtract(v.divideBy(2)).subtract(M._getNewPixelOrigin(e.center, e.zoom)) : M.containerPointToLayerPoint([0, 0]);
      c = isjecak(izabrani().map(f => f.geometry.coordinates[0].map(([lo, la]) => { const q = tac(la, lo); return [q.x, q.y]; })), [g.x - v.x, g.y - v.y, g.x + 2 * v.x, g.y + 2 * v.y]) || '';
    }
    p.forEach(q => { if (q._opcRez !== c) { q._opcRez = c; q.style.clipPath = c; } });
  }
  function crtajObris() {
    if (!M) return; if (obris) { M.removeLayer(obris); obris = null; }
    if (!aktivan() || !gj) return;
    if (!M.getPane('opcinePane')) { const p = M.createPane('opcinePane'); p.style.zIndex = '404'; p.style.pointerEvents = 'none'; }
    const st = (c, w) => ({ style: { pane: 'opcinePane', color: c, weight: w, opacity: .8, fill: false, interactive: false }, interactive: false, smoothFactor: 1.5 }), d = { type: 'FeatureCollection', features: izabrani() };
    obris = L.layerGroup([L.geoJSON(d, st('#0b1220', 4.5)), L.geoJSON(d, st('#fde68a', 1.8))]).addTo(M);
  }
  function vezi(karta) {
    M = karta; let t = 0;
    M.on('zoomanim zoom viewreset moveend resize', rez); M.on('layeradd', () => { if (!aktivan() || t) return; t = setTimeout(() => { t = 0; rez(); }, 0); });
    if (aktivan()) granice().then(javi).catch(() => {});
  }
  function okvir() { const l = izabrani(); return l.length ? [[Math.min(...l.map(f => f._bb[1])), Math.min(...l.map(f => f._bb[0]))], [Math.max(...l.map(f => f._bb[3])), Math.max(...l.map(f => f._bb[2]))]] : [[44.25, 15.73], [45.23, 16.90]]; }
  async function pokazi() { try { await granice(); } catch (e) {} switchMainTab('karta'); setTimeout(() => M.fitBounds(okvir(), { padding: [16, 16] }), 80); }

  // ── Izbor ────────────────────────────────────────────────────────────
  function javi() { rez(); crtajObris(); ui(); window.dispatchEvent(new Event('usf-opcine')); }
  function postavi(l) {
    const n = ocisti(l); if (n.join() === S.izbor.join()) { ui(); return; }
    S.izbor = n; try { n.length ? localStorage.setItem(KLJ, JSON.stringify(n)) : localStorage.removeItem(KLJ); } catch (e) { showToast('⚠ Izbor nije sačuvan (memorija puna)'); }
    if (!n.length || gj) javi(); else { ui(); granice().then(javi).catch(e => showToast('⚠ ' + e.message)); }
  }
  // Dodir na općinu: iz „cijeli kanton” počinje izbor samo te, dalje dodaje/skida
  function prebaci(ime) { postavi(S.izbor.includes(ime) ? S.izbor.filter(x => x !== ime) : [...S.izbor, ime]); }
  function ui() {
    const h = document.getElementById('set-opcine');
    if (h) {
      h.innerHTML = `<button type="button" class="opc-k sve${aktivan() ? '' : ' on'}" aria-pressed="${!aktivan()}" onclick="USFOpc.postavi([])"><i></i>Cijeli kanton</button>${IMENA.map(i => `<button type="button" class="opc-k${S.izbor.includes(i) ? ' on' : ''}" aria-pressed="${S.izbor.includes(i)}" onclick="USFOpc.prebaci('${i}')"><i></i>${i}</button>`).join('')}`;
    }
    const s = document.getElementById('set-sz-opcine'); if (s) s.textContent = aktivan() ? 'Samo ' + S.izbor.join(', ') : 'Cijeli kanton';
    document.querySelectorAll('.opc-traka').forEach(t => { t.hidden = !aktivan(); t.querySelector('b').textContent = S.izbor.join(', '); });
  }
  const otvoriPostavke = () => { switchMainTab('postavke'); setTimeout(() => _setSkok('set-s-opcine'), 60); };
  function trake() { // u sekcijama piše zašto se ne vidi cijeli kanton
    ['sumarstvo', 'vitalnost', 'susenje', 'klima', 'pozari'].forEach(k => { const b = document.querySelector('#' + k + '-panel .up-body'); if (!b || b.querySelector('.opc-traka')) return; const t = document.createElement('div'); t.className = 'opc-traka'; t.hidden = true; t.innerHTML = '<span>Prikazano samo<b></b></span><button type="button">Promijeni</button>'; t.querySelector('button').onclick = otvoriPostavke; b.prepend(t); });
    ui();
  }
  S.izbor = citaj();
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', trake) : trake();
})(typeof window !== 'undefined' ? window : globalThis);

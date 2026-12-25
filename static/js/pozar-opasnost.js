// Požari — opasnost i širenje (v5.5.0):
//  • FWI (kanadski Fire Weather Index, Van Wagner 1987) po općinama USK iz Open-Meteo (podne, zadnja 92 dana + 7 dana prognoze);
//    klase opasnosti kao EFFIS. Zadnji rezultat ostaje za rad bez interneta.
//  • Procjena širenja aktivnog požara: brzina po kanadskom FBP (četinari C-3, lišćari D-1, trava O-1a), vjetar, nagib uz
//    padinu i tip šume iz sastojina.js → elipse za 1, 3 i 6 h bez gašenja. Procjena za planiranje, NE za bezbjednost ljudi.
(function (root) {
  'use strict';
  const KLASE = [ // EFFIS pragovi FWI
    { do: 5.2, naziv: 'Vrlo mala', boja: '#4ade80' }, { do: 11.2, naziv: 'Mala', boja: '#a3e635' }, { do: 21.3, naziv: 'Umjerena', boja: '#facc15' },
    { do: 38, naziv: 'Velika', boja: '#fb923c' }, { do: 50, naziv: 'Vrlo velika', boja: '#ef4444' }, { do: Infinity, naziv: 'Ekstremna', boja: '#a21caf' }];
  const klasa = f => KLASE.findIndex(k => f < k.do);
  const LE = [6.5, 7.5, 9, 12.8, 13.9, 13.9, 12.4, 10.9, 9.4, 8, 7, 6], LF = [-1.6, -1.6, -1.6, 0.9, 3.8, 5.8, 6.4, 5, 2.4, 0.4, -1.6, -1.6];

  function ffmc(f0, t, h, w, r) {
    let mo = 147.2 * (101 - f0) / (59.5 + f0);
    if (r > 0.5) {
      const rf = r - 0.5; let mr = mo + 42.5 * rf * Math.exp(-100 / (251 - mo)) * (1 - Math.exp(-6.93 / rf));
      if (mo > 150) mr += 0.0015 * (mo - 150) ** 2 * Math.sqrt(rf);
      mo = Math.min(250, mr);
    }
    const e = 0.18 * (21.1 - t) * (1 - Math.exp(-0.115 * h)), ed = 0.942 * h ** 0.679 + 11 * Math.exp((h - 100) / 10) + e, ew = 0.618 * h ** 0.753 + 10 * Math.exp((h - 100) / 10) + e;
    const k = q => (0.424 * (1 - q ** 1.7) + 0.0694 * Math.sqrt(w) * (1 - q ** 8)) * 0.581 * Math.exp(0.0365 * t);
    let m = mo;
    if (mo > ed) m = ed + (mo - ed) * 10 ** -k(h / 100); else if (mo < ew) m = ew - (ew - mo) * 10 ** -k((100 - h) / 100);
    return Math.max(0, Math.min(101, 59.5 * (250 - m) / (147.2 + m)));
  }
  function dmc(p0, t, h, r, mj) {
    if (r > 1.5) {
      const re = 0.92 * r - 1.27, mo = 20 + Math.exp(5.6348 - p0 / 43.43), b = p0 <= 33 ? 100 / (0.5 + 0.3 * p0) : p0 <= 65 ? 14 - 1.3 * Math.log(p0) : 6.2 * Math.log(p0) - 17.2;
      p0 = Math.max(0, 244.72 - 43.43 * Math.log(mo + 1000 * re / (48.77 + b * re) - 20));
    }
    return p0 + (t > -1.1 ? 1.894 * (t + 1.1) * (100 - h) * LE[mj] * 1e-4 : 0);
  }
  function dc(d0, t, r, mj) {
    if (r > 2.8) d0 = Math.max(0, d0 - 400 * Math.log(1 + 3.937 * (0.83 * r - 1.27) / (800 * Math.exp(-d0 / 400))));
    return d0 + Math.max(0, 0.36 * (Math.max(-2.8, t) + 2.8) + LF[mj]) / 2;
  }
  function isi(f, w) { const m = 147.2 * (101 - f) / (59.5 + f); return 0.208 * Math.exp(0.05039 * w) * 91.9 * Math.exp(-0.1386 * m) * (1 + m ** 5.31 / 4.93e7); }
  function bui(p, d) { if (!(p > 0) && !(d > 0)) return 0; return Math.max(0, p <= 0.4 * d ? 0.8 * p * d / (p + 0.4 * d) : p - (1 - 0.8 * d / (p + 0.4 * d)) * (0.92 + (0.0114 * p) ** 1.7)); }
  function fwi(i, u) { const f = u <= 80 ? 0.626 * u ** 0.809 + 2 : 1000 / (25 + 108.64 * Math.exp(-0.023 * u)), b = 0.1 * i * f; return b > 1 ? Math.exp(2.72 * (0.434 * Math.log(b)) ** 0.647) : b; }
  // dani [{d:'YYYY-MM-DD', t, h, w (km/h), r (mm/24 h)}] po redu → isti dani s indeksima; nedostajući dan se preskače
  function niz(dani, poc) {
    let F = poc ? poc[0] : 85, P = poc ? poc[1] : 6, D = poc ? poc[2] : 15; const out = [];
    for (const x of dani) {
      if (![x.t, x.h, x.w, x.r].every(v => v != null && Number.isFinite(v))) continue;
      const mj = +x.d.slice(5, 7) - 1, h = Math.max(1, Math.min(100, x.h));
      F = ffmc(F, x.t, h, x.w, x.r); P = dmc(P, x.t, h, x.r, mj); D = dc(D, x.t, x.r, mj);
      const i = isi(F, x.w), u = bui(P, D); out.push({ ...x, ffmc: F, dmc: P, dc: D, isi: i, bui: u, fwi: fwi(i, u) });
    }
    return out;
  }
  // Satni niz (lokalno vrijeme) → dnevno podne + kiša 24 h do podneva
  function podne(H) {
    const out = [];
    H.time.forEach((v, i) => {
      if (v.slice(11, 13) !== '12' || i < 23) return;
      let r = 0; for (let k = i - 23; k <= i; k++) { const q = H.precipitation[k]; if (q == null) return; r += q; }
      out.push({ d: v.slice(0, 10), t: H.temperature_2m[i], h: H.relative_humidity_2m[i], w: H.wind_speed_10m[i], r });
    });
    return out;
  }

  // ── Širenje ──
  // u: {ffmc, vjetar km/h, vjetarOd °, cet % (null = nije šuma), nagib %, uz ° (smjer UZBRDO)} → {ros m/min, smjer, lb, hb}
  function sirenje(u) {
    const i = isi(u.ffmc, u.vjetar), ros = u.cet == null ? 190 * (1 - Math.exp(-0.031 * i)) ** 1.4 * 0.6
      : u.cet / 100 * 110 * (1 - Math.exp(-0.0444 * i)) ** 3 + (1 - u.cet / 100) * 30 * (1 - Math.exp(-0.0232 * i)) ** 1.6;
    const vj = u.vjetar >= 5, smjer = vj ? (u.vjetarOd + 180) % 360 : (u.uz == null ? (u.vjetarOd + 180) % 360 : u.uz);
    const uzbrdo = u.uz == null ? 0 : Math.max(0, Math.cos((smjer - u.uz) * Math.PI / 180)) * Math.min(60, u.nagib || 0); // FBP važi do 60 %
    const sf = Math.exp(3.533 * (uzbrdo / 100) ** 1.2), w = u.vjetar;
    const lb = Math.max(1, u.cet == null ? (w >= 1 ? 1.1 * w ** 0.464 : 1) : 1 + 8.729 * (1 - Math.exp(-0.03 * w)) ** 2.155);
    const k = Math.sqrt(lb * lb - 1);
    return { ros: ros * sf, smjer, lb, hb: (lb + k) / (lb - k), isi: i, sf };
  }
  // Elipsa poslije `min` minuta: žarište je u fokusu (naprijed ros·t, nazad ros·t/hb)
  function elipsa(la, lo, s, min, n) {
    const f = s.ros * min, z = f / s.hb, a = (f + z) / 2, b = a / s.lb, c = a - z, az = s.smjer * Math.PI / 180, cos = Math.cos(la * Math.PI / 180), out = []; n = n || 48;
    for (let k = 0; k < n; k++) { const q = k / n * 2 * Math.PI, y = c + a * Math.cos(q), x = b * Math.sin(q); out.push([la + (y * Math.cos(az) - x * Math.sin(az)) / 111320, lo + (y * Math.sin(az) + x * Math.cos(az)) / (111320 * cos)]); }
    return out;
  }

  const cisto = { KLASE, klasa, ffmc, dmc, dc, isi, bui, fwi, niz, podne, sirenje, elipsa };
  if (typeof module !== 'undefined') module.exports = cisto;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ═════ Aplikacija ═════
  const KES = 'usf_poz_fwi', API = 'https://api.open-meteo.com/v1/forecast', SVJEZE = 3 * 36e5;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const danas = () => new Date().toLocaleDateString('sv-SE');
  const KL = root.USFKlase; KL.na('fwi', () => { if (sloj) crtaj(); });
  let podaci = (() => { try { return JSON.parse(localStorage.getItem(KES)); } catch (e) { return null; } })(), uToku = null, greska = '', izDan = null, sloj = null, gj = null;

  // tačke [[lat, lon]…] → [[dani s indeksima]…]; start (85, 6, 15) prije 92 dana ⇒ poslije ~3 mjeseca početna vrijednost više ne utiče na FFMC/DMC
  async function vrijeme(tacke) {
    const u = API + '?latitude=' + tacke.map(t => t[0].toFixed(3)).join(',') + '&longitude=' + tacke.map(t => t[1].toFixed(3)).join(',')
      + '&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&past_days=92&forecast_days=7&timezone=Europe%2FSarajevo&wind_speed_unit=kmh';
    const r = await _fetchT(u, 25000); if (!r.ok) throw new Error('Open-Meteo HTTP ' + r.status);
    const j = await r.json(), l = Array.isArray(j) ? j : [j]; if (l.length !== tacke.length) throw new Error('nepotpun odgovor');
    return l.map(x => niz(podne(x.hourly)));
  }
  const opcine = () => gj || (gj = fetch('static/data/opcine_usk.geojson').then(r => { if (!r.ok) throw new Error('nema granica općina'); return r.json(); }).catch(e => { gj = null; throw e; }));
  async function ucitaj(sila) {
    if (uToku) return uToku.catch(() => podaci); // greška ide prvom pozivu
    if (!sila && podaci && Date.now() - podaci.ts < SVJEZE) return podaci;
    greska = '';
    uToku = (async () => {
      const d = await opcine(), t = d.features.map(f => { const c = turf.pointOnFeature(f).geometry.coordinates; return [c[1], c[0]]; }), n = await vrijeme(t), g = danas();
      const z = q => Math.round(q * 10) / 10;
      podaci = { ts: Date.now(), opc: d.features.map((f, i) => ({ ime: f.properties.ime, la: t[i][0], lo: t[i][1], dani: n[i].filter(x => x.d >= g).map(x => ({ d: x.d, fwi: z(x.fwi), ffmc: z(x.ffmc), dc: Math.round(x.dc), t: z(x.t), h: Math.round(x.h), w: Math.round(x.w), r: z(x.r) })) })) };
      if (!podaci.opc.some(o => o.dani.length)) throw new Error('nema prognoze');
      try { localStorage.setItem(KES, JSON.stringify(podaci)); } catch (e) {}
      return podaci;
    })();
    render();
    try { return await uToku; } catch (e) { greska = mreza(e); try { podaci = JSON.parse(localStorage.getItem(KES)); } catch (x) {} return podaci; }
    finally { uToku = null; render(); crtaj(); }
  }
  // Dani koji još vrijede (stari keš: prošli dani otpadaju)
  function dani() { const s = new Set(), g = danas(); (podaci ? podaci.opc : []).forEach(o => o.dani.forEach(x => { if (x.d >= g) s.add(x.d); })); return [...s].sort(); }
  const zaDan = (o, d) => o.dani.find(x => x.d === d), imeDana = d => d === danas() ? 'danas' : ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'][new Date(d + 'T12:00').getDay()] + ' ' + (+d.slice(8)) + '.';
  const mreza = e => navigator.onLine === false ? 'nema interneta' : /fetch|network|abort/i.test(e && (e.message + e.name) || '') ? 'servis za vrijeme se ne javlja' : e && e.message || String(e);
  const PREMA = { S: 'sjeveru', SI: 'sjeveroistoku', I: 'istoku', JI: 'jugoistoku', J: 'jugu', JZ: 'jugozapadu', Z: 'zapadu', SZ: 'sjeverozapadu' }, STR = ['S', 'SI', 'I', 'JI', 'J', 'JZ', 'Z', 'SZ'], strana = a => STR[Math.round(a / 45) % 8];
  const SAVJET = ['Redovan nadzor.', 'Redovan nadzor.', 'Pojačaj pažnju na suhim južnim stranama i uz puteve.', 'Pojačan nadzor; bez loženja vatre i paljenja ostataka u šumi.', 'Stalna osmatračka služba; ograniči radove s motornom pilom i mašinama u najtoplijem dijelu dana.', 'Stalna osmatračka služba i pripravnost; izbjegavaj radove koji varniče.'];
  const mojih = () => podaci ? podaci.opc.filter(o => USFOpc.ima(o.ime)) : []; // FWI se računa za sve, prikazuje se izabrano
  function render() {
    const l = dani(), d = l.includes(izDan) ? izDan : l[0], cip = document.getElementById('poz-fwi-cip'), el = document.getElementById('poz-fwi');
    let naj = null; if (d) mojih().forEach(o => { const x = zaDan(o, l[0]); if (x && (!naj || x.fwi > naj.x.fwi)) naj = { o, x }; });
    if (cip) cip.innerHTML = naj ? (k => `<button class="pfw-cip" style="--c:${k.boja}" onclick="_poziPodTab('opasnost')"><i></i><span>Opasnost od požara ${imeDana(l[0])}: <b>${k.naziv}</b><small>${mojih().length > 1 ? 'najviša: ' : ''}${esc(naj.o.ime)} · FWI ${br(naj.x.fwi, 0)}</small></span>›</button>`)(KLASE[klasa(naj.x.fwi)]) : '';
    if (!el) return;
    if (!d) { el.innerHTML = `<div class="poz-section-card" style="margin:0 0 10px !important"><b>⚠ Opasnost od šumskog požara</b><p class="uk-izvor">${uToku ? '⏳ Učitavam vrijeme za 8 općina…' : greska ? '⚠ Nije učitano: ' + esc(greska) : 'Još nije učitano.'}</p>${uToku ? '' : '<button class="poz-ops-btn poz-ops-btn-glavno" style="width:100%" onclick="USFOpasnost.ucitaj(true)">↻ Učitaj</button>'}</div>`; return; }
    const red = mojih().sort((a, b) => ((zaDan(b, d) || {}).fwi || 0) - ((zaDan(a, d) || {}).fwi || 0)), max = zaDan(red[0], d), km = klasa(max.fwi), k0 = KLASE[km];
    el.innerHTML = `<div class="pfw-gl" style="--c:${k0.boja}"><small>${imeDana(d)} ${red.length > 1 ? ' · najviša ' + USFOpc.gdje() : ''}</small><b>${k0.naziv}</b><span>${esc(red[0].ime)} · FWI ${br(max.fwi, 1)} · ${br(max.t)} °C, vlaga ${max.h} %, vjetar ${max.w} km/h${max.r ? ', kiša ' + br(max.r, 1) + ' mm' : ''}</span><p>${SAVJET[km]}</p></div>
      <div class="pfw-tab"><table><tr><th></th>${l.map(q => `<th class="${q === d ? 'on' : ''}"><button onclick="USFOpasnost.dan('${q}')">${imeDana(q)}</button></th>`).join('')}</tr>
        ${red.map(o => `<tr><td>${esc(o.ime)}</td>${l.map(q => { const x = zaDan(o, q); return x ? `<td class="${q === d ? 'on' : ''}"><i style="background:${KLASE[klasa(x.fwi)].boja}" title="${KLASE[klasa(x.fwi)].naziv}">${br(x.fwi)}</i></td>` : '<td>–</td>'; }).join('')}</tr>`).join('')}</table></div>
      <div class="pfw-leg">${KLASE.map((k, i) => `<label class="lk-r${KL.vidi('fwi', i) ? '' : ' isk'}">${KL.kv('fwi', i, k.naziv)}<i style="background:${k.boja}"></i>${k.naziv} <small>${i ? '≥ ' + br(KLASE[i - 1].do) : '< 5'}</small></label>`).join('')}</div>
      <div class="loc-row"><span>🗺 Prikaži na karti</span><div class="loc-switch${sloj ? ' on' : ''}" onclick="USFOpasnost.naKarti()"></div></div>
      <div class="pfw-dno"><span>${greska ? '⚠ ' + esc(greska) + ' — zadnje od ' : 'Ažurirano '}${new Date(podaci.ts).toLocaleString('bs-BA', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><button class="poz-ops-btn" style="flex:none;padding:8px 12px" ${uToku ? 'disabled' : ''} onclick="USFOpasnost.ucitaj(true)">${uToku ? '⏳' : '↻ Osvježi'}</button></div>
      <p class="uk-izvor">FWI (kanadski indeks, klase kao u evropskom sistemu EFFIS) iz temperature, vlage, vjetra i kiše u podne; prognoza Open-Meteo. Jedna vrijednost po općini. Govori koliko lako bi se vatra zapalila i širila, ne gdje će izbiti. Ne zamjenjuje službena upozorenja.</p>`;
  }
  async function crtaj() {
    const bio = !!sloj; if (sloj) { map.removeLayer(sloj); sloj = null; }
    const l = dani(), d = l.includes(izDan) ? izDan : l[0]; if (!bio || !d) return;
    await napravi(d);
  }
  async function napravi(d) {
    if (!map.getPane('pozFwiPane')) { map.createPane('pozFwiPane'); map.getPane('pozFwiPane').style.zIndex = '396'; map.getPane('pozFwiPane').style.pointerEvents = 'none'; }
    const g = await opcine(), po = new Map(podaci.opc.map(o => [o.ime, zaDan(o, d)])), grp = L.layerGroup(); if (sloj) map.removeLayer(sloj);
    L.geoJSON(g, { filter: f => USFOpc.ima(f.properties.ime), style: f => { const x = po.get(f.properties.ime), v = !x || KL.vidi('fwi', klasa(x.fwi)); return { pane: 'pozFwiPane', color: '#0b1220', weight: 1.5, opacity: v ? 1 : .35, fill: v, fillColor: x ? KLASE[klasa(x.fwi)].boja : '#64748b', fillOpacity: 0.42, interactive: false }; } }).addTo(grp);
    mojih().forEach(o => { const x = zaDan(o, d); if (x && KL.vidi('fwi', klasa(x.fwi))) L.marker([o.la, o.lo], { interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: map.getZoom() < 10 ? `<div class="pfw-oz sit" style="--c:${KLASE[klasa(x.fwi)].boja}">${br(x.fwi)}</div>` : `<div class="pfw-oz" style="--c:${KLASE[klasa(x.fwi)].boja}"><b>${esc(o.ime)}</b>${KLASE[klasa(x.fwi)].naziv} · ${br(x.fwi)}</div>` }) }).addTo(grp); });
    sloj = grp.addTo(map);
  }
  // Uključi/ugasi iz brzog panela: učita podatke ako treba, karta ostaje gdje jeste
  async function prikaz(on) {
    if (!on) { if (sloj) map.removeLayer(sloj); sloj = null; render(); return; }
    try { await ucitaj(); } catch (e) { if (!podaci) throw e; }
    const l = dani(); if (!l.length) throw new Error('nema prognoze, provjeri internet'); await napravi(l.includes(izDan) ? izDan : l[0]); render();
  }
  async function naKarti(on) {
    if (on === undefined) on = !sloj;
    if (!on) { if (sloj) map.removeLayer(sloj); sloj = null; render(); return; }
    const l = dani(); if (!l.length) { showToast('⚠ Opasnost još nije učitana'); return; }
    try { await napravi(l.includes(izDan) ? izDan : l[0]); } catch (e) { showToast('⚠ ' + e.message); return; }
    render(); switchMainTab('karta'); map.fitBounds(USFOpc.okvir());
  }
  window.addEventListener('usf-opcine', () => { render(); crtaj(); });
  map.on('zoomend', () => { if (sloj) crtaj(); }); // sitan zum: samo broj, bliže: naziv i klasa
  function dan(d) { izDan = d; render(); crtaj(); }

  // ── Kuda se širi ──
  let sGrp = null, sRb = 0;
  async function sirenjeOtvori(kljuc) {
    const g = (_poziEvts || []).find(x => _poziEvtKljuc(x) === kljuc) || _poziSveGrupe().find(x => _poziEvtKljuc(x) === kljuc); if (!g) return;
    sirenjeZatvori(); const rb = ++sRb;
    showToast('💨 Računam smjer širenja…'); try { map.closePopup(); } catch (e) {}
    try {
      const [la, lo] = [g.la, g.lo], v = p => window.npVisinaNa(p[0], p[1]).catch(() => null), D = 90 / 111320, C = Math.cos(la * Math.PI / 180);
      const [vr, ni, sa, S1, J, I, Z] = await Promise.all([_poziVrijeme(la, lo), vrijeme([[la, lo]]).then(x => x[0]), root.USFSastojina ? USFSastojina.naTacki(la, lo).catch(() => null) : null, v([la + D, lo]), v([la - D, lo]), v([la, lo + D / C]), v([la, lo - D / C])]);
      if (rb !== sRb) return;
      const f = ni.filter(x => x.d <= danas()).pop(); if (!vr || !f) throw new Error('nema podataka o vremenu');
      const teren = [S1, J, I, Z].every(Number.isFinite), dy = teren ? (S1 - J) / 180 : 0, dx = teren ? (I - Z) / 180 : 0, nagib = Math.hypot(dx, dy) * 100;
      const nepoznato = !sa, cet = nepoznato ? 50 : sa.v < 5 ? null : sa.c === 255 ? 50 : sa.c;
      const s = sirenje({ ffmc: f.ffmc, vjetar: vr.vjetarMs * 3.6, vjetarOd: vr.vjetarSmjer, cet, nagib, uz: teren && nagib > 5 ? (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360 : null });
      const sati = [6, 3, 1], boje = { 1: '#dc2626', 3: '#f97316', 6: '#facc15' }, el6 = elipsa(la, lo, s, 360);
      if (!map.getPane('pozSirPane')) { map.createPane('pozSirPane'); map.getPane('pozSirPane').style.zIndex = '418'; map.getPane('pozSirPane').style.pointerEvents = 'none'; }
      sGrp = L.layerGroup(sati.map(h => L.polygon(elipsa(la, lo, s, h * 60), { pane: 'pozSirPane', color: boje[h], weight: 2.5, dashArray: h === 1 ? null : '7 5', fillColor: boje[h], fillOpacity: 0.16, interactive: false }))).addTo(map);
      L.circleMarker([la, lo], { pane: 'pozSirPane', radius: 6, color: '#fff', weight: 2, fillColor: '#dc2626', fillOpacity: 1, interactive: false }).addTo(sGrp);
      const u = (r, y, x) => { let q = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > y) !== (r[j][0] > y) && x < (r[j][1] - r[i][1]) * (y - r[i][0]) / (r[j][0] - r[i][0]) + r[i][1]) q = !q; return q; };
      let odj = []; try { odj = [...new Set(_kmlPoligoniOdabir().filter(p => p.ring.some(q => u(el6, q[0], q[1])) || el6.some(q => u(p.ring, q[0], q[1]))).map(p => p.odjel ? 'Odjel ' + p.odjel + (p.odsjek ? ' · ' + p.odsjek : '') : p.naziv))]; } catch (e) {}
      const km = h => { const m = s.ros * h * 60; return m >= 1000 ? br(m / 1000, 1) + ' km' : br(m) + ' m'; }, slabo = s.ros * 60 < 20;
      const c = document.createElement('div'); c.id = 'poz-sir'; c.innerHTML = `<div class="psr-z"><b>💨 Procjena širenja bez gašenja</b><button onclick="USFOpasnost.sirenjeZatvori()" aria-label="Zatvori">✕</button></div>
        <div class="psr-g">${slabo ? '<b>Jedva se širi</b>' : `<b>prema ${PREMA[strana(s.smjer)]}</b><span>oko ${br(s.ros, 1)} m/min</span>`}</div>
        <div class="psr-h">${[1, 3, 6].map(h => `<div style="--c:${boje[h]}"><small>za ${h} h</small><b>${km(h)}</b></div>`).join('')}</div>
        <p>Gorivo: ${nepoznato ? 'nepoznato (računato kao mješovita šuma)' : cet == null ? 'trava / nisko rastinje' : cet >= 70 ? 'četinari' : cet <= 30 ? 'lišćari' : 'mješovita šuma'} · vjetar ${br(vr.vjetarMs * 3.6)} km/h iz smjera ${strana(vr.vjetarSmjer)} · ${teren ? 'nagib ' + br(nagib) + ' %' : 'nagib nepoznat'} · suhoća FFMC ${br(f.ffmc)}</p>
        ${odj.length ? `<p><b>Na putu (6 h):</b> ${esc(odj.slice(0, 10).join(', '))}${odj.length > 10 ? ' i još ' + (odj.length - 10) : ''}</p>` : ''}
        <p class="psr-u">⚠ Gruba procjena od satelitske detekcije (±375 m), uz stalan vjetar i isto gorivo. Ne računa puteve, vodotoke ni preskakanje vatre. Ne oslanjaj se na nju za bezbjednost ljudi.</p>`;
      document.body.appendChild(c); L.DomEvent.disableClickPropagation(c);
      switchMainTab('karta'); map.fitBounds(L.latLngBounds([...el6, [la, lo]]).pad(0.15), { paddingBottomRight: [10, c.offsetHeight + 20], paddingTopLeft: [10, 60], maxZoom: 16 });
    } catch (e) { if (rb === sRb) showToast('⚠ Procjena širenja nije uspjela: ' + mreza(e)); }
  }
  function sirenjeZatvori() { sRb++; if (sGrp) map.removeLayer(sGrp); sGrp = null; document.getElementById('poz-sir')?.remove(); }
  const dugme = (g, klasaD) => _poziStatusPozara(g) === 'aktivan' ? `<button class="${klasaD || ''}" onclick="USFOpasnost.sirenjeOtvori('${_poziEvtKljuc(g)}')">💨 Kuda se širi</button>` : '';

  root.USFOpasnost = Object.assign(cisto, { ucitaj, render, dan, naKarti, prikaz, ukljuceno: () => !!sloj, legenda: () => sloj ? { dan: imeDana(dani().includes(izDan) ? izDan : dani()[0]), redovi: KLASE.map((k, i) => ({ k: i, b: k.boja, t: k.naziv, d: 'FWI ' + (i ? '≥ ' + br(KLASE[i - 1].do) : '< 5') })) } : null, sirenjeOtvori, sirenjeZatvori, dugme });
})(typeof window !== 'undefined' ? window : globalThis);

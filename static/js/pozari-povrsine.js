// Opožarene površine po godini — stvarni obrisi, ne krugovi oko detekcija. Podaci su u aplikaciji
// (static/data/pozari_usk.json, prave ih tools/pozari_*.py), pa rade bez interneta i bez ključa:
//   0 = Sentinel-2 (20 m, sve što je izgorjelo), 1 = Landsat atlas EFDA (30 m, samo šuma, 5 općina), 2 = EFFIS (grub obris), 3 = prizemna vatra potvrđena s terena, 4 = Sentinel-2 bez detekcije vatre.
// Prije 2017. za travu i šikaru nema mjerenog obrisa, pa se uz EFDA prikazuju mjesta gdje je satelit vidio vatru.
(function (root) {
  'use strict';
  const FAJL = 'static/data/pozari_usk.json', KLJUC = 'usf_pozari_god_godine', PANE = 'pozPovrsPane';
  const MJERENE_OD = 2017;
  const BOJE = ['#fff3b0', '#ffe066', '#ffc53d', '#ffa62b', '#ff8533', '#ff5c39', '#f43f5e', '#ec4899', '#c026d3', '#8b5cf6'];
  const IZVORI = [
    { ime: 'Sentinel-2', opis: 'obris izmjeren na snimku, tačnost ~20 m' },
    { ime: 'Landsat (EFDA)', opis: 'samo izgorjela šuma, tačnost ~30 m; godina može odstupiti za jednu' },
    { ime: 'EFFIS', opis: 'grub obris, obično širi od stvarno izgorjelog' },
    { ime: 'Prizemna vatra', opis: 'gorjelo je po tlu, krošnja je uglavnom ostala; obris EFFIS, potvrđen s terena' },
    { ime: 'Sentinel-2, bez dojave', opis: 'nijedan satelit nije zabilježio vatru; nađeno po nagloj promjeni između dva snimka, pa pojedina mrlja može biti i nešto drugo' }
  ];

  // ── Čiste funkcije (test pozari-povrsine.test.js) ─────────────────────
  function boja(g) {
    if (g >= MJERENE_OD) return g - MJERENE_OD < BOJE.length ? BOJE[g - MJERENE_OD] : '#6366f1';
    return g >= 2010 ? '#2dd4bf' : g >= 2000 ? '#38bdf8' : '#a5b4fc';
  }
  // Prsten: [la, lo, dla, dlo, …] u 1e-5 stepena, poslije prve tačke razlike
  function prsten(a) {
    const o = []; let la = 0, lo = 0;
    for (let i = 0; i + 1 < a.length; i += 2) { la += a[i]; lo += a[i + 1]; o.push([la / 1e5, lo / 1e5]); }
    return o;
  }
  function obuhvat(prsteni) {
    let s = 90, w = 180, n = -90, e = -180;
    prsteni.forEach(r => r.forEach(([la, lo]) => { if (la < s) s = la; if (la > n) n = la; if (lo < w) w = lo; if (lo > e) e = lo; }));
    return { s, w, n, e };
  }
  function unutra(la, lo, prsteni) { // par/nepar kroz sve prstenove: rupe i više dijelova rade isto
    let u = false;
    prsteni.forEach(r => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[0] > la) !== (b[0] > la) && lo < (b[1] - a[1]) * (la - a[0]) / (b[0] - a[0]) + a[1]) u = !u; } });
    return u;
  }
  // Prstenovi → [[vanjski, rupa, …], …] (KML/GeoJSON traži da rupa pripada svom vanjskom prstenu)
  function poligoni(prsteni) {
    const d = prsteni.map((r, i) => prsteni.map((q, k) => k).filter(k => k !== i && unutra(r[0][0], r[0][1], [prsteni[k]])));
    return prsteni.map((r, i) => i).filter(i => d[i].length % 2 === 0).map(i => [prsteni[i], ...prsteni.filter((q, k) => d[k].length === d[i].length + 1 && d[k].includes(i))]);
  }
  const danUDatum = (g, d) => new Date(Date.UTC(g, 0, d));
  function raspakuj(j) {
    const pozari = (j.p || []).map(([g, od, doD, ha, suma, iz, opc, det, rr], i) => {
      const prsteni = rr.map(prsten);
      return { i, g, od, do: doD, ha, suma, iz, opc: (j.opcine || [])[opc] || '', det, prsteni, bb: obuhvat(prsteni) };
    });
    const tacke = {};
    Object.keys(j.t || {}).forEach(g => { const a = j.t[g], o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([a[i] / 1e4, a[i + 1] / 1e4]); tacke[g] = o; });
    return { godine: j.godine || {}, pozari, tacke };
  }
  // Udio površine odsjeka zahvaćen po godini (uzorak mreže tačaka u odsjeku)
  function uPoligonu(pozari, prsteni, n = 40) {
    const b = obuhvat(prsteni), kand = pozari.filter(p => p.bb.s <= b.n && p.bb.n >= b.s && p.bb.w <= b.e && p.bb.e >= b.w);
    if (!kand.length) return [];
    const po = {}; let sve = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const la = b.s + (y + 0.5) / n * (b.n - b.s), lo = b.w + (x + 0.5) / n * (b.e - b.w);
      if (!unutra(la, lo, prsteni)) continue;
      sve++;
      const god = new Set(kand.filter(p => la >= p.bb.s && la <= p.bb.n && lo >= p.bb.w && lo <= p.bb.e && unutra(la, lo, p.prsteni)).map(p => p.g));
      god.forEach(g => { po[g] = (po[g] || 0) + 1; });
    }
    return Object.keys(po).map(g => ({ g: +g, udio: po[g] / sve })).sort((a, b2) => b2.g - a.g);
  }
  const haTxt = h => h >= 100 ? Math.round(h).toLocaleString('bs-BA').replace(/,/g, '.') : h >= 10 ? String(Math.round(h)) : (Math.round(h * 10) / 10).toString().replace('.', ',');
  function datumi(p) {
    if (!p.od) return p.g + '. godina';
    const f = d => { const x = danUDatum(p.g, d); return x.getUTCDate() + '. ' + (x.getUTCMonth() + 1) + '.'; };
    if (p.iz === 4 && p.do > p.od) return 'između ' + f(p.od) + ' i ' + f(p.do) + ' ' + p.g + '.';
    return (p.do > p.od ? f(p.od) + ' – ' : '') + f(p.do || p.od) + ' ' + p.g + '.';
  }

  // ── Stanje i podaci ───────────────────────────────────────────────────
  let kljuc = ''; // šta je trenutno nacrtano — crtanje se zove više puta pri otvaranju
  let D = null, uToku = null, greska = '', starije = false, listaN = 6, grupa = null, crtac = null, oznake = null;
  function izabrane() {
    try { const s = JSON.parse(localStorage.getItem(KLJUC) || 'null'); if (Array.isArray(s)) return s.map(Number).filter(Number.isFinite); } catch (e) { /* zadano */ }
    return [new Date().getUTCFullYear()];
  }
  const spremi = l => { try { localStorage.setItem(KLJUC, JSON.stringify([...new Set(l)].sort((a, b) => a - b))); } catch (e) { /* bez prostora */ } };
  const jeUkljucen = () => { try { return !!_poziOn; } catch (e) { return false; } };
  const ima = p => !root.USFOpc || root.USFOpc.ima(p.opc), opcKljuc = () => root.USFOpc ? root.USFOpc.izbor().join() + (root.USFOpc.spremno() ? 1 : 0) : '';
  let haKes = {}, haKlj = null; // hektari godine: cijeli kanton iz podataka, izabrane općine kao zbir njihovih požara
  function haGod(g) {
    if (!root.USFOpc || !root.USFOpc.aktivan()) return D.godine[g].ha;
    const k = opcKljuc(); if (k !== haKlj) { haKlj = k; haKes = {}; D.pozari.forEach(p => { if (ima(p)) haKes[p.g] = (haKes[p.g] || 0) + p.ha; }); }
    return haKes[g] || 0;
  }
  const imaMjereno = g => !!(D && D.godine[g] && D.godine[g].iz === 0);
  // Dan do kojeg su obrisi izmjereni; poslije njega vrijede žive detekcije
  const mjerenoDo = g => imaMjereno(g) ? Date.parse(D.godine[g].do || (g + '-12-31')) + 86400000 : 0;
  function ucitaj() {
    if (D) return Promise.resolve(D);
    if (!uToku) uToku = fetch(FAJL).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => { D = raspakuj(j); greska = ''; return D; })
      .catch(e => { greska = e.message || 'greška'; throw e; }).finally(() => { uToku = null; });
    return uToku;
  }

  // ── Preklapanje s odjelima (pozari-odjeli.js) ─────────────────────────
  // R = zadnji rezultat za izabrane godine; računa se u pozadini čim postoji sloj „Granice taksacije”
  const KOD = 'usf_pozari_odjeli', OD = root.USFPozOdj; let R = null, rKlj = '', listaO = 8;
  const samoOdjeli = () => { try { return localStorage.getItem(KOD) === '1'; } catch (e) { return false; } };
  const imaOdjela = () => { try { return !!OD && OD.ima(); } catch (e) { return false; } };
  function odjeli() { // → rezultat ili null dok se računa
    if (!D || !imaOdjela()) return null;
    const s = new Set(izabrane()), k = [OD.kljuc(), [...s].sort(), opcKljuc(), samoOdjeli()].join('|'); if (k === rKlj) return R;
    rKlj = k; R = null; OD.izracunaj(D.pozari.filter(p => s.has(p.g) && ima(p)), r => { R = r; kljuc = ''; osvjezi(); }, samoOdjeli()); return R;
  }
  const uGodini = r => { const v = new Set(vidljive()); return (r || []).filter(z => v.has(z.p.g)); };
  // Granica odsjeka: izdaleka tanka, da ne prekrije opožareni dio
  let rub = null;
  function debljina() { if (!rub) return; const z = map.getZoom(), d = z >= 14 ? 1 : z >= 12 ? .6 : 0; rub.eachLayer(l => { const b = l.options.color === '#ffffff'; l.setStyle({ weight: b ? .6 + d * .8 : 3 * d, opacity: b ? .95 : d ? .55 : 0 }); }); }
  // Samo dio u odjelima je pun; ostatak požara je tanak obris bez ispune, da se vidi odakle je vatra došla
  function crtajOdjele() {
    const r = uGodini(odjeli()), dod = new Set();
    r.forEach(z => { L.polygon(z.p.prsteni, { renderer: crtac, pane: PANE, interactive: false, smoothFactor: 1.8, color: boja(z.p.g), weight: 1, opacity: .45, dashArray: '2 5', fill: false }).addTo(grupa);
      z.d.forEach(x => { dod.add(x.o); const o = OD.oblik(z, x), s = stil(z.p); if (o.length) L.polygon(o, { renderer: crtac, pane: PANE, interactive: false, smoothFactor: 1.2, ...s, weight: 1.4, fillOpacity: Math.max(.45, s.fillOpacity) }).addTo(grupa); }); });
    rub = L.layerGroup([...dod].flatMap(o => ['#0b1220', '#ffffff'].map(color => L.polygon(o.pr, { renderer: crtac, pane: PANE, interactive: false, smoothFactor: 1.5, color, fill: false })))).addTo(grupa); debljina();
  }
  function nacin(on) {
    try { localStorage.setItem(KOD, on ? '1' : '0'); } catch (e) {} kljuc = '';
    if (on && !jeUkljucen()) _poziToggle(true); if (on && typeof _poziOpozOn === 'function' && !_poziOpozOn()) _poziOpozToggle(true); osvjezi();
  }

  // ── Karta ─────────────────────────────────────────────────────────────
  const stil = p => { const s = typeof _poziProzStil === 'function' ? _poziProzStil() : { fillOpacity: 0.25, opacity: 0.9 }; return { color: boja(p.g), fillColor: boja(p.g), weight: 1.6, opacity: Math.max(0.15, s.opacity), fillOpacity: s.fillOpacity, dashArray: p.iz === 2 || p.iz === 3 ? '6 5' : null }; };
  // Godine isključene u legendi ostaju izabrane, samo se ne crtaju
  const vidljive = () => izabrane().filter(g => root.USFKlase.vidi('pozgod', g));
  const prikazani = () => { if (!D || !jeUkljucen() || (typeof _poziOpozOn === 'function' && !_poziOpozOn())) return []; const s = new Set(vidljive()); return D.pozari.filter(p => s.has(p.g) && ima(p)); };
  function crtaj() {
    if (typeof map === 'undefined' || typeof L === 'undefined') return;
    const s = vidljive(), novi = [!!D, jeUkljucen(), typeof _poziOpozOn === 'function' && _poziOpozOn(), s, opcKljuc(), samoOdjeli() && imaOdjela() ? 'o' + OD.kljuc() + !!odjeli() : ''].join('|');
    if (novi === kljuc) return;
    kljuc = novi;
    if (grupa) { map.removeLayer(grupa); grupa = rub = null; }
    if (!D) { if (jeUkljucen() && s.length && !greska) ucitaj().then(osvjezi, render); return; }
    const lista = prikazani();
    if (lista.length || (jeUkljucen() && s.some(g => D.tacke[g]))) {
      if (!map.getPane(PANE)) { const p = map.createPane(PANE); p.style.zIndex = 438; p.style.pointerEvents = 'none'; crtac = L.canvas({ pane: PANE, padding: 0.5 }); }
      grupa = L.layerGroup();
      const odj = samoOdjeli() && imaOdjela();
      if (!odj) s.forEach(g => (D.tacke[g] || []).filter(q => !root.USFOpc || root.USFOpc.unutra(q[0], q[1])).forEach(q => L.circleMarker(q, { renderer: crtac, pane: PANE, interactive: false, radius: 2.2, weight: 0.6, color: '#111827', opacity: 0.7, fillColor: boja(g), fillOpacity: 0.9 }).addTo(grupa)));
      if (odj) crtajOdjele(); else lista.forEach(p => L.polygon(p.prsteni, { renderer: crtac, pane: PANE, interactive: false, smoothFactor: 1.8, ...stil(p) }).addTo(grupa));
      oznake = L.layerGroup().addTo(grupa);
      grupa.addTo(map);
      natpisi();
    }
    if (typeof _poziLegendeAzuriraj === 'function') _poziLegendeAzuriraj();
  }
  // Godina i ha na požarima koji su na ekranu dovoljno veliki — boja nikad nije jedini znak godine
  function natpisi() {
    if (!oznake || !grupa || !map.hasLayer(grupa)) return;
    oznake.clearLayers();
    const v = map.getBounds(), z = map.getZoom();
    if (z < 11) return;
    if (samoOdjeli() && imaOdjela()) { // natpis po odsjeku: oznaka i koliko je u njemu gorjelo
      const po = new Map(), zz = []; uGodini(R).forEach(q => q.d.forEach(x => po.set(x.o, (po.get(x.o) || 0) + x.ha)));
      [...po].filter(([o]) => o.bb.n >= v.getSouth() && o.bb.s <= v.getNorth() && o.bb.e >= v.getWest() && o.bb.w <= v.getEast())
        .map(([o, ha]) => { const a = map.project([o.bb.n, o.bb.w], z), b = map.project([o.bb.s, o.bb.e], z); return { o, ha, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vel: Math.min(b.x - a.x, (b.y - a.y) * 2) }; })
        .filter(q => q.vel >= 55).sort((a, b) => b.ha - a.ha).filter(q => !zz.some(w => Math.abs(w.x - q.x) < 62 && Math.abs(w.y - q.y) < 32) && zz.push(q)).slice(0, 60)
        .forEach(({ o, ha }) => L.marker([(o.bb.n + o.bb.s) / 2, (o.bb.e + o.bb.w) / 2], { pane: PANE, interactive: false, keyboard: false, icon: L.divIcon({ className: 'pp-nat', iconSize: [70, 28], html: `<b>${OD.ime(o)}</b><span>${haTxt(ha)} ha</span>` }) }).addTo(oznake));
      return;
    }
    const zauzeto = []; // veći požar ima prednost; natpis koji bi pokrio već postavljen se izostavlja
    prikazani().filter(p => p.bb.n >= v.getSouth() && p.bb.s <= v.getNorth() && p.bb.e >= v.getWest() && p.bb.w <= v.getEast())
      .map(p => { const a = map.project([p.bb.n, p.bb.w], z), b = map.project([p.bb.s, p.bb.e], z); return { p, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vel: Math.min(b.x - a.x, (b.y - a.y) * 2) }; })
      .filter(x => x.vel >= 60).sort((a, b) => b.p.ha - a.p.ha).filter(q => !zauzeto.some(w => Math.abs(w.x - q.x) < 66 && Math.abs(w.y - q.y) < 32) && zauzeto.push(q)).slice(0, 40)
      .forEach(({ p }) => L.marker([(p.bb.n + p.bb.s) / 2, (p.bb.e + p.bb.w) / 2], { pane: PANE, interactive: false, keyboard: false, icon: L.divIcon({ className: 'pp-nat', iconSize: [70, 28], html: `<b>${p.g}.</b><span>${haTxt(p.ha)} ha</span>` }) }).addTo(oznake));
  }
  function osviStil() { if (grupa) { kljuc = ''; crtaj(); } }
  function kartica(p, at) {
    const iz = IZVORI[p.iz], ps = p.ha > 0 ? Math.round(p.suma / p.ha * 100) : 0;
    const redovi = [['Izgorjelo', haTxt(p.ha) + ' ha'], ['Kada', datumi(p)]];
    if (p.iz === 0 || p.iz >= 3) redovi.push(['Od toga šuma', p.suma >= 0.1 ? haTxt(p.suma) + ' ha (' + ps + ' %)' : 'nema']);
    if (p.opc) redovi.push(['Općina', p.opc]);
    if (p.det) redovi.push(['Potvrđeno', p.det + (p.det === 1 ? ' toplotna detekcija' : ' toplotnih detekcija')]);
    if (imaOdjela()) {
      const r = OD.zaPozar(p).d, u = r.reduce((a, x) => a + x.ha, 0), ov = r.find(x => unutra(at.lat, at.lng, x.o.pr));
      if (ov) redovi.unshift(['Na ovom mjestu', 'odjel ' + OD.ime(ov.o) + ', ' + haTxt(ov.ha) + ' ha']);
      redovi.push(['U odjelima', r.length ? haTxt(u) + ' ha (' + Math.min(100, Math.round(u / p.ha * 100)) + ' %)' : 'nije zahvaćen nijedan']);
      if (r.length) redovi.push(['Zahvaćeni', r.slice(0, 5).map(x => OD.ime(x.o) + ' (' + haTxt(x.ha) + ')').join(', ') + (r.length > 5 ? ' i još ' + (r.length - 5) : '')]);
    }
    const isti = D.pozari.filter(q => q !== p && q.g !== p.g && at.lat >= q.bb.s && at.lat <= q.bb.n && at.lng >= q.bb.w && at.lng <= q.bb.e && unutra(at.lat, at.lng, q.prsteni)).map(q => q.g);
    if (isti.length) redovi.push(['Gorjelo i', [...new Set(isti)].sort().join('., ') + '.']);
    L.popup({ maxWidth: 290 }).setLatLng(at).setContent(`<div class="pp-kar" style="--pb:${boja(p.g)}"><h4>🔥 Požar ${p.g}.</h4>${redovi.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}<small>${iz.ime} — ${iz.opis}. Nije službeno izmjerena granica.</small></div>`).openOn(map);
  }

  // ── Izbor godina u panelu Požari ──────────────────────────────────────
  function stubci(god, s) {
    const naj = Math.max(1, ...god.map(haGod));
    return `<div class="pp-graf" role="group" aria-label="Izgorjelo po godini, hektari">${god.map(g => { const x = { ha: haGod(g) }, on = s.has(g);
      return `<button type="button" class="${on ? 'on' : ''}" style="--pb:${boja(g)}" aria-pressed="${on}" aria-label="${g}. godina, ${haTxt(x.ha)} hektara" onclick="USFPozari.prebaci(${g})"><i>${haTxt(x.ha)}</i><u style="height:${Math.max(3, Math.round(x.ha / naj * 84))}px"></u><em>${g}</em></button>`; }).join('')}</div>`;
  }
  function html() {
    if (!D) return `<p class="pp-nap">${greska ? '⚠ Podaci nisu učitani (' + greska + ') <button type="button" class="pp-dug" onclick="USFPozari.ponovo()">Pokušaj ponovo</button>' : 'Učitavam opožarene površine…'}</p>`;
    const s = new Set(izabrane()), sve = Object.keys(D.godine).map(Number).sort((a, b) => a - b);
    const nove = sve.filter(g => g >= MJERENE_OD), stare = sve.filter(g => g < MJERENE_OD).reverse(), iz = sve.filter(g => s.has(g));
    const pz = D.pozari.filter(p => s.has(p.g) && ima(p)).sort((a, b) => b.ha - a.ha), ha = pz.reduce((a, p) => a + p.ha, 0), sm = pz.reduce((a, p) => a + p.suma, 0);
    const odj = samoOdjeli();
    const otv = starije || stare.some(g => s.has(g)), samoStare = iz.length && iz.every(g => g < MJERENE_OD);
    return `<p class="pp-nap">Dodirni godinu da se na karti pokaže šta je te godine izgorjelo. Možeš izabrati više godina.</p>
      ${stubci(nove, s)}
      <div class="pp-red"><button type="button" class="pp-dug" onclick="USFPozari.postavi('sve')">Sve od ${MJERENE_OD}.</button><button type="button" class="pp-dug" onclick="USFPozari.postavi('nista')"${s.size ? '' : ' disabled'}>Poništi izbor</button></div>
      <details class="pp-st"${otv ? ' open' : ''} ontoggle="USFPozari.starije(this.open)"><summary>Starije godine (${stare[stare.length - 1] || ''}–${stare[0] || ''})</summary>
        <p class="pp-nap">Obris postoji samo za izgorjelu šumu (bez Cazina, Bužima i Velike Kladuše). Od 2001. se vide i tačke gdje je satelit zabilježio vatru — njihova granica nije mjerena.</p>
        <div class="pp-cip">${stare.map(g => `<button type="button" class="${s.has(g) ? 'on' : ''}" style="--pb:${boja(g)}" aria-pressed="${s.has(g)}" onclick="USFPozari.prebaci(${g})">${g}<small>${haGod(g) >= 1 ? haTxt(haGod(g)) + ' ha' : D.tacke[g] ? 'tačke' : '0 ha'}</small></button>`).join('')}</div></details>
      ${iz.filter(g => D.godine[g].bs > 0.15).map(g => `<p class="pp-nap pp-paz">⚠ ${g}.: za ${Math.round(D.godine[g].bs * 100)} % požara u kantonu nema čistog snimka. Tamo je prikazan grub obris EFFIS (crtkano) ili samo mjesto detekcije, pa je godina potcijenjena.</p>`).join('')}
      ${iz.length ? `<div class="pk-seg pp-seg" role="group" aria-label="Šta prikazati"><button type="button" class="${odj ? '' : 'on'}" aria-pressed="${!odj}" onclick="USFPozari.nacin(false)">Sve opožareno</button><button type="button" class="${odj ? 'on' : ''}" aria-pressed="${odj}" onclick="USFPozari.nacin(true)">Samo u odjelima</button></div>${odj ? htmlOdjeli(ha) : ''}` : ''}
      ${iz.length && !odj ? `<div class="pp-zbir"><b>${haTxt(ha)} ha</b><span>požara: ${pz.length} · ${iz.length > 4 ? iz.length + ' godina' : iz.join('., ') + '.'}${samoStare ? ' · samo šuma' : ' · šuma ' + haTxt(sm) + ' ha'}${uOdjelimaTxt()}</span>
        <button type="button" class="pp-dug gl" onclick="USFPozari.naKartu()">🗺 Prikaži na karti</button></div>
        ${pz.length ? `<div class="pp-lista"><h5>Najveći požari</h5>${pz.slice(0, listaN).map(p => `<button type="button" style="--pb:${boja(p.g)}" onclick="USFPozari.idi(${p.i})"><i></i><span><b>${p.opc || 'USK'}</b><small>${datumi(p)}</small></span><em>${haTxt(p.ha)} ha</em></button>`).join('')}${pz.length > listaN ? `<button type="button" class="pp-dug" onclick="USFPozari.jos()">Prikaži još (${pz.length - listaN})</button>` : ''}</div>` : ''}` : ''}
      <p class="pp-nap">Od 2017. obris je izmjeren na snimcima Sentinel-2 i zadržan samo gdje ga potvrđuje toplotna detekcija (NASA FIRMS) ili EFFIS. Dio manjih ploha može biti njiva ili sječina uz mjesto detekcije. Obuhvata šumu, šikaru i travu; površine ispod pola hektara nisu uključene.${nove.length ? ' Zadnji snimak: ' + (D.godine[nove[nove.length - 1]].do || '').split('-').reverse().map(Number).join('. ') + '.' : ''}</p>`;
  }
  const uOdjelimaTxt = () => { const r = odjeli(); return r ? ' · u odjelima ' + haTxt(r.reduce((a, z) => a + z.d.reduce((b, x) => b + x.ha, 0), 0)) + ' ha' : ''; };
  let grO = [];
  function htmlOdjeli(sve) {
    if (!imaOdjela()) { const z = typeof _khGranicaZapis === 'function' ? _khGranicaZapis() : null; return `<div class="pp-zbir"><span>Za ovo su potrebne granice odjela (sloj „Granice taksacije”), a nisu na ovom uređaju.</span><button type="button" class="pp-dug gl" onclick="${z ? `_khSrvAkcija('${String(z.id).replace(/[^\w-]/g, '')}')` : 'openUcitajKmlSection()'}">Preuzmi granice odjela</button></div>`; }
    const r = odjeli(); if (!r) return '<div class="pp-zbir"><span>⏳ Računam preklapanje s odjelima…</span></div>';
    grO = OD.poOdjelima(r); const ha = grO.reduce((a, g) => a + g.ha, 0), ods = new Set(r.flatMap(z => z.d.map(x => x.o))).size;
    if (!r.length) return '<div class="pp-zbir"><b>0 ha</b><span>U izabranim godinama nije gorjelo ni u jednom odjelu iz sloja.</span></div>';
    return `<div class="pp-zbir"><b>${haTxt(ha)} ha</b><span>u odjelima, od ukupno ${haTxt(sve)} ha · ${grO.length} odjela, ${ods} odsjeka · požara: ${r.length}</span><div class="pp-red" style="margin:0"><button type="button" class="pp-dug gl" onclick="USFPozari.naKartu()">🗺 Prikaži na karti</button><button type="button" class="pp-dug" onclick="USFPozari.tabela()">⤓ Tabela</button></div></div>
      <div class="pp-lista"><h5>Po odjelima</h5>${grO.slice(0, listaO).map((g, i) => `<button type="button" style="--pb:${boja(Math.max(...g.god))}" onclick="USFPozari.idiOdjel(${i})"><i></i><span><b>${g.odjel ? 'Odjel ' + g.odjel : 'Bez broja' + (g.opc ? ' (' + g.opc + ')' : '')}</b><small>${[...g.ods].filter(([o]) => o.odsjek).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([o, h]) => o.odsjek + ' ' + haTxt(h)).join(', ') || g.ods.size + (g.ods.size === 1 ? ' poligon' : ' poligona')} · ${[...g.god].sort().join('., ')}.</small></span><em>${haTxt(g.ha)} ha</em></button>`).join('')}${grO.length > listaO ? `<button type="button" class="pp-dug" onclick="USFPozari.josOdjela()">Prikaži još (${grO.length - listaO})</button>` : ''}</div>
      <p class="pp-nap">Slova su odsjeci s hektarima. „Bez broja” su poligoni koji u fajlu granica nemaju upisan odjel. Mjesto koje je gorjelo u dvije godine računa se u obje. Na karti je bojom označen samo dio u odjelima, a crtkano ostatak požara. Obris požara je tačan na oko 20 m, pa uske trake uz samu granicu odjela mogu biti samo odstupanje.</p>`;
  }
  function tabela() {
    const r = odjeli(); if (!r || !r.length) return; const n = v => String(Math.round(v * 100) / 100).replace('.', ','), c = v => '"' + String(v).replace(/"/g, '""') + '"';
    const red = r.flatMap(z => z.d.map(x => ({ z, x }))).sort((a, b) => String(a.x.o.odjel).localeCompare(String(b.x.o.odjel), 'bs', { numeric: true }) || String(a.x.o.odsjek).localeCompare(String(b.x.o.odsjek)) || a.z.p.g - b.z.p.g);
    _izvozFajl('pozari_po_odjelima.csv', '\ufeff' + ['Odjel;Odsjek;Gazdinska klasa;Godina;Kada;Izgorjelo u odsjeku (ha);Površina odsjeka (ha);Udio (%);Cijeli požar (ha);Općina;Izvor'].concat(red.map(({ z: { p }, x }) => [c(x.o.odjel), c(x.o.odsjek), c(x.o.klasa), p.g, c(datumi(p)), n(x.ha), n(x.o.ha), n(Math.min(100, x.ha / x.o.ha * 100)), n(p.ha), c(p.opc), c(IZVORI[p.iz].ime)].join(';'))).join('\r\n'), 'text/csv', 'Požari po odjelima');
  }
  function idiOdjel(i) { const g = grO[i]; if (!g) return; if (!jeUkljucen()) _poziToggle(true); switchMainTab('karta'); setTimeout(() => map.fitBounds([[g.bb.s, g.bb.w], [g.bb.n, g.bb.e]], { padding: [40, 60], maxZoom: 16 }), 80); }
  function render() { const h = typeof document !== 'undefined' && document.getElementById('poz-god-izbor'); if (h) { h.innerHTML = html(); if (!D && !greska) ucitaj().then(osvjezi, render); } }
  function osvjezi() { crtaj(); render(); }
  function promjena(l) {
    spremi(l);
    if (l.length && !jeUkljucen() && typeof _poziToggle === 'function') _poziToggle(true);
    if (typeof _poziOpozOn === 'function' && l.length && !_poziOpozOn()) _poziOpozToggle(true);
    if (typeof _povGodRenderSve === 'function') _povGodRenderSve(); else osvjezi();
  }
  function prebaci(g) { const s = new Set(izabrane()); if (s.has(g)) s.delete(g); else { root.USFKlase.otkrij('pozgod', g); s.add(g); if (typeof _povGodUcitajIzabranu === 'function') _povGodUcitajIzabranu(g); } promjena([...s]); }
  function postavi(sta) { promjena(sta === 'sve' ? [...izabrane().filter(g => g < MJERENE_OD), ...Object.keys(D.godine).map(Number).filter(g => g >= MJERENE_OD)] : []); }
  function granice(l) { const b = { s: 90, w: 180, n: -90, e: -180 }; l.forEach(p => { b.s = Math.min(b.s, p.bb.s); b.w = Math.min(b.w, p.bb.w); b.n = Math.max(b.n, p.bb.n); b.e = Math.max(b.e, p.bb.e); }); return [[b.s, b.w], [b.n, b.e]]; }
  function pogled(l) { switchMainTab('karta'); if (l.length) setTimeout(() => map.fitBounds(granice(l), { padding: [40, 60], maxZoom: 15 }), 80); }
  function idi(i) { const p = D && D.pozari[i]; if (!p) return; root.USFKlase.otkrij('pozgod', p.g); promjena([...izabrane(), p.g]); pogled([p]); }

  root.USFPozari = {
    ucitaj, crtaj, render, osviStil, prebaci, postavi, idi, izabrane, mjerenoDo, imaMjereno, boja,
    naKartu: () => { if (!jeUkljucen()) _poziToggle(true); pogled(samoOdjeli() && R && R.length ? OD.poOdjelima(R) : prikazani()); },
    // sloj granica odjela učitan, zamijenjen ili uklonjen
    sloj: () => { if (jeUkljucen() && samoOdjeli() || document.getElementById('pozari-panel')?.classList.contains('show')) osvjezi(); },
    nacin, tabela, idiOdjel, josOdjela: () => { listaO += 20; render(); },
    starije: o => { starije = o; }, jos: () => { listaN += 20; render(); }, ponovo: () => { greska = ''; render(); },
    legenda: () => D && jeUkljucen() && samoOdjeli() && imaOdjela() ? (h => izabrane().filter(g => D.godine[g]).sort((a, b) => b - a).map(g => ({ g, boja: boja(g), ha: h[g] || 0, odj: true })))((R || []).reduce((a, z) => { a[z.p.g] = (a[z.p.g] || 0) + z.d.reduce((s, x) => s + x.ha, 0); return a; }, {}))
      : D && jeUkljucen() ? izabrane().filter(g => D.godine[g]).sort((a, b) => b - a).map(g => ({ g, boja: boja(g), ha: haGod(g), tacke: !!D.tacke[g] })) : [],
    zaOdsjek: prsteni => ucitaj().then(d => uPoligonu(d.pozari, prsteni)),
    izvoz: () => samoOdjeli() && imaOdjela() && R ? uGodini(R).flatMap(z => z.d.filter(x => OD.oblik(z, x).length).map(x => ({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: poligoni(OD.oblik(z, x)).map(pl => pl.map(r => { const c = r.map(([la, lo]) => [lo, la]); return c.concat([c[0]]); })) },
      properties: { naziv: 'Odjel ' + OD.ime(x.o) + ' – požar ' + datumi(z.p), tip: 'opožareno u odjelu', odjel: x.o.odjel, odsjek: x.o.odsjek, godina: z.p.g, ha: Math.round(x.ha * 100) / 100, _boja: boja(z.p.g) } }))) : prikazani().map(p => ({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: poligoni(p.prsteni).map(pl => pl.map(r => { const c = r.map(([la, lo]) => [lo, la]); return c.concat([c[0]]); })) },
      properties: { naziv: 'Požar ' + datumi(p), tip: 'opožarena površina', godina: p.g, ha: p.ha, suma_ha: p.suma, opcina: p.opc, izvor: IZVORI[p.iz].ime, _boja: boja(p.g) } })),
    _test: { boja, prsten, obuhvat, unutra, raspakuj, poligoni, uPoligonu, haTxt, datumi }
  };
  if (typeof map !== 'undefined' && typeof _kartaKlikIzvor === 'function') {
    _kartaKlikIzvor(ll => prikazani().filter(p => ll.lat >= p.bb.s && ll.lat <= p.bb.n && ll.lng >= p.bb.w && ll.lng <= p.bb.e && unutra(ll.lat, ll.lng, p.prsteni)).sort((a, b) => b.g - a.g).slice(0, 1).map(p => ({ vrsta: 'poligon', pov: 0, otvori: at => kartica(p, at) })));
    map.on('moveend', natpisi); map.on('zoomend', debljina);
  }
  if (typeof root.addEventListener === 'function') root.addEventListener('usf-opcine', () => { listaN = 6; osvjezi(); });
  if (typeof module !== 'undefined') module.exports = root.USFPozari;
})(typeof window !== 'undefined' ? window : globalThis);

// Nadogradnja projektovanja šumskog puta (v5.4.0): područja koja trasa zaobilazi, propusti na jarcima (sliv iz DEM-a)
// i iskolčenje trase na terenu uz GPS. Računski dio je čist (Node test put-teren.test.js); geodezija iz road-design.js.
(function (root) {
  'use strict';
  const RD = typeof module !== 'undefined' && typeof require === 'function' ? require('./road-design.js') : root;
  const hav = (a, b) => (RD.rdHaversine || rdHaversine)(a.lat, a.lon, b.lat, b.lon);
  const naTrasi = (p, la, lo) => (RD.rdNaTrasi || rdNaTrasi)(p, la, lo);
  const stacionaze = (p, k) => (RD.rdStacionaze || rdStacionaze)(p, k);

  // ── Područja koja se zaobilaze ───────────────────────────────────────
  function uPrstenu(r, la, lo) {
    let u = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[0] > la) !== (b[0] > la) && lo < (b[1] - a[1]) * (la - a[0]) / (b[0] - a[0]) + a[1]) u = !u; }
    return u;
  }
  const strana3 = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  function sijekuSe(p, q, a, b) {
    const s1 = strana3(p[1], p[0], q[1], q[0], a[1], a[0]), s2 = strana3(p[1], p[0], q[1], q[0], b[1], b[0]);
    const s3 = strana3(a[1], a[0], b[1], b[0], p[1], p[0]), s4 = strana3(a[1], a[0], b[1], b[0], q[1], q[0]);
    return s1 * s2 < 0 && s3 * s4 < 0;
  }
  // zone [{naziv, ring:[[lat,lon]…]}] → { n, u(lat, lon) → naziv|null, sijece(a, b) → naziv|null } (a, b = {lat, lon})
  function zonaTest(zone) {
    const Z = (zone || []).filter(z => z.ring && z.ring.length > 2).map(z => {
      let s = 90, n = -90, w = 180, e = -180;
      z.ring.forEach(([la, lo]) => { s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, lo); e = Math.max(e, lo); });
      return { naziv: z.naziv || 'Područje', r: z.ring, s, n, w, e };
    });
    const u = (la, lo) => { for (const z of Z) if (la >= z.s && la <= z.n && lo >= z.w && lo <= z.e && uPrstenu(z.r, la, lo)) return z.naziv; return null; };
    const sijece = (a, b) => {
      const s = Math.min(a.lat, b.lat), n = Math.max(a.lat, b.lat), w = Math.min(a.lon, b.lon), e = Math.max(a.lon, b.lon);
      for (const z of Z) {
        if (n < z.s || s > z.n || e < z.w || w > z.e) continue;
        if (uPrstenu(z.r, a.lat, a.lon) || uPrstenu(z.r, b.lat, b.lon)) return z.naziv;
        for (let i = 0, j = z.r.length - 1; i < z.r.length; j = i++) if (sijekuSe([a.lat, a.lon], [b.lat, b.lon], z.r[j], z.r[i])) return z.naziv;
      }
      return null;
    };
    return { n: Z.length, u, sijece };
  }
  // Nazivi područja koja trasa ipak presijeca (ručno uređena trasa); postojeći put (oba kraja ex) se ne računa
  function presjeciZona(path, T) {
    const s = new Set();
    for (let i = 1; T.n && i < path.length; i++) { if (path[i].ex && path[i - 1].ex) continue; const z = T.sijece(path[i - 1], path[i]); if (z) s.add(z); }
    return [...s];
  }

  // ── Oticanje: mreža visina → D8 smjer i sliv (ćelija) ────────────────
  // Plitke jame (šum DEM-a) se popune (priority-flood); jame dublje od `ponor` m ostaju ponori (vrtače u kršu) i vodu gutaju.
  function oticanje(h, W, H, ponor) {
    const N = W * H, D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const rub = i => { const x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) return true; for (const [dx, dy] of D) if (Number.isNaN(h[i + dx + dy * W])) return true; return false; };
    const popuni = sjeme => {
      const f = new Float64Array(N).fill(NaN), vid = new Uint8Array(N), hp = [];
      const push = i => { hp.push(i); let c = hp.length - 1; while (c) { const p = (c - 1) >> 1; if (f[hp[p]] <= f[hp[c]]) break; [hp[p], hp[c]] = [hp[c], hp[p]]; c = p; } };
      const pop = () => { const r = hp[0], z = hp.pop(); if (hp.length) { hp[0] = z; let c = 0; for (;;) { let m = c, l = 2 * c + 1; if (l < hp.length && f[hp[l]] < f[hp[m]]) m = l; if (l + 1 < hp.length && f[hp[l + 1]] < f[hp[m]]) m = l + 1; if (m === c) break; [hp[m], hp[c]] = [hp[c], hp[m]]; c = m; } } return r; };
      for (let i = 0; i < N; i++) { if (Number.isNaN(h[i])) { vid[i] = 1; continue; } if (rub(i) || (sjeme && sjeme[i])) { f[i] = h[i]; vid[i] = 1; push(i); } }
      while (hp.length) {
        const i = pop(), x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of D) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= W || b >= H) continue; const j = b * W + a; if (vid[j]) continue; vid[j] = 1; f[j] = Math.max(h[j], f[i] + 1e-4); push(j); }
      }
      return f;
    };
    let f = popuni(null), sj = null;
    for (let i = 0; i < N; i++) {
      if (!(f[i] - h[i] > ponor)) continue;
      const x = i % W, y = (i / W) | 0; let min = true;
      for (const [dx, dy] of D) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H && h[b * W + a] < h[i]) { min = false; break; } }
      if (min) { sj = sj || new Uint8Array(N); sj[i] = 1; }
    }
    if (sj) f = popuni(sj);
    const prima = new Int32Array(N).fill(-1), acc = new Float64Array(N), otv = new Uint8Array(N), red = [];
    for (let i = 0; i < N; i++) {
      if (Number.isNaN(f[i])) continue;
      red.push(i); acc[i] = 1; if (rub(i)) otv[i] = 1;
      if (sj && sj[i]) continue;
      const x = i % W, y = (i / W) | 0; let naj = 0;
      for (const [dx, dy] of D) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= W || b >= H) continue; const j = b * W + a, s = (f[i] - f[j]) / (dx && dy ? Math.SQRT2 : 1); if (s > naj) { naj = s; prima[i] = j; } }
    }
    red.sort((a, b) => f[b] - f[a]);
    for (const i of red) { const j = prima[i]; if (j >= 0) { acc[j] += acc[i]; if (otv[i]) otv[j] = 1; } }
    return { prima, acc, otv, ponora: sj ? sj.reduce((a, b) => a + b, 0) : 0 };
  }

  const CIJEVI = [500, 600, 800, 1000, 1200, 1500];
  // Racionalna metoda: Q = C·i·A/360 (mm/h, ha → m³/s); cijev puna pri 2,5 m/s. Samo ORIJENTACIONO.
  function cijev(ha, kisa, C) {
    const q = (C == null ? 0.35 : C) * kisa * ha / 360, d = Math.sqrt(4 * q / (Math.PI * 2.5)) * 1000;
    return { q, d: CIJEVI.find(x => x >= d) || null };
  }
  // Mjesta gdje trasa siječe jarak sa slivom ≥ minHa → [{dist, lat, lon, elev, ha, otvoren, do?}] (do = trasa ide uz jarak do te stacionaže)
  function propusti(path, visina, opc) {
    const o = Object.assign({ minHa: 5, celija: 30, pad: 2000, maks: 300, ponor: 6 }, opc);
    if (!path || path.length < 2) return [];
    let s = 90, n = -90, w = 180, e = -180;
    path.forEach(p => { s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); });
    const mLa = 111320, mLo = 111320 * Math.cos((s + n) / 2 * Math.PI / 180);
    s -= o.pad / mLa; n += o.pad / mLa; w -= o.pad / mLo; e += o.pad / mLo;
    const c = Math.max(o.celija, (n - s) * mLa / o.maks, (e - w) * mLo / o.maks), W = Math.ceil((e - w) * mLo / c), H = Math.ceil((n - s) * mLa / c), h = new Float64Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = visina(n - (y + 0.5) * c / mLa, w + (x + 0.5) * c / mLo); h[y * W + x] = Number.isFinite(v) ? v : NaN; }
    const t = oticanje(h, W, H, o.ponor), haC = c * c / 1e4, prag = o.minHa / haC;
    const cel = p => [Math.floor((p.lon - w) * mLo / c), Math.floor((n - p.lat) * mLa / c)];
    const uz = [], ex = []; let kum = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], d = hav(a, b), k = Math.max(1, Math.ceil(d / (c / 4)));
      for (let j = i === 1 ? 0 : 1; j <= k; j++) { const f = j / k; uz.push({ dist: kum + d * f, lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, elev: a.elev + (b.elev - a.elev) * f }); ex.push(!!(a.ex && b.ex)); }
      kum += d;
    }
    const pog = []; let pr = null;
    uz.forEach((p, i) => {
      const [x, y] = cel(p), id = y * W + x; let naj = t.acc[id], gdje = id;
      // dijagonalan korak trase preko dijagonalnog toka ne dodirne nijednu ćeliju jarka — provjeri vezu između druge dvije
      if (pr && Math.abs(x - pr[0]) === 1 && Math.abs(y - pr[1]) === 1) { const c1 = pr[1] * W + x, c2 = y * W + pr[0]; if (t.prima[c1] === c2 && t.acc[c1] > naj) { naj = t.acc[c1]; gdje = c1; } if (t.prima[c2] === c1 && t.acc[c2] > naj) { naj = t.acc[c2]; gdje = c2; } }
      pr = [x, y];
      if (naj >= prag && !ex[i]) pog.push({ ...p, ha: naj * haC, otvoren: !!t.otv[gdje] });
    });
    // Jedan propust po VRHU sliva: grupa se zatvara kad sliv padne ispod pola vrha (ili prekid > 2 ćelije), nova počinje tek kad
    // ponovo naraste > 2× — inače bi padina sa slivom iznad praga spojila susjedne jarke u jedan.
    const out = []; let z = null, dno = 0, zadnji = -1e9;
    for (const p of pog) {
      const prekid = p.dist - zadnji > 2 * c; zadnji = p.dist;
      if (z && !prekid && p.ha >= z.ha / 2) { if (p.ha > 2 * z.ha) z._o = p.dist; if (p.ha > z.ha) Object.assign(z, p); z._k = p.dist; continue; }
      if (z) { z = null; dno = p.ha; if (!prekid) continue; }
      if (prekid || p.ha > 2 * dno) { z = { ...p, _o: p.dist, _k: p.dist }; out.push(z); } else dno = Math.min(dno, p.ha);
    }
    return out.map(z => { const r = { dist: z.dist, lat: z.lat, lon: z.lon, elev: z.elev, ha: z.ha, otvoren: z.otvoren }; if (z._k - z._o > 5 * c) { r.od = z._o; r.do = z._k; } return r; });
  }

  // ── Iskolčenje ───────────────────────────────────────────────────────
  // Kolci na svakih `korak` m + kraj + propusti; id = stacionaža u dm. nagib = uzdužni (±%) do sljedećeg kolca.
  function kolci(path, korak, prop) {
    const l = stacionaze(path, korak).map(s => ({ ...s }));
    (prop || []).forEach(p => { const b = l.find(s => Math.abs(s.dist - p.dist) < 2); if (b) b.propust = p; else l.push({ dist: p.dist, lat: p.lat, lon: p.lon, elev: p.elev, propust: p }); });
    l.sort((a, b) => a.dist - b.dist);
    l.forEach((k, i) => { k.id = String(Math.round(k.dist * 10)); const z = l[i + 1]; if (z) { k.doSlj = z.dist - k.dist; k.nagib = k.doSlj > 0.5 ? (z.elev - k.elev) / k.doSlj * 100 : null; } });
    return l;
  }
  // Položaj prema osi: { dist, r (m), strana 'L'|'D' gledano u smjeru stacionaže, elev, az }
  function polozaj(path, la, lo) {
    const t = naTrasi(path, la, lo); if (!t) return null;
    const a = path[t.i - 1], b = path[t.i], cos = Math.cos(la * Math.PI / 180);
    const x = strana3(a.lon * cos, a.lat, b.lon * cos, b.lat, lo * cos, la);
    return { dist: t.dist, r: t.r, strana: x > 0 ? 'L' : 'D', elev: t.elev, az: t.az };
  }
  // Prosjek zadnjih fiksova (težina 1/tačnost²) — jedan fiks pod krošnjom odskače po nekoliko metara
  // samo fiksovi uz zadnji (≤ tačnost, najmanje 4 m): oni iz hodanja do kolca bi povukli prosjek unazad
  function prosjek(svi) {
    const z = svi[svi.length - 1], fiksovi = svi.filter(f => hav({ lat: f.la, lon: f.lo }, { lat: z.la, lon: z.lo }) <= Math.max(4, z.ac || 10));
    let s = 0, la = 0, lo = 0, ac = 0;
    fiksovi.forEach(f => { const w = 1 / Math.max(1, f.ac || 10) ** 2; s += w; la += f.la * w; lo += f.lo * w; ac += (f.ac || 10) * w; });
    return s ? { la: la / s, lo: lo / s, ac: ac / s, n: fiksovi.length } : null;
  }

  const cisto = { zonaTest, presjeciZona, oticanje, cijev, propusti, kolci, polozaj, prosjek };
  if (typeof module !== 'undefined') module.exports = cisto;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  // ═════ Aplikacija (koristi globalne _rd* funkcije iz index.html) ═════
  const KZ = 'usf_rd_zone', KI = 'usf_rd_iskolcenje', KK = 'usf_rd_kisa';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const citaj = (k, z) => { try { return JSON.parse(localStorage.getItem(k)) || z; } catch (e) { return z; } };
  const pisi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { showToast('⚠ Nema mjesta za čuvanje — oslobodi prostor (Postavke → Memorija)'); return false; } };
  const st = m => rdStacionazaTxt(m);
  function pane() { if (!map.getPane('rdPutPane')) { map.createPane('rdPutPane'); const p = map.getPane('rdPutPane'); p.style.zIndex = '417'; p.style.pointerEvents = 'none'; } return 'rdPutPane'; }

  // ── Područja koja se zaobilaze ──
  let zGrp = null;
  const zone = () => citaj(KZ, []), aktivne = () => zone().filter(z => z.on !== false);
  const test = () => zonaTest(aktivne());
  function crtajZone() {
    if (zGrp) map.removeLayer(zGrp);
    zGrp = L.layerGroup(aktivne().map(z => L.polygon(z.ring, { pane: pane(), color: '#ef4444', weight: 2.5, dashArray: '7 5', fillColor: '#ef4444', fillOpacity: 0.16, interactive: false }))).addTo(map);
  }
  function renderZone() {
    const el = document.getElementById('rd-zone'); if (!el) return;
    const l = zone();
    el.innerHTML = l.map(z => `<div class="rdz"><button class="rdz-n" onclick="USFPut.zonaPokazi('${z.id}')">🚫 ${esc(z.naziv)} <small>${br(z.ha, 2)} ha</small></button><label class="ng-switch" aria-label="Zaobiđi ovo područje"><input type="checkbox" ${z.on !== false ? 'checked' : ''} onchange="USFPut.zonaPrekidac('${z.id}',this.checked)"><span></span></label><button class="rdz-x" onclick="USFPut.zonaBrisi('${z.id}')" aria-label="Obriši područje">🗑</button></div>`).join('')
      + `<button class="rd-dodaj" onclick="USFPut.zonaNacrtaj()">✏ Nacrtaj područje koje trasa ne smije preći</button>${l.length ? '' : '<p class="set-nap">Npr. izvor, klizište, močvara, zaštićena šuma, spomenik. Postojeći put kroz područje i dalje smije.</p>'}`;
  }
  async function zonaNacrtaj() {
    if (!window.USFPrimka || !USFPrimka.nacrtaj) { showToast('⚠ Crtanje nije dostupno'); return; }
    if (!map.getPane('primkaPane')) { map.createPane('primkaPane'); map.getPane('primkaPane').style.zIndex = '414'; map.getPane('primkaPane').style.pointerEvents = 'none'; }
    switchMainTab('karta');
    const r = await USFPrimka.nacrtaj({ naslov: '🚫 Područje koje trasa zaobilazi', boja: '#ef4444' });
    if (r && r.length > 2) {
      const ring = r.map(q => Array.isArray(q) ? [q[0], q[1]] : [q.lat, q.lng]), l = zone();
      const nm = await _dlgPrompt('Naziv područja:', 'Područje ' + (l.length + 1), { title: '🚫 Zaobiđi područje', okLabel: 'Sačuvaj' });
      if (nm != null) { l.push({ id: 'z' + Date.now().toString(36), naziv: String(nm).trim().slice(0, 40) || 'Područje', ring, ha: npPovrsina(ring) / 1e4, on: true }); if (pisi(KZ, l)) { crtajZone(); showToast('🚫 Trasa će zaobići: ' + l[l.length - 1].naziv + (_rdResultPath ? ' — ponovo generiši trasu' : '')); } }
    }
    openPutSection();
  }
  function zonaPrekidac(id, on) { const l = zone(), z = l.find(x => x.id === id); if (!z) return; z.on = !!on; pisi(KZ, l); crtajZone(); renderZone(); }
  async function zonaBrisi(id) { const l = zone(), z = l.find(x => x.id === id); if (!z || !await _dlgConfirm('Obrisati područje „' + z.naziv + '”?', { danger: true })) return; pisi(KZ, l.filter(x => x.id !== id)); crtajZone(); renderZone(); }
  function zonaPokazi(id) { const z = zone().find(x => x.id === id); if (!z) return; if (z.on === false) zonaPrekidac(id, true); switchMainTab('karta'); map.fitBounds(L.latLngBounds(z.ring).pad(0.5)); }

  // ── Propusti ──
  const kisa = () => { const v = +citaj(KK, 60); return v >= 10 && v <= 300 ? v : 60; };
  const opisCijevi = ha => { const c = cijev(ha, kisa()); return c.d ? 'Ø ' + br(c.d) + ' mm' : 'most / pločasti propust'; };
  const sliv = p => (p.otvoren ? '≥ ' : '') + br(p.ha, p.ha < 10 ? 1 : 0) + ' ha';
  // Računa se jednom po trasi (path._propusti); ručna izmjena trase ga poništi.
  function propustiZa(path) { if (!path._propusti) { try { path._propusti = propusti(path, _rdVisina); } catch (e) { console.warn('propusti', e); path._propusti = []; } } return path._propusti; }
  function propustiHtml(l) {
    return `<details class="rd-prop-d"><summary>Propusti za vodu <small>${l.length ? l.length + (l.length === 1 ? ' mjesto' : ' mjesta') + ' gdje trasa siječe jarak' : 'nema većih jaraka'}</small></summary>
      ${l.length ? `<label class="rd-prop-v"><input type="checkbox" ${vid() ? 'checked' : ''} onchange="USFPut.propustiVid(this.checked)"> Označi ih na karti</label>` : ''}
      ${l.map((p, i) => `<div class="rd-krit"><div><b>P${i + 1} · ${st(p.dist)} · ${opisCijevi(p.ha)}</b><small>sliv ${sliv(p)}${p.do ? ' · ⚠ trasa ide uz jarak ' + st(p.od) + ' – ' + st(p.do) : ''}</small></div><button onclick="USFPut.propustPokazi(${i})">🔍 Pokaži</button></div>`).join('') || '<div class="rd-badge ok">Trasa ne siječe jarak sa slivom većim od 5 ha</div>'}
      <label class="rd-in rd-kisa"><span>Mjerodavna kiša (mm/h)</span><input type="number" min="10" max="300" step="5" value="${kisa()}" inputmode="numeric" onchange="USFPut.kisaPostavi(this.value)"></label>
      <div class="rd-pop-nap">Prečnik je orijentacioni (racionalna metoda, C = 0,35, protok 2,5 m/s, najmanje Ø 500). U kršu voda ponire, pa propust provjeri na terenu.</div></details>`;
  }
  function propustiPrikazi() {
    const el = document.getElementById('rd-propusti'), path = _rdResultPath; if (!el || !path) return;
    el.innerHTML = '<div class="rd-pop-nap">⏳ Tražim jarke koje trasa siječe…</div>';
    setTimeout(() => {
      if (path !== _rdResultPath) return;
      const l = propustiZa(path), e2 = document.getElementById('rd-propusti'); if (e2) { const o = e2.querySelector('details')?.open; e2.innerHTML = propustiHtml(l); if (o) e2.querySelector('details').open = true; }
      naKarti(l);
    }, 40);
  }
  // Oznake propusta na karti su zadano isključene (na dugoj trasi ih je mnogo i zaklanjaju je); uključuju se u listi propusta
  let mGrp = null;
  const vid = () => citaj('usf_rd_prop_karta', false) === true;
  function naKarti(l) { if (mGrp) { mGrp.remove(); if (_rdResultLayer) _rdResultLayer.removeLayer(mGrp); mGrp = null; } if (vid() && l && l.length && _rdResultLayer && !_rdEd) mGrp = propustiMarkeri(l).addTo(_rdResultLayer); }
  function propustiVid(on) { pisi('usf_rd_prop_karta', !!on); if (_rdResultPath) naKarti(propustiZa(_rdResultPath)); }
  function propustiMarkeri(l) {
    return L.layerGroup(l.map((p, i) => L.marker([p.lat, p.lon], { interactive: false, keyboard: false, zIndexOffset: 500, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="rd-prop">P${i + 1}</div>` }) })));
  }
  function propustPokazi(i) { const p = _rdResultPath && propustiZa(_rdResultPath)[i]; if (!p) return; switchMainTab('karta'); map.setView([p.lat, p.lon], Math.max(16, map.getZoom())); const k = L.circleMarker([p.lat, p.lon], { radius: 13, color: '#0369a1', weight: 4, fill: false, interactive: false }).addTo(map); setTimeout(() => k.remove(), 7000); showToast('Propust P' + (i + 1) + ' · ' + st(p.dist) + ' · sliv ' + sliv(p) + ' · ' + opisCijevi(p.ha)); }
  function kisaPostavi(v) { pisi(KK, Math.max(10, Math.min(300, +v || 60))); const el = document.getElementById('rd-propusti'); if (el && _rdResultPath) { el.innerHTML = propustiHtml(propustiZa(_rdResultPath)); el.querySelector('details').open = true; } }

  // ── Iskolčenje na terenu ──
  let I = null; // { id, r, path, lista, akt, t, grp, vod, fix:[], zadnji, zadT }
  const sve = () => citaj(KI, {}), zapis = id => { const z = sve()[id]; return z && z.k ? z : { korak: 20, k: {} }; };
  const spremi = (id, z) => { const s = sve(); s[id] = z; return pisi(KI, s); };
  const putanja = r => r.pts.map(p => ({ lat: p.la, lon: p.lo, elev: p.al }));
  const lista = (r, korak) => kolci(putanja(r), korak, r.propusti);
  function napredak(r) { const z = zapis(r.id), l = lista(r, z.korak); return { ima: l.filter(k => z.k[k.id]).length, uk: l.length }; }
  function kartica(r) { const n = napredak(r); return `<div class="rd-isk-red"><button class="glavno" onclick="USFPut.iskolci('${r.id}')">📍 ${n.ima ? 'Nastavi iskolčenje' : 'Iskolči na terenu'} <small>${n.ima} / ${n.uk} kolaca</small></button>${n.ima ? `<button onclick="USFPut.zapisnik('${r.id}')">⤓ Zapisnik</button>` : ''}</div>`; }

  function iskolci(id) {
    const r = _rdGetSavedRoutes().find(x => x.id === id); if (!r) return;
    kraj(true);
    if (typeof rdHaversine !== 'function') return;
    const z = zapis(id), l = lista(r, z.korak);
    I = { id, r, path: putanja(r), lista: l, akt: (l.find(k => !z.k[k.id]) || l[0]).id, fix: [], zadnji: null, zadT: 0, grp: L.layerGroup().addTo(map), vod: L.layerGroup().addTo(map) };
    if (typeof gpsOn !== 'undefined' && !gpsOn && typeof startGPS === 'function') startGPS();
    try { map.closePopup(); USFInv.zavrsi(); } catch (e) {}
    switchMainTab('karta'); document.body.classList.add('rd-isk-on');
    crtajKolce(); osvjezi(); I.t = setInterval(osvjezi, 1000); kadar();
  }
  function kraj(tiho) {
    if (!I) return; clearInterval(I.t); map.removeLayer(I.grp); map.removeLayer(I.vod); I = null;
    document.getElementById('rd-isk')?.remove(); document.body.classList.remove('rd-isk-on');
    if (!tiho) { _rdRenderSavedRoutes(); openPutSection(); _rdTab('sacuvane'); }
  }
  const akt = () => I.lista.find(k => k.id === I.akt);
  function kadar() {
    const k = akt(), b = L.latLngBounds([[k.lat, k.lon], [k.lat, k.lon]]), p = gps();
    if (p && hav({ lat: p.la, lon: p.lo }, k) < 1500) b.extend([p.la, p.lo]);
    const i = I.lista.indexOf(k); [I.lista[i - 1], I.lista[i + 1]].forEach(q => q && b.extend([q.lat, q.lon]));
    map.fitBounds(b, { paddingTopLeft: [40, 230], paddingBottomRight: [40, 120], maxZoom: 18 });
  }
  function gps() { const p = typeof lastP !== 'undefined' ? lastP : null; return p && Number.isFinite(p.la) ? p : null; }
  function crtajKolce() {
    if (!I) return; I.grp.clearLayers(); const z = zapis(I.id), bl = map.getZoom() >= 15;
    const ll = I.path.map(p => [p.lat, p.lon]);
    L.polyline(ll, { pane: pane(), color: '#0b1220', weight: 7, opacity: 0.6, interactive: false }).addTo(I.grp);
    L.polyline(ll, { pane: pane(), color: '#c4b5fd', weight: 3.5, interactive: false }).addTo(I.grp);
    I.lista.forEach(k => {
      const g = z.k[k.id], a = k.id === I.akt; if (!bl && !a && !g) return;
      if (g) { L.polyline([[k.lat, k.lon], [g.la, g.lo]], { pane: pane(), color: '#22c55e', weight: 2, interactive: false }).addTo(I.grp); }
      const poz = g ? [g.la, g.lo] : [k.lat, k.lon];
      L.circleMarker(poz, { pane: pane(), radius: a ? 9 : 5.5, color: '#0b1220', weight: 2, fillColor: g ? '#22c55e' : a ? '#facc15' : k.propust ? '#38bdf8' : '#e2e8f0', fillOpacity: 1, interactive: false }).addTo(I.grp);
    });
  }
  function osvjezi() {
    if (!I) return;
    let el = document.getElementById('rd-isk');
    if (!el) { el = document.createElement('div'); el.id = 'rd-isk'; el.setAttribute('role', 'status'); document.body.appendChild(el); L.DomEvent.disableClickPropagation(el); el.innerHTML = '<div class="ri-tij"></div><div class="ri-akc"></div>'; }
    const p = gps(), sad = Date.now(), k = akt(), z = zapis(I.id), g = z.k[k.id], i = I.lista.indexOf(k), slj = I.lista[i + 1];
    if (p && p !== I.zadnji) { I.zadnji = p; I.zadT = sad; I.fix.push({ la: p.la, lo: p.lo, ac: p.ac, t: sad }); }
    I.fix = I.fix.filter(f => sad - f.t < 10000);
    const svjez = p && sad - I.zadT < 15000;
    let gl, klasa = 'ceka', str = '', dod = '';
    I.vod.clearLayers();
    if (!svjez) gl = '<b class="ri-d">…</b><span>čekam GPS signal</span>';
    else {
      const ja = { lat: p.la, lon: p.lo }, d = hav(ja, k), o = polozaj(I.path, p.la, p.lo), prag = Math.max(3, p.ac || 0);
      klasa = d <= prag ? 'ok' : d <= prag * 3 ? 'blizu' : 'dalje';
      const az = rdAzimuth(p.la, p.lo, k.lat, k.lon), h = typeof _compassHeading !== 'undefined' && _compassHeading != null ? _compassHeading : null;
      str = `<svg class="ri-str" viewBox="0 0 24 24" style="transform:rotate(${(h != null ? az - h : az).toFixed(0)}deg)" aria-hidden="true"><path d="M12 2 20 21 12 16.5 4 21z"/></svg>`;
      gl = `<b class="ri-d">${d < 100 ? br(d, 1) : br(d)} m</b><span>do kolca · ${Math.round(az)}°${h == null ? ' od sjevera' : ''}</span>`;
      dod = `<div class="ri-red"><span>Osa trase</span><b>${o.r < 0.5 ? 'na osi' : br(o.r, 1) + ' m ' + (o.strana === 'L' ? 'lijevo' : 'desno')}</b><span>ja sam na</span><b>${st(o.dist)}</b></div>`;
      L.polyline([[p.la, p.lo], [k.lat, k.lon]], { pane: pane(), color: '#fff', weight: 3, dashArray: '2,7', lineCap: 'round', interactive: false }).addTo(I.vod);
    }
    const n = I.lista.filter(q => z.k[q.id]).length;
    el.className = klasa;
    el.firstChild.innerHTML = `<div class="ri-gl"><span class="ri-n">${g ? '✓' : '📍'} ${st(k.dist)}${k.kraj ? ' kraj' : ''}${k.propust ? ' · propust ' + opisCijevi(k.propust.ha) : ''}</span>${str}<button data-a="kraj" aria-label="Zatvori iskolčenje">✕</button></div>
      <div class="ri-sr">${gl}</div>${dod}
      <div class="ri-red"><span>Nagib do ${slj ? st(slj.dist) : 'kraja'}</span><b>${k.nagib == null ? '—' : (k.nagib >= 0 ? '▲ +' : '▼ −') + br(Math.abs(k.nagib), 1) + ' %'}</b><span>GPS ±${svjez ? Math.round(p.ac || 0) : '–'} m</span><b>${n} / ${I.lista.length}</b></div>`;
    // dugmad se crta samo pri promjeni stanja — inače bi osvježavanje svake sekunde pojelo dodir i zatvorilo izbor razmaka
    const kljuc = [k.id, !!g, z.korak].join('|'), akc = el.lastChild;
    if (akc.dataset.k !== kljuc) {
      akc.dataset.k = kljuc;
      akc.innerHTML = `<button data-a="pret" aria-label="Prethodni kolac" ${i ? '' : 'disabled'}>◀</button><button data-a="kolac" class="ok">${g ? '↺ Ponovo snimi' : '✓ Kolac zabijen'}</button><button data-a="slj" aria-label="Sljedeći kolac" ${slj ? '' : 'disabled'}>▶</button><button data-a="najb">Najbliži</button><select data-a="korak" aria-label="Razmak kolaca">${[10, 20, 25, 50, 100].map(v => `<option value="${v}"${v === z.korak ? ' selected' : ''}>na ${v} m</option>`).join('')}</select>`;
    }
    if (!el._vez) {
      el._vez = 1;
      el.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b || !I) return; const a = b.dataset.a, j = I.lista.indexOf(akt());
        if (a === 'kraj') kraj(); else if (a === 'kolac') zabij(); else if (a === 'pret') biraj(I.lista[j - 1]); else if (a === 'slj') biraj(I.lista[j + 1]); else if (a === 'najb') najblizi(); });
      el.addEventListener('change', e => { if (e.target.dataset.a !== 'korak' || !I) return; const q = zapis(I.id), d = akt().dist; q.korak = +e.target.value; spremi(I.id, q); I.lista = lista(I.r, q.korak); I.akt = I.lista.reduce((m, x) => Math.abs(x.dist - d) < Math.abs(m.dist - d) ? x : m).id; crtajKolce(); osvjezi(); });
    }
  }
  function biraj(k) { if (!k || !I) return; I.akt = k.id; crtajKolce(); osvjezi(); kadar(); }
  function najblizi() {
    const p = gps(); if (!p) { showToast('📍 Čekam GPS'); return; }
    const z = zapis(I.id), l = I.lista.filter(k => !z.k[k.id]); if (!l.length) { showToast('✓ Svi kolci su zabijeni'); return; }
    const ja = { lat: p.la, lon: p.lo }; biraj(l.reduce((m, k) => hav(ja, k) < hav(ja, m) ? k : m));
  }
  async function zabij() {
    const sesija = I, k = akt(), m = prosjek(I.fix), z0 = zapis(I.id);
    if (!m) { showToast('📍 Nema svježeg GPS-a — sačekaj signal'); return; }
    const d = hav({ lat: m.la, lon: m.lo }, k), pita = z0.k[k.id] ? 'Kolac ' + st(k.dist) + ' je već snimljen. Zamijeniti položaj?' : d > Math.max(10, 2 * m.ac) ? 'Od projektovanog mjesta si ' + br(d, 1) + ' m (GPS ±' + Math.round(m.ac) + ' m). Ipak snimiti kolac ' + st(k.dist) + ' ovdje?' : null;
    if (pita && !await _dlgConfirm(pita, { title: '📍 Kolac', okLabel: 'Snimi' })) return;
    if (I !== sesija) return; // u međuvremenu zatvoreno
    const o = polozaj(I.path, m.la, m.lo), z = zapis(I.id);
    z.k[k.id] = { la: +m.la.toFixed(7), lo: +m.lo.toFixed(7), ac: Math.round(m.ac * 10) / 10, os: Math.round((o.strana === 'L' ? -1 : 1) * o.r * 10) / 10, s: Math.round(k.dist * 10) / 10, t: new Date().toISOString() };
    if (!spremi(I.id, z)) return;
    const j = I.lista.indexOf(k), dalje = I.lista.slice(j + 1).find(q => !z.k[q.id]) || I.lista.find(q => !z.k[q.id]);
    showToast('✓ Kolac ' + st(k.dist) + (dalje ? ' — sljedeći ' + st(dalje.dist) : ' — cijela trasa je iskolčena'));
    if (dalje) biraj(dalje); else { crtajKolce(); osvjezi(); }
  }
  function zapisnik(id) {
    const r = _rdGetSavedRoutes().find(x => x.id === id); if (!r) return;
    const z = zapis(id), l = lista(r, z.korak), ids = new Set(l.map(k => k.id)), P = putanja(r);
    // kolci snimljeni uz drugi razmak ostaju u zapisniku
    Object.entries(z.k).forEach(([kid, g]) => { if (!ids.has(kid)) { const s = stacionaze(P, Math.max(0.1, g.s)).find(q => Math.abs(q.dist - g.s) < 0.2); if (s) l.push({ ...s, id: kid }); } });
    l.sort((a, b) => a.dist - b.dist);
    const yx = (la, lo) => { const m = wgsToMGI5(la, lo); return m ? [Math.round(m.y), Math.round(m.x)] : ['', '']; };
    const redovi = l.map(k => { const g = z.k[k.id]; return [st(k.dist), ...yx(k.lat, k.lon), Number.isFinite(k.elev) ? k.elev.toFixed(1) : '', k.nagib == null ? '' : k.nagib.toFixed(1), ...(g ? yx(g.la, g.lo) : ['', '']), g ? g.os : '', g ? g.ac : '', g ? new Date(g.t).toLocaleString('bs-BA') : '', k.propust ? 'propust, sliv ' + k.propust.ha.toFixed(1) + ' ha' : k.kraj ? 'kraj trase' : '']; });
    _izvozFajl('iskolcenje_' + String(r.nm).replace(/[^\w\-čćžšđČĆŽŠĐ]+/g, '_').slice(0, 40) + '_' + new Date().toISOString().slice(0, 10) + '.csv', _uCsv(['stacionaza', 'projekat_Y', 'projekat_X', 'visina_m', 'nagib_do_sljedeceg_pct', 'kolac_Y', 'kolac_X', 'odstupanje_od_ose_m (− lijevo, + desno)', 'gps_tacnost_m', 'vrijeme', 'napomena'], redovi), 'text/csv', 'Zapisnik iskolčenja — ' + r.nm);
  }
  function obrisi(id) { if (I && I.id === id) kraj(true); const s = sve(); if (s[id]) { delete s[id]; pisi(KI, s); } }
  if (typeof _kartaKlikIzvor === 'function') _kartaKlikIzvor((ll, kp) => !I ? [] : I.lista.map(k => { const q = map.latLngToContainerPoint([k.lat, k.lon]); return { vrsta: 'tacka', d: Math.hypot(q.x - kp.x, q.y - kp.y), otvori: () => biraj(k) }; }).filter(h => h.d <= 22));
  map.on('zoomend', () => { if (I) crtajKolce(); });

  root.USFPut = Object.assign(cisto, { test, crtajZone, renderZone, zonaNacrtaj, zonaPrekidac, zonaBrisi, zonaPokazi, propustiZa, propustiPrikazi, propustiMarkeri, naKarti, propustiVid, opisCijevi, propustPokazi, kisaPostavi, kartica, iskolci, kraj, zapisnik, obrisi });
})(typeof window !== 'undefined' ? window : globalThis);

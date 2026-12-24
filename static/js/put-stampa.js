// Štampa trase puta: elaborat u razmjeri (A4/A3, položeno) — rekapitulacija, situacija 1:N s MGI mrežom, uzdužni profil,
// tabela stacionaža i propusti. Crta se u milimetrima na canvas pa u višestrani PDF: isti fajl ide na štampač i na dijeljenje.
(function (root) {
  'use strict';
  const RAZMJERE = [500, 1000, 2000, 2500, 5000, 10000, 25000, 50000];
  // Listovi duž trase: svaki list nosi najduži komad koji staje u w × h (m), sljedeći počinje `prekl` m ranije.
  // T: [{ d, y, x }] gusto po dužini → [{ od, do, cy, cx }] (indeksi)
  function listovi(T, w, h, prekl) {
    const out = []; let s = 0;
    while (s < T.length - 1) {
      let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, e = s;
      for (let i = s; i < T.length; i++) {
        const a = Math.min(y0, T[i].y), b = Math.max(y1, T[i].y), c = Math.min(x0, T[i].x), d = Math.max(x1, T[i].x);
        if (i > s && (b - a > w || d - c > h)) break;
        y0 = a; y1 = b; x0 = c; x1 = d; e = i;
      }
      out.push({ od: s, do: e, cy: (y0 + y1) / 2, cx: (x0 + x1) / 2 });
      if (e >= T.length - 1) break;
      let n = e; while (n > s + 1 && T[e].d - T[n].d < prekl) n--;
      s = Math.max(n, s + 1);
    }
    return out;
  }
  // Najkrupnija standardna razmjera u kojoj sve staje na `n` listova
  function autoRazmjera(T, mmW, mmH, n = 1) { return RAZMJERE.find(R => listovi(T, mmW * R / 1000, mmH * R / 1000, 60).length <= n) || RAZMJERE[RAZMJERE.length - 1]; }
  // Prelomi nagiba: pojednostavljen profil (najveće odstupanje visine ≤ tol m) → dionice s jednim nagibom
  function dionice(D, H, tol) {
    const zad = new Set([0, D.length - 1]), st = [[0, D.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const v = Math.abs(H[i] - (H[a] + (H[b] - H[a]) * (D[i] - D[a]) / (D[b] - D[a] || 1))); if (v > m) { m = v; k = i; } } if (m > tol) { zad.add(k); st.push([a, k], [k, b]); } }
    const z = [...zad].sort((a, b) => a - b); return z.slice(1).map((b, i) => { const a = z[i], l = D[b] - D[a]; return { od: D[a], do: D[b], h0: H[a], h1: H[b], n: l > 0 ? (H[b] - H[a]) / l * 100 : 0 }; }).filter(q => q.do > q.od);
  }
  // Uvećanje visina: 10× je uobičajeno; manje samo ako raspon ne staje u visinu lista
  const uvecanje = (raspon, R, mmH) => [10, 5, 4, 2, 1].find(u => raspon * 1000 / (R / u) <= mmH) || 1;
  const korak = (R, minMm, lista) => lista.find(m => m * 1000 / R >= minMm) || lista[lista.length - 1];

  // Dio poligona unutar pravougaonika (Sutherland–Hodgman): granica i natpis odjela i kad su sva tjemena van lista
  function isjeciPoligon(p, x0, y0, x1, y1) {
    [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]].forEach(([o, g, s]) => {
      const out = []; p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length], ua = (a[o] - g) * s >= 0, ub = (b[o] - g) * s >= 0; if (ua !== ub) { const t = (g - a[o]) / (b[o] - a[o]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (ub) out.push(b); }); p = out;
    }); return p;
  }
  // PDF s više stranica; stranica: { w, h (mm), pw, ph (px), bajti, filter: 'DCTDecode' | 'FlateDecode' }
  function pdf(str, naslov) {
    const enc = new TextEncoder(), dij = [], off = []; let duz = 0;
    const dod = d => { const b = typeof d === 'string' ? enc.encode(d) : d; dij.push(b); duz += b.length; }, pt = mm => (mm * 72 / 25.4).toFixed(2);
    const hex = [...('\ufeff' + (naslov || ''))].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    const N = str.length, ob = (n, t) => { off[n] = duz; dod(`${n} 0 obj\n${t}\nendobj\n`); };
    dod('%PDF-1.5\n'); ob(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
    ob(2, `<< /Type /Pages /Kids [${str.map((_, i) => 4 + i * 3 + ' 0 R').join(' ')}] /Count ${N} >>`); ob(3, `<< /Title <${hex}> /Producer (Grmec Navigator) >>`);
    str.forEach((s, i) => {
      const n = 4 + i * 3, c = `q ${pt(s.w)} 0 0 ${pt(s.h)} 0 0 cm /I Do Q`;
      ob(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(s.w)} ${pt(s.h)}] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
      off[n + 1] = duz; dod(`${n + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${s.pw} /Height ${s.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${s.filter} /Length ${s.bajti.length} >>\nstream\n`); dod(s.bajti); dod('\nendstream\nendobj\n');
      ob(n + 2, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
    });
    const br = 4 + N * 3, x = duz; let t = `xref\n0 ${br}\n0000000000 65535 f \n`; for (let i = 1; i < br; i++) t += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    dod(t + `trailer\n<< /Size ${br} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF`);
    const o = new Uint8Array(duz); let p = 0; dij.forEach(b => { o.set(b, p); p += b.length; }); return o;
  }
  if (typeof module !== 'undefined') module.exports = { RAZMJERE, listovi, autoRazmjera, dionice, uvecanje, korak, isjeciPoligon, pdf };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ═════ Aplikacija ═════
  const IZO = [[1000, 2], [2500, 5], [5000, 10], [10000, 20], [25000, 25], [50000, 50], [Infinity, 100]]; // ekvidistanca po razmjeri: ista na svim listovima
  const KLJ = 'usf_rd_stampa', br = (v, d = 0) => { const [c, f] = Math.abs(+v).toFixed(d).split('.'); return (+v < 0 && +(+v).toFixed(d) ? '−' : '') + c.replace(/\B(?=(\d{3})+$)/g, '.') + (f ? ',' + f : ''); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = { papir: 'a4', razm: 0, podl: 'reljef', rek: true, sit: true, pro: true, tab: true, prop: false, odj: true, projektant: '' }; try { Object.assign(S, JSON.parse(localStorage.getItem(KLJ) || '{}')); } catch (e) {}
  const pamti = () => { try { localStorage.setItem(KLJ, JSON.stringify(S)); } catch (e) {} };
  const jeLite = () => document.documentElement.classList.contains('lite'), FONT = 'Arial, "Liberation Sans", Roboto, sans-serif', T0 = '#111827', T1 = '#4b5563', OK = '#15803d';
  const BOJE = { ok: '#16a34a', warn: '#ea8a00', bad: '#dc2626', ex: '#2563eb' }; // tamnije nego na ekranu: čitljivo na bijelom papiru
  const st = m => rdStacionazaTxt(m), pr5 = () => proj4('EPSG:4326', 'MGI-ZONE5');
  let A = null; // trasa u obradi: { naziv, path, D, H, T, val, par, m, pn, prop, datum, uzorak, varijante }

  // Crtanje u milimetrima
  function papir(cv, w, h, K) {
    cv.width = Math.round(w * K); cv.height = Math.round(h * K); const g = cv.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.lineJoin = 'round'; g.lineCap = 'butt';
    const P = { g, K, w, h,
      put(q, boja, deb, crta, zatv) { if (q.length < 2) return; g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0] * K, p[1] * K) : g.moveTo(p[0] * K, p[1] * K)); if (zatv) g.closePath(); g.strokeStyle = boja; g.lineWidth = Math.max(0.6, deb * K); g.setLineDash((crta || []).map(v => v * K)); g.stroke(); g.setLineDash([]); },
      lin(a, b, c, d, boja, deb, crta) { P.put([[a, b], [c, d]], boja || T0, deb || 0.18, crta); },
      pr(x, y, ww, hh, ispuna, boja, deb) { if (ispuna) { g.fillStyle = ispuna; g.fillRect(x * K, y * K, ww * K, hh * K); } if (boja) { g.strokeStyle = boja; g.lineWidth = Math.max(0.6, (deb || 0.18) * K); g.strokeRect(x * K, y * K, ww * K, hh * K); } },
      sir(t, v, b) { g.font = `${b || 400} ${v * K}px ${FONT}`; return g.measureText(t).width / K; },
      // v = visina slova u mm; max = najveća širina (tekst se smanji, pa skrati)
      t(t, x, y, o = {}) { t = String(t); let v = o.v || 2.6; const b = o.b || 400; if (o.max) { const s = P.sir(t, v, b); if (s > o.max) { v = Math.max(v * 0.72, v * o.max / s); while (t.length > 2 && P.sir(t + '…', v, b) > o.max + 0.2) t = t.slice(0, -1); if (P.sir(t, v, b) > o.max - 0.1 && !t.endsWith('…') && s > o.max / 0.72) t += '…'; } }
        g.save(); g.translate(x * K, y * K); if (o.rot) g.rotate(o.rot); g.font = `${b} ${v * K}px ${FONT}`; g.textAlign = o.a || 'left'; g.textBaseline = o.o || 'alphabetic'; if (o.halo) { g.strokeStyle = o.halo; g.lineWidth = v * 0.32 * K; g.strokeText(t, 0, 0); } g.fillStyle = o.c || T0; g.fillText(t, 0, 0); g.restore(); },
      isjeci(x, y, ww, hh, f) { g.save(); g.beginPath(); g.rect(x * K, y * K, ww * K, hh * K); g.clip(); const r = f(); const kraj = () => g.restore(); return r && r.then ? r.finally(kraj) : (kraj(), r); } };
    return P;
  }
  const FORMAT = { a4: [297, 210], a3: [420, 297] }, L0 = 20, M0 = 8, SAST = 20; // lijeva margina za uvez, ostale, visina sastavnice
  const okvir = () => { const [w, h] = FORMAT[S.papir]; return { w, h, x: L0, y: M0, iw: w - L0 - M0, ih: h - 2 * M0 - SAST }; };

  function sastavnica(P, sadrzaj, razm, n, N) {
    const o = okvir(), y = o.y + o.ih, u = o.iw; P.pr(o.x, o.y, o.iw, o.ih + SAST, null, T0, 0.5); P.lin(o.x, y, o.x + u, y, T0, 0.35);
    let x = o.x; [['Objekat', A.naziv, 0.27, 700], ['Sadržaj lista', sadrzaj, 0.25, 700], ['Razmjera', razm, 0.14, 700], ['Obradio', S.projektant || '', 0.16, 400], ['Datum', A.datum, 0.1, 400], ['List', n + ' / ' + N, 0.08, 700]].forEach(([a, b, f, w], i) => {
      if (i) P.lin(x, y, x, y + SAST - 5, T0, 0.18); P.t(a, x + 2, y + 4.2, { v: 2.1, c: T1 }); P.t(b, x + 2, y + 11.5, { v: 3.6, b: w, max: u * f - 4 }); x += u * f; });
    P.lin(o.x, y + SAST - 5, o.x + u, y + SAST - 5, T0, 0.18); P.t('Grmeč Navigator · ' + (P.podloga ? 'podloga: ' + P.podloga + ' · ' : '') + 'visine iz modela terena (30 m) · idejno rješenje, prije gradnje potreban geodetski snimak i izvedbeni projekat', o.x + 2, y + SAST - 1.7, { v: 1.9, c: T1, max: u - 4 });
  }

  // ── Situacija ──
  async function podloga(P, B, c, R, naKartu) {
    const sl = USFSlika.slojeviPodloge(); if (!sl.length) return false;
    const inv = pr5().inverse, uLL = (x, y) => { const q = inv([c[0] + (x - B.x - B.w / 2) * R / 1000, c[1] - (y - B.y - B.h / 2) * R / 1000]); return [q[1], q[0]]; };
    const cv = document.createElement('canvas'); cv.width = Math.round(B.w * P.K); cv.height = Math.round(B.h * P.K); const g = cv.getContext('2d'), crs = map.options.crs, mPx = R / 1000 / P.K, sr = uLL(B.x + B.w / 2, B.y + B.h / 2); let ok = 0;
    const ug = [[0, 0], [B.w, 0], [0, B.h], [B.w, B.h]].map(q => uLL(B.x + q[0], B.y + q[1]));
    for (const l of sl) {
      const o = l.options, ts = typeof l.getTileSize === 'function' ? l.getTileSize().x : 256, zMin = o.minNativeZoom != null ? o.minNativeZoom : (o.minZoom || 0), zMax = o.maxNativeZoom != null ? o.maxNativeZoom : (o.maxZoom != null ? o.maxZoom : 19);
      const z = slkZoom(mPx * 256 / ts, sr[0], zMin, zMax, cv.width, cv.height, 220), q = ug.map(a => crs.latLngToPoint(L.latLng(a[0], a[1]), z)), n = 2 ** z, X = q.map(a => Math.floor(a.x / ts)), Y = q.map(a => Math.floor(a.y / ts)), zad = [];
      for (let ty = Math.max(0, Math.min(...Y)); ty <= Math.min(n - 1, Math.max(...Y)); ty++) for (let tx = Math.min(...X); tx <= Math.max(...X); tx++) zad.push([tx, ty]);
      if (!zad.length || zad.length > 400) continue;
      const el = await Promise.all(zad.map(([x, y]) => USFSlika.plocica(l, ((x % n) + n) % n, y, z))); g.globalAlpha = o.opacity != null ? o.opacity : 1;
      zad.forEach(([x, y], i) => { const e = el[i]; if (!e || (e.tagName === 'IMG' && !e.naturalWidth)) return;
        // pločica je blago zakrenuta prema MGI mreži → afino preslikavanje iz tri ugla
        const k = [[x, y], [x + 1, y], [x, y + 1]].map(([a, b]) => { const ll = crs.pointToLatLng(L.point(a * ts, b * ts), z), m = naKartu(ll.lat, ll.lng); return [(m[0] - B.x) * P.K, (m[1] - B.y) * P.K]; }), w = e.width || ts, h = e.height || ts;
        g.setTransform((k[1][0] - k[0][0]) / w, (k[1][1] - k[0][1]) / w, (k[2][0] - k[0][0]) / h, (k[2][1] - k[0][1]) / h, k[0][0], k[0][1]); try { g.drawImage(e, 0, 0, w + 0.7, h + 0.7); ok++; } catch (er) {} });
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (!ok) return false; try { g.getImageData(0, 0, 1, 1); } catch (e) { return false; }
    P.g.drawImage(cv, B.x * P.K, B.y * P.K); return sl.map(l => USFSlika.imeSloja(l)).filter(Boolean).join(', ') || 'karta iz aplikacije';
  }
  function reljef(P, B, c, R) {
    const kr = Math.max(1.6, 12000 / R), nx = Math.ceil(B.w / kr) + 1, ny = Math.ceil(B.h / kr) + 1, z = new Float64Array(nx * ny).fill(NaN), inv = pr5().inverse; let mn = Infinity, mx = -Infinity;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = inv([c[0] + (i * kr - B.w / 2) * R / 1000, c[1] - (j * kr - B.h / 2) * R / 1000]), h = A.uzorak(q[1], q[0]); if (Number.isFinite(h)) { z[j * nx + i] = h; mn = Math.min(mn, h); mx = Math.max(mx, h); } }
    if (!(mx > mn)) return null;
    const m = document.createElement('canvas'); m.width = nx; m.height = ny; const g = m.getContext('2d'), I = g.createImageData(nx, ny), mK = kr * R / 1000;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = z[j * nx + i], b = z[j * nx + Math.min(nx - 1, i + 1)], e = z[Math.min(ny - 1, j + 1) * nx + i], o = (j * nx + i) * 4; let v = 255; if ([a, b, e].every(Number.isFinite)) { const dx = (b - a) / mK, dy = (a - e) / mK; v = Math.round(Math.max(175, Math.min(255, 247 - (0.577 - (dx * 0.5 + dy * 0.5 + 0.7071) / Math.hypot(dx, dy, 1) / 1.2247) * 110))); } I.data.set([v, v, v, 255], o); }
    g.putImageData(I, 0, 0); P.g.imageSmoothingEnabled = true; P.g.drawImage(m, (B.x - kr / 2) * P.K, (B.y - kr / 2) * P.K, nx * kr * P.K, ny * kr * P.K);
    const iv = IZO.find(q => R <= q[0])[1], nat = [];
    P.g.lineCap = 'round';
    slkIzohipse(z, nx, ny, iv).forEach(([x1, y1, x2, y2, h]) => { const gl = Math.round(h / iv) % 5 === 0; P.lin(B.x + x1 * kr, B.y + y1 * kr, B.x + x2 * kr, B.y + y2 * kr, gl ? '#a0692e' : '#cfa67a', gl ? 0.28 : 0.13);
      if (gl) { const x = B.x + x1 * kr, y = B.y + y1 * kr; if (x > B.x + 8 && x < B.x + B.w - 8 && y > B.y + 6 && y < B.y + B.h - 6 && nat.every(q => Math.hypot(q[0] - x, q[1] - y) > 34)) { let u = Math.atan2(y2 - y1, x2 - x1); if (u > Math.PI / 2) u -= Math.PI; else if (u < -Math.PI / 2) u += Math.PI; nat.push([x, y, h, u]); } } });
    P.g.lineCap = 'butt'; nat.forEach(([x, y, h, u]) => P.t(h, x, y, { v: 1.9, c: '#7c4a16', a: 'center', o: 'middle', rot: u, halo: '#fff' }));
    return iv;
  }
  async function karta(P, B, c, R, L_, opis) {
    const F = pr5().forward, K1 = 1000 / R, izR = (y, x) => [B.x + B.w / 2 + (y - c[0]) * K1, B.y + B.h / 2 - (x - c[1]) * K1], naKartu = (la, lo) => { const q = F([lo, la]); return izR(q[0], q[1]); }, uB = (p, m = 0) => p[0] > B.x - m && p[0] < B.x + B.w + m && p[1] > B.y - m && p[1] < B.y + B.h + m;
    let iv = null, pod = false; P.podloga = '';
    await P.isjeci(B.x, B.y, B.w, B.h, async () => {
      if (S.podl === 'karta') P.podloga = pod = await podloga(P, B, c, R, naKartu);
      if (!pod && S.podl !== 'bez') iv = reljef(P, B, c, R);
      // koordinatna mreža MGI
      const gk = korak(R, 38, [50, 100, 200, 250, 500, 1000, 2000, 5000]), py = B.w / 2 / K1, px = B.h / 2 / K1; c.mreza = [];
      for (let y = Math.ceil((c[0] - py) / gk) * gk; y <= c[0] + py; y += gk) { const q = izR(y, 0)[0]; P.lin(q, B.y, q, B.y + B.h, 'rgba(8,110,150,.55)', 0.12); c.mreza.push(['y', q, y]); }
      for (let x = Math.ceil((c[1] - px) / gk) * gk; x <= c[1] + px; x += gk) { const q = izR(0, x)[1]; P.lin(B.x, q, B.x + B.w, q, 'rgba(8,110,150,.55)', 0.12); c.mreza.push(['x', q, x]); }
      if (S.odj && !opis.pregled) { const zau = []; A.odjeli.forEach(o => { const r = o.ring.map(q => naKartu(q[0], q[1])); const v = isjeciPoligon(r, B.x, B.y, B.x + B.w, B.y + B.h); if (v.length < 3) return; P.put(r, 'rgba(255,255,255,.8)', 0.9, null, true); P.put(r, '#374151', 0.3, [3, 1.2, 0.6, 1.2], true);
        const s = [v.reduce((a, q) => a + q[0], 0) / v.length, v.reduce((a, q) => a + q[1], 0) / v.length]; if (o.t && uB(s, -6) && zau.every(q => Math.hypot(q[0] - s[0], q[1] - s[1]) > 14)) { zau.push(s); P.t(o.t, s[0], s[1], { v: 2.6, b: 700, c: '#374151', a: 'center', halo: '#fff' }); } }); }
      A.putevi.forEach(l => { const r = l.map(q => naKartu(q[0], q[1])); if (r.some((q, i) => uB(q) || (i && uB([(q[0] + r[i - 1][0]) / 2, (q[1] + r[i - 1][1]) / 2], 15)))) { P.put(r, '#1f2937', 1.1); P.put(r, '#fde68a', 0.7); } });
      // trasa
      const T = A.path.map(q => naKartu(q.lat, q.lon)); P.g.lineCap = 'round'; P.put(T, '#fff', opis.pregled ? 1.5 : 2.1); P.put(T, '#111827', opis.pregled ? 0.95 : 1.3);
      A.val.segments.forEach(s => P.put([T[s.i - 1], T[s.i]], BOJE[s.level] || BOJE.ok, opis.pregled ? 0.6 : 0.85)); P.g.lineCap = 'butt';
      (A.path._pristup || []).forEach(p => P.put(p.map(q => naKartu(q[0], q[1])), '#6b7280', 0.4, [1.5, 1.5]));
      const zau = [], slob = (x, y, w, h) => { const b = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; if (zau.some(q => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3])) return false; zau.push(b); return true; };
      const kljuc = (A.path._kljucni || [{ ozn: 'A', i: 0 }, { ozn: 'B', i: A.path.length - 1 }]).filter(q => A.path[q.i]);
      kljuc.forEach(q => { const p = T[q.i]; if (uB(p)) { slob(p[0], p[1], 7, 7); } });
      // stacionaže: crtica na korak, natpis sa strane
      if (!opis.pregled) {
        // veza na susjedne listove
        [[L_ && L_.pre, L_ && L_.od, '← list '], [L_ && L_.posl, L_ && L_.do, 'list ']].forEach(([n, i, t], k) => { if (!n) return; const a = A.T[i], q = izR(a.y, a.x); slob(q[0] + (q[0] > B.x + B.w - 30 ? -13 : 13), q[1] - 1, 17, 4); P.t(k ? t + n + ' →' : t + n, q[0] + (q[0] > B.x + B.w - 30 ? -13 : 13), Math.max(B.y + 8, Math.min(B.y + B.h - 5, q[1])), { v: 2.8, b: 700, c: '#7c3aed', a: 'center', halo: '#fff' }); });
        const kC = korak(R, 6, [20, 50, 100, 200, 500, 1000]), kN = korak(R, 15, [100, 200, 500, 1000, 2000]);
        rdStacionaze(A.path, kC).forEach(s => { const q = naKartu(s.lat, s.lon); if (!uB(q)) return; const t = rdNaTrasi(A.path, s.lat, s.lon), a = ((t ? t.az : 0) + 90) * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), gl = s.kraj || Math.round(s.dist) % kN === 0, d = gl ? 2 : 1.2; P.lin(q[0] - dx * d, q[1] - dy * d, q[0] + dx * d, q[1] + dy * d, T0, gl ? 0.3 : 0.18);
          if (gl) for (const z of [1, -1]) { const x = q[0] + dx * 7.5 * z, y = q[1] + dy * 4.6 * z; if (slob(x, y, 11, 3.4)) { P.t(st(s.dist), x, y, { v: 2.4, b: 700, a: 'center', o: 'middle', halo: '#fff' }); break; } } });
        if (S.prop) A.prop.forEach(p => { const q = naKartu(p.lat, p.lon); if (!uB(q)) return; P.g.beginPath(); P.g.arc(q[0] * P.K, q[1] * P.K, 1.3 * P.K, 0, 7); P.g.fillStyle = '#fff'; P.g.fill(); P.g.strokeStyle = '#0369a1'; P.g.lineWidth = 0.45 * P.K; P.g.stroke(); P.t('P' + (A.prop.indexOf(p) + 1), q[0] + 2, q[1] - 1.8, { v: 2.2, b: 700, c: '#0369a1', halo: '#fff' }); });
      }
      if (opis.pregled && opis.okviri) opis.okviri.forEach((q, i) => { const a = izR(q.cy - opis.sir / 2, q.cx + opis.vis / 2), w = opis.sir * K1, h = opis.vis * K1; P.pr(a[0], a[1], w, h, null, '#7c3aed', 0.35); P.t('list ' + q.n, a[0] + 1.5, a[1] + 4 , { v: 2.6, b: 700, c: '#7c3aed', halo: '#fff' }); });
      kljuc.forEach(q => { const p = T[q.i]; if (!uB(p)) return; P.g.beginPath(); P.g.arc(p[0] * P.K, p[1] * P.K, 2.4 * P.K, 0, 7); P.g.fillStyle = '#111827'; P.g.fill(); P.g.strokeStyle = '#fff'; P.g.lineWidth = 0.4 * P.K; P.g.stroke(); P.t(q.ozn, p[0], p[1] + 0.1, { v: q.ozn.length > 1 ? 2.1 : 2.8, b: 700, c: '#fff', a: 'center', o: 'middle' }); });
    });
    // koordinate mreže na rubu
    c.mreza.forEach(([o, q, v]) => { if (o === 'y') { if (q > B.x + 9 && q < B.x + B.w - 9) P.t(br(v).replace(/\D/g, ''), q, B.y + 2.9, { v: 1.9, a: 'center', c: '#075985', halo: '#fff' }); } else if (q > B.y + 12 && q < B.y + B.h - 9) P.t(br(v).replace(/\D/g, ''), B.x + 2.6, q, { v: 1.9, a: 'center', c: '#075985', rot: -Math.PI / 2, halo: '#fff' }); });
    P.pr(B.x, B.y, B.w, B.h, null, T0, 0.25);
    return { iv, pod };
  }
  function mjeriloMm(P, x, y, R) { const k = korak(R, 10, [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000]), w = k * 1000 / R; for (let i = 0; i < 4; i++) P.pr(x + i * w, y, w, 1.6, i % 2 ? '#fff' : T0, T0, 0.15); [0, 2, 4].forEach(i => P.t(br(i * k) + (i === 4 ? ' m' : ''), x + i * w, y - 1, { v: 2, a: i ? 'center' : 'left' })); return 4 * w; }
  function legenda(P, B, c, R, r, zauzeto) {
    const red = [[BOJE.ok, 'nagib do ' + br(A.par.nagibPreporuceni) + ' %'], [BOJE.warn, 'nagib do ' + br(A.par.nagibMax) + ' %'], [BOJE.bad, 'nagib preko ' + br(A.par.nagibMax) + ' %']]; if (A.val.segments.some(s => s.level === 'ex')) red.push([BOJE.ex, 'trasa po postojećem putu']); if (A.putevi.length) red.push(['put', 'postojeći put']); if (S.odj && A.odjeli.length) red.push(['odj', 'granica odjela / odsjeka']); if (S.prop && A.prop.length) red.push(['prop', 'propust (vidi tabelu)']); if (r.iv) red.push(['izo', `izohipse na ${r.iv} m`]);
    const w = 57, h = red.length * 4.1 + 22, U = [[B.x + B.w - w - 2, B.y + 2], [B.x + B.w - w - 2, B.y + B.h - h - 2], [B.x + 5, B.y + B.h - h - 2], [B.x + 5, B.y + 5]]; // ugao s najmanje trase ispod
    const br_ = U.map(([x, y]) => zauzeto.filter(q => q[0] > x - 3 && q[0] < x + w + 3 && q[1] > y - 3 && q[1] < y + h + 3).length), [x, y] = U[br_.indexOf(Math.min(...br_))];
    P.pr(x, y, w, h, 'rgba(255,255,255,.94)', T0, 0.2); P.t('LEGENDA', x + 3, y + 4.8, { v: 2.4, b: 700 });
    red.forEach(([b, t], i) => { const q = y + 8.6 + i * 4.1; if (b === 'put') { P.lin(x + 3, q, x + 12, q, '#1f2937', 1.1); P.lin(x + 3, q, x + 12, q, '#fde68a', 0.7); } else if (b === 'odj') P.lin(x + 3, q, x + 12, q, '#374151', 0.3, [3, 1.2, 0.6, 1.2]); else if (b === 'izo') { P.lin(x + 3, q - 0.7, x + 12, q - 0.7, '#a0692e', 0.28); P.lin(x + 3, q + 0.7, x + 12, q + 0.7, '#cfa67a', 0.13); } else if (b === 'prop') { P.g.beginPath(); P.g.arc((x + 7.5) * P.K, q * P.K, 1.3 * P.K, 0, 7); P.g.strokeStyle = '#0369a1'; P.g.lineWidth = 0.45 * P.K; P.g.stroke(); } else { P.lin(x + 3, q, x + 12, q, '#111827', 1.3); P.lin(x + 3, q, x + 12, q, b, 0.85); } P.t(t, x + 14.5, q, { v: 2.3, o: 'middle', max: w - 17 }); });
    mjeriloMm(P, x + 3, y + h - 6.5, R); P.t('MGI, zona 5', x + 3, y + h - 1.6, { v: 1.8, c: T1 });
    // sjever (mreža je MGI, sjever mreže = gore)
    const sx = x + w - 5, sy = y + 3; P.g.beginPath(); [[sx, sy], [sx - 2, sy + 7], [sx, sy + 5.4], [sx + 2, sy + 7]].forEach((q, i) => i ? P.g.lineTo(q[0] * P.K, q[1] * P.K) : P.g.moveTo(q[0] * P.K, q[1] * P.K)); P.g.closePath(); P.g.fillStyle = T0; P.g.fill(); P.t('S', sx, sy + 10.2, { v: 2.8, b: 700, a: 'center' });
  }

  // ── Stranice ──
  function stranice() {
    const o = okvir(), out = [], pol = { x: o.x, y: o.y, w: o.iw, h: o.ih }, uw = pol.w - 24, uh = pol.h - 24;
    const R = +S.razm || autoRazmjera(A.T, uw, uh), Ls = listovi(A.T, uw * R / 1000, uh * R / 1000, 60); A.R = R; A.nSit = Ls.length;
    if (S.rek) out.push({ n: 'Rekapitulacija', r: '—', f: (P, M) => rekapitulacija(P, o, S.sit && Ls.length > 1 ? Ls.map((l, i) => ({ ...l, n: M.prvaSit + i })) : null, pol.w * R / 1000, pol.h * R / 1000) });
    if (S.sit) Ls.forEach((l, i) => out.push({ sit: true, foto: true, n: 'Situacija' + (Ls.length > 1 ? ` ${i + 1} od ${Ls.length}` : ''), r: '1 : ' + br(R), f: async (P, M) => { const c = [l.cy, l.cx], r = await karta(P, pol, c, R, { od: l.od, do: l.do, pre: i ? M.br - 1 : 0, posl: i < Ls.length - 1 ? M.br + 1 : 0 }, {}); legenda(P, pol, c, R, r, A.T.map(q => [pol.x + pol.w / 2 + (q.y - c[0]) * 1000 / R, pol.y + pol.h / 2 - (q.x - c[1]) * 1000 / R])); } }));
    if (S.pro) { const uk = A.D[A.D.length - 1], pw = o.iw - 34, RP = +S.razm || RAZMJERE.find(q => uk * 1000 / q <= pw) || 50000, sir = pw * RP / 1000, n = Math.max(1, Math.ceil(uk / sir - 0.001)); const LP = []; for (let i = 0; i < n; i++) { const a = i * sir, b = Math.min(uk, a + sir), hs = A.H.filter((_, k) => A.D[k] >= a - 60 && A.D[k] <= b + 60), mn = Math.floor((Math.min(...hs) - 4) / 10) * 10, mx = Math.max(...hs), u = uvecanje(mx - mn + 6, RP, o.ih - 78); LP.push({ i, a, b, mn, u }); }
      const u = Math.min(...LP.map(q => q.u)); LP.forEach(({ i, a, b, mn }) => out.push({ n: 'Uzdužni profil' + (n > 1 ? ` ${i + 1} od ${n}` : ''), r: `1 : ${br(RP)} / ${br(RP / u)}`, f: P => profil(P, o, a, b, RP, u, mn) })); }
    if (S.tab) { const uk = A.D[A.D.length - 1], k = uk <= 1500 ? 25 : uk <= 4000 ? 50 : 100, red = tabela(k), poS = Math.floor((o.ih - 24) / 5), kol = S.papir === 'a3' ? 3 : 2, nS = Math.ceil(red.length / (poS * kol)); for (let i = 0; i < nS; i++) out.push({ n: 'Stacionaže na ' + k + ' m' + (nS > 1 ? ` (${i + 1}/${nS})` : ''), r: '—', f: P => tabStr(P, o, red.slice(i * poS * kol, (i + 1) * poS * kol), poS, kol) }); }
    if (S.prop && A.prop.length) out.push({ n: 'Propusti', r: '—', f: P => propStr(P, o) });
    return out;
  }
  async function rekapitulacija(P, o, okviri, sir, vis) {
    const x = o.x + 5, sr = o.iw * 0.5, dx = o.x + sr + 6, dw = o.iw - sr - 11; let y = o.y + 11;
    P.t(A.naziv, x, y, { v: 7, b: 700, max: o.iw - 12 }); y += 6; P.t('Idejno rješenje šumskog kamionskog puta', x, y, { v: 3.3, c: T1 }); y += 5;
    const m = A.m, k = [[m.dist >= 1000 ? br(m.dist / 1000, 2) + ' km' : br(m.dist) + ' m', 'dužina trase'], [br(m.maxN, 1) + ' %', 'najveći nagib'], [br(m.avgN, 1) + ' %', 'prosječan nagib'], ['+' + br(m.up) + ' / −' + br(m.dn) + ' m', 'uspon / pad']], kw = (sr - 5) / 4; P.pr(x, y, kw * 4, 15, '#f3f4f6'); k.forEach((q, i) => { P.t(q[0], x + kw * i + 2.5, y + 7, { v: 4.6, b: 700, max: kw - 4 }); P.t(q[1], x + kw * i + 2.5, y + 12, { v: 2.4, c: T1, max: kw - 4 }); }); y += 15;
    const nasl = t => { y += 7.5; P.t(t, x, y, { v: 3.2, b: 700, c: OK }); y += 1.6; P.lin(x, y, x + sr - 5, y, OK, 0.3); }, red = (a, b, c, deb) => { y += 4.7; P.t(a, x, y, { v: 2.8, b: deb || 400, max: sr * 0.5 }); P.t(b, x + sr * 0.72, y, { v: 2.8, b: deb || 400, a: 'right' }); P.t(c, x + sr - 5, y, { v: 2.8, b: deb || 400, a: 'right' }); P.lin(x, y + 1.4, x + sr - 5, y + 1.4, '#e5e7eb', 0.12); };
    const po = l => A.val.segments.reduce((a, s) => a + (s.level === l ? s.distM : 0), 0), uk = m.dist || 1; nasl('Uzdužni nagib');
    { let q = x; ['ok', 'warn', 'bad', 'ex'].forEach(l => { const w = po(l) / uk * (sr - 5); if (w) P.pr(q, y + 2, w, 3.2, BOJE[l]); q += w; }); y += 4; }
    [['ok', 'do ' + br(A.par.nagibPreporuceni) + ' %'], ['warn', 'do ' + br(A.par.nagibMax) + ' %'], ['bad', 'preko ' + br(A.par.nagibMax) + ' %'], ['ex', 'po postojećem putu']].forEach(([l, t]) => { const v = po(l); if (v || l === 'ok') red(t, br(v) + ' m', br(v / uk * 100) + ' %'); });
    if (A.pn && A.pn.ukupno) { nasl('Poprečni nagib terena'); A.pn.poKlasi.forEach(q => { if (q.m) red(q.k.naziv, br(q.m) + ' m', br(q.m / A.pn.ukupno * 100) + ' %'); }); }
    if (A.zr) { nasl('Zemljani radovi i trošak (orijentaciono)'); const c = m.cijene; red('Iskop', br(m.iskop) + ' m³', br(m.iskop * c.zemljani) + ' KM'); red('Nasip', br(m.nasip) + ' m³', br(m.nasip * c.zemljani) + ' KM'); red('Kolovoz, nova trasa', br(m.nova) + ' m', br(m.nova * c.nova) + ' KM'); if (m.zid) red('Potporni zid', br(m.zid) + ' m', br(m.zid * c.zid) + ' KM'); red('Ukupno', '', br(m.trosak) + ' KM', 700); }
    { const kr = []; let q = 0; A.val.segments.forEach(s => { if (s.level === 'bad') { const z = kr[kr.length - 1], a = A.D[s.i - 1]; if (z && a - z.do < 25) { z.do = A.D[s.i]; z.n = Math.max(z.n, Math.abs(s.slopePct)); } else kr.push({ od: a, do: A.D[s.i], n: Math.abs(s.slopePct) }); } }); q = kr.length;
      const mj = Math.floor((o.y + o.ih - 14 - y - (A.varijante.length > 1 ? 14 + A.varijante.length * 5 : 0)) / 4.7) - 1; if (q && mj > 1) { nasl('Dionice strmije od ' + br(A.par.nagibMax) + ' %' + (q > mj ? ` (najdužih ${mj} od ${q})` : '')); kr.sort((a, b) => (b.do - b.od) - (a.do - a.od)).slice(0, mj).sort((a, b) => a.od - b.od).forEach(z => red(st(z.od) + ' – ' + st(z.do), br(z.do - z.od) + ' m', 'do ' + br(z.n, 1) + ' %')); } }
    if (A.varijante.length > 1 && y < o.y + o.ih - 14 - A.varijante.length * 5) { nasl('Poređenje varijanti'); A.varijante.forEach(v => red((v.ja ? '▸ ' : '') + v.naziv, br(v.m.dist) + ' m · ' + br(v.m.maxN, 1) + ' %', br(v.m.trosak) + ' KM', v.ja ? 700 : 400)); }
    // pregledna karta desno
    const B = { x: dx, y: o.y + 28, w: dw, h: o.ih - 34 }; let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity; A.T.forEach(q => { y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); });
    if (okviri) okviri.forEach(q => { y0 = Math.min(y0, q.cy - sir / 2); y1 = Math.max(y1, q.cy + sir / 2); x0 = Math.min(x0, q.cx - vis / 2); x1 = Math.max(x1, q.cx + vis / 2); });
    const R = RAZMJERE.find(q => (y1 - y0) * 1000 / q < B.w - 14 && (x1 - x0) * 1000 / q < B.h - 14) || 100000; await karta(P, B, [(y0 + y1) / 2, (x0 + x1) / 2], R, null, { pregled: true, okviri, sir, vis });
    P.t('Pregledna karta  1 : ' + br(R), dx, B.y - 2, { v: 2.8, b: 700 }); P.pr(B.x + 2, B.y + B.h - 9, 53, 7, 'rgba(255,255,255,.9)'); mjeriloMm(P, B.x + 5, B.y + B.h - 4.5, R);
  }
  function hNa(d) { const D = A.D, H = A.H; let a = 0, b = D.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= d) a = m; else b = m; } return H[a] + (H[b] - H[a]) * ((d - D[a]) / ((D[b] - D[a]) || 1)); }
  function profil(P, o, a, b, R, u, mn) {
    const x0 = o.x + 28, dno = o.y + o.ih - 46, RV = R / u, X = d => x0 + (d - a) * 1000 / R, Y = h => dno - (h - mn) * 1000 / RV, vrh = o.y + 20;
    P.t('UZDUŽNI PROFIL', o.x + 5, o.y + 9, { v: 4.2, b: 700 }); P.t(`stacionaža ${st(a)} – ${st(b)} · dužine 1:${br(R)}, visine 1:${br(RV)} (uvećano ${u}×)`, o.x + 5, o.y + 14, { v: 2.8, c: T1 });
    const kh = korak(RV, 7, [1, 2, 5, 10, 20, 50, 100]), hMax = Math.min(mn + (dno - vrh) * RV / 1000, Math.ceil((Math.max(...A.H.filter((_, i) => A.D[i] >= a - 60 && A.D[i] <= b + 60)) + 7 * RV / 1000) / kh) * kh); for (let h = Math.ceil(mn / kh) * kh; h <= hMax; h += kh) { P.lin(x0, Y(h), X(b), Y(h), '#d1d5db', 0.12); P.t(br(h), x0 - 2, Y(h), { v: 2.3, a: 'right', o: 'middle', c: T1 }); }
    P.t('m n. v.', x0 - 2, Y(hMax) - 3.2, { v: 2.1, a: 'right', c: T1 });
    const ks = korak(R, 9, [10, 20, 25, 50, 100, 200, 250, 500, 1000]), sta = []; for (let d = Math.ceil(a / ks - 1e-6) * ks; d <= b + 0.01; d += ks) sta.push(d); if (b - sta[sta.length - 1] > ks * 0.6) sta.push(b); else if (b === A.D[A.D.length - 1]) sta[sta.length - 1] = b;
    const T = [[a, hNa(a)]]; A.D.forEach((d, i) => { if (d > a && d < b) T.push([d, A.H[i], i]); }); T.push([b, hNa(b)]);
    P.g.beginPath(); P.g.moveTo(X(a) * P.K, dno * P.K); T.forEach(q => P.g.lineTo(X(q[0]) * P.K, Y(q[1]) * P.K)); P.g.lineTo(X(b) * P.K, dno * P.K); P.g.closePath(); P.g.fillStyle = '#f1efe9'; P.g.fill();
    sta.forEach(d => P.lin(X(d), dno, X(d), Y(hNa(d)), '#9ca3af', 0.13)); P.g.lineCap = 'round';
    P.put(T.map(q => [X(q[0]), Y(q[1])]), T0, 1.05); A.val.segments.forEach(s => { const p = Math.max(a, A.D[s.i - 1]), q = Math.min(b, A.D[s.i]); if (q > p) P.lin(X(p), Y(hNa(p)), X(q), Y(hNa(q)), BOJE[s.level] || BOJE.ok, 0.65); }); P.g.lineCap = 'butt';
    (A.path._kljucni || [{ ozn: 'A', i: 0 }, { ozn: 'B', i: A.path.length - 1 }]).forEach(q => { const d = A.D[q.i]; if (d < a - 0.5 || d > b + 0.5) return; const y = Y(A.H[q.i]); P.lin(X(d), y, X(d), y - 7, T0, 0.2); P.t(q.ozn, X(d), y - 8, { v: 3.4, b: 700, a: 'center' }); });
    if (S.prop) A.prop.forEach((p, i) => { if (p.dist < a || p.dist > b) return; const y = Y(hNa(p.dist)); P.lin(X(p.dist), y, X(p.dist), y - 4, '#0369a1', 0.3); P.t('P' + (i + 1), X(p.dist), y - 4.8, { v: 2.3, b: 700, c: '#0369a1', a: 'center', halo: '#fff' }); });
    // trake ispod profila
    const tr = [['Stacionaža', 11], ['Kota terena (m)', 11], ['Nagib / dužina', 12], ['Poprečni nagib', 7]]; let y = dno + 1; P.lin(x0, dno, X(b), dno, T0, 0.35); const yy = tr.map(([t, h]) => { const q = y; P.pr(o.x + 3, q, X(b) - o.x - 3, h, null, T0, 0.15); P.t(t, o.x + 4.5, q + h / 2, { v: 2.2, o: 'middle', max: 22, b: 700 }); y += h; return q; }); P.lin(x0, dno + 1, x0, y, T0, 0.15);
    sta.forEach((d, i) => { const px = X(d) + (i === 0 && d - a < ks * 0.1 ? 1.7 : b - d < ks * 0.1 ? -1.5 : 0.1); P.t(st(d), px, yy[0] + 10.3, { v: 2.4, rot: -Math.PI / 2, o: 'middle' }); P.t(br(hNa(d), 1), px, yy[1] + 10.3, { v: 2.4, rot: -Math.PI / 2, o: 'middle' }); });
    let tol = 1.2, dion = dionice(A.D, A.H, tol); const uk = A.D[A.D.length - 1]; while (dion.length > 1 && uk / dion.length * 1000 / R < 11 && tol < 60) dion = dionice(A.D, A.H, tol *= 1.3); // toliko dionica da brojevi stanu
    dion.forEach(q => { const p = Math.max(a, q.od), z = Math.min(b, q.do); if (z <= p) return; const w = X(z) - X(p), n = Math.abs(q.n), c = n > A.par.nagibMax ? BOJE.bad : n > A.par.nagibPreporuceni ? '#b45309' : T0; P.lin(X(z), yy[2], X(z), yy[2] + 12, T0, 0.13); P.lin(X(p), yy[2] + (q.n >= 0 ? 11 : 1), X(z), yy[2] + (q.n >= 0 ? 1 : 11), '#9ca3af', 0.16); if (w > 9) { P.t((q.n >= 0 ? '+' : '−') + br(n, 1) + ' %', X(p) + w / 2, yy[2] + 5, { v: 2.5, b: 700, a: 'center', c, halo: '#fff', max: w - 1 }); P.t(br(q.do - q.od) + ' m', X(p) + w / 2, yy[2] + 9.4, { v: 2.3, a: 'center', halo: '#fff', max: w - 1 }); } else if (w > 3.4) P.t((q.n >= 0 ? '+' : '−') + br(n, 1) + ' %', X(p) + w / 2, yy[2] + 6, { v: 2.1, b: 700, a: 'center', o: 'middle', rot: -Math.PI / 2, c, halo: '#fff' }); });
    if (A.pn) A.pn.seg.forEach(s => { const p = Math.max(a, A.D[s.i - 1]), z = Math.min(b, A.D[s.i]); if (z > p) P.pr(X(p), yy[3] + 0.6, X(z) - X(p) + 0.05, 5.8, A.pn.poKlasi[s.klasa].k.boja); });
    if (A.pn) { let q = o.x + o.iw - 4; [...A.pn.poKlasi].reverse().forEach(k => { const t = k.k.naziv.replace(/[()]/g, ''), w = P.sir(t, 2.1); q -= w; P.t(t, q, o.y + 14, { v: 2.1, c: T1 }); q -= 4; P.pr(q, o.y + 12.1, 3, 2.2, k.k.boja); q -= 3; }); P.t('poprečni nagib:', q, o.y + 14, { v: 2.1, a: 'right', c: T1 }); }
  }
  function tabela(k) {
    const F = pr5().forward, s = rdStacionaze(A.path, k).map(q => ({ d: q.dist, la: q.lat, lo: q.lon, h: q.elev, n: '' })), dod = (d, n) => { const i = s.findIndex(q => Math.abs(q.d - d) < 2); if (i >= 0) s[i].n = (s[i].n ? s[i].n + ', ' : '') + n; else { const t = tackaNa(d); s.push({ d, la: t.lat, lo: t.lon, h: t.elev, n }); } };
    (A.path._kljucni || [{ ozn: 'A', i: 0 }, { ozn: 'B', i: A.path.length - 1 }]).forEach(q => dod(A.D[q.i], q.ozn)); if (S.prop) A.prop.forEach((p, i) => dod(p.dist, 'P' + (i + 1)));
    s.sort((a, b) => a.d - b.d); const pop = d => { if (!A.pn) return null; const g = A.pn.seg.find(q => A.D[q.i] >= d); return g ? g.q : null; };
    return s.map((q, i) => { const p = F([q.lo, q.la]), z = s[i + 1]; return [i + 1, st(q.d), p[0].toFixed(1), p[1].toFixed(1), br(q.h, 1), z && z.d > q.d ? (z.h - q.h) / (z.d - q.d) * 100 : null, pop(q.d), q.n]; });
  }
  function tackaNa(d) { let i = 1; while (i < A.D.length - 1 && A.D[i] < d) i++; const a = A.path[i - 1], b = A.path[i], t = (d - A.D[i - 1]) / ((A.D[i] - A.D[i - 1]) || 1); return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, elev: a.elev + (b.elev - a.elev) * t }; }
  function tabStr(P, o, red, poS, kol) {
    P.t('TABELA STACIONAŽA', o.x + 5, o.y + 9, { v: 4.2, b: 700 }); P.t('koordinate MGI, zona 5 · nagib do sljedeće stacionaže', o.x + o.iw - 5, o.y + 9, { v: 2.6, c: T1, a: 'right' });
    const W = (o.iw - 10 - (kol - 1) * 5) / kol, sir = [0.075, 0.13, 0.17, 0.17, 0.125, 0.12, 0.12, 0.09], zag = ['R.', 'Stac.', 'Y', 'X', 'Kota', 'Uzd. %', 'Popr. %', 'Ozn.'];
    for (let c = 0; c < kol; c++) { const l = red.slice(c * poS, (c + 1) * poS); if (!l.length) break; const x = o.x + 5 + c * (W + 5); let y = o.y + 13; P.pr(x, y, W, 6, '#14532d'); let q = x; const kr = sir.map(s => (q += s * W)); zag.forEach((t, i) => P.t(t, kr[i] - 1.3, y + 4.1, { v: 2.3, b: 700, c: '#fff', a: 'right' })); y += 6;
      l.forEach((r, i) => { if (i % 2) P.pr(x, y, W, 5, '#f3f4f6'); r.forEach((v, j) => { if (v == null || v === '') return; const n = j === 5 || j === 6; P.t(n ? (j === 5 && v > 0 ? '+' : v < 0 ? '−' : '') + br(Math.abs(v), 1) : v, kr[j] - 1.3, y + 3.5, { v: 2.4, a: 'right', b: j === 1 || j === 7 ? 700 : 400, c: j === 5 && Math.abs(v) > A.par.nagibMax + 0.05 ? BOJE.bad : T0, max: sir[j] * W - 1.5 }); }); y += 5; }); P.pr(x, o.y + 13, W, y - o.y - 13, null, T0, 0.2); }
  }
  function propStr(P, o) {
    P.t('PROPUSTI NA MJESTIMA GDJE TRASA SIJEČE JARAK', o.x + 5, o.y + 9, { v: 4.2, b: 700 }); const F = pr5().forward, sir = [14, 26, 34, 34, 34, 60], zag = ['Ozn.', 'Stacionaža', 'Y (MGI 5)', 'X (MGI 5)', 'Sliv (ha)', 'Predložena cijev']; let y = o.y + 14, x = o.x + 5; P.pr(x, y, 202, 6, '#14532d'); let q = x; const kr = sir.map(s => (q += s)); zag.forEach((t, i) => P.t(t, kr[i] - 2, y + 4.1, { v: 2.4, b: 700, c: '#fff', a: 'right' })); y += 6;
    A.prop.slice(0, Math.floor((o.ih - 34) / 5.4)).forEach((p, i) => { const m = F([p.lon, p.lat]); if (i % 2) P.pr(x, y, 202, 5.4, '#f3f4f6'); ['P' + (i + 1), st(p.dist), m[0].toFixed(1), m[1].toFixed(1), (p.otvoren ? '≥ ' : '') + br(p.ha, 1), USFPut.opisCijevi(p.ha).replace(/(\d),(\d{3})/g, '$1.$2')].forEach((v, j) => P.t(v, kr[j] - 2, y + 3.8, { v: 2.6, a: 'right', b: j ? 400 : 700 })); y += 5.4; });
    P.t('Prečnik je orijentacioni (racionalna metoda, C = 0,35, protok 2,5 m/s, najmanje Ø 500). U kršu voda ponire, pa svako mjesto provjeriti na terenu.', x, y + 6, { v: 2.5, c: T1 });
  }

  // ── Priprema podataka ──
  async function pripremi(id) {
    let path, naziv, par, zr = null, varijante = [], prop;
    if (id) { const r = _rdGetSavedRoutes().find(x => x.id === id); if (!r) throw new Error('trasa nije pronađena'); path = r.pts.map(p => ({ lat: p.la, lon: p.lo, elev: p.al })); naziv = r.nm; par = { ...RD_DEFAULT_PARAMS, nagibMax: r.nagibMax ?? RD_DEFAULT_PARAMS.nagibMax, nagibPreporuceni: r.nagibPreporuceni ?? RD_DEFAULT_PARAMS.nagibPreporuceni }; zr = r.zemljani || null; prop = r.propusti || []; }
    else { if (!_rdResultPath || !_rdResultVal) throw new Error('prvo generiši trasu'); path = _rdResultPath; naziv = 'Šumski put'; par = _rdResultParams || RD_DEFAULT_PARAMS; zr = _rdZr(path); prop = window.USFPut ? USFPut.propustiZa(path) : []; varijante = _rdVarMetrike().map(v => ({ naziv: v.naziv.replace(/[^\wčćšđžČĆŠĐŽ# ]/g, '').trim(), m: v.m, ja: v.path === path })); }
    const val = id ? rdValidateRoute(path, par) : _rdResultVal; if (id) try { _rdOznaciPostojece(path, val); } catch (e) {}
    let dem = null; try { dem = await USFDem.ucitaj(); } catch (e) {} let ter = null;
    // Van lokalnog modela terena (3 općine) visine za izohipse dolaze s interneta; bez mreže list ostaje bez njih
    const ob = L.latLngBounds(path.map(q => [q.lat, q.lon])).pad(0.5), sre = ob.getCenter(); if (!(dem && USFDem.uObuhvatu(dem, sre.lat, sre.lng)) && !Number.isFinite(_rdVisina(sre.lat, sre.lng))) try { ter = await Promise.race([_demForBounds(ob).then(async d => { if (!d) { d = await _demFetchGrid(ob, _DEM_RES); if (d) _demCacheStore(d); } return d; }), new Promise((_, r) => setTimeout(() => r(new Error('istek')), 15000))]); } catch (e) {}
    const uzorak = (la, lo) => { if (dem) { const h = USFDem.visina(dem, la, lo); if (h != null && Number.isFinite(h)) return h; } { const h = _rdVisina(la, lo); if (Number.isFinite(h)) return h; } return ter ? _demBilinearElev(ter, la, lo) ?? NaN : NaN; };
    const D = [0]; for (let i = 1; i < path.length; i++) D.push(D[i - 1] + rdHaversine(path[i - 1].lat, path[i - 1].lon, path[i].lat, path[i].lon)); const H = path.map(p => p.elev), F = pr5().forward, T = [];
    for (let i = 1; i < path.length; i++) { const n = Math.max(1, Math.ceil((D[i] - D[i - 1]) / 15)); for (let j = i === 1 ? 0 : 1; j <= n; j++) { const t = j / n, q = F([path[i - 1].lon + (path[i].lon - path[i - 1].lon) * t, path[i - 1].lat + (path[i].lat - path[i - 1].lat) * t]); T.push({ d: D[i - 1] + (D[i] - D[i - 1]) * t, y: q[0], x: q[1] }); } }
    const pn = rdPoprecniNagib(path, uzorak, 20), b = L.latLngBounds(path.map(q => [q.lat, q.lon])).pad(0.6); let putevi = [], odjeli = [];
    try { putevi = _rdPostojeciLinije().linije.filter(l => l.some(q => b.contains(q))); } catch (e) {}
    try { odjeli = _kmlPoligoniOdabir().filter(p => p.ring && b.intersects(L.latLngBounds(p.ring))).slice(0, 400).map(p => ({ ring: p.ring, t: p.odjel ? p.odjel + (p.odsjek ? ' ' + p.odsjek : '') : '' })); } catch (e) {}
    if (!zr && pn.ukupno) zr = rdZemljaniRadovi(pn.seg, par.sirinaPuta);
    A = { naziv, path, D, H, T, val, par, zr, m: USFPutIzv.metrike(path, val, zr, _rdCijene()), pn: pn.ukupno ? pn : null, prop, putevi, odjeli, varijante, uzorak, datum: new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + '.' };
  }
  async function crtajStr(s, i, N, K, M) { const cv = document.createElement('canvas'), [w, h] = FORMAT[S.papir], P = papir(cv, w, h, K); await s.f(P, { ...M, br: i + 1 }); sastavnica(P, s.n, s.r, i + 1, N); return cv; }
  const meta = l => ({ prvaSit: l.findIndex(q => q.sit) + 1 });

  // ── PDF ──
  async function bajti(cv, foto) {
    if (!foto && typeof CompressionStream !== 'undefined') { // tekst i linije bez gubitka
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, rgb = new Uint8Array(cv.width * cv.height * 3); for (let i = 0, j = 0; i < d.length; i += 4) { rgb[j++] = d[i]; rgb[j++] = d[i + 1]; rgb[j++] = d[i + 2]; }
      return { bajti: new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), filter: 'FlateDecode' };
    }
    const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.93)); if (!b) throw new Error('nema memorije za sliku lista'); return { bajti: new Uint8Array(await b.arrayBuffer()), filter: 'DCTDecode' };
  }
  let radi = false, seq = 0;
  async function napraviPdf(javi) {
    const l = stranice(), [w, h] = FORMAT[S.papir], K = (S.papir === 'a3' ? 8 : 10) * (jeLite() ? 0.75 : 1), out = [], M = meta(l); if (!l.length) throw new Error('izaberi bar jedan list');
    for (let i = 0; i < l.length; i++) { javi(`List ${i + 1} od ${l.length}…`); await new Promise(r => setTimeout(r, 0)); const cv = await crtajStr(l[i], i, l.length, K, M); out.push({ w, h, pw: cv.width, ph: cv.height, ...await bajti(cv, l[i].foto || (l[i].n === 'Rekapitulacija' && S.podl !== 'bez')) }); cv.width = cv.height = 0; }
    return pdf(out, A.naziv);
  }
  const ime = () => ('Trasa_' + A.naziv).replace(/[^\wčćšđžČĆŠĐŽ\-]+/g, '_').slice(0, 60) + '.pdf';
  const u64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
  async function izvezi(stampaj) {
    if (radi) return; radi = true; const st_ = document.getElementById('rp-stat'), dug = document.querySelectorAll('#rd-print .rp-dno button'); dug.forEach(b => (b.disabled = true)); seq++;
    try {
      const b = await napraviPdf(t => { st_.textContent = '⏳ ' + t; }), D = root.AndroidDownload; st_.textContent = '';
      if (stampaj && D && typeof D.printPdf === 'function') { if (!D.printPdf(u64(b), A.naziv, S.papir === 'a3')) throw new Error('štampanje nije dostupno na ovom telefonu'); }
      else if (stampaj && !D && navigator.pdfViewerEnabled) stampajWeb(b);
      else { if (stampaj) showToast('Ovaj uređaj ne štampa direktno iz aplikacije — otvori PDF i štampaj iz njega.'); _izvozFajl(ime(), new Blob([b], { type: 'application/pdf' }), 'application/pdf', 'Trasa: ' + A.naziv); }
    } catch (e) { st_.textContent = '⚠ ' + (e && e.message || e); } finally { radi = false; dug.forEach(x => (x.disabled = false)); }
  }
  function stampajWeb(b) {
    document.getElementById('rp-ram')?.remove(); const f = document.createElement('iframe'), u = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); f.id = 'rp-ram'; f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    f.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.open(u, '_blank'); } }, 300); f.src = u; document.body.appendChild(f);
  }

  // ── Prozor ──
  function postavke() {
    const cip = (k, v, t) => `<button type="button" class="${String(S[k]) === String(v) ? 'on' : ''}" aria-pressed="${String(S[k]) === String(v)}" data-k="${k}" data-v="${v}">${t}</button>`, kv = (k, t, d) => `<label><input type="checkbox" data-c="${k}"${S[k] ? ' checked' : ''}${d ? ' disabled' : ''}> ${t}</label>`;
    return `<label class="rp-p">Naziv objekta<input id="rp-naz" maxlength="60" value="${esc(A.naziv)}"></label><label class="rp-p">Obradio<input id="rp-pro" maxlength="40" value="${esc(S.projektant)}" placeholder="ime i prezime"></label>
      <div class="rp-g"><b>Papir</b><div class="rp-seg">${cip('papir', 'a4', 'A4')}${cip('papir', 'a3', 'A3')}</div></div>
      <div class="rp-g"><b>Razmjera</b><select data-s="razm"><option value="0">Automatski (stane na jedan list)</option>${[1000, 2000, 2500, 5000, 10000, 25000].map(r => `<option value="${r}"${+S.razm === r ? ' selected' : ''}>1 : ${br(r)}</option>`).join('')}</select></div>
      <div class="rp-g"><b>Podloga</b><div class="rp-seg">${cip('podl', 'reljef', 'Izohipse')}${cip('podl', 'karta', 'Moja karta')}${cip('podl', 'bez', 'Bez')}</div></div>
      <div class="rp-g"><b>Listovi</b><div class="rp-kv">${kv('rek', 'Rekapitulacija')}${kv('sit', 'Situacija')}${kv('pro', 'Uzdužni profil')}${kv('tab', 'Tabela stacionaža')}</div></div>
      <div class="rp-g"><b>Dodatno</b><div class="rp-kv">${kv('odj', 'Granice odjela')}${kv('prop', `Propusti (${A.prop.length})`, !A.prop.length)}</div></div>`;
  }
  async function pregled() {
    const moj = ++seq, el = document.getElementById('rp-list'), l = stranice(), M = meta(l), stt = document.getElementById('rp-stat'); if (!el) return;
    stt.textContent = ''; document.getElementById('rp-broj').textContent = l.length + (l.length === 1 ? ' list' : l.length % 10 > 1 && l.length % 10 < 5 && (l.length < 10 || l.length > 20) ? ' lista' : ' listova') + ' ' + S.papir.toUpperCase() + (S.sit ? ' · situacija 1:' + br(A.R) : '');
    const [w, h] = FORMAT[S.papir]; el.innerHTML = l.map((s, i) => `<figure style="--r:${w}/${h}"><div></div><figcaption>${i + 1}. ${esc(s.n)}${s.r !== '—' ? ' <small>' + s.r + '</small>' : ''}</figcaption></figure>`).join('') || '<p class="uk-izvor">Izaberi bar jedan list.</p>';
    if (l.length > 40) { stt.textContent = '⚠ ' + l.length + ' listova: izaberi sitniju razmjeru.'; }
    const f = el.querySelectorAll('figure > div'); for (let i = 0; i < Math.min(l.length, 40); i++) { if (moj !== seq) return; await new Promise(r => setTimeout(r, 0)); try { const cv = await crtajStr(l[i], i, l.length, Math.min(4.2, 1250 / w), M); if (moj !== seq) return; f[i].replaceWith(cv); } catch (e) { console.warn('štampa', e); f[i].textContent = '⚠ ' + e.message; } }
  }
  let taj = 0; const osvjezi = ms => { clearTimeout(taj); taj = setTimeout(pregled, ms || 0); };
  async function otvori(id) {
    try { showToast('🖨 Pripremam listove…'); await pripremi(id); } catch (e) { showToast('⚠ ' + (e && e.message || e)); return; }
    if (!S.projektant) { try { S.projektant = (JSON.parse(localStorage.getItem('usf_korisnik') || '{}').ime || '').slice(0, 40); } catch (e) {} }
    let o = document.getElementById('rd-print'); if (!o) { o = document.createElement('div'); o.id = 'rd-print'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Štampa trase'); document.body.appendChild(o);
      o.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { S[b.dataset.k] = b.dataset.v; pamti(); b.parentNode.querySelectorAll('button').forEach(q => { q.classList.toggle('on', q === b); q.setAttribute('aria-pressed', String(q === b)); }); osvjezi(); } const c = e.target.closest('#rp-list canvas'); if (c) c.closest('figure').classList.toggle('vel'); });
      o.addEventListener('change', e => { const t = e.target; if (t.dataset.c) S[t.dataset.c] = t.checked; else if (t.dataset.s) S[t.dataset.s] = +t.value; else return; pamti(); osvjezi(); });
      o.addEventListener('input', e => { if (e.target.id === 'rp-naz') A.naziv = e.target.value.trim() || 'Šumski put'; else if (e.target.id === 'rp-pro') { S.projektant = e.target.value.trim(); pamti(); } else return; osvjezi(600); }); }
    o.innerHTML = `<header><div><b>Štampa trase</b><small id="rp-broj"></small></div><button class="up-close" aria-label="Zatvori" onclick="USFPutStampa.zatvori()">✕</button></header><div class="rp-t"><div class="rp-opc">${postavke()}</div><div id="rp-list"></div></div>
      <footer class="rp-dno"><span id="rp-stat" role="status"></span><button class="gl" onclick="USFPutStampa.izvezi(true)">🖨 Štampaj</button><button onclick="USFPutStampa.izvezi(false)">📤 PDF</button></footer>`;
    o.classList.add('show'); osvjezi();
  }
  function zatvori() { seq++; const o = document.getElementById('rd-print'); if (o) { o.classList.remove('show'); o.innerHTML = ''; } A = null; }
  root.USFPutStampa = { otvori, zatvori, izvezi, _pdf: () => napraviPdf(() => {}) };
})(typeof window !== 'undefined' ? window : globalThis);

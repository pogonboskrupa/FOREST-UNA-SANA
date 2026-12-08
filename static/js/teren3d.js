'use strict';
// 3D teren odjela / poligona: visine iz DEM-a (`npVisinaNa`: lokalni Copernicus 30 m, inače Terrarium) → mreža trouglova
// → vlastiti WebGL (bez biblioteke — radi offline i lagano na slabijem telefonu). Boja po visini ili nagibu, sjenčenje,
// Z-faktor (vertikalno uvećanje), izvan poligona zatamnjeno. Čiste funkcije rade i u Node-u (tests/js/teren3d.test.js).
(function (root) {
  const RAD = Math.PI / 180;
  const MAX_VERT = 64000; // Uint16 indeksi

  // ── Čista matematika ───────────────────────────────────────────────────────────────────────────────────────────
  function bbox(ring, margina = 0.15, minM = 500) {
    let a = 90, b = -90, c = 180, d = -180;
    for (const [la, lo] of ring) { a = Math.min(a, la); b = Math.max(b, la); c = Math.min(c, lo); d = Math.max(d, lo); }
    const lat0 = (a + b) / 2, mx = 111320 * Math.cos(lat0 * RAD), my = 111132;
    let h = (b - a) * my, w = (d - c) * mx;
    const dh = Math.max(h * margina, (minM - h) / 2, 0), dw = Math.max(w * margina, (minM - w) / 2, 0);
    return { s: a - dh / my, n: b + dh / my, w: c - dw / mx, e: d + dw / mx, lat0, mx, my };
  }
  // Dimenzije mreže: najduža strana ≤ maxN ćelija, ukupno ≤ MAX_VERT tjemena, ćelija ≥ 10 m.
  function dimMreze(bb, maxN = 150) {
    const W = (bb.e - bb.w) * bb.mx, H = (bb.n - bb.s) * bb.my;
    const cel = Math.max(W, H) / maxN, korak = Math.max(10, cel);
    let nx = Math.max(2, Math.round(W / korak) + 1), ny = Math.max(2, Math.round(H / korak) + 1);
    while (nx * ny > MAX_VERT) { nx = Math.max(2, Math.floor(nx * 0.9)); ny = Math.max(2, Math.floor(ny * 0.9)); }
    return { nx, ny, W, H, dx: W / (nx - 1), dy: H / (ny - 1) };
  }
  function uPoligonu(la, lo, ring) {
    let u = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [yi, xi] = ring[i], [yj, xj] = ring[j];
      if ((yi > la) !== (yj > la) && lo < (xj - xi) * (la - yi) / (yj - yi) + xi) u = !u;
    }
    return u;
  }
  // Rupe (NaN) se pune minimumom; false ako nema nijedne visine.
  function popuniRupe(h) {
    let mn = Infinity;
    for (const v of h) if (Number.isFinite(v) && v < mn) mn = v;
    if (mn === Infinity) return false;
    for (let i = 0; i < h.length; i++) if (!Number.isFinite(h[i])) h[i] = mn;
    return true;
  }
  // Nagib u % po tjemenu (centralne razlike, stvarne visine, bez Z-faktora)
  function nagibi(h, nx, ny, dx, dy) {
    const out = new Float32Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(nx - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(ny - 1, y + 1);
      const gx = (h[y * nx + x1] - h[y * nx + x0]) / ((x1 - x0) * dx), gy = (h[y1 * nx + x] - h[y0 * nx + x]) / ((y1 - y0) * dy);
      out[y * nx + x] = Math.hypot(gx, gy) * 100;
    }
    return out;
  }
  // Normale (jedinične) za mrežu u metrima uz Z-faktor
  function normale(h, nx, ny, dx, dy, z) {
    const n = new Float32Array(nx * ny * 3);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(nx - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(ny - 1, y + 1);
      const gx = z * (h[y * nx + x1] - h[y * nx + x0]) / ((x1 - x0) * dx), gy = z * (h[y1 * nx + x] - h[y0 * nx + x]) / ((y1 - y0) * dy);
      const l = Math.hypot(gx, gy, 1), i = (y * nx + x) * 3;
      n[i] = -gx / l; n[i + 1] = 1 / l; n[i + 2] = gy / l; // y gore; z raste prema JUGU (red mreže 0 = sjever)
    }
    return n;
  }
  const hex = s => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
  const RAMPA = [[0, '#2f7d3a'], [0.3, '#7fb24a'], [0.55, '#d9c75a'], [0.78, '#a07a4f'], [1, '#f4f4f0']].map(([t, c]) => [t, hex(c)]);
  function bojaVisine(t) {
    t = Math.min(1, Math.max(0, t));
    for (let i = 1; i < RAMPA.length; i++) if (t <= RAMPA[i][0]) {
      const [t0, a] = RAMPA[i - 1], [t1, b] = RAMPA[i], k = (t - t0) / (t1 - t0);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
    return RAMPA[RAMPA.length - 1][1];
  }
  // Iste klase i boje kao karta nagiba / profil mjerenja
  const KLASE = [[10, '#22c55e'], [20, '#84cc16'], [30, '#facc15'], [40, '#f97316'], [50, '#dc2626'], [Infinity, '#7e22ce']].map(([m, c]) => [m, hex(c)]);
  const bojaNagiba = p => (KLASE.find(k => p < k[0]) || KLASE[KLASE.length - 1])[1];

  // Osnovna boja tjemena (bez zatamnjenja — ono ide u shader preko udjela unutra)
  function boje(h, nag, nx, ny, nacin) {
    let mn = Infinity, mx = -Infinity;
    for (const v of h) { if (v < mn) mn = v; if (v > mx) mx = v; }
    const c = new Float32Array(nx * ny * 3), sir = mx - mn || 1;
    for (let i = 0; i < nx * ny; i++) {
      const rgb = nacin === 'nagib' ? bojaNagiba(nag[i]) : nacin === 'karta' ? [0.55, 0.55, 0.55] : bojaVisine((h[i] - mn) / sir);
      c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2];
    }
    return { c, mn, mx };
  }
  // Udio tjemena unutar poligona (0–1, 5 uzoraka po ćeliji) — mekan rub ispune i zatamnjenja umjesto stepenica.
  function udioUnutra(bb, nx, ny, ring) {
    const out = new Float32Array(nx * ny);
    if (!ring) return out.fill(1);
    let a = 90, b = -90, c = 180, d = -180;
    for (const [la, lo] of ring) { a = Math.min(a, la); b = Math.max(b, la); c = Math.min(c, lo); d = Math.max(d, lo); }
    const dLa = (bb.n - bb.s) / (ny - 1), dLo = (bb.e - bb.w) / (nx - 1), o = 0.35;
    const OFF = [[0, 0], [o, o], [o, -o], [-o, o], [-o, -o]];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const la = bb.n - dLa * y, lo = bb.w + dLo * x;
      if (la < a - dLa || la > b + dLa || lo < c - dLo || lo > d + dLo) continue;
      let k = 0;
      for (const [oy, ox] of OFF) if (uPoligonu(la + oy * dLa, lo + ox * dLo, ring)) k++;
      out[y * nx + x] = k / OFF.length;
    }
    return out;
  }
  // Bilinearna visina mreže u svjetskim koordinatama (x istok, z jug, metri od centra)
  function visinaMreze(h, nx, ny, d, X, Z) {
    const fx = Math.min(nx - 1, Math.max(0, (X + d.W / 2) / d.dx)), fy = Math.min(ny - 1, Math.max(0, (Z + d.H / 2) / d.dy));
    const x0 = Math.min(nx - 2, Math.floor(fx)), y0 = Math.min(ny - 2, Math.floor(fy)), tx = fx - x0, ty = fy - y0, i = y0 * nx + x0;
    return (h[i] * (1 - tx) + h[i + 1] * tx) * (1 - ty) + (h[i + nx] * (1 - tx) + h[i + nx + 1] * tx) * ty;
  }
  // Traka (obrub) širine w oko zatvorene linije pts [[X, Z]…] → niz [Xl, Zl, Xd, Zd] po tački, za TRIANGLE_STRIP
  function traka(pts, w) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      out.push([pts[i][0] - tz * w / 2, pts[i][1] + tx * w / 2, pts[i][0] + tz * w / 2, pts[i][1] - tx * w / 2]);
    }
    out.push(out[0]);
    return out;
  }
  // Otvorena traka (trasa puta): krajevi s jednostranom tangentom, bez zatvaranja
  function trakaOtvorena(pts, w) {
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      out.push([pts[i][0] - tz * w / 2, pts[i][1] + tx * w / 2, pts[i][0] + tz * w / 2, pts[i][1] - tx * w / 2]);
    }
    return out;
  }
  // Interval izohipsi za raspon visina: ~8–20 linija
  const intervalIzohipsi = r => [2, 5, 10, 20, 25, 50, 100, 200].find(i => r / i <= 20) || 500;
  // Web-merkator piksel (256 px pločice) na zoomu z
  function merkator(la, lo, z) {
    const n = 256 * 2 ** z, r = la * RAD;
    return [(lo + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n];
  }
  // Zoom pločica za teksturu: najveći ≤ zMax pri kojem obuhvat stane u maxPx i ≤ maxPl pločica
  // maxPov = najveća površina u px (memorija GPU-a): dugačka uska trasa smije imati jednu stranu do maxPx
  function zoomTeksture(bb, zMin, zMax, maxPx = 2048, maxPl = 64, maxPov = maxPx * maxPx) {
    for (let z = Math.min(zMax, 19); z >= zMin; z--) {
      const a = merkator(bb.n, bb.w, z), b = merkator(bb.s, bb.e, z);
      const w = b[0] - a[0], h = b[1] - a[1], pl = (Math.floor(b[0] / 256) - Math.floor(a[0] / 256) + 1) * (Math.floor(b[1] / 256) - Math.floor(a[1] / 256) + 1);
      if (w <= maxPx && h <= maxPx && w * h <= maxPov && pl <= maxPl) return z;
    }
    return zMin;
  }
  function uvMreze(bb, nx, ny, tk) {
    const uv = new Float32Array(nx * ny * 2);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const [px, py] = merkator(bb.n - (bb.n - bb.s) * y / (ny - 1), bb.w + (bb.e - bb.w) * x / (nx - 1), tk.z), i = (y * nx + x) * 2;
      uv[i] = (px - tk.x0) / tk.w; uv[i + 1] = (py - tk.y0) / tk.h;
    }
    return uv;
  }
  function indeksi(nx, ny) {
    const idx = new Uint16Array((nx - 1) * (ny - 1) * 6);
    let k = 0;
    for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const a = y * nx + x, b = a + 1, c = a + nx, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    return idx;
  }

  // ── 4×4 matrice (column-major) ─────────────────────────────────────────────────────────────────────────────────
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  function perspektiva(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  }
  function lookAt(e, c, up) {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const z = nrm(sub(e, c)), x = nrm(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1]);
  }

  // ── Učitavanje visina ──────────────────────────────────────────────────────────────────────────────────────────
  async function ucitajVisine(bb, d, napredak) {
    const h = new Float32Array(d.nx * d.ny), vis = root.npVisinaNa;
    if (typeof vis !== 'function') throw new Error('nema DEM-a');
    const red = 24;
    for (let y0 = 0; y0 < d.ny; y0 += red) {
      const pr = [];
      for (let y = y0; y < Math.min(d.ny, y0 + red); y++) for (let x = 0; x < d.nx; x++) {
        const la = bb.n - (bb.n - bb.s) * y / (d.ny - 1), lo = bb.w + (bb.e - bb.w) * x / (d.nx - 1);
        pr.push(Promise.resolve(vis(la, lo)).then(v => { h[y * d.nx + x] = Number.isFinite(v) ? v : NaN; }, () => { h[y * d.nx + x] = NaN; }));
      }
      await Promise.all(pr);
      if (napredak) napredak((y0 + red) / d.ny);
    }
    return h;
  }

  // Tekstura iz sloja pločica (offline .sqlitedb/MBTiles ili podloga s karte): pločice daje sam sloj (USFSlika.plocica —
  // isti put kao ekran: nativni most, sql.js, keš). Zaprljan canvas (server bez CORS-a) ⇒ null.
  async function teksturaIzSloja(l, bb, napredak, opc = {}) {
    const pl = root.USFSlika && root.USFSlika.plocica; if (!pl || !l) return null;
    const o = l.options || {}, zMin = o.minNativeZoom != null ? o.minNativeZoom : (o.minZoom || 0), zMax = o.maxNativeZoom != null ? o.maxNativeZoom : (o.maxZoom != null ? Math.min(o.maxZoom, 19) : 18);
    const z = zoomTeksture(bb, zMin, zMax, opc.maxPx || 2048, opc.maxPl || 64, opc.maxPov);
    const [ax, ay] = merkator(bb.n, bb.w, z), [bx, by] = merkator(bb.s, bb.e, z);
    const cv = document.createElement('canvas'); cv.width = Math.max(2, Math.ceil(bx - ax)); cv.height = Math.max(2, Math.ceil(by - ay));
    const g = cv.getContext('2d'); g.fillStyle = '#8a8f7a'; g.fillRect(0, 0, cv.width, cv.height);
    const zad = [];
    for (let ty = Math.floor(ay / 256); ty <= Math.floor(by / 256); ty++) for (let tx = Math.floor(ax / 256); tx <= Math.floor(bx / 256); tx++) zad.push([tx, ty]);
    let ok = 0, gotovo = 0;
    await Promise.all(zad.map(async ([tx, ty]) => {
      const e = await pl(l, tx, ty, z);
      if (e && !(e.tagName === 'IMG' && !e.naturalWidth)) { try { g.drawImage(e, tx * 256 - ax, ty * 256 - ay, 256.6, 256.6); ok++; } catch (er) {} }
      if (napredak) napredak(++gotovo / zad.length);
    }));
    if (!ok) return null;
    try { g.getImageData(0, 0, 1, 1); } catch (e) { return { zaprljan: true }; }
    return { cv, z, x0: ax, y0: ay, w: bx - ax, h: by - ay, ok, uk: zad.length };
  }

  // Dva prsta: odnos razmaka (zum), promjena ugla (okretanje, rad) i pomak središta (px) između dva trenutka.
  function dvaPrsta(a0, b0, a1, b1) {
    const r0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, r1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1;
    let ugao = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x);
    if (ugao > Math.PI) ugao -= 2 * Math.PI; else if (ugao < -Math.PI) ugao += 2 * Math.PI;
    return { k: r1 / r0, ugao, dx: (a1.x + b1.x - a0.x - b0.x) / 2, dy: (a1.y + b1.y - a0.y - b0.y) / 2 };
  }
  // Rub mreže u krug (sjever L→D, istok gore→dolje, jug D→L, zapad dolje→gore) — za bočne stranice bloka.
  function rubIndeksi(nx, ny) {
    const r = [];
    for (let x = 0; x < nx; x++) r.push(x);
    for (let y = 1; y < ny; y++) r.push(y * nx + nx - 1);
    for (let x = nx - 2; x >= 0; x--) r.push((ny - 1) * nx + x);
    for (let y = ny - 2; y >= 1; y--) r.push(y * nx);
    return r;
  }
  // Ugao (rad, od gore u smjeru kazaljke) pod kojim se sjever vidi na ekranu, iz matrice pogleda.
  function ugaoSjevera(m, t, duz) {
    const pr = (x, y, z) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w]; };
    const a = pr(t[0], t[1], t[2]), b = pr(t[0], t[1], t[2] - duz);
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  }

  // ── WebGL prikaz ───────────────────────────────────────────────────────────────────────────────────────────────
  const VS = 'attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;attribute vec2 aT;attribute float aI;uniform mat4 uM;uniform float uZ;'
    + 'varying vec3 vN;varying vec3 vC;varying vec2 vT;varying float vI;varying float vH;'
    + 'void main(){vN=aN;vC=aC;vT=aT;vI=aI;vH=aP.y/uZ;gl_Position=uM*vec4(aP,1.0);}';
  function fs(der) {
    return (der ? '#extension GL_OES_standard_derivatives : enable\n' : '')
      + '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n'
      + 'varying vec3 vN;varying vec3 vC;varying vec2 vT;varying float vI;varying float vH;'
      + 'uniform vec3 uL;uniform float uS;uniform sampler2D uTex;uniform float uTx;uniform float uOut;uniform vec4 uFill;uniform vec4 uSolid;uniform float uIso;uniform float uH0;'
      + 'void main(){if(uSolid.a>0.0){gl_FragColor=uSolid;return;}'
      + 'vec3 b=mix(vC,texture2D(uTex,vT).rgb,uTx);b*=mix(uOut,1.0,vI);b=mix(b,uFill.rgb,uFill.a*vI);'
      + 'float l=max(dot(normalize(vN),uL),0.0);b*=mix(1.0,0.38+0.8*l,uS);'
      + (der ? 'if(uIso>0.0){float f=(vH+uH0)/uIso;float w=max(fwidth(f),1e-4);float d=abs(fract(f+0.5)-0.5)/w;float ln=1.0-clamp(d-0.4,0.0,1.0);'
        + 'float mj=mod(floor(f+0.5),5.0)<0.5?0.75:0.4;b=mix(b,vec3(0.16,0.1,0.04),ln*mj);}' : '')
      + 'gl_FragColor=vec4(b,1.0);}';
  }

  // Linija konstantne širine u PIKSELIMA (ne metrima): svaki segment = 2 trougla čija se tjemena pomjeraju
  // okomito na segment u ekranskom prostoru (vertex shader), spojevi = okrugle tačke. Nema prelamanja trake
  // na oštrim krivinama i linija ne „debljа” kad se zumira. p3 [[x,y,z]…], boje [[r,g,b]…] (boja segmenta = kraj).
  function linijaGeom(p3, boje, zatvorena) {
    const pts = zatvorena && p3.length > 2 ? p3.concat([p3[0]]) : p3, nb = zatvorena && boje && p3.length > 2 ? boje.concat([boje[0]]) : boje;
    const n = pts.length, seg = Math.max(0, n - 1);
    const P = new Float32Array(seg * 18), O = new Float32Array(seg * 18), S = new Float32Array(seg * 12), C = new Float32Array(seg * 18);
    const boja = i => (nb && nb[Math.min(i, nb.length - 1)]) || [1, 1, 1];
    for (let k = 0; k < seg; k++) {
      const a = pts[k], b = pts[k + 1], c = boja(k + 1);
      // tjemena: (a,-1) (a,+1) (b,-1) | (a,+1) (b,+1) (b,-1); za b je „drugi” a pa se smjer okreće (S.y = -1)
      const v = [[a, b, -1, 1], [a, b, 1, 1], [b, a, 1, -1], [a, b, 1, 1], [b, a, -1, -1], [b, a, 1, -1]];
      v.forEach(([q, o, sx, sy], j) => {
        const i = k * 6 + j;
        P.set(q, i * 3); O.set(o, i * 3); S[i * 2] = sx; S[i * 2 + 1] = sy; C.set(c, i * 3);
      });
    }
    const TP = new Float32Array(n * 3), TC = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { TP.set(pts[i], i * 3); TC.set(boja(Math.max(1, i)), i * 3); }
    return { P, O, S, C, n: seg * 6, TP, TC, nt: n };
  }
  const VSL = 'attribute vec3 aP;attribute vec3 aO;attribute vec2 aS;attribute vec3 aC;uniform mat4 uM;uniform vec2 uVp;uniform float uW;uniform float uPt;varying vec3 vC;'
    + 'void main(){vC=aC;vec4 p=uM*vec4(aP,1.0);if(uPt>0.5){gl_Position=p;gl_PointSize=uW;return;}'
    + 'vec4 o=uM*vec4(aO,1.0);vec2 a=p.xy/max(abs(p.w),1e-5);vec2 b=o.xy/max(abs(o.w),1e-5);vec2 d=(b-a)*uVp;float l=length(d);'
    + 'd=l>1e-6?d/l:vec2(1.0,0.0);d*=aS.y;vec2 n=vec2(-d.y,d.x);p.xy+=n*aS.x*(uW*0.5)/uVp*p.w;gl_Position=p;}';
  const FSL = 'precision mediump float;varying vec3 vC;uniform vec4 uCol;uniform float uKol;uniform float uPtF;'
    + 'void main(){if(uPtF>0.5){vec2 q=gl_PointCoord-0.5;if(dot(q,q)>0.25)discard;}gl_FragColor=vec4(mix(vC,uCol.rgb,uKol),uCol.a);}';

  function Prikaz(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL nije dostupan');
    const der = !!gl.getExtension('OES_standard_derivatives');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs(der))); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const A = {}, U = {};
    ['aP', 'aN', 'aC', 'aT', 'aI'].forEach(k => { A[k] = gl.getAttribLocation(pr, k); });
    ['uM', 'uZ', 'uL', 'uS', 'uTex', 'uTx', 'uOut', 'uFill', 'uSolid', 'uIso', 'uH0'].forEach(k => { U[k] = gl.getUniformLocation(pr, k); });
    const VEL = { aP: 3, aN: 3, aC: 3, aT: 2, aI: 1 };
    // mreža = skup bafera po atributu (+ indeksi); nedostajući atribut = konstanta (disableVertexAttribArray)
    const mreza = () => ({ b: {}, n: 0, idx: null, nIdx: 0 });
    const puni = (m, k, data) => { if (!m.b[k]) m.b[k] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.b[k]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); };
    const veži = (m, konst) => {
      for (const k of Object.keys(VEL)) {
        if (A[k] < 0) continue;
        if (m.b[k]) { gl.bindBuffer(gl.ARRAY_BUFFER, m.b[k]); gl.enableVertexAttribArray(A[k]); gl.vertexAttribPointer(A[k], VEL[k], gl.FLOAT, false, 0, 0); }
        else { gl.disableVertexAttribArray(A[k]); const v = (konst && konst[k]) || [0, 0, 0]; gl['vertexAttrib' + VEL[k] + 'f'](A[k], ...v.slice(0, VEL[k])); }
      }
    };
    const teren = mreza(), bok = mreza();
    let linije = [], linMesh = [], obrubL = null;
    // program za linije u ekranskim pikselima
    const prL = gl.createProgram();
    gl.attachShader(prL, sh(gl.VERTEX_SHADER, VSL)); gl.attachShader(prL, sh(gl.FRAGMENT_SHADER, FSL)); gl.linkProgram(prL);
    if (!gl.getProgramParameter(prL, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prL));
    const AL = {}, UL = {}, VELL = { aP: 3, aO: 3, aS: 2, aC: 3 };
    ['aP', 'aO', 'aS', 'aC'].forEach(k => { AL[k] = gl.getAttribLocation(prL, k); });
    ['uM', 'uVp', 'uW', 'uPt', 'uPtF', 'uCol', 'uKol'].forEach(k => { UL[k] = gl.getUniformLocation(prL, k); });
    const tackaMax = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1] || 64;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    const ugasi = locs => Object.values(locs).forEach(l => { if (l >= 0) gl.disableVertexAttribArray(l); });
    function linijaBaferi(g) {
      const m = { seg: {}, tac: {}, n: g.n, nt: g.nt };
      const pun = (o, k, d) => { o[k] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, o[k]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); };
      pun(m.seg, 'aP', g.P); pun(m.seg, 'aO', g.O); pun(m.seg, 'aS', g.S); pun(m.seg, 'aC', g.C);
      pun(m.tac, 'aP', g.TP); pun(m.tac, 'aC', g.TC);
      return m;
    }
    const brisiL = m => { if (!m) return; [m.seg, m.tac].forEach(o => Object.values(o).forEach(b => gl.deleteBuffer(b))); };
    const vežiL = o => { for (const k of Object.keys(VELL)) { const l = AL[k]; if (l < 0) continue;
      if (o[k]) { gl.bindBuffer(gl.ARRAY_BUFFER, o[k]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, VELL[k], gl.FLOAT, false, 0, 0); }
      else { gl.disableVertexAttribArray(l); if (k === 'aS') gl.vertexAttrib2f(l, 0, 0); else gl.vertexAttrib3f(l, 0, 0, 0); } } };
    // crta liniju širine w (uređajni px) bojom col (kol=1) ili bojama tjemena (kol=0)
    function crtajL(m, w, col, kol) {
      gl.uniform1f(UL.uW, w); gl.uniform4f(UL.uCol, col[0], col[1], col[2], col[3]); gl.uniform1f(UL.uKol, kol);
      gl.uniform1f(UL.uPt, 0); gl.uniform1f(UL.uPtF, 0); vežiL(m.seg); gl.drawArrays(gl.TRIANGLES, 0, m.n);
      gl.uniform1f(UL.uPt, 1); gl.uniform1f(UL.uPtF, 1); gl.uniform1f(UL.uW, Math.min(w * 0.9, tackaMax)); vežiL(m.tac); gl.drawArrays(gl.POINTS, 0, m.nt);
    }
    const tex = gl.createTexture();
    const bijela = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); };
    bijela();
    const st = { yaw: 0.6, pitch: 0.75, dist: 1, px: 0, pz: 0, sjena: 1, z: 1.5, sjever: 0, tx: 0, iso: 0, out: 0.55, fill: [0.13, 0.77, 0.37, 0], obrub: [1, 0.85, 0.1, 1], obrubW: 1 };
    let tgt = [0, 0, 0], skala = 1, imaTex = false;

    function postaviTeksturu(tk) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (!tk) { bijela(); imaTex = false; return; }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tk.cv);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      imaTex = true;
    }
    // geometrija terena i boka; boje/uv/udio se mijenjaju odvojeno (bez preračuna normala)
    function gradi(h, nx, ny, d) {
      st.nx = nx; st.ny = ny; st.d = d; st.h = h;
      let mn = Infinity, mx = -Infinity;
      for (const v of h) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
      st.mn = mn; st.mx = mx;
      const p = new Float32Array(nx * ny * 3);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = (y * nx + x) * 3;
        p[i] = x * d.dx - d.W / 2; p[i + 1] = (h[y * nx + x] - mn) * st.z; p[i + 2] = y * d.dy - d.H / 2;
      }
      puni(teren, 'aP', p); puni(teren, 'aN', normale(h, nx, ny, d.dx, d.dy, st.z));
      if (!teren.idx) teren.idx = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, teren.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indeksi(nx, ny), gl.STATIC_DRAW); teren.nIdx = (nx - 1) * (ny - 1) * 6;
      skala = Math.max(d.W, d.H);
      const rub = rubIndeksi(nx, ny), dno = -Math.max((mx - mn) * st.z * 0.12, skala * 0.025), sp = [], sn = [], sc = [];
      rub.concat([rub[0]]).forEach((i, k, a) => {
        const j = a[Math.min(k + 1, a.length - 1)], jj = a[Math.max(k - 1, 0)];
        let nxv = p[jj * 3 + 2] - p[j * 3 + 2], nzv = p[j * 3] - p[jj * 3]; const l = Math.hypot(nxv, nzv) || 1; nxv /= l; nzv /= l;
        const t = 0.5 + 0.5 * (p[i * 3 + 1] / ((mx - mn) * st.z || 1));
        sp.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], p[i * 3], dno, p[i * 3 + 2]); sn.push(-nxv, 0, -nzv, -nxv, 0, -nzv);
        sc.push(0.42 * t, 0.3 * t, 0.2 * t, 0.2, 0.14, 0.1);
      });
      puni(bok, 'aP', new Float32Array(sp)); puni(bok, 'aN', new Float32Array(sn)); puni(bok, 'aC', new Float32Array(sc)); bok.n = sp.length / 3;
      tgt = [0, ((mx - mn) * st.z) / 3, 0];
      if (!st.dist || st.dist === 1) { const asp = canvas.clientWidth / (canvas.clientHeight || 1); st.dist = skala * 1.7 / Math.min(1, Math.max(0.5, asp * 1.3)); } // uski (uspravan) ekran ⇒ kamera dalje da cijela maketa stane
      if (st.ring) gradiObrub();
      gradiLinije();
    }
    const bojeTerena = c => puni(teren, 'aC', c);
    const udioTerena = u => puni(teren, 'aI', u);
    const uvTerena = uv => puni(teren, 'aT', uv);
    // tačke po terenu: zgusnute na pola koraka mreže i malo podignute (da ih trouglovi terena ne „pojedu”)
    function poTerenu(xz, zatvorena) {
      const { nx, ny, d, h, mn } = st, korak = Math.min(d.dx, d.dy) / 2, out = [], idx = [];
      const dig = Math.max(2, (st.mx - st.mn) * st.z * 0.01, skala * 0.0015);
      const n = xz.length, kraj = zatvorena ? n : n - 1;
      for (let i = 0; i < kraj; i++) {
        const q = xz[i], r = xz[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / korak));
        for (let j = 0; j < k; j++) { const x = q[0] + (r[0] - q[0]) * j / k, z = q[1] + (r[1] - q[1]) * j / k; out.push([x, (visinaMreze(h, nx, ny, d, x, z) - mn) * st.z + dig, z]); idx.push(i + (j ? 1 : 0)); }
      }
      if (!zatvorena && n) { const q = xz[n - 1]; out.push([q[0], (visinaMreze(h, nx, ny, d, q[0], q[1]) - mn) * st.z + dig, q[1]]); idx.push(n - 1); }
      return { p3: out, idx };
    }
    function gradiObrub() {
      brisiL(obrubL); obrubL = null;
      if (!st.ring || !st.h) return;
      const pts = st.ring.slice(0, -1).map(([la, lo]) => uSvijet(la, lo));
      if (pts.length < 3) return;
      obrubL = linijaBaferi(linijaGeom(poTerenu(pts, true).p3, null, true));
    }
    // linije (npr. trasa puta) kao trake po terenu s bojom po tački; svjetski x/z iz lat/lon
    const uSvijet = (la, lo) => { const bb = st.bb, d = st.d; return [(lo - bb.w) / (bb.e - bb.w) * d.W - d.W / 2, (bb.n - la) / (bb.n - bb.s) * d.H - d.H / 2]; };
    function postaviLinije(l) { linije = l || []; if (st.h) gradiLinije(); }
    function gradiLinije() {
      linMesh.forEach(m => brisiL(m.L)); linMesh = [];
      if (!st.h) return;
      const jedna = st.linBoja && st.linBoja !== 'nagib' ? hex(st.linBoja) : null;
      for (const lin of linije) {
        if (!lin.pts || lin.pts.length < 2) continue;
        const xz = lin.pts.map(([la, lo]) => uSvijet(la, lo)), { p3, idx } = poTerenu(xz, false);
        const boje = idx.map(i => (lin.boje && jedna) || hex((lin.boje && lin.boje[i]) || lin.boja || '#f97316'));
        linMesh.push({ L: linijaBaferi(linijaGeom(p3, boje, false)), obris: lin.obris !== false, tanka: !!lin.tanka });
      }
    }
    // ekranske koordinate (CSS px) tačke lat/lon na terenu, null iza kamere
    function naEkran(la, lo, iznad) {
      if (!st.m || !st.h) return null;
      const [X, Z] = uSvijet(la, lo), Y = (visinaMreze(st.h, st.nx, st.ny, st.d, X, Z) - st.mn) * st.z + (iznad || 0), m = st.m;
      const w = m[3] * X + m[7] * Y + m[11] * Z + m[15]; if (w <= 0) return null;
      const x = (m[0] * X + m[4] * Y + m[8] * Z + m[12]) / w, y = (m[1] * X + m[5] * Y + m[9] * Z + m[13]) / w;
      return [(x + 1) / 2 * canvas.clientWidth, (1 - y) / 2 * canvas.clientHeight];
    }
    function crtaj() {
      const dpr = Math.min(root.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), hh = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      gl.viewport(0, 0, w, hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      // cilj kamere = sredina makete + pomak (pan mišem/tastaturom na računaru)
      const t = [tgt[0] + (st.px || 0), tgt[1], tgt[2] + (st.pz || 0)], cp = Math.cos(st.pitch), e = [t[0] + st.dist * cp * Math.sin(st.yaw), t[1] + st.dist * Math.sin(st.pitch), t[2] + st.dist * cp * Math.cos(st.yaw)];
      const m = mul(perspektiva(50 * RAD, w / hh, skala * 0.02, skala * 12), lookAt(e, t, [0, 1, 0]));
      gl.uniformMatrix4fv(U.uM, false, m); gl.uniform3f(U.uL, -0.55, 0.62, -0.56); gl.uniform1f(U.uZ, st.z || 1); gl.uniform1f(U.uH0, st.mn || 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.uTex, 0);
      const sol = c => gl.uniform4f(U.uSolid, c[0], c[1], c[2], c[3]);
      // teren
      sol([0, 0, 0, 0]); gl.uniform1f(U.uS, st.sjena); gl.uniform1f(U.uTx, imaTex && st.tx ? 1 : 0); gl.uniform1f(U.uOut, st.out);
      gl.uniform4f(U.uFill, st.fill[0], st.fill[1], st.fill[2], st.fill[3]); gl.uniform1f(U.uIso, st.iso || 0);
      veži(teren, { aT: [0, 0], aI: [1], aC: [0.6, 0.6, 0.6] }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, teren.idx); gl.drawElements(gl.TRIANGLES, teren.nIdx, gl.UNSIGNED_SHORT, 0);
      // bok bez teksture, ispune i izohipsi
      gl.uniform1f(U.uTx, 0); gl.uniform1f(U.uOut, 1); gl.uniform4f(U.uFill, 0, 0, 0, 0); gl.uniform1f(U.uIso, 0);
      if (bok.n) { veži(bok, { aT: [0, 0], aI: [1] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, bok.n); }
      // linije u ekranskim pikselima (obrub poligona, trase): drugi program, bez upisa dubine
      ugasi(A);
      if ((obrubL && st.obrub[3] > 0 && st.obrubW > 0) || linMesh.length) {
        gl.useProgram(prL); gl.uniformMatrix4fv(UL.uM, false, m); gl.uniform2f(UL.uVp, w / 2, hh / 2);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.depthFunc(gl.LEQUAL);
        if (obrubL && st.obrub[3] > 0 && st.obrubW > 0) crtajL(obrubL, (1 + st.obrubW * 1.6) * dpr, st.obrub, 1);
        const ob = st.linObris || 'oba', jezgro = 3 * (st.linW || 1) * dpr;
        for (const lm of linMesh) {
          const j = lm.tanka ? 2 * dpr : jezgro;
          if (lm.obris && !lm.tanka) {
            if (ob === 'oba' || ob === 'tamni') crtajL(lm.L, j + (ob === 'oba' ? 5 : 3) * dpr, [0.04, 0.07, 0.11, 0.9], 1);
            if (ob === 'oba' || ob === 'bijeli') crtajL(lm.L, j + 2.5 * dpr, [1, 1, 1, 1], 1);
          }
          crtajL(lm.L, j, [1, 1, 1, 1], 0);
        }
        gl.depthMask(true); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS);
        ugasi(AL); gl.useProgram(pr);
      }
      st.m = m;
      st.sjever = ugaoSjevera(m, t, skala * 0.2);
      if (st.poCrtanju) st.poCrtanju();
    }
    let raf = 0;
    const uskoro = cb => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; crtaj(); if (cb) cb(); }); };
    return { st, der, maxTex, gradi, gradiObrub, gradiLinije, postaviLinije, naEkran, bojeTerena, udioTerena, uvTerena, postaviTeksturu, crtaj, uskoro, gl, skala: () => skala };
  }

  // ── Panel ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const KLJUC = 'usf_t3d';
  const zadano = () => ({ nacin: 'visina', podloga: '', obrubBoja: '#facc15', obrubW: 1, obrubOp: 100, ispunaBoja: '#22c55e', ispunaOp: 0, izvan: 45, iso: 'auto', z: 1.5, sjena: true, linW: 1, linObris: 'oba', linBoja: 'nagib' });
  const citaj = () => { try { return Object.assign(zadano(), JSON.parse(localStorage.getItem(KLJUC) || '{}')); } catch (e) { return zadano(); } };
  const pisi = o => { try { localStorage.setItem(KLJUC, JSON.stringify(o)); } catch (e) {} };
  const BOJE = ['#facc15', '#ef4444', '#f97316', '#22c55e', '#38bdf8', '#a855f7', '#ffffff', '#111827'];
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rgba = (hx, op) => [...hex(hx), op / 100];

  // Izvori podloge: offline karte koje pokrivaju obuhvat + slojevi pločica trenutno na karti
  function izvoriPodloge(bb) {
    const out = [], vidjeni = new Set();
    try {
      for (const r of (typeof _sqlLayers !== 'undefined' ? _sqlLayers : [])) {
        if (!r.layer) continue;
        const b = r.bounds; let pok = true;
        try { if (b && b.intersects) pok = b.intersects(L.latLngBounds([bb.s, bb.w], [bb.n, bb.e])); } catch (e) {}
        out.push({ k: 'sql:' + r.id, ime: '🗂 ' + String(r.name).replace(/\.(sqlitedb|mbtiles)$/i, ''), l: r.layer, pok }); vidjeni.add(r.layer);
      }
    } catch (e) {}
    try {
      const sl = root.USFSlika && root.USFSlika.slojeviPodloge ? root.USFSlika.slojeviPodloge() : [];
      sl.forEach((l, i) => { if (!vidjeni.has(l)) out.push({ k: 'map:' + i, ime: '🌍 ' + ((root.USFSlika.imeSloja && root.USFSlika.imeSloja(l)) || 'Podloga s karte ' + (i + 1)), l, pok: true }); });
    } catch (e) {}
    return out.sort((a, b) => (b.pok - a.pok));
  }

  // Računar = html.desk ili fini pokazivač (miš/touchpad) na širokom ekranu — raspored i kontrole mišem
  function jeRacunar() {
    try {
      const h = document.documentElement;
      return h.classList.contains('desk') || !!(root.matchMedia && root.matchMedia('(pointer: fine)').matches && root.innerWidth >= 900);
    } catch (e) { return false; }
  }
  const jeLite = () => { try { return document.documentElement.classList.contains('lite'); } catch (e) { return false; } };
  // Pomak cilja kamere za povlačenje ekrana (dx, dy px): desno = scena ide desno, dolje = scena prilazi
  function pomakCilja(yaw, dist, visinaPx, dx, dy) {
    const k = dist / Math.max(1, visinaPx) * 1.1, s = Math.sin(yaw), c = Math.cos(yaw);
    return [-(c * dx) * k - s * dy * k, (s * dx) * k - c * dy * k];
  }

  // tačka p (px) preklapa neku iz liste: oznaka ~40 px široka, visina h iznad tačke
  function preklapa(lista, p, h) {
    for (const q of lista) if (Math.abs(q[0] - p[0]) < 42 && Math.abs(q[1] - p[1]) < h) return true;
    return false;
  }

  let _otvoren = null;
  // opc: { bezPoligona (ring je samo obuhvat), linije: [{pts:[[la,lo]…], boja, boje:[hex po tački], sirina}], tacke: [{la, lo, oz, boja, opis}], legenda: html }
  async function otvori(ring, naziv, opc = {})  {
    if (_otvoren) zatvori();
    if (!Array.isArray(ring) || ring.length < 3) { showToast('⚠ Nema poligona za 3D'); return; }
    // računar bez štedljivog načina: gušća mreža — ~2,8× više tjemena, i dalje ≤ MAX_VERT
    const desk = jeRacunar(), bb = bbox(ring), d = dimMreze(bb, desk && !jeLite() ? 250 : 150), S = citaj();
    if (ring.length && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) ring = ring.concat([ring[0]]);
    const el = document.createElement('div');
    el.id = 't3d'; if (desk) el.classList.add('t3-desk');
    const swatch = (grupa) => BOJE.map(b => `<button class="t3-sw" data-g="${grupa}" data-b="${b}" style="--b:${b}" aria-label="${b}"></button>`).join('') + `<input type="color" data-g="${grupa}" class="t3-boja">`;
    el.innerHTML = `<div class="t3-hdr"><b>🏔 3D teren</b><span class="t3-naz"></span><button class="t3-x" aria-label="Zatvori">✕</button></div>
      <div class="t3-scena"><canvas class="t3-cv"></canvas>
        <button class="t3-kompas" id="t3-kompas" aria-label="Okreni prema sjeveru" title="Sjever gore"><span>N</span></button>
        <button class="t3-reset" id="t3-reset" aria-label="Početni pogled" title="Početni pogled">⟲</button>
        <div class="t3-info" id="t3-info">Učitavam visine… 0 %</div>
        <div class="t3-leg" id="t3-leg" hidden></div></div>
      <div class="t3-ctl" hidden>
        <div class="t3-tabs" role="tablist"><button data-t="prikaz" class="on">🗺 Prikaz</button><button data-t="poligon">▱ Poligon</button><button data-t="trasa" hidden>🛣 Trasa</button><button data-t="teren">⛰ Teren</button><button data-t="skupi" class="t3-skupi" aria-label="Skupi">▾</button></div>
        <div class="t3-tab" data-t="prikaz">
          <div class="t3-red"><button data-n="visina">⛰ Visina</button><button data-n="nagib">📐 Nagib</button><button data-n="karta">🗂 Karta</button></div>
          <div class="t3-red t3-pod" hidden><select id="t3-podloga" aria-label="Podloga"></select><span id="t3-pstat" class="t3-sm"></span></div>
        </div>
        <div class="t3-tab" data-t="poligon" hidden>
          <div class="t3-lab">Obrub</div><div class="t3-red">${swatch('obrub')}</div>
          <label class="t3-z">Debljina <b id="t3-owv"></b><input type="range" id="t3-ow" min="0" max="6" step="0.5"></label>
          <label class="t3-z">Neprovidnost obruba <b id="t3-oov"></b><input type="range" id="t3-oo" min="0" max="100" step="5"></label>
          <div class="t3-lab">Ispuna</div><div class="t3-red">${swatch('ispuna')}</div>
          <label class="t3-z">Neprovidnost ispune <b id="t3-iov"></b><input type="range" id="t3-io" min="0" max="80" step="5"></label>
          <label class="t3-z">Zatamni izvan poligona <b id="t3-zav"></b><input type="range" id="t3-za" min="0" max="80" step="5"></label>
        </div>
        <div class="t3-tab" data-t="trasa" hidden>
          <label class="t3-z">Debljina trase <b id="t3-lwv"></b><input type="range" id="t3-lw" min="0.5" max="3" step="0.25"></label>
          <div class="t3-lab">Obris (outline)</div>
          <div class="t3-red" id="t3-lobris"><button data-o="oba">⬛⬜ Tamni + bijeli</button><button data-o="bijeli">⬜ Bijeli</button><button data-o="tamni">⬛ Tamni</button><button data-o="bez">Bez</button></div>
          <div class="t3-lab">Boja trase</div>
          <div class="t3-red" id="t3-lboja"><button data-lb="nagib">🎚 Po nagibu</button><button class="t3-sw" data-lb="#f97316" style="--b:#f97316"></button><button class="t3-sw" data-lb="#facc15" style="--b:#facc15"></button><button class="t3-sw" data-lb="#ef4444" style="--b:#ef4444"></button><button class="t3-sw" data-lb="#38bdf8" style="--b:#38bdf8"></button><button class="t3-sw" data-lb="#ffffff" style="--b:#ffffff"></button></div>
        </div>
        <div class="t3-tab" data-t="teren" hidden>
          <label class="t3-z">Vertikalno uvećanje <b id="t3-zv"></b><input type="range" id="t3-zr" min="1" max="5" step="0.5"></label>
          <div class="t3-red"><label><input type="checkbox" id="t3-sjena"> Sjenčenje</label>
            <label>Izohipse <select id="t3-iso"><option value="0">bez</option><option value="auto">auto</option><option value="5">5 m</option><option value="10">10 m</option><option value="20">20 m</option><option value="50">50 m</option></select></label></div>
          <div class="t3-red"><button id="t3-png">📤 Sačuvaj sliku</button><span id="t3-visina" class="t3-sm"></span></div>
        </div>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('.t3-naz').textContent = naziv || '';
    const cv = el.querySelector('.t3-cv');
    let pr;
    try { pr = Prikaz(cv); } catch (e) { el.remove(); showToast('⚠ 3D: ' + e.message); return; }
    pr.st.bb = bb; pr.st.ring = opc.bezPoligona ? null : ring;
    if (opc.bezPoligona) el.querySelector('[data-t="poligon"]').hidden = true;
    _otvoren = { el, pr };
    el.querySelector('.t3-x').onclick = () => zatvori();
    const info = t => { const i = el.querySelector('#t3-info'); if (i) i.textContent = t; };
    let h;
    try { h = await ucitajVisine(bb, d, p => info('Učitavam visine… ' + Math.round(Math.min(1, p) * 100) + ' %')); }
    catch (e) { if (_otvoren) { showToast('⚠ 3D: ' + e.message); zatvori(); } return; }
    if (!_otvoren || _otvoren.el !== el) return;
    if (!popuniRupe(h)) { showToast('⚠ Nema visinskih podataka za ovo područje (treba internet)'); zatvori(); return; }
    const nag = nagibi(h, d.nx, d.ny, d.dx, d.dy);
    pr.st.z = S.z; pr.st.sjena = S.sjena ? 1 : 0;
    pr.gradi(h, d.nx, d.ny, d);
    pr.udioTerena(opc.bezPoligona ? new Float32Array(d.nx * d.ny).fill(1) : udioUnutra(bb, d.nx, d.ny, ring));
    pr.st.linW = S.linW; pr.st.linObris = S.linObris; pr.st.linBoja = S.linBoja;
    if (opc.linije) {
      pr.postaviLinije(opc.linije);
      const tb = el.querySelector('.t3-tabs [data-t="trasa"]'); tb.hidden = false;
      if (opc.linijeNaslov) tb.textContent = opc.linijeNaslov;
      // boje imaju značenje (npr. status sjekačke linije) — izbor jedne boje se ne nudi
      if (opc.bojeFiksne) { const lb = el.querySelector('#t3-lboja'); lb.hidden = true; lb.previousElementSibling.hidden = true; }
      const primLin = () => {
        el.querySelector('#t3-lwv').textContent = String(S.linW).replace('.', ',') + '×';
        el.querySelectorAll('#t3-lobris [data-o]').forEach(b => b.classList.toggle('on', b.dataset.o === S.linObris));
        el.querySelectorAll('#t3-lboja [data-lb]').forEach(b => b.classList.toggle('on', b.dataset.lb === S.linBoja));
        pr.st.linW = S.linW; pr.st.linObris = S.linObris; pr.st.linBoja = S.linBoja; pr.gradiLinije(); pr.uskoro();
        const lg2 = el.querySelector('.t3-leg2'); if (lg2) lg2.hidden = S.linBoja !== 'nagib';
      };
      el.querySelector('#t3-lw').value = S.linW;
      el.querySelector('#t3-lw').oninput = e => { S.linW = +e.target.value; pisi(S); primLin(); };
      el.querySelectorAll('#t3-lobris [data-o]').forEach(b => b.onclick = () => { S.linObris = b.dataset.o; pisi(S); primLin(); });
      el.querySelectorAll('#t3-lboja [data-lb]').forEach(b => b.onclick = () => { S.linBoja = b.dataset.lb; pisi(S); primLin(); });
      setTimeout(primLin, 0);
    }
    // oznake tačaka (A, B, M1…) kao HTML iznad terena — prate kameru
    const scena = el.querySelector('.t3-scena'), oznake = (opc.tacke || []).map(t => {
      const o = document.createElement('div'); o.className = 't3-pin'; o.style.setProperty('--c', t.boja || '#f97316');
      o.innerHTML = '<b></b>' + (t.opis ? '<small></small>' : ''); o.querySelector('b').textContent = t.oz || '';
      if (t.opis) o.querySelector('small').textContent = t.opis;
      scena.appendChild(o); return { t, o };
    });
    // oznake koje bi se preklopile s već prikazanom (redom iz opc.tacke) se sakriju — npr. L1…L19 gusto uz rub
    const osvjeziOznake = () => {
      const zauzeto = [];
      oznake.forEach(({ t, o }) => {
        const p = pr.naEkran(t.la, t.lo, 0);
        const ok = p && !preklapa(zauzeto, p, t.opis ? 30 : 22);
        o.hidden = !ok; if (!ok) return;
        zauzeto.push(p); o.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
      });
    };
    if (opc.legenda) { const lg = document.createElement('div'); lg.className = 't3-leg2'; lg.innerHTML = opc.legenda; scena.appendChild(lg); }
    const kompas = el.querySelector('#t3-kompas');
    const osvjeziKompas = () => { kompas.style.transform = 'rotate(' + (pr.st.sjever * 180 / Math.PI) + 'deg)'; };
    pr.st.poCrtanju = () => { osvjeziKompas(); osvjeziOznake(); };
    const crtajUskoro = () => pr.uskoro(osvjeziKompas);
    const izvori = izvoriPodloge(bb);
    let tekstura = null, tkKljuc = '';

    // ── primjena stanja ──
    function legenda() {
      const lg = el.querySelector('#t3-leg');
      if (S.nacin === 'nagib') { lg.hidden = false; lg.innerHTML = [['0–10', '#22c55e'], ['10–20', '#84cc16'], ['20–30', '#facc15'], ['30–40', '#f97316'], ['40–50', '#dc2626'], ['>50', '#7e22ce']].map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('') + '<small>nagib %</small>'; }
      else if (S.nacin === 'visina') { lg.hidden = false; lg.innerHTML = `<span class="t3-ramp"></span><small>${Math.round(pr.st.mn)} – ${Math.round(pr.st.mx)} m</small>`; }
      else lg.hidden = true;
    }
    function primijeniBoje() {
      const { c } = boje(h, nag, d.nx, d.ny, S.nacin === 'karta' && !tekstura ? 'visina' : S.nacin);
      pr.bojeTerena(c); pr.st.tx = S.nacin === 'karta' && tekstura ? 1 : 0;
      el.querySelectorAll('[data-n]').forEach(b => b.classList.toggle('on', b.dataset.n === S.nacin));
      el.querySelector('.t3-pod').hidden = S.nacin !== 'karta';
      legenda();
    }
    async function ucitajPodlogu() {
      const iz = izvori.find(x => x.k === S.podloga) || izvori.find(x => x.pok) || izvori[0];
      const stat = el.querySelector('#t3-pstat');
      if (!iz) { stat.textContent = 'Nema offline karte ni podloge — učitaj kartu u tabu Karte'; tekstura = null; pr.postaviTeksturu(null); primijeniBoje(); crtajUskoro(); return; }
      el.querySelector('#t3-podloga').value = iz.k;
      if (tkKljuc === iz.k && tekstura) { primijeniBoje(); crtajUskoro(); return; }
      stat.textContent = 'Učitavam podlogu…';
      let lite = false; try { lite = typeof _LITE !== 'undefined' && !!_LITE; } catch (e) {}
      const tk = await teksturaIzSloja(iz.l, bb, p => { stat.textContent = 'Učitavam podlogu… ' + Math.round(p * 100) + ' %'; },
        { maxPx: Math.min(pr.maxTex || 2048, 4096), maxPl: lite ? 120 : 220, maxPov: lite ? 2048 * 2048 : 4096 * 2048 });
      if (!_otvoren || _otvoren.el !== el) return;
      if (!tk || tk.zaprljan) {
        tekstura = null; tkKljuc = ''; pr.postaviTeksturu(null);
        stat.textContent = tk && tk.zaprljan ? '⚠ Ova podloga ne dozvoljava 3D (server bez CORS-a) — izaberi offline kartu' : '⚠ Karta nema pločica za ovo područje';
      } else {
        tekstura = tk; tkKljuc = iz.k; pr.postaviTeksturu(tk); pr.uvTerena(uvMreze(bb, d.nx, d.ny, tk));
        stat.textContent = tk.ok < tk.uk ? `${tk.ok}/${tk.uk} pločica (z${tk.z})` : `z${tk.z} · ${tk.cv.width}×${tk.cv.height} px`;
      }
      primijeniBoje(); crtajUskoro();
    }
    function primijeniPoligon() {
      pr.st.obrub = rgba(S.obrubBoja, S.obrubW > 0 ? S.obrubOp : 0); pr.st.obrubW = S.obrubW;
      pr.st.fill = rgba(S.ispunaBoja, S.ispunaOp); pr.st.out = 1 - S.izvan / 100;
      el.querySelector('#t3-owv').textContent = S.obrubW ? String(S.obrubW).replace('.', ',') + '×' : 'bez';
      el.querySelector('#t3-oov').textContent = S.obrubOp + ' %'; el.querySelector('#t3-iov').textContent = S.ispunaOp + ' %'; el.querySelector('#t3-zav').textContent = S.izvan + ' %';
      el.querySelectorAll('.t3-sw[data-g]').forEach(b => b.classList.toggle('on', b.dataset.b === (b.dataset.g === 'obrub' ? S.obrubBoja : S.ispunaBoja)));
      el.querySelector('.t3-boja[data-g="obrub"]').value = S.obrubBoja; el.querySelector('.t3-boja[data-g="ispuna"]').value = S.ispunaBoja;
    }
    function primijeniTeren() {
      pr.st.sjena = S.sjena ? 1 : 0;
      pr.st.iso = !pr.der ? 0 : S.iso === 'auto' ? intervalIzohipsi(pr.st.mx - pr.st.mn) : +S.iso;
      el.querySelector('#t3-zv').textContent = String(S.z).replace('.', ',') + '×';
      el.querySelector('#t3-visina').textContent = Math.round(pr.st.mn) + '–' + Math.round(pr.st.mx) + ' m n.v.' + (pr.st.iso ? ' · izohipse ' + pr.st.iso + ' m' : '');
    }
    const sacuvaj = () => pisi(S);

    // ── kontrole ──
    const sel = el.querySelector('#t3-podloga');
    sel.innerHTML = izvori.length ? izvori.map(x => `<option value="${esc(x.k)}">${esc(x.ime)}${x.pok ? '' : ' (van obuhvata)'}</option>`).join('') : '<option value="">— nema karata —</option>';
    el.querySelector('#t3-ow').value = S.obrubW; el.querySelector('#t3-oo').value = S.obrubOp; el.querySelector('#t3-io').value = S.ispunaOp; el.querySelector('#t3-za').value = S.izvan;
    el.querySelector('#t3-zr').value = S.z; el.querySelector('#t3-sjena').checked = S.sjena; el.querySelector('#t3-iso').value = S.iso;
    if (!pr.der) { const o = el.querySelector('#t3-iso'); o.disabled = true; o.title = 'Uređaj ne podržava izohipse u 3D'; }
    el.querySelectorAll('.t3-tabs button').forEach(b => b.onclick = () => {
      const t = b.dataset.t, ctl = el.querySelector('.t3-ctl');
      if (t === 'skupi') { ctl.classList.toggle('skupljeno'); b.textContent = ctl.classList.contains('skupljeno') ? '▴' : '▾'; requestAnimationFrame(() => pr.uskoro(osvjeziKompas)); return; }
      ctl.classList.remove('skupljeno'); el.querySelector('.t3-skupi').textContent = '▾';
      el.querySelectorAll('.t3-tabs button').forEach(x => x.classList.toggle('on', x === b));
      el.querySelectorAll('.t3-tab').forEach(x => { x.hidden = x.dataset.t !== t; });
      requestAnimationFrame(() => pr.uskoro(osvjeziKompas));
    });
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { S.nacin = b.dataset.n; sacuvaj(); if (S.nacin === 'karta') ucitajPodlogu(); else { primijeniBoje(); crtajUskoro(); } });
    sel.onchange = () => { S.podloga = sel.value; sacuvaj(); ucitajPodlogu(); };
    el.querySelectorAll('.t3-sw[data-g]').forEach(b => b.onclick = () => { S[b.dataset.g === 'obrub' ? 'obrubBoja' : 'ispunaBoja'] = b.dataset.b; if (b.dataset.g === 'ispuna' && !S.ispunaOp) { S.ispunaOp = 30; el.querySelector('#t3-io').value = 30; } sacuvaj(); primijeniPoligon(); crtajUskoro(); });
    el.querySelectorAll('.t3-boja').forEach(i => i.oninput = () => { S[i.dataset.g === 'obrub' ? 'obrubBoja' : 'ispunaBoja'] = i.value; if (i.dataset.g === 'ispuna' && !S.ispunaOp) { S.ispunaOp = 30; el.querySelector('#t3-io').value = 30; } sacuvaj(); primijeniPoligon(); crtajUskoro(); });
    const klizac = (id, k, gradiObrub) => { el.querySelector(id).oninput = e => { S[k] = +e.target.value; sacuvaj(); primijeniPoligon(); if (gradiObrub) pr.gradiObrub(); crtajUskoro(); }; };
    klizac('#t3-ow', 'obrubW', true); klizac('#t3-oo', 'obrubOp'); klizac('#t3-io', 'ispunaOp'); klizac('#t3-za', 'izvan');
    el.querySelector('#t3-zr').oninput = e => { S.z = +e.target.value; pr.st.z = S.z; sacuvaj(); pr.gradi(h, d.nx, d.ny, d); primijeniTeren(); crtajUskoro(); };
    el.querySelector('#t3-sjena').onchange = e => { S.sjena = e.target.checked; sacuvaj(); primijeniTeren(); crtajUskoro(); };
    el.querySelector('#t3-iso').onchange = e => { S.iso = e.target.value; sacuvaj(); primijeniTeren(); crtajUskoro(); };
    el.querySelector('#t3-png').onclick = () => {
      pr.crtaj();
      // nebo (CSS gradijent) nije u canvasu — slika dobija istu pozadinu
      const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
      const g = o.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, o.height);
      gr.addColorStop(0, '#5b8db8'); gr.addColorStop(0.5, '#2c4f6b'); gr.addColorStop(1, '#0f1a21');
      g.fillStyle = gr; g.fillRect(0, 0, o.width, o.height); g.drawImage(cv, 0, 0);
      g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `600 ${Math.round(o.width / 30)}px system-ui, sans-serif`; g.fillText((naziv || '3D teren'), o.width * 0.03, o.height * 0.05);
      o.toBlob(b => { if (!b) { showToast('⚠ Slika nije napravljena'); return; } const ime = ('3D_' + (naziv || 'teren')).replace(/[^\w\-čćžšđČĆŽŠĐ]+/g, '_').slice(0, 60) + '.png'; if (typeof _izvozFajl === 'function') _izvozFajl(ime, b, 'image/png', '3D teren'); }, 'image/png');
    };

    info(desk ? 'Lijevi klik: okreni i nagni · desni klik / Shift: pomjeri · kotačić: zum · tastatura: ← → ↑ ↓, W A S D, + −, R, N, Esc'
      : '1 prst: okreni i nagni · 2 prsta: okreni, zumiraj, nagni · 2× dodir: početni pogled');
    setTimeout(() => { const i = el.querySelector('#t3-info'); if (i) i.classList.add('blijedi'); }, 5000);
    // računar: sve sekcije jedna ispod druge u desnom stupcu (mjesta ima), bez tabova
    if (desk) {
      el.querySelector('.t3-tabs').hidden = true;
      el.querySelectorAll('.t3-tab').forEach(tab => {
        const b = el.querySelector(`.t3-tabs [data-t="${tab.dataset.t}"]`);
        tab.hidden = !!(b && b.hidden);
        const n = document.createElement('div'); n.className = 't3-sek-nas'; n.textContent = b ? b.textContent : ''; tab.prepend(n);
      });
    }
    el.querySelector('.t3-ctl').hidden = false;
    primijeniPoligon(); primijeniTeren(); primijeniBoje();
    if (S.nacin === 'karta') ucitajPodlogu();
    pr.crtaj(); osvjeziKompas();

    // ── dodir / miš ──
    const POC = { yaw: pr.st.yaw, pitch: pr.st.pitch, dist: pr.st.dist, px: 0, pz: 0 };
    const ogranici = () => {
      pr.st.pitch = Math.min(1.52, Math.max(0.06, pr.st.pitch));
      pr.st.dist = Math.min(pr.skala() * 4, Math.max(pr.skala() * 0.05, pr.st.dist));
      const lim = pr.skala() * 0.6; pr.st.px = Math.max(-lim, Math.min(lim, pr.st.px)); pr.st.pz = Math.max(-lim, Math.min(lim, pr.st.pz));
    };
    const pomjeri = (dx, dy) => { const [x, z] = pomakCilja(pr.st.yaw, pr.st.dist, cv.clientHeight, dx, dy); pr.st.px += x; pr.st.pz += z; };
    const tacke = new Map();
    let zadnjiDodir = 0;
    cv.style.touchAction = 'none';
    cv.oncontextmenu = e => e.preventDefault();
    cv.onpointerdown = e => {
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      // miš: desno/srednje dugme ili Shift = pomjeranje (pan)
      tacke.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.pointerType === 'mouse' && (e.button === 1 || e.button === 2 || e.shiftKey) });
      if (e.pointerType === 'mouse') cv.classList.add('vuce');
      if (tacke.size === 1) { const t = Date.now(); if (t - zadnjiDodir < 300) { Object.assign(pr.st, POC); crtajUskoro(); } zadnjiDodir = t; }
    };
    cv.onpointermove = e => {
      const t = tacke.get(e.pointerId); if (!t) return;
      if (tacke.size === 1 && t.pan) pomjeri(e.clientX - t.x, e.clientY - t.y);
      else if (tacke.size === 1) { pr.st.yaw -= (e.clientX - t.x) * 0.008; pr.st.pitch += (e.clientY - t.y) * 0.006; }
      else {
        const [ia, ib] = [...tacke.keys()], a0 = { ...tacke.get(ia) }, b0 = { ...tacke.get(ib) };
        const nova = { x: e.clientX, y: e.clientY }, g = dvaPrsta(a0, b0, e.pointerId === ia ? nova : a0, e.pointerId === ib ? nova : b0);
        pr.st.yaw += g.ugao; pr.st.dist /= g.k; pr.st.pitch += g.dy * 0.005;
      }
      t.x = e.clientX; t.y = e.clientY;
      ogranici(); crtajUskoro();
    };
    cv.onpointerup = cv.onpointercancel = e => { tacke.delete(e.pointerId); if (!tacke.size) cv.classList.remove('vuce'); };
    // kotačić/touchpad: zum proporcionalan pomaku (touchpad šalje sitne korake, ctrl+kotačić = pinch)
    cv.onwheel = e => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      pr.st.dist *= Math.exp(Math.max(-0.5, Math.min(0.5, dy * (e.ctrlKey ? 0.01 : 0.0015)))); ogranici(); crtajUskoro();
    };
    cv.ondblclick = () => { Object.assign(pr.st, POC); crtajUskoro(); };
    // tastatura (računar): strelice okreću/naginju, WASD pomjera, +/− zum, R početni, N sjever, Esc zatvara
    const tipke = e => {
      if (!_otvoren || _otvoren.el !== el) return;
      const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'SELECT' || tg.tagName === 'TEXTAREA')) return;
      const k = e.key, st = pr.st, kor = cv.clientHeight * 0.08;
      let ok = true;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); zatvori(); return; }
      else if (k === 'ArrowLeft') st.yaw += 0.12; else if (k === 'ArrowRight') st.yaw -= 0.12;
      else if (k === 'ArrowUp') st.pitch += 0.08; else if (k === 'ArrowDown') st.pitch -= 0.08;
      else if (k === '+' || k === '=') st.dist *= 0.85; else if (k === '-' || k === '_') st.dist /= 0.85;
      else if (k === 'w' || k === 'W') pomjeri(0, kor); else if (k === 's' || k === 'S') pomjeri(0, -kor);
      else if (k === 'a' || k === 'A') pomjeri(kor, 0); else if (k === 'd' || k === 'D') pomjeri(-kor, 0);
      else if (k === 'r' || k === 'R' || k === '0') Object.assign(st, POC);
      else if (k === 'n' || k === 'N') st.yaw = 0;
      else ok = false;
      if (ok) { e.preventDefault(); ogranici(); crtajUskoro(); }
    };
    document.addEventListener('keydown', tipke, true);
    _otvoren.tipke = tipke;
    kompas.onclick = () => { pr.st.yaw = 0; crtajUskoro(); };
    el.querySelector('#t3-reset').onclick = () => { Object.assign(pr.st, POC); crtajUskoro(); };
    _otvoren.onres = () => pr.uskoro(osvjeziKompas);
    root.addEventListener('resize', _otvoren.onres);
  }
  function zatvori() {
    if (!_otvoren) return;
    root.removeEventListener('resize', _otvoren.onres);
    if (_otvoren.tipke) document.removeEventListener('keydown', _otvoren.tipke, true);
    try { const e = _otvoren.pr && _otvoren.pr.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {}
    _otvoren.el.remove(); _otvoren = null;
  }

  // Prsten (lat, lng) iz Leaflet sloja / GeoJSON-a; najveći prsten kod MultiPolygon-a
  function prstenIz(gj) {
    const g = gj && (gj.geometry || gj); if (!g) return null;
    const lista = g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : g.type === 'Polygon' ? [g.coordinates[0]] : [];
    if (!lista.length) return null;
    const pov = r => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(a); };
    lista.sort((a, b) => pov(b) - pov(a));
    return lista[0].map(([lo, la]) => [la, lo]);
  }

  root.USFTeren3D = { otvori, zatvori, prstenIz, bbox, dimMreze, uPoligonu, popuniRupe, nagibi, normale, bojaVisine, bojaNagiba, boje, indeksi,
    mul, perspektiva, lookAt, trakaOtvorena, linijaGeom, dvaPrsta, pomakCilja, jeRacunar, preklapa, rubIndeksi, ugaoSjevera, udioUnutra, visinaMreze, traka, intervalIzohipsi, merkator, zoomTeksture, uvMreze, fs };
})(typeof window !== 'undefined' ? window : globalThis);

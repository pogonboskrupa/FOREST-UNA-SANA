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

  function boje(h, nag, nx, ny, bb, ring, nacin, samoPoligon) {
    let mn = Infinity, mx = -Infinity;
    for (const v of h) { if (v < mn) mn = v; if (v > mx) mx = v; }
    const c = new Float32Array(nx * ny * 3), sir = mx - mn || 1;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x, rgb = nacin === 'nagib' ? bojaNagiba(nag[i]) : bojaVisine((h[i] - mn) / sir);
      const la = bb.n - (bb.n - bb.s) * y / (ny - 1), lo = bb.w + (bb.e - bb.w) * x / (nx - 1);
      const unutra = !samoPoligon || !ring || uPoligonu(la, lo, ring), f = unutra ? 1 : 0.55;
      c[i * 3] = rgb[0] * f; c[i * 3 + 1] = rgb[1] * f; c[i * 3 + 2] = rgb[2] * f;
    }
    return { c, mn, mx };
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
  const VS = 'attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;uniform mat4 uM;varying vec3 vN;varying vec3 vC;void main(){vN=aN;vC=aC;gl_Position=uM*vec4(aP,1.0);}';
  const FS = 'precision mediump float;varying vec3 vN;varying vec3 vC;uniform vec3 uL;uniform float uS;void main(){float l=max(dot(normalize(vN),uL),0.0);float k=mix(1.0,0.38+0.8*l,uS);gl_FragColor=vec4(vC*k,1.0);}';

  function Prikaz(canvas, geo) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL nije dostupan');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    gl.useProgram(pr);
    const loc = { P: gl.getAttribLocation(pr, 'aP'), N: gl.getAttribLocation(pr, 'aN'), C: gl.getAttribLocation(pr, 'aC'), M: gl.getUniformLocation(pr, 'uM'), L: gl.getUniformLocation(pr, 'uL'), S: gl.getUniformLocation(pr, 'uS') };
    const buf = () => gl.createBuffer(), bP = buf(), bN = buf(), bC = buf(), bI = buf(), lP = buf(), lN = buf(), lC = buf(), sP = buf(), sN = buf(), sC = buf();
    const st = { yaw: 0.6, pitch: 0.75, dist: 1, sjena: 1, z: 1.5, sjever: 0 };
    let nSkirt = 0, nInd = 0, nLin = 0, tgt = [0, 0, 0], skala = 1;
    const dohvat = (b, data, tip = gl.ARRAY_BUFFER) => { gl.bindBuffer(tip, b); gl.bufferData(tip, data, gl.STATIC_DRAW); };

    function gradi(h, nx, ny, d, c, linija) {
      st.nx = nx; st.ny = ny; st.d = d; st.h = h;
      const p = new Float32Array(nx * ny * 3);
      let mn = Infinity, mx = -Infinity;
      for (const v of h) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
      st.mn = mn; st.mx = mx;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = (y * nx + x) * 3;
        p[i] = x * d.dx - d.W / 2; p[i + 1] = (h[y * nx + x] - mn) * st.z; p[i + 2] = y * d.dy - d.H / 2;
      }
      dohvat(bP, p); dohvat(bN, normale(h, nx, ny, d.dx, d.dy, st.z)); dohvat(bC, c);
      dohvat(bI, indeksi(nx, ny), gl.ELEMENT_ARRAY_BUFFER); nInd = (nx - 1) * (ny - 1) * 6;
      skala = Math.max(d.W, d.H);
      // bočne stranice bloka do podnožja (izgled „makete”): po tački ruba gornje (teren) i donje (podnožje) tjeme
      const rub = rubIndeksi(nx, ny), dno = -Math.max((mx - mn) * st.z * 0.12, skala * 0.025), sp = [], sn = [], sc = [];
      rub.concat([rub[0]]).forEach((i, k, a) => {
        const x = p[i * 3], z = p[i * 3 + 2], j = a[Math.min(k + 1, a.length - 1)], jj = a[Math.max(k - 1, 0)];
        let nxv = p[jj * 3 + 2] - p[j * 3 + 2], nzv = p[j * 3] - p[jj * 3]; const l = Math.hypot(nxv, nzv) || 1; nxv /= l; nzv /= l;
        const t = 0.5 + 0.5 * (p[i * 3 + 1] / ((mx - mn) * st.z || 1));
        sp.push(x, p[i * 3 + 1], z, x, dno, z); sn.push(-nxv, 0, -nzv, -nxv, 0, -nzv);
        sc.push(0.42 * t, 0.3 * t, 0.2 * t, 0.2, 0.14, 0.1);
      });
      dohvat(sP, new Float32Array(sp)); dohvat(sN, new Float32Array(sn)); dohvat(sC, new Float32Array(sc)); nSkirt = sp.length / 3;
      tgt = [0, ((mx - mn) * st.z) / 3, 0];
      if (!st.dist || st.dist === 1) st.dist = skala * 1.7;
      if (linija) gradiLiniju(linija);
    }
    function gradiLiniju(l) { // l: [[la, lo]...] → visina uzorkovana iz mreže
      const { nx, ny, d, h, mn } = st, bb = st.bb, p = [], n = [], c = [];
      for (const [la, lo] of l) {
        const fx = (lo - bb.w) / (bb.e - bb.w) * (nx - 1), fy = (bb.n - la) / (bb.n - bb.s) * (ny - 1);
        const x = Math.min(nx - 1, Math.max(0, Math.round(fx))), y = Math.min(ny - 1, Math.max(0, Math.round(fy)));
        p.push(fx * d.dx - d.W / 2, (h[y * nx + x] - mn) * st.z + 4, fy * d.dy - d.H / 2); n.push(0, 1, 0); c.push(1, 0.9, 0.15);
      }
      dohvat(lP, new Float32Array(p)); dohvat(lN, new Float32Array(n)); dohvat(lC, new Float32Array(c)); nLin = l.length;
    }
    function crtaj() {
      const dpr = Math.min(root.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), hh = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      gl.viewport(0, 0, w, hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const cp = Math.cos(st.pitch), e = [tgt[0] + st.dist * cp * Math.sin(st.yaw), tgt[1] + st.dist * Math.sin(st.pitch), tgt[2] + st.dist * cp * Math.cos(st.yaw)];
      const m = mul(perspektiva(50 * RAD, w / hh, skala * 0.02, skala * 12), lookAt(e, tgt, [0, 1, 0]));
      gl.uniformMatrix4fv(loc.M, false, m); gl.uniform3f(loc.L, -0.55, 0.62, -0.56); gl.uniform1f(loc.S, st.sjena);
      const veze = (a, b, c) => { [[loc.P, a], [loc.N, b], [loc.C, c]].forEach(([l, bf]) => { gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); }); };
      veze(bP, bN, bC); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bI); gl.drawElements(gl.TRIANGLES, nInd, gl.UNSIGNED_SHORT, 0);
      if (nSkirt) { veze(sP, sN, sC); gl.drawArrays(gl.TRIANGLE_STRIP, 0, nSkirt); }
      st.sjever = ugaoSjevera(m, tgt, skala * 0.2);
      if (nLin) { veze(lP, lN, lC); gl.uniform1f(loc.S, 0); gl.drawArrays(gl.LINE_STRIP, 0, nLin); }
    }
    let raf = 0;
    const uskoro = cb => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; crtaj(); if (cb) cb(); }); };
    return { st, gradi, gradiLiniju, crtaj, uskoro, gl, tgt: () => tgt, skala: () => skala };
  }

  // ── Panel ──────────────────────────────────────────────────────────────────────────────────────────────────────
  let _otvoren = null;
  async function otvori(ring, naziv) {
    if (_otvoren) zatvori();
    if (!Array.isArray(ring) || ring.length < 3) { showToast('⚠ Nema poligona za 3D'); return; }
    const bb = bbox(ring), d = dimMreze(bb);
    const el = document.createElement('div');
    el.id = 't3d';
    el.innerHTML = `<div class="t3-hdr"><b>🏔 3D teren</b><span class="t3-naz"></span><button class="t3-x" aria-label="Zatvori">✕</button></div>
      <div class="t3-scena"><canvas class="t3-cv"></canvas>
        <button class="t3-kompas" id="t3-kompas" aria-label="Okreni prema sjeveru" title="Sjever gore"><span>N</span></button>
        <button class="t3-reset" id="t3-reset" aria-label="Početni pogled" title="Početni pogled">⟲</button></div>
      <div class="t3-info" id="t3-info">Učitavam visine… 0 %</div>
      <div class="t3-ctl" hidden>
        <div class="t3-red"><button data-n="visina" class="on">⛰ Visina</button><button data-n="nagib">📐 Nagib</button><label><input type="checkbox" id="t3-sjena" checked> Sjenčenje</label><label><input type="checkbox" id="t3-izvan" checked> Zatamni izvan</label></div>
        <label class="t3-z">Vertikalno uvećanje <b id="t3-zv">1,5×</b><input type="range" id="t3-zr" min="1" max="5" step="0.5" value="1.5"></label>
        <div class="t3-red"><button id="t3-png">📤 Sačuvaj sliku</button><span id="t3-visina" class="t3-sm"></span></div>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('.t3-naz').textContent = naziv || '';
    const cv = el.querySelector('.t3-cv');
    let pr;
    try { pr = Prikaz(cv, null); } catch (e) { el.remove(); showToast('⚠ 3D: ' + e.message); return; }
    pr.st.bb = bb;
    _otvoren = { el, pr };
    const zatv = () => zatvori();
    el.querySelector('.t3-x').onclick = zatv;
    let h;
    try {
      h = await ucitajVisine(bb, d, p => { const i = el.querySelector('#t3-info'); if (i) i.textContent = 'Učitavam visine… ' + Math.round(Math.min(1, p) * 100) + ' %'; });
    } catch (e) { if (_otvoren) { showToast('⚠ 3D: ' + e.message); zatvori(); } return; }
    if (!_otvoren || _otvoren.el !== el) return;
    if (!popuniRupe(h)) { showToast('⚠ Nema visinskih podataka za ovo područje (treba internet)'); zatvori(); return; }
    const nag = nagibi(h, d.nx, d.ny, d.dx, d.dy);
    const stanje = { nacin: 'visina', izvan: true };
    const osvjezi = () => {
      const { c, mn, mx } = boje(h, nag, d.nx, d.ny, bb, ring, stanje.nacin, stanje.izvan);
      pr.gradi(h, d.nx, d.ny, d, c, ring);
      el.querySelector('#t3-visina').textContent = Math.round(mn) + '–' + Math.round(mx) + ' m n.v.';
      pr.crtaj();
    };
    el.querySelector('#t3-info').textContent = '1 prst: okreni i nagni · 2 prsta: okreni, zumiraj, gore/dolje nagib · 2× dodir: početni pogled';
    el.querySelector('.t3-ctl').hidden = false;
    osvjezi();
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { stanje.nacin = b.dataset.n; el.querySelectorAll('[data-n]').forEach(x => x.classList.toggle('on', x === b)); osvjezi(); });
    el.querySelector('#t3-sjena').onchange = e => { pr.st.sjena = e.target.checked ? 1 : 0; pr.crtaj(); };
    el.querySelector('#t3-izvan').onchange = e => { stanje.izvan = e.target.checked; osvjezi(); };
    el.querySelector('#t3-zr').oninput = e => { pr.st.z = +e.target.value; el.querySelector('#t3-zv').textContent = String(pr.st.z).replace('.', ',') + '×'; osvjezi(); };
    el.querySelector('#t3-png').onclick = () => {
      pr.crtaj();
      cv.toBlob(b => { if (!b) { showToast('⚠ Slika nije napravljena'); return; } const ime = ('3D_' + (naziv || 'teren')).replace(/[^\w\-čćžšđČĆŽŠĐ]+/g, '_').slice(0, 60) + '.png'; if (typeof _izvozFajl === 'function') _izvozFajl(ime, b, 'image/png', '3D teren'); }, 'image/png');
    };
    // dodir / miš: 1 prst okreće i naginje; 2 prsta: okretanje (zakretanje prstiju), zum (širenje), nagib (oba gore/dolje)
    const kompas = el.querySelector('#t3-kompas span');
    const osvjeziKompas = () => { if (kompas) kompas.parentNode.style.transform = 'rotate(' + (pr.st.sjever * 180 / Math.PI) + 'deg)'; };
    const crtajUskoro = () => pr.uskoro(osvjeziKompas);
    const POC = { yaw: pr.st.yaw, pitch: pr.st.pitch, dist: pr.st.dist };
    const ogranici = () => {
      pr.st.pitch = Math.min(1.52, Math.max(0.06, pr.st.pitch));
      pr.st.dist = Math.min(pr.skala() * 4, Math.max(pr.skala() * 0.12, pr.st.dist));
    };
    const tacke = new Map();
    let zadnjiDodir = 0;
    cv.style.touchAction = 'none';
    cv.onpointerdown = e => {
      cv.setPointerCapture(e.pointerId);
      tacke.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tacke.size === 1) {
        const t = Date.now();
        if (t - zadnjiDodir < 300) { Object.assign(pr.st, POC); crtajUskoro(); }
        zadnjiDodir = t;
      }
    };
    cv.onpointermove = e => {
      const t = tacke.get(e.pointerId); if (!t) return;
      if (tacke.size === 1) {
        const dx = e.clientX - t.x, dy = e.clientY - t.y;
        pr.st.yaw -= dx * 0.008; pr.st.pitch += dy * 0.006;
      } else if (tacke.size >= 2) {
        const [ia, ib] = [...tacke.keys()], a0 = { ...tacke.get(ia) }, b0 = { ...tacke.get(ib) };
        const nova = { x: e.clientX, y: e.clientY }, a1 = e.pointerId === ia ? nova : a0, b1 = e.pointerId === ib ? nova : b0;
        const g = dvaPrsta(a0, b0, a1, b1);
        pr.st.yaw += g.ugao;
        pr.st.dist /= g.k;
        pr.st.pitch += g.dy * 0.005;
      }
      t.x = e.clientX; t.y = e.clientY;
      ogranici(); crtajUskoro();
    };
    cv.onpointerup = cv.onpointercancel = e => { tacke.delete(e.pointerId); };
    cv.onwheel = e => { e.preventDefault(); pr.st.dist *= e.deltaY > 0 ? 1.1 : 0.9; ogranici(); crtajUskoro(); };
    el.querySelector('#t3-kompas').onclick = () => { pr.st.yaw = 0; crtajUskoro(); };
    el.querySelector('#t3-reset').onclick = () => { Object.assign(pr.st, POC); crtajUskoro(); };
    osvjeziKompas();
    _otvoren.onres = () => pr.uskoro();
    root.addEventListener('resize', _otvoren.onres);
  }
  function zatvori() {
    if (!_otvoren) return;
    root.removeEventListener('resize', _otvoren.onres);
    try { const e = _otvoren.pr.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (e) {}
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

  root.USFTeren3D = { dvaPrsta, rubIndeksi, ugaoSjevera, otvori, zatvori, prstenIz, bbox, dimMreze, uPoligonu, popuniRupe, nagibi, normale, bojaVisine, bojaNagiba, boje, indeksi, mul, perspektiva, lookAt };
})(typeof window !== 'undefined' ? window : globalThis);

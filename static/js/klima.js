// Klimatski uticaj (v5.6.0): prošlost (ERA5 1961–2025 po godinama), klima 1981–2010 i projekcije do 2100. na 1 km (CHELSA /
// CMIP6) i izloženost šume sušnom stresu (tools/susni_stres.py) za Unsko-sanski kanton. Sve je u static/data — bez interneta.
(function (root) {
  'use strict';
  const D = 'static/data/', BAZA = [1961, 1990];
  // boje: niz [udio 0–1, r, g, b]; opseg je isti za sva razdoblja, pa se karte mogu porediti
  const VEL = {
    t: { naziv: 'Srednja godišnja temperatura', jed: '°C', dec: 1, boje: [[0, 255, 247, 205], [.35, 253, 190, 90], [.7, 225, 85, 45], [1, 115, 10, 45]] },
    p: { naziv: 'Godišnje padavine', jed: 'mm', dec: 0, boje: [[0, 226, 240, 250], [.4, 125, 185, 225], [.75, 40, 110, 185], [1, 10, 40, 105]] },
    pv: { naziv: 'Padavine april–septembar', jed: 'mm', dec: 0, boje: [[0, 226, 240, 250], [.4, 125, 185, 225], [.75, 40, 110, 185], [1, 10, 40, 105]] },
    tl: { naziv: 'Ljetna temperatura (juni–avgust)', jed: '°C', dec: 1, boje: [[0, 255, 247, 205], [.35, 253, 190, 90], [.7, 225, 85, 45], [1, 115, 10, 45]] },
    vb: { naziv: 'Vodni bilans april–septembar', jed: 'mm', dec: 0, nula: true, opis: 'Padavine minus moguće isparavanje. Ispod nule šuma troši zalihu vode iz tla.' },
    gen: { naziv: 'Generacije potkornjaka godišnje', jed: '', dec: 1, opis: 'Koliko generacija smrčinog potkornjaka toplota dopušta (pojednostavljeno, bez dužine dana) — za poređenje mjesta i razdoblja, ne za broj na terenu.', boje: [[0, 243, 236, 250], [.4, 190, 155, 215], [.75, 135, 75, 170], [1, 70, 10, 95]] }
  };
  const BILANS = [[-1, 140, 70, 15], [-.5, 215, 165, 95], [0, 235, 235, 230], [.5, 100, 175, 190], [1, 10, 90, 110]];
  const boja = (st, u) => { u = Math.max(st[0][0], Math.min(st[st.length - 1][0], u)); let i = 1; while (i < st.length - 1 && u > st[i][0]) i++; const a = st[i - 1], b = st[i], f = (u - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * f)); };
  const sr = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  const razdoblje = (g, od, do_, k) => sr(Object.keys(g).filter(y => y >= od && y <= do_).map(y => g[y][k]));
  // Klizni prosjek zadnjih n godina (prazno dok ih nema n)
  const klizni = (v, n) => v.map((_, i) => i < n - 1 ? null : sr(v.slice(i - n + 1, i + 1)));
  // Nagib prave (najmanji kvadrati) po deceniji i da li je trend jasan (|t| > 2)
  function trend(x, y) {
    const n = x.length, mx = sr(x), my = sr(y); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; }
    const k = a / b; let r = 0; for (let i = 0; i < n; i++) r += (y[i] - my - k * (x[i] - mx)) ** 2;
    return { dec: k * 10, jasan: Math.abs(k) / Math.sqrt(r / (n - 2) / b) > 2 };
  }
  // Bilinearno očitanje: niz W×H (centri ćelija), x i y u pikselima
  function bilin(a, W, H, x, y) {
    x = Math.max(0, Math.min(W - 1, x - .5)); y = Math.max(0, Math.min(H - 1, y - .5)); const i = Math.min(W - 2, Math.floor(x)), j = Math.min(H - 2, Math.floor(y)), f = x - i, g = y - j, o = j * W + i;
    return (a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + W] * (1 - f) + a[o + W + 1] * f) * g;
  }
  if (typeof module !== 'undefined') module.exports = { VEL, boja, razdoblje, klizni, trend, bilin };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const br = (v, d = 0) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const zn = (v, d = 0) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + br(Math.abs(v), d);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = id => document.getElementById(id), KLJ = 'usf_klima';
  const S = { on: false, vel: 't', per: 0, ssp: 'ssp370', op: 75, mj: 1, god: 'g', dij: '2041-2070', opc: '' };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KLJ) || '{}')); } catch (e) {}
  if (!VEL[S.vel]) S.vel = 't';
  const pamti = () => { try { localStorage.setItem(KLJ, JSON.stringify(S)); } catch (e) {} };
  const PER = ['1981-2010', '2041-2070', '2071-2100'], perT = p => p.replace('-', '–') + '.';
  const stanje = (per, ssp) => per === '1981-2010' ? per : per + ' ' + ssp;

  let pod = null;
  function podaci() {
    if (!pod) pod = (async () => {
      const j = f => fetch(D + f).then(r => { if (!r.ok) throw new Error('nema klimatskih podataka'); return r.json(); });
      const [K, N, Q, gr] = await Promise.all([j('klima_usk.json'), j('klima_niz.json'), j('susa_usk.json'), j('usk_granica.geojson')]); return { K, N, Q, gr };
    })();
    pod.catch(() => { pod = null; }); return pod;
  }
  // Prosjek izabranih općina (ponderisan brojem ćelija od 1 km); bez izbora cijeli kanton
  function zaIzbor(K) {
    const l = USFOpc.aktivan() && K.opcine ? USFOpc.izbor().map(i => K.opcine[i]).filter(Boolean) : []; if (!l.length) return K;
    const mj = l.every(o => o.mjesecno); // mjesečni niz po općinama možda nije u podacima: tada ostaje cijeli kanton i to piše uz grafikon
    return { ...K, ...USFOpc.zbroji(l, mj ? { mjesecno: 'celija', prosjek: 'celija' } : { prosjek: 'celija' }), ...(mj ? {} : { mjesecno: K.mjesecno, mjKanton: true }), raspon: l.length === 1 && l[0].raspon || [] };
  }
  const zaMjesta = N => { const l = N.mjesta.filter(q => USFOpc.ima(q.ime)); return l.length ? l : N.mjesta; };
  const cega = () => !USFOpc.aktivan() ? 'kantona' : USFOpc.izbor().length === 1 ? 'općine' : 'izabranih općina';
  let ras = null;
  function raster() {
    if (!ras) ras = (async () => {
      const [G, p, r] = await Promise.all([root.USFDeadtrees.ucitajLib(), podaci(), fetch(D + 'klima_usk.tif')]); if (!r.ok) throw new Error('nema klimatske karte');
      const im = await (await G.fromArrayBuffer(await r.arrayBuffer())).getImage(0), [ox, oy] = im.getOrigin(), [rx, ry] = im.getResolution(), W = im.getWidth(), H = im.getHeight(), B = await im.readRasters({ interleave: false }), nv = p.K.velicine.length, ops = {};
      p.K.velicine.forEach((k, i) => { const v = []; p.K.stanja.forEach((_, s) => { const a = B[s * nv + i]; for (let q = 0; q < a.length; q += 7) v.push(a[q] / p.K.mnozitelj[i]); }); v.sort((a, b) => a - b); ops[k] = [v[Math.floor(v.length * .02)], v[Math.floor(v.length * .98)]]; });
      return { W, H, ox, oy, rx, ry, ops, niz: (st, k) => { const s = p.K.stanja.indexOf(st), i = p.K.velicine.indexOf(k); return { a: B[s * nv + i], m: p.K.mnozitelj[i] }; } };
    })();
    ras.catch(() => { ras = null; }); return ras;
  }
  const uBoju = (R, k, v) => { const V = VEL[k], [a, b] = R.ops[k]; return V.nula ? boja(BILANS, v / Math.max(Math.abs(a), Math.abs(b))) : boja(V.boje, (v - a) / (b - a)); };
  async function naTacki(la, lo) { // → { stanje: { t, p, … } }
    const [R, p] = await Promise.all([raster(), podaci()]), x = (lo - R.ox) / R.rx, y = (la - R.oy) / R.ry; if (x < 0 || y < 0 || x > R.W || y > R.H) return null;
    const o = {}; p.K.stanja.forEach(s => { o[s] = {}; p.K.velicine.forEach(k => { const n = R.niz(s, k); o[s][k] = bilin(n.a, R.W, R.H, x, y) / n.m; }); }); return o;
  }

  // ── Karta klime ──────────────────────────────────────────────────────
  let sloj = null, rb = 0, leg = null;
  // Karta je kontinuirana; za izbor u legendi opseg se dijeli na 6 jednakih raspona
  const RASP = 6, uRasp = u => Math.max(0, Math.min(RASP - 1, Math.floor(u * RASP))), idKl = () => 'klima:' + S.vel;
  const rasponi = R => { const [a, b] = R.ops[S.vel], V = VEL[S.vel], k = (b - a) / RASP; return Array.from({ length: RASP }, (_, i) => ({ k: i, b: `rgb(${uBoju(R, S.vel, a + (i + .5) * k)})`, t: (i ? i === RASP - 1 ? 'iznad ' + br(a + i * k, V.dec) : br(a + i * k, V.dec) + ' – ' + br(a + (i + 1) * k, V.dec) : 'do ' + br(a + k, V.dec)) + (V.jed ? ' ' + V.jed : '') })); };
  root.USFKlase.na('klima', () => { if (S.on) crtajKartu(); });
  async function crtajKartu() {
    const moj = ++rb; if (!S.on) { if (sloj) map.removeLayer(sloj); sloj = null; return; }
    try {
      const [R, p] = await Promise.all([raster(), podaci()]); if (moj !== rb) return;
      const n = R.niz(stanje(PER[S.per], S.ssp), S.vel), my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), n0 = R.oy, s0 = R.oy + R.H * R.ry, m1 = my(n0), m0 = my(s0), W = R.W * 5, H = Math.round(W * (m1 - m0) / (R.W * R.rx * Math.PI / 180));
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), I = x.createImageData(W, H);
      const pal = []; const [a, b] = R.ops[S.vel], K = 400; for (let i = 0; i <= K; i++) pal.push(uBoju(R, S.vel, a + (b - a) * i / K));
      const vidR = Array.from({ length: RASP }, (_, i) => root.USFKlase.vidi(idKl(), i));
      const V = VEL[S.vel]; leg = { id: idKl(), redovi: rasponi(R), n: V.naziv, pod: perT(PER[S.per]) + (S.per ? (S.ssp === 'ssp126' ? ' · blaži scenarij' : ' · oštriji scenarij') : ''), css: Array.from({ length: 11 }, (_, q) => `rgb(${pal[q * K / 10]})`).join(','), od: br(a, V.dec) + ' ' + V.jed, do: br(b, V.dec) + ' ' + V.jed };
      for (let j = 0; j < H; j++) {
        const la = (2 * Math.atan(Math.exp(m1 - (j + .5) / H * (m1 - m0))) - Math.PI / 2) * 180 / Math.PI, y = (la - R.oy) / R.ry;
        for (let i = 0; i < W; i++) { const v = bilin(n.a, R.W, R.H, (i + .5) / 5, y) / n.m, q = pal[Math.max(0, Math.min(K, Math.round((v - a) / (b - a) * K)))], o = (j * W + i) * 4; if (!vidR[uRasp((v - a) / (b - a))]) continue; I.data[o] = q[0]; I.data[o + 1] = q[1]; I.data[o + 2] = q[2]; I.data[o + 3] = 255; }
      }
      x.putImageData(I, 0, 0); x.globalCompositeOperation = 'destination-in'; x.beginPath(); // samo kanton
      const G = p.gr.features[0].geometry; (G.type === 'Polygon' ? [G.coordinates] : G.coordinates).forEach(P => P.forEach(r => r.forEach(([lo, la], i) => { const X = (lo - R.ox) / R.rx * 5, Y = (m1 - my(la)) / (m1 - m0) * H; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }))); x.fill('evenodd');
      if (!map.getPane('klimaPane')) { map.createPane('klimaPane'); const q = map.getPane('klimaPane'); q.style.zIndex = '393'; q.style.pointerEvents = 'none'; }
      if (sloj) map.removeLayer(sloj);
      sloj = L.imageOverlay(c.toDataURL(), [[s0, R.ox], [n0, R.ox + R.W * R.rx]], { pane: 'klimaPane', opacity: S.op / 100, interactive: false }).addTo(map); if (el('kl-status')) el('kl-status').textContent = '';
    } catch (e) { if (el('kl-status')) el('kl-status').textContent = '⚠ ' + (e.message || e); }
  }
  function prekidac(on) {
    S.on = on === undefined ? !S.on : !!on; if (S.on) try { const s = USKSlojevi.stanje();['visina', 'cet', 'trend', 'susa', 'susab'].forEach(k => { if (s[k] && s[k].on) USKSlojevi.prekidac(k, false); }); } catch (e) {} // dvije obojene plohe jedna preko druge se ne mogu čitati
    pamti(); crtajKartu(); kartaUi();
  }
  function postavi(k, v) {
    if (k === 'op') { S.op = +v; pamti(); if (sloj) sloj.setOpacity(S.op / 100); return; }
    S[k] = k === 'per' || k === 'mj' ? +v : v; pamti(); if (k === 'mj' || k === 'god') return godineUi(); if (k === 'dij') return mjeseciUi(); if (k === 'opc') return susaUi();
    kartaUi(); if (k === 'ssp') { mjeseciUi(); } if (S.on) crtajKartu();
  }
  async function kartaUi() {
    const e = el('kl-karta'); if (!e) return; const [R, p] = await Promise.all([raster(), podaci()]), V = VEL[S.vel], st = stanje(PER[S.per], S.ssp), i = p.K.stanja.indexOf(st), [a, b] = R.ops[S.vel], KI = zaIzbor(p.K), pr = KI.prosjek[i][S.vel], p0 = KI.prosjek[0][S.vel], ra = KI.raspon[i];
    const gr = Array.from({ length: 11 }, (_, q) => `rgb(${uBoju(R, S.vel, a + (b - a) * q / 10)})`).join(',');
    e.innerHTML = `<div class="loc-row"><span>🗺 Prikaži na karti</span><div class="loc-switch${S.on ? ' on' : ''}" onclick="USFKlima.prekidac()"></div></div>
      <div class="zp-izbor"><label>Šta<select onchange="USFKlima.postavi('vel',this.value)">${Object.keys(VEL).map(k => `<option value="${k}"${k === S.vel ? ' selected' : ''}>${VEL[k].naziv}</option>`).join('')}</select></label></div>
      <div class="kl-seg">${PER.map((q, k) => `<button class="${S.per === k ? 'on' : ''}" onclick="USFKlima.postavi('per',${k})">${perT(q)}</button>`).join('')}</div>
      ${S.per ? scenUi() : ''}
      <div class="kl-pr"><b>${br(pr, V.dec)} ${V.jed}</b><span>prosjek ${cega()}${S.per ? ` · ${zn(pr - p0, V.dec)} ${V.jed} prema 1981–2010.${ra ? `<br>raspon ${p.K.modeli.length} modela: ${br(ra[S.vel][0], V.dec)} do ${br(ra[S.vel][1], V.dec)}` : ''}` : ''}</span></div>
      <div class="kl-ska" style="background:linear-gradient(90deg,${gr})"></div><div class="kl-skb"><span>${br(a, V.dec)}</span><span>${br((a + b) / 2, V.dec)}</span><span>${br(b, V.dec)} ${V.jed}</span></div><div class="kl-kl">${root.USFKlase.lista(idKl(), rasponi(R).map(q => ({ ...q, v: '' })))}</div>
      ${V.opis ? `<p class="uk-izvor">${V.opis}</p>` : ''}<label class="uk-kl" style="margin-top:8px">Prozirnost <input type="range" min="20" max="100" value="${S.op}" oninput="USFKlima.postavi('op',this.value)"></label><div id="kl-status" class="uk-status"></div>`;
  }
  const scenUi = () => `<div class="kl-seg">${[['ssp126', 'Blaži scenarij'], ['ssp370', 'Oštriji scenarij']].map(([k, n]) => `<button class="${S.ssp === k ? 'on' : ''}" onclick="USFKlima.postavi('ssp','${k}')">${n}</button>`).join('')}</div>`;

  // ── Grafikoni ────────────────────────────────────────────────────────
  const W = 340, LM = 36, RM = 6;
  function osa(mn, mx, n = 4) { const s = (mx - mn) / n, p = 10 ** Math.floor(Math.log10(s)), k = [1, 2, 5, 10].map(q => q * p).find(q => q >= s); return { od: Math.floor(mn / k) * k, do: Math.ceil(mx / k) * k, k }; }
  const dod = {}; // id → fn(udio x) → tekst
  function grafik(id, { x, stub, lin, kl, baza, b1, b2, jed, dec, nula, opis }) {
    const H = 165, dn = 20, g = 8, v = stub || lin, sve = v.concat(baza == null ? [] : [baza]), o = osa(nula ? 0 : Math.min(...sve), Math.max(...sve)), X = i => LM + (i + .5) / x.length * (W - LM - RM), Y = q => g + (o.do - q) / (o.do - o.od) * (H - g - dn), sir = (W - LM - RM) / x.length;
    let s = ''; for (let q = o.od; q <= o.do + 1e-9; q += o.k) s += `<line x1="${LM}" x2="${W - RM}" y1="${Y(q)}" y2="${Y(q)}" stroke="#23382d"/><text x="${LM - 5}" y="${Y(q) + 3.5}" text-anchor="end">${br(q, o.k < 1 ? 1 : 0)}</text>`;
    x.forEach((q, i) => { if (q % 10 === 0) s += `<text x="${X(i)}" y="${H - 5}" text-anchor="middle">${q}</text>`; });
    if (stub) s += stub.map((q, i) => `<rect x="${X(i) - sir / 2 + .7}" width="${Math.max(1, sir - 1.4)}" y="${Y(q)}" height="${Y(o.od) - Y(q)}" rx="1.2" fill="${b1}" opacity=".62"/>`).join('');
    if (lin) s += lin.map((q, i) => `<circle cx="${X(i)}" cy="${Y(q)}" r="2" fill="${b1}" opacity=".75"/>`).join('');
    if (baza != null) s += `<line x1="${LM}" x2="${W - RM}" y1="${Y(baza)}" y2="${Y(baza)}" stroke="#cbd5e1" stroke-width="1.3" stroke-dasharray="4 4"/>`;
    let d = '', pr = false; kl.forEach((q, i) => { if (q == null) return; d += (pr ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(q).toFixed(1); pr = true; }); s += `<path d="${d}" fill="none" stroke="${b2}" stroke-width="2.6" stroke-linejoin="round"/><line class="kl-kur" y1="${g}" y2="${H - dn}" stroke="#f8fafc" stroke-width="1" visibility="hidden"/>`;
    dod[id] = u => { const i = Math.max(0, Math.min(x.length - 1, Math.floor((u * W - LM) / (W - LM - RM) * x.length))); return [X(i), `<b>${x[i]}.</b> ${br(v[i], dec)} ${jed}${baza == null ? '' : ` <i>(${zn(v[i] - baza, dec)} prema 1961–1990.)</i>`}`]; };
    return `<div class="kl-oc" id="${id}-o">Dodirni grafikon za pojedinu godinu</div><svg viewBox="0 0 ${W} ${H}" class="his-svg kl-svg" data-g="${id}" role="img" aria-label="${esc(opis)}">${s}</svg>`;
  }
  const potez = e => { const sv = e.target.closest && e.target.closest('.kl-svg'); if (!sv || !dod[sv.dataset.g]) return; const r = sv.getBoundingClientRect(), [x, t] = dod[sv.dataset.g]((e.clientX - r.left) / r.width), k = sv.querySelector('.kl-kur'); if (k) { k.setAttribute('x1', x); k.setAttribute('x2', x); k.setAttribute('visibility', 'visible'); } el(sv.dataset.g + '-o').innerHTML = t; };

  async function godineUi() {
    const e = el('kl-god'); if (!e) return; const { N } = await podaci(), mjesta = zaMjesta(N), m = mjesta.includes(N.mjesta[S.mj]) ? N.mjesta[S.mj] : mjesta[0], g = m.godine, x = Object.keys(g).map(Number), lj = S.god === 'l', kt = lj ? 'tl' : 't', kp = lj ? 'pl' : 'p', T = x.map(q => g[q][kt]), P = x.map(q => g[q][kp]), bt = razdoblje(g, ...BAZA, kt), bp = razdoblje(g, ...BAZA, kp), tt = trend(x, T), tp = trend(x, P);
    const rec = x.slice().sort((a, b) => g[b][kt] - g[a][kt]).slice(0, 5), suh = x.slice().sort((a, b) => g[a][kp] - g[b][kp]).slice(0, 5);
    e.innerHTML = `<div class="su-op kl-op"${mjesta.length < 2 ? ' hidden' : ''}>${mjesta.map(q => `<button class="${q === m ? 'on' : ''}" aria-pressed="${q === m}" onclick="USFKlima.postavi('mj',${N.mjesta.indexOf(q)})">${esc(q.ime)}</button>`).join('')}</div><div class="kl-seg">${[['g', 'Cijela godina'], ['l', 'Ljeto (juni–avgust)']].map(([k, n]) => `<button class="${S.god === k ? 'on' : ''}" onclick="USFKlima.postavi('god','${k}')">${n}</button>`).join('')}</div>
      <h4 class="kl-n">Srednja temperatura <small>°C</small></h4>${grafik('kl-gt', { x, lin: T, kl: klizni(T, 10), baza: bt, b1: '#fb923c', b2: '#f97316', jed: '°C', dec: 1, opis: 'Temperatura po godinama' })}
      <p class="kl-z">Trend: <b>${zn(tt.dec, 2)} °C po deceniji</b>. Najtoplije: ${rec.join(', ')}.</p>
      <h4 class="kl-n">Padavine <small>mm</small></h4>${grafik('kl-gp', { x, stub: P, kl: klizni(P, 10), baza: bp, nula: true, b1: '#38bdf8', b2: '#7dd3fc', jed: 'mm', dec: 0, opis: 'Padavine po godinama' })}
      <p class="kl-z">${tp.jasan ? `Trend: <b>${zn(tp.dec)} mm po deceniji</b>.` : 'Ukupna količina <b>nema jasan trend</b> — mijenja se od godine do godine.'} Najsušnije: ${suh.join(', ')}.</p>
      <div class="his-leg"><span><i style="border-color:#e2e8f0"></i>prosjek zadnjih 10 godina</span><span><i class="r"></i>prosjek 1961–1990.</span></div>`;
    pokazateljiUi(m);
  }
  const POK = [['vruci', 'Vrući dani (≥ 30 °C)', 'dana', 1, 'Zatvaranje puči, opekotine kore'], ['suho', 'Najduži niz bez kiše (apr–sep)', 'dana', 1, 'Sušenje sadnica i plitkih tala'], ['vb', 'Vodni bilans apr–sep', 'mm', -1, 'Padavine − isparavanje'], ['gen', 'Generacije potkornjaka', '', 1, 'Pojednostavljeno, za poređenje', 1], ['jaka', 'Dani s jakom kišom (≥ 30 mm)', 'dana', 1, 'Erozija vlaka i šumskih puteva'], ['mraz', 'Mrazni dani', 'dana', 0, 'Kraći period smrznutog tla za izvoz'], ['veg', 'Dužina vegetacije', 'dana', 0, 'Duži rast, ali i veća potrošnja vode'], ['kasni', 'Zadnji proljetni mraz', 'datum', 0, 'Stradaju listovi i cvijet bukve i hrasta']];
  const dat = n => { const d = new Date(Date.UTC(2023, 0, Math.round(n))); return d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '.'; };
  function pokazateljiUi(m) {
    const e = el('kl-pok'); if (!e) return; const z = Math.max(...Object.keys(m.godine).map(Number));
    e.innerHTML = `<table class="kl-tab"><thead><tr><th>${esc(m.ime)}</th><th>1961–90.</th><th>${z - 9}–${String(z).slice(2)}.</th><th>Razlika</th></tr></thead><tbody>${POK.map(([k, n, j, los, op, d = 0]) => { const a = razdoblje(m.godine, ...BAZA, k), b = razdoblje(m.godine, z - 9, z, k), r = b - a, f = q => j === 'datum' ? dat(q) : br(q, d); return `<tr><td>${n}<small>${op}</small></td><td>${f(a)}</td><td>${f(b)}</td><td class="${los * r > 0 && Math.abs(r) > Math.abs(a) * .08 ? 'los' : ''}">${j === 'datum' ? zn(r) + ' d' : zn(r, d)}</td></tr>`; }).join('')}</tbody></table>`;
  }
  const MJ = ['Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun', 'Jul', 'Avg', 'Sep', 'Okt', 'Nov', 'Dec'];
  async function mjeseciUi() {
    const e = el('kl-mj'); if (!e) return; const K = zaIzbor((await podaci()).K), M = K.mjesecno[K.stanja.indexOf(stanje(S.dij, S.ssp))], H = 175, dn = 20, g = 8, mx = osa(0, Math.max(...K.mjesecno.flatMap(q => q.p.concat(q.isp)))), X = i => LM + (i + .5) / 12 * (W - LM - RM), Y = q => g + (mx.do - q) / mx.do * (H - g - dn), s = (W - LM - RM) / 12;
    let v = ''; for (let q = 0; q <= mx.do; q += mx.k) v += `<line x1="${LM}" x2="${W - RM}" y1="${Y(q)}" y2="${Y(q)}" stroke="#23382d"/><text x="${LM - 5}" y="${Y(q) + 3.5}" text-anchor="end">${q}</text>`;
    v += M.p.map((q, i) => `<rect x="${X(i) - s * .36}" width="${s * .72}" y="${Y(q)}" height="${Y(0) - Y(q)}" rx="3" fill="#38bdf8" opacity=".75"/><text x="${X(i)}" y="${H - 5}" text-anchor="middle">${MJ[i]}</text>`).join('') + `<path d="${M.isp.map((q, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(q)).join('')}" fill="none" stroke="#f97316" stroke-width="2.6"/>${M.isp.map((q, i) => `<circle cx="${X(i)}" cy="${Y(q)}" r="4" fill="#f97316" stroke="#0b1812" stroke-width="2"/>`).join('')}<line class="kl-kur" y1="${g}" y2="${H - dn}" stroke="#f8fafc" visibility="hidden"/>`;
    dod['kl-gm'] = u => { const i = Math.max(0, Math.min(11, Math.floor((u * W - LM) / (W - LM - RM) * 12))); return [X(i), `<b>${MJ[i]}</b> ${br(M.t[i], 1)} °C · padavine ${br(M.p[i])} mm · isparavanje ${br(M.isp[i])} mm`]; };
    const man = MJ.filter((_, i) => M.isp[i] > M.p[i]);
    e.innerHTML = `${K.mjKanton ? '<p class="kl-z">Mjeseci su prosjek <b>cijelog kantona</b>.</p>' : ''}<div class="kl-seg">${PER.map(q => `<button class="${S.dij === q ? 'on' : ''}" onclick="USFKlima.postavi('dij','${q}')">${perT(q)}</button>`).join('')}</div>${S.dij === PER[0] ? '' : scenUi()}<div class="kl-oc" id="kl-gm-o">Dodirni mjesec</div><svg viewBox="0 0 ${W} ${H}" class="his-svg kl-svg" data-g="kl-gm" role="img" aria-label="Padavine i isparavanje po mjesecima, mm">${v}</svg>
      <div class="his-leg"><span><i style="border-top-width:9px;border-color:#38bdf8"></i>padavine (mm)</span><span><i style="border-color:#f97316"></i>moguće isparavanje (mm)</span></div><p class="kl-z">${man.length ? `Isparavanje je veće od padavina: <b>${man.join(', ')}</b>. Tada šuma živi od vode iz tla.` : 'Padavine u svakom mjesecu pokrivaju isparavanje.'}</p>`;
  }

  // ── Sušni stres: zbir ────────────────────────────────────────────────
  async function susaUi() {
    const e = el('kl-susa'); if (!e) return; const { Q } = await podaci(), KL = root.USFSastojina.SUSA;
    const Z = USFOpc.skup(Q.opcine, Q.usk, S.opc), o = Z.o, zb = a => a.reduce((x, y) => x + y, 0), traka = (a, n) => { const u = zb(a) || 1; return `<div class="kl-tr"><small>${n}</small><div>${a.map((q, i) => q / u > .004 ? `<i style="flex:${q / u};background:rgb(${KL[i].boja})" title="${KL[i].naziv}"></i>` : '').join('')}</div><b>${br((a[2] + a[3]) / u * 100)} %</b></div>`; };
    const red = Z.lista.slice().sort((a, b) => (b.sada[2] + b.sada[3]) / zb(b.sada) - (a.sada[2] + a.sada[3]) / zb(a.sada));
    e.innerHTML = `${Z.cip.length ? `<div class="zp-izbor"><label>Područje<select onchange="USFKlima.postavi('opc',this.value)">${Z.cip.map(q => `<option value="${q.ime === 'USK' ? '' : esc(q.ime)}"${q.on ? ' selected' : ''}>${esc(q.t)}</option>`).join('')}</select></label></div>` : ''}
      ${traka(o.sada, 'Danas')}${traka(o.buduce, '2041–70.')}<div class="sas-leg">${KL.map(k => `<span><i style="background:rgb(${k.boja})"></i>${k.naziv}</span>`).join('')}</div>
      <p class="kl-z">Desno je udio šume s visokim i vrlo visokim stresom. U hektarima: danas <b>${br(o.sada[2] + o.sada[3])} ha</b>, 2041–2070. <b>${br(o.buduce[2] + o.buduce[3])} ha</b>. Od toga četinari (≥ 50 %): <b>${br(o.cet[2] + o.cet[3])} → ${br(o.cetB[2] + o.cetB[3])} ha</b>.</p>
      <p class="kl-z"${red.length < 2 ? ' hidden' : ''}>Najizloženije danas: ${red.slice(0, 3).map(q => `<b>${esc(q.ime)}</b> (${br((q.sada[2] + q.sada[3]) / zb(q.sada) * 100)} %)`).join(', ')}.</p>
      <p class="kl-z">U cijelom kantonu četinari danas rastu uglavnom do ${br(Q.cetGranica, 1)} °C srednje godišnje temperature. Prema oštrijem scenariju 2041–2070. toplije od toga imaće <b>${br(Q.cetVan[1] * 100)} %</b> njihove površine (danas ${br(Q.cetVan[0] * 100)} %).</p>`;
  }
  async function kratkoUi() {
    const e = el('kl-kratko'); if (!e) return; const { K: K0, N } = await podaci(), K = zaIzbor(K0), mjesta = zaMjesta(N), i = K.stanja.indexOf('2041-2070 ssp370'), z = Math.max(...Object.keys(N.mjesta[0].godine).map(Number)), sv = k => sr(mjesta.map(m => razdoblje(m.godine, z - 9, z, k) - razdoblje(m.godine, ...BAZA, k)));
    const P = K.prosjek; e.innerHTML = `<div class="kl-kpi"><div><small>Srednja temperatura</small><b>${br(P[0].t, 1)} °C</b><span>prosjek ${cega()} 1981–2010.</span></div><div><small>Godišnje padavine</small><b>${br(P[0].p)} mm</b><span>prosjek ${cega()} 1981–2010.</span></div><div><small>Već zagrijano</small><b>${zn(sv('t'), 1)} °C</b><span>${z - 9}–${z}. prema 1961–1990.</span></div><div><small>Očekuje se do 2070.</small><b>${zn(P[i].t - P[0].t, 1)} °C</b><span>oštriji scenarij, prema 1981–2010.</span></div></div><p class="kl-z">Dva broja se ne sabiraju: dio zagrijavanja do 2070. već se desio poslije 1981–2010.</p>`;
  }

  // ── Klima na mjestu / u odsjeku ──────────────────────────────────────
  const UPUTE = ['Uobičajeno gazdovanje; pogodno za bukvu, jelu i smrču gdje ih i danas ima.', 'Miješati vrste i izbjegavati čiste smrčeve kulture. Obići poslije sušnog ljeta.', 'Zadržati sklop i zaštitni rub, izbjegavati jače otvaranje na južnim stranama. Pri obnovi davati prednost hrastu, plemenitim lišćarima i crnom boru, a sadnju prebaciti na jesen.', 'Prvi na listi za obilazak poslije suše i na potkornjak. Ne saditi smrču; čuvati svaku zasjenu tla i podmladak otporan na sušu.'];
  let akt = null;
  function kartica() {
    const t = el('kl-tij'); if (!t || !akt) return; const zg = `<div class="his-zag"><b>🌡 ${esc(akt.naziv)}</b><button onclick="USFKlima.zatvori()" aria-label="Zatvori">✕</button></div>`; if (!akt.r) { t.innerHTML = zg + `<p>${akt.r === undefined ? '⏳ Računam…' : 'Mjesto je van Unsko-sanskog kantona.'}</p>`; return; }
    const { k, s } = akt.r, st = ['1981-2010', '2041-2070 ' + S.ssp, '2071-2100 ' + S.ssp], KL = root.USFSastojina.SUSA, kl = s && s.sada != null ? root.USFSastojina.klasaSuse(s.sada) : -1, kb = s && s.bud != null ? root.USFSastojina.klasaSuse(s.bud) : -1;
    t.innerHTML = zg + (kl >= 0 ? `<div class="his-oc" style="--c:rgb(${KL[kl].boja})"><b>${KL[kl].naziv} sušni stres</b><span>U sušnoj godini nedostaje oko <b>${br(s.sada)} mm</b> vode${kb >= 0 ? `, a 2041–2070. oko <b>${br(s.bud)} mm</b> (${KL[kb].naziv.toLowerCase()})` : ''}.</span>${s.ha ? `<span>Visok ili vrlo visok stres: <b>${br(s.visok * 100)} %</b> šume na ovoj površini.</span>` : ''}</div>` : '<p>Sušni stres se računa samo za šumu — ovdje je nema na snimku.</p>') +
      `<div class="kl-seg">${[['ssp126', 'Blaži scenarij'], ['ssp370', 'Oštriji scenarij']].map(([q, n]) => `<button class="${S.ssp === q ? 'on' : ''}" onclick="USFKlima.scen('${q}')">${n}</button>`).join('')}</div>
      <table class="kl-tab"><thead><tr><th></th><th>1981–2010.</th><th>2041–70.</th><th>2071–2100.</th></tr></thead><tbody>${['t', 'tl', 'p', 'pv', 'vb', 'gen'].map(q => `<tr><td>${VEL[q].naziv}${VEL[q].jed ? ` <small style="display:inline">${VEL[q].jed}</small>` : ''}</td>${st.map(z => `<td>${br(k[z][q], VEL[q].dec)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      ${kl >= 0 ? `<p><b style="color:#e2e8f0">Preporuka:</b> ${UPUTE[Math.max(kl, 0)]}</p>` : ''}<p>Klima je model na 1 km, pa ne vidi mrazišta i uske doline. Sušni stres je procjena izloženosti, ne snimak oštećenja.</p>`;
  }
  function scen(q) { S.ssp = q; pamti(); kartica(); if (el('klima-panel')?.classList.contains('show')) { kartaUi(); mjeseciUi(); } if (S.on && S.per) crtajKartu(); }
  async function otvori(prsteni, naziv, tacka) {
    let ov = el('kl-ov'); if (!ov) { ov = document.createElement('div'); ov.id = 'kl-ov'; ov.innerHTML = '<div id="kl-tij" role="dialog" aria-label="Klima na ovom mjestu"></div>'; ov.addEventListener('click', e => { if (e.target === ov) zatvori(); }); document.body.appendChild(ov); L.DomEvent.disableClickPropagation(ov); }
    try { map.closePopup(); } catch (e) {} const a = akt = { naziv: naziv || 'Mjesto na karti', r: undefined }; ov.classList.add('show'); kartica();
    try {
      const q = prsteni ? prsteni[0] : null, c = tacka || (() => { try { const f = turf.pointOnFeature(turf.polygon([[...q, q[0]].map(([la, lo]) => [lo, la])])).geometry.coordinates; return [f[1], f[0]]; } catch (e) { return [sr(q.map(z => z[0])), sr(q.map(z => z[1]))]; } })();
      const [k, s] = await Promise.all([naTacki(c[0], c[1]), root.USFSastojina.susa(prsteni, c).catch(() => null)]); a.r = k ? { k, s } : null;
    } catch (e) { a.r = null; console.warn('klima', e); }
    if (akt === a) kartica();
  }
  const naMjestu = (la, lo) => root.USFHist ? root.USFHist.naMjestu(la, lo, (r, n) => otvori(r, n)) : otvori(null, '', [la, lo]);
  const izaberi = () => root.USFHist.izaberi((r, n) => otvori(r, n), '🌡 Dodirni odsjek ili mjesto na karti');
  function izKml(id) { let n = null; kmlLs.forEach(k => k && k.grp && _kmlObjekti(k).forEach(l => { if (L.stamp(l) === id) n = l; })); if (n) otvori(root.USFSastojina.prsteniGj(n.toGeoJSON()), n._kmlName || 'Odsjek'); }
  function zatvori() { akt = null; el('kl-ov')?.classList.remove('show'); }

  async function render() {
    try { await Promise.all([kratkoUi(), kartaUi(), godineUi(), mjeseciUi(), susaUi()]); } catch (e) { console.warn('klima', e); const k = el('kl-kratko'); if (k) k.innerHTML = `<p class="uk-status">⚠ ${esc(e.message || e)}</p>`; }
  }
  document.addEventListener('pointerdown', potez); document.addEventListener('pointermove', potez);
  window.addEventListener('usf-opcine', () => { if (el('klima-panel')?.classList.contains('show')) render(); });
  root.USFKlima = { render, prekidac, postavi, otvori, zatvori, scen, naTacki, naMjestu, izaberi, izKml, ukljuceno: () => !!S.on, idKlasa: idKl, legenda: () => S.on && sloj ? leg : null };
  if (typeof _kartaKlikIzvor === 'function') _kartaKlikIzvor(ll => S.on && USFOpc.unutra(ll.lat, ll.lng) ? [{ vrsta: 'poligon', pov: 1e11, otvori: at => naMjestu(at.lat, at.lng) }] : []);
  if (S.on && typeof map !== 'undefined' && map && typeof map.getContainer === 'function') crtajKartu();
})(typeof window !== 'undefined' ? window : globalThis);

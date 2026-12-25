// Zajednička legenda na karti: jedna pokretna kutija koja sama pokaže objašnjenje boja za svaki uključen prikaz koji
// nema vlastitu legendu. ▾ sažmi, ✕ sakrij; vraća se iz izbornika 🗂 ili kad se uključi novi prikaz.
// Vlastitu (interaktivnu) legendu imaju: nagib/ekspozicija, vegetacijski indeksi, požari.
(function (root) {
  'use strict';
  // odjeljak = { id, n: naslov, pod, redovi: [{ b: boja, t, d: opis, ik, tip: 'ploha'|'linija'|'crta'|'krug' }], skala: { css, od, do }, nap, rad: true = terenski rad }
  // Šta se vidi: ✕ važi za prikaze koji su tada bili uključeni; ugašen pa ponovo uključen prikaz se opet pokaže
  function vidljivi(odj, skriveni) { return odj.filter(o => !skriveni.includes(o.id)); }
  const ocistiSkrivene = (skriveni, ukljuceni) => skriveni.filter(id => ukljuceni.includes(id));
  if (typeof module !== 'undefined') module.exports = { vidljivi, ocistiSkrivene };
  if (typeof document === 'undefined') return;

  const KLJ = 'usf_legenda', esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  // terenski rad (tačke, linije…) je stalno na karti pa kreće sažet; karte koje korisnik uključi kreću otvorene
  const S = { mini: false, miniRad: true, skr: [], x: null, y: null }; try { Object.assign(S, JSON.parse(localStorage.getItem(KLJ) || '{}')); } catch (e) {}
  const pamti = () => { try { localStorage.setItem(KLJ, JSON.stringify(S)); } catch (e) {} };
  const sklopljeni = new Set(), rgb = b => Array.isArray(b) ? 'rgb(' + b.join(',') + ')' : b;
  const proba = (f, z) => { try { return f() || z; } catch (e) { return z; } };

  // ── Šta je uključeno ─────────────────────────────────────────────────
  const NASL = { visina: ['Visina krošnje'], cet: ['Četinari / lišćari', 'udio četinara'], trend: ['Promjena vitalnosti', 'zadnja 2 ljeta prema početku niza'], susa: ['Sušni stres danas', 'manjak vode apr–sep u sušnoj godini'], susab: ['Sušni stres 2041–2070.', 'oštriji scenarij'], sjece: ['Otvoren sklop', 'godina kad je nestala krošnja'], potk: ['Sumnjiva mjesta u četinarima', 'krošnja gubi vodu 2025–2026.'] };
  let tlo = null;
  function karte() {
    const o = [], uk = root.USKSlojevi ? USKSlojevi.stanje() : {}, on = k => uk[k] && uk[k].on, F = root.USFSastojina;
    if (F) for (const k in NASL) if (on(k)) o.push({ id: k, gusto: k === 'sjece', n: NASL[k][0], pod: NASL[k][1], redovi: F.LISTE[k].map((q, i) => ({ k: k === 'sjece' ? 2018 + i : i, b: rgb(q.boja), t: q.naziv + (k === 'sjece' ? '.' : ''), d: q.opis })) });
    if (on('granice')) { const g = USKSlojevi.legGranice(); if (g.length) o.push({ id: 'granice', n: 'Općine i gradovi', redovi: uk.granice.ispuna ? g.map(q => ({ k: q.ime, b: q.boja, t: q.ime })) : [{ b: '#fde68a', t: 'granica općine', tip: 'linija' }] }); }
    if (on('tlo')) { if (tlo) o.push({ id: 'tlo', n: 'Pedološka karta', pod: 'FAO / HWSD', redovi: USKSlojevi.tloUdjeli(tlo).map(j => ({ k: j.kod, b: j.boja, t: j.naziv })) }); else USKSlojevi.tloPodaci().then(c => { tlo = c; osvjezi(); }).catch(() => {}); }
    if (on('zima')) o.push({ id: 'zima', cijeli: true, n: 'Zimski snimak', pod: 'bez lišća, prirodne boje', redovi: [{ b: '#24382a', t: 'četinari' }, { b: '#7b6a5a', t: 'bukva, hrast i drugi lišćari' }, { b: '#9aa86b', t: 'livade i njive' }, { b: '#e2d9c8', t: 'putevi, vlake, sječine, kamen' }] });
    const kl = root.USFKlima && USFKlima.legenda(); if (kl) o.push({ id: 'klima', fid: kl.id, n: kl.n, pod: kl.pod, redovi: kl.redovi });
    const fw = root.USFOpasnost && USFOpasnost.legenda(); if (fw) o.push({ id: 'fwi', n: 'Opasnost od požara', pod: fw.dan, redovi: fw.redovi });
    const sm = k => { try { return _sumOn(k) && !!_SUM_LAYERS[k]; } catch (e) { return false; } };
    if (sm('pokrivac')) o.push({ id: 'pokrivac', n: 'Šumski pokrivač 2000.', redovi: [{ k: 'sve', b: '#97bd3d', t: 'krošnja gustine 30 % i više' }] });
    if (sm('gubitak')) o.push({ id: 'gubitak', n: 'Gubitak šume 2001–2025.', redovi: [{ k: 'sve', b: '#e46699', t: 'nestala krošnja', d: 'uzrok nije poznat' }] });
    if (sm('rast')) o.push({ id: 'rast', n: 'Rast šume 2000–2012.', redovi: [{ k: 'sve', b: '#6d6de5', t: 'nova krošnja' }] });
    if (sm('poremecaji')) { const f = _sumPorStanje(); o.push({ id: 'poremecaji', n: 'Poremećaji šume', pod: f.od + '–2024.', redovi: [1, 2, 3, 0].map(u => ({ k: u, b: rgb(USFEfda.UZROCI[u].boja), t: USFEfda.UZROCI[u].naziv })) }); }
    if (sm('susenje')) { const l = _SUM_LAYERS.susenje.options, p = USFDeadtrees.PALETE[l.paleta] || USFDeadtrees.PALETE.zuta; o.push({ id: 'susenje', cijeli: true, n: 'Stojeće suho drveće', pod: l.godina + '. · udio suhih krošanja', skala: { css: `rgba(${p.od},.25), rgb(${p.od}) 45%, rgb(${p.do})`, od: 'malo', do: 'puno' } }); }
    if (typeof _sumProjOn === 'function' && _sumProjOn()) { const p = USFDeadtrees.PALETE[_SUM_LAYERS.susenje?.options.paleta] || { do: [255, 160, 0] }; o.push({ id: 'susproj', n: 'Površine sušenja', redovi: [{ k: 'sve', b: rgb(p.do), t: `parcela, suhog ≥ ${_sumProjPrag()} %`, tip: 'krug' }] }); }
    const ot = root.USFOtv && USFOtv.legenda(); if (ot) o.push({ id: 'otv', n: 'Otvorenost odjela', pod: 'udio površine uz kamionski put', redovi: ot });
    proba(() => _temLegenda(), []).forEach(q => o.push(q));
    return o;
  }
  function rad() {
    const o = [], gr = map.getBounds(), uVidu = r => r && r.length && L.latLngBounds(r).intersects(gr);
    try { if (_rdResultLayer && _rdResultPath) { const p = rdLoadParams(); o.push({ id: 'trasa', n: 'Trasa puta', pod: 'nagib po dionicama', redovi: [{ k: 'ok', b: _RD_BOJE.ok, t: `do ${p.nagibPreporuceni} %`, tip: 'linija' }, { k: 'warn', b: _RD_BOJE.warn, t: `do ${p.nagibMax} %`, tip: 'linija' }, { k: 'bad', b: _RD_BOJE.bad, t: `iznad ${p.nagibMax} %`, tip: 'linija' }].concat(_rdResultPath.some(q => q.ex) ? [{ k: 'ex', b: _RD_BOJE.ex, t: 'postojeći put', tip: 'linija' }] : []) }); } } catch (e) {}
    const dodaj = (id, n, red) => { if (red && red.length) o.push({ id, n, redovi: red, rad: true }); };
    dodaj('sjek', 'Sjekačke linije', proba(() => USFSjek.legenda(uVidu), []));
    dodaj('primka', 'Primka', proba(() => USFPrimka.legenda(uVidu), []));
    dodaj('inv', 'Inventura', proba(() => USFInv.legenda(gr), []));
    dodaj('tacke', 'Terenske tačke', proba(() => USFTacke.legenda(gr), []));
    return o;
  }
  const RAD = ['sjek', 'primka', 'inv', 'tacke'];

  // ── Kutija ───────────────────────────────────────────────────────────
  let box = null, zadnji = '', sad = [];
  function napravi() {
    box = document.createElement('div'); box.id = 'usf-leg'; box.hidden = true; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Legenda karte');
    box.innerHTML = '<div class="ul-ruc"><span class="ul-n"></span><button type="button" class="ul-m"></button><button type="button" class="ul-x" aria-label="Sakrij legendu (prikaz ostaje)">✕</button></div><div class="ul-t"></div>';
    document.body.appendChild(box);
    const ruc = box.querySelector('.ul-ruc'); let d = null;
    box.querySelector('.ul-m').onclick = () => { prebaci(); };
    box.querySelector('.ul-x').onclick = () => { sakrij(); if (typeof showToast === 'function') showToast('Legenda sakrivena. Vraća se u izborniku karata gore desno.'); };
    box.querySelector('.ul-t').addEventListener('click', e => { const h = e.target.closest('[data-o]'); if (!h) return; const k = h.dataset.o; sklopljeni.has(k) ? sklopljeni.delete(k) : sklopljeni.add(k); crtaj(); });
    ruc.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = box.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top, m: false }; ruc.setPointerCapture(e.pointerId); e.preventDefault(); });
    ruc.addEventListener('pointermove', e => { if (!d) return; d.m = true; smjesti(e.clientX - d.x, e.clientY - d.y); });
    const stani = () => { if (!d) return; const m = d.m; d = null; if (!m) { prebaci(); return; } const r = box.getBoundingClientRect(); S.x = r.left; S.y = r.top; pamti(); }; // dodir bez povlačenja = sažmi/raširi
    ruc.addEventListener('pointerup', stani); ruc.addEventListener('pointercancel', () => { d = null; });
    root.addEventListener('resize', () => { if (!box.hidden) polozaj(); });
  }
  function smjesti(x, y) {
    const dl = root._deskL ? root._deskL() : 0, desk = dl > 0; // na računaru lijevo stoje navigacija i panel
    box.style.left = Math.max(dl + 4, Math.min(x, innerWidth - box.offsetWidth - 4)) + 'px';
    box.style.top = Math.max(desk ? 8 : 56, Math.min(y, innerHeight - box.offsetHeight - (desk ? 52 : 84))) + 'px';
  }
  // Dok je korisnik ne pomjeri, sklanja se ispod drugih legendi i traka koje su joj na mjestu
  function polozaj() {
    if (S.x != null) { smjesti(S.x, S.y); return; }
    const dl = root._deskL ? root._deskL() : 0; let X = dl + (dl ? 14 : 8), y = dl ? 14 : 116; const w = box.offsetWidth, h = box.offsetHeight;
    ['wb-traka', 'poz-legends', 'terrain-map-legend', 'veg-map-leg'].forEach(id => { const e = document.getElementById(id), r = e && e.offsetWidth ? e.getBoundingClientRect() : null; if (r && r.left < X + w && r.right > X && r.top < y + h && r.bottom > y) { if (r.bottom + 8 + h < innerHeight - (dl ? 52 : 84)) y = r.bottom + 8; else if (dl && r.right + 8 + w < innerWidth - 84) X = r.right + 8; } });
    smjesti(X, y);
  }
  const kljMini = () => sad.length && sad.every(o => o.rad) ? 'miniRad' : 'mini', jeMini = () => !!S[kljMini()];
  function prebaci() { const k = kljMini(); S[k] = !S[k]; pamti(); crtaj(); }
  // Red s ključem (k) ima kvačicu: isključena boja se ne crta na karti (static/js/legenda-klase.js)
  const KL = root.USFKlase, fid = o => o.fid || o.id;
  const red = (q, o) => q.k == null ? `<div class="ul-r">${sadr(q)}</div>` : `<label class="ul-r lk-r${KL.vidi(fid(o), q.k) ? '' : ' isk'}">${KL.kv(fid(o), q.k, q.t)}${sadr(q)}</label>`;
  const sadr = q => `${q.ik ? `<em>${q.ik}</em>` : `<i class="${q.tip || ''}" style="--b:${q.b}"></i>`}<span>${esc(q.t)}${q.d ? ` <small>${esc(q.d)}</small>` : ''}</span>`;
  const tijelo = o => (o.cijeli ? red({ k: 'sve', b: 'none', tip: 'bez', t: 'Prikaži na karti' }, o) : '') + (o.skala ? `<div class="ul-sk" style="background:linear-gradient(90deg,${o.skala.css})"></div><div class="ul-kr"><span>${esc(o.skala.od)}</span><span>${esc(o.skala.do)}</span></div>` : '') + (o.gusto ? `<div class="ul-g">${o.redovi.map(q => red(q, o)).join('')}</div>` : (o.redovi || []).map(q => red(q, o)).join('')) + ((o.redovi || []).filter(q => q.k != null).length > 2 ? KL.dugmad(fid(o), o.redovi.map(q => q.k)) : '');
  function crtaj() {
    const mini = jeMini(), vise = sad.length > 1, o = sad[0];
    box.classList.toggle('mini', mini);
    box.querySelector('.ul-n').innerHTML = vise ? `<b>Legenda</b><small>${sad.length} prikaza</small>` : o ? `<b>${esc(o.n)}</b>${o.pod && !mini ? `<small>${esc(o.pod)}</small>` : ''}` : '';
    const m = box.querySelector('.ul-m'); m.textContent = mini ? '▸' : '▾'; m.setAttribute('aria-label', mini ? 'Raširi legendu' : 'Sažmi legendu'); m.setAttribute('aria-expanded', String(!mini));
    box.querySelector('.ul-t').innerHTML = mini ? '' : vise ? sad.map(q => { const z = sklopljeni.has(q.id); return `<section><button type="button" class="ul-o" data-o="${q.id}" aria-expanded="${!z}"><span><b>${esc(q.n)}</b>${q.pod ? `<small>${esc(q.pod)}</small>` : ''}</span><i>${z ? '▸' : '▾'}</i></button>${z ? '' : tijelo(q)}</section>`; }).join('') : o ? tijelo(o) : '';
    polozaj();
  }
  function osvjezi() {
    if (typeof map === 'undefined' || !map.getBounds) return;
    if (!box) napravi();
    const k = karte(), svi = k.concat(rad());
    // terenski rad nestaje i samim pomjeranjem karte, pa njegovo ✕ ostaje dok ga korisnik ne vrati
    const s2 = ocistiSkrivene(S.skr, svi.map(o => o.id).concat(RAD)); if (s2.length !== S.skr.length) { S.skr = s2; pamti(); }
    const novi = vidljivi(svi, S.skr), kljuc = JSON.stringify(novi);
    if (kljuc === zadnji) { if (!box.hidden) polozaj(); return; } zadnji = kljuc; sad = novi; box.hidden = !sad.length; if (sad.length) crtaj();
  }
  function sakrij() { S.skr = [...new Set(S.skr.concat(sad.map(o => o.id)))]; pamti(); osvjezi(); }
  function vrati() { S.skr = []; pamti(); zadnji = ''; osvjezi(); if (sad.length && jeMini()) prebaci(); if (!sad.length && typeof showToast === 'function') showToast('Nema uključenog prikaza kojem treba legenda.'); }
  let taj = 0; const zakazi = ms => { clearTimeout(taj); taj = setTimeout(osvjezi, ms); };

  // Red u izborniku karata (🗂)
  function izbornik(kut) {
    kut.querySelector('.ls-leg')?.remove(); osvjezi();
    const ima = sad.length > 0; if (!ima && !S.skr.length) return;
    const b = document.createElement('button'); b.className = 'ls-leg'; b.type = 'button'; b.textContent = ima ? 'Sakrij legendu' : 'Prikaži legendu';
    b.onclick = () => { _closeLayerSwitch(); ima ? sakrij() : vrati(); }; kut.appendChild(b);
  }
  root.USFLeg = { osvjezi: () => zakazi(60), izbornik, vrati, sakrij };
  if (typeof map !== 'undefined' && map.on) { map.on('layeradd layerremove', () => zakazi(120)); map.on('moveend', () => zakazi(260)); root.addEventListener('usf-klase', () => zakazi(120)); zakazi(900); }
})(typeof window !== 'undefined' ? window : globalThis);

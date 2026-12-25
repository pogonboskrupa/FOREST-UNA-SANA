// Sušenje-potkornjak: sumnjiva mjesta u zrelim četinarima (krošnja gubi vodu, ljeta 2025–2026), obilazak i sezonski savjet.
// Podaci offline: static/data/potk_usk.json i potk_usk.tif (tools/potkornjak na data grani).
(function (root) {
  'use strict';
  const JACINA = [null, { n: 'Blag pad', b: '#facc15' }, { n: 'Izražen pad', b: '#fb923c' }, { n: 'Jak pad', b: '#ef4444' }];
  const OCJENE = { potk: { t: 'Potkornjak', ik: '🪲' }, drugo: { t: 'Drugi uzrok', ik: '✓' } }; // šta je na terenu nađeno
  // mjesto = [lat, lng, ha, općina, jačina 1–3, pad od godine, ha zrelih četinara u 100 m]
  const kljuc = m => m[0].toFixed(5) + ',' + m[1].toFixed(5);
  const km = (a, b, c, d) => Math.hypot((a - c) * 110.54, (b - d) * 111.32 * Math.cos(a * Math.PI / 180));
  // Lista za obilazak: neobiđena prvo, pa najveća ili najbliža
  function poredaj(mjesta, op, obidjeno, gdje) {
    return mjesta.filter(m => op instanceof Set ? op.has(m[3]) : op < 0 || m[3] === op).map(m => ({ m, km: gdje ? km(m[0], m[1], gdje[0], gdje[1]) : null, oc: obidjeno[kljuc(m)] || null }))
      .sort((a, b) => (a.oc ? 1 : 0) - (b.oc ? 1 : 0) || (gdje ? a.km - b.km : b.m[2] - a.m[2] || b.m[4] - a.m[4]));
  }
  // Šta raditi u kojem dijelu godine (opšta praksa zaštite smrče od Ips typographus)
  const SAVJETI = [
    { od: 11, t: 'Zima: ukloni žarišta prije proljeća', s: ['Doznači i izvezi stabla napadnuta ljetos: dio potkornjaka zimuje pod korom.', 'Vjetroizvale i lom izradi prije aprila, dok nema leta.', 'Pripremi feromonske klopke i mjesta za njih.'] },
    { od: 3, t: 'Proljeće: prvo rojenje', s: ['Klopke postavi prije nego što dnevna temperatura pređe 16,5 °C.', 'Od maja sedmično obilazi osunčane ivice i lanjska žarišta: smeđa piljevina na kori i u pauku pri dnu stabla.', 'Napadnuto stablo izvezi ili okoraj prije nego što mladi potkornjaci izlete, za 6 do 10 sedmica.'] },
    { od: 6, t: 'Ljeto: druga generacija', s: ['Najvažniji obilasci: krug od 100 m oko svakog žarišta, jer se napad većinom širi tuda.', 'Ne čekaj crvenu krošnju. Kad pocrveni, potkornjak je uglavnom već otišao.', 'Posječeno drvo ne ostavljaj u kori pored šume.'] },
    { od: 9, t: 'Jesen: pronađi šta je ostalo', s: ['Obiđi mjesta s ove karte: sad se vide otpale iglice i kora.', 'Zaražena stabla obilježi i izradi do proljeća.', 'Zapiši nalaz uz mjesto, da se dogodine zna gdje početi.'] }
  ];
  const savjet = mj => mj === 12 || mj <= 2 ? SAVJETI[0] : mj <= 5 ? SAVJETI[1] : mj <= 8 ? SAVJETI[2] : SAVJETI[3];
  if (typeof module !== 'undefined') module.exports = { poredaj, savjet, kljuc, km, JACINA };
  if (typeof document === 'undefined') return;

  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = id => document.getElementById(id), KOB = 'usf_potk_obilazak', KOP = 'usf_sumarstvo_opcina'; // ista općina kao u Šumarstvu
  let D = null, P = null, blizu = false, koliko = 8, grupa = null, rend = null;
  const citaj = (k, z) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || z; } catch (e) { return z; } };
  const obilazak = () => citaj(KOB, {});
  function ucitaj() {
    if (!P) { P = fetch('static/data/potk_usk.json').then(r => { if (!r.ok) throw new Error('nema podataka'); return r.json(); }).then(d => (D = d)); P.catch(() => { P = null; }); }
    return P;
  }
  const skup = () => { let o = ''; try { o = localStorage.getItem(KOP) || ''; } catch (e) {} return USFOpc.skup(D.opcine, D.opcine[D.opcine.length - 1], o); };
  const gdjeSam = () => { try { if (typeof lastP !== 'undefined' && lastP && Number.isFinite(lastP.la)) return [lastP.la, lastP.lo]; } catch (e) {} const c = map.getCenter(); return [c.lat, c.lng]; };
  const imaGps = () => { try { return typeof lastP !== 'undefined' && !!lastP; } catch (e) { return false; } };
  const odjel = m => { try { const q = _odjelNaTacki(m[0], m[1]); return q ? _odjelOznaka(q.sloj, q.ime) : ''; } catch (e) { return ''; } };

  function render() {
    const h = el('pk-mjesta'); if (!h || !D) return;
    const K = skup(), o = K.o, ob = obilazak(), L = poredaj(D.mjesta, K.idx || -1, ob, blizu ? gdjeSam() : null), nadj = L.filter(x => x.oc), skrol = h.querySelector('.su-op')?.scrollLeft || 0;
    h.innerHTML = `<div class="su-op" role="group" aria-label="Općina"${K.cip.length ? '' : ' hidden'}>${K.cip.map(q => `<button class="${q.on ? 'on' : ''}" aria-pressed="${q.on}" onclick="USFPotk.opcina('${esc(q.ime)}')">${esc(q.t)}</button>`).join('')}</div>
      <div class="su-kpi"><div class="gl"><b>${br(o.n)} <i>${o.n % 10 === 1 && o.n % 100 !== 11 ? 'sumnjivo mjesto' : o.n % 10 > 1 && o.n % 10 < 5 && (o.n % 100 < 12 || o.n % 100 > 14) ? 'sumnjiva mjesta' : 'sumnjivih mjesta'}</i></b><small>u zrelim četinarima krošnja gubi vodu · ljeto ${D.god}.</small></div><div><b>${br(o.ha)} <i>ha</i></b><small>zahvaćeno od ${br(o.cet)} ha</small></div><div><b>${nadj.length} <i>/ ${L.length}</i></b><small>obiđeno${nadj.length ? ' · potkornjak na ' + nadj.filter(x => x.oc === 'potk').length : ''}</small></div></div>
      ${L.length ? `<div class="pk-red2"><h5>Obići prvo</h5><div class="pk-seg" role="group" aria-label="Redoslijed"><button class="${blizu ? '' : 'on'}" onclick="USFPotk.red(0)">Najveća</button><button class="${blizu ? 'on' : ''}" onclick="USFPotk.red(1)">${imaGps() ? 'Najbliža meni' : 'Najbliža sredini karte'}</button></div></div>
      <div class="pk-lista">${L.slice(0, koliko).map(({ m, km: k, oc }) => { const od = odjel(m); return `<button class="${oc ? 'ob' : ''}" onclick="USFPotk.na(${D.mjesta.indexOf(m)})"><i style="background:${JACINA[m[4]].b}"></i><span>${od ? 'Odjel ' + esc(od) : esc(D.opcine[m[3]].ime)}<small>${oc ? OCJENE[oc].ik + ' ' + OCJENE[oc].t : JACINA[m[4]].n + ' od ' + m[5] + '.'}${k != null ? ' · ' + (k < 1 ? br(k * 1000) + ' m' : br(k, 1) + ' km') : od ? ' · ' + esc(D.opcine[m[3]].ime) : ''}</small></span><em>${br(m[2], 1)} ha</em></button>`; }).join('')}</div>
      ${L.length > koliko ? `<button class="pk-jos" onclick="USFPotk.jos()">Prikaži još (${L.length - koliko})</button>` : ''}` : '<p class="uk-izvor">Na ovom području nije nađeno nijedno.</p>'}
      <p class="uk-izvor">Mjesta od oko 0,3 ha naviše u četinarima višim od 10 m, gdje je krošnja dva ljeta zaredom suša nego ranije i suša od šume oko nje. <b>Snimak ne zna uzrok:</b> to može biti potkornjak, ali i prorjeda, vlaka ili suša. Ne razlikuje ni smrču od jele i bora, a pojedinačna stabla ne vidi. Provjera unazad: 9 od 10 mjesta nađenih 2024. i 2025. bila su oslabljena i narednog ljeta, a ostali četinari 1–2 od 10.</p>`;
    const s = h.querySelector('.su-op'); if (s) s.scrollLeft = skrol;
  }
  function crtajSavjet() {
    const h = el('pk-savjet'); if (!h) return; const s = savjet(new Date().getMonth() + 1);
    h.innerHTML = `<b>${s.t}</b><ul>${s.s.map(x => '<li>' + x + '</li>').join('')}</ul>`;
  }

  // ── Karta: krugovi dok je odzumirano (mrlja od 1 ha se tada ne vidi), zblizu samo oznaka obiđenih ──
  const ukljuceno = () => !!(root.USKSlojevi && USKSlojevi.stanje().potk.on);
  function crtaj() {
    if (typeof map === 'undefined') return;
    if (grupa) { map.removeLayer(grupa); grupa = null; }
    if (!ukljuceno()) return;
    if (!D) { ucitaj().then(crtaj).catch(() => {}); return; }
    if (!map.getPane('potkPane')) { const p = map.createPane('potkPane'); p.style.zIndex = 437; p.style.pointerEvents = 'none'; }
    rend = rend || L.canvas({ pane: 'potkPane', padding: .5 }); const dalje = map.getZoom() < 14, ob = obilazak(); grupa = L.layerGroup();
    D.mjesta.forEach(m => { const oc = ob[kljuc(m)]; if (!root.USFKlase.vidi('potk', m[4] - 1) || !USFOpc.ima(D.opcine[m[3]].ime)) return;
      if (oc) L.marker([m[0], m[1]], { pane: 'potkPane', interactive: false, keyboard: false, icon: L.divIcon({ className: 'pk-ozn', html: OCJENE[oc].ik, iconSize: [24, 24] }) }).addTo(grupa);
      else if (dalje) L.circleMarker([m[0], m[1]], { renderer: rend, pane: 'potkPane', interactive: false, radius: m[2] >= 2 ? 7 : 5, color: '#1c1007', weight: 1.5, fillColor: JACINA[m[4]].b, fillOpacity: .95 }).addTo(grupa); });
    grupa.addTo(map);
  }
  function kartica(i) {
    const m = D.mjesta[i], oc = obilazak()[kljuc(m)], od = odjel(m), dug = (k, t) => ({ t, v: oc === k ? 'glavno' : '', on: `USFPotk.ocijeni(${i},'${k}')` });
    L.popup({ maxWidth: 310, minWidth: 240, className: 'pk-pop' }).setLatLng([m[0], m[1]]).setContent(_popKartica({
      ikona: '🪲', boja: JACINA[m[4]].b, naslov: oc ? OCJENE[oc].t : 'Provjeriti četinare', tip: oc ? 'Obiđeno' : 'Satelitski nalaz', meta: JACINA[m[4]].n,
      redovi: [['Zahvaćeno', '~ ' + br(m[2], 1) + ' ha'], ['Slabi od', 'ljeta ' + m[5] + '.'], ['Zreli četinari u krugu 100 m', br(m[6], 1) + ' ha']].concat(od ? [['Odjel', od]] : []),
      vise: '<div class="sas"><small>Na terenu traži smeđu piljevinu, smolu i otpalu koru. Šta si našao?</small></div>',
      dugmad: [dug('potk', '🪲 Potkornjak'), dug('drugo', '✓ Drugi uzrok'), { t: '📷 Zabilježi tačku', on: `map.closePopup();USFTacke.nova(${m[0]},${m[1]},{kat:'potkornjak'})` }, { t: '🧭 Vodi me', on: `USFPotk.vodi(${i})` }] })).openOn(map);
  }
  // Ponovni dodir na istu ocjenu je briše
  function ocijeni(i, k) {
    const o = obilazak(), q = kljuc(D.mjesta[i]); if (o[q] === k) delete o[q]; else o[q] = k;
    try { localStorage.setItem(KOB, JSON.stringify(o)); } catch (e) { showToast('⚠ Nema prostora za spremanje'); return; }
    crtaj(); render(); kartica(i);
  }
  function vodi(i) { const m = D.mjesta[i], a = `https://www.google.com/maps/dir/?api=1&destination=${m[0]},${m[1]}`; map.closePopup(); if (typeof root.AndroidShare !== 'undefined') location.href = a; else window.open(a, '_blank', 'noopener'); }
  async function na(i) { await ucitaj(); if (!ukljuceno()) USKSlojevi.prekidac('potk', true); switchMainTab('karta'); map.setView([D.mjesta[i][0], D.mjesta[i][1]], 16); kartica(i); }
  function osvjezi() { crtajSavjet(); if (D) render(); else ucitaj().then(render).catch(() => { const h = el('pk-mjesta'); if (h) h.innerHTML = '<p class="uk-izvor">Podaci trenutno nisu dostupni.</p>'; }); }
  root.addEventListener('usf-opcine', () => { koliko = 8; if (D) render(); crtaj(); });
  root.USFPotk = { osvjezi, crtaj, na, jos: () => { koliko += 20; render(); }, red: b => { blizu = !!b; koliko = 8; render(); }, opcina: n => { try { localStorage.setItem(KOP, n); } catch (e) {} koliko = 8; render(); }, ocijeni, vodi };
  if (typeof map !== 'undefined' && typeof map.on === 'function') {
    map.on('zoomend', () => { if (ukljuceno()) crtaj(); });
    if (ukljuceno()) crtaj();
    if (typeof _kartaKlikIzvor === 'function') _kartaKlikIzvor((ll, kp) => {
      if (!ukljuceno() || !D) return [];
      let n = -1, nd = 1e9; D.mjesta.forEach((m, i) => { if (!root.USFKlase.vidi('potk', m[4] - 1) || !USFOpc.ima(D.opcine[m[3]].ime)) return; const d = km(m[0], m[1], ll.lat, ll.lng); if (d < nd) { nd = d; n = i; } }); if (n < 0) return [];
      const q = map.latLngToContainerPoint([D.mjesta[n][0], D.mjesta[n][1]]), na_ = root.USFSastojina.odmah('potk', ll.lat, ll.lng) > 0 && nd < 0.8; // na mrlji ili blizu oznake
      return na_ ? [{ vrsta: 'poligon', pov: 0, otvori: () => kartica(n) }] : [{ vrsta: 'tacka', d: Math.hypot(q.x - kp.x, q.y - kp.y) + 4, otvori: () => kartica(n) }];
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);

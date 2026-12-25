// Brzi slojevi: dugme ispod Oznaka. Kvačica uz grupu (Požari, Klima, Sušenje, Šumarstvo…) uključi ili ugasi njen prikaz bez otvaranja
// sekcije; strelica pokaže pojedinačne slojeve. Podaci i pravila (šta se međusobno isključuje) ostaju u modulima.
(function (root) {
  'use strict';
  // Šta grupa uključi: ono što je zadnji put bilo uključeno, inače zadano
  const zaUkljuciti = (zadnje, zadano, ima) => { const z = (zadnje || []).filter(k => ima.includes(k)); return z.length ? z : zadano; };
  if (typeof module !== 'undefined') module.exports = { zaUkljuciti };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const KLJ = 'usf_slj_zadnje', esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uk = (k, n, o) => ({ k, n, o, kl: k, na: () => !!(USKSlojevi.stanje()[k] || {}).on, set: v => USKSlojevi.prekidac(k, v) });
  const sm = (k, n, o) => ({ k, n, o, kl: k, na: () => _sumOn(k), set: v => _sumToggle(k, v) });
  const te = (k, n) => ({ k, n, na: () => !!document.getElementById('terrain-' + k)?.checked, set: v => _terrainToggle(k, v) });
  const ra = (k, n, br) => ({ k, n, kl: k, ima: () => br() > 0, na: () => USFKlase.sav(k), set: v => USFKlase.postaviSav(k, v) });
  const gr = () => kmlLs.find(k => k && k.grp && _kmlJePoligonski(k.name));
  const GRUPE = [
    { k: 'pozari', n: 'Požari', b: '#f97316', pin: 1, idi: () => openPozariSection(), zad: ['vatra'], st: [
      { k: 'vatra', n: 'Izgorjele površine i vatre', o: 'po izabranim godinama', kl: 'pozgod', na: () => !!_poziOn, set: v => _poziToggle(v) },
      { k: 'fwi', n: 'Opasnost od požara', o: 'po općinama, treba internet', kl: 'fwi', na: () => USFOpasnost.ukljuceno(), set: v => USFOpasnost.prikaz(v) }] },
    { k: 'klima', n: 'Klimatski uticaji', b: '#38bdf8', pin: 1, idi: () => openKlimaSection(), zad: ['karta'], st: [
      { k: 'karta', n: 'Karta klime', o: 'temperatura, padavine i drugo', kl: () => USFKlima.idKlasa(), na: () => USFKlima.ukljuceno(), set: v => USFKlima.prekidac(v) },
      uk('susa', 'Sušni stres danas'), uk('susab', 'Sušni stres 2041–2070.')] },
    { k: 'susenje', n: 'Sušenje-potkornjak', b: '#facc15', pin: 1, idi: () => openSusenjeSection(), zad: ['potk'], st: [
      uk('potk', 'Sumnjiva mjesta', 'krošnja četinara gubi vodu'), sm('susenje', 'Stojeće suho drveće', 'treba internet'),
      { k: 'susproj', n: 'Površine sušenja', o: 'treba internet', kl: 'susproj', na: () => _sumProjOn(), set: v => _sumProjToggle(v) }] },
    { k: 'sumarstvo', n: 'Šumarstvo', b: '#22c55e', pin: 1, idi: () => openSumarstvoSection(), zad: ['visina'], st: [
      uk('visina', 'Visina krošnje'), uk('cet', 'Četinari / lišćari'), uk('sjece', 'Otvoren sklop', 'po godinama'), sm('poremecaji', 'Poremećaji šume', '1985–2024.'),
      uk('granice', 'Općine i gradovi'), uk('tlo', 'Pedološka karta'), uk('zima', 'Zimski snimak', 'bez lišća'), sm('pokrivac', 'Šumski pokrivač 2000.', 'treba internet'), sm('gubitak', 'Gubitak šume 2001–2025.', 'treba internet'), sm('rast', 'Rast šume 2000–2012.', 'treba internet')] },
    { k: 'vitalnost', n: 'Vitalnost šume', b: '#a3e635', pin: 1, idi: () => openVitalnostSection(), zad: ['trend'], st: [
      uk('trend', 'Promjena vitalnosti', 'zadnja 2 ljeta prema početku niza'),
      { k: 'veg', n: 'Satelitski indeksi (NDVI…)', o: 'treba internet', na: () => !!USFVeg.stanje().on, set: v => { if (v && !USFVeg.stanje().id) { showToast('Prvo otključaj satelitske snimke u ovoj sekciji'); zatvori(); openVitalnostSection(); return; } USFVeg.prekidac(v); } }] },
    { k: 'teren', n: 'Teren', b: '#d6a56b', zad: ['slope'], st: [te('slope', 'Nagib terena'), te('aspect', 'Ekspozicija'), te('shade', 'Sjenčenje reljefa')] },
    { k: 'rad', n: 'Ostalo na karti', b: '#c4b5fd', zad: ['tacke', 'trag', 'msr', 'sjek', 'primka', 'inv'], st: [
      { k: 'gran', n: 'Granice taksacije', ima: () => !!gr(), na: () => { const k = gr(); return !!k && _kmlNaKarti(k); }, set: v => { const k = gr(); if (!v) _kmlObjBezP(k, true); _kmlSamoOdabir(k.id, !v); } },
      ra('tacke', 'Terenske tačke', () => USFTacke.citaj().length), ra('trag', 'Tragovi', () => _tragRegistry.length), ra('msr', 'Mjerenja', () => _msrRegistry.length),
      ra('sjek', 'Sjekačke linije', () => USFSjek.stavke().length), ra('primka', 'Primka', () => USFPrimka.stavke().length), ra('inv', 'Inventura', () => USFInv.stavke().length)] }
  ];
  let otv = false, taj = 0; const rasireno = new Set();
  const na = s => { try { return !!s.na(); } catch (e) { return false; } }, ima = s => { try { return !s.ima || s.ima(); } catch (e) { return false; } };
  const klase = s => typeof s.kl === 'function' ? s.kl() : s.kl;
  const zadnje = () => { try { return JSON.parse(localStorage.getItem(KLJ) || '{}') || {}; } catch (e) { return {}; } };
  const postavi = (s, v) => { try { Promise.resolve(s.set(v)).catch(e => showToast('⚠ ' + s.n + ': ' + (e.message || e))).finally(osvjezi); } catch (e) { showToast('⚠ ' + s.n + ': ' + (e.message || e)); } };
  function izvrsi(g, f) { if (g.pin && !_pinOtkljucano()) { crtaj(); _pinTrazi(() => { f(); crtaj(); }); return; } f(); crtaj(); }
  function grupa(g, v) {
    const l = g.st.filter(ima), ukl = l.filter(na);
    if (!v) { const z = zadnje(); z[g.k] = ukl.map(s => s.k); try { localStorage.setItem(KLJ, JSON.stringify(z)); } catch (e) {} ukl.forEach(s => postavi(s, false)); return; }
    const k = zaUkljuciti(zadnje()[g.k], g.zad, l.map(s => s.k)); l.filter(s => k.includes(s.k)).forEach(s => postavi(s, true));
  }
  function kutija() {
    let e = document.getElementById('slj-list'); if (e) return e;
    e = document.createElement('section'); e.id = 'slj-list'; e.setAttribute('aria-label', 'Sekcije na karti');
    e.innerHTML = '<header><div><b>Sekcije na karti</b><small id="sl-sum"></small></div><button aria-label="Zatvori" data-x>✕</button></header><div class="sb-t"></div>';
    document.body.appendChild(e); L.DomEvent.disableClickPropagation(e);
    e.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return; const g = GRUPE.find(x => x.k === (b.dataset.ras || b.dataset.idi));
      if ('x' in b.dataset) zatvori();
      else if (b.dataset.ras) { rasireno.has(g.k) ? rasireno.delete(g.k) : rasireno.add(g.k); crtaj(); }
      else if (b.dataset.idi) { zatvori(); g.idi(); }
      else if (b.dataset.vrati) { USFKlase.vrati(b.dataset.vrati); crtaj(); }
      else if ('sve' in b.dataset) { GRUPE.filter(x => x.k !== 'rad').forEach(x => { if (x.st.some(na)) grupa(x, false); }); crtaj(); }
    });
    e.addEventListener('change', ev => {
      const t = ev.target, g = GRUPE.find(x => x.k === t.dataset.g); if (!g) return; const v = t.checked;
      izvrsi(g, () => { if (t.dataset.s) postavi(g.st.find(s => s.k === t.dataset.s), v); else grupa(g, v); });
    });
    return e;
  }
  function crtaj() {
    if (!otv) return; const e = kutija(), t = e.querySelector('.sb-t'), y = t.scrollTop, fok = document.activeElement && t.contains(document.activeElement) ? document.activeElement.dataset : null; let n = 0;
    t.innerHTML = GRUPE.filter(g => g.st.some(ima)).map(g => {
      const l = g.st.filter(ima), u = l.filter(na), r = rasireno.has(g.k), zak = g.pin && !_pinOtkljucano(); if (g.k !== 'rad') n += u.length;
      return `<div class="sb-g${u.length ? ' on' : ''}" style="--c:${g.b}"><div class="sb-z"><label><input type="checkbox" data-g="${g.k}"${u.length ? ' checked' : ''}><span><b>${g.n}${zak ? ' 🔒' : ''}</b><small>${u.length ? esc(u.map(s => s.n).join(', ')) : 'isključeno'}</small></span></label><button data-ras="${g.k}" aria-expanded="${r}" aria-label="${r ? 'Sakrij' : 'Pokaži'} slojeve: ${g.n}">${r ? '▾' : '▸'}</button></div>
        ${r ? `<div class="sb-l">${l.map(s => { const on = na(s), kl = on && s.kl ? klase(s) : '', br = kl ? USFKlase.brojSkrivenih(kl) : 0; return `<label><input type="checkbox" data-g="${g.k}" data-s="${s.k}"${on ? ' checked' : ''}><span>${esc(s.n)}${s.o ? ` <small>${esc(s.o)}</small>` : ''}</span></label>${br ? `<button class="sb-v" data-vrati="${esc(kl)}">U legendi isključeno: ${br}. Vrati sve</button>` : ''}`; }).join('')}${g.idi ? `<button class="sb-i" data-idi="${g.k}">Otvori sekciju ${g.n} ›</button>` : ''}</div>` : ''}</div>`;
    }).join('') + (n ? '<button class="oz-jos" data-sve>Isključi sve slojeve</button>' : '');
    e.querySelector('#sl-sum').textContent = n ? 'Uključeno slojeva: ' + n : 'Označi šta želiš vidjeti'; t.scrollTop = y;
    if (fok) { const s = fok.s ? `[data-g="${fok.g}"][data-s="${fok.s}"]` : fok.g ? `[data-g="${fok.g}"]:not([data-s])` : fok.ras ? `[data-ras="${fok.ras}"]` : ''; if (s) t.querySelector(s)?.focus({ preventScroll: true }); }
  }
  const osvjezi = () => { if (!otv) return; clearTimeout(taj); taj = setTimeout(crtaj, 120); };
  function dugme() { const b = document.getElementById('slj-btn'); if (b) { b.classList.toggle('on', otv); b.setAttribute('aria-expanded', String(otv)); } }
  function otvori() {
    if (root.USFOznake) USFOznake.zatvori(); const e = kutija(), t = document.getElementById('main-tabs'); if (typeof _closeLayerSwitch === 'function') _closeLayerSwitch(); map.closePopup();
    e.style.setProperty('--ozn-b', (t ? t.offsetHeight : 76) + 'px'); otv = true; e.classList.add('show'); document.body.classList.add('ozn-on'); dugme(); crtaj();
  }
  function zatvori() { if (!otv) return; otv = false; document.getElementById('slj-list')?.classList.remove('show'); document.body.classList.remove('ozn-on'); dugme(); }
  map.on('layeradd layerremove', osvjezi); window.addEventListener('usf-klase', osvjezi);
  root.USFSlojevi = { otvori, zatvori, osvjezi, prebaci: () => otv ? zatvori() : otvori(), GRUPE };
})(typeof window !== 'undefined' ? window : globalThis);

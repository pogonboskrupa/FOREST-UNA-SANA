// Tipka Nazad (Android) i Esc (računar), v5.7.0: zatvara ono što je NA VRHU — dijalog, prozor, kartica, panel — i tek kad nema
// ničega otvorenog traži drugi pritisak za izlaz. Izlaz u APK-u samo skloni app u pozadinu (MainActivity.onBackPressed),
// pa snimanje i započeti rad ostaju. Novi prozor preko karte: dodaj ID u PROZORI i dugme za zatvaranje (✕ / aria-label „Zatvori”).
(function (root) {
  'use strict';
  const PROZORI = ['t3d', 'rd-print', 'slika-pregled', 'atr-ov', 'kml-stil', 'odjel-modal', 'tk-spremno', 'tk-izb', 'tk-sheet', 'his-ov', 'kl-ov', 'rd-modal', 'tem-table-modal', 'profil-modal', 'poz-sim-modal'];
  const KARTICE = ['ozn-list', 'slj-list', 'his-izb', 't3-izb', 'sl-izb', 'ods-bar', 'poz-sir', 'pf-sheet', 'np-card'], DVA = 2500;
  // Dugme za zatvaranje: prvo ✕, pa Zatvori / Odustani / Otkaži. d: [{t: tekst, a: aria-label}] → indeks ili -1
  function izaberiDugme(d) {
    const i = d.findIndex(x => /^\s*[✕×✖]\s*$/.test(x.t) || /^(zatvori|odustani)/i.test(x.a || '')); if (i >= 0) return i;
    return d.findIndex(x => /^\W*(zatvori|odustani|otkaži)\b/i.test(x.t));
  }
  // Prozor na vrhu: najveći z, a uz isti z kasniji u nizu
  const naVrhu = l => l.reduce((m, x) => !m || x.z >= m.z ? x : m, null);
  if (typeof module !== 'undefined') module.exports = { izaberiDugme, naVrhu, PROZORI, KARTICE };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const vidi = e => { if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none'; };
  const otvoreni = ids => ids.map(id => document.getElementById(id)).filter(vidi).map(e => ({ e, z: +getComputedStyle(e).zIndex || 0 }));
  function zatvoriDugmetom(e) {
    const b = [...e.querySelectorAll('button')].filter(vidi), i = izaberiDugme(b.map(x => ({ t: x.textContent, a: x.getAttribute('aria-label') })));
    if (i < 0) return false; b[i].click(); return true;
  }
  function zatvoriVrh() {
    if (document.getElementById('dlg-sheet')?.classList.contains('show')) { _dlgDismiss(); return true; }
    const p = naVrhu(otvoreni(PROZORI)); if (p && zatvoriDugmetom(p.e)) return true;
    const tr = document.getElementById('tragovi-panel'); if (tr?.classList.contains('show')) { closeTragoviPanel(); return true; }
    const pan = _ALL_PANELS.map(id => document.getElementById(id)).find(e => e?.classList.contains('show'));
    if (pan) { // odjeljak otvoren iz Menija ili Karata vraća tamo, a glavni tab na kartu
      const tab = _activeMainTab, x = pan.querySelector('.up-close'); if (x) x.click(); else switchMainTab('karta');
      if ((tab === 'meni' || tab === 'karte') && pan.id !== tab + '-panel') switchMainTab(tab);
      return true;
    }
    const k = naVrhu(otvoreni(KARTICE)); if (k && zatvoriDugmetom(k.e)) return true;
    if (document.getElementById('layer-switch')?.classList.contains('show')) { _toggleLayerSwitch(); return true; }
    if (document.getElementById('ab-loc-popup')?.classList.contains('show')) { _toggleLocPopup(); return true; }
    if (document.querySelector('.leaflet-popup')) { map.closePopup(); return true; }
    return false;
  }
  let zadnji = 0;
  // Poziva MainActivity.onBackPressed → 'ostani' | 'izlaz'
  root.usfNazad = function () {
    if (zatvoriVrh()) { zadnji = 0; return 'ostani'; }
    if (Date.now() - zadnji < DVA) { zadnji = 0; return 'izlaz'; }
    zadnji = Date.now(); showToast(typeof _tragOn !== 'undefined' && _tragOn ? 'Pritisni Nazad još jednom — snimanje traga se nastavlja u pozadini' : 'Pritisni Nazad još jednom za izlaz'); return 'ostani';
  };
  document.addEventListener('keydown', e => { // 3D teren i dijalog sami obrade Esc (preventDefault)
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (e.target.closest && e.target.closest('input:not([type=checkbox]):not([type=range]), textarea, select, [contenteditable]')) { e.target.blur(); return; }
    if (zatvoriVrh()) e.preventDefault();
  });
})(typeof window !== 'undefined' ? window : globalThis);

// Raspored za računar (html.desk): stalna navigacija lijevo, otvorena sekcija do nje, karta zauzme ostatak. Uz to pretraga
// (sekcije, odjeli, koordinate), koordinate kursora u status traci, desni klik na kartu i prevlačenje fajlova na kartu.
// Navigacija se pravi iz kartica Menija, pa nova sekcija u Meniju dolazi i ovdje sama. Telefon ovo ne koristi.
(function (root) {
  'use strict';
  // „5597027 4972208”, „Y 5597027, X 4972208”, „44.8877, 16.2236”, „44,8877 16,2236” → { la, lo } ili { y, x } (MGI); inače null
  function procitajKoord(t) {
    t = String(t || '').replace(/MGI\s*[56]?(?!\d)|WGS\s*84/gi, ' ').replace(/[°NSEWYX:]/gi, ' ').trim();
    if (/^-?\d+,\d+[\s;]+-?\d+,\d+$/.test(t)) t = t.replace(/,/g, '.');
    const m = t.match(/^(-?\d+(?:\.\d+)?)[\s,;]+(-?\d+(?:\.\d+)?)$/); if (!m) return null;
    let a = +m[1], b = +m[2];
    if (a >= 5e6 && a < 7e6 && b >= 4e6 && b < 5.3e6 && a > b) return { y: a, x: b };
    if (b >= 5.3e6 && b < 7e6 && a >= 4e6 && a < 5.3e6) return { y: b, x: a };
    return Math.abs(a) <= 90 && Math.abs(b) <= 180 && /\./.test(m[1] + m[2]) ? { la: a, lo: b } : null;
  }
  // Kratka oznaka uz sekciju: broj, tačka (uključeno) ili katanac
  const oznaka = (t, on) => /🔒/.test(t) ? '🔒' : on ? '●' : (String(t).match(/\d+/) || [''])[0];
  const jeKarta = ime => /\.(mbtiles|sqlitedb|sqlite|db)$/i.test(ime), jeVektor = ime => /\.(kml|kmz|shp|dbf|shx|prj|zip|cpg)$/i.test(ime);
  if (typeof module !== 'undefined') module.exports = { procitajKoord, oznaka, jeKarta, jeVektor };
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof map === 'undefined') return;

  const H = document.documentElement, KLJ = 'usf_desk_nav', el = id => document.getElementById(id), desk = () => H.classList.contains('desk');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ik = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const IK = { karte: ik('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12.5 9 5 9-5M3 17l9 5 9-5"/>'), post: ik('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'),
    mjeri: ik('<path d="M3.5 16.5 16.5 3.5l4 4-13 13z"/><path d="m7.5 12.5 2 2M10.5 9.5l2 2M13.5 6.5l2 2"/>'), tacka: ik('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><path d="M12 7.5v5M9.5 10h5"/>'), uzi: ik('<path d="m14 7-5 5 5 5"/>') };
  // Panel → stavka navigacije (gdje se ime razlikuje)
  const PANEL = { 'ucitajkartu-panel': 'karta', 'ucitajkml-panel': 'kml', 'nagib-panel': 'karte' }, kljucPanela = id => PANEL[id] || id.replace(/-panel$/, '');
  const paneli = () => _ALL_PANELS.concat('tragovi-panel'), otvoren = () => paneli().map(el).find(e => e && e.classList.contains('show') && e.id !== 'meni-panel') || null;

  let nav = null, rez = null, kriv = -1, tajS = 0;
  const KRATKO = { vitalnost: 'Vitalnost šume', put: 'Projektovanje puta' };
  const stavka = (k, naziv, ikona, boja, opis) => `<button type="button" class="dn-s" data-k="${k}" style="--c:${boja}" title="${esc(naziv)}${opis ? ' · ' + esc(opis) : ''}"><i>${ikona}</i><span>${esc(naziv)}</span><em></em></button>`;
  function napravi() {
    if (nav) return; nav = document.createElement('nav'); nav.id = 'dn'; nav.setAttribute('aria-label', 'Glavna navigacija');
    const grupe = [...document.querySelectorAll('#meni-panel .meni-grp')].map(g => ({ n: g.querySelector('h3').textContent.trim(), s: [...g.querySelectorAll('.meni-card')].map(c => stavka(c.id.slice(3), KRATKO[c.id.slice(3)] || c.querySelector('.mc-txt b').textContent, c.querySelector('.mc-ico').innerHTML, c.style.getPropertyValue('--mc') || '#4ade80', [KRATKO[c.id.slice(3)] ? c.querySelector('.mc-txt b').textContent : '', c.querySelector('.mc-txt span')?.textContent].filter(Boolean).join(' · '))) }));
    const kart = grupe.findIndex(g => g.s.some(x => x.includes('data-k="kml"'))), karte = kart >= 0 ? grupe.splice(kart, 1)[0].s : [];
    nav.innerHTML = `<header><img src="icon-192.png" alt="" width="34" height="34"><b>Grmeč Navigator</b><button type="button" data-uzi aria-label="Suzi ili raširi navigaciju" title="Suzi ili raširi (Ctrl+B)">${IK.uzi}</button></header>
      <div class="dn-tr"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input id="dn-q" type="search" placeholder="Odjel ili sekcija…" autocomplete="off" spellcheck="false" aria-label="Pretraga: odjel, sekcija ili koordinate" title="Pretraga (/)"><kbd>/</kbd></div>
      <div class="dn-l"><h4>Karta</h4>${stavka('karte', 'Karte i slojevi', IK.karte, '#4ade80')}${karte.join('')}${stavka('mjeri', 'Izmjeri', IK.mjeri, '#a78bfa', 'udaljenost, površina, nagib')}${stavka('nova', 'Nova tačka', IK.tacka, '#fbbf24', 'klikni mjesto na karti')}
      ${grupe.map(g => `<h4>${esc(g.n)}</h4>${g.s.join('')}`).join('')}</div><footer><button type="button" class="dn-s" id="dn-pwa" style="--c:#4ade80" title="Instaliraj kao aplikaciju" onclick="_pwaInstaliraj()" hidden><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10M8 10.5l4 4 4-4M4 19h16"/></svg></i><span>Instaliraj aplikaciju</span></button>${stavka('postavke', 'Postavke', IK.post, '#94a3b8')}</footer>`;
    document.body.appendChild(nav); if (root._pwaUi) root._pwaUi(); L.DomEvent.disableClickPropagation(nav); L.DomEvent.disableScrollPropagation(nav);
    rez = document.createElement('div'); rez.id = 'dn-rez'; rez.hidden = true; rez.setAttribute('role', 'listbox'); document.body.appendChild(rez);
    nav.addEventListener('click', e => { if (e.target.closest('[data-uzi]')) return suzi(!H.classList.contains('dn-uz')); if (e.target.closest('.dn-tr') && H.classList.contains('dn-uz')) { suzi(false); el('dn-q').focus(); return; } const b = e.target.closest('.dn-s[data-k]'); if (b) idi(b.dataset.k); });
    const q = el('dn-q'); q.addEventListener('input', () => { clearTimeout(tajS); tajS = setTimeout(trazi, 140); }); q.addEventListener('focus', () => { if (q.value) trazi(); });
    q.addEventListener('keydown', e => {
      const l = [...rez.querySelectorAll('button')];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (l.length) oznaci((kriv + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length); }
      else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tajS); if (!l.length || rez.dataset.q !== q.value) trazi(); (rez.querySelectorAll('button')[Math.max(0, kriv)])?.click(); }
      else if (e.key === 'Escape') { q.value = ''; zatvoriRez(); }
    });
    rez.addEventListener('mousedown', e => e.preventDefault()); // fokus ostaje u polju
    rez.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const f = nadjeno[+b.dataset.i]; zatvoriRez(); el('dn-q').blur(); f && f.f(); });
    document.addEventListener('pointerdown', e => { if (!rez.hidden && !rez.contains(e.target) && !e.target.closest('.dn-tr')) zatvoriRez(); });
    try { const v = localStorage.getItem(KLJ); H.classList.toggle('dn-uz', v ? v === '1' : innerWidth < 1280); } catch (e) {}
  }
  function suzi(v) { H.classList.toggle('dn-uz', v); try { localStorage.setItem(KLJ, v ? '1' : '0'); } catch (e) {} zatvoriRez(); raspored(true); }

  // ── Otvaranje sekcija ────────────────────────────────────────────────
  function idi(k) {
    const p = otvoren(); if (p && kljucPanela(p.id) === k && k !== 'mjeri') { zatvori(p); return; } // drugi klik na istu stavku zatvara
    if (el('tragovi-panel').classList.contains('show')) closeTragoviPanel();
    if (k === 'karte' || k === 'postavke') return switchMainTab(k);
    if (k === 'mjeri') return _toggleMsrPanel();
    if (k === 'nova') { switchMainTab('karta'); return USFTacke.naKarti(); }
    el('mc-' + k)?.click();
  }
  function zatvori(p) { if (p.id === 'tragovi-panel') return closeTragoviPanel(); const x = p.querySelector('.up-close'); if (x) x.click(); switchMainTab('karta'); }

  // ── Raspored: širina panela i karte ──────────────────────────────────
  let stanje = '';
  function raspored(sila) {
    const d = desk(); if (d) napravi(); if (!nav) return;
    if (d && el('tragovi-panel').classList.contains('show') && _ALL_PANELS.some(i => el(i)?.classList.contains('show'))) { closeTragoviPanel(); return; } // jedna sekcija u stupcu
    const p = d ? otvoren() : null; H.classList.toggle('dp-on', !!p);
    const k = p ? kljucPanela(p.id) : ''; nav.querySelectorAll('.dn-s').forEach(b => { const on = b.dataset.k === k; b.classList.toggle('akt', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    const s = [d, !!p, H.classList.contains('dn-uz')].join(); if (s === stanje && !sila) return; stanje = s;
    map.invalidateSize({ animate: false }); window.dispatchEvent(new Event('resize')); // legende i kartice se same vrate u vidljivi dio
    brojevi();
  }
  root._deskL = () => desk() ? map.getContainer().getBoundingClientRect().left : 0;
  let tajB = 0;
  function brojevi() {
    if (!nav || !desk()) return; clearTimeout(tajB);
    tajB = setTimeout(() => { try { _meniStatusRender(); } catch (e) {} nav.querySelectorAll('.dn-s').forEach(b => { const s = el('mc-stat-' + b.dataset.k), e = b.querySelector('em'); if (!s) return; const t = oznaka(s.textContent, s.classList.contains('on')); if (e.textContent !== t) e.textContent = t; e.className = t === '●' ? 'on' : ''; }); }, 250);
  }

  // ── Pretraga ─────────────────────────────────────────────────────────
  let nadjeno = [];
  const zatvoriRez = () => { if (rez) { rez.hidden = true; kriv = -1; } };
  function oznaci(i) { kriv = i; rez.querySelectorAll('button').forEach((b, j) => { b.classList.toggle('kr', j === i); b.setAttribute('aria-selected', String(j === i)); if (j === i) b.scrollIntoView({ block: 'nearest' }); }); }
  function naKoord(la, lo, opis) {
    map.setView([la, lo], Math.max(map.getZoom(), 15)); const g = L.circleMarker([la, lo], { radius: 13, color: '#facc15', weight: 4, fillOpacity: .12, interactive: false }).addTo(map); setTimeout(() => g.remove(), 8000); showToast('📍 ' + opis);
  }
  function trazi() {
    const q = el('dn-q').value.trim(); nadjeno = []; if (!q) return zatvoriRez();
    const c = procitajKoord(q);
    if (c) { const [lo, la] = c.y ? proj4(c.y < 6e6 ? 'MGI-ZONE5' : 'MGI-ZONE6', 'EPSG:4326', [c.y, c.x]) : [c.lo, c.la]; nadjeno.push({ n: 'Idi na koordinate', o: la.toFixed(5) + ', ' + lo.toFixed(5), i: '📍', f: () => naKoord(la, lo, la.toFixed(5) + ', ' + lo.toFixed(5)) }); }
    const nq = _kmlNorm(q);
    nav.querySelectorAll('.dn-s').forEach(b => { const n = b.querySelector('span').textContent; if (_kmlNorm(n + ' ' + b.title).includes(nq)) nadjeno.push({ n, o: 'sekcija', ik: b.querySelector('i').innerHTML, b: b.style.getPropertyValue('--c'), f: () => { const p = otvoren(); if (!p || kljucPanela(p.id) !== b.dataset.k) idi(b.dataset.k); } }); });
    nadjeno = nadjeno.slice(0, 6); let uk = 0;
    try { const r = _kmlNadji(q, 30); uk = r.ukupno; r.nadjeno.forEach(({ k, l }) => { const oz = _odjelOznaka(l, ''); nadjeno.push({ n: oz ? 'Odjel ' + oz : l._kmlName || '(bez imena)', o: k.name.replace(/\.(kml|kmz|shp|zip)$/i, ''), i: '▱', b: k.col, f: () => _kmlObjekatPrikazi(L.stamp(l)) }); }); } catch (e) {}
    rez.innerHTML = nadjeno.map((x, i) => `<button type="button" role="option" data-i="${i}" style="--c:${esc(x.b || '#facc15')}"><i>${x.ik || x.i}</i><span><b>${esc(x.n)}</b><small>${esc(x.o)}</small></span></button>`).join('') + (uk > 30 ? `<p>Prikazano 30 od ${uk}. Upiši tačnije, npr. „12 a”.</p>` : '') || `<p>${kmlLs.length ? 'Ništa nije nađeno.' : 'Nema učitanih odjela. Preuzmi ih u Karte i slojevi.'}</p>`;
    rez.dataset.q = el('dn-q').value; rez.hidden = false; kriv = -1; if (nadjeno.length) oznaci(0);
  }

  // ── Karta: kursor, desni klik, prevlačenje fajlova ───────────────────
  let zadK = 0, tajV = 0;
  const kursor = ll => { root._deskKursor = ll; const n = performance.now(); if (ll && n - zadK < 50) return; zadK = n; _geoBadgeUpdate(!!ll); clearTimeout(tajV); if (ll) tajV = setTimeout(() => _geoBadgeUpdate(), 160); };
  map.on('mousemove', e => { if (desk()) kursor(e.latlng); }); map.on('mouseout', () => { if (root._deskKursor) kursor(null); });
  let men = null; const zatvoriMeni = () => { men?.remove(); men = null; };
  map.getContainer().addEventListener('contextmenu', e => { // DOM događaj, ne map.on: Leaflet bi inače i na telefonu mijenjao dugo držanje
    if (!desk()) return; e.preventDefault(); if (_msrOn) return; /* desni klik na tačku mjerenja je briše */ zatvoriMeni(); const ll = map.mouseEventToLatLng(e), { lat, lng } = ll, k = _koordFmt(lat, lng), tx = k.txt;
    const S = [['Kopiraj koordinate', k.naz + ' ' + tx, async () => { try { await navigator.clipboard.writeText(tx.replace(/[YX°]\s?/g, '')); showToast('Kopirano: ' + tx); } catch (x) { showToast('⚠ Kopiranje nije dozvoljeno: ' + tx); } }], ['Šta je ovdje', 'kartica odjela ili sloja', () => { const h = _kartaPogodak(ll); h ? h.otvori(ll) : showToast('Ovdje nema ničega za prikaz'); }], ['Nova tačka ovdje', 'opis i fotografije', () => USFTacke.nova(lat, lng)], ['Izmjeri', 'udaljenost, površina, nagib', () => { if (!el('msr-panel').classList.contains('show')) _toggleMsrPanel(); }], ['Centriraj ovdje', '', () => map.panTo(ll)]];
    men = document.createElement('div'); men.id = 'dn-meni'; men.setAttribute('role', 'menu'); men.innerHTML = S.map(([a, b], i) => `<button type="button" role="menuitem" data-i="${i}"><b>${a}</b>${b ? `<small>${esc(b)}</small>` : ''}</button>`).join(''); document.body.appendChild(men);
    const { clientX: x, clientY: y } = e; men.style.left = Math.min(x, innerWidth - men.offsetWidth - 8) + 'px'; men.style.top = Math.min(y, innerHeight - men.offsetHeight - 8) + 'px'; men.querySelector('button').focus();
    men.addEventListener('click', v => { const b = v.target.closest('button'); if (!b) return; zatvoriMeni(); S[+b.dataset.i][2](); });
    men.addEventListener('keydown', v => { const l = [...men.querySelectorAll('button')], i = l.indexOf(document.activeElement); if (v.key === 'ArrowDown' || v.key === 'ArrowUp') { v.preventDefault(); l[(i + (v.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); } else if (v.key === 'Escape') { v.preventDefault(); zatvoriMeni(); } });
  });
  document.addEventListener('pointerdown', e => { if (men && !men.contains(e.target)) zatvoriMeni(); }, true); map.on('movestart zoomstart', zatvoriMeni);
  let dub = 0; const pusti = v => document.body.classList.toggle('dn-pusti', v), imaF = e => desk() && [...(e.dataTransfer?.types || [])].includes('Files');
  document.addEventListener('dragenter', e => { if (imaF(e)) { dub++; pusti(true); } }); document.addEventListener('dragleave', e => { if (imaF(e) && --dub <= 0) { dub = 0; pusti(false); } }); document.addEventListener('dragover', e => { if (imaF(e)) e.preventDefault(); });
  document.addEventListener('drop', async e => {
    if (!imaF(e)) return; e.preventDefault(); dub = 0; pusti(false); const f = [...e.dataTransfer.files], v = f.filter(x => jeVektor(x.name)), k = f.filter(x => jeKarta(x.name)), ost = f.length - v.length - k.length;
    if (ost) showToast('⚠ Nepodržan fajl. Mogu KML, KMZ, SHP (sa .dbf i .shx) i karte .mbtiles / .sqlitedb');
    if (v.length) _vectorFileChosen({ target: { files: v, value: '' } }); for (const x of k) { if (!otvoren()) openUcitajKartuSection(); await _sqlmapLoadFile(x); }
  });

  document.addEventListener('keydown', e => {
    if (!desk() || e.defaultPrevented) return; const polje = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); suzi(!H.classList.contains('dn-uz')); return; }
    if (polje || e.ctrlKey || e.metaKey || e.altKey || el('t3d')?.offsetParent || el('dlg-sheet')?.classList.contains('show')) return;
    if (e.key === '/') { e.preventDefault(); if (H.classList.contains('dn-uz')) suzi(false); el('dn-q').focus(); el('dn-q').select(); }
  });
  // ✕ u panelu na računaru uvijek vraća na kartu (na telefonu vraća u Meni ili Karte)
  document.addEventListener('click', e => { if (desk() && e.isTrusted && e.target.closest('.usf-panel .up-close')) switchMainTab('karta'); });
  const mo = new MutationObserver(() => raspored()); paneli().map(el).filter(Boolean).forEach(p => mo.observe(p, { attributes: true, attributeFilter: ['class'] })); new MutationObserver(() => raspored()).observe(H, { attributes: true, attributeFilter: ['class'] });
  map.on('layeradd layerremove', brojevi); L.control.scale({ imperial: false, maxWidth: 140, position: 'bottomright' }).addTo(map);
  raspored(true); setTimeout(brojevi, 1200);
  root.USFDesk = { idi, raspored, suzi };
})(typeof window !== 'undefined' ? window : globalThis);

// „Skini kartu” za računar: Drive ID je šifrovan PIN-om u static/data/karta_desktop.json — u repou nema ni linka ni PIN-a.
(function (root) {
  'use strict';
  const D = root.USFDriveKarte || require('./drive-karte.js');
  const LS = 'usf_skini_kljuc', GRESKE = 'usf_skini_greske', FAJL = 'static/data/karta_desktop.json';
  const urlPregleda = id => 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view';

  // Otključane stavke; prazan niz = pogrešan ključ
  async function linkovi(lista, kljuc) {
    const out = [];
    for (const k of lista) {
      const o = await D.desifruj(kljuc, k.enc);
      if (o && o.fileId) out.push({ naziv: k.naziv, opis: k.opis || '', url: urlPregleda(o.fileId) });
    }
    return out;
  }

  const api = { LS, urlPregleda, linkovi };
  root.USFSkini = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  async function ucitajListu() {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(FAJL, { signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(tm); }
  }

  const el = (tag, svojstva) => Object.assign(document.createElement(tag), svojstva);
  const sacuvaniKljuc = () => { try { const s = localStorage.getItem(LS); return s ? D.izB64(s) : null; } catch (e) { return null; } };

  async function otkljucaj(lista) {
    let kljuc = null;
    const pin = await root._pinUnos('Unesi PIN za preuzimanje karte.', GRESKE, async p => {
      kljuc = await D.kljucIzPina(p);
      return (await linkovi(lista, kljuc)).length > 0;
    });
    if (pin == null) return;
    try { localStorage.setItem(LS, D.uB64(kljuc)); } catch (e) {}
    prikazi(kljuc);
  }

  async function prikazi(kljuc = sacuvaniKljuc()) {
    const tijelo = document.getElementById('kh-skini-tijelo');
    if (!tijelo) return;
    tijelo.replaceChildren(el('p', { className: 'kh-nap', textContent: 'Učitavam…' }));
    try {
      const lista = await ucitajListu(), karte = kljuc ? await linkovi(lista, kljuc) : [];
      const dugmad = karte.map(k => el('a', {
        className: 'kh-skini-dug', href: k.url, target: '_blank', rel: 'noopener noreferrer',
        textContent: '⬇ ' + k.naziv + (k.opis ? ' — ' + k.opis : '') + ' ↗',
      }));
      if (!dugmad.length) dugmad.push(el('button', { type: 'button', className: 'kh-skini-dug', textContent: '🔒 Otključaj (PIN)', onclick: () => otkljucaj(lista) }));
      tijelo.replaceChildren(...dugmad, el('p', { className: 'kh-nap', textContent: 'Skini fajl s Drive-a, pa ga prevuci na kartu ili dodaj kroz Offline karte.' }));
    } catch (e) {
      tijelo.replaceChildren(
        el('p', { className: 'kh-nap', textContent: 'Lista se nije učitala: ' + e.message }),
        el('button', { type: 'button', className: 'kh-skini-dug', textContent: '↻ Pokušaj ponovo', onclick: () => prikazi() }));
    }
  }

  api.prikazi = prikazi;
  const sekcija = document.getElementById('kh-skini');
  if (!sekcija) return;
  if (typeof root.AndroidKarta !== 'undefined') { sekcija.remove(); return; } // APK skida karte nativno
  document.getElementById('kh-skini-d').addEventListener('toggle', e => { if (e.target.open) prikazi(); });
})(typeof window !== 'undefined' ? window : globalThis);

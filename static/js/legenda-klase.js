// Kvačice u legendama: jedna evidencija isključenih boja za sve slojeve. Legenda crta kv()/sve(), a sloj pri crtanju pita vidi(id, k).
// Učitava se prije glavne skripte jer je slojevi čitaju već pri pokretanju. id smije imati dodatak iza „:” (npr. 'tem:12', 'klima:t').
(function (root) {
  'use strict';
  const KLJ = 'usf_leg_klase', SAV = '*';
  function napravi(citaj, pisi) {
    let S = citaj() || {}; const crta = {}, izvori = {}, osnova = id => String(id).split(':')[0];
    const lista = id => S[id] || [], ima = (id, k) => lista(id).includes(String(k));
    const skini = (id, k, on) => { const l = lista(id).filter(x => x !== String(k)); if (!on) l.push(String(k)); if (l.length) S[id] = l; else delete S[id]; };
    const iz = id => izvori[osnova(id)], javi = id => { const f = crta[osnova(id)]; if (f) f(id); };
    const o = {
      vidi: (id, k) => iz(id) ? iz(id).vidi(k) : !ima(id, SAV) && !ima(id, k),
      sav: id => !ima(id, SAV), // cijela vrsta (npr. sve tačke) privremeno sklonjena, bez diranja pojedinačnih izbora
      brojSkrivenih: (id, keys) => keys ? keys.filter(k => !o.vidi(id, k)).length : lista(id).filter(k => k !== SAV).length,
      postavi(id, k, on) { if (iz(id)) iz(id).postavi(k, on); else { skini(id, k, on); pisi(S); } javi(id); },
      sve(id, keys, on) { if (iz(id) && iz(id).sve) { iz(id).sve(keys, on); javi(id); return; } keys.forEach(k => { if (iz(id)) { if (iz(id).vidi(k) !== on) iz(id).postavi(k, on); } else skini(id, k, on); }); if (!iz(id)) pisi(S); javi(id); },
      vrati(id) { const s = !o.sav(id); delete S[id]; if (s) S[id] = [SAV]; pisi(S); javi(id); },
      postaviSav(id, on) { if (o.sav(id) === !!on) return; skini(id, SAV, on); pisi(S); javi(id); },
      // Novo ili traženo mora biti vidljivo i kad je njegova boja isključena
      otkrij(id, k) { const m = !o.sav(id) || (k != null && !o.vidi(id, k)); if (!m) return; skini(id, SAV, true); if (k != null) skini(id, k, true); pisi(S); javi(id); },
      na(id, f) { crta[id] = f; }, izvor(id, q) { izvori[id] = q; }
    };
    return o;
  }
  if (typeof module !== 'undefined') module.exports = { napravi };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const K = napravi(() => { try { const s = JSON.parse(localStorage.getItem(KLJ) || '{}'); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; } catch (e) { return {}; } }, s => { try { localStorage.setItem(KLJ, JSON.stringify(s)); } catch (e) {} });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  K.kv = (id, k, naziv) => `<input type="checkbox" class="lk" data-lk="${esc(id)}" data-k="${esc(k)}" aria-label="Prikaži na karti: ${esc(naziv)}"${K.vidi(id, k) ? ' checked' : ''}>`;
  K.dugmad = (id, keys) => `<div class="lk-sve"><button type="button" data-lks="1" data-lk="${esc(id)}" data-kk="${esc(JSON.stringify(keys))}">Sve</button><button type="button" data-lks="0" data-lk="${esc(id)}" data-kk="${esc(JSON.stringify(keys))}">Ništa</button></div>`;
  // Red legende u panelu: r = { k, b: boja, t: naziv, d: opis, v: vrijednost desno }
  K.lista = (id, l) => l.map(r => `<label class="uk-leg-red lk-r${K.vidi(id, r.k) ? '' : ' isk'}">${K.kv(id, r.k, r.t)}<i style="background:${r.b}"></i><span>${esc(r.t)}${r.d ? ` <small>${esc(r.d)}</small>` : ''}</span><b>${esc(r.v)}</b></label>`).join('') + (l.length > 2 ? K.dugmad(id, l.map(r => r.k)) : '');
  // Ista boja može biti u legendi na karti i u panelu: obje kvačice idu zajedno
  function uskladi(id) { document.querySelectorAll('input.lk').forEach(e => { if (!id || e.dataset.lk === id) { e.checked = K.vidi(id, e.dataset.k); const r = e.closest('label'); if (r) r.classList.toggle('isk', !e.checked); } }); window.dispatchEvent(new CustomEvent('usf-klase', { detail: id })); }
  ['postavi', 'sve', 'vrati', 'postaviSav', 'otkrij'].forEach(n => { const f = K[n]; K[n] = (id, ...a) => { f(id, ...a); uskladi(String(id)); }; });
  K.uskladi = uskladi; document.addEventListener('DOMContentLoaded', () => uskladi());
  document.addEventListener('change', e => { const t = e.target; if (t.matches && t.matches('input.lk')) K.postavi(t.dataset.lk, t.dataset.k, t.checked); });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button[data-lks]'); if (b) K.sve(b.dataset.lk, JSON.parse(b.dataset.kk), b.dataset.lks === '1'); });
  root.USFKlase = K;
})(typeof window !== 'undefined' ? window : globalThis);

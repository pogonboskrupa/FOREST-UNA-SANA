// Preklapanje opožarenih površina s odjelima/odsjecima iz sloja „Granice taksacije”: koliko je i gdje gorjelo UNUTAR odjela.
// Hektari se dijele preko mreže tačaka (svaka tačka pripada jednom, najmanjem odsjeku), pa dupli poligoni i enklave u fajlu ne
// udvostručuju površinu; oblik za kartu je presjek poligona (turf).
(function (root) {
  'use strict';
  const M = 111320;
  // Oznaka odsjeka: atributi, pa tabela u opisu (dio fajla je tako izvezen), pa naziv
  function oznaka(ext, opis, ime) {
    const e = ext || {}, uzmi = re => { const k = Object.keys(e).find(x => re.test(x) && String(e[x]).trim()); return k ? String(e[k]).trim() : ''; };
    const tab = {}; String(opis || '').replace(/<tr>\s*<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>/gi, (_, a, b) => { tab[a.trim().toLowerCase()] = b.trim(); return ''; });
    const cist = v => { v = String(v || '').replace(/^(\d+)\.0+$/, '$1').replace(/^0+(?=\d)/, ''); return v === '0' || v === '?' ? '' : v; };
    const odjel = cist(uzmi(/^(odjel|odj|odjeljenje|br_?odj)$/i) || tab.odjel) || (/^\s*(?:odjel\s*)?(\d+[\w/]*)/i.exec(ime || '') || [])[1] || '';
    return { odjel, odsjek: cist(uzmi(/^(odsjek|ods|odsjeljenje)$/i) || tab.odsjek), klasa: cist(uzmi(/^gaz/i) || tab.gazdinskak) };
  }
  const obuhvat = pr => { let s = 90, w = 180, n = -90, e = -180; pr.forEach(r => r.forEach(q => { if (q[0] < s) s = q[0]; if (q[0] > n) n = q[0]; if (q[1] < w) w = q[1]; if (q[1] > e) e = q[1]; })); return { s, w, n, e }; };
  const haPrstena = r => { const k = M * Math.cos(r[0][0] * Math.PI / 180); let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][1] - r[0][1]) * (r[i][0] - r[0][0]) - (r[i][1] - r[0][1]) * (r[j][0] - r[0][0]); return Math.abs(a / 2) * k * M / 1e4; };
  // Isti poligon upisan više puta → jedan, s oznakom onog koji je ima
  function jedinstveni(l) {
    const polje = new Map(), out = [], G = 3e-4;
    l.forEach(p => {
      const y = (p.bb.s + p.bb.n) / 2, x = (p.bb.w + p.bb.e) / 2, i = Math.round(y / G), j = Math.round(x / G); let isti = null;
      for (let a = -1; a < 2 && !isti; a++) for (let b = -1; b < 2 && !isti; b++) isti = (polje.get((i + a) + ':' + (j + b)) || []).find(q => Math.abs(q.ha - p.ha) <= Math.max(.05, .05 * Math.max(q.ha, p.ha)) && ['s', 'w', 'n', 'e'].every(k => Math.abs(q.bb[k] - p.bb[k]) < G));
      if (isti) { if (!isti.odjel && p.odjel) Object.assign(isti, { odjel: p.odjel, odsjek: p.odsjek }); else if (isti.odjel === p.odjel && !isti.odsjek) isti.odsjek = p.odsjek; if (!isti.klasa) isti.klasa = p.klasa; return; }
      const n = { ...p }; out.push(n); const k = i + ':' + j; polje.has(k) ? polje.get(k).push(n) : polje.set(k, [n]);
    });
    return out;
  }
  // Presjeci reda y s prstenovima → sortirane granice x (par/nepar)
  const red = (pr, y) => { const o = []; pr.forEach(r => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[0] > y) !== (b[0] > y)) o.push((b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]) + a[1]); } }); return o.sort((a, b) => a - b); };
  // Požar (prstenovi, ha) i poligoni → [{ o: poligon, ha }] po površini; korak mreže 5 m, veći požar rjeđe
  function podijeli(prsteni, ha, bb, poligoni) {
    const kand = poligoni.filter(o => o.bb.s <= bb.n && o.bb.n >= bb.s && o.bb.w <= bb.e && o.bb.e >= bb.w).sort((a, b) => b.ha - a.ha || (a.odjel ? 1 : 0) - (b.odjel ? 1 : 0)); if (!kand.length) return [];
    const kx = M * Math.cos((bb.s + bb.n) / 2 * Math.PI / 180), vis = (bb.n - bb.s) * M, sir = (bb.e - bb.w) * kx, d = Math.max(Math.min(5, Math.sqrt(vis * sir / 400) || 5), Math.sqrt(vis * sir / 250000)), H = Math.max(1, Math.round(vis / d)), W = Math.max(1, Math.round(sir / d));
    const br = new Array(kand.length).fill(0), t = new Int16Array(W); let uk = 0; const kol = x => (x - bb.w) / (bb.e - bb.w) * W - .5;
    for (let j = 0; j < H; j++) {
      const y = bb.s + (j + .5) / H * (bb.n - bb.s), f = red(prsteni, y); if (!f.length) continue; t.fill(0);
      kand.forEach((o, i) => { if (y < o.bb.s || y > o.bb.n) return; const g = red(o.pr, y); for (let q = 0; q + 1 < g.length; q += 2) for (let x = Math.max(0, Math.ceil(kol(g[q]))), z = Math.min(W - 1, Math.floor(kol(g[q + 1]))); x <= z; x++) t[x] = i + 1; });
      for (let q = 0; q + 1 < f.length; q += 2) for (let x = Math.max(0, Math.ceil(kol(f[q]))), z = Math.min(W - 1, Math.floor(kol(f[q + 1]))); x <= z; x++) { uk++; if (t[x]) br[t[x] - 1]++; }
    }
    return uk ? kand.map((o, i) => ({ o, ha: br[i] / uk * ha })).filter(x => x.ha >= .02).sort((a, b) => b.ha - a.ha) : [];
  }
  // [{ p: požar, d: [{ o, ha }] }] → po odjelu; isti broj daleko jedan od drugog je drugi odjel (druga gospodarska jedinica)
  function poOdjelima(l) {
    const g = [];
    l.forEach(({ p, d }) => d.forEach(({ o, ha }) => {
      const y = (o.bb.s + o.bb.n) / 2, x = (o.bb.w + o.bb.e) / 2;
      let z = g.find(q => q.odjel === o.odjel && Math.hypot((q.y - y) * M, (q.x - x) * M * .71) < (o.odjel ? 5000 : 2500)); if (!z) g.push(z = { odjel: o.odjel, opc: p.opc, y, x, ha: 0, god: new Set(), ods: new Map(), bb: { ...o.bb } });
      z.ha += ha; z.god.add(p.g); z.ods.set(o, (z.ods.get(o) || 0) + ha); z.bb = { s: Math.min(z.bb.s, o.bb.s), w: Math.min(z.bb.w, o.bb.w), n: Math.max(z.bb.n, o.bb.n), e: Math.max(z.bb.e, o.bb.e) };
    }));
    return g.sort((a, b) => b.ha - a.ha);
  }
  const ime = o => o.odjel ? o.odjel + (o.odsjek ? ' ' + o.odsjek : '') : 'bez broja';
  const cista = { oznaka, obuhvat, haPrstena, jedinstveni, podijeli, poOdjelima, ime };
  if (typeof module !== 'undefined') module.exports = cista;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ── Poligoni sloja (jednom po učitanom sloju) i rezultat po požaru ────
  let P = [], kljuc = '', kes = new Map(), posao = 0;
  function poligoni() {
    const sl = (typeof kmlLs !== 'undefined' ? kmlLs : []).filter(k => k && k.grp && (k.samoOdabir || _kmlJePoligonski(k.name))), kl = sl.map(k => L.stamp(k.grp)).join();
    if (kl !== kljuc) {
      kljuc = kl; kes = new Map(); posao++;
      P = jedinstveni(sl.flatMap(k => _kmlObjekti(k).filter(l => l._kmlIsPolygon).map(l => { const x = l.getLatLngs(), pr = (Array.isArray(x[0]) ? (Array.isArray(x[0][0]) ? x.flat() : x) : [x]).map(r => r.map(q => [q.lat, q.lng])).filter(r => r.length > 2); return pr.length ? { ...oznaka(l._kmlExtData, l._kmlDesc, l._kmlName), pr, bb: obuhvat(pr), ha: haPrstena(pr[0]) } : null; }).filter(Boolean)));
    }
    return P;
  }
  const zaPozar = p => { const l = poligoni(); if (!kes.has(p.i)) kes.set(p.i, { p, d: l.length ? podijeli(p.prsteni, p.ha, p.bb, l) : [] }); return kes.get(p.i); };
  // Računa u komadima da karta ne stane; gotovo(rezultat) samo za zadnji poziv
  // oblici = i presjeci za crtanje (skuplji dio), da ih karta ne računa odjednom
  function izracunaj(lista, gotovo, oblici) {
    poligoni(); const moj = ++posao, fali = lista.filter(p => { const z = kes.get(p.i); return !z || oblici && z.d.some(x => !x.pr); });
    const kraj = () => gotovo(lista.map(p => kes.get(p.i)).filter(z => z && z.d.length));
    if (!fali.length) { kraj(); return true; }
    let i = 0; const korak = () => { if (moj !== posao) return; const t = performance.now(); while (i < fali.length && performance.now() - t < 14) { const z = zaPozar(fali[i]), x = oblici && z.d.find(q => !q.pr); if (x) oblik(z, x); else i++; } i < fali.length ? setTimeout(korak, 0) : kraj(); };
    setTimeout(korak, 0); return false;
  }
  // Oblik dijela požara u odsjeku (prstenovi za L.polygon)
  function oblik(z, x) {
    if (x.pr) return x.pr;
    try {
      const gj = pr => { const c = pr.map(r => { const o = r.map(q => [q[1], q[0]]); o.push(o[0]); return o; }); return turf.multiPolygon(root.USFPozari._test.poligoni(pr).map(pl => pl.map(r => c[pr.indexOf(r)]))); };
      const a = gj(z.p.prsteni), b = gj(x.o.pr); let r; try { r = turf.intersect(a, b); } catch (e) { r = turf.intersect(turf.featureCollection([a, b])); }
      const g = r && r.geometry; x.pr = !g ? [] : (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]).flatMap(pl => pl.map(r2 => r2.slice(0, -1).map(c => [c[1], c[0]])));
    } catch (e) { console.warn('požar × odjel', e); x.pr = []; }
    return x.pr;
  }
  root.USFPozOdj = { ...cista, poligoni, ima: () => poligoni().length > 0, zaPozar, izracunaj, oblik, kljuc: () => { poligoni(); return kljuc; } };
})(typeof window !== 'undefined' ? window : globalThis);

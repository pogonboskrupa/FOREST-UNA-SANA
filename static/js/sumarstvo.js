// Šumarstvo: šume kantona ukratko (po općinama), otvoren sklop 2018–2026 i izvještaj za izabrani odsjek.
// Podaci su unaprijed izračunati i rade bez interneta: static/data/sume_usk.json i sjece_usk.tif (tools/sjece na data grani).
(function (root) {
  'use strict';
  // Dodir na godinu: dok su sve uključene izdvaja tu jednu, inače je dodaje/skida; prazan izbor = opet sve
  function izborGodina(sve, skr, g) {
    if (!skr.length) return sve.filter(x => x !== g);
    const n = skr.includes(g) ? skr.filter(x => x !== g) : skr.concat(g);
    return n.length >= sve.length ? [] : n;
  }
  // Najveće plohe izabranih godina; plohe: [god, lat, lng, ha, indeks općine], op = -1 za cijeli kanton, broj ili Set indeksa općina
  const najvece = (plohe, skr, op, n) => plohe.filter(p => !skr.includes(p[0]) && (op instanceof Set ? op.has(p[4]) : op < 0 || p[4] === op)).sort((a, b) => b[3] - a[3]).slice(0, n);
  if (typeof module !== 'undefined') module.exports = { izborGodina, najvece };
  if (typeof document === 'undefined') return;

  const br = (v, d = 0) => Number(v).toLocaleString('bs-BA', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = id => document.getElementById(id);
  const KLJUC = 'usf_sumarstvo_opcina';
  let D = null, P = null, op = ''; try { op = localStorage.getItem(KLJUC) || ''; } catch (e) {}
  function ucitaj() {
    if (!P) { P = fetch('static/data/sume_usk.json').then(r => { if (!r.ok) throw new Error('nema podataka'); return r.json(); }).then(d => (D = d)); P.catch(() => { P = null; }); }
    return P;
  }
  const skup = () => USFOpc.skup(D.opcine, D.opcine[D.opcine.length - 1], op, { visina: 'suma' });
  const skr = () => (root.USKSlojevi ? USKSlojevi.stanje().sjece.skr : []);

  // ── Šume ukratko ─────────────────────────────────────────────────────
  function traka(ha, klase) {
    const S = root.USFSastojina, uk = ha.reduce((a, b) => a + b, 0) || 1;
    return `<div class="sas-traka">${ha.map((h, i) => `<i style="flex:${h / uk};background:${S.rgb(klase[i].boja)}"></i>`).join('')}</div><div class="su-leg">${ha.map((h, i) => `<span><i style="background:${S.rgb(klase[i].boja)}"></i>${klase[i].naziv}<b>${br(h / uk * 100)} %</b></span>`).join('')}</div>`;
  }
  function crtajKratko() {
    const h = el('su-kratko'); if (!h || !D) return;
    const S = root.USFSastojina, K = skup(), o = K.o, uk = o.tip.reduce((a, b) => a + b, 0) || 1;
    h.innerHTML = `<div class="su-op" role="group" aria-label="Općina"${K.cip.length ? '' : ' hidden'}>${K.cip.map(q => `<button class="${q.on ? 'on' : ''}" aria-pressed="${q.on}" onclick="USFSuma.opcina('${esc(q.ime)}')">${esc(q.t)}</button>`).join('')}</div>
      <div class="su-kpi"><div class="gl"><b>${br(o.suma)} <i>ha</i></b><small>šume · ${br(o.suma / o.ha * 100)} % površine ${K.jedna ? 'općine' : K.idx ? 'izabranih općina' : 'kantona'}</small></div><div><b>${br(o.visina, 1)} <i>m</i></b><small>prosječna visina krošnje</small></div><div><b>${br(o.tip[2] / uk * 100)} <i>%</i></b><small>pretežno četinarske</small></div></div>
      <h5>Visina krošnje</h5>${traka(o.vis, S.VISINE.slice(1))}
      <h5>Vrsta šume</h5>${traka(o.tip, S.TIPOVI)}
      <details class="su-tab"${K.lista.length < 2 ? ' hidden' : ''}><summary>Uporedi općine</summary><div><table><tr><th>Općina</th><th>Šuma (ha)</th><th>%</th><th>Visina</th><th>Četin.</th></tr>${[...K.lista, USFOpc.aktivan() ? { ...USFOpc.skup(D.opcine, null, '', { visina: 'suma' }).o, ime: '' } : D.opcine[D.opcine.length - 1]].map(q => `<tr class="${q === o || !K.jedna && !q.ime ? 'on' : ''}"><td>${q.ime === 'USK' ? 'Kanton' : esc(q.ime) || 'Ukupno'}</td><td>${br(q.suma)}</td><td>${br(q.suma / q.ha * 100)}</td><td>${br(q.visina, 1)} m</td><td>${br(q.tip[2] / (q.tip.reduce((a, b) => a + b, 0) || 1) * 100)} %</td></tr>`).join('')}</table></div></details>
      <p class="uk-izvor">Računato iz slojeva visine i četinara: šumom se smatra krošnja od 5 m naviše, bez obzira na vlasništvo i katastar. Zato broj ne mora biti isti kao u šumskoprivrednoj osnovi.</p>`;
  }

  // ── Otvoren sklop po godinama ────────────────────────────────────────
  function crtajSjece() {
    const h = el('su-sjece'); if (!h || !D) return;
    const S = root.USFSastojina, K = skup(), o = K.o, sk = skr(), mx = Math.max(1, ...o.sj), zb = o.sj.reduce((a, v, j) => a + (sk.includes(D.god[j]) ? 0 : v), 0), izb = D.god.filter(g => !sk.includes(g));
    const lista = najvece(D.plohe, sk, K.idx || -1, 12), otv = h.querySelector('.su-pl')?.open;
    h.innerHTML = `<div class="su-zb"><b>${br(zb)} ha</b><span>${K.idx ? esc(K.naziv) : 'cijeli kanton'} · ${sk.length ? (izb.length > 3 ? izb.length + ' izabranih godina' : izb.join('., ') + '.') : '2018–2026.'}</span>${sk.length ? '<button onclick="USFSuma.sveGodine()">Sve godine</button>' : ''}</div>
      <div class="pp-graf su-graf${sk.length ? '' : ' sve'}">${D.god.map((g, j) => `<button class="${sk.includes(g) ? '' : 'on'}" aria-pressed="${!sk.includes(g)}" aria-label="${g}: ${br(o.sj[j])} ha" onclick="USFSuma.godina(${g})"><i>${br(o.sj[j])}</i><u style="height:${Math.max(3, o.sj[j] / mx * 82)}px;background:${S.rgb(S.SJECE[j].boja)}"></u><em>${String(g).slice(2)}</em></button>`).join('')}</div>
      <p class="uk-izvor">Hektari na kojima je krošnja nestala na komadu od oko 0,3 ha naviše: čista i grupna sječa, vjetroizvala, sušenje, put, dalekovod ili kamenolom. Opožareno je izdvojeno u sekciju Požari. <b>Prebirna sječa i prorjeda se ne vide</b>, pa ovo nije evidencija sječe. 2026. čeka potvrdu idućeg ljeta.</p>
      <details class="su-pl"${otv ? ' open' : ''}><summary>Najveće plohe <small>${lista.length ? 'obići ili provjeriti' : 'nema većih od 0,5 ha'}</small></summary><div>${lista.map(p => { let odj = ''; try { const q = typeof _odjelNaTacki === 'function' && _odjelNaTacki(p[1], p[2]); if (q) odj = _odjelOznaka(q.sloj, q.ime); } catch (e) {}
        return `<button onclick="USFSuma.naPlohu(${p[1]},${p[2]},${p[0]})"><i style="background:${S.rgb(S.SJECE[p[0] - 2018].boja)}"></i><span>${odj ? 'Odjel ' + esc(odj) : esc(D.opcine[p[4]].ime)}<small>${p[0]}.${odj ? ' · ' + esc(D.opcine[p[4]].ime) : ''}</small></span><em>${br(p[3], 1)} ha</em></button>`; }).join('')}</div></details>`;
  }

  // ── Donja traka: koliko je slojeva ove sekcije uključeno ─────────────
  const MOJI = ['usk:granice', 'usk:tlo', 'usk:zima', 'usk:visina', 'usk:cet', 'usk:sjece', 'sum:pokrivac', 'sum:gubitak', 'sum:rast', 'sum:poremecaji'];
  const ukljuceni = () => { try { return _tematskiUkljuceni().filter(k => MOJI.includes(k)); } catch (e) { return []; } };
  function dno() {
    const d = el('su-dno'), u = ukljuceni(); if (d) { d.hidden = !u.length; const t = d.querySelector('b'); if (t) t.textContent = u.length + (u.length === 1 ? ' sloj' : u.length < 5 ? ' sloja' : ' slojeva'); }
    const n = u.filter(k => /sum:(pokrivac|gubitak|rast)/.test(k)).length, s = el('su-hansen-st'); if (s) { s.textContent = n ? '● uključeno: ' + n : 'Hansen / GFW · treba internet'; s.classList.toggle('los', !!n); }
  }
  function ugasi() { ukljuceni().forEach(k => { const [a, b] = k.split(':'); if (a === 'usk') USKSlojevi.prekidac(b, false); else _sumToggle(b, false); }); dno(); }

  function osvjezi() {
    dno();
    if (D) { crtajKratko(); crtajSjece(); return; }
    ucitaj().then(() => { crtajKratko(); crtajSjece(); }).catch(() => { const h = el('su-kratko'); if (h) h.innerHTML = '<p class="uk-izvor">Pregled šuma trenutno nije dostupan.</p>'; });
  }
  function opcina(ime) { op = ime; try { localStorage.setItem(KLJUC, ime); } catch (e) {} const x = document.querySelector('#su-kratko .su-op')?.scrollLeft || 0, t = document.querySelector('#su-kratko .su-tab')?.open; crtajKratko(); crtajSjece(); const o = document.querySelector('#su-kratko .su-op'); if (o) o.scrollLeft = x; if (t) document.querySelector('#su-kratko .su-tab').open = true; }
  function godina(g) { USKSlojevi.sjeceGodine(izborGodina(D.god, skr(), g)); if (!USKSlojevi.stanje().sjece.on) USKSlojevi.prekidac('sjece', true); crtajSjece(); dno(); }
  function sveGodine() { USKSlojevi.sjeceGodine([]); crtajSjece(); }
  function naPlohu(la, lo, g) {
    if (skr().includes(g)) USKSlojevi.sjeceGodine(skr().filter(x => x !== g));
    if (!USKSlojevi.stanje().sjece.on) USKSlojevi.prekidac('sjece', true);
    switchMainTab('karta'); map.setView([la, lo], 16); ploha({ lat: la, lng: lo });
  }
  async function ploha(at) {
    let r = null; try { r = await root.USFSastojina.sjecaPloha(at.lat, at.lng); } catch (e) {}
    if (!r) return;
    let o = null; try { o = _odjelNaTacki(at.lat, at.lng); } catch (e) {}
    const boja = '#' + root.USFSastojina.SJECE[r.god - 2018].boja.map(v => v.toString(16).padStart(2, '0')).join('');
    L.popup({ maxWidth: 300, minWidth: 230, className: 'pk-pop' }).setLatLng(at).setContent(_popKartica({
      ikona: '🪓', boja, naslov: 'Otvoren sklop ' + r.god + '.', tip: 'Satelitski nalaz', meta: 'nije terenski podatak',
      redovi: [['Površina', '~ ' + br(r.ha, 1) + ' ha'], ['Nestalo između', 'ljeta ' + (r.god - 1) + '. i ' + r.god + '.']].concat(o ? [['Odjel', _odjelOznaka(o.sloj, o.ime)]] : []),
      vise: '<div class="sas"><small>Sječa, vjetroizvala, sušenje ili gradnja — uzrok se sa snimka ne razlikuje.' + (r.god === 2026 ? ' Ova godina još nije potvrđena narednim ljetom.' : '') + '</small></div>',
      dugmad: [{ t: '📍 Zabilježi tačku', v: 'glavno', on: `map.closePopup();USFTacke.nova(${Number(at.lat).toFixed(6)},${Number(at.lng).toFixed(6)})` }] })).openOn(map);
  }
  // Puni izvještaj (teren, sastojina, poremećaji, požari) za odsjek izabran dodirom
  function izaberi() {
    USFHist.izaberi((prsteni, naziv) => { const c = prsteni[0].map(([la, lo]) => [lo, la]); if (c[0][0] !== c[c.length - 1][0] || c[0][1] !== c[c.length - 1][1]) c.push(c[0]);
      _odjelIzvjestajGj({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [c] } }, naziv, 'izabrano na karti'); }, '📊 Dodirni odsjek za izvještaj');
  }
  root.addEventListener('usf-opcine', () => { if (D) osvjezi(); });
  root.USFSuma = { osvjezi, opcina, godina, sveGodine, naPlohu, ploha, izaberi, ugasi, dno };
  el('sumarstvo-panel')?.addEventListener('click', () => setTimeout(dno, 0));
})(typeof window !== 'undefined' ? window : globalThis);

// Preklapanje požara s odjelima (static/js/pozari-odjeli.js)
const assert = require('assert'), fs = require('fs'), path = require('path'), O = require('../../static/js/pozari-odjeli.js');
const R = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
// oznaka: atributi, tabela u opisu, naziv
assert.deepStrictEqual(O.oznaka({ ODJEL: '9.000000000000000', ODSJEK: 'a', Gaz_klasa_: '1102' }), { odjel: '9', odsjek: 'a', klasa: '1102' });
assert.deepStrictEqual(O.oznaka({ stroke: '#ff0000' }, '<table><tr><td>Gj</td><td>0</td></tr>\n<tr><td>Odjel</td><td>66</td></tr><tr><td>Odsjek</td><td>b</td></tr><tr><td>Gazdinskak</td><td>4108</td></tr></table>', '66'), { odjel: '66', odsjek: 'b', klasa: '4108' });
assert.strictEqual(O.oznaka({}, '', 'Odjel 12 a').odjel, '12'); assert.strictEqual(O.oznaka({ Gaz_klasa_: '?' }, '', '').klasa, ''); assert.strictEqual(O.ime({ odjel: '', odsjek: '' }), 'bez broja');

const kv = (y, x, h, w = h) => [[y, x], [y, x + w], [y + h, x + w], [y + h, x]], pol = (r, z = {}) => ({ odjel: '', odsjek: '', klasa: '', ...z, pr: [r], bb: O.obuhvat([r]), ha: O.haPrstena(r) });
// dupli poligon: ostaje jedan, s oznakom
const A = kv(44.8, 16, .01), a1 = pol(A), a2 = pol(A.map(q => [q[0] + 1e-5, q[1]]), { odjel: '12', odsjek: 'a' }), B = pol(kv(44.8, 16.01, .01), { odjel: '12', odsjek: 'b' });
const J = O.jedinstveni([a1, a2, B]); assert.strictEqual(J.length, 2); assert.strictEqual(O.ime(J[0]), '12 a');
// požar preko oba odsjeka i van njih: 25 % u a, 50 % u b, 25 % van
const F = kv(44.802, 16.005, .004, .02), ha = O.haPrstena(F), d = O.podijeli([F], ha, O.obuhvat([F]), J);
assert.strictEqual(d.length, 2); assert(Math.abs(d[0].ha - ha * .5) < ha * .01 && O.ime(d[0].o) === '12 b' && Math.abs(d[1].ha - ha * .25) < ha * .01, JSON.stringify(d.map(x => x.ha / ha)));
// bez uklanjanja duplikata zbir i dalje ne prelazi požar; enklava pripada manjem
const e = pol(kv(44.804, 16.004, .002), { odjel: '13' }), d2 = O.podijeli([A], O.haPrstena(A), O.obuhvat([A]), [a1, a2, e]); assert(Math.abs(d2.reduce((s, x) => s + x.ha, 0) - O.haPrstena(A)) < .5); assert(Math.abs(d2.find(x => x.o === e).ha - e.ha) < .3);
// rupa u požaru se ne broji
const rupa = O.podijeli([A, kv(44.802, 16.002, .006)], 10, O.obuhvat([A]), [J[0], e]); assert(!rupa.some(x => x.o === e && x.ha > .05));
assert.deepStrictEqual(O.podijeli([F], ha, O.obuhvat([F]), [pol(kv(45, 16, .01))]), []);
// isti broj odjela daleko = druga jedinica
const g = O.poOdjelima([{ p: { g: 2022, opc: 'x' }, d }, { p: { g: 2026, opc: 'y' }, d: [{ o: pol(kv(44.5, 16.3, .01), { odjel: '12' }), ha: 1 }] }]); assert.strictEqual(g.length, 2); assert(g[0].ods.size === 2 && Math.abs(g[0].ha - ha * .75) < ha * .02);
for (const f of ['index.html', 'sw.js', 'android/copy-assets.sh']) assert(R(f).includes('static/js/pozari-odjeli.js'), f);
const H = R('index.html'); assert(H.indexOf('src="static/js/pozari-odjeli.js"') < H.indexOf('src="static/js/pozari-povrsine.js"')); assert(H.includes('USFPozari.sloj()'));
console.log('✓ požari × odjeli');

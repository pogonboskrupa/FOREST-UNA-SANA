'use strict';
// v5.0.5: online podloge (satelit) — bez sivih rubova pri pomjeranju
const assert = require('assert'), fs = require('fs');
const H = fs.readFileSync(__dirname + '/../../index.html', 'utf8');
const F = H.slice(H.indexOf('function makeCachedTileLayer('), H.indexOf('const CachedTopo = makeCachedTileLayer()'));
assert(/_getTiledPixelBounds\(center\)/.test(F) && /L\.GridLayer\.prototype\._getTiledPixelBounds\.call\(this, center\)/.test(F), 'učitavanje unaprijed (pad)');
assert(/contains\('lite'\) \? 0\.5 : 1/.test(F), 'štedljivi način: pola ruba');
// getTileUrl čita zoom iz _tileZoom — roditelj se traži uz privremeno postavljen nivo (inače je URL uvijek tekući nivo)
assert(/this\._tileZoom = pz; purl = this\.getTileUrl\(\{ x: px, y: py, z: pz \}\)/.test(F) && /finally \{ this\._tileZoom = stariZ; \}/.test(F), 'URL roditelja');
// privremena pločica: prije prave, done() samo jednom, bez označavanja kao prazne
assert(/const kraj = \(e, i\) => \{ if \(!zavrseno\)/.test(F) && !/\bdone\(null, img\)/.test(F.replace(/const kraj[^\n]*\n/, '')), 'done() samo kroz kraj()');
assert(/if \(privremeno && img\._real\) return true/.test(F) && /img\._real = true;/.test(F) && /if \(!privremeno\) img\._empty = true/.test(F));
assert(/setTimeout\(\(\) => \{ if \(!img\._real\) parentFallback\(true\); \}, 120\)/.test(F) && /clearTimeout\(ph\)/.test(F));
const sloj = H.match(/const TL = \{[\s\S]*?\n\};/)[0];
assert((sloj.match(/updateWhenIdle:false,updateInterval:100,pad:1/g) || []).length === 4 && !/updateWhenIdle:true/.test(sloj), 'sve 4 podloge učitavaju i tokom povlačenja');
assert(/function _mapPozadina\(name\)/.test(H) && /#26332b/.test(H) && /_mapPozadina\(_currentBaseName\);/.test(H) && /_currentBaseName = null; _mapPozadina\(''\);/.test(H), 'tamna pozadina uz satelit, svijetla inače');
console.log('satelit pločice ok');

"""Provjera cetinari_usk.tif prema nezavisnim kartama: Copernicus LC100 2019 (tip šume, 100 m, Zenodo 3939050)
i stvarna rasprostranjenost smrče / jele 30 m (Bonannella i dr. 2022, Zenodo). Ispisuje slaganje po 100 m ćelijama."""
import json, os, sys, urllib.parse, urllib.request
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='3')
import numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from rasterio.transform import Affine
s = rasterio.open(sys.argv[1]); F = s.read(1).astype(np.float32); F[F == 255] = np.nan
K = 8; H, W = F.shape[0] // K, F.shape[1] // K
B = F.reshape(H, K, W, K).transpose(0, 2, 1, 3).reshape(H, W, -1); n = (~np.isnan(B)).sum(-1)
with np.errstate(all='ignore'): C = np.nanmean(B, -1)
ok = n >= 48; tr = s.transform * Affine.scale(K)
def rec(i):
    d = json.load(urllib.request.urlopen(f'https://zenodo.org/api/records/{i}', timeout=60)); print(i, d['metadata']['title'][:90], d['metadata'].get('license')); return d['files']
def citaj(u, alg):
    with rasterio.open('/vsicurl/' + u) as r, WarpedVRT(r, crs=s.crs, transform=tr, width=W, height=H, resampling=alg) as v: return v.read(1)
try:
    f = next(x for x in rec(3939050) if 'Forest-Type' in x['key']); T = citaj(f"https://zenodo.org/records/3939050/files/{f['key']}?download=1", Resampling.nearest)
    print('LC100 tip:', {int(k): (int(((T == k) & ok).sum()), round(float(np.nanmean(C[(T == k) & ok])), 1)) for k in np.unique(T[ok])}, '(1 četinari, 4 lišćari, 5 mješovito) → broj, naš Ø %')
    a, b = ok & (T == 1), ok & (T == 4); print('slaganje: četinari ≥50 %%: %.1f %%, lišćari <50 %%: %.1f %%' % (100 * (C[a] >= 50).mean(), 100 * (C[b] < 50).mean()))
except Exception as e: print('LC100 GRESKA', repr(e))
P = []
for q in ('picea abies realized distribution 30m Europe', 'abies alba realized distribution 30m Europe', 'pinus nigra realized distribution 30m Europe', 'pinus sylvestris realized distribution 30m Europe'):
    try:
        h = json.load(urllib.request.urlopen('https://zenodo.org/api/records?size=5&q=' + urllib.parse.quote(q), timeout=60))['hits']['hits']
        g = [(d['id'], x['key']) for d in h if q.split()[0] in d['metadata']['title'].lower() for x in d['files'] if x['key'].endswith('.tif') and '_p_' in x['key'] and '2018' in x['key']]
        print(q, g[:3]);
        if g: P.append(citaj(f'https://zenodo.org/records/{g[0][0]}/files/{g[0][1]}?download=1', Resampling.average).astype(np.float32))
    except Exception as e: print(q, 'GRESKA', repr(e))
if P:
    S = np.max(P, 0); print('korelacija s max vjerovatnoćom četinarskih vrsta: %.2f' % np.corrcoef(C[ok], S[ok])[0, 1])
    print('Ø vjerovatnoća po našem udjelu:', [(a, round(float(S[ok & (C >= a) & (C < a + 20)].mean()), 1)) for a in range(0, 100, 20)])

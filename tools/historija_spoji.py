"""Korak 2 za historija_priprema.py: godišnji .npy → historija_usk.tif (~55 m, NDMI i NDVI po godini, samo šuma), trend_usk.tif (~27 m) i JSON.

Poređenje je uvijek prema medijanu ISTOG tipa šume u istoj godini (lišćari / mješovito / četinari iz cetinari_usk.tif):
sušna godina, atmosfera i promjena obrade snimaka pogode cijeli kanton jednako, pa se tako ponište.
"""
import glob
import json
import os

import numpy as np
import rasterio
from rasterio.transform import Affine

from visina_priprema import pisi_cog


def umanji(a, k):
    h, w = a.shape
    b = a.reshape(h // k, k, w // k, k).transpose(0, 2, 1, 3).reshape(h // k, w // k, k * k)
    with np.errstate(all='ignore'):
        return np.nanmean(b, -1), (~np.isnan(b)).mean(-1)


def main(visina, cetinari, dirg, izl_h, izl_t, izl_j):
    with rasterio.open(visina) as s:
        V, tr = s.read(1).astype(np.float32), s.transform
    C = rasterio.open(cetinari).read(1).astype(np.float32)
    usk = umanji(np.where(V == 255, np.nan, 1.0), 2)[1] > 0
    V[V == 255] = np.nan; C[C == 255] = np.nan
    v, c = umanji(V, 2)[0], umanji(C, 2)[0]
    god = [os.path.basename(p)[:4] for p in sorted(glob.glob(dirg + '/*.npy'))]
    M = np.stack([np.load(f'{dirg}/{g}.npy').astype(np.float32) for g in god])  # god, (NDVI, NDMI), H, W
    # šuma danas (krošnja ≥ 5 m) ili šuma na početku niza (posječeno poslije ne smije ispasti iz prikaza)
    with np.errstate(all='ignore'):
        poc = np.nanmedian(M[:3], 0)
    f = usk & ((v >= 5) | ((poc[0] >= 0.86) & (poc[1] >= 0.30)))
    tip = np.where(np.isnan(c), 3, np.digitize(np.nan_to_num(c), [30, 70])); jez = f & (v >= 8)
    ref = np.array([[[np.nanmedian(M[g, b][jez & (tip == t)]) for t in (0, 1, 2)] + [np.nanmedian(M[g, b][jez])] for b in (0, 1)] for g in range(len(god))])
    A = M[:, 1] - ref[:, 1][:, tip]  # odstupanje NDMI od svog tipa
    with np.errstate(all='ignore'):
        kraj = np.nanmean(A[-2:], 0); skok = np.abs(A[-1] - A[-2]) > 0.1
        kraj[skok] = A[-1][skok]  # svježa sječa ili oporavak poslije jednogodišnjeg pada: važi zadnje ljeto (isto kao ocjena() u historija.js)
        D = kraj - np.nanmedian(A[:3], 0)
    ok = f & np.isfinite(D)
    d = D[ok]; print('godine', god, 'šuma %.1f %% USK' % (100 * f.sum() / usk.sum()), 'promjena percentili', np.percentile(d, [1, 5, 25, 50, 75, 95, 99]).round(3))
    ha = (38.2185 * np.cos(np.radians(44.75))) ** 2 / 1e4
    for a, b in ((-9, -.15), (-.15, -.07), (-.07, -.035), (-.035, .035), (.035, .1), (.1, 9)):
        print('  %6.3f … %6.3f: %.0f ha (%.1f %%)' % (a, b, ((d >= a) & (d < b)).sum() * ha, 100 * ((d >= a) & (d < b)).mean()))
    T = np.full(D.shape, 255, np.uint8); T[ok] = np.clip(np.round((D[ok] + 0.5) * 200), 0, 200)
    pisi_cog(izl_t, T, 'EPSG:3857', tr * Affine.scale(2))
    sl = []
    for b in (1, 0):
        for g in range(len(god)):
            m, u = umanji(np.where(f, M[g, b], np.nan), 2); q = np.full(m.shape, 255, np.uint8); k = u >= 0.5
            q[k] = np.clip(np.round((m[k] + 0.3) * 50), 0, 65); sl.append(q)
    p = dict(driver='GTiff', width=sl[0].shape[1], height=sl[0].shape[0], count=len(sl), dtype='uint8', crs='EPSG:3857', transform=tr * Affine.scale(4), nodata=255,
             compress='DEFLATE', zlevel=9, tiled=True, blockxsize=128, blockysize=128, interleave='band')
    with rasterio.open(izl_h, 'w', **p) as o:
        o.write(np.stack(sl))
    json.dump({'godine': [int(g) for g in god], 'tipovi': ['liscari', 'mjesovito', 'cetinari', 'sve'], 'ndmi': ref[:, 1].round(4).tolist(), 'ndvi': ref[:, 0].round(4).tolist(),
               'izvor': 'Copernicus Sentinel-2 L2A, medijan 20.6.–5.9.'}, open(izl_j, 'w'), ensure_ascii=False)
    print('MB', [round(os.path.getsize(x) / 1e6, 2) for x in (izl_h, izl_t)])

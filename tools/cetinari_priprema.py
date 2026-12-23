"""Udio četinara (0–100 %) za Unsko-sanski kanton iz ZIMSKOG Sentinel-2 NDVI-ja.

Četinari zimi zadrže iglice (visok NDVI), listopadna šuma je bez lišća (nizak NDVI). Medijan NDVI-ja bez
oblaka, sjene i snijega (SCL), 15.11.–10.3., pa linearno između dvije krajnje vrijednosti (KRAJ_L, KRAJ_C) izvedene
iz histograma šume. Računa se samo gdje je krošnja ≥ 5 m (visina_usk.tif) — inače bi zelene livade bile „četinari”.
Izvor scena: Copernicus Sentinel-2 L2A, https://registry.opendata.aws/sentinel-2-l2a-cogs/ (bez ključa).

Upotreba: cetinari_priprema.py scene.json visina_usk.tif izlaz.tif [ndvi.npy]
Izlaz: UInt8 COG, ista mreža kao visina_usk.tif: 0–100 % u koracima 5, 255 = nema šume / podatka.
"""
import datetime as dt
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='2',
                  GDAL_HTTP_MULTIPLEX='YES', GDAL_CACHEMAX='256')
import rasterio  # noqa: E402
from rasterio.enums import Resampling  # noqa: E402
from rasterio.vrt import WarpedVRT  # noqa: E402
from rasterio.windows import Window  # noqa: E402

BAZA = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
PO_PLOCICI = 14
KRAJ_L, KRAJ_C = 0.60, 0.80  # histogram šume USK: vrh lišćara ~0,53, vrh četinara ~0,80, prelom ~0,70 (= 50 %)
BLOK = 2048


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from visina_priprema import pisi_cog  # noqa: E402


def izbor(put):
    """Najčistije zimske scene po MGRS pločici: malo oblaka i snijega, bez rubnih komada."""
    po = {}
    for p, m in json.load(open(put)):
        q = m['properties']; d = dt.date.fromisoformat(q['datetime'][:10])
        if not ((d.month == 11 and d.day >= 15) or d.month in (12, 1, 2) or (d.month == 3 and d.day <= 10)):
            continue
        if q.get('s2:nodata_pixel_percentage', 0) > 60:
            continue
        lose = q['eo:cloud_cover'] + q.get('s2:snow_ice_percentage', 0) + q.get('s2:cloud_shadow_percentage', 0) + 0.3 * q.get('s2:nodata_pixel_percentage', 0)
        pb = float(q.get('s2:processing_baseline') or 0)
        ofs = 1000 if pb >= 4 and not q.get('earthsearch:boa_offset_applied') else 0
        po.setdefault(q['mgrs:grid_square'], {}).setdefault(d, []).append((lose, p, ofs))
    out = []
    for t, dani in sorted(po.items()):
        naj = sorted(min(v) + (str(d),) for d, v in dani.items())[:PO_PLOCICI]
        print(t, [(x[3], round(x[0], 1), x[2]) for x in naj]); out += [x[1:] for x in naj]
    return out


def jedan(a):
    p, ofs, dan, crs, tr, W, H, x, y, w, h = a

    def c(b, alg):
        with rasterio.open(BAZA + p + b + '.tif') as s, WarpedVRT(s, crs=crs, transform=tr, width=W, height=H, resampling=alg, nodata=0) as v:
            return v.read(1, window=Window(x, y, w, h))
    try:
        scl = c('SCL', Resampling.nearest)
        ok = np.isin(scl, (4, 5, 7))  # vegetacija, golo, neklasifikovano; tamno/sjena (2, 3) i snijeg (11) van
        if ok.mean() < 0.01:
            return None
        r, n = (np.clip(c(b, Resampling.bilinear).astype(np.float32) - ofs, 1, None) for b in ('B04', 'B08'))
        v = (n - r) / (n + r); v[~ok | (n < 100)] = np.nan  # vrlo tamno (sjena padine) ⇒ nepouzdan odnos
        return v.astype(np.float16)
    except Exception as e:  # noqa: BLE001
        print('  preskačem', p, str(e)[:90]); return None


def main(scene, visina, izlaz, medj=None):
    with rasterio.open(visina) as s:
        V, crs, tr = s.read(1), s.crs, s.transform
    H, W = V.shape; sc = izbor(scene); t0 = time.time()
    M, N = np.full((H, W), np.nan, np.float32), np.zeros((H, W), np.uint8)
    with ProcessPoolExecutor(int(os.environ.get('RADNIKA', 16))) as ex:
        for y in range(0, H, BLOK):
            for x in range(0, W, BLOK):
                w, h = min(BLOK, W - x), min(BLOK, H - y)
                if not ((V[y:y + h, x:x + w] >= 5) & (V[y:y + h, x:x + w] != 255)).any():
                    continue
                st = [r for r in ex.map(jedan, [(*q, crs, tr, W, H, x, y, w, h) for q in sc]) if r is not None]
                if not st:
                    continue
                st = np.stack(st)
                with np.errstate(all='ignore'):
                    M[y:y + h, x:x + w] = np.nanmedian(st, 0)
                N[y:y + h, x:x + w] = (~np.isnan(st)).sum(0)
                print('BLOK', x, y, len(st), '%.0f s' % (time.time() - t0), flush=True)
    if medj:
        np.savez(medj, M=M, N=N)
    zapisi(M, N, V, crs, tr, izlaz)


def zapisi(M, N, V, crs, tr, izlaz):
    H, W = V.shape
    suma = (V != 255) & (V >= 5); ok = suma & (N >= 2)
    print('šuma s NDVI-jem: %.2f %%' % (100 * ok.sum() / suma.sum()), 'medijan broja snimaka', np.median(N[suma]))
    print('histogram NDVI', np.histogram(M[ok], np.arange(0, 1.01, 0.05))[0].tolist())
    f = np.clip((M - KRAJ_L) / (KRAJ_C - KRAJ_L), 0, 1)
    F = np.full((H, W), 255, np.uint8); F[ok] = (np.round(f[ok] * 20) * 5).astype(np.uint8)
    pisi_cog(izlaz, F, crs, tr)
    print('Ø udio četinara u šumi %.1f %%' % F[ok].mean())


if __name__ == '__main__':
    main(*sys.argv[1:5])

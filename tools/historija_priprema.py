"""Ljetni NDVI i NDMI šume po godinama (2017–2026) za USK — iz otvorene Sentinel-2 L2A arhive (AWS sentinel-cogs, bez ključa).

Korak 1 (po godini): historija_priprema.py godina scene.json visina_usk.tif 2024 izlaz_dir
  medijan najčistijih scena 20.6.–5.9. (SCL 4, 5, 7) na mreži zooma 12 (38,2 m mercator ≈ 27 m), izravnatoj s visina_usk.tif
Korak 2: historija_priprema.py spoji visina_usk.tif cetinari_usk.tif izlaz_dir historija_usk.tif trend_usk.tif historija_usk.json
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='2', GDAL_CACHEMAX='200')
import rasterio  # noqa: E402
from rasterio.enums import Resampling  # noqa: E402
from rasterio.transform import Affine  # noqa: E402
from rasterio.vrt import WarpedVRT  # noqa: E402
from rasterio.warp import transform_bounds  # noqa: E402
from rasterio.windows import Window, from_bounds  # noqa: E402

BAZA = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
PO_PLOCICI = 6


def izbor(put, god):
    po = {}
    for p, m in json.load(open(put)):
        q = m['properties']; d = q['datetime'][:10]
        if d[:4] != god or q.get('s2:nodata_pixel_percentage', 0) > 60 or q['eo:cloud_cover'] > 40:
            continue
        pb = float(q.get('s2:processing_baseline') or 0)
        ofs = 1000 if pb >= 4 and not q.get('earthsearch:boa_offset_applied') else 0
        lose = q['eo:cloud_cover'] + q.get('s2:cloud_shadow_percentage', 0) + 0.3 * q.get('s2:nodata_pixel_percentage', 0)
        po.setdefault(p.split('/')[3], {}).setdefault(d, []).append((lose, p, ofs))
    out = []
    for t, dani in sorted(po.items()):
        naj = sorted(min(v) + (d,) for d, v in dani.items())[:PO_PLOCICI]
        print(god, t, [(x[3][5:], round(x[0], 1)) for x in naj]); out += [x[1:3] for x in naj]
    return out


def jedan(a):
    p, ofs, tr, W, H = a
    try:
        with rasterio.open(BAZA + p + 'SCL.tif') as s:
            b = transform_bounds(s.crs, 'EPSG:3857', *s.bounds)
        w = from_bounds(*b, transform=tr); x0, y0 = max(0, int(w.col_off)), max(0, int(w.row_off))
        x1, y1 = min(W, int(w.col_off + w.width) + 1), min(H, int(w.row_off + w.height) + 1)

        def c(k, alg):
            with rasterio.open(BAZA + p + k + '.tif') as s, WarpedVRT(s, crs='EPSG:3857', transform=tr, width=W, height=H, resampling=alg, nodata=0) as v:
                return v.read(1, window=Window(x0, y0, x1 - x0, y1 - y0))
        ok = np.isin(c('SCL', Resampling.nearest), (4, 5, 7))
        r, n, m = (np.clip(c(k, Resampling.bilinear).astype(np.float32) - ofs, 1, None) for k in ('B04', 'B08', 'B11'))
        ok &= n > 200
        v, q = (n - r) / (n + r), (n - m) / (n + m); v[~ok] = np.nan; q[~ok] = np.nan
        return x0, y0, v.astype(np.float16), q.astype(np.float16)
    except Exception as e:  # noqa: BLE001
        print('  preskačem', p, str(e)[:100]); return None


def godina(scene, visina, god, izl):
    with rasterio.open(visina) as s:
        tr, W, H = s.transform * Affine.scale(2), s.width // 2, s.height // 2
    sc = izbor(scene, god)
    with ProcessPoolExecutor(int(os.environ.get('RADNIKA', 8))) as ex:
        R = [r for r in ex.map(jedan, [(*q, tr, W, H) for q in sc]) if r]
    M = np.full((2, H, W), np.nan, np.float32)
    for y in range(0, H, 256):
        st = [[], []]
        for x0, y0, v, q in R:
            a, b = max(y, y0), min(y + 256, y0 + v.shape[0])
            if a >= b:
                continue
            for k, z in enumerate((v, q)):
                t = np.full((min(256, H - y), W), np.nan, np.float32); t[a - y:b - y, x0:x0 + v.shape[1]] = z[a - y0:b - y0]; st[k].append(t)
        for k in (0, 1):
            if st[k]:
                with np.errstate(all='ignore'):
                    M[k, y:y + 256] = np.nanmedian(np.stack(st[k]), 0)
    np.save(os.path.join(izl, god + '.npy'), M.astype(np.float16)); print(god, 'scena', len(R), 'pokriveno %.1f %%' % (100 * np.isfinite(M[0]).mean()))


if __name__ == '__main__':
    if sys.argv[1] == 'godina':
        godina(*sys.argv[2:6])
    else:
        import historija_spoji
        historija_spoji.main(*sys.argv[2:])

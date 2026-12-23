"""Visina krošnje za Unsko-sanski kanton (granica static/data/usk_granica.geojson).

Izvor: Meta CHMv2 (DINOv3), izvedeni proizvod 10 m, 95. percentil modela od ~1 m
(s3://dataforgood-fb-data/forests/v2/global/dinov3_global_chm_v2_ml3_10m_p95). Procjena
modela iz satelitskih snimaka, NE mjerenje.

Izlaz: static/data/visina_usk.tif — UInt8 COG blokovi 256, EPSG:3857, mreža zooma 13
(19,1 m mercator, ~13,7 m na terenu): visina u metrima, 0 = bez drveća, 255 = van USK / nema podatka.
"""
import json
import sys

import numpy as np
import rasterio
from concurrent.futures import ThreadPoolExecutor
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.io import MemoryFile
from rasterio.shutil import copy
from rasterio.transform import from_origin
from rasterio.warp import transform_geom
from rasterio.windows import Window

BAZA = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3_10m_p95/chm/'
PLOCICE = ['1202321', '1202330', '1202303', '1202312']  # quadkey z7 koji pokrivaju USK
RES10 = 9.554628535647032
O = 20037508.342789244


def mreza(granica):
    """Prozor USK na pikselima zooma 14 (10 m), poravnat na blok 512 → (x0, y0, W, H) i geometrija u 3857."""
    f = json.load(open(granica))['features'][0]['geometry']
    g = transform_geom('EPSG:4326', 'EPSG:3857', f)
    p = [q for r in ([r for d in g['coordinates'] for r in d] if g['type'] == 'MultiPolygon' else g['coordinates']) for q in r]
    x, y = [q[0] for q in p], [q[1] for q in p]
    x0, x1 = (int((v + O) // (RES10 * 512)) * 512 for v in (min(x), max(x)))
    y0, y1 = (int((O - v) // (RES10 * 512)) * 512 for v in (max(y), min(y)))
    return x0, y0, x1 + 512 - x0, y1 + 512 - y0, g


def procitaj(x0, y0, W, H):
    a = np.full((H, W), 255, np.uint8)
    for q in PLOCICE:
        with rasterio.open(BAZA + q + '.tif') as s:
            ox, oy = round((s.bounds.left + O) / RES10), round((O - s.bounds.top) / RES10)
        # presjek prozora s kvadratom (kvadrat smije početi usred prozora)
        xa, xb, ya, yb = max(x0, ox), min(x0 + W, ox + 32768), max(y0, oy), min(y0 + H, oy + 32768)
        poslovi = [(x, y) for y in range(ya, yb, 1024) for x in range(xa, xb, 1024)]

        def jedan(p):
            x, y = p
            w, h = min(1024, xb - x), min(1024, yb - y)
            with rasterio.open(BAZA + q + '.tif') as s:
                a[y - y0:y - y0 + h, x - x0:x - x0 + w] = s.read(1, window=Window(x - ox, y - oy, w, h))
        with ThreadPoolExecutor(12) as ex:
            list(ex.map(jedan, poslovi))
    return a


def pisi_cog(izlaz, a, crs, t):
    """COG blokovi 256 + jedan umanjeni nivo 4× (sitni zoomovi u aplikaciji ne dekodiraju punu mrežu)."""
    p = dict(width=a.shape[1], height=a.shape[0], count=1, dtype='uint8', crs=crs, transform=t, nodata=255)
    with MemoryFile() as m:
        with m.open(driver='GTiff', tiled=True, **p) as o:
            o.write(a, 1); o.build_overviews([4], Resampling.average)
        with m.open() as s:
            copy(s, izlaz, driver='COG', compress='DEFLATE', level=9, blocksize=256, overviews='FORCE_USE_EXISTING')


def main(granica, izlaz):
    x0, y0, W, H, g = mreza(granica)
    a = procitaj(x0, y0, W, H)
    b = a.reshape(H // 2, 2, W // 2, 2).transpose(0, 2, 1, 3).reshape(H // 2, W // 2, 4).astype(np.float32)
    b[b == 255] = np.nan
    ima = (~np.isnan(b)).sum(-1)
    v = np.where(ima, np.nansum(b, -1) / np.maximum(ima, 1), 255)
    v = np.where((v != 255) & (v < 2), 0, np.round(v)).astype(np.uint8)
    t = from_origin(x0 * RES10 - O, O - y0 * RES10, RES10 * 2, RES10 * 2)
    van = geometry_mask([g], v.shape, t)
    print('u USK bez podatka: %.3f %%' % (100 * ((v == 255) & ~van).sum() / (~van).sum()))
    v[van] = 255
    d = v[(v != 255) & (v >= 5)]
    print('mreza', v.shape, 'suma >=5 m: %.1f %% USK' % (100 * d.size / (~van).sum()), 'percentili', np.percentile(d, [1, 10, 25, 50, 75, 90, 99, 100]))
    pisi_cog(izlaz, v, 'EPSG:3857', t)


if __name__ == '__main__':
    main(*sys.argv[1:3])

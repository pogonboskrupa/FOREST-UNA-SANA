"""Izloženost šume sušnom stresu, USK (~27 m): klimatski manjak vode (CWD, Stephenson 1990) u sušnoj vegetaciji.

Mjesečni bilans april–septembar (Thornthwaite–Mather): padavine i isparavanje iz klima_usk.tif (CHELSA, 1 km, bilinearno),
raspored po mjesecima iz prosjeka kantona; isparavanje ispravljeno za osunčanost padine (McCune i Keon 2002) i visinu unutar
1 km; zaliha vode u tlu po jedinici HWSD, umanjena na strmini i grebenu (stručna pretpostavka, vidi ZALIHA). „Sušna godina”:
padavine i isparavanje × odnos najsušnije desetine vegetacija prema prosjeku iz ERA5 1961–2025.
Izlaz (UInt8, z12, samo šuma, 255 = nema): susa_usk.tif i susab_usk.tif (2041–2070 SSP3-7.0), kod = manjak mm / 2,5;
susa_usk.json = zbir po općinama. Pad NDMI u ljetu 2022. se NE koristi: ne ponavlja se u sušnijoj 2025.
"""
import json
import sys

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject, transform_geom

sys.path.insert(0, 'tools')
from visina_priprema import pisi_cog  # noqa: E402

ZALIHA = {1: 100, 2: 140, 3: 120, 4: 180, 5: 40, 6: 60, 7: 130, 8: 100}  # mm dostupne vode; kalkokambisol na kršu je plići nego u HWSD
KOD, PRAG = 2.5, [125, 250, 375]  # mm po kodu; granice klasa (mm) = SUSA u static/js/sastojina.js


def manjak(P, E, Z):
    """P, E: [6, …] mm po mjesecu april–septembar, Z: zaliha (mm) → manjak PET − AET (mm); april počinje s punom zalihom"""
    s = Z.copy(); d = np.zeros_like(Z)
    for p, e in zip(P, E):
        r = p - e; n = np.where(r >= 0, np.minimum(Z, s + r), s * np.exp(np.minimum(0, r) / Z))
        d += np.where(r < 0, -r - (s - n), 0); s = n
    return d


def main(D, dem, izl):
    from scipy.ndimage import gaussian_filter, uniform_filter
    with rasterio.open(D + 'trend_usk.tif') as s:
        T, tr = s.read(1), s.transform
    H, W = T.shape; crs = 'EPSG:3857'

    def na(f, b=1, rs=Resampling.average, nd=255):
        o = np.full((H, W), nd, np.float32)
        with rasterio.open(D + f) as s:
            reproject(s.read(b).astype(np.float32), o, src_transform=s.transform, src_crs=s.crs, dst_transform=tr, dst_crs=crs, resampling=rs, src_nodata=s.nodata, dst_nodata=nd)
        return o
    vis, cet, tlo = na('visina_usk.tif'), na('cetinari_usk.tif'), na('tlo_usk.tif', rs=Resampling.nearest, nd=0)
    suma = (T != 255) & (vis >= 5) & (vis != 255)
    J, N = json.load(open(D + 'klima_usk.json')), json.load(open(D + 'klima_niz.json'))
    kp, ke = [], []
    for m in N['mjesta']:  # odnos sušne (10 % najsušnijih po bilansu) i prosječne vegetacije
        g = list(m['godine'].values()); g.sort(key=lambda x: x['vb']); s = g[:max(1, round(len(g) / 10))]
        kp.append(np.mean([x['pv'] for x in s]) / np.mean([x['pv'] for x in g])); ke.append(np.mean([x['pv'] - x['vb'] for x in s]) / np.mean([x['pv'] - x['vb'] for x in g]))
    kp, ke = float(np.mean(kp)), float(np.mean(ke)); print('sušna vegetacija: padavine ×', round(kp, 2), 'isparavanje ×', round(ke, 2))
    V = np.nan_to_num(np.load(dem)); Zg = gaussian_filter(V, 1); c = tr.a * np.cos(np.radians(44.75)); gy, gx = np.gradient(Zg, c)
    sl = np.arctan(np.hypot(gx, gy)); asp = np.arctan2(-gx, gy) % (2 * np.pi); L = np.radians(44.75)
    f = np.abs(np.pi - np.abs(asp - 5 * np.pi / 4))
    hl = lambda s, f: np.exp(-1.467 + 1.582 * np.cos(L) * np.cos(s) - 1.5 * np.cos(f) * np.sin(s) * np.sin(L) - .262 * np.sin(L) * np.sin(s) + .607 * np.sin(f) * np.sin(s))  # noqa: E731
    sunce = np.clip(1 + .65 * (hl(sl, f) / hl(0, 0) - 1), .6, 1.35)
    n1 = round(1000 / c); visak = V - uniform_filter(V, n1); sunce *= np.clip(1 - visak * .0003, .85, 1.15)
    greben = V - uniform_filter(V, 15)
    zal = np.vectorize(lambda k: ZALIHA.get(int(k), 100))(tlo).astype(np.float32) * np.interp(np.degrees(sl), [10, 40], [1, .5]) * np.interp(greben, [-30, 0, 30], [1.25, 1, .75])
    g = json.load(open(D + 'opcine_usk.geojson'))['features']; op = rasterize([(transform_geom('EPSG:4326', crs, q['geometry']), i + 1) for i, q in enumerate(g)], (H, W), transform=tr)
    lat = 2 * np.arctan(np.exp((tr.f + (np.arange(H) + .5) * tr.e) / 6378137)) - np.pi / 2; ha = np.repeat(((tr.a * np.cos(lat)) ** 2 / 1e4)[:, None], W, 1)
    R = []; nv = len(J['velicine']); iv = {k: i for i, k in enumerate(J['velicine'])}
    TT = []
    for st in range(len(J['stanja'])):
        b = lambda k: na('klima_usk.tif', st * nv + iv[k] + 1, Resampling.bilinear, np.nan)  # noqa: E731
        pv, vb, t = b('pv'), b('vb'), b('t') / 10; e = pv - vb; m = J['mjesecno'][st]; mp, me = np.array(m['p'][3:9]), np.array(m['isp'][3:9])
        r = manjak([pv * kp * q / mp.sum() for q in mp], [e * ke * sunce * q / me.sum() for q in me], zal); R.append(r); TT.append(t)
        x = r[suma & np.isfinite(r)]; print(J['stanja'][st], 'manjak mm', np.percentile(x, [2, 10, 25, 50, 75, 90, 98]).round())
    ok = suma & np.isfinite(R[0]); B = J['stanja'].index('2041-2070 ssp370')
    kod = lambda r: np.where(ok, np.clip(np.round(r / KOD / 4) * 4, 0, 252), 255).astype(np.uint8)  # noqa: E731  korak 10 mm
    K0, K1 = kod(R[0]), kod(R[B]); pisi_cog(izl + '/susa_usk.tif', K0, crs, tr); pisi_cog(izl + '/susab_usk.tif', K1, crs, tr)
    zb = lambda k, m: [round(float(ha[m & (k >= a / KOD) & (k < b / KOD)].sum())) for a, b in zip([0] + PRAG, PRAG + [1e9])]  # noqa: E731
    cetm = ok & (cet >= 50) & (cet <= 100); red = lambda m: {'sada': zb(K0, m), 'buduce': zb(K1, m), 'cet': zb(K0, m & cetm), 'cetB': zb(K1, m & cetm)}  # noqa: E731
    gr = float(np.percentile(TT[0][cetm], 95)); van = [round(float(ha[cetm & (t > gr)].sum() / ha[cetm].sum()), 3) for t in (TT[0], TT[B])]
    iste = [(d0, ok & (V >= d0) & (V < d0 + 200)) for d0 in range(600, 1200, 200)]; print('manjak ~ visina krošnje na istoj nadmorskoj visini', [(d0, round(float(np.corrcoef(R[0][m], vis[m])[0, 1]), 2)) for d0, m in iste])
    Q = {'prag': PRAG, 'kod': KOD, 'susna': {'p': round(kp, 2), 'isp': round(ke, 2)}, 'usk': red(ok), 'opcine': [{'ime': q['properties']['ime'], **red(ok & (op == i + 1))} for i, q in enumerate(g)], 'cetGranica': round(gr, 1), 'cetVan': van}
    json.dump(Q, open(izl + '/susa_usk.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(json.dumps(Q, ensure_ascii=False))


if __name__ == '__main__':
    main(*sys.argv[1:4])

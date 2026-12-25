"""Klima USK, 1 km: CHELSA v2.1 (Karger i dr. 2017) 1981–2010 i projekcije CMIP6 (prosjek 5 modela, SSP1-2.6 i SSP3-7.0).

Izlaz static/data/klima_usk.tif — Int16, EPSG:4326, 30": 5 stanja × 6 veličina (redom STANJA, VELICINE), množitelji u JSON-u:
  t    srednja godišnja temperatura (°C×10)      p    godišnje padavine (mm)
  tl   srednja temperatura juni–avgust (°C×10)   pv   padavine april–septembar (mm)
  vb   vodni bilans april–septembar: padavine − isparavanje (mm)
  gen  mogući broj generacija smrčinog potkornjaka ×100 (efektivne temperature > 8,3 °C, pojednostavljeno iz mjesečnih srednjaka)
Isparavanje: CHELSA Penman 1981–2010; za budućnost × odnos Hargreaves(buduće)/Hargreaves(sadašnje).
klima_usk.json: mjesečni prosjeci, raspon modela i prosjek kantona, a pod `opcine` isto za svaku općinu.
"""
import calendar
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='6', GDAL_HTTP_RETRY_DELAY='3', GDAL_HTTP_TIMEOUT='60', GDAL_HTTP_CONNECTTIMEOUT='20', GDAL_HTTP_LOW_SPEED_TIME='20', GDAL_HTTP_LOW_SPEED_LIMIT='1000', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')
import rasterio  # noqa: E402
from rasterio.features import geometry_mask  # noqa: E402
from rasterio.windows import from_bounds  # noqa: E402

B = '/vsicurl/https://os.zhdk.cloud.switch.ch/chelsav2/GLOBAL/climatologies/'
BB = (15.70, 44.225, 16.95, 45.2583333)
GCM = {'gfdl-esm4': 'r1i1p1f1', 'ipsl-cm6a-lr': 'r1i1p1f1', 'mpi-esm1-2-hr': 'r1i1p1f1', 'mri-esm2-0': 'r1i1p1f1', 'ukesm1-0-ll': 'r1i1p1f2'}
STANJA = [('1981-2010', None), ('2041-2070', 'ssp126'), ('2041-2070', 'ssp370'), ('2071-2100', 'ssp126'), ('2071-2100', 'ssp370')]
VEL = ['t', 'p', 'tl', 'pv', 'vb', 'gen']
DANI = np.array([calendar.monthrange(2023, m)[1] for m in range(1, 13)])[:, None, None]
meta = {}


def citaj(u):
    for i in range(5):
        try:
            with rasterio.open(B + u) as s:
                w = from_bounds(*BB, s.transform).round_offsets().round_lengths(); a = s.read(1, window=w).astype(np.float32)
                meta.setdefault('t', s.window_transform(w)); return a * s.scales[0] + s.offsets[0]
        except Exception as e:  # noqa: BLE001
            g = e; time.sleep(3 * (i + 1))
    raise RuntimeError(u + ' ' + str(g))


def put(v, m, per, ssp, gcm):
    if ssp is None:
        return f'1981-2010/{v}/CHELSA_{v}_{m:02d}_1981-2010_V.2.1.tif' if v != 'pet' else f'1981-2010/pet/CHELSA_pet_penman_{m:02d}_1981-2010_V.2.1.tif'
    return f"{per}/{gcm.upper()}/{ssp}/{v}/CHELSA_{gcm}_{GCM[gcm]}_w5e5_{ssp}_{v}_{m:02d}_{per.replace('-', '_')}_norm.tif"


def mjeseci(ex, v, per, ssp, gcm=None):
    return np.stack(list(ex.map(lambda m: citaj(put(v, m, per, ssp, gcm)), range(1, 13))))


def harg(t, mx, mn, lat):
    d = np.array([16, 45, 75, 105, 136, 166, 197, 228, 258, 289, 319, 350])[:, None, None]
    f = np.radians(lat)[None, :, None]; dr = 1 + .033 * np.cos(2 * np.pi * d / 365); de = .409 * np.sin(2 * np.pi * d / 365 - 1.39)
    ws = np.arccos(np.clip(-np.tan(f) * np.tan(de), -1, 1)); ra = 37.586 * dr * (ws * np.sin(f) * np.sin(de) + np.cos(f) * np.cos(de) * np.sin(ws))
    return np.maximum(0, .0023 * .408 * ra * (t + 17.8) * np.sqrt(np.maximum(0.1, mx - mn))) * DANI


def izvedi(t, p, pet):
    dd = (np.maximum(0, np.minimum(t, 38.9) - 8.3) * DANI)[3:9].sum(0)
    return np.stack([(t * DANI).sum(0) / 365, p.sum(0), t[5:8].mean(0), p[3:9].sum(0), (p - pet)[3:9].sum(0), np.maximum(0, (dd - 140) / 557)])


def main(granica, izl, izlj):
    # model kojem fali ijedna potrebna datoteka se izostavlja iz SVIH stanja, da poređenje scenarija ostane pošteno
    import re, urllib.request  # noqa: E401
    lose = {}
    for gcm in GCM:
        for per, ssp in STANJA[1:]:
            for v in ('tas', 'pr', 'tasmax', 'tasmin'):
                d = 'GLOBAL/climatologies/' + os.path.dirname(put(v, 1, per, ssp, gcm)) + '/'
                k = re.findall(r'<Key>([^<]+)</Key>', urllib.request.urlopen('https://os.zhdk.cloud.switch.ch/chelsav2/?prefix=' + d, timeout=60).read().decode())
                fali = [m for m in range(1, 13) if 'GLOBAL/climatologies/' + put(v, m, per, ssp, gcm) not in k]
                if fali:
                    lose[gcm] = 1; print('FALI', gcm, d, fali, 'ima npr.', k[:2], flush=True)
    for gcm in lose:
        GCM.pop(gcm)
    print('modeli', list(GCM), flush=True)
    with ThreadPoolExecutor(12) as ex:
        t0, p0, pet0, x0, n0 = (mjeseci(ex, v, '1981-2010', None) for v in ('tas', 'pr', 'pet', 'tasmax', 'tasmin'))
        tr = meta['t']; H, W = t0.shape[1:]; lat = tr.f + (np.arange(H) + .5) * tr.e
        print('mreža', H, W, tr, 'PET godišnje', pet0.sum(0).mean(), 'Hargreaves', harg(t0, x0, n0, lat).sum(0).mean())
        g = json.load(open(granica))['features'][0]['geometry']; usk = ~geometry_mask([g], (H, W), tr)
        h0 = harg(t0, x0, n0, lat); S = [izvedi(t0, p0, pet0)]
        # Po općinama: ćelija od 1 km ulazi ako joj je sredina u općini
        og = json.load(open(os.path.join(os.path.dirname(granica), 'opcine_usk.geojson')))['features']
        OM = {f['properties']['ime']: ~geometry_mask([f['geometry']], (H, W), tr) for f in og}
        def mjes(m, t, p, e):  # noqa: E306
            return {'t': [round(float(a[m].mean()), 1) for a in t], 'p': [round(float(a[m].mean())) for a in p], 'isp': [round(float(a[m].mean())) for a in e]}
        def ras(m, R):  # noqa: E306
            u = np.array([[q[m].mean() for q in x] for x in R]); return {v: [round(float(u[:, i].min()), 2), round(float(u[:, i].max()), 2)] for i, v in enumerate(VEL)}
        O = {k: {'mjesecno': [mjes(m, t0, p0, pet0)], 'raspon': [None], 'celija': int(m.sum())} for k, m in OM.items()}
        J = {'modeli': list(GCM), 'stanja': [f'{a} {b}' if b else a for a, b in STANJA], 'velicine': VEL, 'mjesecno': [{'t': [round(float(a[usk].mean()), 1) for a in t0], 'p': [round(float(a[usk].mean())) for a in p0], 'isp': [round(float(a[usk].mean())) for a in pet0]}], 'raspon': [None]}
        for per, ssp in STANJA[1:]:
            R, mt, mp, me = [], [], [], []
            for gcm in GCM:
                t, p, x, n = (mjeseci(ex, v, per, ssp, gcm) for v in ('tas', 'pr', 'tasmax', 'tasmin'))
                pet = pet0 * np.clip(harg(t, x, n, lat) / np.maximum(1, h0), .5, 2.5)
                R.append(izvedi(t, p, pet)); mt.append(t); mp.append(p); me.append(pet)
                print(per, ssp, gcm, [round(float(q[usk].mean()), 2) for q in R[-1]], flush=True)
            S.append(np.mean(R, 0)); us = np.array([[q[usk].mean() for q in r] for r in R])
            J['raspon'].append({v: [round(float(us[:, i].min()), 2), round(float(us[:, i].max()), 2)] for i, v in enumerate(VEL)})
            J['mjesecno'].append({'t': [round(float(a[usk].mean()), 1) for a in np.mean(mt, 0)], 'p': [round(float(a[usk].mean())) for a in np.mean(mp, 0)], 'isp': [round(float(a[usk].mean())) for a in np.mean(me, 0)]})
            for k, m in OM.items():
                O[k]['mjesecno'].append(mjes(m, np.mean(mt, 0), np.mean(mp, 0), np.mean(me, 0))); O[k]['raspon'].append(ras(m, R))
    for k, m in OM.items():
        O[k]['prosjek'] = [{v: round(float(s[i][m].mean()), 2) for i, v in enumerate(VEL)} for s in S]
    J['opcine'] = O
    J['prosjek'] = [{v: round(float(s[i][usk].mean()), 2) for i, v in enumerate(VEL)} for s in S]
    K = np.array([10, 1, 10, 1, 1, 100])[None, :, None, None]; J['mnozitelj'] = K.ravel().tolist()
    out = np.round(np.stack(S) * K).astype(np.int16).reshape(-1, H, W)
    with rasterio.open(izl, 'w', driver='GTiff', width=W, height=H, count=len(out), dtype='int16', crs='EPSG:4326', transform=tr, compress='DEFLATE', predictor=2, zlevel=9, interleave='band') as o:
        o.write(out)
    J['izvor'] = 'CHELSA v2.1 (1981–2010) i CMIP6 projekcije, prosjek ' + str(len(GCM)) + ' modela'; json.dump(J, open(izlj, 'w'), ensure_ascii=False)
    print(json.dumps(J, ensure_ascii=False)); print('bajta', os.path.getsize(izl))


if __name__ == '__main__':
    main(*sys.argv[1:4])

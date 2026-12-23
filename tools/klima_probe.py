"""Proba izvora klime: CHELSA v2.1 (1 km, sadašnja i buduća) i Open-Meteo arhiva (ERA5 niz)."""
import json, os, time, urllib.request
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR')
import rasterio
from rasterio.windows import from_bounds
Z = ['https://os.zhdk.cloud.switch.ch/chelsav2/GLOBAL/climatologies/', 'https://os.unil.cloud.switch.ch/chelsa02/chelsa/global/climatologies/', 'https://os.zhdk.cloud.switch.ch/envicloud/chelsa/chelsa_V2/GLOBAL/climatologies/']
P = ['1981-2010/bio/CHELSA_bio1_1981-2010_V.2.1.tif', '1981-2010/bio/CHELSA_bio12_1981-2010_V.2.1.tif', '1981-2010/pet/CHELSA_pet_penman_07_1981-2010_V.2.1.tif', '1981-2010/pr/CHELSA_pr_07_1981-2010_V.2.1.tif', '1981-2010/tas/CHELSA_tas_07_1981-2010_V.2.1.tif',
     '2041-2070/MPI-ESM1-2-HR/ssp370/bio/CHELSA_bio1_2041-2070_mpi-esm1-2-hr_ssp370_V.2.1.tif', '2041-2070/MPI-ESM1-2-HR/ssp370/pr/CHELSA_mpi-esm1-2-hr_r1i1p1f1_w5e5_ssp370_pr_07_2041_2070_norm.tif', '2041-2070/GFDL-ESM4/ssp126/bio/CHELSA_bio12_2041-2070_gfdl-esm4_ssp126_V.2.1.tif']
for z in Z:
    for p in P:
        t = time.time()
        try:
            with rasterio.open('/vsicurl/' + z + p) as s:
                a = s.read(1, window=from_bounds(16.1, 44.7, 16.3, 44.8, s.transform)); print('OK', z.split('/')[2], p, s.shape, s.dtypes, s.scales, s.offsets, a[:2, :4].tolist(), s.block_shapes[0], '%.1f s' % (time.time() - t))
        except Exception as e: print('NE', z.split('/')[2], p, str(e)[:110])
for m in ('era5_land', 'era5'):
    u = f'https://archive-api.open-meteo.com/v1/archive?latitude=44.8,44.55&longitude=16.2,16.75&start_date=1950-01-01&end_date=1952-12-31&daily=temperature_2m_mean,temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration&models={m}&timezone=Europe%2FSarajevo'
    try:
        j = json.load(urllib.request.urlopen(u, timeout=60)); d = j[0]['daily']; print('OM', m, len(j), len(d['time']), {k: d[k][200] for k in d}, j[0]['elevation'])
    except Exception as e: print('OM', m, 'NE', e, getattr(e, 'read', lambda: b'')()[:200])

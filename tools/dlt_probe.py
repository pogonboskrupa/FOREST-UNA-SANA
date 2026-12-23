"""Proba: koji servisi daju Copernicus HRL Dominant Leaf Type (10 m) bez prijave i šta vraćaju nad USK-om."""
import json, urllib.request, urllib.parse
def g(u, n=None):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60)
    return r.read() if n is None else r.read(n)
for h in ('image.discomap.eea.europa.eu', 'copernicus.discomap.eea.europa.eu'):
    try:
        d = json.loads(g(f'https://{h}/arcgis/rest/services/GioLandPublic?f=json'))
        print(h, [s['name'] + ':' + s['type'] for s in d['services'] if any(k in s['name'].lower() for k in ('leaf', 'dlt', 'forest', 'tree', 'tcd'))])
    except Exception as e: print(h, 'GRESKA', e)
    b = f'https://{h}/arcgis/rest/services/GioLandPublic/HRL_DominantLeafType2018/ImageServer'
    try:
        d = json.loads(g(b + '?f=json')); print({k: d.get(k) for k in ('pixelSizeX', 'pixelType', 'maxImageWidth', 'maxImageHeight', 'copyrightText', 'extent', 'capabilities')})
        q = dict(bbox='16.2,44.7,16.3,44.77', bboxSR=4326, imageSR=3857, size='800,800', format='tiff', pixelType='U8', interpolation='RSP_NearestNeighbor', f='image', renderingRule='{"rasterFunction":"None"}')
        t = g(b + '/exportImage?' + urllib.parse.urlencode(q)); print('BAJTA', len(t), t[:60])
        import io, numpy as np, rasterio
        with rasterio.open(io.BytesIO(t)) as s: a = s.read(); print(s.shape, s.crs, s.bounds, dict(zip(*[x.tolist() for x in np.unique(a[0], return_counts=True)])))
    except Exception as e: print(h, 'GRESKA', repr(e))

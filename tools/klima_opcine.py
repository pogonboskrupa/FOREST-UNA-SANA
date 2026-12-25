"""Prosjek klime po općinama iz gotove karte klima_usk.tif → `opcine` u klima_usk.json (bez preuzimanja; mjesečni niz po općinama daje klima_priprema.py)."""
import json
import sys

import numpy as np
import rasterio
from rasterio.features import geometry_mask


def main(tif, js, opcine):
    J = json.load(open(js)); M = J['mnozitelj']; V = J['velicine']; n = len(V)
    with rasterio.open(tif) as s:
        a = s.read(); tr = s.transform; sh = s.shape
    O = J.setdefault('opcine', {})
    for f in json.load(open(opcine))['features']:
        m = ~geometry_mask([f['geometry']], sh, tr)
        O.setdefault(f['properties']['ime'], {}).update(celija=int(m.sum()), prosjek=[{v: round(float(a[k * n + i][m].mean()) / M[i], 2) for i, v in enumerate(V)} for k in range(len(J['stanja']))])
    json.dump(J, open(js, 'w'), ensure_ascii=False)
    c = sum(o['celija'] for o in O.values())
    print([(v, round(sum(o['celija'] * o['prosjek'][0][v] for o in O.values()) / c, 2), J['prosjek'][0][v]) for v in V]); print({k: (o['celija'], o['prosjek'][0]) for k, o in O.items()})


if __name__ == '__main__':
    main(*sys.argv[1:4])

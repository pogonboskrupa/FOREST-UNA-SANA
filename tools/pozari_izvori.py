"""Izvori za opožarene površine USK: NASA FIRMS arhiva po državi (MODIS 2000–, VIIRS 2012–, javno, bez ključa) i granice požara EFFIS.
→ paketi/pozari/firms.csv (la, lo, datum, vrijeme UTC, izvor M/S/J, pouzdanost, FRP, tip) i paketi/pozari/effis.geojson"""
import csv
import datetime as dt
import io
import json
import sys
import time
import urllib.parse
import urllib.request

BB = (15.65, 44.20, 17.0, 45.30)


def g(u, t=120):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=t).read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            print(u[-90:], e, flush=True)
        except Exception as e:  # noqa: BLE001
            print(u[-90:], e, flush=True)
        time.sleep(5 * (i + 1))
    return None


def main(izl):
    red = []
    for s, k, od in (('modis', 'M', 2000), ('viirs-snpp', 'S', 2012), ('viirs-jpss1', 'J', 2018), ('viirs-jpss2', 'K', 2023)):
        for y in range(od, dt.date.today().year + 1):
            for drz in ('Bosnia_and_Herzegovina', 'Croatia'):  # granični požari
                b = g(f'https://firms.modaps.eosdis.nasa.gov/data/country/{s}/{y}/{s}_{y}_{drz}.csv')
                if not b:
                    continue
                l = [r for r in csv.DictReader(io.StringIO(b.decode())) if BB[1] <= float(r['latitude']) <= BB[3] and BB[0] <= float(r['longitude']) <= BB[2]]
                red += [(r['latitude'], r['longitude'], r['acq_date'], r['acq_time'], k, r['confidence'], r['frp'], r.get('type', '')) for r in l]
                print(s, y, drz, len(l), flush=True)
    red.sort(key=lambda r: (r[2], r[3]))
    with open(izl + '/firms.csv', 'w') as f:
        f.write('la,lo,datum,utc,izvor,pouz,frp,tip\n' + ''.join(','.join(r) + '\n' for r in red))
    W = 'https://maps.effis.emergency.copernicus.eu/effis?'
    F = []
    for sloj in ('ms:modis.ba.poly', 'ms:effis.nrt.ba.poly'):
        for ver, bb, fmt in (('1.1.0', f'{BB[1]},{BB[0]},{BB[3]},{BB[2]},urn:ogc:def:crs:EPSG::4326', 'geojson'), ('1.1.0', f'{BB[0]},{BB[1]},{BB[2]},{BB[3]}', 'geojson'), ('1.1.0', f'{BB[0]},{BB[1]},{BB[2]},{BB[3]}', '')):
            u = W + urllib.parse.urlencode({'service': 'WFS', 'request': 'GetFeature', 'version': ver, 'typename': sloj, 'bbox': bb, 'srsname': 'EPSG:4326', **({'outputformat': fmt} if fmt else {})}); b = g(u)
            print(sloj, ver, bb[:30], fmt, b and len(b), b and b[:300], flush=True)
            if b and b.lstrip()[:1] == b'{':
                j = json.loads(b)
                if j.get('features'):
                    for f in j['features']: f['properties']['_sloj'] = sloj
                    F += j['features']; break
            elif b and b'gml' in b[:3000] and b'posList' in b:
                open(izl + '/effis_' + sloj.split(':')[1] + '.gml', 'wb').write(b)
    json.dump({'type': 'FeatureCollection', 'features': F}, open(izl + '/effis.geojson', 'w'), ensure_ascii=False); print('EFFIS', len(F), [f['properties'] for f in F[:2]])


if __name__ == '__main__':
    main(sys.argv[1])

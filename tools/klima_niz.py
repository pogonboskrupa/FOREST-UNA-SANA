"""Klima USK po godinama 1961–2025: ERA5 preko Open-Meteo arhive (dnevno) za osam mjesta (po jedno u općini) → static/data/klima_niz.json.

Open-Meteo broji duge zahtjeve kao više poziva (minutni/satni limit), pa se čita po 5 godina i na 429 čeka.
"""
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request

MJESTA = [('Cazin', 44.967, 15.943), ('Bihać', 44.817, 15.870), ('Bosanski Petrovac', 44.553, 16.369),
          ('Bosanska Krupa', 44.882, 16.151), ('Bužim', 45.053, 16.033), ('Ključ', 44.533, 16.776), ('Sanski Most', 44.765, 16.666), ('Velika Kladuša', 45.185, 15.806)]
V = ['temperature_2m_mean', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'et0_fao_evapotranspiration']


def dohvati(la, lo, a, b):
    u = f'https://archive-api.open-meteo.com/v1/archive?latitude={la}&longitude={lo}&start_date={a}-01-01&end_date={b}-12-31&daily={",".join(V)}&models=era5&timezone=Europe%2FSarajevo'
    for i in range(60):
        try:
            return json.load(urllib.request.urlopen(u, timeout=90))['daily']
        except urllib.error.HTTPError as e:
            print('  čekam', e.code, e.read()[:120], flush=True); time.sleep(65 if e.code == 429 else 15)
        except Exception as e:  # noqa: BLE001
            print('  ponovo', e, flush=True); time.sleep(15)
    raise RuntimeError(u)


def godisnje(D):
    """dani {iso: [tsr, tmax, tmin, p, et0]} → {godina: pokazatelji}"""
    out = {}
    for g in sorted({d[:4] for d in D}):
        r = [(d, v) for d, v in sorted(D.items()) if d[:4] == g]
        if len(r) < 365 or any(x is None for _, v in r for x in v):
            print('nepotpuna', g, len(r)); continue
        s = lambda i, ms=None: [v[i] for d, v in r if ms is None or int(d[5:7]) in ms]  # noqa: E731
        veg = range(4, 10); ljeto = (6, 7, 8); suma = najd = 0; kasni = 0
        for d, v in r:
            suma = suma + 1 if v[3] < 1 else 0
            if int(d[5:7]) in veg:
                najd = max(najd, suma)
            if d[5:7] < '07' and v[2] < 0:
                kasni = dt.date.fromisoformat(d).timetuple().tm_yday
        od = do = None; n = 0
        for i, (d, v) in enumerate(r):  # vegetacija: prvih 6 dana zaredom > 5 °C … prvih 6 dana zaredom < 5 °C poslije 1. jula
            if od is None:
                n = n + 1 if v[0] > 5 else 0
                if n == 6:
                    od, n = i - 5, 0
            elif d[5:7] >= '07' and do is None:
                n = n + 1 if v[0] < 5 else 0
                if n == 6:
                    do = i - 5
        dd = 0.0
        for d, v in r:
            if '04' <= d[5:7] <= '09':
                dd += max(0, min(v[0], 38.9) - 8.3)
        out[int(g)] = {'t': round(sum(s(0)) / len(r), 2), 'tl': round(sum(s(0, ljeto)) / 92, 2), 'p': round(sum(s(3))), 'pl': round(sum(s(3, ljeto))), 'pv': round(sum(s(3, veg))), 'vb': round(sum(s(3, veg)) - sum(s(4, veg))),
                       'vruci': sum(x >= 30 for x in s(1)), 'mraz': sum(x < 0 for x in s(2)), 'suho': najd, 'jaka': sum(x >= 30 for x in s(3)), 'kasni': kasni, 'veg': (do or len(r)) - (od or 0), 'gen': round(max(0, (dd - 140) / 557), 2)}
    return out


def main(izl):
    J = {'izvor': 'ERA5 (ECMWF / Copernicus), Open-Meteo', 'mjesta': []}
    try:  # već izračunata mjesta se ne čitaju ponovo
        ima = {m['ime']: m for m in json.load(open(izl))['mjesta']}
    except OSError:
        ima = {}
    for ime, la, lo in MJESTA:
        if ime in ima:
            J['mjesta'].append(ima[ime]); continue
        D = {}
        for a in range(1961, 2026, 5):
            d = dohvati(la, lo, a, min(a + 4, 2025))
            for i, x in enumerate(d['time']):
                D[x] = [d[k][i] for k in V]
            print(ime, a, len(D), flush=True); time.sleep(20)
        G = godisnje(D); J['mjesta'].append({'ime': ime, 'la': la, 'lo': lo, 'godine': G}); print(ime, {g: G[g] for g in (1961, 1990, 2012, 2017, 2018, 2022, 2024, 2025) if g in G})
    json.dump(J, open(izl, 'w'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main(sys.argv[1])

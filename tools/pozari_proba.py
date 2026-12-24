import urllib.request,urllib.parse,re
def g(u,n=200000,t=60):
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=t);b=r.read(n);return r.status,b
    except Exception as e: return str(e)[:120],b''
for s in('modis','viirs-snpp','viirs-jpss1','viirs-jpss2'):
    for y in(2000,2001,2005,2012,2013,2018,2020,2023,2024,2025,2026):
        c,b=g(f'https://firms.modaps.eosdis.nasa.gov/data/country/{s}/{y}/{s}_{y}_Bosnia_and_Herzegovina.csv',400)
        print('FIRMS',s,y,c,len(b),b[:170] if y in(2001,2024) else b[:30],flush=True)
c,b=g('https://maps.effis.emergency.copernicus.eu/effis?service=WFS&request=GetCapabilities&version=1.1.0',900000);print('EFFIS',c,len(b),re.findall(rb'<Name>([^<]+)</Name>',b)[:80])
c,b=g('https://geo.firemap.live/geoserver/ows?service=WFS&version=1.0.0&request=GetCapabilities',900000);print('FIREMAP',c,len(b),re.findall(rb'<Name>([^<]+)</Name>',b)[:80])

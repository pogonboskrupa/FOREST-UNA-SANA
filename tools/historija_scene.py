"""Indeks ljetnih Sentinel-2 scena za historija_priprema.py: historija_scene.py scene.json 2017 2026 (~1 min)."""
import urllib.request as u,re,json,sys,concurrent.futures as cf
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
def get(x):
    for i in range(4):
        try:return u.urlopen(x,timeout=30).read()
        except Exception:
            if i==3:return b''
def ls(a):
    t,g,m=a;s=get(f'{B}?list-type=2&prefix=sentinel-s2-l2a-cogs/33/T/{t}/{g}/{m}/&delimiter=/').decode()
    return [p for p in re.findall(r'<Prefix>([^<]*/S2[^<]*)</Prefix>',s) if '0620'<=p.split('_')[-3][4:]<='0905']
def meta(x):
    n=x.rstrip('/').split('/')[-1]
    try:
        q=json.loads(get(B+x+n+'.json'))['properties'];return x,{'properties':{k:v for k,v in q.items() if k in('datetime','eo:cloud_cover','mgrs:grid_square','s2:nodata_pixel_percentage','s2:cloud_shadow_percentage','s2:processing_baseline','earthsearch:boa_offset_applied')}}
    except Exception:return None
with cf.ThreadPoolExecutor(32) as ex:
    p=sorted({x for l in ex.map(ls,[(t,g,m) for t in('WK','XK','WL','XL') for g in range(int(sys.argv[2]),int(sys.argv[3])+1) for m in(6,7,8,9)]) for x in l});print(len(p),flush=True)
    M=[r for r in ex.map(meta,p) if r]
json.dump(M,open(sys.argv[1],"w"));print(len(M))



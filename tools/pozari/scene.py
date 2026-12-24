import urllib.request as u,re,json,sys,concurrent.futures as cf
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
def get(x):
    for i in range(4):
        try:return u.urlopen(x,timeout=30).read()
        except Exception:
            if i==3:return b''
def ls(a):
    t,g,m=a;s=get(f'{B}?list-type=2&prefix=sentinel-s2-l2a-cogs/33/T/{t}/{g}/{m}/&delimiter=/').decode()
    return re.findall(r'<Prefix>([^<]*/S2[^<]*)</Prefix>',s)
def meta(x):
    n=x.rstrip('/').split('/')[-1]
    try:
        q=json.loads(get(B+x+n+'.json'))['properties'];return [x,q['datetime'],q['eo:cloud_cover'],q.get('s2:nodata_pixel_percentage',0),float(q.get('s2:processing_baseline') or 0),bool(q.get('earthsearch:boa_offset_applied'))]
    except Exception:return None
y0,y1=int(sys.argv[2]),int(sys.argv[3])
with cf.ThreadPoolExecutor(64) as ex:
    p=sorted({x for l in ex.map(ls,[(t,g,m) for t in('WK','XK','WL','XL') for g in range(y0,y1+1) for m in range(1,13)]) for x in l});print(len(p),flush=True)
    M=[r for r in ex.map(meta,p) if r]
json.dump(M,open(sys.argv[1],"w"));print(len(M),'≤60%',sum(m[2]<=60 for m in M),M[0])

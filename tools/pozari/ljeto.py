import json,numpy as np,shapely,datetime as dt,collections
from zaj import T,U,hot
from zaj import effis
from scipy.spatial import cKDTree
j=json.load(open('pozari_usk.json'));G=collections.defaultdict(list)
for p in j['p']:
    if p[0]<2017:continue
    g=shapely.Point()
    for r in p[8]:
        a=np.cumsum(np.array(r).reshape(-1,2),0)/1e5;x,y=T.transform(a[:,1],a[:,0]);g=shapely.symmetric_difference(g,shapely.make_valid(shapely.Polygon(np.c_[x,y])))
    G[p[0]].append((g,p[1],p[2]))
Z=collections.Counter()
for g,a,b,p in sorted(effis(),key=lambda e:e[1]):
    d=dt.date.fromordinal(a)
    if d.year<2017:continue
    u=g.intersection(U);doy=d.timetuple().tm_yday;ob=shapely.union_all([q for q,o,k in G[d.year] if o-12<=doy<=k+12 and q.intersects(g)]);k=u.intersection(ob).area/1e4;Z[(d.year,'lj' if 135<=doy<=290 else 'pr','ef')]+=u.area/1e4;Z[(d.year,'lj' if 135<=doy<=290 else 'pr','uhv')]+=k
    if 135<=doy<=290 and u.area>5e4:c=g.centroid;print(d,round(u.area/1e4),'uhvaćeno',round(k),[round(v,3) for v in T.transform(c.x,c.y,direction='INVERSE')][::-1],p.get('COMMUNE'),'šuma%',p.get('BROADLEA'),p.get('CONIFER'),p.get('MIXED'))
for k in sorted(Z):print(k,round(Z[k]),end='; ')

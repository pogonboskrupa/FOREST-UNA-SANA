"""Obrisi potvrđeni s terena (provjereno.geojson) zamjenjuju mjerene obrise istog mjesta i perioda. Pokrenuti poslije vektor.py.
python provjereno.py pozari_usk.json"""
import json,sys,datetime as dt,numpy as np,shapely
from shapely.geometry import shape
from zaj import T
F=sys.argv[1];j=json.load(open(F));N=[(shapely.make_valid(shape(f['geometry'])),f['properties']) for f in json.load(open('provjereno.geojson'))['features']]
dan=lambda s:dt.date.fromisoformat(s).timetuple().tm_yday
def geo(p):
    G=shapely.Point()
    for r in p[8]:a=np.cumsum(np.array(r).reshape(-1,2),0)/1e5;G=shapely.symmetric_difference(G,shapely.make_valid(shapely.Polygon(a[:,::-1])))
    return G
def kod(r):
    q=np.round(np.array(r)[:-1]*1e5).astype(int)[:,::-1];q=q[np.r_[True,np.any(np.diff(q,axis=0)!=0,axis=1)]];return np.vstack([q[:1],np.diff(q,axis=0)]).ravel().tolist()
U=shapely.union_all([g for g,_ in N]).buffer(.0015);god=N[0][1]['godina'];d0,d1=min(dan(q['od']) for _,q in N)-3,max(dan(q['do']) for _,q in N)+3;P=[]
for p in j['p']:
    if p[0]==god and d0<=p[1]<=d1 and geo(p).intersects(U):print('zamijenjeno',p[:8]);j['godine'][str(god)]['ha']-=p[3];j['godine'][str(god)]['suma']-=p[4]
    else:P.append(p)
for g,q in N:
    rr=[kod(r.coords) for x in getattr(g,'geoms',[g]) if x.geom_type=='Polygon' for r in [x.exterior,*x.interiors]]
    P.append([god,dan(q['od']),dan(q['do']),q['ha'],q['suma'],q['izvor'],j['opcine'].index(q['opcina']),q.get('det',0),rr]);j['godine'][str(god)]['ha']+=q['ha'];j['godine'][str(god)]['suma']+=q['suma']
for k in('ha','suma'):j['godine'][str(god)][k]=round(j['godine'][str(god)][k])
P.sort(key=lambda p:(p[0],-p[3]));j['p']=P;json.dump(j,open(F,'w'),ensure_ascii=False,separators=(',',':'));print(j['godine'][str(god)])

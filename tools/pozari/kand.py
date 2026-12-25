import sys,pickle
from zaj import *
from scipy import ndimage as nd
import rasterio.features as rf
def dobar(o,g):
    # dan ≤ 15. april: kasnije oranje daje isti znak; ir ≥ .05 odbacuje vodu i sjenku oblaka, ≤ .13 oranje i rub snijega
    return dt.date.fromordinal(o['b']).timetuple().tm_yday<=105 and .05<=o['ir']<=.13 and o['nb']<-.08 and o['C']>=.52 and o['oko']>=.05 and o['ha']>=1
g=int(sys.argv[1]);z=np.load(f'b{str(g)[2:]}.npz');C,a,b,f,ir,n_=[z[k] for k in('C','a','b','f','ir','n')]
UM=rf.rasterize([U],(H,W),transform=A).astype(bool)
C=np.where(UM,C,0);m=nd.binary_propagation(C>.75,mask=C>.38,structure=np.ones((3,3)))
m=nd.binary_opening(nd.binary_closing(m,disk(2)),np.ones((2,2)));L,k=nd.label(~m);v=np.bincount(L.ravel());m|=(v[L]<=12)&(L>0)
L,k=nd.label(m,np.ones((3,3)));fd=nd.uniform_filter(f.astype(np.float32),11)
j=json.load(open(D+'static/data/pozari_usk.json'));G_=[]
for p in j['p']:
    if p[0]!=g:continue
    for r in p[8]:
        q=np.cumsum(np.array(r).reshape(-1,2),0)/1e5
        if len(q)>2:x,y=T.transform(q[:,1],q[:,0]);G_.append(shapely.Polygon(np.c_[x,y]))
K=rf.rasterize(G_,(H,W),transform=A).astype(bool)
O=[]
for i,s in enumerate(nd.find_objects(L),1):
    q=L[s]==i;n=q.sum()
    if n<20:continue
    ys,xs=np.where(q);e=q&~nd.binary_erosion(q);u=q&(b[s]>0)&(ir[s]>0)
    if u.sum()<12:continue
    O.append(dict(i=i,ha=n*.04,C=float(np.median(C[s][q])),jak=float((C[s][q]>.75).mean()),ir=float(np.nanmedian(ir[s][u])),nb=float(np.nanmedian(n_[s][u])),suma=float(f[s][q].mean()),oko=float(fd[s][q].mean()),a=int(np.median(a[s][u])),b=int(np.median(b[s][u])),zn=float(K[s][q].mean()),x=X0+(s[1].start+xs.mean())*20,y=Y0-(s[0].start+ys.mean())*20,s=s,comp=float(e.sum()/np.sqrt(n))))
pickle.dump((O,L.astype(np.int32)),open(f'k{g}.pkl','wb'))
print(len(O),sum(o['ha'] for o in O));
V=[o for o in O if dobar(o,g)];print(g,'kandidata',len(O),'prihvaćeno',len(V),'ha',round(sum(o['ha'] for o in V)),'od toga već poznato ha',round(sum(o['ha']*o['zn'] for o in V)),'poznato ukupno',round(K.sum()*.04))

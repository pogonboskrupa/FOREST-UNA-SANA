"""Tačan rub svake prihvaćene mrlje (kand.py) iz para snimaka prije/poslije: granica na pola pada između jezgra i okoline.
rub.py GODINA izlaz.pkl"""
import sys,pickle
G=int(sys.argv[1]);IZ=sys.argv[2];sys.argv=['',str(G)]
from obrisi import *
import kand
from zaj import T
S=scene();po={};[po.setdefault(s[0],[]).append(s) for s in S]
def rub(o):
    s=o['s'];m=18;r0,r1,c0,c1=max(0,s[0].start-m),min(H,s[0].stop+m),max(0,s[1].start-m),min(W,s[1].stop+m);w=(c0,r0,c1,r1)
    def par(q):
        N=I=None
        for x in(citaj((t,w)) for t in po.get(q,[])):
            if not x:continue
            if N is None:N,I=x[1],x[2]
            else:z=np.isnan(N);N[z]=x[1][z];I[z]=x[2][z]
        return N,I
    j=L[r0:r1,c0:c1]==o['i'];N0,I0=par(o['a']);N1,I1=par(o['b'])
    if N0 is None or N1 is None:return o,w,j,0
    d=N0-N1;r=I1/I0;v=~np.isnan(d);e=v&~nd.binary_dilation(j,disk(6))
    if e.sum()<150 or(v&j).sum()<10:return o,w,j,0
    z=d-np.median(d[e])-.6*np.log(np.clip(r/np.median(r[e]),.2,3));z=nd.median_filter(np.where(v,z,-1),3);t=max(.45*np.median(z[j&v]),np.percentile(z[e],80),.12)
    t=min(t,.7*np.median(z[j&v]));k=(z>t)&(nd.distance_transform_edt(~j)<=9)&(I1<.17);k=nd.binary_propagation(k&j,mask=k,structure=np.ones((3,3)))
    k=nd.binary_opening(nd.binary_closing(np.pad(k,4),disk(2))[4:-4,4:-4],np.ones((2,2)));q,n=nd.label(~k);u=np.bincount(q.ravel());k|=(u[q]<=12)&(q>0)
    # jezgro bez ikakvog pada između ova dva snimka = nije požar (npr. drugi datum u istoj mrlji)
    return(o,w,k,1) if k.sum()>=.5*j.sum() else (o,w,j,0)
if __name__=='__main__':
    L=kand.L;T0=time.time()
    with ThreadPoolExecutor(20) as ex:R=list(ex.map(rub,kand.V))
    pickle.dump([({k:v for k,v in o.items() if k!='s'},w,k) for o,w,k,_ in R],open(IZ,'wb'))
    print(G,len(R),'dotjerano',sum(x[3] for x in R),'ha prije',round(sum(x[0]['ha'] for x in R)),'poslije',round(sum(x[2].sum() for x in R)*.04),round(time.time()-T0),'s')
    x,y=T.transform(16.2236,44.8877) if G==2026 else(0,0)
    for o,w,k,_ in R:
        if abs(o['x']-x)<300 and abs(o['y']-y)<300:print('87:',o['ha'],'→',k.sum()*.04)

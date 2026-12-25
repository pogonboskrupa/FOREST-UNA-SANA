"""Požari u šumi BEZ detekcije (sitni, ili godina bez FIRMS arhive): nagla promjena između uzastopnih čistih snimaka u proljeće, samo gdje ima šume —
na njivama bi oranje dalo isti znak. bez.py GODINA izlaz.pkl [c0 r0 c1 r1]"""
from obrisi import *
from rasterio.warp import reproject,Resampling
def suma():
    s=np.zeros((H,W),np.uint8)
    with rasterio.open(os.environ['VISINA']) as f:reproject(rasterio.band(f,1),s,dst_transform=A,dst_crs='EPSG:32633',src_nodata=255,dst_nodata=0,resampling=Resampling.nearest)
    return (s>=5)&(s<255)
def blok(w,S,ex,F):
    """uzastopna čista očitanja po pikselu → najjača nagla promjena, datumi prije/poslije"""
    c0,r0,c1,r1=w;f=F[r0:r1,c0:c1];h=f.shape;L={}
    for x in ex.map(citaj,[(s,w) for s in S]):
        if not x:continue
        q,N,I=x
        if q in L:z=np.isnan(L[q][0]);L[q][0][z]=N[z];L[q][1][z]=I[z]
        else:L[q]=[N,I]
    D=sorted(L);best=np.zeros(h,np.float32);t0=np.zeros(h,np.int32);t1=t0.copy();ir=best.copy();dn=best.copy()
    pn=np.full(h,np.nan,np.float32);pi=pn.copy();pq=np.zeros(h,np.int32)
    for i,q in enumerate(D):
        N,I=L[q];ok=~np.isnan(N)&~np.isnan(pn)&(q-pq<=35)
        if (ok&f).sum()>3000:
            d=pn-N;r=I/pi
            # okolina: medijan šume u prozoru ~3 km, po datumu prethodnog snimka
            g=ok&f;K=60;yy,xx=h[0]//K+1,h[1]//K+1;md=np.full((yy,xx),np.nan);mr=md.copy();mb=md.copy()
            for a in range(yy):
                for b in range(xx):
                    s=np.s_[max(0,a*K-K):(a+2)*K,max(0,b*K-K):(b+2)*K];u=g[s]
                    if u.sum()>400:md[a,b],mr[a,b],mb[a,b]=np.median(d[s][u]),np.median(r[s][u]),np.median(N[s][u])
            e=lambda m:np.repeat(np.repeat(m,K,0),K,1)[:h[0],:h[1]]
            z=d-e(md);rz=r/e(mr);C=z+.7*(e(mb)-N)-.5*np.log(np.clip(rz,.2,5))
            j=ok&(z>.07)&(d>.05)&(rz<.9)&(N<.1);C=nd.median_filter(np.where(j,np.nan_to_num(C),0),3)
            # potvrda: ni na sljedećem čistom snimku (≤ 35 dana) se nije vratilo — inače je bila sjenka oblaka
            pot=np.zeros(h,bool);zn=np.zeros(h,bool)
            for q2 in D[i+1:i+4]:
                N2,I2=L[q2];v=~np.isnan(N2)&~zn;g2=v&f
                if g2.sum()<3000:continue
                pot|=v&((np.median(N2[g2])-N2)>.4*np.maximum(e(mb)-N,.05))&(N2<N+.12);zn|=v
            C=np.where(pot|~zn,C,0);k=C>best;best[k]=C[k];t0[k]=pq[k];t1[k]=q;ir[k]=I[k];dn[k]=N[k]
        v=~np.isnan(N);pn[v]=N[v];pi[v]=I[v];pq[v]=q
    return best,t0,t1,ir,dn
if __name__=='__main__':
    g=int(sys.argv[1]);S=[s for s in scene() if dt.date(g,2,1).toordinal()<=s[0]<=dt.date(g,5,20).toordinal() and s[3]<70];F=suma()
    R=[int(v) for v in sys.argv[3:]] or [0,0,W,H];T0=time.time();n=600;P=[(c,r,min(c+n,R[2]),min(r+n,R[3])) for r in range(R[1],R[3],n) for c in range(R[0],R[2],n)]
    UM=rf.rasterize([UB],(H,W),transform=A).astype(bool);P=[w for w in P if (UM&F)[w[1]:w[3],w[0]:w[2]].sum()>1500];print(g,len(S),'snimaka',len(P),'blokova',W,H,flush=True)
    B_=np.zeros((H,W),np.float32);a=np.zeros((H,W),np.int32);b=a.copy();ir=B_.copy();dn=B_.copy()
    with ThreadPoolExecutor(32) as ex,ThreadPoolExecutor(3) as e2:
        for w,o in zip(P,e2.map(lambda w:blok(w,S,ex,F),P)):q=np.s_[w[1]:w[3],w[0]:w[2]];B_[q],a[q],b[q],ir[q],dn[q]=o
    np.savez_compressed(sys.argv[2],C=B_,a=a,b=b,f=F,ir=ir,n=dn);print('gotovo',round(time.time()-T0),'s')

"""Drugi prolaz: za svaki EFFIS poligon ukupna promjena prije → poslije (krošnja nakon prizemne vatre sivi sedmicama).
drugi.py izlaz.pkl [godina …]"""
import sys
from obrisi import *
PRE,LJ=75,(135,290)
def jedan(e,S,ex,svi):
    # datum EFFIS-a zna kasniti: ako se skoro ništa ne vidi, ponovo sa stanjem 25 dana ranije i uzmi bolje
    r=jedan_(e,S,ex,svi,0)
    if r and not r['raz'] and r['ud']>=.5:return r
    q=jedan_(e,S,ex,svi,25)
    return q if q and not q['raz'] and (not r or r['raz'] or q['ud']>r['ud']+.15) and q['fp']<.25 else r
def jedan_(e,S,ex,svi,ran):
    g,a,b0,p=e;d=dt.date.fromordinal(a);lj=LJ[0]<=d.timetuple().tm_yday<=LJ[1];x0,y0,x1,y1=g.bounds;m=1500
    c0,r0=max(0,int((x0-m-X0)//20)),max(0,int((Y0-y1-m)//20));c1,r1=min(W,int((x1+m-X0)//20)),min(H,int((Y0-y0+m)//20));w=(c0,r0,c1,r1)
    if c1-c0<40 or r1-r0<40:return None
    kraj=max(b0,a);o=dict(w=w,od=a,do=kraj,ef=g,lj=lj)
    def niz(od,do,sm,n):
        K=[s for s in S if od<=s[0]<=do and s[3]<70];L={}
        dani=sorted({s[0] for s in K},reverse=sm<0);pok=np.zeros((r1-r0,c1-c0),np.int8)
        for i in range(0,len(dani),4):
            for x in ex.map(citaj,[(s,w) for s in K if s[0] in dani[i:i+4]]):
                if not x:continue
                q,N,I=x
                if q in L:z=np.isnan(L[q][1]);L[q][1][z]=N[z];L[q][2][z]=I[z]
                else:L[q]=[q,N,I]
            pok=sum((~np.isnan(v[1])).astype(int) for v in L.values()) if L else pok
            if (pok>=n).mean()>.9 or len(L)>=14:break
        return [L[q] for q in sorted(L,reverse=sm<0)]
    pr=niz(a-PRE-ran,a-1-ran,-1,2);po=niz(kraj+(12 if lj else 1),kraj+(55 if lj else 40),1,3)
    if not pr or not po:return dict(o,raz='nema snimka')
    A_,An=slozi(pr,2);B_,Bn=slozi(po,3);z=A_-B_;af=rasterio.Affine(20,0,X0+c0*20,0,-20,Y0-r0*20);sh=z.shape
    ra=lambda G:rf.rasterize([G],sh,transform=af).astype(bool) if not G.is_empty else np.zeros(sh,bool)
    u=ra(g);bl=ra(g.buffer(80));dr=shapely.union_all([q[0] for q in svi if abs(q[1]-a)<60 and q[0].intersects(shapely.box(X0+c0*20,Y0-r1*20,X0+c1*20,Y0-r0*20))])
    ok=~np.isnan(z);van=ok&~ra(dr.buffer(250))
    if ok[u].mean()<.4 or van.sum()<300:return dict(o,raz='oblačno')
    # okolina iste vrste: samo pikseli čije je stanje prije vatre slično onom u poligonu
    q1,q3=np.nanpercentile(A_[u],[10,90]);sl=van&(A_>q1-.05)&(A_<q3+.05);sl=sl if sl.sum()>300 else van
    p0=np.median(z[sl]);bm=np.median(B_[sl]);nm=np.median((Bn/An)[sl]);z=nd.median_filter(np.nan_to_num(z-p0),3);bt=nd.median_filter(np.nan_to_num(bm-B_),3);rn=nd.median_filter(np.nan_to_num(Bn/An/nm,nan=1),3)
    C=z+.7*bt-.5*np.log(np.clip(rn,.2,5));v=C[u&ok];s=1.4826*np.median(np.abs(C[sl]-np.median(C[sl])))
    hi=np.percentile(v,75);t=np.clip(.4*hi,.10,.35);m_=(C>t)&bl&ok
    m_=nd.binary_closing(np.pad(m_,4),disk(3))[4:-4,4:-4]&bl;m_=nd.binary_opening(m_,disk(1));L,n=nd.label(~m_);q=np.bincount(L.ravel());m_|=(q[L]<=25)&(L>0);L,n=nd.label(m_);q=np.bincount(L.ravel());q[0]=0;m_=q[L]>=13
    ud=(m_&u).sum()/max(1,u.sum());fp=((C>t)&sl).sum()/sl.sum()
    return dict(o,m=np.packbits(m_),oblik=sh,ud=ud,fp=fp,hi=hi,dz=float(np.median(z[u&ok])),t=t,raz='')
if __name__=='__main__':
    go=[int(x) for x in sys.argv[2:]] or range(2017,2027);S=scene();E=effis();T0=time.time();O=[]
    K=[e for e in E if dt.date.fromordinal(e[1]).year in go and e[0].intersection(UB).area>2e4]
    with ThreadPoolExecutor(24) as ex,ThreadPoolExecutor(5) as e2:
        if 1:pass
        for i,o in enumerate(e2.map(lambda e:jedan(e,S,ex,E),K)):
            if o is None:continue
            O.append(o)
            if o['ef'].area>8e5:print(dt.date.fromordinal(o['od']),'ha',round(o['ef'].area/1e4),'udio',round(o.get('ud',0),2),'lažno okolo',round(o.get('fp',0),2),'dNBR',round(o.get('dz',0),2),o['raz'],round(time.time()-T0),flush=True)
    pickle.dump(O,open(sys.argv[1],'wb'));print(len(K),'gotovo',round(time.time()-T0))

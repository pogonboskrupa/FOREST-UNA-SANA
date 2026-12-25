"""Obris svakog požara: snimci Sentinel-2 neposredno prije i poslije vatre (FIRMS detekcije / EFFIS poligon određuju mjesto i datum),
pad NBR umanjen za promjenu neizgorjele okoline. dog.py GODINA izlaz.pkl [najviše]"""
import sys,os,json,glob,pickle,time,datetime as dt
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='1',GDAL_CACHEMAX='200',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',VSI_CACHE='TRUE')
import numpy as np,rasterio,shapely,rasterio.features as rf
from rasterio.windows import Window
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd
from zaj import hot,skupine,U,effis,disk,A,H,W,X0,Y0
B='/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/';UB=U.buffer(300)
def scene():
    po={}
    for f in sorted(glob.glob('sc_*.json')):
        for p,d,cl,nd_,pb,ap in json.load(open(f)):
            q=dt.date.fromisoformat(d[:10]).toordinal();k=(q,p.split('/')[3])
            if cl<=80 and nd_<97 and(k not in po or p>po[k][0]):po[k]=(p,cl)
    return sorted((q,t,p,cl) for (q,t),(p,cl) in po.items())
# granice MGRS pločica u EPSG:32633 (109,8 km)
TL={'WK':(499980,5000040),'XK':(600000,5000040),'WL':(499980,5100000),'XL':(600000,5100000)}
def citaj(a):
    (q,t,p,cl),(c0,r0,c1,r1)=a;tx,ty=TL[t];x=int((X0-tx)//20)+c0;y=int((ty-Y0)//20)+r0;w,h=c1-c0,r1-r0
    a0,b0,a1,b1=max(0,x),max(0,y),min(5490,x+w),min(5490,y+h)
    if a1-a0<20 or b1-b0<20:return None
    for i in range(3):
        try:
            def g(k):
                with rasterio.open(B+p+k+'.tif') as s:return s.read(1,window=Window(a0,b0,a1-a0,b1-b0))
            s=g('SCL')
            if np.isin(s,(4,5)).mean()<.04:return None
            n=g('B8A').astype(np.float32);m=g('B12').astype(np.float32);break
        except Exception:
            if i==2:return None
            time.sleep(1)
    lose=np.isin(s,(0,1,3,8,9,10,11));ok=np.isin(s,(2,4,5,7))&(nd.uniform_filter(lose.astype(np.float32),7)<.06)&(n>0)&(m>0)
    if ok.sum()<100:return None
    # sentinel-cogs je pomak od 1000 već oduzeo (provjereno 2017–2026) — ne oduzimati ponovo: tada najtamnija paljevina ispadne kao neispravna
    ok&=(n>80)&(m>20)
    N=np.full((h,w),np.nan,np.float32);I=N.copy();sl=np.s_[b0-y:b1-y,a0-x:a1-x]
    if not 100<=dt.date.fromordinal(q).timetuple().tm_yday<=315:ok&=~((n>3600)&((n-m)/(n+m+1)>.5)) # ostaci snijega; ljeti bi ovo odbacilo zdravu šumu
    N[sl]=np.where(ok,(n-m)/(n+m+1),np.nan);I[sl]=np.where(ok,n/1e4,np.nan);return q,N,I
def slozi(L,k):
    """prvih k čistih vrijednosti po pikselu, redom liste → medijan"""
    h,w=L[0][1].shape;o=np.full((2,k,h,w),np.nan,np.float32);z=np.zeros((h,w),int)
    for _,N,I in L:
        r,c=np.where(~np.isnan(N)&(z<k));o[0,z[r,c],r,c]=N[r,c];o[1,z[r,c],r,c]=I[r,c];z[r,c]+=1
    return np.nanmedian(o[0],0),np.nanmedian(o[1],0)
def dogadjaji(g):
    P,t,iz,fr=hot();y0,y1=dt.date(g,1,1).toordinal(),dt.date(g+1,1,1).toordinal();k=(t>=y0)&(t<y1);P,t=P[k],np.floor(t[k])
    X=[];T=[];src=[]
    for x,y in P:X.append((x,y));src.append(-1)
    T=list(t);E=[e for e in effis() if y0<=e[1]<y1]
    for i,e in enumerate(E): # EFFIS poligon = tačke na 500 m
        a,b,c,d=e[0].bounds;q=[(x,y) for x in np.arange(a+100,c,500) for y in np.arange(b+100,d,500) if e[0].contains(shapely.Point(x,y))] or [e[0].representative_point().coords[0]]
        X+=q;T+=[e[1]]*len(q);src+=[i]*len(q)
    X=np.array(X,float);T=np.array(T,float);src=np.array(src);L=skupine(X,T,900,4);o=[]
    for i in np.unique(L):
        k=L==i;x=X[k];o.append(dict(od=int(T[k].min()),do=int(T[k].max()),x=x,det=int((src[k]<0).sum()),ef=[E[j][0] for j in set(src[k])-{-1}]))
    return o
def obris(e,S,ex):
    m=2500;c0=int((e['x'][:,0].min()-m-X0)//20);c1=int((e['x'][:,0].max()+m-X0)//20);r0=int((Y0-e['x'][:,1].max()-m)//20);r1=int((Y0-e['x'][:,1].min()+m)//20)
    c0,r0,c1,r1=max(0,c0),max(0,r0),min(W,c1),min(H,r1);w=(c0,r0,c1,r1)
    if c1-c0<40 or r1-r0<40:return None
    def niz(od,do,smjer,k):
        L=[];K=[s for s in S if od<=s[0]<=do][::smjer];dani=sorted({s[0] for s in K},reverse=smjer<0);pok=np.zeros((r1-r0,c1-c0),np.int8)
        for i in range(0,len(dani),3):
            R=[x for x in ex.map(citaj,[(s,w) for s in K if s[0] in dani[i:i+3]]) if x];d_={}
            for q,N,I in R: # iste večeri iz dvije pločice → jedan sloj
                if q in d_:z=np.isnan(d_[q][1]);d_[q][1][z]=N[z];d_[q][2][z]=I[z]
                else:d_[q]=[q,N,I]
            for q in sorted(d_,reverse=smjer<0):L.append(d_[q]);pok+=~np.isnan(d_[q][1])
            if (pok>=k).mean()>.9 or len(L)>=9:break
        return L
    pr=niz(e['od']-75,e['od']-1,-1,2);po=niz(e['do']+1,e['do']+50,1,2)
    if not pr or not po:return dict(w=w,razlog='nema snimka')
    a,an=slozi(pr,2);b,bn=slozi(po,2);d=a-b;rn=bn/an
    af=rasterio.Affine(20,0,X0+c0*20,0,-20,Y0-r0*20);sh=d.shape;V=np.zeros(sh,bool);V[np.clip(((Y0-e['x'][:,1])//20-r0).astype(int),0,sh[0]-1),np.clip(((e['x'][:,0]-X0)//20-c0).astype(int),0,sh[1]-1)]=True
    da=nd.distance_transform_edt(~V)*20
    for g in e['ef']:da=np.minimum(da,nd.distance_transform_edt(~rf.rasterize([g],sh,transform=af,all_touched=True).astype(bool))*20)
    ok=~np.isnan(d);daleko=ok&(da>1300)
    if ok[da<500].mean()<.25 or daleko.sum()<500:return dict(w=w,razlog='oblačno')
    p0=np.median(d[daleko]);q0=1.4826*np.median(np.abs(d[daleko]-p0));n0=np.median(rn[daleko]);z=nd.median_filter(np.nan_to_num(d-p0,nan=-9),3)
    rz=nd.median_filter(np.nan_to_num(rn/n0,nan=9),3)
    bm=np.median(b[daleko]);C=z+.7*nd.median_filter(np.nan_to_num(bm-b,nan=-9),3)-.5*np.log(np.clip(rz,.2,5));cm=np.median(C[daleko]);C-=cm;q0=1.4826*np.median(np.abs(C[daleko]))
    d=nd.median_filter(np.nan_to_num(d,nan=-9),3)
    return dict(w=w,C=C,d=d,z=z,rz=rz,b=b,bn=bn,da=da,sig=q0,p0=p0,ok=ok,prije=pr[0][0],posl=po[0][0])
def rijesi(r,e):
    """prag: seme jako i blizu vatre, širenje do polovine tipičnog pada unutar tog požara"""
    if 'z' not in r:return None
    C,rz,da,d=r['C'],r['rz'],r['da'],r['d'];uv=(d>.03)&(rz<.95)&(r['b']<.13)
    sj=(C>max(.32,2.2*r['sig']))&(d>.07)&(rz<.88)&(r['b']<.08)&(da<650);sj=nd.binary_opening(sj,np.ones((2,2)))
    if sj.sum()<10:return None
    pr=max(.18,1.2*r['sig'],.45*np.percentile(C[sj],60));m=nd.binary_propagation(sj&(C>pr),mask=(C>pr)&uv&(da<2200),structure=np.ones((3,3)))
    m=nd.binary_opening(nd.binary_closing(np.pad(m,3),disk(2))[3:-3,3:-3],np.ones((2,2)))
    L,n=nd.label(~m);v=np.bincount(L.ravel());m|=(v[L]<=25)&(L>0)
    L,n=nd.label(m,np.ones((3,3)));v=np.bincount(L.ravel());v[0]=0;bl=np.zeros(n+1,bool);bl[np.unique(L[da<650])]=True
    # dio mora i kao cjelina odudarati od okoline — sitne slabe mrlje (njive, sjenke) uz pojedinačnu detekciju nisu požar
    if n:
        i=np.arange(1,n+1);jak=np.r_[False,(nd.median(C,L,i)>=max(.42,1.9*r['sig']))&(nd.median(d,L,i)>=.08)&(nd.median(r['b'],L,i)<.06)];bl&=jak
    return (v[L]>=(13 if e['det']>4 or e['ef'] else 25))&bl[L]
if __name__=='__main__':
    g=int(sys.argv[1]);S=scene();E=dogadjaji(g);T=time.time();n=int(sys.argv[3]) if len(sys.argv)>3 else 9999
    E.sort(key=lambda e:-len(e['x']));O=[];print(g,'događaja',len(E),flush=True)
    with ThreadPoolExecutor(24) as ex, ThreadPoolExecutor(4) as e2:
        for i,(e,r) in enumerate(zip(E[:n],e2.map(lambda e:obris(e,S,ex),E[:n]))):
            if r is None:continue
            m=rijesi(r,e);O.append(dict(e={k:e[k] for k in('od','do','x','det')},ef=e['ef'],w=r['w'],m=None if m is None else np.packbits(m),oblik=None if m is None else m.shape,ha=0 if m is None else m.sum()*.04,razlog=r.get('razlog',''),prije=r.get('prije'),posl=r.get('posl'),sig=r.get('sig')))
            if n<99:O[-1]['r']=r
            if i<12 or i%40==0:print(i,dt.date.fromordinal(e['od']),dt.date.fromordinal(e['do']),'det',e['det'],'effis',round(sum(x.area for x in e['ef'])/1e4),'→',round(O[-1]['ha']),r.get('razlog',''),'σ',round(float(r.get('sig') or 0),3),round(time.time()-T),'s',flush=True)
    if n>=99: # godišnja karta: početak i kraj vatre po pikselu, kasniji požar ne briše raniji
        UM=rf.rasterize([U],(H,W),transform=A).astype(bool);M=np.zeros((H,W),bool);D0=np.zeros((H,W),np.int32);D1=D0.copy()
        for o in sorted(O,key=lambda o:o['e']['od']):
            if o['m'] is None:continue
            c0,r0,c1,r1=o['w'];m=np.unpackbits(o['m'],count=o['oblik'][0]*o['oblik'][1]).reshape(o['oblik']).astype(bool);q=np.s_[r0:r1,c0:c1];m&=UM[q]&~M[q];M[q]|=m;D0[q][m]=o['e']['od'];D1[q][m]=o['e']['do']
        L,k=nd.label(M,np.ones((3,3)));v=np.bincount(L.ravel());v[0]=0;M=v[L]>=13;np.savez_compressed(f'm{g}.npz',m=M,bp=D0,bd=D1);print(g,'karta ha',round(M.sum()*.04))
    pickle.dump(O,open(sys.argv[2],'wb'));print(g,'ukupno ha',round(sum(o['ha'] for o in O)),'bez snimka',sum(o['razlog']!='' for o in O),round(time.time()-T),'s')

"""Maske po godini (filt.py) + EFDA požari prije 2017. + detekcije → static/data/pozari_usk.json"""
import json,sys,os,pickle,datetime as dt,numpy as np,rasterio,shapely,pyproj,rasterio.features as rf
from rasterio.warp import reproject,Resampling
from shapely.geometry import shape
from scipy import ndimage as nd
from zaj import A,H,W,X0,Y0,disk,effis,T,U,D
from zaj import hot
IZL=sys.argv[1] if len(sys.argv)>1 else 'pozari_usk.json'
OP=json.load(open(D+'static/data/opcine_usk.geojson'))['features'];IME=[f['properties']['ime'] for f in OP]
OG=[shapely.transform(shape(f['geometry']),lambda a:np.c_[T.transform(a[:,0],a[:,1])]) for f in OP]
opc=rf.rasterize([(g,i+1) for i,g in enumerate(OG)],(H,W),transform=A,dtype=np.uint8)
with rasterio.open(os.environ.get('VISINA','/home/user/FOREST-UNA-SANA/static/data/visina_usk.tif')) as s:
    v=np.zeros((H,W),np.float32);reproject(np.where(s.read(1)==255,0,s.read(1)).astype(np.float32),v,src_transform=s.transform,src_crs=s.crs,dst_transform=A,dst_crs='EPSG:32633',resampling=Resampling.average);suma=v>=5
inv=lambda a:np.c_[T.transform(a[:,0],a[:,1],direction='INVERSE')]
def kod(r):
    q=np.round(inv(np.array(r)[:-1])*1e5).astype(int)[:,::-1];k=np.r_[True,np.any(np.diff(q,axis=0)!=0,axis=1)];q=q[k]
    return np.vstack([q[:1],np.diff(q,axis=0)]).ravel().tolist() if len(q)>2 else None
def prsteni(m,af,tol,rupa):
    o=[]
    for g,_ in rf.shapes(m.astype(np.uint8),mask=m,transform=af,connectivity=8):
        g=shape(g).simplify(tol,preserve_topology=True)
        for r in [g.exterior,*[h for h in g.interiors if shapely.Polygon(h).area>rupa]]:
            k=kod(r.coords)
            if k:o.append(k)
    return o
P,t,iz,fr=hot();dan=np.floor(t).astype(int);god=np.array([dt.date.fromordinal(int(x)).year for x in dan])
pol=[];G={};ZAD=max(r[1][:10] for r in json.load(open('sc_2025.json')))
E2=[o for f in('e17','e22','e23','e26') for o in pickle.load(open(f+'.pkl','rb'))]
# Plješevica (odjeli 33–36): požar od 4. 9. 2026. prelazi granicu iz OSM-a, a po podacima pogona to su naši odjeli
UX=shapely.union_all([U]+[o['ef'].buffer(100) for o in E2 if o['od']==dt.date(2026,9,4).toordinal() and o['ef'].distance(shapely.Point(559784,4964010))<500])
UM=rf.rasterize([UX],(H,W),transform=A).astype(bool);tk={}
def dodaj(g,q,s,od,do,iz,det):
    ha=q.sum()*.04;sh=(q&suma[s]).sum()*.04;o=np.bincount(opc[s][q],minlength=len(IME)+1);o[0]=0
    rr=prsteni(q,rasterio.Affine(20,0,X0+s[1].start*20,0,-20,Y0-s[0].start*20),14 if iz==0 else 25,3000)
    if not rr:return
    y=dt.date(g,1,1).toordinal()-1;a=min(max(int(od)-y,1),366);b=min(max(int(do)-y,a),366)
    pol.append([g,a,b,round(ha,1),round(sh,1),iz,int(o.argmax())-1,int(det),rr]);G[g]['ha']+=ha;G[g]['suma']+=sh
for g in range(2017,2027):
    if not os.path.exists(f'd{g}.pkl'):print('nema',g);continue
    O=pickle.load(open(f'd{g}.pkl','rb'));M=np.zeros((H,W),bool);G[g]=dict(iz=0,ha=0,suma=0,do=min(ZAD,f'{g}-12-31'));tt=[];ne=0
    for o in sorted([o for o in E2 if dt.date.fromordinal(o['od']).year==g],key=lambda o:o['od']): # drugi prolaz (EFFIS + ukupna promjena) ima prednost
        c0,r0,c1,r1=o['w'];w=np.s_[r0:r1,c0:c1]
        if o['raz']:iz=2;m=rf.rasterize([o['ef']],(r1-r0,c1-c0),transform=A*rasterio.Affine.translation(c0,r0)).astype(bool)
        else:iz=0;m=np.unpackbits(o['m'],count=o['oblik'][0]*o['oblik'][1]).reshape(o['oblik']).astype(bool)
        if not o['raz'] and o['ud']<.12:continue # EFFIS obris bez ikakve promjene na snimku
        m=m&UM[w]&~M[w];M[w]|=m;L,n=nd.label(nd.binary_dilation(m,disk(5)),np.ones((3,3)));L=np.where(m,L,0)
        for i,s in enumerate(nd.find_objects(L),1):
            if s is None:continue
            q=L[s]==i
            if q.sum()<13:continue
            h=nd.binary_dilation(np.pad(q,20),disk(15));k=(dan>=o['od']-3)&(dan<=o['do']+3)
            hr_=((Y0-P[k][:,1])//20).astype(int)-(s[0].start+r0-20);hc_=((P[k][:,0]-X0)//20).astype(int)-(s[1].start+c0-20);u=(hr_>=0)&(hr_<h.shape[0])&(hc_>=0)&(hc_<h.shape[1])
            dodaj(g,q,np.s_[s[0].start+r0:s[0].stop+r0,s[1].start+c0:s[1].stop+c0],o['od'],o['do'],iz,int(h[hr_[u],hc_[u]].sum()))
    for o in sorted(O,key=lambda o:o['e']['od']):
        e=o['e']
        if o['razlog']: # nema čistog snimka prije/poslije → EFFIS obris ako postoji, inače samo mjesta detekcija
            ne+=1
            if o['ef']:
                m=rf.rasterize([x.intersection(U) for x in o['ef'] if x.intersects(U)] or [shapely.Point(0,0)],(H,W),transform=A).astype(bool)&~M;r_,c_=np.where(m)
                if len(r_)>12:s=np.s_[r_.min():r_.max()+1,c_.min():c_.max()+1];M|=m;dodaj(g,m[s].copy(),s,e['od'],e['do'],2,e['det'])
            else:tt+=[tuple(x) for x in e['x']]
            continue
        if o['m'] is None:continue
        c0,r0,c1,r1=o['w'];w=np.s_[r0:r1,c0:c1];m=np.unpackbits(o['m'],count=o['oblik'][0]*o['oblik'][1]).reshape(o['oblik']).astype(bool)&UM[w]&~M[w]
        # koliko daleko od detekcija smije ići: jedna-dvije detekcije ne potvrđuju stotine hektara
        V=np.ones(m.shape,bool);V[np.clip(((Y0-e['x'][:,1])//20-r0).astype(int),0,r1-r0-1),np.clip(((e['x'][:,0]-X0)//20-c0).astype(int),0,c1-c0-1)]=False
        m&=nd.distance_transform_edt(V)*20<=(700 if len(e['x'])<=2 else 1100 if len(e['x'])<=5 else 1800);L,n=nd.label(m,np.ones((3,3)));v=np.bincount(L.ravel());v[0]=0;m=v[L]>=13;M[w]|=m
        # dijelovi istog požara: razmak ≤ 200 m
        L,n=nd.label(nd.binary_dilation(m,disk(5)),np.ones((3,3)));L=np.where(m,L,0);dx=nd.distance_transform_edt(L==0,return_distances=False,return_indices=True) if n else None
        hr=np.clip(((Y0-e['x'][:,1])//20-r0).astype(int),0,r1-r0-1);hc=np.clip(((e['x'][:,0]-X0)//20-c0).astype(int),0,c1-c0-1)
        hl=L[dx[0][hr,hc],dx[1][hr,hc]] if n else np.array([])
        for i,s in enumerate(nd.find_objects(L),1):
            if s is None:continue
            q=L[s]==i
            if q.sum()<13:continue
            sg=np.s_[s[0].start+r0:s[0].stop+r0,s[1].start+c0:s[1].stop+c0];dodaj(g,q,sg,e['od'],e['do'],0,min(e['det'],int((hl==i).sum())))
    if tt:tk[g]=np.unique(np.round(inv(np.array(tt))*1e4).astype(int)[:,::-1],axis=0).ravel().tolist()
    G[g]['ha']=round(G[g]['ha']);G[g]['suma']=round(G[g]['suma']);G[g]['bs']=round(ne/max(1,len(O)),2);print(g,G[g],'požara',sum(1 for x in pol if x[0]==g),'bez snimka',ne)
# EFDA: požar u šumi, 30 m
with rasterio.open(D+'static/data/efda_opcine.tif' if os.path.exists(D+'static/data/efda_opcine.tif') else '/home/user/FOREST-UNA-SANA/static/data/efda_opcine.tif') as s:e=s.read(1);ea,ec=s.transform,s.crs
TT=pyproj.Transformer.from_crs(ec,32633,always_xy=True)
for g in range(1985,2017):
    m=e==100+g-1984;L,n=nd.label(nd.binary_dilation(m,disk(3)),np.ones((3,3)));L=np.where(m,L,0);uk=0
    for i,s in enumerate(nd.find_objects(L),1):
        q=L[s]==i;ha=q.sum()*.09
        if ha<.5:continue
        af=ea*rasterio.Affine.translation(s[1].start,s[0].start);rr=[];cx,cy=TT.transform(*(af*(q.shape[1]/2,q.shape[0]/2)))
        for gg,_ in rf.shapes(q.astype(np.uint8),mask=q,transform=af,connectivity=8):
            gg=shapely.transform(shape(gg).simplify(20,preserve_topology=True),lambda a:np.c_[TT.transform(a[:,0],a[:,1])])
            rr+=[k for k in(kod(r.coords) for r in[gg.exterior,*gg.interiors]) if k]
        r,c=int((Y0-cy)//20),int((cx-X0)//20);oo=int(opc[r,c])-1 if 0<=r<H and 0<=c<W else -1
        if rr:pol.append([g,0,0,round(ha,1),round(ha,1),1,oo,0,rr]);uk+=ha
    if round(uk):G[g]=dict(iz=1,ha=round(uk),suma=round(uk));print(g,round(uk),end=' ')
# 2016: Sentinel-2 arhiva za naše područje još nema snimaka pa ostaje gruba EFFIS granica
for x in effis():
    a=dt.date.fromordinal(x[1])
    if a.year!=2016:continue
    m=rf.rasterize([x[0].intersection(U)],(H,W),transform=A).astype(bool);r_,c_=np.where(m)
    if len(r_)<13:continue
    s=np.s_[r_.min():r_.max()+1,c_.min():c_.max()+1];q=m[s];rr=prsteni(q,rasterio.Affine(20,0,X0+c_.min()*20,0,-20,Y0-r_.min()*20),20,3000);ha=q.sum()*.04;o=np.bincount(opc[s][q],minlength=len(IME)+1);o[0]=0
    pol.append([2016,a.timetuple().tm_yday,max(a.timetuple().tm_yday,x[2]-dt.date(2015,12,31).toordinal()),round(ha,1),round((q&suma[s]).sum()*.04,1),2,int(o.argmax())-1,0,rr]);G.setdefault(2016,dict(iz=1,ha=0,suma=0))['ha']+=round(ha);G[2016]['suma']+=round((q&suma[s]).sum()*.04)
for g in range(2001,2017):
    q=np.unique(np.round(inv(P[god==g])*1e4).astype(int)[:,::-1],axis=0);tk[g]=q.ravel().tolist()
    if g not in G:G[g]=dict(iz=1,ha=0,suma=0)
pol.sort(key=lambda p:(p[0],-p[3]))
json.dump(dict(v=1,napravljeno=str(dt.date.today()),opcine=IME,godine={str(k):G[k] for k in sorted(G)},p=pol,t=tk),open(IZL,'w'),ensure_ascii=False,separators=(',',':'));print('\nKB',os.path.getsize(IZL)//1024,'požara',len(pol))

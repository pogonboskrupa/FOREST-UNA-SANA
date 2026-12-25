"""Mrlje nađene bez detekcije (rub.py) dodaju se u pozari_usk.json: samo dio kojeg još nema na karti te godine. Poslije vektor.py, prije provjereno.py.
VISINA=… python bezdet.py pozari_usk.json r2019.pkl …"""
import json,sys,pickle,datetime as dt,numpy as np,rasterio,rasterio.features as rf,shapely,os
from scipy import ndimage as nd
from shapely.geometry import shape
from rasterio.warp import reproject,Resampling
from zaj import A,H,W,X0,Y0,U,T,D,disk
F=sys.argv[1];j=json.load(open(F));IME=j['opcine'];suma=None
with rasterio.open(os.environ['VISINA']) as f:
    v=np.zeros((H,W),np.float32);reproject(np.where(f.read(1)==255,0,f.read(1)).astype(np.float32),v,src_transform=f.transform,src_crs=f.crs,dst_transform=A,dst_crs='EPSG:32633',resampling=Resampling.average);suma=v>=5
UM=rf.rasterize([U],(H,W),transform=A).astype(bool)
O_=json.load(open(D+'static/data/opcine_usk.geojson'))['features'];pr=lambda g:shapely.transform(shape(g),lambda a:np.c_[T.transform(a[:,0],a[:,1])])
opc=rf.rasterize([(pr(f['geometry']),IME.index(f['properties']['ime'])+1) for f in O_ if f['properties']['ime'] in IME],(H,W),transform=A,dtype=np.uint8)
def kod(c):
    lo,la=T.transform(*np.array(c)[:-1].T,direction='INVERSE');q=np.round(np.c_[la,lo]*1e5).astype(int);q=q[np.r_[True,np.any(np.diff(q,axis=0)!=0,axis=1)]]
    return np.vstack([q[:1],np.diff(q,axis=0)]).ravel().tolist() if len(q)>2 else None
def stari(g):
    M=np.zeros((H,W),bool)
    for p in j['p']:
        if p[0]!=g:continue
        G=[]
        for r in p[8]:
            q=np.cumsum(np.array(r).reshape(-1,2),0)/1e5
            if len(q)>2:G.append(shapely.Polygon(np.c_[T.transform(q[:,1],q[:,0])]))
        if not G:continue
        b=shapely.union_all([x.envelope for x in G]).bounds;c0,r0,c1,r1=max(0,int((b[0]-X0)//20)-1),max(0,int((Y0-b[3])//20)-1),min(W,int((b[2]-X0)//20)+2),min(H,int((Y0-b[1])//20)+2);s=np.zeros((max(1,r1-r0),max(1,c1-c0)),bool)
        for x in G:s^=rf.rasterize([x],s.shape,transform=A*rasterio.Affine.translation(c0,r0)).astype(bool)
        M[r0:r1,c0:c1]|=s
    return M
for f in sys.argv[2:]:
    R=pickle.load(open(f,'rb'));g=dt.date.fromordinal(R[0][0]['b']).year;M=stari(g);y0=dt.date(g,1,1).toordinal()-1;n0=ha0=sh0=0
    N=np.zeros((H,W),np.int32) # datum poslije
    P=np.zeros((H,W),np.int32)
    for o,w,k in sorted(R,key=lambda r:r[0]['b']):
        c0,r0,c1,r1=w;q=k&UM[r0:r1,c0:c1]&~M[r0:r1,c0:c1]&(N[r0:r1,c0:c1]==0);N[r0:r1,c0:c1][q]=o['b'];P[r0:r1,c0:c1][q]=o['a']
    D_=np.unique(N)[1:];OB=nd.find_objects(np.searchsorted(np.r_[0,D_],N))
    for b,ob in zip(D_,OB): # samo okvir tog datuma, ne cijela karta
        y_,x_=max(0,ob[0].start-6),max(0,ob[1].start-6);m=np.pad(nd.binary_opening(N[ob]==b,np.ones((2,2))),((ob[0].start-y_,6),(ob[1].start-x_,6)));L,n=nd.label(nd.binary_dilation(m,disk(4)),np.ones((3,3)));L=np.where(m,L,0)
        for i,s in enumerate(nd.find_objects(L),1):
            if s is None:continue
            q=L[s]==i
            if q.sum()<25:continue
            s=np.s_[s[0].start+y_:s[0].stop+y_,s[1].start+x_:s[1].stop+x_]
            # tanak ostatak uz već ucrtan požar = samo razlika u rubu, ne novi požar
            if nd.binary_erosion(np.pad(q,1),np.ones((3,3))).sum()<6:continue
            rr=[]
            for gg,_ in rf.shapes(q.astype(np.uint8),mask=q,transform=rasterio.Affine(20,0,X0+s[1].start*20,0,-20,Y0-s[0].start*20),connectivity=8):
                gg=shape(gg).simplify(14,preserve_topology=True)
                for r in [gg.exterior,*[h for h in gg.interiors if shapely.Polygon(h).area>3000]]:
                    k=kod(r.coords)
                    if k:rr.append(k)
            if not rr:continue
            ha=q.sum()*.04;sh=(q&suma[s]).sum()*.04;oo=np.bincount(opc[s][q],minlength=len(IME)+1);oo[0]=0;a=int(np.median(P[s][q]))
            j['p'].append([g,max(1,a+1-y0),int(b-y0),round(float(ha),1),round(float(sh),1),4,int(oo.argmax())-1,0,rr]);n0+=1;ha0+=ha;sh0+=sh
    G=j['godine'][str(g)];print(g,'bilo ha',G['ha'],'novo mrlja',n0,'ha',round(ha0),'od toga šuma',round(sh0));G['ha']=round(G['ha']+ha0);G['suma']=round(G['suma']+sh0)
j['p'].sort(key=lambda p:(p[0],-p[3]));json.dump(j,open(F,'w'),ensure_ascii=False,separators=(',',':'));print('KB',os.path.getsize(F)//1024,len(j['p']))

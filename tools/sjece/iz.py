"""Rezultat h.py (r.npz) → sjece_usk.tif (kod = godina − 2017, bez požara) i sume_usk.json (stanje šuma i plohe po općinama)."""
from g import *
import pyproj,shapely,rasterio.features as rf
from shapely.geometry import shape
from rasterio.io import MemoryFile
from rasterio.shutil import copy
z=np.load('sj/r.npz');g=z['g'].copy();g[z['fire']]=0
M=pyproj.Transformer.from_crs(4326,3857,always_xy=True);IN=pyproj.Transformer.from_crs(3857,4326,always_xy=True)
F=json.load(open(R+'opcine_usk.geojson'))['features'];IM=[f['properties']['ime'] for f in F]
op=rf.rasterize([(shapely.transform(shape(f['geometry']),lambda a:np.c_[M.transform(a[:,0],a[:,1])]),i+1) for i,f in enumerate(F)],(H,W),transform=tr).astype(int)
la=IN.transform(np.full(H,tr.c),tr.f+tr.e*(np.arange(H)+.5))[1];HA=np.repeat(((tr.a*np.cos(np.radians(la)))**2/1e4)[:,None],W,1).astype(np.float64)
g[op==0]=0;L,n=nd.label(g>0,np.ones((3,3)));
# po godini zasebne plohe, sitnije od 0,25 ha poslije rezanja granicom ispadaju
P=[]
for y in range(2018,2027):
    L,n=nd.label(g==y,np.ones((3,3)));ha=np.bincount(L.ravel(),HA.ravel());ha[0]=9
    g[(ha[L]<.2)&(g==y)]=0
    for q in np.argsort(-ha[1:])[:40]+1:
        if ha[q]<.5:break
        yy,xx=np.where(L==q);k=np.argmin((yy-yy.mean())**2+(xx-xx.mean())**2);lo,l=IN.transform(*(tr*(xx[k]+.5,yy[k]+.5)));P.append([y,round(l,5),round(lo,5),round(ha[q],1),int(op[yy[k],xx[k]])-1])
kod=np.where(op==0,255,np.where(g>0,g-2017,0)).astype(np.uint8)
# umanjeni nivo 4×: zadnja godina u ćeliji (prosjek kodova bi izmislio godinu)
v=np.where(kod==255,0,kod);o4=v[:H//4*4,:W//4*4].reshape(H//4,4,W//4,4).max((1,3));n4=(kod[:H//4*4,:W//4*4]==255).reshape(H//4,4,W//4,4).all((1,3));o4=np.where(n4,255,o4).astype(np.uint8)
pr=dict(width=W,height=H,count=1,dtype='uint8',crs='EPSG:3857',transform=tr,nodata=255)
with rasterio.open('sj/t.tif','w',driver='GTiff',tiled=True,**pr) as o:o.write(kod,1);o.build_overviews([4],Resampling.nearest)
with rasterio.open('sj/t.tif','r+',OVERVIEW_LEVEL=0) as o:assert o.shape==o4.shape;o.write(o4,1)
with rasterio.open('sj/t.tif') as s:copy(s,R+'sjece_usk.tif',driver='COG',compress='DEFLATE',level=9,blocksize=256,overviews='FORCE_USE_EXISTING')
S=np.nan_to_num(vis,nan=0)>=5;KV=[5,10,15,20,25,99];o=[]
for i,ime in enumerate(IM+['USK']):
    m=(op==i+1) if i<len(IM) else op>0;s=m&S;c=s&~np.isnan(cet);h=lambda q:round(float(HA[q].sum()))
    o.append(dict(ime=ime,ha=h(m),suma=h(s),visina=round(float((vis[s]*HA[s]).sum()/HA[s].sum()),1),vis=[h(s&(vis>=a)&(vis<b)) for a,b in zip(KV,KV[1:])],tip=[h(c&(cet<30)),h(c&(cet>=30)&(cet<70)),h(c&(cet>=70))],sj=[round(float(HA[m&(g==y)].sum())) for y in range(2018,2027)]))
json.dump(dict(god=list(range(2018,2027)),opcine=o,plohe=P),open(R+'sume_usk.json','w'),ensure_ascii=False,separators=(',',':'))
for q in o:print(q)
print(len(P),os.path.getsize(R+'sjece_usk.tif'),os.path.getsize(R+'sume_usk.json'))
with rasterio.open(R+'sjece_usk.tif',OVERVIEW_LEVEL=0) as s:a=s.read(1);print(s.shape,np.unique(a),(a==o4).all())

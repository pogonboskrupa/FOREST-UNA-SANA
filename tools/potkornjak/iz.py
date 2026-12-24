"""Nalaz (c.py) → potk_usk.tif (1–3 jačina) i potk_usk.json (mjesta + općine)."""
import sys
from g import *
from c import ucitaj,nalaz
import pyproj,shapely,rasterio.features as rf
from shapely.geometry import shape
from rasterio.shutil import copy
V,C,sj=ucitaj();D,L=nalaz(V,C,sj,9)
M=pyproj.Transformer.from_crs(4326,3857,always_xy=True);IN=pyproj.Transformer.from_crs(3857,4326,always_xy=True)
F=json.load(open(R+'opcine_usk.geojson'))['features'];IM=[f['properties']['ime'] for f in F]
op=rf.rasterize([(shapely.transform(shape(f['geometry']),lambda a:np.c_[M.transform(a[:,0],a[:,1])]),i+1) for i,f in enumerate(F)],(H,W),transform=tr).astype(int)
la=IN.transform(np.full(H,tr.c),tr.f+tr.e*(np.arange(H)+.5))[1];HA=np.repeat(((tr.a*np.cos(np.radians(la)))**2/1e4)[:,None],W,1)
L[op==0]=0
b=np.nanmedian(V[4:8],0);god=np.zeros((10,)+C.shape,np.float32)
for i in range(4,10):q=np.zeros(C.shape,np.float32);q[C]=np.nan_to_num(b-V[i]);god[i]=q
star=C&(np.nan_to_num(vis)>=15);yy0,xx0=np.mgrid[-4:5,-4:5];krug=yy0**2+xx0**2<=13.5;P=[];put=0
for q,s in enumerate(nd.find_objects(L),1):
    if s is None:continue
    m=L[s]==q;n=m.sum()
    if not n:continue
    yy,xx=np.where(m)
    if n>12:
        ev=np.sort(np.linalg.eigvalsh(np.cov(np.c_[yy,xx].T)));dug=np.sqrt(12*ev[1])
        if n/dug<4.2 and dug>4.5*np.sqrt(12*max(ev[0],.05)) :put+=n;L[s][m]=0;continue   # novi put / vlaka: uska i duga
    s2=tuple(slice(max(0,a.start-5),a.stop+5) for a in s);m2=L[s2]==q
    ok=nd.binary_dilation(m2,krug)&~m2&star[s2]
    k=np.argmin((yy-yy.mean())**2+(xx-xx.mean())**2);lo,l=IN.transform(tr.c+tr.a*(xx[k]+s[1].start+.5),tr.f+tr.e*(yy[k]+s[0].start+.5))
    od=2026
    while od>2023 and god[od-1-2017][s][m].mean()>=.03:od-=1
    P.append([round(l,5),round(lo,5),round(float(HA[s][m].sum()),1),int(op[yy[k]+s[0].start,xx[k]+s[1].start])-1,int(np.digitize(D[s][m].mean(),[.06,.09]))+1,od,round(float(HA[s2][ok].sum()),1)])
P=[p for p in P if p[3]>=0];P.sort(key=lambda p:-p[2]);J=(L>0)*D
kod=np.where(op==0,255,np.where(J>0,np.digitize(J,[.06,.09])+1,0)).astype(np.uint8)
v=np.where(kod==255,0,kod);o4=v[:H//4*4,:W//4*4].reshape(H//4,4,W//4,4).max((1,3));n4=(kod[:H//4*4,:W//4*4]==255).reshape(H//4,4,W//4,4).all((1,3));o4=np.where(n4,255,o4).astype(np.uint8)
pr=dict(width=W,height=H,count=1,dtype='uint8',crs='EPSG:3857',transform=tr,nodata=255)
with rasterio.open('pk/t.tif','w',driver='GTiff',tiled=True,**pr) as o:o.write(kod,1);o.build_overviews([4],Resampling.nearest)
with rasterio.open('pk/t.tif','r+',OVERVIEW_LEVEL=0) as o:o.write(o4,1)
with rasterio.open('pk/t.tif') as s:copy(s,R+'potk_usk.tif',driver='COG',compress='DEFLATE',level=9,blocksize=256,overviews='FORCE_USE_EXISTING')
o=[]
for i,ime in enumerate(IM+['USK']):
    m=(op==i+1) if i<len(IM) else op>0;p=[x for x in P if i==len(IM) or x[3]==i];o.append(dict(ime=ime,cet=round(float(HA[m&C].sum())),ha=round(sum(x[2] for x in p)),n=len(p)))
json.dump(dict(god=2026,opcine=o,mjesta=P),open(R+'potk_usk.json','w'),ensure_ascii=False,separators=(',',':'))
print(*o,sep='\n');print('izbačeno kao put ha',put*.0735);print(P[:8]);print([sum(p[5]==y for p in P) for y in(2023,2024,2025,2026)],[sum(p[4]==y for p in P) for y in(1,2,3)],os.path.getsize(R+'potk_usk.tif'),os.path.getsize(R+'potk_usk.json'))

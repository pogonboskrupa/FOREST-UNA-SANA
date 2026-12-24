import sys,json
from g import *
from PIL import Image,ImageDraw
import rasterio,pyproj;from rasterio.windows import Window;from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR')
z=np.load('sj/r.npz');g=z['g'];fire=z['fire'];god=[int(x) for x in sys.argv[1].split(',')];L,n=nd.label((g>0)&~fire&np.isin(g,god),np.ones((3,3)));v=np.bincount(L.ravel());v[0]=0;K=np.where((v>=int(sys.argv[2]))&(v<int(sys.argv[3])))[0];r=np.random.default_rng(int(sys.argv[4]));K=r.choice(K,min(10,len(K)),replace=False);ob=nd.find_objects(L)
SC={}
for p,m in json.load(open('scl.json')):
    q=m['properties']
    if '06'<=q['datetime'][5:7]<='09' and q['eo:cloud_cover']<25 and q.get('s2:nodata_pixel_percentage',0)<60:SC.setdefault((p.split('/')[3],q['datetime'][:4]),[]).append((q['eo:cloud_cover'],p,q['datetime'][5:10]))
M=pyproj.Transformer.from_crs(3857,32633,always_xy=True)
def chip(x,y,go):
    for t in('XK','WK','XL','WL'):
        for cl,p,d in sorted(SC.get((t,str(go)),[]))[:8]:
            with rasterio.open('/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/'+p+'TCI.tif') as s:
                a,b=~s.transform*(x,y)
                if not(60<a<s.width-60 and 60<b<s.height-60):break
                w=s.read(window=Window(int(a)-50,int(b)-50,100,100)).transpose(1,2,0)
                if (w==0).mean()>.02 or (w>240).mean()>.1:continue
                return Image.fromarray(np.clip(w*1.7,0,255).astype(np.uint8)).resize((230,230)),d
    return Image.new('RGB',(230,230)),''
def f(k):
    s=ob[k-1];m=L[s]==k;yy,xx=np.where(m);cy,cx=yy.mean()+s[0].start+.5,xx.mean()+s[1].start+.5;x,y=M.transform(*(tr*(cx,cy)));go=int(np.bincount(g[s][m]).argmax());o=[]
    for q in(go-1,go,min(go+1,2026)):
        im,d=chip(x,y,q);ImageDraw.Draw(im).text((4,4),f'{q}-{d}',fill='yellow');o.append(np.array(im))
    im=Image.fromarray(o[1].copy());dr=ImageDraw.Draw(im);sc=230/1000;c=np.cos(np.radians(44.8))
    e=m&~nd.binary_erosion(m)
    for a,b in zip(*np.where(e)):X=115+((b+s[1].start+.5)-cx)*tr.a*c*sc;Y=115+((a+s[0].start+.5)-cy)*tr.a*c*sc;dr.rectangle((X-2,Y-2,X+2,Y+2),outline='red')
    ImageDraw.Draw(im).text((4,214),f'{v[k]*.0737:.1f} ha',fill='white');return np.vstack([o[0],o[1],np.array(im),o[2]])
with ThreadPoolExecutor(10) as ex:Image.fromarray(np.hstack(list(ex.map(f,K)))).save(sys.argv[5])
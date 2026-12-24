"""Zajedničko: granica kantona, FIRMS detekcije, EFFIS poligoni, mreža 20 m (EPSG:32633). Pokretati iz tools/pozari, REPO = korijen data grane."""
import csv,json,datetime as dt,numpy as np,warnings;warnings.filterwarnings('ignore')
import shapely,pyproj
from shapely.geometry import shape
from scipy.cluster.hierarchy import fcluster,linkage
D='../../';T=pyproj.Transformer.from_crs(4326,32633,always_xy=True)
U=shapely.transform(shape(json.load(open(D+'static/data/usk_granica.geojson'))['features'][0]['geometry']),lambda a:np.c_[T.transform(a[:,0],a[:,1])])
def hot():
    R=[r for r in csv.DictReader(open(D+'paketi/pozari/firms.csv')) if r['tip'] in('0','')]
    x,y=T.transform([float(r['lo']) for r in R],[float(r['la']) for r in R]);t=np.array([dt.date.fromisoformat(r['datum']).toordinal()+int(r['utc'].zfill(4)[:2])/24 for r in R])
    P=np.c_[x,y];UB=shapely.buffer(U,500);k=shapely.contains_xy(UB,P[:,0],P[:,1]);return P[k],t[k],np.array([r['izvor'] for r in R])[k],np.array([float(r['frp'] or 0) for r in R])[k]
def skupine(P,t,m=900,dana=4):
    # povezivanje: ≤ m metara i ≤ dana
    X=np.c_[P/m,t[:,None]/dana];from scipy.spatial import cKDTree
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
    pr=cKDTree(X).query_pairs(1.0,p=np.inf,output_type='ndarray');n=len(X)
    return connected_components(coo_matrix((np.ones(len(pr)),(pr[:,0],pr[:,1])),(n,n)),directed=False)[1] if len(pr) else np.arange(n)

from rasterio.transform import Affine
X0,Y0,W,H=555000,5010700,4850,5560;A=Affine(20,0,X0,0,-20,Y0)
def effis():
    o=[]
    for f in json.load(open(D+'paketi/pozari/effis.geojson'))['features']:
        p=f['properties']
        if p.get('_sloj')!='ms:modis.ba.poly' or not p.get('FIREDATE'):continue
        g=shapely.make_valid(shapely.transform(shape(f['geometry']),lambda a:np.c_[T.transform(a[:,0],a[:,1])]))
        if not g.intersects(U):continue
        o.append((g,dt.date.fromisoformat(p['FIREDATE'][:10]).toordinal(),dt.date.fromisoformat((p.get('FINALDATE') or p['FIREDATE'])[:10]).toordinal(),p))
    return o
def disk(r):y,x=np.mgrid[-r:r+1,-r:r+1];return x*x+y*y<=r*r

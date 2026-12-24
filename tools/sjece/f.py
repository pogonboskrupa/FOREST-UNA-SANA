# požari iz aplikacije → maska po godini (na istoj mreži)
from g import *
import rasterio.features as rf,shapely,pyproj,collections
M=pyproj.Transformer.from_crs(4326,3857,always_xy=True)
def pozar():
    P=np.zeros((10,H,W),bool);G=collections.defaultdict(list)
    for p in json.load(open(R+'pozari_usk.json'))['p']:
        if p[0]<2017:continue
        q=[]
        for r in p[8]:a=np.cumsum(np.array(r).reshape(-1,2),0)/1e5;q.append(shapely.Polygon(np.c_[M.transform(a[:,1],a[:,0])]))
        q.sort(key=lambda x:-x.area);G[p[0]-2017]+=[(q[0],1)]+[(x,0 if q[0].contains(x.representative_point()) else 1) for x in q[1:]]
    for i,l in G.items():P[i]=rf.rasterize([x for x in l if x[1]],(H,W),transform=tr).astype(bool)
    return P

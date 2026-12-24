from d import *
import sys
with rasterio.open(R+'efda_opcine.tif') as s:
    e=np.zeros((H,W),np.uint8);reproject(s.read(1),e,src_transform=s.transform,src_crs=s.crs,dst_transform=tr,dst_crs=crs,resampling=Resampling.nearest)
    pok=np.zeros((H,W),np.uint8);
import json;from shapely.geometry import shape;import rasterio.features as rf,shapely,pyproj
M=pyproj.Transformer.from_crs(4326,3857,always_xy=True)
op=shapely.union_all([shapely.transform(shape(f['geometry']),lambda a:np.c_[M.transform(a[:,0],a[:,1])]) for f in json.load(open(R+'opcine5.geojson'))['features']]);pok=rf.rasterize([op],(H,W),transform=tr).astype(bool)
e=e.astype(int);uz,eg=e//50,e%50+1984;eg[e==0]=0
HA=.0737
for thr in(.09,.12,.16):
    g_,j=otkrij(thr);E=(eg>=2018)&(eg<=2024)&(uz!=2)&nd.binary_opening(eg>0,np.ones((2,2)))
    bl=nd.binary_dilation(g_>0,np.ones((3,3)));gm=nd.maximum_filter(g_,3)
    hv=[(g,round(E[eg==g].sum()*HA),round((bl&E&(eg==g)).sum()/max(1,(E&(eg==g)).sum()),2)) for g in range(2018,2025)]
    a=(g_>=2018)&(g_<=2024)&pok;ne=a&~nd.binary_dilation((eg>=2017),np.ones((3,3)));sam=a&nd.binary_dilation((eg>=2017),np.ones((3,3)));dg=(g_-nd.maximum_filter(np.where(eg>=2017,eg,0),3))[sam]
    print('prag',thr,'EFDA ha i udio pogođen',hv,'naše ha po god',[round((pok&(g_==g)).sum()*HA) for g in range(2018,2027)],'bez EFDA',round(ne.sum()/a.sum(),2),'razlika god',{k:round((dg==k).mean(),2) for k in(-2,-1,0,1,2)})

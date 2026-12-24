import sys,numpy as np,rasterio,json,os
from rasterio.transform import Affine
from rasterio.warp import reproject,Resampling
from scipy import ndimage as nd
R=os.environ['USF_DATA'].rstrip('/')+'/';G=list(range(2017,2027))
with rasterio.open(R+'visina_usk.tif') as s:v=s.read(1);tr=s.transform*Affine.scale(2);crs=s.crs
with rasterio.open(R+'cetinari_usk.tif') as s:c=s.read(1)
H,W=v.shape[0]//2,v.shape[1]//2;v=v[:H*2,:W*2];c=c[:H*2,:W*2]
f=lambda a:np.where(a==255,np.nan,a.astype(np.float32)).reshape(H,2,W,2)
with np.errstate(all='ignore'):
    import warnings;warnings.simplefilter('ignore');vis=np.nanmean(f(v),(1,3));cet=np.nanmean(f(c),(1,3))
A=np.stack([np.load(f'hist/{g}.npy').astype(np.float32) for g in G]);print(A.shape,(H,W))

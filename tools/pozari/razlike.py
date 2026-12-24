import sys
from obrisi import *
from PIL import Image,ImageDraw
from ljeto import G
import re
def main(ljeto,n,izl,poc=12,kr=45):
    S=scene();K=[]
    for g,a,b,p in effis():
        d=dt.date.fromordinal(a);doy=d.timetuple().tm_yday
        if d.year<2019 or (135<=doy<=290)!=ljeto:continue
        u=g.intersection(U);ob=shapely.union_all([q for q,o,k in G[d.year] if o-15<=doy<=k+15 and q.intersects(g)]);K.append((u.difference(ob).area/1e4,g,b,d))
    K.sort(key=lambda k:-k[0]);O=[]
    def f(k):
        r_,g,b,d=k;x0,y0,x1,y1=g.bounds;H2=max(260,min(400,int(max(x1-x0,y1-y0)/20)+60));cx,cy=(x0+x1)/2,(y0+y1)/2;w=H2
        for s in [s for s in S if b+(poc if ljeto else 1)<=s[0]<=b+kr and s[3]<60]:
            tx,ty=TL[s[1]];x=int((cx-tx)//20)-w//2;y=int((ty-cy)//20)-w//2
            if not(0<=x<5490-w and 0<=y<5490-w):continue
            q=lambda k_:rasterio.open(B+s[2]+k_+'.tif').read(1,window=Window(x,y,w,w))
            sc=q('SCL')
            if np.isin(sc,(0,3,8,9,10,11)).mean()>.12:continue
            A_=np.stack([q(k_).astype(np.float32) for k_ in('B12','B8A','B11')],-1);A_-=1000 if np.percentile(A_[...,0],.5)>=950 else 0
            im=Image.fromarray(np.clip(A_/np.array([3000,4200,3500])*255,0,255).astype(np.uint8)).resize((400,400));raw=im.copy();dr=ImageDraw.Draw(im);X=tx+x*20;Y=ty-y*20;z=400/w/20
            def lin(G_,c):
                for t in getattr(G_,'geoms',[G_]):
                    if t.geom_type=='Polygon':dr.line([((a-X)*z,(Y-b_)*z) for a,b_ in t.exterior.coords],fill=c,width=2)
            for q_,o,k_ in G[d.year]:
                if q_.intersects(shapely.box(X,Y-w*20,X+w*20,Y)) and abs(o-d.timetuple().tm_yday)<40:lin(q_,(255,240,0))
            lin(g,(0,255,255));dr.text((5,5),f'{d} fali {r_:.0f} od {g.area/1e4:.0f} | {dt.date.fromordinal(s[0])}',fill='white');return np.vstack([np.array(raw),np.array(im)])
        return None
    with ThreadPoolExecutor(8) as ex:O=[x for x in ex.map(f,K[:n]) if x is not None]
    Image.fromarray(np.hstack(O[:6])).save(izl);print(len(O),[round(k[0]) for k in K[:n]])
main(sys.argv[1]=='lj',8,sys.argv[2])

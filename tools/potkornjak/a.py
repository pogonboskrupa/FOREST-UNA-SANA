import sys
from g import *
z=np.load('sj/r.npz');sj=z['g'];fire=z['fire']
C=(vis>=10)&(np.nan_to_num(cet)>=60)   # zrela četinarska
print('četinari ha',C.sum()*.0735)
nm=A[:,1];r=np.stack([x-np.nanmedian(x[C]) for x in nm]);r=np.stack([np.where(C,x,np.nan) for x in r])
# signal u godini i: pad relativnog NDMI prema prosjeku prethodne 3 (ili manje) godine, prosjek 3×3 samo četinari
def gl(a):
    k=np.isfinite(a);return np.where(k,nd.uniform_filter(np.where(k,a,0).astype(np.float32),3)/np.maximum(nd.uniform_filter(k.astype(np.float32),3),.01),np.nan)
R=np.stack([gl(x) for x in r]);np.savez_compressed('pk/R.npz',R=R.astype(np.float16),C=C)
print('gubitak u četinarima ha/god',[round(((sj==y)&C).sum()*.0735) for y in range(2018,2027)])
for i in range(3,8):
    y=2017+i;d=np.nanmean(R[i-3:i],0)-R[i];ok=C&np.isfinite(d)&~((sj>0)&(sj<=y));fut=(sj>y)&(sj<=y+2)&ok;b=fut.sum()/ok.sum();o=[]
    for lo,hi in((-9,.0),(0,.02),(.02,.04),(.04,.06),(.06,.09),(.09,9)):
        k=ok&(d>=lo)&(d<hi);o.append((lo,round(k.sum()*.0735),round(fut[k].mean()/b,1) if k.sum() else None))
    print(y,'osnovna stopa %.2f %%'%(b*100),'(prag, ha, puta češće naredne 2 g.)',o)

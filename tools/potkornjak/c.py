import sys
import numpy as np;from scipy import ndimage as nd
def ucitaj():
    q=np.load('pk/R.npz');C=q['C'];V=q['R'][:,C].astype(np.float32);return V,C,np.load('sj/r.npz')['g']
def nalaz(V,C,sj,i,p=.045):
    b=np.nanmedian(V[max(0,i-5):i-1],0);d1=b-V[i];d0=b-V[i-1];D=np.zeros(C.shape,np.float32);D[C]=np.nan_to_num(np.clip(d1,-.2,.3));w=C.astype(np.float32)
    ok=(nd.uniform_filter(D,41)/np.maximum(nd.uniform_filter(w,41),.02))[C];s=sj[C]
    k=np.zeros(C.shape,bool);k[C]=(d1>=p)&(d0>=p*.35)&(d1-np.clip(ok,0,None)*1.2>=p*.75)&~((s>0)&(s<=2017+i))
    L,n=nd.label(k,np.ones((3,3)));v=np.bincount(L.ravel());v[0]=0;return np.where(v[L]>=4,D,0),L*(v[L]>=4)
if __name__=='__main__':
    V,C,sj=ucitaj();D,L=nalaz(V,C,sj,9);np.savez_compressed('pk/n.npz',D=D,L=L)
    v=np.bincount(L[L>0]);print('2026 ha',(D>0).sum()*.0735,'≥.06',(D>=.06).sum()*.0735,'≥.09',(D>=.09).sum()*.0735,'mrlja',(v>0).sum())

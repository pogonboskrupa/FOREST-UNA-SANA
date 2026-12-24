from d import *
from f import pozar

g_,j=otkrij(.12);P=pozar();fire=np.zeros((H,W),bool)
for i in range(1,10):
    m=g_==2017+i;pz=nd.binary_dilation(P[i]|P[i-1]&False,np.ones((3,3)));q=P[i-1]&m;fire|=m&(pz|(q&False))
print('ha/god sječa',[(g,round(((g_==g)&~fire).sum()*.0737),round(((g_==g)&fire).sum()*.0737)) for g in range(2018,2027)])
np.savez_compressed('sj/r.npz',g=g_,j=j,fire=fire)

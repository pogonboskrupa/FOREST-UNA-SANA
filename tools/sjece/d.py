from g import *
def otkrij(thr=.13,thv=.0):
    nv,nm=A[:,0],A[:,1];S=vis>=5;tip=np.where(np.nan_to_num(cet,nan=0)>=50,1,0);r=np.empty_like(nm);rv=np.empty_like(nv)
    for i in range(10):
        for t in(0,1):
            k=S&(tip==t);m=np.nanmedian(nm[i][k]);mv=np.nanmedian(nv[i][k]);q=tip==t;r[i][q]=nm[i][q]-m;rv[i][q]=nv[i][q]-mv
    r=np.stack([nd.uniform_filter(np.nan_to_num(x),2,origin=0)*.4+np.nan_to_num(x)*.6 for x in r]);bl=nd.uniform_filter((np.nan_to_num(vis)>=5).astype(np.float32),7)
    god=np.zeros((H,W),np.int16);jac=np.zeros((H,W),np.float32)
    SL={}
    for i in range(1,10):
        pr=np.median(r[max(0,i-3):i],0);prv=np.median(rv[max(0,i-3):i],0);prm=r[i-1]
        d=np.minimum(pr,prm+.03)-r[i]
        # suša obuhvati cijelu padinu, sječa samo komad: pad mora biti veći nego u okolnoj šumi (~700 m)
        w=(vis>=5).astype(np.float32);dc=np.clip(np.nan_to_num(d),-.3,.5);ok_=nd.uniform_filter(dc*w,27)/np.maximum(nd.uniform_filter(w,27),.05);dl=d-np.clip(ok_,0,None)*1.6
        T_=thr if i<9 else thr*1.35
        sl=(d>=thr*.55)&(dl>=thr*.5)&(pr>-.09)&((vis>=5)|(bl>.35))&(nm[i]<.3)
        if i<9:sl&=(pr-r[i+1])>=.35*thr
        SL[2017+i]=sl
        k=(dl>=T_*.85)&(d>=thr)&(pr>-.09)&(prv>-.06)&((vis>=5)|(bl>.35))&(d>jac)&(nm[i]<(.24 if i<9 else .12))
        if i<9:k&=(pr-r[i+1])>=.55*thr
        god[k]=2017+i;jac[k]=d[k]
    # najmanje 4 povezana piksela (~0,3 ha) iste ili susjedne godine
    m=god>0;L,n=nd.label(m,np.ones((3,3)));v=np.bincount(L.ravel());v[0]=0;god[v[L]<4]=0
    # rub livade/njive: suša posmeđi travu pa rubni pikseli „izgube krošnju” → prsten oko mrlje mora biti pretežno šuma
    L,n=nd.label(god>0,np.ones((3,3)));sf=(np.nan_to_num(vis)>=5)
    for q,s in enumerate(nd.find_objects(L),1):
        s=tuple(slice(max(0,a.start-3),a.stop+3) for a in s);mm=L[s]==q;rg=nd.binary_dilation(mm,np.ones((3,3)),2)&~mm;yr=np.bincount(god[s][mm]).argmax();ud=sf[s][rg].mean()
        if ud<((.72 if yr==2026 else .6) if mm.sum()<14 else (.55 if yr==2026 else .45)):god[s][mm]=0
    # potvrđena mrlja se širi do svog ruba (slabiji pad koji se naslanja na nju, najviše ~3 piksela)
    for y,sl in SL.items():
        m=nd.binary_dilation(god==y,np.ones((3,3)),3,mask=(sl&(god==0))|(god==y));god[m&(god==0)]=y
    jac[god==0]=0
    return god,jac

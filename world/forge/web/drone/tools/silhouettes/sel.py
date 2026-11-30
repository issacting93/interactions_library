import json,re,io,numpy as np,cairosvg
from PIL import Image
R=json.load(open('plan_rolls.json'))
def flat(s):
    s=re.sub(r'fill="[^"]*"','fill="#000"',s)
    return s.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ',1) if 'xmlns' not in s else s
def ras(s,n=96):
    png=cairosvg.svg2png(bytestring=flat(s).encode(),output_width=n,output_height=n,background_color='white')
    a=np.array(Image.open(io.BytesIO(png)).convert('L'))<128; return a
def feat(a):
    ys,xs=np.nonzero(a); 
    if len(xs)<20: return None
    n=a.shape[0]; fill=a.mean(); w=(xs.max()-xs.min())/n; h=(ys.max()-ys.min())/n
    # width profile in 6 bands
    prof=[a[int(i*n/6):int((i+1)*n/6)].any(0).sum()/n for i in range(6)]
    # holes: count of enclosed background pixels fraction
    from scipy import ndimage
    lab,k=ndimage.label(~a); edge=set(lab[0])|set(lab[-1])|set(lab[:,0])|set(lab[:,-1])
    holes=sum((lab==i).sum() for i in range(1,k+1) if i not in edge)/a.size
    return np.array([fill*4,w,h,holes*8]+prof)
F=[];ok=[]
for i,r in enumerate(R):
    a=ras(r['svg']); f=feat(a)
    if f is not None: F.append(f); ok.append(i)
F=np.array(F); print(len(F))
# hero feature set
H=json.load(open("plan_heroes.json"))
json.dump({'ok':ok,'F':F.tolist()},open('feat.json','w'))
HF=np.array([feat(ras(h['svg'])) for h in H])
mu=F.mean(0); sd=F.std(0)+1e-6
Z=(F-mu)/sd; HZ=(HF-mu)/sd
dh=np.min(np.linalg.norm(Z[:,None]-HZ[None],axis=2),axis=1)
order=np.argsort(dh)
near=list(order[:60])           # closest to the keeps
rest=[i for i in range(len(Z)) if i not in near]
# farthest-point spread among the rest, to see range
sel=list(near); 
cand=rest
while len(sel)<100 and cand:
    d=[min(np.linalg.norm(Z[c]-Z[s]) for s in sel) for c in cand]
    j=int(np.argmax(d)); sel.append(cand.pop(j))
json.dump({'sel':[int(ok[i]) for i in sel],'dh':[float(dh[i]) for i in sel]},open('sel.json','w'))
print(len(sel),dh[near].max())

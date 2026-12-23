import gzip,struct,numpy as np
from scipy.sparse import coo_matrix,csgraph
def read():
 with gzip.open('render/source/italia.bin') as f:
  while data:=f.read(44):
   name,group,n,l=struct.unpack('<24s12sII',data)
   dec=lambda s:s.strip(b'\0').decode()
   xyz=np.frombuffer(f.read(n*6),'<i2').reshape(-1,3)
   norm=np.frombuffer(f.read(n*6),'<i2').reshape(-1,3)
   tri=np.frombuffer(f.read(l*2),'<u2').reshape(-1,3)
   ao=np.frombuffer(f.read(n+n%2),'u1')[:n]
   yield dec(name),dec(group),xyz,norm,tri,ao
def parts(points,tri):
 _,rev=np.unique(points,axis=0,return_inverse=True)
 rev=rev.reshape(-1)
 idx=rev[tri]
 m=coo_matrix((np.ones(idx.size),(idx.ravel(),np.roll(idx,1,axis=1).ravel())),shape=(rev.max()+1,)*2)
 count,labels=csgraph.connected_components(m,directed=False)
 return labels[rev][tri[:,0]]
if __name__=='__main__':
 for name,g,v,n,t,ao in read():
  p=v/14000
  if g not in ('main','wheel_fl','wheel_fr') and name!='tire': continue
  print(name,g,len(v),len(t),p.min(0).round(2),p.max(0).round(2))
  if g!='main' or name not in ('body','glass','trim','interior_light','leather','carpet','plastic_gray','chrome','metal'):continue
  bin=parts(v,t)
  for i,j in sorted(enumerate(np.bincount(bin)),key=lambda x:-x[1])[:90]:
   q=p[t[bin==i]].reshape(-1,3)
   x,y,z=q.mean(0)
   if x<.45 or abs(z)>.98 or j<10:continue
   print(' ',i,j,q.min(0).round(3),q.max(0).round(3))

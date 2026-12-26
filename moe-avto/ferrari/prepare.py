from parts import read, parts, np, struct, gzip
# Geometry from the credited three.js Ferrari asset. Preserve original material split and occlusion.
def export(name,group,v,n,t,ao):
 f.write(struct.pack('<24s12sII',name.encode(),group.encode(),len(v),t.size))
 for data,dtype in [(v,'<i2'),(n,'<i2'),(t,'<u2'),(ao,'u1')]:f.write(data.astype(dtype).tobytes())
 if len(v)%2:f.write(b'\0')
with gzip.open('public/mesh/458.bin','wb',compresslevel=5) as f:
 for name,g,v,n,t,ao in read():
  if name=='blue':continue
  if g!='main' or name in ('brakes','lights','lights_red','yellow_trim','leds','glass','grills','wipers') or name.startswith('steering'):
   export(name,g,v,n,t,ao);continue
  idx=parts(v,t)
  mask=np.zeros(len(t),dtype=int)
  for i in np.unique(idx):
   q=v[t[idx==i]].reshape(-1,3)/14000
   x,y,z=q.mean(0)
   if abs(x)>.655 and q[:,2].min()>-.74 and q[:,2].max()<.56 and y>.295:
    mask[idx==i]=1 if x<0 else 2
  for num,label in enumerate(['main','door_l','door_r']):
   tri=t[mask==num]
   if not len(tri):continue
   ids,indices=np.unique(tri,return_inverse=True)
   export(name,label,v[ids],n[ids],indices.reshape(-1,3),ao[ids])
   if num:print(name,label,len(tri))
 # Stationary calipers, separate from the rotating discs.
 for k in [-1,1]:
  for z in [1.495,-1.155]:
   lat,lon=np.meshgrid(np.linspace(-np.pi/2,np.pi/2,12),np.arange(16)*2*np.pi/16)
   d=np.stack([np.cos(lat)*np.cos(lon),np.sin(lat),np.cos(lat)*np.sin(lon)],-1).reshape(-1,3)
   v=np.sign(d)*np.abs(d)**.56*[.024,.111,.041]+[k*.883,.357,z+(-.139 if z>0 else .139)]
   a=np.arange(192).reshape(16,12)[:,:-1,None]
   t=((a+[0,1,12,1,13,12])%192).reshape(-1,3)
   export('caliper','hub_'+('r' if z>0 else 'f')+('l' if k<0 else 'r'),v*14000,d*32760,t,np.ones(192)*230)

"""Builds public/city.bin: python3 tools/city.py <dir with Overture parquet extracts> <out>
Overture Maps 2026-12-16.0, (c) OpenStreetMap contributors, Overture Maps Foundation (ODbL).
Extracts: segment, building, building_part, water, land_use, land, infrastructure (theme bbox queries)."""
import sys,json,gzip,struct,math,random,collections
import numpy as np,shapely,pyarrow.parquet as pq
from shapely import STRtree
from shapely.geometry import box,Point,LineString,Polygon,MultiLineString
from shapely.ops import unary_union,linemerge
SRC,OUT=sys.argv[1:3];random.seed(7);rng=np.random.default_rng(7)
W,S,E,N=69.225,41.287,69.300,41.336
lon0,lat0=(W+E)/2,(S+N)/2;KX=111320*math.cos(math.radians(lat0));KZ=111060
def flat(g):return shapely.transform(g,lambda c:np.stack([(c[:,0]-lon0)*KX,-(c[:,1]-lat0)*KZ],1))
X,Z=(E-W)/2*KX,(N-S)/2*KZ;AREA=box(-X,-Z,X,Z)
def rows(t,cols):
 T=pq.read_table(f'{SRC}/{t}.parquet',columns=['geometry']+cols).to_pydict();g=flat(shapely.from_wkb(T.pop('geometry')))
 return [(q,{k:v[i] for k,v in T.items()}) for i,q in enumerate(g) if q.intersects(AREA)]
name=lambda r:(r['names'] or {}).get('primary') if r.get('names') else None
def polys(g):
 g=shapely.make_valid(g) if not g.is_valid else g
 return [p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon']
print('extent',2*X,2*Z)
def order(P):
 c=np.asarray(P,float).reshape(-1,2);cell=np.floor((c+[X,Z])/160).astype(int);return np.lexsort((c[:,1],np.where(cell[:,1]%2,-cell[:,0],cell[:,0]),cell[:,1]))

# --- roads: split at connectors, keep the drivable network in one strongly connected piece
CLS={'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3,'unclassified':4,'residential':4,'living_street':4,'service':5}
WIDTH=[13.5,12,10,8,6,4]
nodes={};npos=[];edges=[];paths=[];rails=[]
for g,r in rows('segment',['subtype','class','names','connectors','access_restrictions']):
 if g.geom_type!='LineString':continue
 c=r['class']
 if r['subtype']=='rail':
  if c=='standard_gauge':rails+= [p for p in (lambda q:q.geoms if hasattr(q,'geoms') else [q])(g.intersection(AREA)) if p.geom_type=='LineString' and p.length>30]
  continue
 if c in('footway','pedestrian','path','cycleway'):
  if g.length>28 and AREA.contains(g):paths.append(g.simplify(.8))
  continue
 if c not in CLS or not AREA.contains(g):continue
 one=0
 for a in r['access_restrictions'] or []:
  w=a.get('when') or {}
  if a.get('access_type')=='denied' and w.get('heading') and not w.get('mode') and not w.get('using'):one=1 if w['heading']=='backward' else -1
 cs=sorted((k['at'],k['connector_id']) for k in r['connectors']);L=g.length
 for (a,i),(b,j) in zip(cs,cs[1:]):
  q=shapely.ops.substring(g,a,b,normalized=True).simplify(.6)
  if q.length<.5:continue
  if one<0:q=q.reverse();i,j=j,i
  for k,p in ((i,q.coords[0]),(j,q.coords[-1])):
   if k not in nodes:nodes[k]=len(npos);npos.append(p)
  edges.append([nodes[i],nodes[j],CLS[c],abs(one),name(r),q])
import scipy.sparse as sp
def core(sel):
 a=[];b=[]
 for e in sel:
  a.append(e[0]);b.append(e[1])
  if not e[3]:a.append(e[1]);b.append(e[0])
 n,l=sp.csgraph.connected_components(sp.csr_matrix((np.ones(len(a)),(a,b)),shape=(len(npos),)*2),directed=True,connection='strong')
 big=collections.Counter(l[a]).most_common(1)[0][0];return l==big
ok=core([e for e in edges if e[2]<=4])
edges=[e for e in edges if e[2]<=4 or e[5].length>16]
for e in edges:e.append(bool(e[2]<=4 and ok[e[0]] and ok[e[1]]))
print('edges',len(edges),'drivable',sum(e[6] for e in edges),'paths',len(paths))
names=sorted({e[4] for e in edges if e[4] and e[2]<=4});nid={n:i for i,n in enumerate(names)}
roadarea=unary_union([e[5].buffer(WIDTH[e[2]]/2+.6,quad_segs=2,cap_style='flat') for e in edges if e[2]<=4])
shapely.prepare(roadarea)

# --- ground cover
water=[];greens=[];plazas=[];woods=[]
for g,r in rows('water',['class','subtype']):
 g=g.intersection(AREA);w={'canal':9,'river':12,'stream':3}.get(r['class'],0)
 if r['class'] in('swimming_pool','ditch','drain','waterfall'):continue
 if g.geom_type in('LineString','MultiLineString'):
  if w:water.append(g.buffer(w/2,quad_segs=2,cap_style='flat'))
 else:water+=polys(g)
water=[p for p in polys(unary_union(water).buffer(.2)) if p.area>60]
for g,r in rows('land_use',['class','names']):
 g=g.intersection(AREA);c=r['class']
 if g.geom_type not in('Polygon','MultiPolygon'):continue
 if c in('park','garden','theme_park','grass','meadow','cemetery','golf_course','recreation_ground','village_green','stadium'):greens+=[(p,c) for p in polys(g)]
 if c in('pedestrian','plaza'):plazas+=polys(g)
for g,r in rows('land',['subtype','class']):
 if g.geom_type in('Polygon','MultiPolygon') and r['subtype'] in('forest','grass','shrub'):
  for p in polys(g.intersection(AREA)):
   greens.append((p,r['class']))
   if r['subtype']=='forest':woods.append(p)
W_=unary_union(water);shapely.prepare(W_)
green=[p.simplify(.9) for p in polys(unary_union([p for p,_ in greens]).difference(W_)) if p.area>70]
plaza=[p.simplify(.6) for p in polys(unary_union(plazas).difference(W_))if p.area>60]
water=[p.simplify(.7) for p in water]

# --- buildings
B=[]
def height(r,a,g):
 h=r.get('height');f=r.get('num_floors');c=r.get('class')
 if h and h>2:return h
 if f and f>0:return min(190,f*3.3+1.2)
 q=random.random()
 if c in('roof','shelter','carport'):return 3.6
 if c in('apartments','dormitory'):return 13.8 if q<.6 else 16.5 if q<.85 else 28
 if c in('garage','garages'):return 3
 if a>2600:return 10+q*7
 if a>900:return 8+q*6
 if a>420:
  mr=g.minimum_rotated_rectangle;x=list(mr.exterior.coords);s=[math.dist(x[0],x[1]),math.dist(x[1],x[2])]
  return 13.8 if max(s)>38 and 9<min(s)<18 else 5+q*5
 return 3.4+q*2.2 if a<160 else 4+q*3.4
raw=rows('building',['height','num_floors','class','names']);parts=rows('building_part',['height','num_floors'])
tree=STRtree([g for g,_ in parts])
for g,r in raw:
 for p in polys(g):
  a=p.area
  if a<34 or not AREA.contains(p.centroid):continue
  if a>300:
   hit=[parts[i] for i in tree.query(p,predicate='intersects') if parts[i][0].representative_point().within(p)]
   if sum(q.area for q,_ in hit)>.72*a and any(s['height'] or s['num_floors'] for _,s in hit):
    for q,s in hit:
     for k in polys(q):
      if k.area>20:B.append((k,height({**r,**{x:y for x,y in s.items() if y}},k.area,k),r['class'],a))
    continue
  B.append((p,height(r,a,p),r['class'],a))
out=[]
for p,h,c,a in B:
 q=Polygon(p.exterior).simplify(.55 if a<400 else .8)
 if q.geom_type!='Polygon' or not q.is_valid or q.area<25:q=Polygon(p.exterior)
 q=shapely.geometry.polygon.orient(q,1);k=list(q.exterior.coords)[:-1]
 if len(k)>250:q=q.simplify(2.5);k=list(q.exterior.coords)[:-1]
 kind=0 if h<8 and a<420 else 2 if h>38 else 1
 if c in('mosque','church','cathedral'):kind=3
 out.append((k,h,kind))
out=[out[i] for i in order([k[0] for k,_,_ in out])]
print('buildings',len(out),'verts',sum(len(k) for k,_,_ in out),'tall',sum(h>38 for _,h,_ in out))
BU=STRtree([p for p,_,_,_ in B])

# --- trees: surveyed ones, tree rows, then parks and avenues
T=[]
def free(pts,pad=1.6):
 if not len(pts):return pts
 g=shapely.points(pts);bad=set(BU.query(g,predicate='dwithin',distance=pad)[0].tolist());near=shapely.contains(roadarea,g)|shapely.contains(W_,g)|~shapely.contains(AREA,g)
 return np.array([p for i,p in enumerate(pts) if i not in bad and not near[i]]).reshape(-1,2)
pt=[];row=[]
for g,r in rows('land',['class']):
 if r['class']=='tree' and g.geom_type=='Point':pt.append((g.x,g.y))
 if r['class']=='tree_row' and g.geom_type=='LineString':row+=[g.interpolate(d).coords[0] for d in np.arange(0,g.length,7.5)]
T+=[np.array(pt),np.array(row)]
def scatter(p,per):
 n=int(p.area/per)
 if n<1:return np.zeros((0,2))
 x0,y0,x1,y1=p.bounds;q=rng.random((int(n*(x1-x0)*(y1-y0)/p.area)+1,2))*[x1-x0,y1-y0]+[x0,y0];return q[shapely.contains_xy(p,q)]
wood=unary_union(woods);T.append(free(np.concatenate([scatter(p,75) for p in polys(wood)])))
T.append(free(np.concatenate([scatter(p,210) for p in green if p.area>600])))
ave=[]
for e in edges:
 if e[2] in(1,2,3) and e[5].length>25:
  for s in(-1,1):
   o=e[5].offset_curve(s*(WIDTH[e[2]]/2+5.4))
   for q in (o.geoms if hasattr(o,'geoms') else [o]):
    if q.length>10:ave+=[q.interpolate(d).coords[0] for d in np.arange(5,q.length,13 if e[2]<3 else 17)]
T.append(free(np.array(ave)))
yard=[]
for p,h,c,a in B:
 if a>420 and rng.random()<.55:
  for q in rng.random((3,2)):
   d=p.exterior.interpolate(q[0],normalized=True);t=q[1]*6.28;yard.append((d.x+math.cos(t)*7,d.y+math.sin(t)*7))
T.append(free(np.array(yard),2.4))
T=np.concatenate([t.reshape(-1,2) for t in T]);_,u=np.unique((T/6.4).round(),axis=0,return_index=True);T=T[np.sort(u)]
T=T[order(T)]
print('trees',len(T))

# --- metro
seen={};
for g,r in rows('infrastructure',['class','names']):
 if r['class']=='subway_station' and name(r) and AREA.contains(g.centroid):seen.setdefault(name(r),[round(g.centroid.x,1),round(g.centroid.y,1)])

# --- pack: little endian, coordinates in 0.1 m
def i16(a):
 # running differences (they wrap around in 16 bits): neighbours are close, so this packs well
 q=np.clip(np.round(np.asarray(a,float).reshape(-1,2)*10),-32767,32767).astype(np.int64)
 return np.diff(q,axis=0,prepend=0).astype('<i2').reshape(-1)
bufs=[];head={'x':round(X,1),'z':round(Z,1),'origin':[lon0,lat0],'k':[KX,KZ],'names':names,'metro':seen,'width':WIDTH,'b':{}};off=0
def put(k,a):
 global off
 b=a.tobytes();b+=b'\0'*(-len(b)%4);head['b'][k]=[off,len(a),a.dtype.str[1:]];bufs.append(b);off+=len(b)
def lines(k,L):
 put(k+'n',np.array([len(l) for l in L],'<u2'));c=np.concatenate([np.asarray(l) for l in L]);put(k+'p',i16(c))
put('node',i16(npos))
lines('road',[list(e[5].coords) for e in edges])
put('edge',np.array([[e[0],e[1]] for e in edges],'<u2').reshape(-1));assert len(npos)<65536
put('meta',np.array([e[2]|e[3]<<3|e[6]<<4 for e in edges],'u1'))
put('name',np.array([nid.get(e[4],65535) if e[2]<=4 else 65535 for e in edges],'<u2'))
lines('path',[list(p.coords) for p in paths]);lines('rail',[list(p.simplify(.8).coords) for p in rails])
lines('bld',[k for k,_,_ in out]);put('bldh',np.array([min(65535,h*10) for _,h,_ in out],'<u2'));put('bldk',np.array([k for *_,k in out],'u1'))
def area(k,P):
 rings=[];first=[]
 for p in P:
  first.append(1);rings.append(list(shapely.geometry.polygon.orient(p,1).exterior.coords)[:-1])
  for h in p.interiors:
   if Polygon(h).area>40:first.append(0);rings.append(list(h.coords)[:-1])
 lines(k,rings);put(k+'f',np.array(first,'u1'))
area('green',green);area('water',water);area('plaza',plaza)
put('tree',i16(T))
j=json.dumps(head,ensure_ascii=False,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
z=gzip.compress(b'RMC1'+struct.pack('<I',len(j))+j+b''.join(bufs),9,mtime=0)
open(OUT,'wb').write(z);print('KB',len(z)>>10,'raw',off>>10,{k:v[1] for k,v in head['b'].items()})

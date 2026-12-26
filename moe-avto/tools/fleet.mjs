// Converts the source car models to the app format: node tools/fleet.mjs <sources> <out> [car...]
// Sources and licences are listed in public/credits.txt. Needs: @gltf-transform/core, /extensions, meshoptimizer, three, three-mesh-bvh, sharp.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
const home=process.env.MODULES||process.cwd(),need=createRequire(home+'/x.js')
const esm={three:'three/build/three.module.js','three-mesh-bvh':'three-mesh-bvh/src/index.js'},load=n=>import(pathToFileURL(esm[n]?home+'/node_modules/'+esm[n]:need.resolve(n)))
const {NodeIO}=await load('@gltf-transform/core'),{ALL_EXTENSIONS}=await load('@gltf-transform/extensions')
const {MeshoptSimplifier}=await load('meshoptimizer/simplifier').catch(()=>load('meshoptimizer'))
const T=await load('three'),{MeshBVH}=await load('three-mesh-bvh'),sharp=(await load('sharp')).default
await MeshoptSimplifier.ready
const [,,SRC,OUT,...only]=process.argv,SCALE=8000
const back=([x,y,z])=>[-x,y,-z],webots=([x,y,z])=>[-y,z,-x]
const mixs=(a,b,v)=>{v=Math.min(1,Math.max(0,(v-a)/(b-a)));return v*v*(3-2*v)}
const has=(s,...a)=>a.some(k=>s.includes(k))

const cars={
 xceed:{file:'suv/scene.gltf',turn:back,wheels:{r:.332,x:.78,z:null,w:.14},plates:1,
  budget:{body:34000,black:12000,gloss:7000,chrome:7000,seats:4500,interior:2500,glass:4000,alloy:26000,metal:3000,tire:9000,disc:1600,lamp:3500,lens:4500,rest:1200},
  role(n,m,c,wheel){
   if(m==='tire')return 'tire'
   if(wheel)return has(n,'wheelbrake')?'caliper':m==='metal_brush_cirular'?'disc':m==='metal_rough'?'metal':m==='chrome'?'gloss':'alloy'
   return {carpaint_metalic_green:'body',chrome:'chrome',chromerough:'chrome',chromeBumpA:'chrome',reflectBumpG:'chrome',plastic_shiny_black:'gloss',metal_black:'gloss',
    glass_clear:Math.abs(c[2])>1.4&&c[1]<.95?'cover':'glass',glass_red:'lens',glass_red_bumpB:'lens',red_illum:'tail',red_illumB:'tail',glass_bumpA:'chrome',glass_bumpL:'lamp',glass_bumpG:'lamp',
    material_22:'drl',plate:'plate',leather_grey:'seats',seats:'seats',material:'interior',intD:'interior',plastic_rough_black_plus:'interior'}[m]??'black'
  }},
 concept:{file:'concept.glb',turn:back,wheels:{r:.388,x:.99,z:null,w:.16},plates:1,front:[0,.33,-2.47],
  budget:{body:38000,black:9000,gloss:15000,glass:6000,seats:4200,interior:5000,alloy:22000,tire:4000,rest:2000,caliper:3000},
  role(n,m,c,wheel){
   if(has(m,'Tire'))return 'tire'
   if(n==='License Plate')return 'plate'
   return {'Paint 1 Carmine':'body','Paint 2 Carmine':'gloss',Glass:'glass','Interior 3 Carmine':'seats','Interior 1':'interior','Interior 2':'interior','Panel Sides':'interior',Floormat:'interior',Dashboard:'interior',Hardware:'metal',
    Signallight:'tail',Brakelight:'tail',Headlight:'drl',Mirror:'chrome',Rim2:'metal',Rim1:'alloy',Brake:'caliper',Disc:'disc',Mechanical:wheel?'metal':'black'}[m]??'black'
  }},
 sprinter:{file:'sprinter.glb',extra:'sprinter-lights.glb',turn:webots,ground:-.36,wheels:{make:'steel',r:.36,x:.85,at:[-4.325,0],w:.125},
  plates:[[0,.60,-5.32],[0,.72,1.665]],
  budget:{body:44000,black:20000,glassy:7000,chrome:3500,rest:1600},
  role:n=>/Simple_[012]$/.test(n)?'body':/_4$/.test(n)?'glassy':/Lights_[0]/.test(n)?'drl':/Lights_(1|2)$/.test(n)?'amber':/Lights/.test(n)?'tail':/Simple_5|Logos_1[12]/.test(n)?'chrome':/Simple_9$/.test(n)?'gloss':'black'},
 model3:{file:'tesla.glb',turn:webots,ground:-.345,keepUV:true,wheels:{make:'turbine',r:.345,x:.80,at:[-2.94,0],w:.12},
  plates:[[0,.505,-3.735],[0,.765,.925]],budget:{rest:99999},
  role:n=>has(n,'Wheel')?null:has(n,'Coachwork')?'atlas':has(n,'Windows')?'glass':has(n,'FrontLights')?'cover':'details'},
}

function smoothNormals(p,crease=.6){
 const n=p.length/3,N=new Float32Array(p.length),fn=[],key=new Map(),cos=Math.cos(crease)
 for(let t=0;t<n;t+=3){
  const a=t*3,u=[0,1,2].map(k=>p[a+3+k]-p[a+k]),v=[0,1,2].map(k=>p[a+6+k]-p[a+k])
  fn.push([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]])
  for(let k=0;k<3;k++){const q=[0,1,2].map(i=>Math.round(p[a+k*3+i]*2e4)).join();(key.get(q)??key.set(q,[]).get(q)).push(t+k)}
 }
 const un=fn.map(f=>{const l=Math.hypot(...f)||1;return f.map(x=>x/l)})
 for(const list of key.values())for(const i of list){
  const a=un[i/3|0];let s=[0,0,0]
  for(const j of list){const b=un[j/3|0];if(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]>=cos)s=s.map((x,k)=>x+fn[j/3|0][k])}
  const l=Math.hypot(...s)||1;s.forEach((x,k)=>N[i*3+k]=x/l)
 }
 return N
}
// Wheels for the two sources that ship without usable ones. Built for the left side (x<0), hub at the origin.
function makeWheel(kind,R,w){
 const parts={},add=(role,geo,m)=>{const g=(geo.index?geo.toNonIndexed():geo.clone());if(m)g.applyMatrix4(m);(parts[role]??=[]).push(g.attributes.position.array)}
 const lathe=(pts,seg=96)=>{const g=new T.LatheGeometry(pts.map(([r,x])=>new T.Vector2(r,x)),seg);return g.rotateZ(Math.PI/2)} // axis -> -x outward
 const rim=kind==='steel'?.215:.243
 add('tire',lathe([[rim-.005,-w*.86],[rim+.02,-w*.98],[R*.80,-w*1.02],[R*.93,-w*.98],[R*.985,-w*.84],[R,-w*.6],[R,w*.6],[R*.985,w*.84],[R*.93,w*.98],[R*.80,w*1.02],[rim+.02,w*.98],[rim-.005,w*.86]]))
 add('alloy',lathe([[rim-.012,-w*.8],[rim-.022,-w*.4],[rim-.026,w*.55],[rim-.012,w*.82],[rim+.006,w*.90],[rim+.012,w*.96],[rim+.004,w*.99],[rim-.004,w*.95]]))
 add('disc',lathe([[.07,w*.05],[kind==='steel'?.15:.178,w*.05],[kind==='steel'?.15:.178,-w*.16],[.07,-w*.16]],72))
 const ex=(shape,depth,x,bevel=.006,cs=10)=>{const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:cs});return g.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(0,1,0),new T.Vector3(-1,0,0)).setPosition(-x,0,0))}
 if(kind==='steel'){
  const s=new T.Shape().absarc(0,0,rim-.018,0,Math.PI*2)
  for(let i=0;i<12;i++){const a=i*Math.PI/6,h=new T.Path();h.absellipse(Math.cos(a)*.150,Math.sin(a)*.150,.020,.015,0,Math.PI*2,true,a);s.holes.push(h)}
  const c=new T.Path();c.absarc(0,0,.055,0,Math.PI*2,true);s.holes.push(c)
  add('alloy',ex(s,.010,w*.42,.004,40))
  add('alloy',lathe([[.0,w*.66],[.050,w*.66],[.064,w*.60],[.070,w*.42]],64))
  for(let i=0;i<6;i++){const a=i*Math.PI/3+.3;add('metal',new T.CylinderGeometry(.0105,.0115,.03,12).rotateZ(Math.PI/2).translate(-w*.62,Math.sin(a)*.088,Math.cos(a)*.088))}
 }else{
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5,s=new T.Shape(),pt=(r,t)=>[Math.cos(a+t)*r,Math.sin(a+t)*r]
   s.moveTo(...pt(.045,-.32));s.quadraticCurveTo(...pt(.14,-.02),...pt(rim-.006,-.02));s.lineTo(...pt(rim-.006,.17));s.quadraticCurveTo(...pt(.15,.15),...pt(.045,.36))
   add('alloy',ex(s,.016,w*.60,.005))
  }
  add('alloy',lathe([[0,w*.80],[.030,w*.80],[.036,w*.77],[.056,w*.74],[.062,w*.52]],64))
  add('caliper',ex(new T.Shape().absarc(0,0,.196,.9,2.05).absarc(0,0,.128,2.05,.9,true),.05,w*.02,.006,14))
 }
 return Object.fromEntries(Object.entries(parts).map(([k,l])=>{const p=new Float32Array(l.reduce((a,b)=>a+b.length,0));let o=0;for(const x of l){p.set(x,o);o+=x.length}return [k,{p,n:smoothNormals(p,k==='tire'?1:.7)}]}))
}
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
async function soup(file,fn){
 const doc=await io.read(file)
 for(const node of doc.getRoot().listNodes()){
  const mesh=node.getMesh();if(!mesh)continue
  const M=new T.Matrix4().fromArray(node.getWorldMatrix()),NM=new T.Matrix3().getNormalMatrix(M),flip=M.determinant()<0,v=new T.Vector3
  for(const pr of mesh.listPrimitives()){
   const P=pr.getAttribute('POSITION'),N=pr.getAttribute('NORMAL'),U=pr.getAttribute('TEXCOORD_0'),I=pr.getIndices(),n=I?I.getCount():P.getCount(),e=[]
   const out={p:new Float32Array(n*3),n:new Float32Array(n*3),u:new Float32Array(n*2)}
   for(let i=0;i<n;i++){
    const k=flip?i-i%3+[0,2,1][i%3]:i,j=I?I.getScalar(k):k
    v.fromArray(P.getElement(j,e)).applyMatrix4(M);v.toArray(out.p,i*3)
    v.fromArray(N.getElement(j,e)).applyMatrix3(NM).normalize();v.toArray(out.n,i*3)
    if(U){U.getElement(j,e);out.u[i*2]=e[0];out.u[i*2+1]=e[1]}
   }
   fn(node.getName()||node.getParentNode?.()?.getName()||'',pr.getMaterial()?.getName()??'',out)
  }
 }
}
const centre=p=>{const a=[9,9,9],b=[-9,-9,-9];for(let i=0;i<p.length;i++){const k=i%3;a[k]=Math.min(a[k],p[i]);b[k]=Math.max(b[k],p[i])}return {min:a,max:b,c:a.map((x,k)=>(x+b[k])/2)}}
// connected pieces of a triangle soup
function pieces(o){
 const n=o.p.length/9,up=Int32Array.from({length:n},(_,i)=>i),find=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i},seen=new Map()
 for(let i=0;i<n*3;i++){const k=Math.round(o.p[i*3]*5e3)*7.3e9+Math.round(o.p[i*3+1]*5e3)*61e3+Math.round(o.p[i*3+2]*5e3),t=i/3|0,s=seen.get(k);if(s===undefined)seen.set(k,t);else up[find(t)]=find(s)}
 const g=new Map();for(let t=0;t<n;t++){const r=find(t);(g.get(r)??g.set(r,[]).get(r)).push(t)}
 return [...g.values()].map(list=>{const q={p:new Float32Array(list.length*9),n:new Float32Array(list.length*9),u:new Float32Array(list.length*6)};list.forEach((t,i)=>{q.p.set(o.p.subarray(t*9,t*9+9),i*9);q.n.set(o.n.subarray(t*9,t*9+9),i*9);q.u.set(o.u.subarray(t*6,t*6+6),i*6)});return q})
}
function weld(o,uv){
 const map=new Map(),P=[],N=[],U=[],I=[]
 for(let i=0;i<o.p.length/3;i++){
  const a=i*3,k=[0,1,2].map(j=>Math.round(o.p[a+j]*2e4)).join()+'|'+[0,1,2].map(j=>Math.round(o.n[a+j]*40)).join()+(uv?'|'+Math.round(o.u[i*2]*4e3)+','+Math.round(o.u[i*2+1]*4e3):'')
  let j=map.get(k);if(j===undefined){map.set(k,j=P.length/3);P.push(...o.p.subarray(a,a+3));N.push(...o.n.subarray(a,a+3));U.push(o.u?.[i*2]??0,o.u?.[i*2+1]??0)}
  I.push(j)
 }
 const J=[];for(let i=0;i<I.length;i+=3)if(I[i]!==I[i+1]&&I[i]!==I[i+2]&&I[i+1]!==I[i+2])J.push(I[i],I[i+1],I[i+2])
 return {p:new Float32Array(P),n:new Float32Array(N),u:new Float32Array(U),i:new Uint32Array(J)}
}
function simplify(o,tris,err=.02,sloppy=false){
 if(o.i.length/3<=tris)return o
 let [i]=MeshoptSimplifier.simplifyWithAttributes(o.i,o.p,3,o.n,3,[.5,.5,.5],null,tris*3,err,['LockBorder'].slice(1))
 if(sloppy&&i.length/3>tris*1.4)[i]=MeshoptSimplifier.simplifySloppy(o.i,o.p,3,null,tris*3,.2)
 const re=new Map(),idx=new Uint32Array(i.length);i.forEach((v,k)=>{let j=re.get(v);if(j===undefined)re.set(v,j=re.size);idx[k]=j})
 const pick=(a,s)=>{const r=new Float32Array(re.size*s);for(const [v,j] of re)for(let k=0;k<s;k++)r[j*s+k]=a[v*s+k];return r}
 return {p:pick(o.p,3),n:pick(o.n,3),u:pick(o.u,2),i:idx}
}
const dirs=Array.from({length:40},(_,i)=>{const y=(i+.5)/40,a=i*2.39996,r=Math.sqrt(1-y);return [Math.cos(a)*r,Math.sqrt(y),Math.sin(a)*r]})
function bake(parts){
 let n=0;for(const x of parts)if(!['glass','cover'].includes(x.role))n+=x.i.length
 const p=new Float32Array(n*3);let o=0
 for(const x of parts)if(!['glass','cover'].includes(x.role))for(const j of x.i){for(let k=0;k<3;k++)p[o++]=x.p[j*3+k]+x.at[k]}
 const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(p,3));const bvh=new MeshBVH(g),ray=new T.Ray,N=new T.Vector3,t=new T.Vector3,b=new T.Vector3
 for(const x of parts){
  x.ao=new Uint8Array(x.p.length/3)
  for(let i=0;i<x.ao.length;i++){
   N.fromArray(x.n,i*3);t.set(Math.abs(N.x)>.9?0:1,Math.abs(N.x)>.9?1:0,0).cross(N).normalize();b.crossVectors(N,t)
   ray.origin.fromArray(x.p,i*3).add(new T.Vector3(...x.at)).addScaledVector(N,.004);let s=0
   for(const d of dirs){ray.direction.set(0,0,0).addScaledVector(t,d[0]).addScaledVector(N,d[1]).addScaledVector(b,d[2]);const h=bvh.raycastFirst(ray,T.DoubleSide,0,1.6);s+=h?Math.min(1,h.distance/1.6)**.8*.6:1
    if(!h&&ray.direction.y<-.02)s-=.55*Math.min(1,.6-ray.origin.y*.35)}
   x.ao[i]=Math.round(255*Math.max(.03,Math.min(1,s/dirs.length)))
  }
 }
}
export function pack(meta,parts,images=[]){
 const bufs=[];let off=0
 const push=a=>{const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength),pad=(4-b.length%4)%4;bufs.push(b,Buffer.alloc(pad));const at=off;off+=b.length+pad;return at}
 const head={...meta,scale:SCALE,parts:parts.map(x=>({role:x.role,group:x.group,at:x.at.some(v=>v)?x.at.map(v=>+v.toFixed(4)):undefined,v:x.p.length/3,i:x.i.length,wide:x.p.length/3>65535||undefined,
  p:push(Int16Array.from(x.p,v=>Math.round(v*SCALE))),n:push(Int16Array.from(x.n,v=>Math.round(v*32767))),
  x:push(x.p.length/3>65535?x.i:Uint16Array.from(x.i)),a:push(x.ao),u:x.uv?push(Uint16Array.from(x.u,v=>Math.round(Math.min(1,Math.max(0,v))*65535))):undefined})),
  images:Object.fromEntries(images.map(([k,b])=>[k,[push(b),b.length]]))}
 let j=Buffer.from(JSON.stringify(head));j=Buffer.concat([j,Buffer.alloc((4-(j.length%4))%4,32)])
 const n=Buffer.alloc(8);n.writeUInt32LE(0x3153524d,0);n.writeUInt32LE(j.length,4)
 return gzipSync(Buffer.concat([n,j,...bufs]),{level:9})
}
async function convert(id){
 const C=cars[id],W=C.wheels,buckets=new Map,all=[]
 const take=(n,m,o,turn=C.turn)=>{
  for(let i=0;i<o.p.length;i+=3){o.p.set(turn(o.p.subarray(i,i+3)),i);o.n.set(turn(o.n.subarray(i,i+3)),i);if(C.ground)o.p[i+1]-=C.ground
   if(C.warp){const q=[...o.p.subarray(i,i+3)],e=.002,w=C.warp(q),J=[0,1,2].map(k=>{const t=[...q];t[k]+=e;return C.warp(t).map((v,j)=>(v-w[j])/e)}),N=new T.Vector3(...o.n.subarray(i,i+3)).applyMatrix3(new T.Matrix3().set(J[0][0],J[1][0],J[2][0],J[0][1],J[1][1],J[2][1],J[0][2],J[1][2],J[2][2]).invert().transpose()).normalize();o.p.set(w,i);N.toArray(o.n,i)}}
  all.push([n,m,o])
 }
 await soup(`${SRC}/${C.file}`,take);if(C.extra)await soup(`${SRC}/${C.extra}`,(n,m,o)=>take(n,m,o,back))
 // hubs
 let hubs
 if(W.at)hubs=[[-W.x,W.r,W.at[0]],[W.x,W.r,W.at[0]],[-W.x,W.r,W.at[1]],[W.x,W.r,W.at[1]]]
 else{
  const t=all.filter(([n,m,o])=>C.role(n,m,centre(o.p).c,false)==='tire').flatMap(([, ,o])=>pieces(o).map(q=>centre(q.p)))
  const q=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>{const l=t.filter(k=>k.c[0]*a>0&&k.c[2]*b>0),mn=[0,1,2].map(i=>Math.min(...l.map(k=>k.min[i]))),mx=[0,1,2].map(i=>Math.max(...l.map(k=>k.max[i])));return {c:mn.map((v,i)=>(v+mx[i])/2),r:(mx[1]-mn[1])/2}})
  hubs=q.map(k=>k.c);console.log(id,'hubs',q.map(k=>[...k.c,k.r].map(v=>v.toFixed(3)).join(' ')))
 }
 const zc=(hubs[0][2]+hubs[2][2])/2
 const put=(role,group,at,o)=>{if(!role)return;const k=role+'|'+group;(buckets.get(k)??buckets.set(k,{role,group,at,list:[]}).get(k)).list.push(o)}
 const plates=C.front?[C.front]:[]
 for(const [n,m,o] of all){
  const whole=centre(o.p),r0=C.role(n,m,whole.c,false)
  if(r0===null)continue
  if(r0==='plate'){for(const s of [-1,1]){const l=pieces(o).map(q=>centre(q.p)).filter(q=>(q.c[2]-zc)*s>0);if(l.length){const f=(k,i,g)=>g(...l.map(q=>q[k][i]));plates.push([0,(f('min',1,Math.min)+f('max',1,Math.max))/2,s<0?f('min',2,Math.min):f('max',2,Math.max)])}}if(id!=='concept')continue;else continue}
  if(C.keepUV){put(r0,'main',[0,0,0],o);continue}
  const near=q=>hubs.findIndex(h=>Math.abs(q.c[0]-h[0])<W.w+.06&&q.max[1]<h[1]+W.r+.03&&Math.abs(q.c[2]-h[2])<W.r&&q.max[2]<h[2]+W.r+.03&&q.min[2]>h[2]-W.r-.03)
  if(W.make||near(whole)<0&&whole.max[0]-whole.min[0]<.3){put(C.role(n,m,whole.c,false),'main',[0,0,0],o);continue}
  const ps=near(whole)>=0?[o]:whole.min[1]>.5?[]:pieces(o);if(!ps.length){put(r0,'main',[0,0,0],o);continue}
  for(const q of ps){
   const b=centre(q.p),h=near(b)
   if(h<0){put(C.role(n,m,whole.c,false),'main',[0,0,0],q);continue}
   if(h!==2||W.make2)continue // one wheel is stored, the app places it four times
   const role=C.role(n,m,b.c,true),hub=role==='caliper';for(let i=0;i<q.p.length;i++)q.p[i]-=hubs[h][i%3]
   put(role,hub?'hub':'wheel',hubs[2],q)
  }
 }
 // front doors with everything that hangs on them become parts of their own
 if(C.build)for(const [k,b] of [...buckets]){
  if(b.group!=='main'||['tire','lamp','drl','lens','tail'].includes(b.role))continue
  const stay=[];for(const o of b.list)for(const q of pieces(o)){
   const c=centre(q.p),s=c.c[0]<0?-1:1,x0=Math.min(Math.abs(c.min[0]),Math.abs(c.max[0])),z0=c.min[2]-zc,z1=c.max[2]-zc
   if(x0>.60&&z0>-1.02&&z1<.345&&z0<.10&&c.min[0]*c.max[0]>0){const at=[s*.80,.6,-.955+zc];for(let i=0;i<q.p.length;i++)q.p[i]-=at[i%3];put(b.role,s<0?'doorL':'doorR',at,q)}else stay.push(q)
  }
  b.list=stay
 }
 if(W.make2)hubs=hubs.map(h=>[h[0]*1.0,W.R,h[2]])
 if(W.make||W.make2)for(const [role,{p,n}] of Object.entries(makeWheel(W.make??W.make2,W.R??W.r,W.w-(W.make2?.02:0))))put(role,role==='caliper'?'hub':'wheel',hubs[2],{p,n,u:new Float32Array(p.length/3*2)})
 let parts=[]
 for(const {role,group,at,list} of buckets.values()){
  const cat=k=>{const r=new Float32Array(list.reduce((a,b)=>a+b[k].length,0));let o=0;for(const x of list){r.set(x[k],o);o+=x[k].length}return r}
  const uv=role==='atlas'||role==='details',w=weld({p:cat('p'),n:cat('n'),u:cat('u')},uv)
  const budget=Math.round((C.budget[role]??C.budget.rest)/(group==='main'?1:group.startsWith('door')?7:4))
  parts.push({role,group,at,uv,full:w,...simplify(w,budget,['interior','seats','black','caliper'].includes(role)?.02:.006)})
 }
 // centre the car on the axles, front towards -z
 const shift=x=>[x[0],x[1],x[2]-zc]
 for(const x of parts)if(x.group==='main')for(const o of new Set([x.p,x.full.p]))for(let i=2;i<o.length;i+=3)o[i]-=zc
 for(const x of parts)if(x.group!=='main')x.at=shift(x.at)
 const own=C.build?.(parts,meta0=>meta0)
 bake(parts)
 const box=centre(parts.filter(x=>x.group==='main').reduce((a,x)=>{const b=centre(x.p);a.push(...b.min,...b.max);return a},[]))
 const spot=(roles,z)=>{const pts=[];for(const x of parts)if(roles.includes(x.role)&&x.group==='main')for(let i=0;i<x.p.length;i+=3)if(x.p[i]>.25&&x.p[i+2]*z>.6)pts.push([x.p[i],x.p[i+1],x.p[i+2]]);if(!pts.length)return null;const s=[0,0,0];pts.forEach(p=>p.forEach((v,k)=>s[k]+=v/pts.length));return s.map(v=>+v.toFixed(3))}
 const meta={id,hubs:hubs.map(h=>shift(h).map(v=>+v.toFixed(4))),size:box.max.map((v,k)=>+(v-(k===1?0:box.min[k])).toFixed(3)),mid:+box.c[2].toFixed(3),r:W.R??W.r,plates:own?.plates??(Array.isArray(C.plates)?C.plates:plates).map(p=>shift(p).map(v=>+v.toFixed(3))),
  doors:own?.doors,lamp:spot(['drl','lamp'],-1),tail:spot(['tail','lens'],1)}
 const images=[]
 if(id==='model3'){
  const d=process.env.TESLA+'/tesla_model3_',ch=async(f,k,s=1024)=>sharp(d+f).resize(s,s).removeAlpha().extractChannel(k).raw().toBuffer()
  const S=1024,l=await ch('bodywork_base_color.png','red'),b=await ch('bodywork_base_color.png','blue'),a=await ch('bodywork_occlusion.jpg','red'),mix=Buffer.alloc(S*S*3)
  for(let i=0;i<S*S;i++){mix[i*3]=l[i];mix[i*3+1]=a[i];mix[i*3+2]=b[i]>l[i]+40?255:0}
  images.push(['mask',await sharp(mix,{raw:{width:S,height:S,channels:3}}).jpeg({quality:88,chromaSubsampling:'4:4:4'}).toBuffer()])
  images.push(['normal',await sharp(d+'bodywork_normal.jpg').resize(1024,1024).jpeg({quality:88,chromaSubsampling:'4:4:4'}).toBuffer()])
  const D=await sharp(d+'details_base_color.jpg').resize(512,512).removeAlpha().raw().toBuffer();for(let i=0;i<D.length;i+=3){const t=D[i];D[i]=D[i+2];D[i+2]=t}
  images.push(['details',await sharp(D,{raw:{width:512,height:512,channels:3}}).jpeg({quality:86}).toBuffer()])
 }
 const z=pack(meta,parts,images);writeFileSync(`${OUT}/${id}.bin`,z)
 console.log(id,JSON.stringify(meta));console.log(parts.map(x=>`${x.role}/${x.group}:${x.full.i.length/3|0}>${x.i.length/3|0}`).join('  '),'total',parts.reduce((a,x)=>a+x.i.length/3,0)|0,'KB',z.length>>10)
 writeFileSync(`${OUT}/${id}.mini.json`,JSON.stringify(mini(parts,meta)))
}
// Small version for the map: one mesh, colour class per vertex (0 paint, 1 glass, 2 dark, 3 metal, 4 lamp, 5 tail, 6 tyre)
const klass={body:0,atlas:0,glass:1,glassy:1,chrome:3,alloy:3,metal:3,drl:4,lamp:4,tail:5,lens:5,tire:6}
export function mini(parts,meta){
 const P=[],N=[],K=[],I=[]
 for(const x of parts){
  if(['seats','interior','cover','disc','caliper','details','amber','leather','horse'].includes(x.role))continue
  const c=klass[x.role]??2,main=x.group==='main'||x.group.startsWith('door'),spots=x.group==='main'?[[0,0,0]]:main?[x.at]:meta.hubs,t=main?{0:900,1:220,2:380,3:120,4:50,5:50}[c]??120:c===6?56:40
  const w=simplify(x.full??x,t,.09,true)
  for(const at of spots){
   const o=P.length/3,s=main||at[0]<0?1:-1,q=[s,1,s]
   for(let i=0;i<w.p.length;i+=3){P.push(...[0,1,2].map(k=>Math.round((w.p[i+k]*q[k]+at[k])*1000)));N.push(...[0,1,2].map(k=>Math.round(w.n[i+k]*q[k]*127)));K.push(c)}
   for(const i of w.i)I.push(i+o)
  }
 }
 console.log('  mini',meta.id,I.length/3|0);return {id:meta.id,size:meta.size,mid:meta.mid,P,N,K,I}
}
if(process.argv[1].endsWith('fleet.mjs'))for(const id of only.length?only:Object.keys(cars))await convert(id)

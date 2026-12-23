import {vehicle,cacheVehicle} from './asset.js'
import {cpuRenderer} from './software.js'
import {lighting,contactShadow,inRoom,floor,shared} from './studio.js'
import * as T from 'three'
export const files=['./mesh/458.bin']
const paints=[0xa90309,0x0b0d11,0xe9eae8,0xf7a600],alloys=[0x9ea3aa,0xe6e8ea,0xb07c45,0x33353b],leds=[0xd6e8ff,0xffd9a0,0x8fe6ff,0xdcc0ff]
const V=(...args)=>new T.Vector3(...args)
export const rad=Math.PI/180
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export function smooth(a,b,v){const f=clamp((v-a)/(b-a),0,1);return f*f*(3-2*f)}
async function model(){
 // the single-file build carries the mesh inline, where a page policy may forbid fetch()
 let b=files[0].startsWith('data:')?Uint8Array.from(atob(files[0].split(',')[1]),c=>c.charCodeAt(0)).buffer:await (await fetch(files[0])).arrayBuffer()
 if(new Uint8Array(b)[0]===31)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 let i=0,out=[]
 const consume=n=>(i+=n)-n
 const name=n=>new TextDecoder().decode(new Uint8Array(b,consume(n),n)).replace(/\0/g,'')
 while(i<b.byteLength){
  const id=name(24),group=name(12),[vertices,indices]=new Uint32Array(b.slice(consume(8),i))
  const pos=Float32Array.from(new Int16Array(b,consume(vertices*6),vertices*3),v=>v/14000)
  const norm=new Int16Array(b,consume(vertices*6),vertices*3)
  // the halves of the bonnet disagree along the centre line, which showed as a fold in reflections
  if(id==='body')for(let k=0;k<norm.length;k+=3)if(Math.abs(pos[k])<.01&&norm[k+1]>16000)norm[k]=0
  const tris=new Uint16Array(b,consume(indices*2),indices)
  const ao=new Uint8Array(b,consume(vertices),vertices)
  i+=vertices%2
  const geo=new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(tris,1))
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.BufferAttribute(norm,3,true))
  geo.setAttribute('baked',new T.BufferAttribute(ao,1,true))
  out.push({id,group,geo})
 }
 return out
}
// Only the CPU fallback uses these numeric groups.
const typeOf=id=>({caliper:13,body:0,glass:1,tire:3,chrome:4,yellow_trim:5,centre:5,lights_red:6,brakes:6,brake:12,metal:7,leds:8,trim:9,lights:11}[id]??(id.startsWith('rim')||id==='wheel'?2:10))
const POLAR='vec2 hub=vec2(L.z+(L.z>0.?-1.495:1.155),L.y-.358);float R=length(hub),A=atan(hub.x,hub.y);'
const TYRE=POLAR+`
 float side=smoothstep(.350,.338,R);
 float rib=band(R-.301,.0016,.001)+band(R-.325,.0010,.0008)+band(R-.287,.0014,.0008);
 float block=(1.-side)*max(band(fract(abs(L.x)*24.)-.5,.10,.05),.75*band(fract(A*22.+abs(L.x)*9.)-.5,.10,.06));
 cavity=1.-.75*block;
 diffuseColor.rgb*=1.+.5*rib*side;roughnessFactor=mix(.93,.70,side)-.12*rib*side;`
const DISC=POLAR+`
 float hole=length(vec2((fract(A*5.09+R*6.)-.5)*.10,(fract(R*58.)-.5)*.0167));
 float drill=band(hole,.0017,.0010)*step(.11,R);
 cavity=1.-.85*drill;roughnessFactor=.30+.06*sin(R*1900.);`
const LENS=`
 if(L.z>1.94){float q=length(vec2(abs(L.x)-.768,L.y-.873));
  totalEmissiveRadiance+=vec3(1.,.012,.004)*tail*(band(q-.068,.007,.005)*3.+.10*band(q,.06,.02));}`
const LED=`if(L.z<-1.)totalEmissiveRadiance+=lamp*smoothstep(0.,.18,run*1.75-(L.z+1.78)*3.85)*5.;`
function materials(){
 const P=(o,extra)=>inRoom(new T.MeshPhysicalMaterial(o),{baked:true,...extra})
 const S=(o,extra)=>inRoom(new T.MeshStandardMaterial(o),{baked:true,...extra})
 const body=P({roughness:.42,metalness:0,clearcoat:1,clearcoatRoughness:.025})
 const alloy=S({roughness:.27,metalness:1},{detail:'cavity=mix(.06,1.,smoothstep(.80,.92,abs(L.x)));'})
 const lens=P({color:0x5a0604,roughness:.25,clearcoat:1,clearcoatRoughness:.03},{detail:LENS})
 const yellow=P({color:0xf2a200,roughness:.4,clearcoat:1,clearcoatRoughness:.05})
 const leather=S({color:0x7a4526,roughness:.62})
 const dark=S({color:0x0d0e10,roughness:.62}),carbon=P({color:0x0b0c0e,roughness:.38,clearcoat:.8,clearcoatRoughness:.08})
 const map={
  body,glass:P({color:0x050807,roughness:.02,transparent:true,opacity:.30,depthWrite:false},{glass:true}),
  tire:S({color:0x17181a,roughness:.8},{detail:TYRE}),
  chrome:S({color:0xc9ccd1,roughness:.12,metalness:1}),metal:S({color:0x6c7076,roughness:.34,metalness:1}),
  yellow_trim:yellow,centre:yellow,lights_red:lens,brakes:lens,
  brake:S({color:0x8d8f93,metalness:1,roughness:.32},{detail:DISC}),
  caliper:P({color:0xe8a200,roughness:.38,clearcoat:.9,clearcoatRoughness:.08}),
  leds:S({color:0x9a9da3,roughness:.25,metalness:.6},{detail:LED}),
  lights:S({color:0x8b9096,roughness:.2},{detail:'totalEmissiveRadiance+=lamp*smoothstep(.5,1.,run)*14.;'}),
  leather,steering_leather:dark,carpet:S({color:0x121214,roughness:.98}),
  'carbon fibre':carbon,carbon_fibre_trim:carbon,steering_carbon:carbon,
  nuts:S({color:0x9a9da2,roughness:.3,metalness:1}),grills:S({color:0x0a0b0c,roughness:.5,metalness:.4}),
  steering_metal:S({color:0xb0b3b8,roughness:.3,metalness:1}),steering_red_lights:S({color:0xb0100c,roughness:.4}),steering_centre:yellow
 }
 return {body,alloy,get:id=>id.startsWith('rim')||id==='wheel'?alloy:map[id]??dark}
}
function instance(parent,...coords){
 const group=new T.Group()
 if(coords.length)group.position.set(...coords)
 parent.add(group)
 return group
}
// Uzbek plate, drawn to the national layout and mounted on the bumper.
function plateTexture(){
 const c=document.createElement('canvas');c.width=1040;c.height=224
 const x=c.getContext('2d'),tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 tex.write=p=>{
  x.fillStyle='#f6f6f3';x.fillRect(0,0,1040,224)
  x.strokeStyle='#15171a';x.lineWidth=9;x.beginPath();x.roundRect(9,9,1022,206,22);x.stroke()
  x.beginPath();x.moveTo(214,9);x.lineTo(214,215);x.stroke()
  x.fillStyle='#15171a';x.textAlign='center';x.textBaseline='middle'
  x.font='700 178px "Sofia Sans Condensed Variable",Arial Narrow,sans-serif'
  x.fillText(p.slice(0,2),112,122)
  x.fillText(p[2]+' '+p.slice(3,6)+' '+p.slice(6),562,122)
  ;[['#0099b5',0],['#ffffff',22],['#1eb53a',44]].forEach(([k,y])=>{x.fillStyle=k;x.fillRect(916,56+y,84,22)})
  x.fillStyle='#ce1126';x.fillRect(916,76,84,3);x.fillRect(916,99,84,3)
  x.fillStyle='#0099b5';x.font='700 52px "Sofia Sans Condensed Variable",Arial';x.fillText('UZ',958,156)
  tex.needsUpdate=true
 }
 return tex
}
// The yellow shields and hub caps ship blank. Reuse the sculpted horse from the tail.
function emblems(parts,hull,anchors){
 const src=parts.find(p=>p.id==='chrome'&&p.group==='main').geo,pos=src.attributes.position,idx=src.index,pick=[]
 for(let i=0;i<idx.count;i+=3){
  let ok=true
  for(let k=0;k<3;k++){const j=idx.getX(i+k);if(Math.abs(pos.getX(j))>.07||pos.getZ(j)<2.05||pos.getY(j)<.70||pos.getY(j)>.95)ok=false}
  if(ok)pick.push(idx.getX(i),idx.getX(i+1),idx.getX(i+2))
 }
 if(!pick.length)return
 const horse=new T.BufferGeometry()
 horse.setAttribute('position',new T.Float32BufferAttribute(pick.flatMap(j=>[pos.getX(j),pos.getY(j),0]),3))
 horse.computeBoundingBox()
 const size=horse.boundingBox.getSize(V()),mid=horse.boundingBox.getCenter(V())
 horse.translate(-mid.x,-mid.y,0).scale(1/size.y,1/size.y,1)
 horse.computeVertexNormals()
 const ink=inRoom(new T.MeshStandardMaterial({color:0x08080a,roughness:.4,side:T.DoubleSide}))
 for(const {id,group,geo} of parts){
  if(id!=='centre'&&id!=='yellow_trim')continue
  const q=geo.attributes.position,n=geo.attributes.normal
  for(const s of id==='centre'?[Math.sign(q.getX(0))]:[-1,1]){
   const box=new T.Box3(),dir=V(),v=V()
   for(let i=0;i<q.count;i++){
    v.fromBufferAttribute(q,i)
    if(v.x*s<.5)continue
    box.expandByPoint(v)
    v.fromBufferAttribute(n,i);if(v.x*s>.6)dir.add(v)
   }
   if(box.isEmpty())continue
   dir.normalize()
   const c=box.getCenter(V()),h=box.getSize(V()).y
   const right=V(0,1,0).cross(dir).normalize(),up=dir.clone().cross(right)
   const m=new T.Mesh(horse,ink)
   m.name='horse';m.userData.noShadow=true
   m.matrixAutoUpdate=false
   c.x=s*Math.max(Math.abs(box.min.x),Math.abs(box.max.x))
   if(id==='yellow_trim'){
    // sit on the curved fender: use the surface height next to the centre of the shield
    let best=9;const at=box.getCenter(V())
    for(let i=0;i<q.count;i++){v.fromBufferAttribute(q,i);const d=Math.hypot(v.y-at.y,v.z-at.z);if(v.x*s>.5&&n.getX(i)*s>.5&&d<best){best=d;c.x=v.x+((v.y-at.y)*dir.y+(v.z-at.z)*dir.z)/dir.x}}
   }
   c.addScaledVector(dir,.0016)
   const anchor=anchors[group]
   if(anchor)c.sub(anchor[1])
   m.matrix.makeBasis(right,up,dir).scale(V(h*.62,h*.62,1)).setPosition(c)
   ;(anchor?anchor[0]:hull).add(m)
  }
 }
}
function glowTexture(){
 const c=document.createElement('canvas');c.width=c.height=256
 const x=c.getContext('2d'),g=x.createRadialGradient(128,128,0,128,128,128)
 for(const [s,a] of [[0,1],[.03,.75],[.09,.26],[.25,.075],[.55,.016],[1,0]])g.addColorStop(s,'rgba(255,255,255,'+a+')')
 x.fillStyle=g;x.fillRect(0,0,256,256)
 return new T.CanvasTexture(c)
}
export async function create(canvas){
 const parts=await model()
 const params=new URLSearchParams(location.search),high=params.get('quality')==='high'
 const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.2,160)
 const car=instance(scene),hull=instance(car)
 const doors=[],wheels=[],anchors={}
 for(const s of [-1,1]){
  const side=s<0?'l':'r'
  const hinge=instance(hull,s*.888,.63,-.68)
  anchors['door_'+side]=[hinge,hinge.position];doors.push(hinge)
  for(const z of [-1.155,1.495]){
   const key=(z<0?'f':'r')+side
   const steer=instance(car,s*.83,.358,z),rim=instance(steer)
   anchors['wheel_'+key]=[rim,steer.position]
   anchors['hub_'+key]=[steer,steer.position]
   wheels.push({steer,rim,front:z<0})
  }
 }
 const steering=instance(hull,-.34,.792,-.36)
 const mats=materials()
 for(const {id,group,geo} of parts){
  const obj=new T.Mesh(geo,mats.get(id))
  obj.name=id;obj.userData.kind=typeOf(id)
  const anchor=id.startsWith('steering')?[steering,steering.position]:anchors[group]
  if(anchor){anchor[0].add(obj);obj.position.copy(anchor[1]).negate()}
  else hull.add(obj)
 }
 emblems(parts,hull,anchors)
 const plate=plateTexture()
 let gl,room,external=null,entry=null,target,ownShadow
 const glows=[]
 if(context){
  gl=new T.WebGLRenderer({canvas,context,antialias:true})
  gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.02
  room=lighting(gl)
  shared.envNight.value=room.night
  shared.shadowMap.value=ownShadow=contactShadow(car)
  scene.environment=room.day
  target=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,samples:0})
  shared.refl.value=target.texture
  const board=new T.Mesh(new T.PlaneGeometry(.52,.112),inRoom(new T.MeshStandardMaterial({map:plate,roughness:.38})))
  board.name='plate';hull.add(board)
  board.position.set(0,.545,2.262);board.rotation.x=.06
  const tex=glowTexture()
  for(const k of [-1,1])for(const front of [true,false]){
   const s=new T.Sprite(new T.SpriteMaterial({map:tex,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,transparent:true,toneMapped:false}))
   s.position.set(k*(front?.675:.768),front?.609:.873,front?-1.87:2.05)
   s.userData={k,front,noShadow:true};glows.push(s);hull.add(s)
  }
 }
 const stage=context?floor():null
 if(stage)scene.add(stage)
 const cpu=context?null:cpuRenderer(canvas,scene,camera,mats)
 let W=0,H=0,tier=0,slow=0
 const info=()=>external?{name:entry.name,flip:entry.flip,...external.meta}:null
 async function change(record,restore=false){
  if(record&&!context)throw new Error('Для загрузки модели нужен WebGL 2.')
  let next=null
  if(record)try{next=await vehicle(record,m=>inRoom(m),room.day)}catch(e){
   console.warn('Vehicle import',e.message)
   throw new Error('Не удалось открыть модель. Используйте GLB без Draco или FBX со встроенными текстурами и вертикальной осью Y.')
  }
  external?.free()
  external=next;entry=record
  if(shared.shadowMap.value!==ownShadow)shared.shadowMap.value?.dispose()
  if(stage){
   shared.shadowMap.value=external?contactShadow(external.studio):ownShadow
   ;(external?.studio??scene).add(stage)
  }
  if(!restore){try{await cacheVehicle(record)}catch{return false}}
  return true
 }
 const saved=await cacheVehicle().catch(()=>null)
 if(saved)try{await change(saved,true)}catch(error){console.warn(error.message)}
 function size(moving,dt){
  const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight
  // Slow GPUs lose pixels only while something moves; a still frame is always full quality.
  if(moving&&!high){slow=slow*.85+dt*.15;if(slow>.042&&tier<3){tier++;slow=.02}}else slow=.016
  let k=Math.min(high?3:2,Math.max(1.5,devicePixelRatio))
  k=Math.min(k,Math.sqrt((high?8e6:3.6e6)/(w*h)))
  if(cpu)k=moving?.8:1.4
  else if(moving&&!high)k*=[1,.72,.5,.36][tier]
  const sw=Math.round(w*k),sh=Math.round(h*k)
  if(sw===W&&sh===H)return
  W=sw;H=sh
  if(cpu){cpu.size(W,H);return}
  gl.setSize(W,H,false)
  target.setSize(W>>1,H>>1);shared.resolution.value.set(W,H)
 }
 const from3=new T.Color(),tint=(color,set,state,i)=>color.set(set[state.from[i]]).lerp(from3.set(set[state.colors[i]]),state.mix)
 function draw(state,moving,dt=.016){
  size(moving,dt)
  if(!W)return
  const {angle,elevation,distance,focus,zoom,run,ambient,night,travel,spin,pitch,steer,doorL,doorR,tail,rect}=state
  const a=angle*rad,s=Math.sin(a),c=Math.cos(a)
  car.position.z=travel
  hull.rotation.x=pitch;hull.position.y=-Math.abs(pitch)*.28
  for(const w of wheels){w.steer.rotation.y=w.front?steer:0;w.rim.rotation.x=spin}
  doors[0].rotation.y=-doorL;doors[1].rotation.y=doorR
  steering.rotation.z=-steer*2.4
  const to=V(...focus);to.z+=travel
  const y=distance*Math.sin(elevation*rad),d=distance*Math.cos(elevation*rad)
  const off=-.125*Math.sin(2*a)*smooth(2,1,zoom)
  camera.position.set(to.x-s*d-c*off,Math.max(.12,to.y+y),to.z-c*d+s*off)
  to.x-=c*off;to.z+=s*off
  camera.lookAt(to)
  // One full-screen camera; the layout only tells it where the car should stand.
  const px=Math.min(rect.w/4.35,rect.h/1.95)*zoom,vw=canvas.clientWidth||innerWidth,vh=canvas.clientHeight||innerHeight
  camera.aspect=vw/vh;camera.fov=2*Math.atan(vh/px/2/distance)/rad
  camera.setViewOffset(vw,vh,vw/2-rect.x,vh/2-rect.y,vw,vh)
  camera.updateMatrixWorld()
  tint(mats.body.color,paints,state,0);tint(mats.alloy.color,alloys,state,1);tint(shared.lamp.value,leds,state,2)
  const flake=[0,.35,.12,0];mats.body.metalness=T.MathUtils.lerp(flake[state.from[0]],flake[state.colors[0]],state.mix)
  Object.assign(shared.night,{value:night});shared.level.value=ambient;shared.travel.value=travel
  shared.run.value=run;shared.tail.value=tail;shared.eye.value.copy(camera.position)
  const view=external?.studio??scene
  if(external)external.pose(state,shared.lamp.value)
  if(cpu){scene.updateMatrixWorld(true);cpu.draw({night,level:ambient,run,tail,lamp:shared.lamp.value});return}
  for(const g of glows){
   const {k,front}=g.userData,near=k*s<=0
   const facing=front?smooth(near?.13:.63,near?.65:.91,c):smooth(.2,.9,-c)
   g.material.color.copy(front?shared.lamp.value:from3.set(0xff1206)).multiplyScalar(facing*(front?run*(.35+.65*night):tail*(.12+.4*night)))
   g.scale.setScalar(front?1.1+1.1*night:.8)
   g.visible=facing*(front?run:tail)>.01
  }
  const body=external?external.car:car
  stage.visible=false;shared.mirror.value=1;body.scale.y=-1
  const glowing=glows.map(g=>g.visible);glows.forEach(g=>g.visible=false)
  gl.setRenderTarget(target);gl.setClearColor(0,0);gl.clear();gl.render(view,camera)
  gl.setRenderTarget(null)
  stage.visible=true;shared.mirror.value=0;body.scale.y=1;glows.forEach((g,i)=>g.visible=glowing[i])
  gl.render(view,camera)
 }
 return {draw,info,change,flip:()=>change({...entry,flip:!entry.flip}),plate:p=>plate.write(p)}
}

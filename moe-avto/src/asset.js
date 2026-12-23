// Local vehicle files. No model or texture is transmitted to the preview server.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

const vec=(...values)=>new T.Vector3(...values)
const box=o=>new T.Box3().setFromObject(o,true)
const group=(parent,...xyz)=>{
 const g=new T.Group()
 if(xyz.length)g.position.set(...xyz)
 parent.add(g)
 return g
}
function dispose(root){
 const items=new Set()
 root.traverse(o=>{
  if(!o.isMesh)return
  items.add(o.geometry)
  for(const mat of [o.material].flat()){
   items.add(mat)
   for(const value of Object.values(mat))if(value?.isTexture)items.add(value)
  }
 })
 for(const value of items){value.dispose();if(value.isTexture)value.image?.close?.()}
}
export function cacheVehicle(entry){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('anor-458-local',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('assets')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result
   const tx=db.transaction('assets',entry===undefined?'readonly':'readwrite')
   const store=tx.objectStore('assets')
   const op=entry===undefined?store.get('vehicle'):entry===null?store.delete('vehicle'):store.put(entry,'vehicle')
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}

async function parse(entry){
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{
  if(!/^(blob:|data:)/i.test(url))throw new Error('Нужны встроенные текстуры')
  return url
 })
 const buffer=entry.bytes
 let root
 if(/\.glb$/i.test(entry.name)&&new DataView(buffer).getUint32(0,true)===0x46546c67){
  const src=await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer,'')
  root=src.scene
 }else if(/\.fbx$/i.test(entry.name)){
  root=new FBXLoader(manager).parse(buffer,'')
 }else throw new Error('Формат не поддерживается')
 // Ignore studio lights, camera, turntable and scenery from DCC exports.
 const remove=[]
 root.traverse(o=>{
  if(o.isLight||o.isCamera||o.isLine||o.isPoints||/^(floor|plane_ground|ground|turntable|backdrop|studio|shadow_plane)([._ ]\d+)?$/i.test(o.name))remove.push(o)
 })
 remove.forEach(o=>o.removeFromParent())
 return root
}
function makeRig(root,flip,adapt){
 const studio=new T.Scene(),car=group(studio),hull=group(car),frame=group(hull)
 const initial=box(root).getSize(vec())
 if(![initial.x,initial.y,initial.z].every(v=>isFinite(v)&&v>0))throw new Error('Пустая геометрия')
 const orient=group(frame)
 orient.rotation.y=(initial.x>initial.z?Math.PI/2:0)+(flip?Math.PI:0)
 orient.add(root)
 const size=box(frame).getSize(vec())
 if(size.y/size.z<.17||size.y/size.z>.7||size.x/size.z>.8)throw new Error('Проверьте оси модели')
 frame.scale.setScalar(4.785/size.z)
 const bounds=box(frame),mid=bounds.getCenter(vec())
 frame.position.set(-mid.x,-bounds.min.y,-mid.z)
 studio.updateMatrixWorld(true)
 const groups=new Map(),paint=[],rims=[],lights=[],tails=[]
 let triangles=0
 root.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry.attributes.position)return
  triangles+=Math.floor((mesh.geometry.index||mesh.geometry.attributes.position).count/3)
  const b=box(mesh),p=b.getCenter(vec()),extent=b.getSize(vec())
  const names=[]
  for(let n=mesh;n&&n!==frame;n=n.parent)names.push(n.name)
  const text=names.join(' ').toLowerCase()
  const wheel=/(wheel|tyre|tire|alloy|rim|диск|шин[аы]|колес|колёс|车轮|轮胎|轮毂)/i.test(text)&&!/(steer|rudder|caliper|arch|方向盘)/.test(text)&&Math.abs(p.x)>.44&&Math.abs(p.z)>.77&&p.y<.82&&extent.z<1.08&&extent.x<.65
  const door=!wheel&&/(door|двер|车门)/i.test(text)&&!/(back|rear|trunk|boot|hood|后门|задн)/.test(text)&&Math.abs(p.x)>.43&&p.z<.39&&p.z> -1.1&&extent.z<1.72
  const side=p.x<0?'L':'R'
  const key=wheel?(p.z<0?'front':'rear')+side:door?'door'+side:null
  if(key&&!mesh.isSkinnedMesh){
   if(!groups.has(key))groups.set(key,{objects:[],bounds:new T.Box3()})
   groups.get(key).objects.push(mesh)
   groups.get(key).bounds.union(b)
  }
  const materials=[mesh.material].flat().map(old=>{
   let m
   if(old.isMeshPhongMaterial||old.isMeshLambertMaterial){
    // Keep the FBX surface maps, but use an environment-aware material.
    const {name,color,map,normalMap,bumpMap,bumpScale,emissive,emissiveMap,alphaMap,transparent,opacity,side}=old
    m=new T.MeshStandardMaterial({name,color,map,normalMap,bumpMap,bumpScale,emissive,emissiveMap,alphaMap,transparent,opacity,side,roughness:T.MathUtils.clamp(1-(old.shininess??20)/110,.12,.9)})
   }else m=old.clone()
   if(m.isMeshStandardMaterial)adapt(m)
   const id=(m.name||mesh.name).toLowerCase()
   const opt={m,original:m.color?.clone()}
   if(m.emissive&&/head.?light|head.?lamp|drl|front.?led|фара|фары|大灯/.test(id))lights.push(opt)
   else if(m.emissive&&/tail.?light|rear.?light|brake.?light|фонар|尾灯/.test(id))tails.push(opt)
   else if(m.color&&/rim|alloy|wheel_metal|диск|轮毂/.test(id)&&!/tire|tyre|rubber/.test(id))rims.push(opt)
   else if(m.color&&/paint|body|exterior_color|лак|кузов|车漆/.test(id)&&!/glass|chrome|black_plastic|trim|rubber|window|tire|interior/.test(id)){
    if(m.isMeshStandardMaterial){m.metalness=Math.max(m.metalness,.46);m.roughness=T.MathUtils.clamp(m.roughness,.18,.38)}
    paint.push(opt)
   }
   return m
  })
  mesh.material=Array.isArray(mesh.material)?materials:materials[0]
 })
 if(!triangles)throw new Error('Нет полигонов')
 const wheels=[],doors={}
 for(const [key,{bounds,objects}] of groups){
  const p=bounds.getCenter(vec()),size=bounds.getSize(vec()),sgn=Math.sign(p.x)
  let node
  if(key.startsWith('door')){
   if(size.y<.54||size.z<.53)continue
   node=group(hull,sgn*Math.max(Math.abs(p.x),.88),p.y,bounds.min.z+.045)
   doors[key.slice(-1)]=node
  }else{
   if(size.y<.29||size.z<.29)continue
   const steer=group(car,p.x,p.y,p.z)
   node=group(steer)
   wheels.push({steer,node,front:key.startsWith('front'),radius:T.MathUtils.clamp(size.y/2,.34,.405)})
  }
  for(const mesh of objects)node.attach(mesh)
 }
 return {studio,car,meta:{triangles,wheels:wheels.length,doors:Object.keys(doors).length,paint:paint.length>0,rims:rims.length>0},
  pose(state,lamp){
   car.position.z=state.travel
   hull.rotation.x=state.pitch
   for(const w of wheels){
    w.steer.rotation.y=w.front?state.steer:0
    w.node.rotation.x=state.spin*.358/w.radius
   }
   if(doors.L)doors.L.rotation.y=-state.doorL
   if(doors.R)doors.R.rotation.y=state.doorR
   function colorize(items,index,palette){
    for(const item of items){
     const color=id=>id===0?item.original:new T.Color(palette[id])
     item.m.color.copy(color(state.from[index])).lerp(color(state.colors[index]),state.mix)
    }
   }
   colorize(paint,0,[0,0x0b0d11,0xe9eae8,0xf7a600])
   colorize(rims,1,[0,0xf9faff,0xcf924d,0x303037])
   for(const {m} of lights){m.emissive.copy(lamp);m.emissiveIntensity=state.run*2.2}
   for(const {m} of tails){m.emissive.set(0xff0a02);m.emissiveIntensity=state.tail*1.6}
  }
 }
}

export async function vehicle(entry,adapt,environment){
 const root=await parse(entry)
 try{
  const rig=makeRig(root,entry.flip,adapt)
  rig.studio.environment=environment
  return {...rig,free(){dispose(rig.car)}}
 }catch(error){dispose(root);throw error}
}

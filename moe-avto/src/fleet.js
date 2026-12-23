// The other cars of the park: they drive into the same studio as the owner's car.
import * as T from 'three'
import {inRoom} from './studio.js'
export const urls={xceed:'./fleet/xceed.bin',model3:'./fleet/model3.bin',sprinter:'./fleet/sprinter.bin',concept:'./fleet/concept.bin',song:'./fleet/song.bin'}
export async function unpack(url){
 let b=url.startsWith('data:')?Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0)).buffer:await (await fetch(url)).arrayBuffer()
 if(new Uint8Array(b)[0]===31)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return b
}
async function read(url){
 const b=await unpack(url),n=new DataView(b).getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(b,8,n))),at=8+n
 for(const p of head.parts){
  const g=p.geo=new T.BufferGeometry(),raw=new Int16Array(b,at+p.p,p.v*3)
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(raw,v=>v/head.scale),3))
  g.setAttribute('normal',new T.BufferAttribute(new Int16Array(b,at+p.n,p.v*3),3,true))
  g.setAttribute('baked',new T.BufferAttribute(new Uint8Array(b,at+p.a,p.v),1,true))
  if(p.u!=null)g.setAttribute('uv',new T.BufferAttribute(new Uint16Array(b,at+p.u,p.v*2),2,true))
  g.setIndex(new T.BufferAttribute(new (p.wide?Uint32Array:Uint16Array)(b,at+p.x,p.i),1))
 }
 head.maps={}
 for(const [k,[o,l]] of Object.entries(head.images)){
  const t=head.maps[k]=new T.Texture(await createImageBitmap(new Blob([new Uint8Array(b,at+o,l)],{type:'image/jpeg'}),{colorSpaceConversion:'none'}))
  t.flipY=false;t.anisotropy=8;t.wrapS=t.wrapT=T.RepeatWrapping;if(k==='details')t.colorSpace=T.SRGBColorSpace
  t.needsUpdate=true
 }
 return head
}
const TYRE=r=>`
 float R=length(L.yz),A=atan(L.z,L.y);
 float side=smoothstep(${(r*.985).toFixed(4)},${(r*.95).toFixed(4)},R);
 float rib=band(R-${(r*.84).toFixed(4)},.0016,.001)+band(R-${(r*.90).toFixed(4)},.0010,.0008);
 float block=(1.-side)*max(band(fract(abs(L.x)*24.)-.5,.10,.05),.75*band(fract(A*22.+abs(L.x)*9.)-.5,.10,.06));
 cavity=1.-.75*block;diffuseColor.rgb*=1.+.5*rib*side;roughnessFactor=mix(.93,.72,side)-.12*rib*side;`
function materials(head){
 const P=(o,x)=>inRoom(new T.MeshPhysicalMaterial(o),{baked:true,...x}),S=(o,x)=>inRoom(new T.MeshStandardMaterial(o),{baked:true,...x})
 const lamp='totalEmissiveRadiance+=lamp*run*',tail='totalEmissiveRadiance+=vec3(1.,.012,.004)*tail*'
 const m={
  body:P({roughness:.42,clearcoat:1,clearcoatRoughness:.03}),
  glass:P({color:0x050807,roughness:.02,transparent:true,opacity:.42,depthWrite:false},{glass:'plain'}),
  cover:P({color:0x0a0c0e,roughness:.02,transparent:true,opacity:.10,depthWrite:false},{glass:'plain'}),
  glassy:P({color:0x040607,roughness:.05,clearcoat:1,clearcoatRoughness:.01}),
  black:S({color:0x101113,roughness:.72}),gloss:P({color:0x060708,roughness:.25,clearcoat:1,clearcoatRoughness:.04}),
  chrome:S({color:0xc9ccd1,roughness:.13,metalness:1}),metal:S({color:0x8b8f95,roughness:.3,metalness:1}),
  alloy:S({roughness:.28,metalness:1}),disc:S({color:0x8d8f93,metalness:1,roughness:.34}),tire:S({color:0x17181a,roughness:.8},{detail:TYRE(head.r)}),
  caliper:P({color:0x9b1016,roughness:.38,clearcoat:.9,clearcoatRoughness:.08}),
  seats:S({color:0x2b2c30,roughness:.6}),interior:S({color:0x0e0f11,roughness:.7}),
  lamp:S({color:0xb9bdc3,roughness:.12,metalness:.8},{detail:lamp+'1.6;'}),drl:S({color:0xdfe3e8,roughness:.3},{detail:lamp+'7.;'}),
  lens:P({color:0x6a0805,roughness:.2,clearcoat:1,clearcoatRoughness:.03},{detail:tail+'.10;'}),tail:P({color:0x8c0c08,roughness:.25,clearcoat:1},{detail:tail+'1.5;'}),
  amber:P({color:0xb4560c,roughness:.25,clearcoat:1})
 }
 if(head.id==='concept')m.seats.color.set(0x5c1414),m.glass.opacity=.55
 if(head.id==='song')m.caliper.color.set(0x55585d)
 if(head.id==='sprinter')m.black.color.set(0x17181b),m.drl.color.set(0x9aa0a6),m.drl.roughness=.1,m.drl.metalness=.7
 if(head.maps.mask){
  // One atlas for the whole shell: grey level of the source texture tells paint from trim.
  m.atlas=P({roughness:.42,clearcoat:1,clearcoatRoughness:.03,map:head.maps.mask,normalMap:head.maps.normal,normalScale:new T.Vector2(.55,.55)},
   {detail:`vec3 k=texture2D(map,vMapUv).rgb;float paint=smoothstep(.80,.93,k.r),lens=smoothstep(.4,.8,k.b);
    diffuseColor.rgb=mix(vec3(.75*k.r*k.r+.004),diffuse,paint);metalnessFactor=mix(smoothstep(.45,.6,k.r),metalness,paint);roughnessFactor=mix(.24,roughness,paint);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.14,.006,.004),lens);metalnessFactor*=1.-lens;
    totalEmissiveRadiance+=vec3(1.,.012,.004)*tail*lens*.55;cavity=mix(1.,smoothstep(0.,.8,k.g),.9);`})
  m.details=S({map:head.maps.details,roughness:.55},{detail:'if(L.z<-1.75&&L.y>.55&&abs(L.x)>.45){diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5),.4);totalEmissiveRadiance+=lamp*run*.9;}'})
 }
 return m
}
export async function fleetCar(id){
 const head=await read(urls[id]),mats=materials(head),car=new T.Group(),hull=new T.Group(),wheels=[],doors={}
 car.add(hull)
 for(const [k,at] of head.hubs.entries()){
  const steer=new T.Group(),rim=new T.Group(),side=new T.Group()
  steer.position.set(...at);side.rotation.y=at[0]>0?Math.PI:0;car.add(steer);steer.add(side);side.add(rim)
  wheels.push({steer,rim,side,front:k<2,dir:at[0]>0?-1:1})
 }
 let triangles=0
 for(const p of head.parts){
  const make=()=>{const o=new T.Mesh(p.geo,mats[p.role]??mats.black);o.name=p.role;if(p.role==='glass'||p.role==='cover')o.renderOrder=p.role==='glass'?2:1;triangles+=p.i/3;return o}
  if(p.group==='main')hull.add(make());else if(p.group.startsWith('door')){let h=doors[p.group];if(!h){h=doors[p.group]=new T.Group();h.position.set(...p.at);hull.add(h)}h.add(make())}else for(const w of wheels)(p.group==='wheel'?w.rim:w.side).add(make())
 }
 return {...head,car,hull,mats,triangles,
  pose(s){
   if(doors.doorL){doors.doorL.rotation.y=-(s.doorL??0);doors.doorR.rotation.y=s.doorR??0}
   car.position.z=s.travel;hull.rotation.x=s.pitch;hull.position.y=-Math.abs(s.pitch)*.28
   for(const w of wheels){w.steer.rotation.y=w.front?s.steer:0;w.rim.rotation.x=w.dir*s.spin*.358/head.r}
  }}
}

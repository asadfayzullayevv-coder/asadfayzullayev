// Runs the city on the shared canvas: gestures, camera flights, pins and the render loop.
import * as scene from './drive.js'
import {clamp,rad} from './rig.js'
const el=s=>document.querySelector(s),layer=el('#map'),pinsBox=el('#pins')
const quick=location.search.includes('quick=1') // tests only
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
let city=null,loading=null,rig,open=false,request=0,last=0,night=0,nightTo=0,flight=null,follow=null,touched=0,idle=0
let pins=[],cars=[],tap=null,tick=null,inset={top:120,bottom:300,right:0},shift=[0,0]
const vel={x:0,z:0,yaw:0},wrap=a=>((a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI
export const state={get city(){return city},get open(){return open}}
export function load(progress){
 return loading??=Promise.all([scene.ready(),import('./city.js'),document.fonts.load('600 40px "Inter Tight Variable"','Амир Temur').catch(()=>{})]).then(async([r,m])=>{
  rig=r;if(!r.gl)throw new Error('Для карты нужен WebGL 2.')
  city=await m.createCity(r.gl,progress);return city
 }).catch(e=>{loading=null;throw e})
}
export async function show(progress){
 const c=await load(progress)
 if(!open){open=true;scene.suspend(true);layer.hidden=false;document.querySelector('main').classList.add('mapped');night=nightTo;last=0}
 go();return c
}
export function hide(){
 if(!open)return
 open=false;layer.hidden=true;follow=null;flight=null;document.querySelector('main').classList.remove('mapped');cancelAnimationFrame(request);request=0;scene.suspend(false)
}
export function setNight(v){nightTo=v?1:0;go()}
export function setCars(list){cars=list;go()}
export function setInset(o){Object.assign(inset,o);go()}
export function onTap(fn){tap=fn}
export function onTick(fn){tick=fn;go()}
export function setFollow(fn){follow=fn;flight=null;go()}
// Pins: {id,x,z,y,html,cls,label,rank,act}
export function setPins(list){
 const old=new Map(pins.map(p=>[p.id,p]))
 pins=list.map(p=>{
  const o=old.get(p.id);old.delete(p.id)
  const n=o?.n??document.createElement(p.act?'button':'div')
  if(o?.html!==p.html)n.innerHTML=p.html
  n.className='pin '+(p.cls??'');if(p.act){n.dataset.act=p.act;n.setAttribute('aria-label',p.label??'')}
  if(!o){n.style.opacity=0;pinsBox.append(n)}
  return {...p,n}
 })
 for(const o of old.values())o.n.remove()
 go()
}
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
export function fly(to,ms=1100){
 const c=city.cam,from={...c};follow=null;vel.x=vel.z=vel.yaw=0
 const goal={x:c.x,z:c.z,dist:c.dist,yaw:c.yaw,pitch:c.pitch,y:0,fov:38,...to};goal.yaw=from.yaw+wrap(goal.yaw-from.yaw);from.y??=0
 if(calm||ms===0){Object.assign(c,goal);flight=null;go();return Promise.resolve()}
 return new Promise(done=>{const hop=Math.min(2.2,Math.hypot(goal.x-from.x,goal.z-from.z)/Math.max(from.dist,goal.dist)*.28);flight={from,goal,t:0,ms,hop,done};go()})
}
// Frame a set of points between the header and the sheet.
export function fit(points,o={},ms){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
 const w=innerWidth-inset.right-Math.min(150,innerWidth*.34),h=Math.max(150,innerHeight-inset.top-inset.bottom-50),yaw=o.yaw??0,c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
 const W=(x1-x0)*c+(z1-z0)*s,H=(x1-x0)*s+(z1-z0)*c,k=2*Math.tan(19*rad),pitch=o.pitch??58*rad
 const dist=clamp(Math.max(W/k*innerHeight/w,H*Math.sin(pitch)/k*innerHeight/h)*1.12,o.min??380,o.max??11500)
 return fly({x:(x0+x1)/2,z:(z0+z1)/2,dist,yaw,pitch},ms)
}
const go=()=>{if(open&&city&&!request)request=requestAnimationFrame(frame)}
function frame(now){
 request=0;if(!open)return
 const dt=last?Math.min(.1,(now-last)/1000):.016
 // the living city idles at half rate
 const active=flight||follow||fingers.size||now-touched<900||Math.abs(night-nightTo)>.003||Math.abs(vel.x)+Math.abs(vel.z)>.5
 if(!active&&!document.hidden&&last&&now-last<(quick?500:30)){request||=requestAnimationFrame(frame);return}
 last=now
 const c=city.cam
 night+=(nightTo-night)*(calm?1:1-Math.exp(-dt*4));if(Math.abs(night-nightTo)<.003)night=nightTo
 if(flight){
  flight.t+=dt*1000;const t=Math.min(1,flight.t/flight.ms),k=ease(t),{from,goal}=flight
  for(const q of ['x','z','yaw','pitch','y','fov'])c[q]=from[q]+(goal[q]-from[q])*k
  c.dist=Math.exp(Math.log(from.dist)+(Math.log(goal.dist)-Math.log(from.dist))*k)*(1+flight.hop*Math.sin(Math.PI*t))
  if(t>=1){const d=flight.done;flight=null;d()}
 }else if(!follow&&!fingers.size){
  const f=Math.exp(-dt*4.5);c.x+=vel.x*dt;c.z+=vel.z*dt;c.yaw+=vel.yaw*dt;vel.x*=f;vel.z*=f;vel.yaw*=f
 }
 tick?.(dt);if(!open)return
 if(follow)follow(c,dt)
 c.x=clamp(c.x,-city.X,city.X);c.z=clamp(c.z,-city.Z,city.Z)
 const vw=innerWidth,vh=innerHeight,k=1-Math.exp(-dt*7)
 // the middle of the free part of the screen is the point the camera looks at
 const sx=-inset.right/2,sy=(inset.top-inset.bottom)/2;shift[0]+=(sx-shift[0])*(calm?1:k);shift[1]+=(sy-shift[1])*(calm?1:k)
 rig.size(!!(flight||follow||fingers.size),dt)
 city.detail=quick?.02:[1,.85,.7,.5][rig.tier()]
 city.place(vw,vh,shift[0],shift[1])
 city.draw(cars,dt,night,calm)
 const fine=cars.find(c=>c.fine);if(fine)rig.street(city.camera,fine,night,city.U.sun.value)
 layout(vw,vh)
 if(document.hidden)last=0;else request||=requestAnimationFrame(frame)
}
document.addEventListener('visibilitychange',()=>{last=0;go()})
function layout(vw,vh){
 const taken=[]
 for(const p of [...pins].sort((a,b)=>(b.rank??0)-(a.rank??0))){
  const q=(p.max&&city.cam.dist>p.max)?null:city.project(p.x,p.y??0,p.z,vw,vh)
  let on=q&&q[0]>-30&&q[0]<vw+30&&q[1]>inset.top+4&&q[1]<vh-inset.bottom-(inset.right?0:20)&&(!inset.right||p.keep||q[0]<vw-inset.right-24)
  if(on){
   const w=p.w??=p.n.offsetWidth,h=p.h??=p.n.offsetHeight,edge=vw-inset.right;if(q[0]>-20&&q[0]<edge+20)q[0]=clamp(q[0],w/2+8,edge-w/2-8)
   const hit=taken.some(t=>Math.abs(t[0]-q[0])<(t[2]+w)/2+3&&Math.abs(t[1]-q[1])<(t[3]+h)/2+2)
   if(hit&&!p.keep)on=false;else taken.push([q[0],q[1],w,h])
   p.n.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`
  }
  if(p.on!==on){p.on=on;p.n.style.opacity=on?1:0;p.n.style.visibility=on?'visible':'hidden'}
 }
}
// --- gestures
const fingers=new Map();let start=null,moved=false
const world=(x,y)=>city.pick(x,y,innerWidth,innerHeight)
layer.addEventListener('pointerdown',e=>{
 if(!city||e.target.closest('.pin'))return
 layer.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY]);touched=performance.now();flight=null;vel.x=vel.z=vel.yaw=0
 if(fingers.size===1)moved=false;grip(e);go()
})
function grip(e){
 const f=[...fingers.values()],c=city.cam
 start={cam:{...c},f:f.map(q=>[...q]),turn:e?.button===2||e?.shiftKey||e?.ctrlKey,last:performance.now()}
 if(f.length>1){start.d=Math.hypot(f[0][0]-f[1][0],f[0][1]-f[1][1]);start.a=Math.atan2(f[1][1]-f[0][1],f[1][0]-f[0][0]);start.mid=[(f[0][0]+f[1][0])/2,(f[0][1]+f[1][1])/2]}
}
layer.addEventListener('pointermove',e=>{
 if(!fingers.has(e.pointerId))return
 const p=fingers.get(e.pointerId),dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY
 const f=[...fingers.values()],c=city.cam,now=performance.now();touched=now
 if(!moved&&Math.hypot(f[0][0]-start.f[0][0],f[0][1]-start.f[0][1])<6&&f.length<2)return
 moved=true
 if(follow?.orbit){follow.orbit(dx,dy);return}
 if(f.length===1&&!start.turn){
  const k=c.dist*2*Math.tan(c.fov*rad/2)/innerHeight,s=Math.sin(c.yaw),q=Math.cos(c.yaw),v=dy/Math.max(.35,Math.sin(c.pitch)),mx=-(dx*q+v*s)*k,mz=(dx*s-v*q)*k
  c.x+=mx;c.z+=mz;const t=Math.max(8,now-start.last)/1000;start.last=now;vel.x=vel.x*.6+mx/t*.4;vel.z=vel.z*.6+mz/t*.4
 }else if(start.turn&&f.length===1){c.yaw-=dx*.006;c.pitch=clamp(c.pitch+dy*.005,16*rad,88*rad)}
 else if(f.length>1){
  const d=Math.hypot(f[0][0]-f[1][0],f[0][1]-f[1][1]),a=Math.atan2(f[1][1]-f[0][1],f[1][0]-f[0][0]),m=[(f[0][0]+f[1][0])/2,(f[0][1]+f[1][1])/2]
  c.dist=clamp(start.cam.dist*start.d/Math.max(20,d),90,12000);const turn=wrap(a-start.a);c.yaw=start.cam.yaw+(Math.abs(turn)>.06?turn:0)
  const lift=m[1]-start.mid[1];if(Math.abs(d/start.d-1)<.18&&Math.abs(lift)>14)c.pitch=clamp(start.cam.pitch+lift*.005,16*rad,88*rad)
 }
 go()
})
const release=e=>{
 if(!fingers.delete(e.pointerId))return
 touched=performance.now();if(performance.now()-start.last>90)vel.x=vel.z=0
 if(fingers.size)grip();else if(!moved&&e.type==='pointerup'&&tap){const w=world(e.clientX,e.clientY);if(w)tap(w,e)}
 go()
}
layer.addEventListener('pointerup',release);layer.addEventListener('pointercancel',release)
layer.addEventListener('contextmenu',e=>e.preventDefault())
layer.addEventListener('wheel',e=>{e.preventDefault();if(!city)return;const c=city.cam;flight=null;touched=performance.now()
 if(follow?.zoom){follow.zoom(e.deltaY);return}
 const a=world(e.clientX,e.clientY),d=c.dist;c.dist=clamp(c.dist*Math.exp(e.deltaY*.0013),90,12000);if(a){const k=1-c.dist/d;c.x+=(a[0]-c.x)*k;c.z+=(a[1]-c.z)*k}go()},{passive:false})
export function key(e){
 if(!open||!city)return false
 const c=city.cam,s=c.dist*.12,m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
 if(m)fly({x:c.x+(m[0]*Math.cos(c.yaw)+m[1]*Math.sin(c.yaw))*s,z:c.z+(-m[0]*Math.sin(c.yaw)+m[1]*Math.cos(c.yaw))*s},180)
 else if(e.key==='+'||e.key==='=')fly({dist:c.dist*.7},220);else if(e.key==='-')fly({dist:Math.min(12000,c.dist*1.4)},220);else return false
 return true
}
addEventListener('resize',()=>{for(const p of pins)p.w=p.h=null;go()})

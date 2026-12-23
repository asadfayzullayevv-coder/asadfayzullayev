import {create,clamp,smooth,rad} from './rig.js'
const el=s=>document.querySelector(s)
const root=el('#garage'), car=el('#vehicle'),surface=el('#surface')
const START=46, DURATION=6400, R=.358
const style=[0,0,0],arm={angle:START,elevation:6.8,zoom:1,x:0,y:.78,z:0,steer:0,left:0,right:0,head:0,night:0,slide:0}
const dest={...arm},reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let renderer,request=0,previous=0,drive=null,orbit=null,velocity=0,spin=0,roll=0,finishBlend=1,from=style.slice(),dragging=false,resetting=false
const place={}
let plateText='',lit=0
const loading=Promise.all([create(el('#model')),document.fonts.load('700 40px "Sofia Sans Condensed Variable"','UZ01').catch(()=>{})]).then(async([r])=>{
 renderer=r;await r.stand(null);r.place(ground);if(plateText)r.plate(plateText);schedule();return r
})
export function plate(text){plateText=text;renderer?.plate(text);schedule()}
let ground='mountains'
export function venue(name){ground=name;loading.then(r=>{r.place(name);schedule()})}
export function film(wrap,tint){loading.then(r=>{r.film(wrap,tint);schedule()})}
export function model(){return renderer?.info()}
export async function replaceVehicle(file){
 const r=await loading
 let saved
 if(file==='flip')saved=await r.flip()
 else saved=await r.change(file?{bytes:await file.arrayBuffer(),name:file.name,flip:false}:null)
 schedule()
 return saved
}
const near=(to,cur)=>((to-cur)%360+540)%360-180
const contacts=new Map()
let swap=null
// The current car rolls out, the next one rolls in.
export async function stand(id,look){
 const r=await loading
 if(swap){if(swap.phase===0&&!suspended){swap.next=[id,look];return}swap.done();swap=null;arm.slide=0}
 if(suspended||reduced||location.search.includes('skip=1')){await r.stand(id,look);schedule();return}
 await new Promise((done,fail)=>{
  swap={t:0,phase:0,next:[id,look],done}
  previous=0;schedule()
  Promise.resolve(id&&id!=='ferrari'?r.bring(id):null).then(()=>{if(swap)swap.ready=true;schedule()},e=>{swap=null;arm.slide=0;schedule();fail(e)})
 })
}
export let suspended=false
export const dress=async(id,look)=>{const r=await loading;await r.stand(id,look);schedule()}
let watcher=null,busy=0,lazy=0
const quick=location.search.includes('quick=1') // tests only
export function watch(fn){watcher=fn;schedule()}
export function view(a,e,zoom=1){dest.left=dest.right=0;setPose(a,e,zoom);status()}
// Headlights answer the key.
export function blink(n=2){let i=0;const f=()=>{dest.head=arm.head=i%2?lit:1.2;schedule();if(++i<=n*2)setTimeout(f,150);else{dest.head=lit;schedule()}};f()}
export function suspend(v){suspended=v;previous=0;if(v&&swap){const s=swap;swap=null;arm.slide=0;renderer.stand(...s.next);s.done()}if(!v)schedule()}
// Off the line and back again.
let dash=0
export function launch(){dash=.001;previous=0;schedule()}
export const ready=()=>loading
export const night=()=>dest.night
function schedule(){if(renderer&&!request&&!suspended)request=requestAnimationFrame(frame)}
function setPose(a=START,e=6.8,zoom=1,x=0,y=renderer?.height()??.78,z=0,steer=0){
 orbit=null;velocity=0
 Object.assign(dest,{angle:arm.angle+near(a,arm.angle),elevation:e,zoom,x,y,z,steer})
 schedule()
}
function status(){
 el('[data-act=door]').setAttribute('aria-pressed',String(!!(dest.left||dest.right)))
 el('[data-act=steer]').setAttribute('aria-pressed',String(!!dest.steer))
 el('[data-act=spin]').setAttribute('aria-pressed',String(!!orbit))
}
export function home(colors){
 finish(colors,-1);dest.left=dest.right=0;setPose();status()
}
// Headlights and the room belong together: lamps on, studio off.
export function lights(active){dest.head=dest.night=lit=active?1:0;schedule()}
export function finish(colors,index=-1){
 from=style.slice()
 style.splice(0,3,...colors)
 finishBlend=index===-1?1:0
 if(index===1)roll+=Math.PI*2
 schedule()
}
export function travel(i){
 car.dataset.focus=i
 dest.left=dest.right=0
 if(i===1)setPose(66,5,2.6,-.80,.46,-1.38,.22)
 else if(i===2)setPose(28,6,1.8,-.36,.80,-1.95,0)
 else setPose()
 status()
}
export function turn(d){
 orbit=null;velocity=0;dest.angle+=d;status();schedule()
}
export function showcase(){
 orbit=null;velocity=0;dest.zoom=Math.max(1,dest.zoom);if(!reduced)spinAround();status();schedule()
}
export function spinAround(){
 if(orbit){orbit=null;dest.angle=arm.angle}
 else{velocity=0;orbit={a:arm.angle,clock:0}}
 status();schedule()
}
export function steering(){
 if(orbit)spinAround()
 dest.steer=dest.steer?0:.34;status();schedule()
}
export function door(){
 if(orbit)spinAround()
 const side=Math.sin(arm.angle*rad)<-.02?'right':'left'
 if(dest.left||dest.right){dest.left=dest.right=0;dest.zoom=1;dest.elevation=6.8}
 else{
  dest[side]=1.05
  dest.zoom=.91
  dest.angle=arm.angle+near(side==='left'?133:-133,arm.angle)
  dest.elevation=11
 }
 status();schedule()
}
export function pause(){
 if(!drive)return
 drive.paused=!drive.paused;previous=performance.now()
 el('[data-act=pause]').textContent=drive.paused?'Продолжить':'Пауза'
 schedule()
}
let skipPending=false
export function skip(){
 if(drive){drive.done();drive=null}else if(root.classList.contains('intro'))skipPending=true
 schedule()
}
export async function start(colors,done,first=false){
 if(first&&(reduced||location.search.includes('skip=1'))){
  await loading;home(colors);done();return
 }
 await loading
 if(skipPending){skipPending=false;home(colors);done();return}
 home(colors);Object.assign(arm,dest)
 lit=0;arm.head=arm.night=1;dest.head=dest.night=0
 spin=roll=0
 drive={clock:0,paused:false,done}
 el('[data-act=pause]').textContent='Пауза'
 previous=0;schedule()
}
function frame(now){
 request=0
 if(suspended)return
 const dt=previous?Math.min(.2,(now-previous)*.001):.016
 previous=now
 let live=dragging
 // The car glides to wherever the layout leaves room for it.
 const box=car.getBoundingClientRect(),goal={x:box.x+box.width/2,y:box.y+box.height/2,w:box.width,h:box.height}
 for(const k in goal){
  const d=goal[k]-(place[k]??goal[k])
  if(Math.abs(d)>.4&&!reduced){place[k]+=d*(1-Math.exp(-dt*7));live=true}else place[k]=goal[k]
 }
 if(orbit){
  orbit.clock+=dt
  dest.angle=arm.angle=orbit.a+360*smooth(0,7.8,orbit.clock)
  if(orbit.clock>=7.8){orbit=null;status()}
  live=true
 }
 if(!dragging&&Math.abs(velocity)>.25){
  dest.angle+=velocity*dt;velocity*=Math.exp(-dt*5.3);live=true
 }
 for(const k in arm){
  const d=dest[k]-arm[k]
  if(Math.abs(d)>.0002){
   arm[k]+=d*(1-Math.exp(-dt*(dragging?32:k==='left'||k==='right'?5.7:k==='angle'?9:8)))
   live=true
  }else arm[k]=dest[k]
 }
 if(finishBlend<1){finishBlend=Math.min(1,finishBlend+dt*2.45);live=true}
 if(Math.abs(roll-spin)>.001){spin+=(roll-spin)*(1-Math.exp(-dt*5.9));live=true}
 if(swap){
  swap.t+=dt;live=true
  if(swap.phase===0){arm.slide=-15*Math.pow(Math.min(1,swap.t/.55),2.2);if(swap.t>=.55&&swap.ready){swap.phase=1;swap.t=0;renderer.stand(...swap.next).then(()=>{swap&&(swap.phase=2,swap.t=0);schedule()})}}
  else if(swap.phase===2){arm.slide=15*Math.pow(1-Math.min(1,swap.t/1.05),2.6);if(swap.t>=1.05){arm.slide=0;swap.done();swap=null}}
  else arm.slide=-15
 }
 if(dash){dash+=dt;live=true;if(dash<.9)arm.slide=-17*Math.pow(dash/.9,2);else if(dash<2){const k=(dash-.9)/1.1;arm.slide=15*Math.pow(1-k,2.6)}else{dash=0;arm.slide=0}}
 let t=6,travel=0,pitch=0,zoom=arm.zoom,angle=arm.angle,elevation=arm.elevation,ambient=1,head=arm.head,night=arm.night,tail=.25+.55*arm.night,distance=9.7
 if(drive){
  if(!drive.paused){drive.clock+=dt*1000;live=true}
  t=drive.clock*.001
  const move=smooth(1.09,5.15,t),orbitA=smooth(1.92,5.84,t)
  travel=11.85*(1-move)
  angle-=START*(1-orbitA)-12.5*Math.sin(Math.PI*orbitA)**2
  elevation-=5.7*(1-orbitA)+1.3*Math.sin(Math.PI*move)
  const pull=smooth(1.08,2.56,t)
  const dolly=1.79*(1-pull)+pull*(.49+.51*move+.34*Math.sin(Math.PI*move))
  zoom*=Math.min(dolly,1.013+.75*Math.pow(1-Math.abs(Math.sin(angle*rad)),3.4))
  distance=7+travel*.79+2.7*orbitA
  ambient=.25*smooth(.5,1.5,t)+.75*smooth(1.5,3.2,t)
  night=1-(1-lit)*smooth(3.9,5.7,t)
  head=smooth(.25,.9,t)*(1-(1-lit)*smooth(5.2,6.2,t))
  root.classList.toggle('lit',night<.55)
  tail=.13*move+.87*smooth(3.7,4.48,t)-.42*smooth(4.91,5.75,t)
  pitch=.015*Math.exp(-(((t-1.72)/.37)**2))-.023*Math.exp(-(((t-4.93)/.39)**2))+.01*Math.exp(-(((t-5.33)/.19)**2))
  el('.track').style.transform='scaleX('+Math.min(1,drive.clock/DURATION)+')'
  if(drive.clock>=DURATION){const done=drive.done;drive=null;done();live=true}
 }
 zoom*=1-.093*Math.pow(Math.abs(Math.sin(rad*angle)),5)
 renderer.draw({angle,elevation,distance,zoom,rect:place,night,focus:[arm.x,arm.y,arm.z],spin:spin+(travel+arm.slide)/R,slide:arm.slide,pitch,steer:arm.steer,doorL:arm.left,doorR:arm.right,tail,run:head,travel,ambient,colors:style,from,mix:smooth(0,1,finishBlend)},live,dt)
 watcher?.(renderer.camera)
 if(live){busy=now;schedule()}
 // the lake keeps moving for a while, then the phone may rest
 else if(ground!=='studio'&&!reduced&&!quick&&renderer.tier()===0&&now-busy<25000&&['home','full'].includes(root.dataset.mode)){clearTimeout(lazy);lazy=setTimeout(schedule,34)}
}
export function install(){
 const distance=()=>{const [a,b]=[...contacts.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
 let drag,block=false
 surface.onpointerdown=e=>{
  if(e.button!==0)return
  contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});surface.setPointerCapture(e.pointerId)
  if(contacts.size===1){
   orbit=null;status();velocity=0;dest.angle=arm.angle;block=false
   drag={x:e.clientX,y:e.clientY,time:performance.now(),a:arm.angle,b:arm.elevation,prev:e.clientX}
  }else if(contacts.size===2){drag.zoom=arm.zoom;drag.dist=distance();block=true}
  dragging=true;schedule()
 }
 surface.onpointermove=e=>{
  if(!contacts.has(e.pointerId))return
  contacts.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(contacts.size>=2){dest.zoom=clamp(drag.zoom*distance()/Math.max(drag.dist,1),.71,1.9);return}
  if(drag.dist)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!block&&Math.hypot(dx,dy)<4)return
  block=true
  const now=performance.now(),speed=195/surface.clientWidth
  velocity=clamp((e.clientX-drag.prev)*speed/Math.max(10,now-drag.time)*1e3,-258,258)
  drag.prev=e.clientX;drag.time=now
  dest.angle=drag.a+dx*speed;dest.elevation=clamp(drag.b+dy*.115,.6,32)
  schedule()
 }
 surface.onpointerup=surface.onpointercancel=e=>{
  contacts.delete(e.pointerId)
  if(contacts.size)return
  if(!drag||performance.now()-drag.time>76)velocity=0
  dragging=false;schedule()
 }
 surface.onclick=e=>{if((block&&e.detail)||drive){e.stopPropagation();block=false}}
 surface.onwheel=e=>{e.preventDefault();dest.zoom=clamp(dest.zoom*Math.exp(-e.deltaY*.001),.68,1.97);schedule()}
 new ResizeObserver(()=>schedule()).observe(car)
 addEventListener('resize',schedule)
}

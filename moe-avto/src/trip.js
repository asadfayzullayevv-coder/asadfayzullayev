// Drives a car along a route and films it.
import {models} from './park.js'
import {clamp,rad} from './rig.js'
const wrap=a=>((a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI,CAP=[60,58,50,40,26,14].map(v=>v/3.6),WIDE=[13.5,12,10,8,6,4]
const quick=location.search.includes('pace=1') // tests only
export const linear=hex=>[1,3,5].map(i=>Math.pow(parseInt(hex.slice(i,i+2),16)/255,2.2))
export function turns(route,city){
 const out=[],dir=s=>{const q=city.along(route,clamp(s,0,route.len));return Math.atan2(q[3],q[2])}
 for(let i=1;i<route.spans.length;i++){
  const s=route.spans[i].s,a=wrap(dir(s+14)-dir(s-14)),last=out.at(-1)
  if(Math.abs(a)>.62&&!(last&&s-last.s<28))out.push({s,a,name:route.spans.slice(i,i+4).find(k=>k.name)?.name??null})
 }
 out.push({s:route.len,a:0,end:true});return out
}
export function drive(city,car,route,on){
 const M=car.model,me={model:M,paint:linear(car.paint),real:true,on:0,x:0,z:0,a:0,steer:0,brake:0},list=turns(route,city)
 const S={s:0,v:0,time:0,wait:0,speedup:1,paused:false,view:'chase',done:false,off:0,car:me}
 let orbit=0,tilt=0,held=0,dist=1,heading=null
 const lane=s=>{const k=route.spans.find(q=>s>=q.s&&s<=q.e)??route.spans.at(-1);return {k,off:k.one?WIDE[k.cls]*.2:Math.max(1.5,WIDE[k.cls]*.26)}}
 const spot=()=>{
  const at=d=>city.along(route,clamp(S.s+d,0,route.len)),a=at(-3.5),b=at(0),c=at(3.5),x=(a[0]+b[0]+c[0])/3,z=(a[1]+b[1]+c[1])/3
  let dx=c[0]-a[0],dz=c[1]-a[1];const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l
  me.x=x-dz*S.off;me.z=z+dx*S.off;const h=Math.atan2(-dx,-dz);heading=heading==null?h:heading+wrap(h-heading)*.35;me.a=heading;me.spin=S.s/.358
  const f=at(9),t=wrap(Math.atan2(-f[2],-f[3])-heading);me.steer+=(clamp(t*.7,-.5,.5)-me.steer)*.2;me.real=S.view!=='top';me.fine=S.fine&&me.real;me.big=true
 }
 S.off=lane(0).off;spot()
 const limit=()=>{
  let v=CAP[lane(S.s).k.cls]
  for(const d of [0,7,14,22,32,44,58]){
   if(S.s+d>route.len)break
   const a=city.along(route,S.s+d),b=city.along(route,Math.min(route.len,S.s+d+9)),t=Math.abs(wrap(Math.atan2(b[3],b[2])-Math.atan2(a[3],a[2]))),m=t>.9?4.2:t>.5?6.2:t>.25?9:t>.12?12.5:99
   v=Math.min(v,Math.sqrt(m*m+2*2.6*Math.max(0,d-2)))
  }
  if(S.speedup===1&&S.view!=='top'){const g=city.ahead(me);v=Math.min(v,Math.sqrt(2*2.6*Math.max(0,g-8)))}
  return Math.min(v,Math.sqrt(2*2.4*Math.max(0,route.len-S.s-1))+.3)
 }
 S.tick=dt=>{
  if(S.done)return
  let left=dt*S.speedup*(quick&&S.speedup>1?20:1)
  while(left>0){
   const h=Math.min(.05,left);left-=h
   if(S.paused){S.v=Math.max(0,S.v-6*h);S.wait+=h}else{const v=limit();me.brake+=((v<S.v-.35?1:0)-me.brake)*.12;S.v+=clamp(v-S.v,-4.2*h,2.3*h);S.time+=h}
   S.s=Math.min(route.len,S.s+S.v*h);S.off+=(lane(S.s).off-S.off)*Math.min(1,h*1.2)
  }
  spot()
  const k=lane(S.s).k,next=list.find(t=>t.s>S.s+2)??list.at(-1)
  city.cutRoute(S.s+2.5);on.step?.({s:S.s,left:route.len-S.s,v:S.v*3.6,street:k.name,next:{...next,d:next.s-S.s}})
  if(route.len-S.s<1.2&&S.v<1){S.done=true;S.v=0;on.done?.()}
 }
 const follow=(c,dt)=>{
  const e=1-Math.exp(-dt*(S.speedup>1?6:3.2)),V={chase:[19,13,46,1.5],top:[430,64,38,0],hood:[9,2.5,58,1.25]}[S.view]
  held-=dt;if(held<0){orbit*=Math.exp(-dt*1.6);tilt*=Math.exp(-dt*1.6)}
  const big=models[M].name.includes('Sprinter')?1.45:1,sky=S.view==='chase'&&(city.blocked(me.x+Math.sin(c.yaw)*17,5,me.z+Math.cos(c.yaw)*17)||city.blocked(me.x+Math.sin(me.a)*17,5,me.z+Math.cos(me.a)*17))?26:0
  const D=V[0]*big*dist*(S.view==='chase'?1+S.v*.012:1)
  c.dist+=(D-c.dist)*e;c.pitch+=((V[1]+tilt+sky)*rad-c.pitch)*e;c.fov+=(V[2]-c.fov)*e;c.y=(c.y??0)+(V[3]*big-(c.y??0))*e
  c.yaw+=wrap(me.a+orbit-c.yaw)*(1-Math.exp(-dt*(S.view==='top'?1.6:2.8)*Math.sqrt(S.speedup)));const f=S.view==='hood'?10.5:S.view==='chase'?3:0
  const tx=me.x-Math.sin(me.a)*f,tz=me.z-Math.cos(me.a)*f,q=c.dist>120&&S.view!=='top'?e:1-Math.exp(-dt*14*S.speedup);c.x+=(tx-c.x)*q;c.z+=(tz-c.z)*q
  me.hide=S.view==='hood'&&c.dist<12
 }
 follow.orbit=(dx,dy)=>{orbit-=dx*.008;tilt=clamp(tilt+dy*.12,-9,60);held=2.4}
 follow.zoom=d=>{dist=clamp(dist*Math.exp(d*.001),.6,4);held=2.4}
 S.follow=follow
 // the line runs in the lane of the car
 S.line={...route,pts:route.pts.map((q,i,p)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,o=lane(q[2]).off;return [q[0]-(b[1]-a[1])/l*o,q[1]+(b[0]-a[0])/l*o,q[2]]})}
 return S
}

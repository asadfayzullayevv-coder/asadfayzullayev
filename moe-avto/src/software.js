// Software triangle rasterizer for webviews with GPU acceleration unavailable.
// Same mesh hierarchy, camera, material groups, joint transforms and depth test.
import {Matrix4} from 'three'
const cap=x=>x<0?0:x>1?1:x
// Keep the silhouette, glass and optics intact. On CPU-only webviews, cluster
// subpixel trim and interior details while moving. Restore all vertices at rest.
function motionMesh(part){
 const {P,N,A,k,F}=part
 if(k===0||k===1||k===2||k===3||k===5||k===8||k===11||A.length<800)return part
 const cells=new Map(),ids=new Uint16Array(A.length)
 const pos=[],normal=[],ao=[],faces=[]
 const scale=k===6?120:k===4?93:45
 for(let i=0,j=0;i<A.length;i++,j+=3){
  const key=Math.round(P[j]*scale)*1048576+Math.round(P[j+1]*scale)*1024+Math.round(P[j+2]*scale)
  let id=cells.get(key)
  if(id===undefined){
   id=ao.length;cells.set(key,id)
   pos.push(P[j],P[j+1],P[j+2]);normal.push(N[j],N[j+1],N[j+2]);ao.push(A[i])
  }
  ids[i]=id
 }
 for(let i=0;i<F.length;i+=3){
  const a=ids[F[i]],b=ids[F[i+1]],c=ids[F[i+2]]
  if(a!==b&&a!==c&&b!==c)faces.push(a,b,c)
 }
 return {...part,P:new Float32Array(pos),N:new Float32Array(normal),A:new Uint8Array(ao),F:new Uint16Array(faces)}
}
export function cpuRenderer(result,scene,camera,mats){
 result.classList.add('software')
 const ctx=result.getContext('2d')
 const lut=new Uint8ClampedArray(16384)
 for(let i=0;i<lut.length;i++){
  const c=i/2048
  lut[i]=255*Math.pow(cap(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14)),1/2.2)
 }
 const tonemap=c=>lut[Math.min(16383,c*2048|0)]
 const band=(x,b,c)=>cap(1-(Math.abs(x)-b)/c)
 let W,H,frame,depth
 const parts=[]
 scene.traverse(o=>{
  if(!o.isMesh||!o.geometry.attributes.baked)return
  const {position,normal,baked}=o.geometry.attributes
  parts.push({o,P:position.array,N:Float32Array.from(normal.array,x=>x/32767),A:baked.array,
   k:o.userData.kind,F:o.geometry.index.array,V:new Float32Array(position.count*7)})
 })
 const matrix=new Matrix4(),vp=new Matrix4()
 parts.sort((a,b)=>Number(a.o.material.transparent)-Number(b.o.material.transparent))
 const moving=parts.map(motionMesh)
 function size(w,h){
  W=result.width=w;H=result.height=h
  depth=new Float32Array(w*h)
  frame=ctx.createImageData(w,h)
 }
 function draw({night,level:power,run:beam,tail,lamp:head}){
  depth.fill(1e6)
  const out=frame.data;out.fill(0)
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const eye=camera.position
  const level=power*(1-.82*night),base=mats.body.color,rim=mats.alloy.color
  const batch=W*H<6e5?moving:parts
  for(let j=0;j<batch.length;j++){
   const {o,P,N,A,V,F,k}=batch[j],m=matrix.multiplyMatrices(vp,o.matrixWorld).elements
   const a=o.matrixWorld.elements
   for(let t=0,i=0,j=0;t<P.length;t+=3,i+=7,j++){
    const x=P[t],y=P[t+1],z=P[t+2],X=N[t],Y=N[t+1],Z=N[t+2]
    const d=m[3]*x+m[7]*y+m[11]*z+m[15]
    const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
    V[i]=(1+u/d)*W*.5-.5;V[i+1]=(1-v/d)*H*.5-.5;V[i+2]=d
    const nx=a[0]*X+a[4]*Y+a[8]*Z,ny=a[1]*X+a[5]*Y+a[9]*Z,nz=a[2]*X+a[6]*Y+a[10]*Z
    const wx=a[0]*x+a[4]*y+a[8]*z+a[12],wy=a[1]*x+a[5]*y+a[9]*z+a[13],wz=a[2]*x+a[6]*y+a[10]*z+a[14]
    const vx=(eye.x-wx)/d,vy=(eye.y-wy)/d,vz=(eye.z-wz)/d
    const nv=cap(nx*vx+ny*vy+nz*vz),f=(1-nv)**4
    const ry=2*nv*ny-vy,rx=2*nv*nx-vx,rz=2*nv*nz-vz
    const sky=ry+wy*.1+.018*rz
    const ao=A[j]/255,occ=ao*ao
    const diff=(.20+.58*cap(ny*.93-.42*nz)+.52*cap(ny*.76-nx*.46+nz*.34)+.58*cap(nx*.78+.6*ny-.3*nz))*(.19+.81*cap((y-.09)*1.86))
    let env=.03+.28*band(sky-.3,.06,.59)+.13*cap(ry)+.34*band(sky-.05,.02,.1)+.26*band(sky+.42,.08,.12)
    if(k<=2||k===4){
     if(ry>.035){
      const q=Math.abs(rx/ry+wx*.27),l=rz/ry+wz*.27
      env+=band(l-.5,1.45,.46)*(1.65*band(q-.54,.11,.08)+.55*band(q-.5,.16,.7)+2.1*band(q-1.08,.028,.06))
      env+=1.5*band(l-1,.26,.21)*band(q,.86,.53)+1.7*band(l+1.32,.05,.08)*band(q,.65,.38)
     }
     env+=1.7*band(sky-.30,.038,.064)*band(rz+wz*.054,.3,.62)+1.1*band(sky-.18,.035,.06)*cap((Math.abs(rz)-.4)*1.7)
     env+=1.8*band(Math.abs(rz+wz*.054)-.76,.04,.044)*band(sky-.22,.14,.055)
    }
    let R,G,B,alpha=1,glow=0
    if(k===0){
     const l=(.51*diff+.52*env)*(.08+.92*occ)
     const shine=env*((.058+.35*f)*occ+.008*ao)
     R=base.r*l+shine*.86+.054*band(sky-.10,.015,.081)*occ
     G=base.g*l+shine*.95;B=base.b*l+shine
    }else if(k===1){
     const glass=z< -1.28||z>1.94
     const g=glass?env*.31:env*(.021+.235*f)
     R=.004+g*.8;G=.007+g*.89;B=.012+g
     alpha=glass?.1+.34*f:cap(.68+.52*f)
    }else if(k===2){
     const l=(.22*diff+env*.85+.1)*ao
     R=rim.r*l;G=rim.g*l;B=rim.b*l
    }else if(k===3){
     const l=(.45+diff*.63+env*.20)*ao
     R=.019*l;G=.021*l;B=.026*l
    }else if(k===4){R=G=B=(env*.63+.055)*occ}
    else if(k===5||k===13){R=(.31+diff*.75)*ao;G=R*.49;B=.005*ao}
    else if(k===6){
     R=.18*ao;G=.013*ao;B=.006*ao
     if(z>1.94)R+=tail*(.14+1.5*band(Math.sqrt((Math.abs(x)-.768)**2+(y-.873)**2)-.068,.01,.009))
    }else if(k===7){R=G=B=(.055*diff+env*.095)*occ}
    else if(k===12){R=G=B=(.048+.035*diff+.028*env)*ao}
    else{
     const l=(.019*diff+env*(.021+f*.048))*occ
     R=.88*l;G=l;B=1.26*l
     if(k===11)glow=cap((beam-.63)*2.7)*7
     if(k===8&&z< -1)glow=cap((beam*1.75-(z+1.78)*3.85)/.18)*3
    }
    V[i+3]=tonemap(R*level+head.r*glow);V[i+4]=tonemap(G*level+head.g*glow)
    V[i+5]=tonemap(B*level+head.b*glow);V[i+6]=alpha
   }
   for(let i=0;i<F.length;i+=3){
    const p=F[i]*7,q=F[i+1]*7,r=F[i+2]*7
    const x=V[p],y=V[p+1],qx=V[q],qy=V[q+1],rx=V[r],ry=V[r+1]
    const ax=qx-x,ay=qy-y,bx=rx-x,by=ry-y,det=ax*by-bx*ay
    if(det>-.005)continue
    const x0=Math.max(0,Math.ceil(Math.min(x,qx,rx))),x1=Math.min(W-1,Math.floor(Math.max(x,qx,rx)))
    const y0=Math.max(0,Math.ceil(Math.min(y,qy,ry))),y1=Math.min(H-1,Math.floor(Math.max(y,qy,ry)))
    if(x1<x0||y1<y0)continue
    const du=by/det,dv=-ay/det
    for(let iy=y0;iy<=y1;iy++){
     let u=((x0-x)*by-(iy-y)*bx)/det,v=((iy-y)*ax-(x0-x)*ay)/det
     for(let ix=x0;ix<=x1;ix++,u+=du,v+=dv){
      const w=1-u-v
      if(w<-.00001||u<-.00001||v<-.00001)continue
      let index=ix+iy*W
      const z=V[p+2]*w+V[q+2]*u+V[r+2]*v
      if(z>=depth[index])continue
      depth[index]=z
      const alpha=k===1?V[p+6]*w+V[q+6]*u+V[r+6]*v:1
      if(k===3){
       const a=F[i]*3,b=F[i+1]*3,c=F[i+2]*3
       const py=P[a+1]*w+P[b+1]*u+P[c+1]*v-.358
       const pz=P[a+2]*w+P[b+2]*u+P[c+2]*v+(P[a+2]>0?-1.495:1.155)
       const px=P[a]*w+P[b]*u+P[c]*v
       const rad=Math.sqrt(py*py+pz*pz)
       const ang=Math.atan2(pz,py)
       const groove=band((Math.abs(px)*33)%1-.5,.08,.04)*cap((rad-.343)*140)
       const rim=band(rad-.301,.0018,.0008)+band(rad-.325,.001,.0006)+band(rad-.287,.0016,.0007)
       const tread=Math.sin(ang*65+24*Math.abs(px))*cap((rad-.327)*33)
       const mark=band(rad-.311,.006,.001)*band((ang*1.27+5)%1-.5,.178,.01)*cap(((ang*27+100)%1-.42)*20)
       const delta=level*(7*rim-12*groove+2.5*tread+6*mark)
       index*=4
       out[index]=V[p+3]*w+V[q+3]*u+V[r+3]*v+delta
       out[index+1]=V[p+4]*w+V[q+4]*u+V[r+4]*v+delta
       out[index+2]=V[p+5]*w+V[q+5]*u+V[r+5]*v+delta
       out[index+3]=255
       continue
      }
      index*=4
      const inside=(1-alpha)*out[index+3]/255
      out[index]=(V[p+3]*w+V[q+3]*u+V[r+3]*v)*alpha+out[index]*inside
      out[index+1]=(V[p+4]*w+V[q+4]*u+V[r+4]*v)*alpha+out[index+1]*inside
      out[index+2]=(V[p+5]*w+V[q+5]*u+V[r+5]*v)*alpha+out[index+2]*inside
      out[index+3]=255
     }
    }
   }
  }
  ctx.putImageData(frame,0,0)
  // soft contact shadow behind the car
  const m=vp.multiply(parts[0].o.parent.parent.matrixWorld).elements
  const at=(x,z)=>{const w=m[3]*x+m[11]*z+m[15];return [(1+(m[0]*x+m[8]*z+m[12])/w)*W/2,(1-(m[1]*x+m[9]*z+m[13])/w)*H/2]}
  ctx.save();ctx.globalCompositeOperation='destination-over'
  for(const [grow,alpha] of [[.9,.5],[1.05,.28],[1.3,.14]]){
   ctx.filter='blur('+W*.02*grow+'px)';ctx.fillStyle='rgba(8,10,14,'+alpha+')';ctx.beginPath()
   for(let i=0;i<32;i++){const t=i*Math.PI/16,sx=Math.cos(t),sz=Math.sin(t);ctx.lineTo(...at(Math.sign(sx)*Math.abs(sx)**.5*.98*grow,Math.sign(sz)*Math.abs(sz)**.5*2.2*grow))}
   ctx.fill()
  }
  ctx.restore()
 }
 return {size,draw}
}

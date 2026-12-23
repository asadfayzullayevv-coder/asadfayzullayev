// The room: two light setups (day / night), polished floor, contact shadow.
import * as T from 'three'

// Radiance arriving from direction d. The car stands along Z, softboxes hang 4 m above it.
const ROOM=`
float box(vec2 p,vec2 c,vec2 s,float e){vec2 q=abs(p-c)-s;return (1.-smoothstep(-e,e,q.x))*(1.-smoothstep(-e,e,q.y));}
vec3 roomDay(vec3 d){
 float up=max(d.y,0.);
 vec3 c=mix(vec3(.62,.64,.67),vec3(.09,.10,.115),smoothstep(.10,.62,up));
 if(d.y>.05){
  vec2 p=d.xz/d.y*3.4;
  c+=vec3(1.,.985,.96)*3.6*box(p,vec2(0.),vec2(1.0,3.0),.5);
  c+=vec3(.95,.98,1.)*5.2*(box(p,vec2(4.6,0.),vec2(.5,4.6),.14)+box(p,vec2(-4.6,0.),vec2(.5,4.6),.14));
  c+=vec3(1.)*2.6*(box(p,vec2(0.,7.8),vec2(3.,.6),.3)+box(p,vec2(0.,-7.8),vec2(3.,.6),.3));
 }
 // black flags beside the car give the flanks an edge
 float flag=smoothstep(.02,.07,d.y)*(1.-smoothstep(.16,.24,d.y));
 c*=1.-.62*flag*smoothstep(.35,.8,abs(d.x));
 vec3 floorc=vec3(.25,.255,.265);
 return mix(floorc,c,smoothstep(-.035,.015,d.y));
}
vec3 roomNight(vec3 d){
 vec3 c=mix(vec3(.020,.024,.031),vec3(.006,.007,.010),smoothstep(0.,.5,d.y));
 if(d.y>.05){
  vec2 p=d.xz/d.y*3.4;
  c+=vec3(.86,.93,1.)*7.*(box(p,vec2(2.1,0.),vec2(.16,4.4),.10)+box(p,vec2(-2.1,0.),vec2(.16,4.4),.10));
  c+=vec3(.75,.86,1.)*1.5*(box(p,vec2(7.5,0.),vec2(1.3,4.),.6)+box(p,vec2(-7.5,0.),vec2(1.3,4.),.6));
  c+=vec3(1.,.9,.8)*2.6*box(p,vec2(0.,6.5),vec2(3.4,.16),.1);
  c+=vec3(.8,.9,1.)*2.6*box(p,vec2(0.,-7.2),vec2(2.6,.4),.25);
 }
 return mix(vec3(.010,.011,.014),c,smoothstep(-.03,.01,d.y));
}`
export function lighting(gl){
 const pm=new T.PMREMGenerator(gl)
 const bake=fn=>{
  const s=new T.Scene()
  const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
   vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 d;'+ROOM+'void main(){gl_FragColor=vec4('+fn+'(normalize(d)),1.);}'})
  s.add(new T.Mesh(new T.SphereGeometry(10,48,24),m))
  return pm.fromScene(s,0,.1,50,{size:512}).texture
 }
 const out={day:bake('roomDay'),night:bake('roomNight')}
 pm.dispose()
 return out
}

// Occlusion of the floor by the car: lowest surface above each cell, blurred by its height.
export const AREA=[5,8]
export function contactShadow(root){
 const W=200,H=320,h=new Float32Array(W*H).fill(9)
 const v=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
 root.updateMatrixWorld(true)
 root.traverse(o=>{
  if(!o.isMesh||o.userData.noShadow)return
  const p=o.geometry.attributes.position,idx=o.geometry.index
  const n=idx?idx.count:p.count
  for(let i=0;i+2<n;i+=3){
   for(let k=0;k<3;k++){
    v[k].fromBufferAttribute(p,idx?idx.getX(i+k):i+k).applyMatrix4(o.matrixWorld)
    v[k].x=(v[k].x/AREA[0]+.5)*W;v[k].z=(v[k].z/AREA[1]+.5)*H
   }
   const y=Math.max(0,Math.min(v[0].y,v[1].y,v[2].y))
   const [a,b,c]=v
   const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(W-1,Math.floor(Math.max(a.x,b.x,c.x)))
   const z0=Math.max(0,Math.floor(Math.min(a.z,b.z,c.z))),z1=Math.min(H-1,Math.floor(Math.max(a.z,b.z,c.z)))
   const det=(b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z),small=x1-x0<2&&z1-z0<2
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    if(!small){
     if(Math.abs(det)<1e-6)continue
     const u=((x+.5-a.x)*(c.z-a.z)-(c.x-a.x)*(z+.5-a.z))/det,w=((b.x-a.x)*(z+.5-a.z)-(x+.5-a.x)*(b.z-a.z))/det
     if(u<-.02||w<-.02||u+w>1.02)continue
    }
    if(y<h[z*W+x])h[z*W+x]=y
   }
  }
 })
 const layer=(fall,r)=>{
  let a=Float32Array.from(h,y=>Math.exp(-y/fall)),b=new Float32Array(W*H)
  for(let pass=0;pass<3;pass++)for(const [n,m,s,t] of [[H,W,1,W],[W,H,W,1]]){
   for(let j=0;j<n;j++){
    let sum=0
    for(let i=-r;i<m+r;i++){
     if(i+r<m)sum+=a[j*t+(i+r)*s]
     if(i-r-1>=0)sum-=a[j*t+(i-r-1)*s]
     if(i>=0&&i<m)b[j*t+i*s]=sum/(2*r+1)
    }
   }
   [a,b]=[b,a]
  }
  return a
 }
 const near=layer(.035,1),mid=layer(.45,4),far=layer(1.1,17)
 const data=new Uint8Array(W*H*4)
 for(let i=0;i<W*H;i++){
  data[i*4]=255*(1-(1-.85*Math.min(1,near[i]*1.3))*(1-.86*mid[i])*(1-.62*far[i]))
  data[i*4+1]=255*far[i];data[i*4+3]=255
 }
 const tex=new T.DataTexture(data,W,H)
 tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}

export const shared={
 envNight:{value:null},night:{value:0},level:{value:1},mirror:{value:0},
 shadowMap:{value:null},travel:{value:0},lamp:{value:new T.Color()},run:{value:0},tail:{value:0},
 lampAt:{value:new T.Vector2(.70,-1.95)},tailAt:{value:new T.Vector2(.72,2.35)},
 refl:{value:null},resolution:{value:new T.Vector2(1,1)},eye:{value:new T.Vector3()}
}
const ENV=`
uniform sampler2D envNight,shadowMap;uniform float night,level,mirror,travel;varying vec3 vWorld;
vec3 room(vec3 d,float r){
 d.y*=1.-2.*mirror;
 vec3 c=vec3(0.);
 if(night<.999)c+=textureCubeUV(envMap,d,r).rgb*(1.-night);
 if(night>.001)c+=textureCubeUV(envNight,d,r).rgb*night;
 // what the panel sees below the horizon is the floor, dark where the car shades it
 if(d.y<-.02){
  vec2 hit=vWorld.xz+d.xz*(abs(vWorld.y)/-d.y);
  float s=texture2D(shadowMap,(hit-vec2(0.,travel))/vec2(5.,8.)+.5).r;
  c*=mix(1.,1.-.86*s,smoothstep(-.02,-.12,d.y));
 }
 return c*level*envMapIntensity;
}
vec3 getIBLIrradiance(const in vec3 normal){return PI*room(inverseTransformDirection(normal,viewMatrix),1.);}
vec3 getIBLRadiance(const in vec3 viewDir,const in vec3 normal,const in float roughness){
 vec3 r=reflect(-viewDir,normal);
 r=normalize(mix(r,normal,roughness*roughness));
 return room(inverseTransformDirection(r,viewMatrix),roughness);
}`
// Gives a stock three.js PBR material the two-state room, floor occlusion and optional baked AO.
export function inRoom(mat,{baked=false,detail='',glass=false}={}){
 const old=mat.onBeforeCompile
 mat.onBeforeCompile=(s,r)=>{
  old?.call(mat,s,r)
  Object.assign(s.uniforms,shared)
  s.vertexShader=s.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 vWorld,L;'+(baked?'attribute float baked;varying float vBaked;':''))
   .replace('#include <project_vertex>','#include <project_vertex>\nvWorld=(modelMatrix*vec4(transformed,1.)).xyz;L=position;'+(baked?'vBaked=baked;':''))
  s.fragmentShader=s.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 L;uniform vec3 lamp;uniform float run,tail;'+(baked?'varying float vBaked;':'')+'\nfloat band(float a,float b,float c){return 1.-smoothstep(b,b+c,abs(a));}')
   .replace('#include <envmap_physical_pars_fragment>','#ifdef USE_ENVMAP\n'+ENV+'\n#endif')
   .replace('#include <emissivemap_fragment>','float cavity=1.;'+detail)
   .replace('#include <aomap_fragment>',baked?`
    float ao0=vBaked*cavity;
    reflectedLight.indirectDiffuse*=ao0;
    float so=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),ao0,material.roughness);
    reflectedLight.indirectSpecular*=mix(ao0,so,.5);
    #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=smoothstep(.0,.55,ao0);
    #endif`:'#include <aomap_fragment>')
  if(glass)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   float clear=${glass==='plain'?'opacity':'(L.z<-1.28||L.z>1.94)?.05:opacity'};
   vec3 spec=totalSpecular;
   float a=clamp(clear+max(spec.r,max(spec.g,spec.b))*.9,0.,1.);
   gl_FragColor=vec4((totalDiffuse*clear+spec)/max(a,.001),a);`)
 }
 mat.customProgramCacheKey=()=>'room'+baked+glass+detail
 return mat
}

export function floor(){
 const vs='varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}'
 const wall=`
 uniform float night,level;
 vec3 wall(float e){
  vec3 day=mix(vec3(.47,.482,.50),vec3(.20,.208,.225),smoothstep(-.03,.50,e));
  vec3 dark=mix(vec3(.020,.023,.029),vec3(.0045,.005,.0075),smoothstep(-.05,.42,e));
  return mix(day,dark,night)*level;
 }`
 const ground=new T.ShaderMaterial({uniforms:shared,vertexShader:vs,fragmentShader:`
 varying vec3 w;uniform sampler2D refl,shadowMap;uniform vec2 resolution,lampAt,tailAt;uniform vec3 eye,lamp;uniform float travel,run,tail;`+wall+`
 float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.13+7.7;a*=.5;}return s;}
 void main(){
  vec3 v=w-eye;float dist=length(v);v/=dist;
  vec2 q=w.xz-vec2(0.,travel);
  float r=length(w.xz);
  float n=fbm(w.xz*1.1),fine=fbm(w.xz*9.);
  vec2 fw=fwidth(w.xz);
  // expansion joints of the slab, 3.6 m apart
  vec2 j=abs(fract((w.xz+vec2(1.8,.9))/3.6)-.5)*3.6;j=1.8-j;
  float joint=max((1.-smoothstep(.003,.004+fw.x*1.5,j.x))*min(1.,.008/fw.x),(1.-smoothstep(.003,.004+fw.y*1.5,j.y))*min(1.,.008/fw.y))*smoothstep(13.,5.,r);
  vec3 day=vec3(.40,.408,.42)*(1.+.30*exp(-r*r*.06))*(.93+.10*n+.05*fine);
  vec3 dark=vec3(.019,.0215,.026)*(.55+.55*n+.25*fine)*(.55+1.5*exp(-r*r*.045));
  vec3 c=mix(day,dark,night)*level*(1.-.42*joint);
  float s=texture2D(shadowMap,q/vec2(5.,8.)+.5).r;
  c*=mix(1.-.87*s,1.-.80*s,night);
  // beams
  for(float k=-1.;k<2.;k+=2.){
   vec2 b=q-vec2(k*lampAt.x,lampAt.y);float d=-b.y;
   if(d>0.){
    float spread=.20+d*.24,x=(b.x-k*d*.03)/spread;
    float hot=exp(-x*x)*smoothstep(.15,1.3,d)*exp(-d*.27)*(1.-smoothstep(9.,14.,d));
    c+=lamp*run*hot*mix(.10,.55,night)*(.72+.5*fine);
   }
   vec2 t=q-vec2(k*tailAt.x,tailAt.y);
   c+=vec3(1.,.02,.01)*tail*exp(-dot(t,t)*1.5)*mix(.015,.05,night)*smoothstep(-.35,.25,t.y);
  }
  // polished film: sharp at the contact patch, softer away from it
  float fres=.04+.96*pow(1.-max(-v.y,0.),5.);
  vec2 uv=gl_FragCoord.xy/resolution;
  float soft=(.0025+.012*(1.-smoothstep(0.,.8,s)))*clamp(7./dist,.4,2.5);
  vec4 m=vec4(0.);float tw=0.;
  for(int i=0;i<18;i++){
   float a=float(i)*2.39996,rr=sqrt((float(i)+.5)/18.);
   vec2 o=vec2(cos(a)*.55,sin(a)*1.5)*rr*soft;o.y*=resolution.x/resolution.y;
   float wt=1.-.6*rr*rr;
   m+=textureLod(refl,uv+o+(fine-.47)*vec2(.0004,.0010),1.5)*wt;tw+=wt;
  }
  m/=tw;
  float gloss=clamp(fres*1.15+mix(.13,.17,night),0.,.7)*(.72+.45*n);
  vec3 ambient=wall(.1);
  c+=(m.rgb-ambient*m.a)*gloss*(m.a>0.?1.:0.);
  c=max(c,vec3(0.));
  c=mix(c,wall(v.y),smoothstep(4.5,17.,r));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
 }`})
 const dome=new T.ShaderMaterial({uniforms:shared,side:T.BackSide,depthWrite:false,vertexShader:vs,fragmentShader:'varying vec3 w;uniform vec3 eye;'+wall+`
 float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 void main(){gl_FragColor=vec4(wall(normalize(w-eye).y),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;}`})
 const g=new T.Group()
 const plane=new T.Mesh(new T.CircleGeometry(60,64).rotateX(-Math.PI/2),ground)
 const sky=new T.Mesh(new T.SphereGeometry(70,32,16),dome)
 sky.renderOrder=-2;plane.renderOrder=-1
 plane.userData.noShadow=sky.userData.noShadow=true
 g.add(sky,plane)
 return g
}

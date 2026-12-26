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
// A dark shooting box: one long overhead bank, a crisp strip along each flank, small kickers front and rear.
vec3 roomSoft(vec3 d){
 float up=max(d.y,0.);
 vec3 c=mix(vec3(.085,.092,.108),vec3(.020,.022,.027),smoothstep(0.,.45,up));
 if(d.y>.05){
  vec2 p=d.xz/d.y*3.4;
  float fall=.35+.65*smoothstep(1.5,-1.1,p.x);
  c+=vec3(1.,.985,.96)*5.6*fall*box(p,vec2(-.2,-.1),vec2(1.0,3.7),.16);
  c+=vec3(.93,.97,1.)*8.5*box(p,vec2(4.4,0.),vec2(.30,5.2),.10);
  c+=vec3(1.,.95,.88)*7.*box(p,vec2(-4.4,0.),vec2(.30,5.2),.10);
  c+=vec3(1.,.98,.95)*2.4*box(p,vec2(0.,8.4),vec2(3.4,.45),.2);
  c+=vec3(.92,.96,1.)*2.4*box(p,vec2(0.,-8.4),vec2(3.4,.45),.2);
 }
 return mix(vec3(.050,.052,.058),c,smoothstep(-.03,.015,d.y));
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
// Outdoor backdrops: a cold morning under the Chimgan ridge, and a desert evening.
const SCENERY=`
float sh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+1.),f.x),f.y);}
float ridge(vec2 a,float f,float s){float v=0.,w=.5;vec2 p=a*f+s;for(int i=0;i<6;i++){v+=w*(1.-abs(2.*sn(p)-1.));p=p*2.07+3.1;w*=.48;}return v;}
float hills(vec2 a,float f,float s){vec2 p=a*f+s;return sn(p)*.65+sn(p*2.3)*.25+sn(p*6.1)*.07;}
// rock faces: height of the folds and how the sun lies on them
vec2 cliff(vec2 q){float a=ridge(q,1.,3.),b=ridge(q+vec2(.045,.055),1.,3.);return vec2(a,clamp((a-b)*3.2,-1.,1.));}
vec2 folds(vec3 d,float k){float u=atan(d.x,d.z),v=atan(-d.x,-d.z),e=d.y,m=smoothstep(2.4,3.1,abs(u));vec2 s=vec2(9.+k*7.,20.+k*16.);
 vec2 p=vec2(u*s.x+e*s.y*.5,e*s.y+k*9.),q=vec2(v*s.x+e*s.y*.5+31.,e*s.y+k*9.);return m<.001?cliff(p):m>.999?cliff(q):mix(cliff(p),cliff(q),m);}
vec3 haze(float warm,float night){return mix(mix(vec3(.52,.66,.78),vec3(.98,.50,.27),warm),mix(vec3(.030,.044,.075),vec3(.060,.040,.060),warm),night);}
vec3 scenery(vec3 d,float warm,float night){
 float e=d.y;vec2 a=normalize(d.xz+1e-5);vec3 hz=haze(warm,night);
 vec3 zen=mix(mix(vec3(.075,.21,.50),vec3(.17,.19,.40),warm),vec3(.004,.007,.018),night);
 vec3 c=mix(hz,zen,pow(clamp(e*1.35,0.,1.),.62));
 vec3 sd=normalize(vec3(.55,.075,.83));float s=max(dot(d,sd),0.);
 c+=mix(vec3(1.,.82,.55)*(.30*pow(s,6.)+.5*pow(s,60.)),vec3(1.,.42,.12)*(.55*pow(s,5.)+1.1*pow(s,90.)),warm)*(1.-night);
 vec2 cp=d.xz/(e+.10)*vec2(1.1,1.5);float cn=0.,cw=.5;for(int i=0;i<6;i++){cn+=cw*sn(cp+7.);cp=cp*2.1+vec2(1.7,9.2);cw*=.5;}float cl=smoothstep(.53,.80,cn)*smoothstep(.03,.20,e)*1.35;
 c=mix(c,mix(mix(vec3(.92,.94,.96),vec3(1.,.56,.40),warm),vec3(.03,.035,.05),night),clamp(cl*.55,0.,.8));
 if(night>.01&&e>0.){vec2 g=vec2(atan(d.x,d.z)*70.,e*95.);float r=sh(floor(g));vec2 q=fract(g)-.5;c+=night*vec3(.8,.88,1.)*step(.955,r)*exp(-dot(q,q)*70.)*smoothstep(.08,.3,e)*(.3+1.4*sh(floor(g)+9.));}
 for(int i=0;i<3;i++){
  float k=float(i),h,h2;
  if(warm<.5){float f=2.1+k*1.1,b=k<.5?.150:k<1.5?.066:.024,m=k<.5?.33:k<1.5?.125:.040;
   h=(ridge(a,f,k*5.3+2.)-.62)*m*1.5+b;h2=(ridge(normalize(a+vec2(-a.y,a.x)*.012),f,k*5.3+2.)-.62)*m*1.5+b;}
  else{float f=1.6+k*1.3,b=k<.5?.020:k<1.5?.004:-.012,m=.055-k*.012;h=hills(a,f,k*7.+1.)*m+b;h2=hills(normalize(a+vec2(-a.y,a.x)*.02),f,k*7.+1.)*m+b;}
  float aa=max(fwidth(e)*1.2,.0008),in_=1.-smoothstep(h-aa,h+aa,e);
  float slope=clamp((h-h2)*(warm<.5?26.:22.),-1.,1.),lum=.62+.38*slope;
  vec2 fo=folds(d,k);float tex=fo.x;slope=clamp(slope*.55+fo.y*.85,-1.,1.);lum=.60+.46*slope;
  vec3 rock=warm<.5?(k<.5?vec3(.13,.18,.28):k<1.5?vec3(.065,.115,.125):vec3(.035,.068,.036)):mix(vec3(.62,.29,.15),vec3(.33,.13,.085),k*.5);
  rock*=lum*(.70+.55*tex);
  if(warm<.5&&k<.5){float sn0=smoothstep(.085,.135,e+(tex-.55)*.11+slope*.022);rock=mix(rock,vec3(.86,.92,1.02)*(.66+.42*slope+.12*tex),sn0);}
  if(warm<.5&&k>.5&&k<1.5)rock=mix(rock,vec3(.74,.80,.88)*(.6+.35*slope),smoothstep(.62,.80,tex)*.35*smoothstep(.03,.09,e));
  rock=mix(rock,rock*vec3(.045,.065,.115),night);
  float fog=exp(-max(e,0.)*(k<.5?17.:k<1.5?34.:60.))*(k<.5?.72:k<1.5?.58:.42);fog=max(fog,.93*smoothstep(.022,.002,e));
  c=mix(c,mix(rock,hz,clamp(fog,0.,1.)),in_);
 }
 if(night>.01){vec2 g=vec2(atan(d.x,d.z)*230.,e*330.);float r=sh(floor(g));vec2 q=fract(g)-.5;c+=night*vec3(1.,.62,.28)*step(.86,r)*exp(-dot(q,q)*34.)*smoothstep(.026,.006,e)*smoothstep(.0008,.003,e)*(.5+sh(floor(g)+3.));}
 return c;
}`
const OUTROOM=`vec3 outRoom(vec3 d,float warm,float night){
 vec3 c=scenery(vec3(d.x,max(d.y,.002),d.z),warm,night);c=mix(c,vec3(dot(c,vec3(.3,.55,.15)))*mix(vec3(1.02,1.,.97),vec3(1.1,.95,.86),warm),.55*(1.-night));
 vec3 r=mix(roomDay(d)*mix(vec3(1.),vec3(1.10,.94,.84),warm),roomNight(d),night);
 return mix(r,c,mix(.42,.5,night)*smoothstep(-.02,.03,d.y));
}`
// The view is painted once into a panorama, so that it costs one lookup per pixel afterwards.
// The graphite room fades into the page: the same colour as the interface, past the tone curve.
const PAPER=`vec3 paper(){return vec3(.00439,.00478,.00561);}
vec3 dusk(vec3 d){float a=atan(d.x,-d.z);vec3 c=mix(vec3(.045,.075,.135),vec3(.105,.082,.070),.5+.5*sin(a+.6));return c*exp(-pow(max(d.y,0.)*3.4,1.3))*mix(1.,.55,night);}
vec3 plain(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}`
const PANO=`uniform sampler2D panoDay,panoNight;
vec3 view(vec3 d,float lod){vec2 q=vec2(atan(d.x,d.z)/6.283185+.5,sqrt(clamp(d.y,0.,1.)));
 vec3 a=textureLod(panoDay,q,lod).rgb,b=textureLod(panoNight,q,lod).rgb;a*=a*2.;b*=b*2.;return mix(a,b,night);}`
const quick=location.search.includes('quick=1') // tests only
export function lighting(gl){
 const pm=new T.PMREMGenerator(gl)
 const bake=fn=>{
  const s=new T.Scene()
  const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
   vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 d;'+ROOM+SCENERY+OUTROOM+'void main(){gl_FragColor=vec4('+fn+',1.);}'})
  s.add(new T.Mesh(new T.SphereGeometry(10,48,24),m))
  return pm.fromScene(s,0,.1,50,{size:quick?64:512}).texture
 }
 // each place is baked when it is first shown
 const paint=(warm,night)=>{
  const t=new T.WebGLRenderTarget(quick?512:4096,quick?128:1024,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,wrapS:T.RepeatWrapping,depthBuffer:false})
  const m=new T.ShaderMaterial({depthTest:false,vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:SCENERY+'varying vec2 q;void main(){float e=q.y*q.y,a=(q.x-.5)*6.283185,r=sqrt(1.-e*e);gl_FragColor=vec4(sqrt(clamp(scenery(vec3(sin(a)*r,e,cos(a)*r),'+warm+','+night+')*.5,0.,1.)),1.);}'})
  const s=new T.Scene();s.add(new T.Mesh(new T.PlaneGeometry(2,2),m));s.children[0].frustumCulled=false
  gl.setRenderTarget(t);gl.render(s,new T.Camera());gl.setRenderTarget(null);m.dispose();return t.texture
 }
 const done={},n='normalize(d)'
 return place=>done[place]??=place==='soft'?{day:bake('roomSoft('+n+')'),night:bake('roomNight('+n+')')}:place==='studio'?{day:bake('roomDay('+n+')'),night:bake('roomNight('+n+')')}:{day:bake('outRoom('+n+','+(place==='desert'?'1.':'0.')+',0.)'),night:bake('outRoom('+n+','+(place==='desert'?'1.':'0.')+',1.)'),view:[paint(place==='desert'?'1.':'0.','0.'),paint(place==='desert'?'1.':'0.','1.')]}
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
 out_:{value:0},paperOn:{value:0},panoDay:{value:null},panoNight:{value:null},clock:{value:0},warm:{value:0},envNight:{value:null},night:{value:0},level:{value:1},mirror:{value:0},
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
 if(night>.001)c+=textureCubeUV(envNight,d,r).rgb*night*2.1;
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
 const wall=`uniform float night,level,out_,warm,paperOn;`+PANO+PAPER+`
 vec3 wall(float e){
  vec3 day=mix(vec3(.47,.482,.50),vec3(.20,.208,.225),smoothstep(-.03,.50,e));
  vec3 dark=mix(vec3(.020,.023,.029),vec3(.0045,.005,.0075),smoothstep(-.05,.42,e));
  return mix(day,dark,night)*level;
 }`
 const ground=new T.ShaderMaterial({uniforms:shared,vertexShader:vs,fragmentShader:`
 varying vec3 w;uniform sampler2D refl,shadowMap;uniform vec2 resolution,lampAt,tailAt;uniform vec3 eye,lamp;uniform float travel,run,tail,clock;`+wall+`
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
  vec3 c0=c-mix(day,dark,night)*level*(1.-.42*joint)*mix(1.-.87*s,1.-.80*s,night);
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
  if(out_>.5){
   // a stone terrace over still water: the view lies in both
   vec2 slab=abs(w.xz-vec2(0.,.2))-vec2(5.4,6.6);float edge=max(slab.x,slab.y);
   float wet=smoothstep(.40,.60,n);
   vec3 base=mix(mix(vec3(.205,.212,.22),vec3(.25,.165,.12),warm),vec3(.013,.016,.024),night)*(.78+.30*n+.18*fine)*(1.-.4*joint);
   vec3 rd=normalize(vec3(v.x+(fine-.47)*.03,-v.y,v.z));
   vec3 mir=view(rd,mix(4.6,2.2,wet));
   float k=clamp(fres*mix(.75,1.15,wet)+mix(.05,.13,wet),0.,.8);
   vec3 stone=mix(base,mir,k*(1.-m.a))*mix(1.-.88*s,1.-.80*s,night)+m.rgb*k*.95;
   vec3 lampsOnly=c-mix(day,dark,night)*level*(1.-.42*joint)*mix(1.-.87*s,1.-.80*s,night);
   // water: long lazy ripples, finer with distance
   float t=clock*.35;vec2 p=w.xz*vec2(.22,.5);
   float wv=(noise(p+vec2(t,t*.3))-.5)+.5*(noise(p*2.7-vec2(t*1.3,0.))-.5)+.25*(noise(p*6.3+t)-.5)*smoothstep(60.,8.,dist);
   vec3 rw=normalize(vec3(v.x+wv*.02,max(.002,-v.y*(1.+wv*.9)+wv*.018),v.z));
   vec3 deep=mix(mix(vec3(.030,.085,.095),vec3(.09,.045,.05),warm),vec3(.003,.006,.012),night);
   float fw2=.10+.90*pow(1.-max(-v.y,0.),4.);
   float dim=smoothstep(8.,55.,dist);vec3 water=mix(deep,view(rw,1.+4.2*dim),clamp(fw2,0.,.94)*(1.-.12*dim));
   float px2=max(fwidth(edge),.004);
   vec3 lip=mix(mix(vec3(.42),vec3(.5,.32,.22),warm),vec3(.02,.025,.035),night);
   vec3 g=mix(stone+max(lampsOnly,0.),lip,smoothstep(-.10-px2,-.10,edge)*.6);
   c=mix(g,water*(1.-.55*exp(-edge*1.6)),smoothstep(-px2,px2,edge))*level;
  }else{
  c+=(m.rgb-ambient*m.a)*gloss*(m.a>0.?1.:0.);
  c=max(c,vec3(0.));
  c=mix(c,wall(v.y),smoothstep(4.5,17.,r));}
  if(paperOn>.5){
   vec3 glow=max(c0,vec3(0.))*mix(.25,1.,night);
   float k=m.a*.42*(.55+fres)*exp(-r*r*.03);
   vec3 p=(paper()+dusk(vec3(v.x,0.,v.z))*exp(-max(-v.y,0.)*9.)+vec3(.074,.077,.084)*mix(1.,.16,night)*exp(-r*r*.06)*(.94+.06*fine))*(1.-.9*s);
   gl_FragColor=vec4(plain((p+m.rgb*clamp(k,0.,.5))*mix(1.,level,.9)+glow*level),1.);
   gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;return;
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
 }`})
 const dome=new T.ShaderMaterial({uniforms:shared,side:T.BackSide,depthWrite:false,vertexShader:vs,fragmentShader:'varying vec3 w;uniform vec3 eye;'+wall+`
 float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 void main(){vec3 d=normalize(w-eye);if(paperOn>.5){gl_FragColor=vec4(plain((paper()+dusk(d)*exp(-max(-d.y,0.)*9.))*mix(1.,level,.9)),1.);return;}gl_FragColor=vec4(out_>.5?view(d,0.)*level:wall(d.y),1.);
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

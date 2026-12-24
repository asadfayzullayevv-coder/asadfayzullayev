// Central Tashkent in 3D: real streets, buildings, canals and trees. (c) OpenStreetMap contributors, Overture Maps (ODbL).
import * as T from 'three'
import {unpack} from './fleet.js'
export const cityFiles=['./city.bin','./fleet/mini.bin']
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),rad=Math.PI/180
const SUN=new T.Vector3(-.52,.62,.42).normalize(),SH=4096

export const U={
 night:{value:0},time:{value:0},eye:{value:new T.Vector3()},fog:{value:new T.Vector2(2600,7600)},sun:{value:SUN},
 shadow:{value:null},shadowBox:{value:new T.Vector4()},cover:{value:null},coverBox:{value:new T.Vector4()},px:{value:1},heading:{value:new T.Vector2(1,0)},focus:{value:new T.Vector3()}
}
const COMMON=`
precision highp float;
uniform float night,time,px;uniform vec3 eye,sun,focus;uniform vec2 fog;uniform sampler2D shadow,cover;uniform vec4 shadowBox,coverBox;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec3 lin(vec3 c){return c*c*(c*.305+.682)+c*.0125;}
// one sheared shadow map for the whole town: the value is the height of the caster on this sun ray
float lit(vec3 p){
 vec2 g=p.xz-sun.xz*(p.y/sun.y),uv=(g-shadowBox.xy)/shadowBox.zw+.5;
 if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)return 1.;
 vec2 t=1./vec2(textureSize(shadow,0));float s=0.,h=(p.y+1.3)/190.;
 vec2 q=uv/t-.5,f=fract(q);q=(floor(q)+.5)*t;
 for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){
  float w=(x==-1?1.-f.x:x==2?f.x:1.)*(y==-1?1.-f.y:y==2?f.y:1.);
  s+=w*step(texture(shadow,q+vec2(x,y)*t).r,h);}
 return s/9.;
}
float crowd(vec2 p){return textureLod(cover,(p-coverBox.xy)/coverBox.zw+.5,2.2).r;}
vec3 sky(vec3 d){
 float u=max(d.y,0.),s=max(dot(d,sun),0.);
 vec3 day=mix(vec3(.80,.84,.87),vec3(.30,.47,.70),pow(u,.55))+vec3(1.,.85,.6)*(pow(s,8.)*.12);
 vec3 dark=mix(vec3(.050,.042,.052),vec3(.004,.007,.018),pow(u,.4));
 return mix(day,dark,night);
}
vec3 shade(vec3 albedo,vec3 n,vec3 p,float ao){
 float l=max(dot(n,sun),0.);if(l>0.)l*=lit(p);
 vec3 amb=mix(vec3(.40,.43,.47),vec3(.52,.60,.70),n.y*.5+.5);
 vec3 day=albedo*(vec3(2.45,2.24,1.92)*l*.76+amb*ao);
 vec3 dark=albedo*(vec3(.026,.036,.068)*ao*(1.+.6*n.y)+vec3(.016,.022,.042)*max(dot(n,normalize(vec3(.4,.7,-.5))),0.));
 return mix(day,dark,night);
}
vec4 finish(vec3 c,vec3 p){
 vec3 v=p-eye;float d=length(v);
 c=mix(c,sky(normalize(vec3(v.x,max(v.y,0.)+.02*d,v.z))),smoothstep(fog.x,fog.y,d)*.96);
 vec2 o=max(abs(p.xz)-vec2(3135.,2721.),0.);c=mix(c,mix(vec3(.50,.50,.47),vec3(.006,.009,.02),night),smoothstep(0.,420.,length(o)));
 // seen from far above the town turns into a calm pale chart
 float far=smoothstep(.7,2.4,px);vec3 g=vec3(dot(c,vec3(.3,.55,.15)));
 c=mix(c,mix(mix(g,c,1.12)*.62+vec3(.36,.37,.36),mix(g,c,1.15)*1.7+vec3(.004,.007,.016),night),far*mix(.72,1.,night));
 c=c*(1.+c*.12)/(1.+c*.55);
 return vec4(pow(max(c,0.),vec3(1./2.2)),1.);
}`
const mat=(vertexShader,fragmentShader,o={})=>new T.RawShaderMaterial({uniforms:{...U,...o.uniforms},glslVersion:T.GLSL3,vertexShader:'precision highp float;uniform mat4 projectionMatrix,viewMatrix;uniform vec3 cameraPosition;uniform float px;'+vertexShader,fragmentShader:COMMON+'\nout vec4 frag;'+fragmentShader,...Object.fromEntries(Object.entries(o).filter(([k])=>k!=='uniforms'))})
const flat={depthTest:false,depthWrite:false,side:T.DoubleSide}

const BV=`in vec4 at;out vec3 w;flat out float seed,kind;out float topy;
void main(){vec3 p=vec3(at.x,at.y,at.z)*.1;w=p;float k=at.w;kind=floor(k/4096.);seed=(k-kind*4096.)/4096.;topy=0.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
const BUILDING=()=>mat(BV,`
in vec3 w;flat in float seed,kind;
void main(){
 vec3 n=normalize(cross(dFdx(w),dFdy(w)));if(dot(n,eye-w)<0.)n=-n;
 float d=distance(w,eye),roof=smoothstep(.55,.75,n.y),h1=fract(seed*37.7),h2=fract(seed*91.3),h3=fract(seed*173.1);
 vec3 wall=h1<.34?vec3(.80,.755,.68):h1<.58?vec3(.84,.82,.78):h1<.72?vec3(.74,.67,.58):h1<.84?vec3(.70,.70,.70):h1<.93?vec3(.63,.45,.36):vec3(.80,.78,.70);
 vec3 top=kind<.5?(h2<.42?vec3(.60,.60,.60):h2<.66?vec3(.52,.33,.26):h2<.80?vec3(.40,.44,.48):h2<.88?vec3(.32,.44,.52):vec3(.68,.66,.62)):mix(vec3(.58,.58,.58),vec3(.74,.73,.70),h2);
 wall*=.94+.12*h3;
 float tower=step(1.5,kind)*step(kind,2.5);
 if(tower>.5){wall=mix(vec3(.34,.40,.46),vec3(.62,.65,.67),step(.6,h1));}
 if(kind>2.5){wall=vec3(.80,.72,.58);top=vec3(.16,.48,.58);}
 top*=.95+.05*vnoise(w.xz*.9+seed*40.)+.03*step(.5,fract(u0(w.xz,seed)));
 vec3 c=lin(mix(wall,top,roof));float ao=mix(clamp(.52+.48*smoothstep(0.,9.,w.y),0.,1.),1.,roof);
 vec3 glow=vec3(0.);float gloss=0.;
 // facade: floors of 3.3 m, bays of 2.9 m, taken from the wall direction so that it needs no texture
 vec2 tn=normalize(vec2(-n.z,n.x)+1e-5);float u=dot(w.xz,tn);
 vec2 cell=vec2(u/(tower>.5?1.9:2.9),(w.y-.5)/3.3),f=fract(cell),id=floor(cell);
 vec2 fw=fwidth(cell);float fade=1.-smoothstep(.22,.62,max(fw.x,fw.y));
 float r=hash(id+floor(seed*911.)+floor(n.x*2.9+.17)*17.),wx=tower>.5?.06:mix(.24,.18,h2),wy=tower>.5?.10:.22;
 vec2 e=max(fw,vec2(.012));
 float win=smoothstep(wx-e.x,wx+e.x,f.x)*(1.-smoothstep(1.-wx-e.x,1.-wx+e.x,f.x))*smoothstep(wy-e.y,wy+e.y,f.y)*(1.-smoothstep(.84-e.y,.84+e.y,f.y));
 float house=step(kind,.5);
 win*=(1.-roof)*step(.0,w.y-.5)*mix(1.,step(.45,r),house)*(kind>2.5?.4:1.);
 float avg=(1.-2.*wx)*(.84-wy)*(1.-roof)*mix(1.,.55,house);
 float g=mix(avg,win,fade);
 // frames, sills, balconies up close
 float near=fade*(1.-smoothstep(70.,190.,d));
 float bar=(1.-smoothstep(.0,.03+e.x,abs(f.x-.5)))*win*(1.-tower);
 float shell=band(f.y-.10,.05,.02+e.y)*(1.-roof)*(1.-house);
 c*=1.-.16*shell*fade;
 float logg=step(.62,hash(vec2(id.x,floor(seed*99.))))*(1.-house)*(1.-tower)*step(1.,id.y)*(1.-roof);
 c=mix(c,c*vec3(.86,.88,.9),logg*fade*step(f.y,.42)*.6);
 vec3 v=normalize(w-eye),rf=reflect(v,n);float fr=.06+.94*pow(1.-max(dot(-v,n),0.),5.);
 vec3 glass=mix(lin(vec3(.12,.15,.18)),sky(vec3(rf.x,abs(rf.y),rf.z))*.8,tower>.5?.35+.5*fr:.16+.7*fr);
 vec3 day=shade(c,n,w,ao*(1.-.35*crowd(w.xz)*(1.-roof)*(1.-smoothstep(2.,16.,w.y))));
 float sunny=lit(w+n*.3)*max(dot(n,sun),0.);
 vec3 pane=glass*mix(.55+.6*sunny,.5,night);
 vec3 col=mix(day,pane,g*mix(.86,.92,tower));
 col=mix(col,day*1.15,bar*near*.8);
 // night windows: warm flats, cooler offices, some dark
 float on=step(mix(.62,.48,tower)+.18*house,r);float block=.35+1.3*step(.42,hash(floor(cell/vec2(3.,2.))+floor(seed*77.)))*hash(floor(cell/vec2(3.,2.))+.5);block=mix(block,.75,smoothstep(.3,.8,max(fw.x/3.,fw.y/2.)));vec3 warm=mix(vec3(1.,.62,.28),vec3(1.,.82,.58),hash(id.yx+3.1));warm=mix(warm,vec3(.70,.86,1.),step(.86,r)*.7+.25*tower);
 glow=warm*mix(avg*mix(.42,.34,tower)*block,win*on*(.5+1.1*hash(id+7.7))*(1.-bar*.7*near),fade)*(kind<.5?.6:1.25);
 if(!(kind<.5)&&w.y<4.2&&roof<.5){glow+=vec3(1.,.80,.52)*.42*step(.35,hash(vec2(floor(u/6.),seed)));}
 glow+=vec3(1.,.55,.24)*.075*(1.-smoothstep(0.,13.,w.y))*(1.-roof)*smoothstep(.02,.35,crowd(w.xz));
 col+=glow*night;
 frag=finish(col,w);
}`.replace('void main(){','float band(float a,float b,float c){return 1.-smoothstep(b,b+c,abs(a));}\nfloat u0(vec2 p,float s){return dot(p,vec2(cos(s*6.3),sin(s*6.3)))/7.;}\nvoid main(){'),{side:T.DoubleSide})
const GV='in vec2 at;out vec3 w;void main(){w=vec3(at.x*.1,0.,at.y*.1);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}'
const GROUND=()=>mat('in vec3 position;out vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',`in vec3 w;void main(){
 float n=vnoise(w.xz*.02)*.6+vnoise(w.xz*.11)*.4,d=distance(w,eye),fine=vnoise(w.xz*1.3)*(1.-smoothstep(100.,500.,d));
 float cr=crowd(w.xz),yard=smoothstep(.44,.62,vnoise(w.xz*.035+7.)*.7+vnoise(w.xz*.13)*.3);
 vec3 c=mix(vec3(.70,.68,.635),vec3(.61,.61,.56),n)*(.95+.07*fine);c=mix(c,vec3(.52,.58,.38)*(.92+.12*fine),yard*.75);
 vec3 k=shade(lin(c),vec3(0,1,0),w,1.-.50*cr);
 k+=vec3(1.,.55,.26)*night*.026*smoothstep(.03,.4,cr);
 frag=finish(k,w);}`,flat)
const SOFT=type=>mat(GV,`in vec3 w;void main(){float d=distance(w,eye),n=vnoise(w.xz*.05),f=vnoise(w.xz*.9)*(1.-smoothstep(120.,700.,d));vec3 k;
 ${type==='green'?`vec3 c=mix(vec3(.45,.54,.33),vec3(.56,.62,.40),n)*(.90+.16*f);k=shade(lin(c),vec3(0,1,0),w,1.-.35*crowd(w.xz));k+=vec3(.9,.75,.4)*night*.012;`
 :type==='plaza'?`vec2 q=abs(fract(w.xz/2.4)-.5);float j=smoothstep(.47,.5,max(q.x,q.y))*(1.-smoothstep(60.,220.,d));vec3 c=vec3(.80,.775,.73)*(.96+.06*n)*(1.-.18*j);k=shade(lin(c),vec3(0,1,0),w,1.-.35*crowd(w.xz));k+=vec3(1.,.75,.48)*night*.05;`
 :`vec2 q=w.xz*.35;float t=time*.5;vec3 nn=normalize(vec3(vnoise(q+t)-vnoise(q-t*.7+9.),7.,vnoise(q.yx-t)-vnoise(q.yx+t*.8+4.)));vec3 v=normalize(w-eye),r=reflect(v,nn);float fr=.05+.95*pow(1.-max(dot(-v,nn),0.),5.);
  k=mix(lin(vec3(.24,.42,.44))*mix(.75*(.45+.55*lit(w)),.03,night),sky(vec3(r.x,abs(r.y),r.z)),.18+.7*fr);k+=pow(max(dot(r,sun),0.),220.)*2.*(1.-night)*lit(w);`}
 frag=finish(k,w);}`,flat)
const ROAD=()=>mat(`in vec4 at;in vec2 kind;out vec3 w;out vec2 q;flat out vec2 cls;
void main(){w=vec3(at.x*.1,0.,at.y*.1);q=vec2(at.z*.01,at.w*.1);cls=kind;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,`
in vec3 w;in vec2 q;flat in vec2 cls;
void main(){
 // q: metres from the axis / along it. cls.x: class, 6 rail, 7 path, +16 kerb. cls.y: 1 one-way, 2 junction
 float d=distance(w,eye),c=cls.x,n=vnoise(w.xz*.4),fine=hash(floor(w.xz*14.))*(1.-smoothstep(30.,110.,d));
 vec3 a;float glow=0.;
 if(c>15.5)a=vec3(.76,.745,.71)*(.97+.05*n);
 else if(c>6.5)a=vec3(.80,.775,.72);
 else if(c>5.5){float t=step(.55,fract(q.y/.65))*step(abs(q.x),1.25)*(1.-smoothstep(150.,500.,d));a=mix(vec3(.52,.49,.46),vec3(.34,.30,.27),t);float rl=band(abs(q.x)-.76,.045,.02+fwidth(q.x));a=mix(a,vec3(.72),rl);}
 else{
  float W=c<.5?13.5:c<1.5?12.:c<2.5?10.:c<3.5?8.:c<4.5?6.:4.;
  a=(c<3.5?vec3(.375,.385,.40):vec3(.47,.475,.48))*(.93+.10*n+.05*fine);
  float lane=W/(c<1.5?4.:c<2.5?3.:2.);
  a*=1.-.07*(1.-smoothstep(.25,.6,abs(abs(fract(q.x/lane)-.5)*lane-.75)))*step(c,3.5)*step(cls.y,1.5);
  if(c<3.5&&cls.y<1.5){
   float e=fwidth(q.x),vis=1.-smoothstep(.25,.9,e),m=0.;
   float k=abs(q.x),dash=step(fract(q.y/9.),.42);
   if(cls.y<.5){m=max(m,band(k-.16,.06,e));if(W>9.)m=max(m,band(k-W*.25,.06,e)*dash);}
   else{float x=q.x/lane;float near=abs(fract(x+(mod(W/lane,2.)<.5?.0:.5)+.5)-.5)*lane;m=max(m,band(near,.06,e)*dash*step(k,W*.5-1.));}
   m=max(m,band(k-(W*.5-.35),.06,e));
   a=mix(a,vec3(.90),m*vis*.9);
  }
  glow=c<1.5?1.:c<2.5?.85:c<3.5?.6:c<4.5?.22:.08;
 }
 vec3 k=shade(lin(a),vec3(0,1,0),w,1.-.32*crowd(w.xz));
 if(glow>0.){float pool=mix(.60+.30*cos(q.y*6.2832/32.),.636,smoothstep(400.,1500.,d)+step(1.5,cls.y));k+=vec3(1.,.56,.22)*glow*night*lin(a)*(.35+2.7*pool*pool)*(1.+smoothstep(700.,3000.,d)*2.2);}
 else k+=vec3(1.,.58,.26)*night*lin(a)*.13*step(15.5,c);
 frag=finish(k,w);
}`.replace('void main(){','float band(float a,float b,float c){return 1.-smoothstep(b,b+c,abs(a));}\nvoid main(){'),flat)
const TREE=(leaf)=>mat(`in vec3 position;in vec4 inst;${leaf?'in vec2 uv;out vec2 q;':''}out vec3 w,nn;flat out float s;out float yy;
void main(){s=inst.w;float k=inst.z;float a=s*6.283;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));vec3 g=vec3(k*(.9+.3*fract(s*7.)),k,k*(.9+.3*fract(s*7.)));vec3 p=position*g;p.xz=R*p.xz;yy=position.y;w=p+vec3(inst.x,0.,inst.y);nn=normalize(vec3(position.x,(position.y-.62)*1.1,position.z)+vec3(0.,.12,0.));nn.xz=R*nn.xz;${leaf?'q=uv;':''}gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,`
in vec3 w,nn;flat in float s;in float yy;${leaf?'in vec2 q;uniform sampler2D leaves;':''}void main(){
 float d=distance(w,eye);
 // the tree in front of the lens dissolves
 if(hash(floor(gl_FragCoord.xy))>smoothstep(6.,13.,d))discard;
 vec3 c=mix(vec3(.27,.37,.18),vec3(.43,.49,.24),fract(s*13.));c=mix(c,vec3(.47,.52,.33),step(.9,fract(s*31.)));float soft=1.;
 bool trunk=${leaf?'q.x<-.5':'yy<.26'};
 ${leaf?'if(!trunk){vec4 t=texture(leaves,q);if(t.a<.42)discard;c*=.50+.95*t.g;soft=.6+.4*t.g;}':'c*=.86+.3*vnoise(w.xz*1.3+w.y);'}
 if(trunk)c=vec3(.34,.27,.21)*(.8+.4*vnoise(vec2(w.x*9.+w.z*9.,w.y*2.)));
 vec3 n=normalize(nn);float l=max(dot(n,sun)*.7+.3,0.)*mix(.35,1.,lit(w+n*1.8+vec3(0.,1.6,0.)))*soft;
 vec3 k=lin(c)*mix(vec3(2.1,2.0,1.55)*l*.95+vec3(.34,.42,.44)*(.40+.6*yy),vec3(.016,.024,.036),night);
 k+=lin(c)*vec3(1.,.56,.22)*night*.55*(1.-smoothstep(.25,.9,yy))*smoothstep(.02,.3,crowd(w.xz));
 frag=finish(k,w);}`,leaf?{side:T.DoubleSide,uniforms:{leaves:{value:leafTexture()}}}:{})
function leafTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');let s=5;const r=()=>(s=(s*16807)%2147483647)/2147483647
 for(let i=0;i<520;i++){const a=r()*6.283,d=Math.sqrt(r())*104*(.78+.22*Math.sin(a*5)),x=128+Math.cos(a)*d,y=128+Math.sin(a)*d,v=70+i/520*170|0;g.save();g.translate(x,y);g.rotate(r()*6.3);g.fillStyle=`rgb(${v*.8|0},${v},${v*.6|0})`;g.beginPath();g.ellipse(0,0,10+r()*6,4+r()*3,0,0,6.3);g.fill();g.restore()}
 const t=new T.CanvasTexture(c);t.anisotropy=4;return t
}
// small cars, instance: x, z, heading, scale + paint
const CAR=()=>mat(`in vec3 position,normal;in float klass;in vec4 inst;in vec4 tone;out vec3 w,nn,l;flat out vec4 paint;flat out float k;
void main(){k=klass;paint=tone;l=position;float c=cos(inst.z),s=sin(inst.z);mat3 R=mat3(c,0,-s,0,1,0,s,0,c);w=R*(position*inst.w)+vec3(inst.x,0.,inst.y);nn=R*normal;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,`
in vec3 w,nn,l;flat in vec4 paint;flat in float k;void main(){
 vec3 n=normalize(nn),v=normalize(w-eye),r=reflect(v,n);float fr=.05+.95*pow(1.-max(dot(-v,n),0.),5.);
 vec3 c=k<.5?paint.rgb:k<1.5?vec3(.012,.015,.018):k<2.5?vec3(.018):k<3.5?vec3(.42,.44,.46):k<4.5?vec3(.8):k<5.5?vec3(.42,.02,.015):vec3(.02);
 vec3 kk=shade(c,n,w+vec3(0.,.6,0.),.75+.25*n.y);
 float gl=k<.5?.8:k<1.5?1.4:k<3.5&&k>2.5?1.5:.15;
 kk+=sky(vec3(r.x,abs(r.y),r.z))*fr*gl*.75+pow(max(dot(r,sun),0.),60.)*gl*1.2*(1.-night)*lit(w+vec3(0.,1.,0.));
 float on=max(night,paint.a);
 if(k>3.5&&k<4.5)kk+=vec3(1.,.96,.86)*on*2.2;if(k>4.5&&k<5.5)kk+=vec3(1.,.03,.02)*on*1.1;
 if(night>.0&&k<.5)kk+=paint.rgb*night*.10*(1.+n.y);
 frag=finish(kk,w);}`,{side:T.DoubleSide})
// soft additive quads on the asphalt and in the air: head and tail lamps, halos
const GLOW=()=>mat(`in vec3 position;in vec4 inst;in vec4 tone;out vec2 q;out vec3 w;flat out vec4 c;
void main(){q=position.xy;c=tone;float a=inst.z,L=inst.w;vec2 o=vec2(position.x*L*.33,position.y*L);float s=sin(a),k=cos(a);w=vec3(inst.x+k*o.x+s*o.y,.25,inst.y-s*o.x+k*o.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,`
in vec2 q;in vec3 w;flat in vec4 c;void main(){float y=(q.y+1.)*.5,x=q.x/(.25+.75*(1.-y));float a=exp(-x*x*4.)*smoothstep(1.,.86,y)*y*y;frag=vec4(c.rgb*a*c.a*night,0.);}`,{transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,depthWrite:false})
const LABEL=map=>mat(`in vec4 at;in vec4 uvs;in vec2 box;uniform vec2 heading;out vec2 uv;out float a;
void main(){
 vec2 dir=at.zw;float f=dot(dir,heading)<0.?-1.:1.;dir*=f;vec2 up=vec2(dir.y,-dir.x);
 float s=px*(uvs.w>1.5?15.:12.);float L=box.x*s;a=smoothstep(uvs.z,uvs.z*.8,L);
 vec2 k=vec2(uvs.x-.5,uvs.y-.5);vec2 p=at.xy+dir*k.x*L*1.+up*k.y*s*1.5;
 uv=vec2(uvs.x,(box.y+1.-uvs.y)/64.);uv.x=uvs.x*box.x/26.;
 vec4 c=projectionMatrix*viewMatrix*vec4(at.x,0.,at.y,1.);if(c.w<0.)a=0.;gl_Position=a<.01?vec4(2.):projectionMatrix*viewMatrix*vec4(p.x,0.,p.y,1.);}`,`
uniform sampler2D map;in vec2 uv;in float a;void main(){vec2 m=texture(map,uv).rg;vec3 ink=mix(vec3(.16,.17,.19),vec3(.93,.90,.84),night),halo=mix(vec3(1.),vec3(.05,.055,.07),night);float o=max(m.r,m.g*.8);frag=vec4(mix(halo,ink,m.r),o*a);}`,{transparent:true,depthTest:false,depthWrite:false,uniforms:{map:{value:map}}})
const ROUTE=()=>mat(`in vec4 at;uniform float wide;out vec2 q;out vec3 w;void main(){q=vec2(at.w,at.z);vec2 p=at.xy;w=vec3(p.x,0.,p.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,`
in vec2 q;in vec3 w;uniform vec4 line;uniform float ghost;void main(){
 if(q.x<line.x||q.x>line.y)discard;float e=abs(q.y);vec3 c=mix(vec3(.075,.08,.06),vec3(.83,.70,.49),night);
 float tick=smoothstep(.0,.16,abs(fract((q.x-time*22.)/46.-abs(q.y)*.12)-.5)-.40);
 c=mix(c,vec3(1.),smoothstep(.62,.72,e));c=mix(c,mix(vec3(.83,.70,.49),vec3(1.),night*.6),tick*step(e,.6)*line.w);
 frag=vec4(c,line.z*ghost*(1.-smoothstep(.94,1.,e)));}`,{transparent:true,depthTest:false,depthWrite:false,uniforms:{line:{value:new T.Vector4(0,1e6,1,1)},ghost:{value:1},wide:{value:1}}})
const ZONE=()=>mat('in vec3 position;out vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',`in vec3 w;uniform vec2 poly[12];uniform float show;void main(){
 float d=1e9,s=1.;for(int i=0,j=11;i<12;j=i,i++){vec2 e=poly[j]-poly[i],q=w.xz-poly[i],b=q-e*clamp(dot(q,e)/dot(e,e),0.,1.);d=min(d,dot(b,b));bvec3 c=bvec3(w.z>=poly[i].y,w.z<poly[j].y,e.x*q.y>e.y*q.x);if(all(c)||all(not(c)))s=-s;}
 d=sqrt(d)*s;float e=px*1.6;
 float line=1.-smoothstep(e,e*1.8,abs(d));float outside=smoothstep(0.,60.,d);
 float hatch=smoothstep(.40,.5,abs(fract((w.x+w.z)/(px*18.))-.5));
 vec3 c=mix(vec3(.075,.08,.06),vec3(.83,.70,.49),night);
 frag=vec4(mix(mix(vec3(.45,.47,.50),vec3(.02,.03,.05),night),c,line),max(line*.9,outside*(.24+.10*hatch))*show);}`,{transparent:true,depthTest:false,depthWrite:false,uniforms:{poly:{value:Array.from({length:12},()=>new T.Vector2())},show:{value:0}}})

function parse(buf){
 const n=new DataView(buf).getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,n))),at=8+n
 const get=k=>{const [o,l,t]=head.b[k];return new ({i2:Int16Array,u2:Uint16Array,u1:Uint8Array}[t])(buf,at+o,l)}
 const xy=k=>{const a=get(k).slice();for(let i=2;i<a.length;i++)a[i]=a[i]+a[i-2];return a}
 return {head,get,xy}
}
const geo=(attrs,index)=>{const g=new T.BufferGeometry();for(const [k,[a,s,norm]] of Object.entries(attrs))g.setAttribute(k,new T.BufferAttribute(a,s,!!norm));if(index)g.setIndex(new T.BufferAttribute(index,1));return g}
const nap=()=>new Promise(r=>setTimeout(r))

export async function createCity(gl,progress=()=>{}){
 const [raw,small]=await Promise.all(cityFiles.map(unpack)),D=parse(raw),{head}=D
 progress(.25);await nap()
 const scene=new T.Scene(),far=new T.Scene(),camera=new T.PerspectiveCamera(38,1,2,14000),X=head.x,Z=head.z
 scene.matrixWorldAutoUpdate=false
 const add=(mesh,order,box)=>{mesh.renderOrder=order;mesh.frustumCulled=!!box;if(box){mesh.geometry.boundingBox=box;mesh.geometry.boundingSphere=box.getBoundingSphere(new T.Sphere())}mesh.matrixAutoUpdate=false;scene.add(mesh);return mesh}

 // --- ground
 add(new T.Mesh(new T.PlaneGeometry(26000,26000).rotateX(-Math.PI/2),GROUND()),-20)
 const area=(k,m,order)=>{
  const n=D.get(k+'n'),p=D.xy(k+'p'),f=D.get(k+'f'),idx=[];let o=0,ring=null,holes=[],start=0
  const flush=()=>{if(!ring)return;for(const t of T.ShapeUtils.triangulateShape(ring,holes))idx.push(...t.map(i=>i+start))}
  for(let i=0;i<n.length;i++){
   const pts=Array.from({length:n[i]},(_,j)=>new T.Vector2(p[(o+j)*2],p[(o+j)*2+1]))
   if(f[i]){flush();ring=pts;holes=[];start=o}else holes.push(pts)
   o+=n[i]
  }
  flush();add(new T.Mesh(geo({at:[p,2]},new Uint32Array(idx)),m),order)
 }
 area('green',SOFT('green'),-19);area('plaza',SOFT('plaza'),-18);area('water',SOFT('water'),-17)
 await nap()

 // --- roads
 const node=D.xy('node'),rn=D.get('roadn'),rp=D.xy('roadp'),ee=D.get('edge'),em=D.get('meta'),en=D.get('name')
 const edges=[],WID=head.width
 {let o=0;for(let i=0;i<rn.length;i++){const pts=new Float32Array(rn[i]*2);for(let j=0;j<pts.length;j++)pts[j]=rp[o*2+j]*.1;o+=rn[i]
  let len=0;const at=[0];for(let j=2;j<pts.length;j+=2)at.push(len+=Math.hypot(pts[j]-pts[j-2],pts[j+1]-pts[j-1]))
  edges.push({a:ee[i*2],b:ee[i*2+1],cls:em[i]&7,one:em[i]>>3&1,drive:em[i]>>4&1,name:en[i]===65535?null:head.names[en[i]],pts,at,len,i})}}
 {
  const P=[],K=[],I=[];let v=0
  const strip=(pts,w,cls,flag,phase=0)=>{
   const n=pts.length/2;let run=phase
   for(let i=0;i<n;i++){
    const ax=pts[Math.max(0,i-1)*2],az=pts[Math.max(0,i-1)*2+1],bx=pts[Math.min(n-1,i+1)*2],bz=pts[Math.min(n-1,i+1)*2+1]
    let dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz)||1;dx/=l;dz/=l
    let m=1;if(i>0&&i<n-1){const ex=pts[i*2]-ax,ez=pts[i*2+1]-az,q=Math.hypot(ex,ez)||1;m=1/Math.max(.55,Math.abs((ex*dx+ez*dz)/q))}
    if(i)run+=Math.hypot(pts[i*2]-ax,pts[i*2+1]-az)
    for(const s of [-1,1]){P.push((pts[i*2]-dz*s*w*m)*10,(pts[i*2+1]+dx*s*w*m)*10,s*w*100,(run%3200)*10);K.push(cls,flag)}
    if(i){I.push(v-2,v-1,v,v,v-1,v+1)}v+=2
   }
  }
  const disc=(x,z,w,cls)=>{const c=v;P.push(x*10,z*10,0,0);K.push(cls,2);v++;for(let i=0;i<10;i++){const a=i*.62832;P.push((x+Math.cos(a)*w)*10,(z+Math.sin(a)*w)*10,w*100,0);K.push(cls,2);I.push(c,v,c+1+(i+1)%10);v++}}
  const size=new Map(),deg=new Map()
  for(const e of edges)for(const k of [e.a,e.b]){size.set(k,Math.min(size.get(k)??9,e.cls));if(e.cls<=4)deg.set(k,(deg.get(k)??0)+1)}
  {let o=0;const n=D.get('pathn'),p=D.xy('pathp');for(const c of n){strip(Array.from(p.subarray(o*2,(o+c)*2),x=>x*.1),1.3,7,0);o+=c}}
  {let o=0;const n=D.get('railn'),p=D.xy('railp');for(const c of n){strip(Array.from(p.subarray(o*2,(o+c)*2),x=>x*.1),1.9,6,0);o+=c}}
  for(const e of edges)if(e.cls<=4)strip(e.pts,WID[e.cls]/2+(e.cls<4?2.1:.9),e.cls+16,0)
  for(const [k,c] of size)if(c<=4)disc(node[k*2]*.1,node[k*2+1]*.1,WID[c]/2+(c<4?2.1:.9),c+16)
  for(let c=5;c>=0;c--){
   for(const e of edges)if(e.cls===c)strip(e.pts,WID[c]/2,c,e.one)
   for(const [k,q] of size)if(q===c&&(deg.get(k)??0)!==2)disc(node[k*2]*.1,node[k*2+1]*.1,WID[c]/2,c)
  }
  add(new T.Mesh(geo({at:[Int16Array.from(P),4],kind:[Uint8Array.from(K),2]},new Uint32Array(I)),ROAD()),-16)
 }
 progress(.45);await nap()

 // --- buildings, in tiles
 const TX=7,TZ=6,tileOf=(x,z)=>clamp(Math.floor((x+X)/(2*X)*TX),0,TX-1)+TX*clamp(Math.floor((z+Z)/(2*Z)*TZ),0,TZ-1)
 const bm=BUILDING(),blocks=[],grid=new Map()
 {
  const n=D.get('bldn'),p=D.xy('bldp'),h=D.get('bldh'),kd=D.get('bldk'),tiles=Array.from({length:TX*TZ},()=>({P:[],I:[],top:0}))
  let o=0,s=1
  for(let i=0;i<n.length;i++){
   const c=n[i],H=h[i],kind=kd[i],t=tiles[tileOf(p[o*2]*.1,p[o*2+1]*.1)],b=t.P.length/4;s=(s*16807)%2147483647
   const tag=kind*4096+s%4096;t.top=Math.max(t.top,H*.1)
   let cx=0,cz=0,x0=1e9,x1=-1e9,z0=1e9,z1=-1e9
   for(let j=0;j<c;j++){const x=p[(o+j)*2],z=p[(o+j)*2+1];t.P.push(x,0,z,tag,x,H,z,tag);cx+=x;cz+=z;x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
   for(let j=0;j<c;j++){const a=b+j*2,q=b+((j+1)%c)*2;t.I.push(a,q,a+1,a+1,q,q+1)}
   if(kind===0&&c<=6||kind===3){const v=t.P.length/4;t.P.push(cx/c,H+(kind===3?60:Math.min(22,8+Math.min(x1-x0,z1-z0)*.11)),cz/c,tag);for(let j=0;j<c;j++)t.I.push(b+j*2+1,b+((j+1)%c)*2+1,v)}
   else{const ring=Array.from({length:c},(_,j)=>new T.Vector2(p[(o+j)*2],p[(o+j)*2+1]));for(const [a,q,r] of T.ShapeUtils.triangulateShape(ring,[]))t.I.push(b+a*2+1,b+q*2+1,b+r*2+1)
    if(H>90&&c>=4&&(x1-x0)>120&&(z1-z0)>120){ // plant room on tall roofs
     const v=t.P.length/4,mx=cx/c,mz=cz/c,k=.42
     for(let j=0;j<c;j++){const x=mx+(p[(o+j)*2]-mx)*k,z=mz+(p[(o+j)*2+1]-mz)*k;t.P.push(x,H,z,tag,x,H+34,z,tag)}
     for(let j=0;j<c;j++){const a=v+j*2,q=v+((j+1)%c)*2;t.I.push(a,q,a+1,a+1,q,q+1)}
     for(const [a,q,r] of T.ShapeUtils.triangulateShape(ring,[]))t.I.push(v+a*2+1,v+q*2+1,v+r*2+1)
    }}
   if(H>60){const id=Math.round(cx/c/600)+','+Math.round(cz/c/600);(grid.get(id)??grid.set(id,[]).get(id)).push([x0*.1,x1*.1,z0*.1,z1*.1,H*.1])}
   o+=c
   if(i%6000===5999)await nap()
  }
  tiles.forEach((t,k)=>{if(!t.I.length)return
   const x=-X+(k%TX)*2*X/TX,z=-Z+Math.floor(k/TX)*2*Z/TZ
   blocks.push(add(new T.Mesh(geo({at:[Int16Array.from(t.P),4]},new Uint32Array(t.I)),bm),0,new T.Box3(new T.Vector3(x-60,0,z-60),new T.Vector3(x+2*X/TX+60,t.top+4,z+2*Z/TZ+60))))})
 }
 progress(.7);await nap()

 // --- trees, shuffled inside tiles so that a far view can draw a part of them
 const tm=TREE(false),tl=TREE(true),groves=[]
 {
  const p=D.xy('tree'),tiles=Array.from({length:TX*TZ},()=>[]);let s=77
  const rnd=()=>(s=(s*16807)%2147483647)/2147483647
  for(let i=0;i<p.length;i+=2){const x=p[i]*.1,z=p[i+1]*.1;tiles[tileOf(x,z)].push([x,z,5.2+rnd()*5.6,rnd()])}
  const a=new T.IcosahedronGeometry(.36,0),q=a.attributes.position,V=[]
  for(let i=0;i<q.count;i++)V.push(q.getX(i),.62+q.getY(i)*1.05,q.getZ(i))
  const trunk=[];for(let i=0;i<4;i++){const f=i*Math.PI/2,g=f+Math.PI/2,r=.028,A=[Math.cos(f)*r,0,Math.sin(f)*r],B=[Math.cos(g)*r,0,Math.sin(g)*r];trunk.push(...A,A[0]*.6,.5,A[2]*.6,...B,...B,A[0]*.6,.5,A[2]*.6,B[0]*.6,.5,B[2]*.6)}
  V.push(...trunk)
  const L=trunk.slice(),Q=trunk.flatMap((_,i)=>i%3?[]:[-1,0])
  for(let i=0;i<20;i++){ // leaf cards spread over the crown
   const y=1-(i+.5)/10,h=Math.sqrt(1-y*y),t=i*2.4,c=new T.Vector3(Math.cos(t)*h*.20,.64+y*.21,Math.sin(t)*h*.20),n=new T.Vector3(Math.cos(t)*h,y*.6+.25,Math.sin(t)*h).normalize(),u=new T.Vector3(0,1,.01).cross(n).normalize(),v=n.clone().cross(u),z=.21,e=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]
   for(const [m,k] of e){const p=c.clone().addScaledVector(u,m*z).addScaledVector(v,k*z).addScaledVector(n,-.05);L.push(p.x,p.y,p.z);Q.push((m+1)/2,(k+1)/2)}
  }
  const leafP=new Float32Array(L),leafQ=new Float32Array(Q)
  const crown=new Float32Array(V)
  tiles.forEach((t,k)=>{if(!t.length)return
   for(let i=t.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[t[i],t[j]]=[t[j],t[i]]}
   const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.BufferAttribute(crown,3));g.setAttribute('inst',new T.InstancedBufferAttribute(new Float32Array(t.flat()),4));g.instanceCount=t.length
   const x=-X+(k%TX)*2*X/TX,z=-Z+Math.floor(k/TX)*2*Z/TZ
   const m=add(new T.Mesh(g,tm),1,new T.Box3(new T.Vector3(x,0,z),new T.Vector3(x+2*X/TX,12,z+2*Z/TZ)));m.userData.all=t.length;m.userData.far=g;{const n=m.userData.near=new T.InstancedBufferGeometry();n.setAttribute('position',new T.BufferAttribute(leafP,3));n.setAttribute('uv',new T.BufferAttribute(leafQ,2));n.setAttribute('inst',g.attributes.inst);n.boundingBox=g.boundingBox;n.boundingSphere=g.boundingSphere}m.userData.c=[x+X/TX,z+Z/TZ];groves.push(m)})
 }
 progress(.82);await nap()

 // --- baked shadow and coverage
 const ortho=new T.Camera(),bakeB=new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:{b:{value:new T.Vector4()},sun:{value:SUN},top:{value:0}},side:T.DoubleSide,depthTest:false,depthWrite:false,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  vertexShader:'precision highp float;in vec4 at;uniform vec4 b;uniform vec3 sun;uniform float top;out float h;void main(){vec3 p=at.xyz*.1;h=p.y/190.;vec2 g=p.xz-sun.xz*(p.y/sun.y)*(1.-top);gl_Position=vec4((g-b.xy)/b.zw*2.,0.,1.);}',
  fragmentShader:'precision highp float;in float h;uniform float top;out vec4 c;void main(){c=vec4(top>.5?1.:h);}'})
 const bakeT=new T.RawShaderMaterial({...{glslVersion:T.GLSL3,uniforms:bakeB.uniforms,side:T.DoubleSide,depthTest:false,depthWrite:false,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor},
  vertexShader:'precision highp float;in vec3 position;in vec4 inst;uniform vec4 b;uniform vec3 sun;out float h;void main(){vec3 p=position*inst.z*vec3(1.05,1.,1.05)+vec3(inst.x,0.,inst.y);h=p.y*.72/190.;vec2 g=p.xz-sun.xz*(p.y/sun.y);gl_Position=vec4((g-b.xy)/b.zw*2.,0.,1.);}',
  fragmentShader:'precision highp float;in float h;out vec4 c;void main(){c=vec4(h);}'})
 const mk=(s,o={})=>new T.WebGLRenderTarget(s,s,{format:T.RedFormat,type:T.UnsignedByteType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter,...o})
 const wide=mk(Math.min(SH,gl.capabilities.maxTextureSize)),close=mk(2048),cov=mk(2048,{minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true})
 const bakeScene=new T.Scene();bakeScene.matrixWorldAutoUpdate=false
 function bake(target,x,z,w,top=0){
  const list=[];bakeB.uniforms.b.value.set(x,z,w,w);bakeB.uniforms.top.value=top
  for(const m of blocks){const q=new T.Mesh(m.geometry,bakeB);list.push(q)}
  if(!top)for(const m of groves){const q=new T.Mesh(m.userData.far,bakeT);list.push(q);m.userData.far.instanceCount=m.userData.all}
  for(const q of list){q.frustumCulled=false;bakeScene.add(q)}
  const c=new T.Color(0);gl.setRenderTarget(target);gl.setClearColor(c,0);gl.clear();gl.render(bakeScene,ortho);gl.setRenderTarget(null)
  bakeScene.clear()
 }
 const full=2*Math.max(X,Z)+260
 bake(wide,0,0,full);bake(cov,0,0,full,1)
 U.shadow.value=wide.texture;U.shadowBox.value.set(0,0,full,full);U.cover.value=cov.texture;U.coverBox.value.set(0,0,full,full)
 let hot=null
 function sharpen(x,z,near){
  if(near){if(!hot||Math.hypot(x-hot[0],z-hot[1])>210){hot=[x,z];bake(close,x,z,900)}U.shadow.value=close.texture;U.shadowBox.value.set(hot[0],hot[1],900,900)}
  else{U.shadow.value=wide.texture;U.shadowBox.value.set(0,0,full,full)}
 }

 // --- street names, written on the asphalt
 {
  const c=document.createElement('canvas');c.width=1664;c.height=4096
  const g=c.getContext('2d',{willReadFrequently:false}),em=64;g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='lighter'
  g.font='600 40px "Inter Tight Variable",Arial,sans-serif';g.textBaseline='middle';g.lineJoin='round'
  const by=new Map();for(const e of edges)if(e.name&&e.cls<=3){const k=by.get(e.name)??by.set(e.name,{len:0,cls:9,list:[]}).get(e.name);k.len+=e.len;k.cls=Math.min(k.cls,e.cls);k.list.push(e)}
  const top=[...by].filter(([,v])=>v.len>420).sort((a,b)=>b[1].len-a[1].len).slice(0,64),A=[],B=[],S=[],I=[]
  top.forEach(([name,v],r)=>{
   const text=name.replace(/[ʻʼ‘’`]/g,'ʼ').replace(/\s*(shoh\s*)?(ko.?chasi|yo.?li)\s*$/i,'').replace(/\(.*\)/,'').trim().slice(0,30),w=Math.min(c.width-12,g.measureText(text).width+14)
   g.strokeStyle='#0f0';g.lineWidth=9;g.strokeText(text,7,r*em+em/2+2);g.fillStyle='#f00';g.fillText(text,7,r*em+em/2+2)
   const n=v.len>2600?4:v.len>1200?2:1,used=[]
   for(const e of v.list.sort((a,b)=>b.len-a.len)){
    if(used.length>=n)break
    const h=pointOn(e,e.len/2),[x,z]=h
    if(used.some(q=>Math.hypot(q[0]-x,q[1]-z)<620))continue
    used.push([x,z]);const o=A.length/4
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){A.push(x,z,h[2],h[3]);B.push(i,j,Math.min(700,Math.max(150,v.len*.3)),v.cls<2?2:1);S.push(w/em,r)}
    I.push(o,o+1,o+2,o,o+2,o+3)
   }
  })
  const map=new T.CanvasTexture(c);map.flipY=false;map.anisotropy=8
  add(new T.Mesh(geo({at:[new Float32Array(A),4],uvs:[new Float32Array(B),4],box:[new Float32Array(S),2]},new Uint16Array(I)),LABEL(map)),-10)
 }

 // --- sky
 {const m=mat('in vec3 position;out vec3 d;uniform vec3 eye;void main(){d=position;vec4 p=projectionMatrix*viewMatrix*vec4(position*6000.+eye,1.);gl_Position=p.xyww;}'.replace('uniform vec3 eye;','').replace('+eye','+cameraPosition'),'in vec3 d;void main(){vec3 n=normalize(d);vec3 c=sky(n);c=c*(1.+c*.12)/(1.+c*.55);c=pow(c,vec3(1./2.2));c+=(hash(gl_FragCoord.xy)-.5)/255.;frag=vec4(c,1.);}',{side:T.BackSide,depthTest:false,depthWrite:false});add(new T.Mesh(new T.SphereGeometry(1,24,16),m),-30)}

 // --- cars
 const cm=CAR(),kinds={}
 {
  const n=new DataView(small).getUint32(4,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(small,8,n))),at=8+n
  for(const [id,m] of Object.entries(h))kinds[id]={size:m.size,geo:{position:[Float32Array.from(new Int16Array(small,at+m.P,m.v*3),v=>v/1000),3],normal:[new Int8Array(small,at+m.N,m.v*3),3,true],klass:[Float32Array.from(new Uint8Array(small,at+m.K,m.v)),1]},index:new Uint16Array(small,at+m.I,m.i)}
  // everyday traffic: a plain saloon lofted from its side view
  const P=[],K=[],sec=[[-2.2,.55,.72,.74],[-1.95,.74,.84,.86],[-1.0,.88,.88,.88],[-.35,1.40,.88,.62],[.75,1.42,.88,.62],[1.45,.98,.86,.80],[2.1,.92,.82,.82],[2.25,.60,.74,.76]]
  const ring=([z,y,w,t])=>[[-w,.22,z],[-w,Math.min(.82,y),z],[-t,y,z],[t,y,z],[w,Math.min(.82,y),z],[w,.22,z]]
  const quad=(a,b,c,d,k)=>{P.push(...a,...b,...c,...a,...c,...d);for(let i=0;i<6;i++)K.push(k)}
  for(let i=0;i<sec.length-1;i++){const A=ring(sec[i]),B=ring(sec[i+1]);for(let j=0;j<5;j++){const cab=i>=2&&i<=4;quad(A[j],B[j],B[j+1],A[j+1],cab&&(j===1||j===3)?1:(i===2||i===4)&&j===2?1:0)}}
  for(const [k,s] of [[0,-1],[sec.length-1,1]]){const r=ring(sec[k]);quad(r[0],r[1],r[4],r[5],2);quad(r[1],r[2],r[3],r[4],0);for(const e of [-1,1]){const z=sec[k][0]+s*.02;quad([e*.44,.56,z],[e*.70,.56,z],[e*.70,.70,z],[e*.44,.70,z],s<0?4:5)}}
  for(const x of [-.80,.80])for(const z of [-1.35,1.35])for(let i=0;i<8;i++){const a=i*Math.PI/4,b=a+Math.PI/4,r=.32,o=x*1.12;P.push(o,.32,z,o,.32+Math.sin(a)*r,z+Math.cos(a)*r,o,.32+Math.sin(b)*r,z+Math.cos(b)*r);K.push(3,6,6)}
  const g=geo({position:[new Float32Array(P),3]});g.computeVertexNormals()
  kinds.traffic={size:[1.76,1.42,4.45],geo:{position:[g.attributes.position.array,3],normal:[g.attributes.normal.array,3],klass:[new Float32Array(K),1]}}
 }
 function squad(id,count){
  const k=kinds[id],g=new T.InstancedBufferGeometry();for(const [n,[a,s,z]] of Object.entries(k.geo))g.setAttribute(n,new T.BufferAttribute(a,s,!!z));if(k.index)g.setIndex(new T.BufferAttribute(k.index,1))
  const inst=new T.InstancedBufferAttribute(new Float32Array(count*4),4),tone=new T.InstancedBufferAttribute(new Float32Array(count*4),4);inst.setUsage(T.DynamicDrawUsage)
  g.setAttribute('inst',inst);g.setAttribute('tone',tone);g.instanceCount=0
  const m=add(new T.Mesh(g,cm),2);return {m,inst,tone,size:k.size,n:0,
   begin(){this.n=0},put(x,z,a,s,c,on=0){const i=this.n++*4;if(this.n>count)return;inst.array.set([x,z,a,s],i);tone.array.set([c[0],c[1],c[2],on],i)},end(){g.instanceCount=Math.min(count,this.n);inst.needsUpdate=tone.needsUpdate=true;m.visible=this.n>0}}
 }
 const fleet=Object.fromEntries(['xceed','model3','sprinter','concept','ferrari','song'].map(k=>[k,squad(k,24)])),traffic=squad('traffic',260)
 const beams=(()=>{const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3])
  const inst=new T.InstancedBufferAttribute(new Float32Array(1200*4),4),tone=new T.InstancedBufferAttribute(new Float32Array(1200*4),4);g.setAttribute('inst',inst);g.setAttribute('tone',tone);g.instanceCount=0
  const m=add(new T.Mesh(g,GLOW()),3);return {m,n:0,begin(){this.n=0},put(x,z,a,l,c,k){const i=this.n++*4;if(this.n>1200)return;inst.array.set([x,z,a,l],i);tone.array.set([...c,k],i)},end(){g.instanceCount=Math.min(1200,this.n);inst.needsUpdate=tone.needsUpdate=true;m.visible=this.n>0&&U.night.value>.02}}})()
 progress(.94);await nap()

 // --- the road graph
 const out=Array.from({length:node.length/2},()=>[])
 for(const e of edges)if(e.drive){out[e.a].push({e,to:e.b,dir:1});if(!e.one)out[e.b].push({e,to:e.a,dir:-1})}
 const SPEED=[60,58,50,40,26,14].map(v=>v/3.6),drivable=edges.filter(e=>e.drive)
 function pointOn(e,s){
  const {pts,at}=e;let i=1;while(i<at.length-1&&at[i]<s)i++
  const k=clamp((s-at[i-1])/Math.max(1e-6,at[i]-at[i-1]),0,1),dx=pts[i*2]-pts[i*2-2],dz=pts[i*2+1]-pts[i*2-1],l=Math.hypot(dx,dz)||1
  return [pts[i*2-2]+dx*k,pts[i*2-1]+dz*k,dx/l,dz/l]
 }
 function snap(x,z,cls=4){
  let best=null,bd=1e18
  for(const e of drivable){if(e.cls>cls)continue;const p=e.pts;for(let i=2;i<p.length;i+=2){const ax=p[i-2],az=p[i-1],dx=p[i]-ax,dz=p[i+1]-az,L=dx*dx+dz*dz||1,k=clamp(((x-ax)*dx+(z-az)*dz)/L,0,1),d=(ax+dx*k-x)**2+(az+dz*k-z)**2;if(d<bd){bd=d;best={e,s:e.at[i/2-1]+Math.sqrt(L)*k,d:0}}}}
  best.d=Math.sqrt(bd);const h=pointOn(best.e,best.s);return {...best,x:h[0],z:h[1],dx:h[2],dz:h[3]}
 }
 // Dijkstra by travel time (walk: by length, ignoring one-way signs)
 function route(from,to,walk=false){
  const cost=new Float64Array(out.length).fill(Infinity),via=new Array(out.length),heap=[]
  const push=(c,n)=>{heap.push([c,n]);let i=heap.length-1;while(i&&heap[i>>1][0]>heap[i][0]){[heap[i>>1],heap[i]]=[heap[i],heap[i>>1]];i>>=1}}
  const pop=()=>{const t=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let k=i*2+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=heap[i][0])break;[heap[k],heap[i]]=[heap[i],heap[k]];i=k}}return t}
  const v=e=>walk?1:SPEED[e.cls]*(e.cls>3?.8:1),seed=(n,c,first)=>{if(c<cost[n]){cost[n]=c;via[n]=first;push(c,n)}}
  const cut=(e,a,b)=>{const r=[pointOn(e,a).slice(0,2)];const lo=Math.min(a,b),hi=Math.max(a,b),m=[];for(let i=0;i<e.at.length;i++)if(e.at[i]>lo+.01&&e.at[i]<hi-.01)m.push([e.pts[i*2],e.pts[i*2+1]]);if(a>b)m.reverse();r.push(...m,pointOn(e,b).slice(0,2));return r}
  seed(from.e.b,(from.e.len-from.s)/v(from.e),{start:cut(from.e,from.s,from.e.len),e:from.e});if(walk||!from.e.one)seed(from.e.a,from.s/v(from.e),{start:cut(from.e,from.s,0),e:from.e})
  let end=null,bc=Infinity
  if(from.e===to.e&&(walk||!from.e.one||to.s>from.s)){bc=Math.abs(to.s-from.s)/v(from.e);end={direct:cut(from.e,from.s,to.s)}}
  const walkOut=n=>walk?around[n]:out[n]
  while(heap.length){
   const [c,n]=pop();if(c>cost[n]||c>=bc)continue
   if(n===to.e.a){const t=c+to.s/v(to.e);if(t<bc){bc=t;end={n,tail:cut(to.e,0,to.s)}}}
   if(n===to.e.b&&(walk||!to.e.one)){const t=c+(to.e.len-to.s)/v(to.e);if(t<bc){bc=t;end={n,tail:cut(to.e,to.e.len,to.s)}}}
   for(const k of walkOut(n)){const t=c+k.e.len/v(k.e)+(walk?0:2.5);if(t<cost[k.to]){cost[k.to]=t;via[k.to]={from:n,k};push(t,k.to)}}
  }
  if(!end)return null
  const legs=[];if(end.direct)legs.push([end.direct,from.e])
  else{legs.push([end.tail,to.e]);let n=end.n;for(;;){const q=via[n];if(q.start){legs.push([q.start,q.e]);break}const {e,dir}=q.k,a=[];for(let i=0;i<e.at.length;i++)a.push([e.pts[i*2],e.pts[i*2+1]]);if(dir<0)a.reverse();legs.push([a,e]);n=q.from}legs.reverse()}
  const pts=[],spans=[];let len=0
  for(const [a,e] of legs){const s=len;for(const p of a){const q=pts.at(-1);if(q){const d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d<.05)continue;len+=d}pts.push([p[0],p[1],len])}spans.push({s,e:len,name:e.name,cls:e.cls,one:e.one})}
  return {pts,len,time:bc,spans}
 }
 const around=out.map(()=>[]);for(const e of drivable){around[e.a].push({e,to:e.b,dir:1});around[e.b].push({e,to:e.a,dir:-1})}
 function along(r,s){
  const p=r.pts;let lo=0,hi=p.length-1;while(hi-lo>1){const m=lo+hi>>1;if(p[m][2]<=s)lo=m;else hi=m}
  const a=p[lo],b=p[hi]??a,l=(b[2]-a[2])||1,k=clamp((s-a[2])/l,0,1),dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l
  return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,dx,dz]
 }

 // --- route line on the ground, with a faint copy above the roofs
 const mr=ROUTE(),mg=ROUTE();mg.uniforms.ghost.value=.22
 const lineA=add(new T.Mesh(new T.BufferGeometry(),mr),-9),lineB=add(new T.Mesh(lineA.geometry,mg),8);lineA.visible=lineB.visible=false
 let drawn=null,drawnW=0
 function ribbon(r,w){
  const P=[],I=[],p=r.pts
  p.forEach((q,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l;for(const s of [-1,1])P.push(q[0]-dz*s*w,q[1]+dx*s*w,s,q[2]);if(i){const v=i*2;I.push(v-2,v-1,v,v,v-1,v+1)}})
  const g=geo({at:[new Float32Array(P),4]},new Uint32Array(I));lineA.geometry.dispose();lineA.geometry=lineB.geometry=g
 }
 const zone=add(new T.Mesh(new T.PlaneGeometry(26000,26000).rotateX(-Math.PI/2),ZONE()),-11);zone.visible=false

 // --- moving traffic wanders over the main streets
 let s=9;const rnd=()=>(s=(s*16807)%2147483647)/2147483647
 const main=drivable.filter(e=>e.cls<=3&&e.len>40),cols=[[.75,.76,.76],[.75,.76,.76],[.70,.70,.68],[.03,.03,.035],[.25,.26,.28],[.38,.40,.42],[.30,.03,.03],[.04,.09,.22],[.55,.50,.40]]
 const movers=Array.from({length:240},()=>{const e=main[Math.floor(rnd()*main.length)];return {e,dir:e.one||rnd()<.5?1:-1,s:rnd()*e.len,v:.7+rnd()*.4,c:cols[Math.floor(rnd()*cols.length)],a:null}})
 let hero=null
 const turn=a=>((a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI,lanes=new Map()
 function stepTraffic(dt){
  lanes.clear()
  for(const m of movers){m.lane=m.e.one?((m.v*50|0)%2?1:-1):0;let q=lanes.get(m.e);if(!q)lanes.set(m.e,q=[]);q.push(m)}
  for(const m of movers){
   // keep a distance to the next one in the same lane, slow down before a corner
   let gap=1e9;for(const o of lanes.get(m.e))if(o!==m&&o.dir===m.dir&&o.lane===m.lane&&(o.s>m.s||o.s===m.s&&o.v>m.v))gap=Math.min(gap,o.s-m.s)
   if(m.next===undefined){const n=m.dir>0?m.e.b:m.e.a,opts=out[n].filter(k=>k.e!==m.e&&k.e.cls<=3);m.next=opts.length?opts[Math.floor(rnd()*opts.length)]:null
    if(m.next){const a=pointOn(m.e,m.dir>0?m.e.len:0),b=pointOn(m.next.e,m.next.dir>0?0:m.next.e.len),c=(a[2]*b[2]+a[3]*b[3])*m.dir*m.next.dir;m.bend=c<.3?4:c<.75?7:99}else m.bend=99}
   const end=m.e.len-m.s;if(m.next&&end<30)for(const o of lanes.get(m.next.e)??[])if(o.dir===m.next.dir)gap=Math.min(gap,end+o.s)
   if(hero&&m.x!=null){const dx=hero.x-m.x,dz=hero.z-m.z,f=-Math.sin(m.a)*dx-Math.cos(m.a)*dz;if(f>0&&f<22&&Math.abs(Math.cos(m.a)*dx-Math.sin(m.a)*dz)<1.9)gap=Math.min(gap,f)}
   const top=Math.min(m.v*SPEED[m.e.cls]*.8,Math.sqrt(m.bend*m.bend+4*Math.max(0,end-4)),Math.sqrt(5*Math.max(0,gap-7.5)))
   m.w??=top;m.w+=clamp(top-m.w,-7*dt,2.2*dt);m.s+=m.w*dt
   while(m.s>m.e.len){m.s-=m.e.len;const k=m.next;m.next=undefined;if(k){m.e=k.e;m.dir=k.dir}else{m.e=main[Math.floor(rnd()*main.length)];m.dir=1;m.s=0;m.x=null}}
   const h=pointOn(m.e,m.dir>0?m.s:m.e.len-m.s),dx=h[2]*m.dir,dz=h[3]*m.dir,off=m.e.one?m.lane*1.7:Math.max(1.6,WID[m.e.cls]*.27),x=h[0]-dz*off,z=h[1]+dx*off,a=Math.atan2(-dx,-dz)
   if(m.x==null||Math.hypot(x-m.x,z-m.z)>25){m.x=x;m.z=z;m.a=a}else{const k=1-Math.exp(-dt*3.5);m.x+=(x-m.x)*k;m.z+=(z-m.z)*k;m.a+=turn(a-m.a)*(1-Math.exp(-dt*4))}
  }
 }
 const cam={x:0,z:0,dist:2600,yaw:-18*rad,pitch:52*rad,fov:38},v3=new T.Vector3()
 progress(1)
 const city={
  detail:1,X,Z,cam,camera,U,edges,kinds,fleet,metro:head.metro,snap,route,along,pointOn,zone,
  xy:(lon,lat)=>[(lon-head.origin[0])*head.k[0],-(lat-head.origin[1])*head.k[1]],
  setZone(poly){zone.material.uniforms.poly.value.forEach((v,i)=>v.set(...poly[Math.min(i,poly.length-1)]))},
  setRoute(r,o={}){drawn=r;drawnW=0;lineA.visible=lineB.visible=!!r;if(r){for(const m of [mr,mg])m.uniforms.line.value.set(o.from??0,o.to??1e6,o.alpha??1,o.flow??1)}},
  cutRoute(a,b){for(const m of [mr,mg]){m.uniforms.line.value.x=a;if(b!=null)m.uniforms.line.value.y=b}},
  // is there a building between the eye and the car? then the camera goes up
  blocked(x,y,z){const id=Math.round(x/60)+','+Math.round(z/60);return (grid.get(id)??[]).some(b=>x>b[0]-3&&x<b[1]+3&&z>b[2]-3&&z<b[3]+3&&y<b[4]+2)},
  place(vw,vh,shiftX=0,shiftY=0){
   camera.aspect=vw/vh;camera.fov=cam.fov;const cp=Math.cos(cam.pitch),h=Math.sin(cam.pitch)*cam.dist
   camera.position.set(cam.x+Math.sin(cam.yaw)*cp*cam.dist,(cam.y??0)+Math.max(1.4,h),cam.z+Math.cos(cam.yaw)*cp*cam.dist)
   camera.near=clamp(cam.dist*.02,.4,40);camera.far=16000+cam.dist*2
   camera.lookAt(cam.x,cam.y??0,cam.z);camera.setViewOffset(vw,vh,-shiftX,-shiftY,vw,vh);camera.updateMatrixWorld()
   U.eye.value.copy(camera.position);U.px.value=2*Math.tan(cam.fov*rad/2)*cam.dist/vh;U.focus.value.set(cam.x,0,cam.z)
   U.heading.value.set(Math.cos(cam.yaw),-Math.sin(cam.yaw));U.fog.value.set(1500+cam.dist*1.2,5200+cam.dist*2.2)
  },
  project(x,y,z,vw,vh){v3.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);if(v3.z>-1)return null;v3.applyMatrix4(camera.projectionMatrix);return [(v3.x+1)/2*vw,(1-v3.y)/2*vh]},
  pick(px,py,vw,vh){v3.set(px/vw*2-1,1-py/vh*2,.5).unproject(camera).sub(camera.position);if(v3.y>=-1e-4)return null;const k=-camera.position.y/v3.y;return [camera.position.x+v3.x*k,camera.position.z+v3.z*k]},
  // metres to the car in front, same direction
  ahead(c){let g=1e9;const s=-Math.sin(c.a),q=-Math.cos(c.a);for(const m of movers){if(m.x==null||Math.cos(m.a-c.a)<.6)continue;const dx=m.x-c.x,dz=m.z-c.z,f=dx*s+dz*q;if(f>0&&f<60&&Math.abs(dx*q-dz*s)<1.7)g=Math.min(g,f)}return g},
  // cars: [{model,x,z,a,paint,on,real}], real = at true size
  draw(cars,dt,night,still=false){
   U.night.value=night;U.time.value+=dt
   const near=cam.dist<460&&city.detail>.1;sharpen(cam.x,cam.z,near)
   if(drawn){const w=Math.max(cam.dist<14?.1:cam.dist<120?.42:2.6,U.px.value*3.4);if(Math.abs(w-drawnW)/w>.12){drawnW=w;ribbon(drawn,w)}}
   const keep=clamp(1700/cam.dist,.45,1)
   for(const m of groves){const d=Math.hypot(m.userData.c[0]-camera.position.x,m.userData.c[1]-camera.position.z),n=cam.dist<620&&d<(cam.dist<120?330:240+cam.dist)*city.detail;m.geometry=n?m.userData.near:m.userData.far;m.material=n?tl:tm;m.geometry.instanceCount=Math.ceil(m.userData.all*(cam.dist<120?clamp(1.15-d/2200,.3,1):keep)*(d>2600?.5:1)*Math.min(1,city.detail*4))}
   hero=cars.find(c=>c.real)??null;stepTraffic(still?0:dt)
   traffic.begin();beams.begin();for(const f of Object.values(fleet))f.begin()
   const grow=Math.max(1,cam.dist/900),white=[1,.93,.78],red=[1,.05,.03],R=cam.dist<900?1400:1e9
   if(cam.dist<3400)for(const m of movers){
    if(m.x==null||Math.hypot(m.x-cam.x,m.z-cam.z)>R)continue
    const own=hero?clamp((Math.hypot(m.x-hero.x,m.z-hero.z)-3.2)/2,0,1):1;if(own<.05)continue
    const dx=-Math.sin(m.a),dz=-Math.cos(m.a);traffic.put(m.x,m.z,m.a,grow*own,m.c)
    if(night>.02){beams.put(m.x+dx*11*grow,m.z+dz*11*grow,m.a,10*grow,white,.34);beams.put(m.x-dx*4.4*grow,m.z-dz*4.4*grow,m.a+Math.PI,2.6*grow,red,.5)}
   }
   for(const c of cars){
    const f=fleet[c.model];if(!f)continue
    const g=c.real?1:Math.max(1,U.px.value*(c.big?50:36)/4.5);if(!c.fine)f.put(c.x,c.z,c.a,g,c.paint,c.on??0)
    const dx=-Math.sin(c.a),dz=-Math.cos(c.a)
    if(c.on||night>.02&&!c.dark){const L=c.real?13:6*g;beams.put(c.x+dx*(L+2.2*g),c.z+dz*(L+2.2*g),c.a,L,white,.55*(c.on||.6));beams.put(c.x-dx*4.6*g,c.z-dz*4.6*g,c.a+Math.PI,2.6*g,red,.6)}
   }
   traffic.end();beams.end();for(const f of Object.values(fleet))f.end()
   gl.setRenderTarget(null);gl.render(scene,camera)
  }
 }
 return city
}

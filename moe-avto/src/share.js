// Каршеринг и аренда: map, booking, trip, receipt, rental catalogue.
import * as map from './map.js'
import * as scene from './drive.js'
import * as sound from './sound.js'
import {models,metal,picture,kinds,home,shared,places,offices,stations,zone,cams,chargers} from './park.js'
import {drive,linear,turns} from './trip.js'
const $=s=>document.querySelector(s),deck=$('#deck'),bar=$('#bar'),hud=$('#hud'),main=$('main')
let ui,state,city=null,filter='all',chosen=null,me=null,section=null,step='',goal=null,plan=null,trip=null,order=null,checked=new Set(),shown=null,carry=null,base=null
export const active=()=>section
export const busy=()=>!!trip&&!trip.over
const sum=n=>ui.fmt(n)+' сум',km=m=>m<950?Math.round(m/10)*10+' м':(m/1000).toFixed(1).replace('.',',')+' км'
const mins=n=>{n=Math.max(1,Math.round(n));return n<60?n+' мин':Math.floor(n/60)+' ч '+(n%60?n%60+' мин':'')}
const plural=(n,a,b,c)=>n+' '+(n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c)
const plate=p=>'<span class="mini-plate"><b>'+p.slice(0,2)+'</b>'+p[2]+' '+p.slice(3,6)+' '+p.slice(6)+'</span>'
const level=c=>{const m=models[c.model];return m.fuel==='electro'?{ic:'zap',txt:c.level+' %',range:m.tank*c.level/100}:{ic:'fuel',txt:Math.round(m.tank*c.level/100)+' л',range:m.tank*c.level/m.use}}
const photo=(model,paint,cls='')=>'<img class="car-pic '+cls+'" src="'+picture(model,paint)+'" alt="" draggable="false">'
const stepIn=(name,html)=>{step=name;deck.dataset.step=name;deck.innerHTML=html;deck.scrollTop=0;deck.classList.remove('rise');void deck.offsetWidth;deck.classList.add('rise');measure()}
function measure(){
 const r=deck.getBoundingClientRect(),wide=matchMedia('(min-width:640px) and (min-aspect-ratio:1/1)').matches,b=bar.getBoundingClientRect(),h=hud.hidden?b.bottom:hud.getBoundingClientRect().bottom
 main.style.setProperty('--deck',Math.round(innerHeight-r.top)+'px')
 map.setInset(wide?{top:hud.hidden?90:110,bottom:40,right:r.width+30}:{top:Math.max(84,h),bottom:innerHeight-r.top,right:0})
}
new ResizeObserver(()=>section&&measure()).observe(deck)
const head=(title,right='')=>{bar.innerHTML='<h1>'+title+'</h1><div>'+right+'</div>'}
const tools=()=>ui.round('night',main.classList.contains('lit')?'Ночной город':'Дневной город',main.classList.contains('lit')?'moon':'sun')+ui.round('locate','Моё место','locate-fixed')
export function install(ctx){
 ui=ctx;state=ctx.state;state.trips??=[];state.rents??=[];state.rides??=0
}
async function openMap(){
 if(!map.state.city){deck.dataset.step='load';stepIn('load','<div class="loading"><b>Строим город</b><div class="meter"><b style="width:4%"></b></div><p>22 700 зданий и 55 000 деревьев центра Ташкента</p></div>')}
 map.setNight(!main.classList.contains('lit'))
 const c=await map.show(p=>{const m=deck.querySelector('.meter b');if(m)m.style.width=p*100+'%'})
 if(!city){
  city=c
  const [x,z]=c.xy(...home);me=base={x,z,at:c.snap(x,z)}
  for(const s of shared){const [x,z]=c.xy(s.lon,s.lat),q=c.snap(x,z,4),w=Math.max(1.7,[13.5,12,10,8,6,4][q.e.cls]/2-1.1);s.at=q;s.x=q.x-q.dz*w;s.z=q.z+q.dx*w;s.a=Math.atan2(-q.dx,-q.dz)+(s.id%3?0:q.e.one?0:Math.PI);if(!q.e.one&&!(s.id%3)){s.x=q.x+q.dz*w;s.z=q.z-q.dx*w}
   s.walk=Math.hypot(x-me.x,z-me.z)*1.28}
  c.setZone(zone.map(q=>c.xy(...q)))
 }
 return c
}
const parked=()=>{const l=shared.filter(s=>trip?.src!==s).map(s=>({model:s.model,x:s.x,z:s.z,a:s.a,paint:linear(s.paint),big:s===chosen,on:s.flash>performance.now()&&(performance.now()/180|0)%2?1:0,dark:true}));return l}
const own=()=>({model:'song',x:base.at.x-base.at.dz*3.6,z:base.at.z+base.at.dx*3.6,a:Math.atan2(-base.at.dx,-base.at.dz),paint:linear(ui.car().wrap?.color??['#174a86','#eceeee','#62696f','#0b0d11'][ui.car().colors[0]]??'#174a86')})
const spot=()=>({id:'me',x:me.x,z:me.z,html:'<i></i>',cls:'here',rank:99,keep:true,label:'Вы здесь'})
const metro=()=>Object.entries(city.metro).map(([n,[x,z]])=>({id:'m'+n,x,z,cls:'metro',html:'<i>M</i><span>'+n.replace(/[ʻʼ‘’]/g,'ʼ')+'</span>',rank:1,max:1700}))
const list=()=>shared.filter(s=>filter==='all'||models[s.model].kind===filter).sort((a,b)=>a.walk-b.walk)
function carPins(){
 return list().map((s,i)=>({id:'c'+s.id,x:s.x,z:s.z,y:city.cam.dist*.02,act:'pickcar-'+s.id,cls:'price'+(s===chosen?' on':''),html:ui.icon(level(s).ic)+'<b>'+ui.fmt(models[s.model].min)+'</b>',label:models[s.model].name+', '+ui.fmt(models[s.model].min)+' сум за минуту',rank:s===chosen?80:50-i,keep:s===chosen}))
}
function refreshMap(){map.setCars([...parked(),own(),...(trip&&!trip.over&&!trip.S.car.hide?[trip.S.car]:[]),...(crew?[crewCar()]:[])]);if(!trip||trip.over)map.setPins([spot(),...metro(),...(step==='browse'||step==='car'?carPins():[]),...(goal?[flag(goal)]:[])])}
const flag=g=>({id:'goal',x:g.x,z:g.z,cls:'goal',html:ui.icon('flag')+'<b>'+g.name+'</b>',rank:90,keep:true})

// ---------- section switch
export async function enter(name,opt={}){
 if(section==='rent'&&name!=='rent'){scene.stand(null);shown=null}
 if(name==='rent')scene.travel(0)
 section=name;main.dataset.section=name;ui.setMode(name)
 if(name==='share'){
  if(trip&&!trip.over){if(opt.crew||opt.test||opt.layer)ui.toast('Сначала завершите поездку');await resume();return}
  try{await openMap()}catch(e){console.warn(e.message);stepIn('error','<h2>Карта недоступна</h2><p>'+e.message+'</p>');return}
  if(section!=='share')return
  map.onTap(tapMap);map.onTick(null)
  if(opt.crew&&crew){crewStep();return}
  if(opt.test){test(opt.test);return}
  if(opt.layer){layer(opt.layer);return}
  if(state.ride){chosen=shared.find(s=>s.id===state.ride.id);if(state.ride.until>Date.now()||state.ride.open){reserved(true);return}state.ride=null}
  if(opt.trip){replay(opt.trip);return}
  if(opt.find){find();return}
  if(opt.stations){fuelMap();return}
  browse(true)
 }else if(name==='rent')rental()
}
export function leave(){
 if(trip?.test){trip.over=true;trip=null;state.ride=null;map.onTick(null);scene.dress(null)}delete main.dataset.view
 const was=section;section=null;delete main.dataset.ride;main.dataset.sub='';step='';chosen=null;goal=null;city?.setRoute(null);if(city)city.zone.visible=false;map.hide();hud.hidden=true;delete main.dataset.section
 if(was==='rent'||shown){shown=null;scene.stand(null)}
 if(was)scene.travel(0)
}
export function theme(){if(!section)return;map.setNight(!main.classList.contains('lit'));if(section==='share'&&!hud.hidden)return;bar.querySelector('[data-act=night]')?.replaceWith(Object.assign(document.createElement('span'),{innerHTML:ui.round('night','День и ночь',main.classList.contains('lit')?'moon':'sun')}).firstChild)}

// ---------- browse
function browse(first){
 chosen=null;goal=null;plan=null;carry=null;delete main.dataset.ride;checked=new Set();hud.hidden=true;city.setRoute(null);city.zone.visible=false;head('Каршеринг',tools());main.dataset.sub='';map.onTap(tapMap)
 const l=list()
 stepIn('browse','<div class="chips" role="group" aria-label="Класс машины">'+Object.entries(kinds).map(([k,n])=>'<button data-act="kind-'+k+'" class="'+(k===filter?'active':'')+'" aria-pressed="'+(k===filter)+'">'+n+'</button>').join('')+'</div><div class="deck-title"><h2>'+plural(l.length,'машина','машины','машин')+' рядом</h2>'+(state.trips.length?'<button class="link" data-act="trips">Поездки</button>':'')+'</div><div class="reel">'+
  l.map(s=>{const m=models[s.model],v=level(s);return '<button class="tile" data-act="pickcar-'+s.id+'">'+photo(s.model,s.paint)+'<b>'+m.name+'</b><span>'+ui.fmt(m.min)+' сум/мин</span><small>'+ui.icon('footprints')+mins(s.walk/78)+'<i></i>'+ui.icon(v.ic)+v.txt+'</small></button>'}).join('')+'</div>')
 refreshMap()
 if(first)map.fit([[me.x,me.z],...l.slice(0,5).map(s=>[s.x,s.z])],{yaw:-.32,pitch:.92,min:900,max:3000},1500)
}
function tapMap([x,z]){
 if(step==='goal'){setGoal({x,z,name:near(x,z)});return}
 if(step==='browse'||step==='car'){let b=null,d=city.cam.dist*.045;for(const s of list()){const q=Math.hypot(s.x-x,s.z-z);if(q<d){d=q;b=s}}if(b)pickCar(b);else if(step==='car')browse()}
 if(step==='office'){order.place={name:near(x,z),x,z,delivery:true};officeMap()}
}
const near=(x,z)=>{const p=places.map(([n,lo,la])=>[n,Math.hypot(city.xy(lo,la)[0]-x,city.xy(lo,la)[1]-z)]).sort((a,b)=>a[1]-b[1])[0];if(p[1]<130)return p[0];const s=city.snap(x,z,3);return s.d<260&&s.e.name?s.e.name:'Точка на карте'}
let rate='min'
function pickCar(s){
 chosen=s;const m=models[s.model],v=level(s);rate='min'
 const w=city.route(me.at,s.at,true);if(w)s.walk=w.len;city.setRoute(w,{alpha:.9,flow:0})
 head('Каршеринг',tools())
 stepIn('car','<div class="hero"><div><h2>'+m.name+'</h2>'+plate(s.plate)+'</div>'+ui.round('browse','К списку машин','x')+'</div>'+photo(s.model,s.paint,'big')+
  '<div class="facts"><span>'+ui.icon('footprints')+mins(s.walk/78)+'<small>'+km(s.walk)+'</small></span><span>'+ui.icon(v.ic)+Math.round(v.range/10)*10+' км<small>'+v.txt+'</small></span><span>'+ui.icon('users')+m.seats+' мест'+(m.seats<5?'а':'')+'<small>'+m.box+'</small></span><button data-act="view3d">'+ui.icon('orbit')+'3D<small>Осмотр</small></button></div>'+
  '<div class="slots rates">'+[['min','Минуты',m.min],['hour','Час',m.hour],['day','Сутки',m.day]].map(([k,n,p])=>'<button data-act="rate-'+k+'" class="'+(k===rate?'active':'')+'">'+n+'<small>'+ui.fmt(p)+'</small></button>').join('')+'</div>'+ui.action('reserve','Забронировать на 15 минут',null,'primary')+'<p class="lab">Бронь бесплатная. Ожидание 400 сум в минуту. Цены условные.</p>')
 refreshMap();map.fit([[me.x,me.z],[s.x,s.z]],{yaw:-.3,pitch:.86,min:420})
}
async function view3d(){
 const s=chosen;if(!s)return
 step='view';main.dataset.sub='stage';map.hide();shown=s.model;ui.setMode('share');hud.hidden=true
 head(models[s.model].name,'')
 stepIn('view','<div class="deck-title"><h2>Осмотр машины</h2></div><p>Проведите по машине, чтобы повернуть её.</p><div class="slots">'+ui.action('light','Фары','beam')+ui.action('steer','Руль','steering')+ui.action('spin','Вокруг','orbit')+'</div>'+ui.action('viewback','Назад к карте',null,'primary'))
 await scene.stand(s.model,{paint:s.paint,metal:metal[s.paint],plate:s.plate}).catch(()=>ui.toast('Модель не загрузилась'))
}
async function viewBack(){main.dataset.sub='';shown=null;scene.stand(null);await openMap();state.ride?reserved(true):pickCar(chosen)}

// ---------- reservation
function reserved(first){
 const s=chosen,m=models[s.model],w=city.route(me.at,s.at,true);if(w)s.walk=w.len
 state.ride.open?0:city.setRoute(w,{alpha:.95});main.dataset.sub='';head('Бронь',tools())
 stepIn('reserved','<div class="hero"><div><h2>'+m.name+'</h2>'+plate(s.plate)+'</div><div class="timer"><b id="left">15:00</b><small>бесплатно</small></div></div><div class="meter thin"><b id="leftbar"></b></div>'+
  '<div class="facts keys"><button data-act="flash">'+ui.icon('beam')+'Моргнуть</button><button data-act="horn">'+ui.icon('megaphone')+'Сигнал</button><button data-act="view3d">'+ui.icon('orbit')+'3D-осмотр</button></div>'+
  '<div class="list">'+ui.row('footprints','До машины '+mins(s.walk/78),km(s.walk))+'</div>'+ui.action('inspect','Я у машины, открыть','lock-open','primary')+ui.action('unreserve','Отменить бронь',null,'secondary')+'<p class="lab">В демо идти к машине не нужно.</p>')
 refreshMap();count();if(first)map.fit([[me.x,me.z],[s.x,s.z]],{yaw:-.3,pitch:.86,min:420})
}
function count(){
 if(step!=='reserved'||!state.ride)return
 const l=Math.max(0,state.ride.until-Date.now()),n=$('#left');if(!n)return
 n.textContent=Math.floor(l/60000)+':'+String(Math.floor(l/1000)%60).padStart(2,'0');$('#leftbar').style.width=l/9000+'%'
 if(!l){state.ride=null;ui.persist();ui.toast('Время брони вышло');browse(true);return}
 clearTimeout(count.t);count.t=setTimeout(count,1000)
}
function flash(){const s=chosen;if(!s)return;s.flash=performance.now()+1500;map.fly({x:s.x,z:s.z,dist:Math.min(city.cam.dist,240),pitch:.62},900);const f=()=>{refreshMap();if(performance.now()<s.flash+60)setTimeout(f,90)};f()}
const spots=[['front','Перед'],['left','Левый бок'],['rear','Зад'],['right','Правый бок'],['cabin','Салон']]
async function inspect(){
 state.ride.open=true;ui.persist();sound.chirp();checked=new Set()
 main.dataset.sub='stage';map.hide();shown=chosen.model;ui.setMode('share');head('Приёмка','')
 checks('front');const s=chosen
 await scene.stand(s.model,{paint:s.paint,metal:metal[s.paint],plate:s.plate}).catch(()=>{})
 look('front')
}
const angles={front:8,left:92,rear:186,right:272,cabin:62}
function look(k){scene.view(angles[k],k==='cabin'?12:6.5,k==='cabin'?1.7:k==='front'||k==='rear'?1.55:1)}
function checks(k){
 stepIn('inspect','<div class="deck-title"><h2>Проверьте машину</h2><b class="count">'+checked.size+' из 5</b></div><div class="chips five">'+spots.map(([id,n])=>'<button data-act="look-'+id+'" class="'+(id===k?'active':'')+(checked.has(id)?' ok':'')+'">'+(checked.has(id)?ui.icon('check'):'')+n+'</button>').join('')+'</div>'+
  (checked.size<5?'<div class="duo">'+ui.action('damage-'+k,'Повреждение','camera','secondary')+ui.action('okay-'+k,'Всё целое','check','primary')+'</div>':ui.action('goalstep','Дальше','','primary'))+(checked.size<5?'<button class="link wide" data-act="okayall">Всё в порядке, пропустить</button>':''))
}
function okay(k){checked.add(k);const n=spots.find(([id])=>!checked.has(id));if(n){checks(n[0]);look(n[0])}else goalStep()}

// ---------- destination
async function goalStep(){
 main.dataset.sub='';main.dataset.ride='on';shown=null;scene.stand(null);await openMap();goal=null;plan=null
 step='goal';head('Куда едем?',tools());city.setRoute(null);city.zone.visible=true;city.zone.material.uniforms.show.value=1
 goalDeck();refreshMap();map.onTap(tapMap)
 map.fit(zone.map(q=>city.xy(...q)),{yaw:0,pitch:1.02},1200)
}
function goalDeck(){
 stepIn('goal',goal?'<div class="hero"><div><h2>'+goal.name+'</h2><p>'+km(plan.len)+', около '+mins(plan.time/60*1.25)+'</p></div><div class="timer"><b>≈ '+ui.fmt(estimate(plan))+'</b><small>сум</small></div></div>'+ui.action('go','Поехали','route','primary')+ui.action('goalstep','Другое место',null,'secondary'):
  '<p class="tight">Нажмите на карту или выберите место. Завершить поездку можно внутри выделенной зоны.</p><div class="reel spots">'+places.map(([n,,,ic],i)=>'<button data-act="place-'+i+'">'+ui.icon(ic)+n+'</button>').join('')+'</div>')
}
const estimate=p=>price(models[chosen.model],state.ride?.rate,Math.ceil(p.time/60*1.25))
function setGoal(g){
 const at=city.snap(g.x,g.z,3);if(!inside(at.x,at.z)){ui.toast('Это место вне зоны завершения');return}
 const p=city.route(chosen.at,at);if(!p||p.len<150){ui.toast('Сюда не проехать, выберите точку рядом с дорогой');return}
 goal={...g,x:at.x,z:at.z};plan=p;city.setRoute(p);goalDeck();refreshMap()
 map.fit(p.pts.filter((_,i)=>i%4===0),{yaw:-.25,pitch:.95})
}
function inside(x,z){const p=zone.map(q=>city.xy(...q));let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])r=!r;return r}

// ---------- trip
const views=['chase','top','hood'],viewName={chase:'Сзади',top:'Сверху',hood:'С капота'}
function go(){
 const m=models[chosen.model];sound.engine(m.fuel==='electro');city.zone.visible=false
 trip={src:chosen,goal,plan,cost:0,over:false,started:carry?.at??Date.now(),carry,rate:state.ride?.rate??'min'};carry=null;const T=trip
 T.S=drive(city,chosen,plan,{step:draw,done:()=>{if(!T.over)arrive()}})
 roll()
}
function roll(){
 main.dataset.ride='on';head('','');hud.hidden=false
 hud.innerHTML='<div class="turn"><i></i><div><b></b><span></span></div></div><div class="rec"><b>REC</b><span></span></div>';main.dataset.view=trip.S.view
 stepIn('trip','<div class="dash"><div><strong id="speed">0</strong><small>км/ч</small></div><div><b id="cost">0 сум</b><small id="time">0 мин</small></div><div><b id="far"></b><small id="eta"></small></div></div><div class="meter thin"><b id="way"></b></div><div class="facts keys"><button data-act="tripview">'+ui.icon('video')+'<span id="cam">'+viewName[trip.S.view]+'</span></button><button data-act="speedup">'+ui.icon('fast-forward')+'<span id="mult">×'+trip.S.speedup+'</span></button><button data-act="wait" aria-pressed="false">'+ui.icon('pause')+'<span>Пауза</span></button><button data-act="night">'+ui.icon('beam')+'<span>'+(main.classList.contains('lit')?'Ночь':'День')+'</span></button></div>')
 refreshMap();map.setPins([flag(trip.goal)]);city.setRoute(trip.S.line,{alpha:.85})
 const T=trip,s=T.src;scene.dress(s.model,{paint:s.paint,metal:metal[s.paint],plate:s.plate}).then(()=>{T.S.fine=true},()=>{})
 map.fly({x:trip.S.car.x,z:trip.S.car.z,yaw:trip.S.car.a,dist:26,pitch:.3,y:1.5,fov:46},1700).then(()=>{if(!trip||trip.over)return;map.setFollow(trip.S.follow);map.onTick(dt=>{trip.S.tick(dt);refreshMap()})})
}
// Hour and day tariffs are paid as whole packages, waiting included.
const price=(m,rate,go,wait=0)=>rate==='hour'?m.hour*Math.max(1,Math.ceil((go+wait)/60)):rate==='day'?m.day*Math.max(1,Math.ceil((go+wait)/1440)):go*m.min+wait*400
let drawn=0
function draw(q){
 const T=trip,m=models[T.src.model];T.cost=price(m,T.rate,T.S.time/60+(T.carry?.go??0),T.S.wait/60+(T.carry?.wait??0));T.last=q
 const now=performance.now();if(now-drawn<120)return;drawn=now
 $('#speed').textContent=Math.round(q.v);$('#cost').textContent=T.test?'Бесплатно':sum(T.cost);if(T.S.view==='hood')hud.querySelector('.rec span').textContent=new Date().toLocaleString('ru')+', '+Math.round(q.v)+' км/ч';$('#time').textContent=mins((T.S.time+T.S.wait)/60);$('#far').textContent=km(q.left);$('#eta').textContent='ещё '+mins(q.left/9.5/60);$('#way').style.width=q.s/T.plan.len*100+'%'
 T.cams??=cams.map(([lo,la,v])=>({...city.snap(...city.xy(lo,la),4),v}));for(const k of T.cams)if(!k.told&&Math.hypot(k.x-T.S.car.x,k.z-T.S.car.z)<220){k.told=true;ui.toast('Впереди камера, '+k.v+' км/ч')}
 const n=q.next,ic=n.end?'flag':n.a>0?'corner-up-right':'corner-up-left',k=ic+(n.d>420);const box=hud.querySelector('.turn')
 if(box.dataset.k!==k){box.dataset.k=k;box.querySelector('i').innerHTML=ui.icon(n.d>420&&!n.end?'arrow-up':ic)}
 box.querySelector('b').textContent=n.end?km(n.d)+' до финиша':'Через '+km(n.d)+(n.a>0?' направо':' налево');box.querySelector('span').textContent=n.end?T.goal.name:n.name??q.street??''
}
async function resume(){await openMap();trip.arrived?arrive():roll()}
function arrive(){
 delete main.dataset.view;if(trip.test){testEnd();return}
 trip.arrived=true;map.onTick(null);sound.done();hud.hidden=true;head('Вы на месте',tools());city.setRoute(null)
 const S=trip.S,c=S.car,s=trip.src;main.dataset.ride='';s.x=c.x;s.z=c.z;s.a=c.a;s.at=city.snap(c.x,c.z)
 stepIn('arrive','<div class="hero"><div><h2>'+trip.goal.name+'</h2><p>'+ui.icon('badge-check')+'Здесь можно завершить поездку</p></div><div class="timer"><b>'+ui.fmt(trip.cost)+'</b><small>сум</small></div></div><div class="list">'+[['windows','Окна и двери закрыты'],['things','Вещи забрал(а) с собой']].map(([k,t])=>'<label class="tick"><input type="checkbox" id="'+k+'" checked><span>'+t.replace('забрал(а)','взяли')+'</span></label>').join('')+'</div>'+ui.action('endtrip','Завершить и закрыть машину','lock','primary')+ui.action('goon','Ехать дальше',null,'secondary'))
 refreshMap();map.fly({x:c.x,z:c.z,dist:44,pitch:.36,yaw:c.a+.7,y:0,fov:38},1600)
}
function endTrip(){
 if([...deck.querySelectorAll('.tick input')].some(n=>!n.checked)){ui.toast('Проверьте окна и вещи');return}
 const T=trip,S=T.S;T.over=true;sound.chirp(1);const cost=Math.max(models[T.src.model].min*2,Math.round(T.cost/100)*100)
 const c=T.carry,p=[...(c?.pts??[]),...T.plan.pts],k=Math.max(1,Math.floor(p.length/60)),rec={model:T.src.model,paint:T.src.paint,plate:T.src.plate,to:T.goal.name,m:Math.round(S.s+(c?.m??0)),min:Math.round(((S.time+S.wait)/60+(c?.go??0)+(c?.wait??0))*10)/10,cost,at:T.started,pts:p.filter((_,i)=>i%k===0||i===p.length-1).map(q=>[Math.round(q[0]),Math.round(q[1])])}
 state.trips.unshift(rec);state.trips.length=Math.min(state.trips.length,20);state.rides+=cost;state.ride=null;ui.persist();ui.refresh();me={x:T.goal.x+12,z:T.goal.z+8,at:city.snap(T.goal.x,T.goal.z)};for(const s of shared)s.walk=Math.hypot(s.x-me.x,s.z-me.z)*1.28
 trip=null;chosen=null;scene.dress(null);receipt(rec)
}
function receipt(r){
 goal=null;delete main.dataset.ride;head('Поездка завершена','');city.zone.visible=false
 stepIn('receipt','<div class="kpi">'+ui.fmt(r.cost)+' <small>сум</small></div><div class="list">'+ui.row('car',models[r.model].name,'',plate(r.plate))+ui.row('route',r.to,km(r.m))+ui.row('clock-3','В пути',mins(r.min))+'</div>'+ui.action('sharehome','Готово',null,'primary')+ui.action('trips','Все поездки',null,'secondary')+'<p class="lab">Демо. Деньги не списываются, сумма добавлена в расходы.</p>')
 showPath(r)
}
function showPath(r){let len=0;const pts=r.pts.map((p,i)=>{if(i)len+=Math.hypot(p[0]-r.pts[i-1][0],p[1]-r.pts[i-1][1]);return [p[0],p[1],len]});city.setRoute({pts,len,spans:[]},{flow:0});refreshMap();const e=r.pts.at(-1);map.setPins([{id:'goal',x:e[0],z:e[1],cls:'goal',html:ui.icon('flag')+'<b>'+r.to+'</b>',keep:true}]);map.fit(r.pts,{yaw:-.2,pitch:.95},1700)}
function replay(i){const r=state.trips[i];if(!r)return browse(true);receipt(r);head('Поездка',tools())}
function find(){
 head('Моё авто',tools());const c=own();stepIn('find','<div class="hero"><div><h2>'+ui.SPEC.name+'</h2>'+plate(ui.car().plate)+'</div></div><div class="list">'+ui.row('map-pin','Tashkent City',mins(Math.hypot(c.x-me.x,c.z-me.z)*1.28/78),'Припаркована у офиса ANORBANK')+'</div>'+ui.action('garage','В гараж',null,'primary')+ui.action('sharehome','Машины рядом',null,'secondary'))
 refreshMap();map.fly({x:c.x,z:c.z,dist:210,yaw:.5,pitch:.6},1800)
}
function fuelMap(){
 head('Заправки',tools());stepIn('fuel','<h2>АЗС на карте</h2><div class="list">'+stations.map(([n,lo,la],i)=>{const [x,z]=city.xy(lo,la);return ui.row('fuel',n,km(Math.hypot(x-me.x,z-me.z)*1.3),'','station-'+i)}).join('')+'</div>'+ui.action('garage','В гараж',null,'secondary'))
 map.setCars([own()]);map.setPins([spot(),...stations.map(([n,lo,la],i)=>{const [x,z]=city.xy(lo,la);return {id:'s'+i,x,z,cls:'price',act:'station-'+i,html:ui.icon('fuel')+'<b>'+n+'</b>',label:n,keep:true,rank:9}})])
 map.fit([[me.x,me.z],...stations.map(([,lo,la])=>city.xy(lo,la))],{pitch:.95,yaw:0})
}
function station(i){const [n,lo,la]=stations[i],[x,z]=city.xy(lo,la),r=city.route(me.at,city.snap(x,z));if(!r)return;city.setRoute(r);map.fit(r.pts,{pitch:.9,yaw:-.2});ui.toast(n+': '+km(r.len)+', '+mins(r.time/60*1.25))}
function trips(){ui.show('Поездки',state.trips.length?'<div class="list">'+state.trips.map((r,i)=>ui.row('route',r.to,sum(r.cost),new Date(r.at).toLocaleDateString('ru',{day:'numeric',month:'long'})+', '+models[r.model].name+', '+km(r.m),'replay-'+i)).join('')+'</div>':'<p>Здесь появятся ваши поездки на каршеринге.</p>'+ui.action('share','Найти машину',null,'primary'))}

// ---------- rental
const day0=()=>{const d=new Date();d.setHours(0,0,0,0);return d},addDays=(d,n)=>{const r=new Date(d);r.setDate(r.getDate()+n);return r}
const short=d=>new Date(d).toLocaleDateString('ru',{day:'numeric',month:'short'}).replace('.','')
const extras={full:['shield-check','Полная страховка','Без франшизы',90000],driver:['user-round','Второй водитель','Впишем в договор',40000],child:['baby','Детское кресло','9–36 кг',35000],free:['route','Без лимита пробега','Обычно 250 км в день',70000]}
function rental(){
 map.hide();hud.hidden=true;main.dataset.sub='stage';head('Аренда',state.rents.length?'<button class="chipbtn" data-act="rents">Мои брони · '+state.rents.length+'</button>':'')
 order??={model:'xceed',paint:0,from:+addDays(day0(),1),to:+addDays(day0(),4),extra:{},place:null}
 catalogue();stand()
}
const orderDays=()=>Math.max(1,Math.round((order.to-order.from)/864e5)),cut=n=>n>=14?.25:n>=7?.18:n>=3?.1:0
const bill=()=>{const m=models[order.model],n=orderDays(),base=m.rent*n,off=Math.round(base*cut(n)),ex=Object.entries(order.extra).filter(([,v])=>v).reduce((a,[k])=>a+extras[k][3]*n,0),del=order.place?.delivery?120000:0;return {n,base,off,ex,del,total:base-off+ex+del}}
function stand(){const m=models[order.model],p=m.paints[order.paint]??m.paints[0];if(shown===order.model+p)return;shown=order.model+p;scene.stand(order.model,{paint:p,metal:metal[p],plate:'01A000AA'}).catch(()=>ui.toast('Модель не загрузилась'))}
function catalogue(){
 const m=models[order.model],b=bill()
 stepIn('catalogue','<div class="reel thumbs">'+Object.entries(models).map(([k,v])=>'<button data-act="rentcar-'+k+'" class="'+(k===order.model?'active':'')+'" aria-pressed="'+(k===order.model)+'" aria-label="'+v.name+'">'+photo(k,v.paints[k===order.model?order.paint:0])+'</button>').join('')+'</div><div class="hero"><div><h2>'+m.name+'</h2><p>'+[m.power,m.box,m.trunk].join(' · ')+'</p></div>'+(m.paints.length>1?'<div class="dots">'+m.paints.map((p,i)=>'<button data-act="rentpaint-'+i+'" style="--color:'+p+'" class="'+(i===order.paint?'active':'')+'" aria-label="Цвет '+(i+1)+'"></button>').join('')+'</div>':'')+'</div>'+
  '<button class="line" data-act="dates">'+ui.icon('calendar-days')+'<span>Даты</span><b>'+short(order.from)+' – '+short(order.to)+'</b>'+ui.icon('chevron-right')+'</button><button class="line" data-act="offices">'+ui.icon('map-pin')+'<span>'+(order.place?.delivery?'Доставка':'Получение')+'</span><b>'+(order.place?.name??offices[0][0])+'</b>'+ui.icon('chevron-right')+'</button>'+
  '<button class="primary split" data-act="extras"><span>'+sum(b.total)+'<small>'+plural(b.n,'день','дня','дней')+(b.off?', скидка '+cut(b.n)*100+' %':'')+'</small></span><b>Дальше</b></button>')
 const t=deck.querySelector('.thumbs'),a=t.querySelector('.active');t.scrollLeft=a.offsetLeft-t.clientWidth/2+48
}
let shift=0,mark=null
// Made-up bookings of other clients.
const taken=(model,d)=>{d=new Date(d);return d.getMonth()!==new Date().getMonth()&&[5,6,17].includes(d.getDate()-model.length)}
const free=(model,a,b)=>{for(let d=new Date(a);+d<=b;d=addDays(d,1))if(taken(model,d))return false;return true}
function dates(){
 const t=day0(),first=new Date(t.getFullYear(),t.getMonth()+shift,1),n=new Date(first.getFullYear(),first.getMonth()+1,0).getDate(),lead=(first.getDay()+6)%7,a=order.from,b=order.to
 const cells=Array.from({length:n},(_,i)=>{const d=+new Date(first.getFullYear(),first.getMonth(),i+1),off=d<+t||taken(order.model,d),c=d===a||d===b?'edge'+(d===a?' from':' to'):d>a&&d<b&&mark==null?'mid':'';return '<button data-act="day-'+d+'" class="'+c+'" '+(off?'disabled':'')+'>'+(i+1)+'</button>'}).join('')
 const m=first.toLocaleDateString('ru',{month:'long',year:'numeric'}).replace(' г.','');const q=bill()
 ui.show('Даты аренды','<div class="month"><button class="round" data-act="month--1" aria-label="Предыдущий месяц" '+(shift?'':'disabled')+'>'+ui.icon('chevron-left')+'</button><b>'+m[0].toUpperCase()+m.slice(1)+'</b><button class="round" data-act="month-1" aria-label="Следующий месяц" '+(shift<5?'':'disabled')+'>'+ui.icon('chevron-right')+'</button></div><div class="week">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="days">'+'<span></span>'.repeat(lead)+cells+'</div>'+
  (mark!=null?'<p class="tight">Выберите день возврата</p>':'<div class="list">'+ui.row('calendar-days',short(a)+' – '+short(b),sum(q.base-q.off),plural(q.n,'день','дня','дней')+(q.off?', скидка '+cut(q.n)*100+' %':', от 3 дней скидка 10 %'))+'</div>')+ui.action('datesok','Готово',null,'primary'+(mark!=null?' off':'')))
}
function day(d){d=+d;if(mark==null){mark=d;order.from=d;order.to=d}else{const a=Math.min(mark,d),b=Math.max(mark,d,+addDays(a,1));if(!free(order.model,a,b)){ui.toast('Внутри срока есть занятые дни');mark=order.from=order.to=d}else{order.from=a;order.to=b;mark=null}}dates()}
async function officeStep(){main.dataset.sub='';await openMap();if(section!=='rent')return;head('Где забрать?',ui.round('backrent','Назад к машине','x'));map.onTap(tapMap);step='office';officeMap();map.fit([...offices.map(o=>city.xy(o[1],o[2])),[me.x,me.z]],{pitch:1,yaw:0},1200)}
function officeMap(){
 stepIn('office','<p class="tight">Выберите пункт или нажмите на карту: привезём машину за 120 000 сум.</p><div class="list">'+offices.map(([n,lo,la,h],i)=>{const [x,z]=city.xy(lo,la);return ui.row('key-round',n,km(Math.hypot(x-me.x,z-me.z)*1.3),h,'office-'+i)}).join('')+'</div>'+(order.place?.delivery?ui.action('backrent','Доставить: '+order.place.name,'truck','primary'):''))
 map.setCars([]);city.setRoute(null);const p=order.place;map.setPins([spot(),...offices.map(([n,lo,la],i)=>{const [x,z]=city.xy(lo,la);return {id:'o'+i,x,z,cls:'price'+(p?.name===n?' on':''),act:'office-'+i,html:ui.icon('key-round')+'<b>'+n.split(',')[0]+'</b>',label:n,keep:true,rank:9}}),...(p?.delivery?[{id:'goal',x:p.x,z:p.z,cls:'goal',html:ui.icon('truck')+'<b>Сюда</b>',keep:true,rank:99}]:[])])
}
function backRent(){main.dataset.sub='stage';map.hide();ui.setMode('rent');head('Аренда',state.rents.length?'<button class="chipbtn" data-act="rents">Мои брони · '+state.rents.length+'</button>':'');catalogue()}
function extrasSheet(){
 const b=bill(),m=models[order.model]
 ui.show('Условия','<div class="list">'+Object.entries(extras).map(([k,[ic,n,s,p]])=>'<button class="row opt" data-act="extra-'+k+'" role="switch" aria-checked="'+!!order.extra[k]+'"><i>'+ui.icon(ic)+'</i><span>'+n+'<small>'+s+'</small></span><strong>'+ui.fmt(p)+'/день</strong><u></u></button>').join('')+'</div><div class="list bill">'+ui.row('calendar-days',m.name+', '+plural(b.n,'день','дня','дней'),sum(b.base))+(b.off?ui.row('wallet','Скидка '+cut(b.n)*100+' %','− '+sum(b.off)):'')+(b.ex?ui.row('circle-plus','Дополнительно',sum(b.ex)):'')+(b.del?ui.row('truck','Доставка',sum(b.del)):'')+ui.row('shield-check','Залог, вернём после аренды',sum(m.deposit))+'</div>'+ui.action('book2','Забронировать за '+sum(b.total),null,'primary')+'<p class="lab">Демо. Бронь сохраняется только в этом браузере, деньги не списываются.</p>')
}
function bookRent(){
 const b=bill(),r={no:'ANR-'+String(Date.now()).slice(-6),model:order.model,paint:models[order.model].paints[order.paint],from:order.from,to:order.to,place:order.place?.name??offices[0][0],delivery:!!order.place?.delivery,total:b.total}
 state.rents.unshift(r);ui.persist();sound.done();rentCard(r,true);head('Аренда','<button class="chipbtn" data-act="rents">Мои брони · '+state.rents.length+'</button>')
}
function rentCard(r,fresh){
 const m=models[r.model],left=Math.ceil((r.from-Date.now())/864e5)
 ui.show(fresh?'Машина ваша':'Бронь '+r.no,photo(r.model,r.paint,'big')+(fresh?'<div class="success">'+ui.ico('circle-check')+'Бронь '+r.no+' подтверждена</div>':'')+'<div class="list">'+ui.row('car',m.name,sum(r.total))+ui.row('calendar-days',short(r.from)+' – '+short(r.to),left>0?'через '+plural(left,'день','дня','дней'):'идёт')+ui.row(r.delivery?'truck':'key-round',r.place,'',r.delivery?'Привезём к 10:00':'Ключ с 10:00')+ui.row('id-card','Права и паспорт','нужны')+'</div>'+ui.action('close','Готово',null,'primary')+ui.action('unrent-'+r.no.slice(4),'Отменить бронь',null,'secondary'))
}
function rents(){ui.show('Мои брони',state.rents.length?'<div class="list">'+state.rents.map((r,i)=>ui.row('key-round',models[r.model].name,sum(r.total),short(r.from)+' – '+short(r.to)+', '+r.place,'rentcard-'+i)).join('')+'</div>':'<p>Броней пока нет.</p>'+ui.action('rent','Выбрать машину',null,'primary'))}

// ---------- help on its way: the crew moves by the clock, so leaving the map does not stop it
let crew=null
const RUSH=location.search.includes('pace=1')?5000:42000 // tests hurry
const crewAt=()=>Math.min(1,(Date.now()-crew.t0)/RUSH)
export const crewInfo=()=>crew?{title:crewAt()<1?crew.title:'Мастер на месте'}:null
function crewCar(){const s=crewAt()*crew.r.len,q=city.along(crew.r,s);return {model:crew.model,x:q[0]-q[3]*2.4,z:q[1]+q[2]*2.4,a:Math.atan2(-q[2],-q[3]),paint:linear(crew.paint),big:true,on:.8}}
export function dispatch(o){
 if(busy()){ui.toast('Сначала завершите поездку');return}
 crew={...o,t0:0};enter('share',{crew:true})
}
function crewStep(){
 if(!crew.r){crew.r=city.route(city.snap(...city.xy(...crew.from)),base.at);crew.t0=Date.now()}
 const done=crewAt()>=1;head(done?'Мастер на месте':'Помощь',tools());city.setRoute(done?null:crew.r)
 stepIn('crew','<div class="hero"><div><h2>'+(done?'Мастер у машины':crew.title)+'</h2><p>'+crew.text+'</p></div>'+(done?'':'<div class="timer"><b id="crewt"></b><small>в пути</small></div>')+'</div><div class="meter"><b id="crewb" style="width:'+crewAt()*100+'%"></b></div><div class="list">'+ui.row('user-round','Рустам, 4,9 ★','01 H 555 LP','Опыт 11 лет')+(crew.cost?ui.row('wallet','Стоимость',sum(crew.cost)):'')+'</div>'+(done?ui.action('crewdone','Работа принята','check','primary'):'<div class="split2">'+ui.action('crewcall','Позвонить','phone','secondary')+ui.action('crewstop','Отменить',null,'secondary')+'</div>')+'<p class="lab">Демо: время ускорено, никто не приедет.</p>')
 refreshCars();const c=own();map.setPins([{id:'mine',x:c.x,z:c.z,cls:'goal',html:ui.icon('car-front')+'<b>Ваша машина</b>',keep:true,rank:99}])
 map.fit(done?[[c.x-60,c.z-60],[c.x+60,c.z+60]]:crew.r.pts.filter((_,i)=>i%4===0).concat([[c.x,c.z]]),{yaw:-.25,pitch:.9,min:240})
 if(!done)map.onTick(()=>{if(!crew||step!=='crew'){map.onTick(null);return}refreshCars();const k=crewAt();city.cutRoute(k*crew.r.len);const n=$('#crewb');if(n){n.style.width=k*100+'%';$('#crewt').textContent=mins((1-k)*crew.r.len/430)}if(k>=1){map.onTick(null);sound.done();crewStep()}})
}
const refreshCars=()=>map.setCars([own(),...(crew?[crewCar()]:[])])
// ---------- map layers
function layer(kind){
 const at=(lo,la)=>city.snap(...city.xy(lo,la),4)
 if(kind==='cams'){
  head('Камеры',tools());stepIn('layer','<h2>Камеры и радары</h2><div class="list">'+ui.row('cctv','В центре',cams.length+' точек')+ui.row('volume-2','Подсказка в поездке','за 200 м')+'</div>'+ui.action('services','К сервисам',null,'secondary')+'<p class="lab">Точки условные, для вида.</p>')
  map.setPins([spot(),...cams.map(([lo,la,v],i)=>{const q=at(lo,la);return {id:'k'+i,x:q.x,z:q.z,cls:'price',html:ui.icon('cctv')+'<b>'+v+'</b>',label:'Камера, '+v,keep:true,rank:9}})])
  map.fit(cams.map(([a,b])=>city.xy(a,b)),{pitch:.95,yaw:0});return
 }
 head('Зарядка',tools());stepIn('layer','<h2>Станции рядом</h2><div class="list">'+chargers.map(([n,lo,la,kw,f],i)=>{const q=at(lo,la);return ui.row('plug-zap',n,km(Math.hypot(q.x-me.x,q.z-me.z)*1.3),kw+' кВт, '+(f?'свободно '+f:'всё занято'),'plug-'+i)}).join('')+'</div><p class="lab">Станции условные, для вида.</p>')
 map.setPins([spot(),...chargers.map(([n,lo,la,,f],i)=>{const q=at(lo,la);return {id:'z'+i,x:q.x,z:q.z,cls:'price',act:'plug-'+i,html:ui.icon('zap')+'<b>'+(f||'занято')+'</b>',label:n,keep:true,rank:9}})])
 map.fit(chargers.map(([,a,b])=>city.xy(a,b)),{pitch:.95,yaw:0})
}
function plug(i){const [n,lo,la]=chargers[i],r=city.route(me.at,city.snap(...city.xy(lo,la)));if(!r)return;city.setRoute(r);map.fit(r.pts,{pitch:.9,yaw:-.2});ui.toast(n+': '+km(r.len)+', '+mins(r.time/60*1.25))}
// ---------- test drive
export function testDrive(id){if(busy()){ui.toast('Сначала завершите поездку');return}enter('share',{test:id})}
function test(id){
 const m=models[id],g=places[3],to=city.snap(...city.xy(g[1],g[2]),3);chosen={id:-1,model:id,paint:m.paints[0],plate:id==='song'?ui.car().plate:'01T001DR',at:base.at,x:base.at.x,z:base.at.z}
 goal={name:g[0],x:to.x,z:to.z};plan=city.route(base.at,to);go();trip.test=true;ui.toast('Меняйте камеру и скорость внизу')
}
function testEnd(){
 const s=trip.src,m=models[s.model],c=trip.S.car;trip.over=true;map.onTick(null);sound.done();hud.hidden=true;city.setRoute(null);main.dataset.ride='';head('Тест-драйв',tools())
 stepIn('tested','<div class="hero"><div><h2>'+m.name+'</h2><p>'+km(trip.plan.len)+' по центру. Понравилось?</p></div></div>'+photo(s.model,s.paint,'big')+(s.model==='song'?'':ui.action('h-loan-'+s.model,'Рассчитать кредит','badge-percent','primary'))+ui.action('h-drive-'+s.model,'Проехать ещё раз','rotate-ccw','secondary')+ui.action('services','К сервисам',null,'secondary'))
 map.setPins([]);trip=null;chosen=null;scene.dress(null);map.setCars([...parked(),{...c,fine:false,hide:false}]);map.fly({x:c.x,z:c.z,dist:44,pitch:.36,yaw:c.a+.7,y:0,fov:38},1600)
}

// ---------- commands
export function command(key,p,b){
 switch(key){
  case 'kind':filter=p;browse(true);break
  case 'pickcar':if(step==='browse'||step==='car')pickCar(shared[+p]);break
  case 'browse':case 'sharehome':browse(true);break
  case 'rate':rate=p;deck.querySelectorAll('.rates button').forEach(n=>n.classList.toggle('active',n===b));break
  case 'locate':map.fly({x:me.x,z:me.z,dist:700,pitch:.85},1000);break
  case 'view3d':view3d();break
  case 'viewback':viewBack();break
  case 'reserve':state.ride={id:chosen.id,until:Date.now()+9e5,rate};ui.persist();sound.chirp(1);reserved(true);break
  case 'unreserve':state.ride=null;ui.persist();browse(true);break
  case 'flash':sound.chirp();flash();break
  case 'horn':sound.horn();flash();break
  case 'inspect':inspect();break
  case 'look':checks(p);look(p);break
  case 'okay':okay(p);break
  case 'damage':ui.toast('Отметили: '+spots.find(s=>s[0]===p)[1].toLowerCase());okay(p);break
  case 'okayall':case 'goalstep':goalStep();break
  case 'place':{const [n,lo,la]=places[+p],[x,z]=city.xy(lo,la);setGoal({name:n,x,z});break}
  case 'go':go();break
  case 'tripview':{const S=trip.S;S.view=views[(views.indexOf(S.view)+1)%3];$('#cam').textContent=viewName[S.view];main.dataset.view=S.view;break}
  case 'speedup':{const S=trip.S;S.speedup={1:3,3:8,8:1}[S.speedup];$('#mult').textContent='×'+S.speedup;break}
  case 'wait':{const S=trip.S;S.paused=!S.paused;b.setAttribute('aria-pressed',S.paused);b.querySelector('span').textContent=S.paused?'Ехать':'Пауза';break}
  case 'endtrip':endTrip();break
  case 'goon':{const T=trip,c=T.carry;chosen=T.src;carry={m:T.S.s+(c?.m??0),go:T.S.time/60+(c?.go??0),wait:T.S.wait/60+(c?.wait??0),pts:[...(c?.pts??[]),...T.plan.pts],at:T.started};trip=null;goalStep();break}
  case 'trips':trips();break
  case 'replay':ui.closeModal();section==='share'&&map.state.open?replay(+p):enter('share',{trip:+p});break
  case 'station':station(+p);break
  case 'plug':plug(+p);break
  case 'crewcall':ui.toast('Рустам: «Буду через несколько минут»');break
  case 'crewstop':crew=null;map.onTick(null);browse(true);ui.toast('Вызов отменён');break
  case 'crewdone':crew.paid?.();crew=null;sound.chirp(1);ui.toast('Спасибо! Оплата в расходах');browse(true);break
  case 'rentcar':order.model=p;order.paint=0;if(!free(p,order.from,order.to)){order.from=+addDays(day0(),1);order.to=+addDays(day0(),4);ui.toast('На эти даты машина занята, даты изменены')}catalogue();stand();break
  case 'rentpaint':order.paint=+p;catalogue();stand();break
  case 'dates':mark=null;dates();break
  case 'month':shift=Math.max(0,Math.min(5,shift+(p===''?-1:1)));dates();break
  case 'day':day(p);break
  case 'datesok':if(mark!=null)break;ui.closeModal();catalogue();break
  case 'offices':officeStep();break
  case 'office':order.place={name:offices[+p][0]};backRent();break
  case 'backrent':backRent();break
  case 'extras':extrasSheet();break
  case 'extra':order.extra[p]=!order.extra[p];extrasSheet();break
  case 'book2':bookRent();break
  case 'rents':rents();break
  case 'rentcard':rentCard(state.rents[+p]);break
  case 'unrent':state.rents=state.rents.filter(r=>r.no!=='ANR-'+p);ui.persist();ui.closeModal();ui.toast('Бронь отменена');if(section==='rent')head('Аренда',state.rents.length?'<button class="chipbtn" data-act="rents">Мои брони · '+state.rents.length+'</button>':'');break
  default:return false
 }
 return true
}
export function escape(){if(step==='car')browse();else if(step==='view')viewBack();else if(step==='office')backRent()}

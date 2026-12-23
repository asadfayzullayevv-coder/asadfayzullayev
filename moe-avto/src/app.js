import './style.css'
import glyphs from './icons.json'
import * as scene from './drive.js'
import * as share from './share.js'
import * as map from './map.js'
import * as sound from './sound.js'
import {Vector3} from 'three'
const $=selector=>document.querySelector(selector)
const main=$('main'),modal=$('dialog'),panel=$('#panel')
const all=selector=>[...document.querySelectorAll(selector)]
glyphs.beam='<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M13 4c-3 1-3 17 0 18 6 0 11-3 11-9S19 4 13 4ZM2 6h5M2 11h5M2 16h5M2 21h5"/></svg>'
glyphs.orbit='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 9.2C22 10 23 11 23 12c0 2.800-4.900 5-11 5S1 14.800 1 12s4.900-5 11-5c1.700 0 3.300.2 4.700.5M14 4.500l3 3-3 3"/></svg>'
glyphs.door='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round"><path d="M3 20v-9l7-7h11v16zM3 11h18M10 4v7M15 14h3"/></svg>'
glyphs.steering='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.5"/><path d="m3 10 7 1m4 0 7-1M12 14v7"/></svg>'
glyphs.minus='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M5 12h14"/></svg>'
const icon=name=>glyphs[name]
const ico=name=>'<i>'+icon(name)+'</i>'
const action=(cmd,name,ic,cls='')=>'<button data-act="'+cmd+'" class="'+cls+'">'+(ic?ico(ic):'')+name+'</button>'
const round=(cmd,label,ic)=>'<button class="round" data-act="'+cmd+'" aria-label="'+label+'">'+icon(ic)+'</button>'
all('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon))
const storage='anorSpiderGlass1'
const defaults={garage:[{plate:'01F458SP',colors:[0,0,0],soc:52,km:12750,amount:382000,parking:92000,events:[],transactions:[],budget:1500000}],selected:0}
let state
try{state=JSON.parse(localStorage.getItem(storage))||defaults}catch{state=defaults}
let car=state.garage[state.selected]
function persist(){try{localStorage.setItem(storage,JSON.stringify(state))}catch{}}
const fmt=n=>Math.round(n).toLocaleString('ru-RU')
const plate=p=>p.slice(0,2)+' '+p[2]+' '+p.slice(3,6)+' '+p.slice(6)
let mode='home',tab=0,editing,light=false,toastTimer
const range=()=>Math.round(car.soc*100/14.5)
const next=()=>Math.max(0,15000-car.km)
const total=()=>car.amount+385000+car.parking+100000+(state.rides??0)
const month=new Date().toLocaleDateString('ru',{day:'numeric',month:'long'}).split(' ')[1]
const inMonth={января:'январе',февраля:'феврале',марта:'марте',апреля:'апреле',мая:'мае',июня:'июне',июля:'июле',августа:'августе',сентября:'сентябре',октября:'октябре',ноября:'ноябре',декабря:'декабре'}[month]
function refresh(){
 const p=plate(car.plate)
 $('.plate').innerHTML='<b></b><span></span><small>UZ</small>'
 $('.plate b').textContent=p.slice(0,2)
 $('.plate span').textContent=p.slice(3)
 scene.plate(car.plate)
 const line=(cmd,label,value)=>'<button class="line" data-act="'+cmd+'"><span>'+label+'</span><b>'+value+'</b>'+icon('chevron-right')+'</button>'
 $('#stats').innerHTML='<button class="tank" data-act="energy"><strong>'+range()+'<small> км</small></strong><span>'+car.soc+' из 86 л</span><div class="scale">'+Array.from({length:45},(_,i)=>'<i'+(i/44<=car.soc/86?' class="on"':'')+'></i>').join('')+'</div></button>'+
 line('maint','До ТО',fmt(next())+' км')+line('cost','Расходы в '+inMonth,fmt(total())+' сум')
}
refresh()
function toast(text){
 const n=$('#toast');n.textContent=text;n.classList.add('show')
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.classList.remove('show'),1950)
}
function setLight(value){
 light=value
 all('[data-act=light]').forEach(n=>n.setAttribute('aria-pressed',value))
 if(!main.classList.contains('intro'))main.classList.toggle('lit',!value)
 $('meta[name=theme-color]').content=value?'#0b0d10':'#8f9297'
 scene.lights(value);share.theme()
}
const inspector=$('.inspector')
share.install({state,fmt,row:(...a)=>row(...a),action,round,icon,ico,toast,show,refresh,persist,setMode,car:()=>car,closeModal:()=>modal.close()})
scene.install()
function endIntro(){
 modelControls()
 main.classList.remove('intro')
 main.classList.toggle('lit',!light)
 setMode('home')
}
function intro(replay=false){
 modal.close()
 setMode('home')
 main.classList.add('intro')
 main.classList.remove('lit')
 setLight(false)
 for(const el of all('header,main>.console,.home'))el.inert=true
 scene.start(car.colors,endIntro,!replay).catch(e=>{console.error(e);$('#issue').hidden=false})
}
function setMode(nextMode){
 main.dataset.mode=mode=nextMode
 for(const el of all('header,main>.console,.home'))el.inert=mode!=='home'
 $('#surface').inert=!['home','full','share','rent','key'].includes(mode)
 $('#tabs').inert=!['home','share','rent'].includes(mode)
 all('#tabs button').forEach(b=>b.dataset.act===(share.active()??'garage')?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))
 inspector.hidden=mode!=='full'
 panel.inert=!['tune','services','key'].includes(mode)
 panel.scrollTop=0
}
intro()
const serviceList=()=>[
 ['В дороге',[['find','Где машина','map-pin','Tashkent City'],['stations','Заправки','fuel','от 15 800 сум'],['park','Парковка','circle-parking',car.park?.until>Date.now()?'до '+car.park.end:''],['wash','Мойка','droplets',booked('wash')],['fines','Штрафы','scan-line','нет']]],
 ['Обслуживание',[['maint','Сервис и ТО','wrench',booked('maint')||'через '+fmt(next())+' км'],['tyres','Шиномонтаж','disc-3',booked('tyres')],['bookings','Мои записи','calendar-check',car.events.length||''],['log','Сервисная книжка','notebook-text','']]],
 ['Деньги и документы',[['trips','Поездки','route',state.trips.length||''],['rents','Аренда','calendar-days',state.rents.length||''],['cost','Расходы','chart-column',fmt(total())+' сум'],['ins','Страховка','shield-check','185 дней']]]
]
const booked=key=>{const e=car.events.find(v=>v.key===key);return e?e.day+', '+e.slot:''}
function services(){
 if(mode==='tune')scene.finish(car.colors)
 setMode('services')
 scene.travel(0)
 panel.innerHTML='<div class="top"><h2>Услуги</h2>'+round('back','Закрыть','x')+'</div>'+serviceList().map(([title,items])=>'<h3>'+title+'</h3><div class="list">'+items.map(([key,label,ic,value])=>row(ic,label,value,'',key)).join('')+'</div>').join('')
}
const options=[
 [['Rosso Corsa','#c20a10'],['Чёрный','#14161a'],['Белый','#f1f1ef'],['Giallo Modena','#f7a600']],
 [['Сатин','#9396a0'],['Платина','#d9dce5'],['Бронза','#bd8a58'],['Графит','#282a31']],
 [['Холодный','#cce5ff'],['Тёплый','#ffe1ac'],['Лазурный','#8ceaff'],['Лавандовый','#d6b8ff']]
]
function tune(){
 editing=car.colors.slice()
 setMode('tune')
 panel.innerHTML='<div class="top">'+round('back','Отменить','x')+'<h2>Тюнинг</h2>'+action('save','Готово',null,'primary')+'</div><div class="tabs">'+[['Кузов','palette'],['Диски','disc-3'],['Свет','beam']].map(([label,ic],i)=>action('tab-'+i,label,ic)).join('')+'</div><div class="swatches"></div>'
 const meta=scene.model()
 if(meta){
  $('[data-act=tab-0]').disabled=!meta.paint
  $('[data-act=tab-1]').disabled=!meta.rims
 }
 selectTab(!meta||meta.paint?0:meta.rims?1:2)
}
function selectTab(i){
 tab=i
 all('.tabs button').forEach((btn,k)=>{btn.classList.toggle('active',k===tab);btn.setAttribute('aria-pressed',k===tab)})
 $('.swatches').innerHTML=options[tab].map(([n,c],k)=>'<button class="swatch" data-act="paint-'+k+'" style="--color:'+c+'"><i></i><span>'+n+'</span></button>').join('')
 if(light!==(tab===2))setLight(tab===2)
 scene.travel(tab)
 updateSwatch()
}
function updateSwatch(){
 all('.swatch').forEach((n,k)=>{
   const chosen=k===editing[tab]
   n.classList.toggle('selected',chosen)
   n.setAttribute('aria-pressed',chosen)
 })
 if(scene.model()&&tab<2)$('.swatch span').textContent='Из файла'
}
function back(){
 if(modal.open){modal.close();return}
 if(mode==='key')closeKey()
 if(mode==='tune'){scene.finish(car.colors);setLight(false)}
 if(mode!=='home')scene.travel(0)
 setMode('home')
}
function show(title,body){
 modal.innerHTML='<div><h2>'+title+'</h2>'+round('close','Закрыть','x')+'</div>'+body
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
const kpi=(n,label)=>'<div class="kpi">'+fmt(n)+' <small>'+label+'</small></div>'
const note='<p class="lab">Демо · Без реальных платежей и бронирований.</p>'
const row=(ic,label,value,sub='',cmd='')=>{
 const type=cmd?'button':'div'
 return '<'+type+' class="row" '+(cmd?'data-act="'+cmd+'"':'')+'>'+ico(ic)+'<span>'+label+(sub?'<small>'+sub+'</small>':'')+'</span><strong>'+value+'</strong>'+(cmd?icon('chevron-right'):'')+'</'+type+'>'
}
const points=[
 ['Лукойл','0,4 км',2,16300],
 ['Tatneft','1,8 км',4,15800],
 ['Intrans Oil','2,3 км',1,16100]
]
const tomorrow=()=>{const d=new Date();d.setDate(d.getDate()+1);return d.toLocaleDateString('ru',{day:'numeric',month:'long'})}
const report=(text)=>'<div class="success">'+ico('circle-check')+text+'</div>'
function energy(){
 show('Запас хода',kpi(range(),'км')+'<div class="meter"><b style="width:'+car.soc/86*100+'%"></b></div><div class="list">'+row('fuel','В баке',car.soc+' из 86 л')+row('gauge','Расход на 100 км','14,5 л')+row('route','На полном баке','593 км')+'</div>'+action('stations','Выбрать АЗС','fuel','primary')+'<p class="lab">Пример расчёта по среднему расходу. Данные автомобиля смоделированы.</p>')
}
function stations(sort='distance'){
 const order=points.map((_,i)=>i)
 if(sort==='price')order.sort((a,b)=>points[a][3]-points[b][3])
 if(sort==='free')order.sort((a,b)=>points[b][2]-points[a][2])
 show('Заправки','<div class="lead">Ташкент · АИ-98</div><div class="slots">'+[['distance','Рядом'],['price','Дешевле'],['free','Свободнее']].map(([key,label])=>action('stations-'+key,label,null,sort===key?'active':'')).join('')+'</div><div class="list stationlist">'+order.map(i=>{
  const [name,dist,n,price]=points[i]
  return row('fuel',name,fmt(price)+' сум',dist+' · свободно '+n,'charger-'+i)
 }).join('')+'</div><p class="lab">Цены за литр и доступность колонок приведены для примера.</p>'+action('fuelmap','Показать на карте','map-pin','primary')+action('energy','Запас хода','fuel','secondary'))
}
function charger(id){
 const [name,,,price]=points[id]
 if(car.soc===86){show('Полный бак',kpi(86,'л')+action('energy','Запас хода',null,'secondary'));return}
 const limit=86-car.soc
 show(name,'<div class="lead">АИ-98 · '+fmt(price)+' сум за литр</div><div class="target"><span>Заправить</span><b id="target"></b></div><input id="soc" type="range" min="1" max="'+limit+'" value="'+Math.min(20,limit)+'" aria-label="Литры"><div class="list" id="bill"></div>'+action('charge','Заправить в демо','fuel','primary')+action('stations','Другие АЗС',null,'secondary')+note)
 const slider=$('#soc')
 function bill(){
   const qty=+slider.value,sum=qty*price
   $('#target').textContent=qty+' л'
   $('#bill').innerHTML=row('fuel','В баке после заправки',(car.soc+qty)+' л')+row('route','Запас хода',Math.round((car.soc+qty)*100/14.5)+' км')+row('wallet','Стоимость',fmt(sum)+' сум')
   return sum
 }
 slider.oninput=bill;bill()
 $('[data-act=charge]').onclick=()=>{
   const amount=bill(),before=car.soc
   car.soc+=+slider.value;car.amount+=amount
   car.transactions.unshift(['Заправка · '+name,amount]);persist();refresh()
   show('Заправка завершена',report(before+' л → '+car.soc+' л')+'<div class="meter"><b style="width:'+car.soc/86*100+'%"></b></div>'+kpi(range(),'км запаса хода')+row('receipt-text','В расходы',fmt(amount)+' сум')+action('cost','Посмотреть расходы','chart-column','primary')+note)
 }
}
function costs(){
 const entries=[['fuel','Топливо',car.amount,'#15803d'],['wrench','Обслуживание',385000,'#5b6b82'],['circle-parking','Парковка',car.parking,'#d38b00'],['droplets','Мойка',100000,'#e01a4f'],...(state.rides?[['car','Каршеринг',state.rides,'#2f6fd6']]:[])]
 const rest=car.budget-total()
 show('Расходы за месяц',kpi(total(),'сум')+'<div class="bar">'+entries.map(([,,value,color])=>'<span style="width:'+value/total()*100+'%;background:'+color+'"></span>').join('')+'</div><div class="list expenses">'+entries.map(([ic,n,value,color])=>row(ic,n,fmt(value)+' сум').replace('<i>','<i style="color:'+color+'">')).join('')+'</div><div class="forecast">'+ico('wallet')+'<div><strong>'+(rest<0?'Сверх бюджета ':'Осталось ')+fmt(Math.abs(rest))+' сум</strong><small>Бюджет '+fmt(car.budget)+' сум</small></div></div>'+action('budget','Изменить бюджет',null,'secondary')+action('history','История операций',null,'secondary')+note)
}
function parking(){
 if(car.park){
   show('Парковка',report('Парковка активна')+row('map-pin',car.park.zone,car.park.duration+' ч')+row('clock-3','Действует до',car.park.end)+row('wallet','Оплачено в демо',fmt(car.park.price)+' сум')+action('leave','Завершить парковку',null,'primary')+note);return
 }
 show('Парковка',row('car-front','Госномер',plate(car.plate))+'<label>Зона<select id="zone"><option value="10000">Амира Темура · 10 000 сум/ч</option><option value="6000">Ойбек · 6 000 сум/ч</option></select></label><label>Длительность</label><div class="slots" id="hours">'+[1,2,3,4].map(n=>action('hours-'+n,n+' ч',null,n===1?'active':'')).join('')+'</div><div id="price"></div>'+action('startpark','Начать парковку',null,'primary')+note)
 const zone=$('#zone')
 const estimate=()=>{
   const duration=parseInt($('#hours .active').textContent)
   const end=new Date(Date.now()+duration*3600000).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})
   const price=duration*zone.value
   $('#price').innerHTML=row('wallet','Итого до '+end,fmt(price)+' сум')
   return {end,duration,price,zone:zone.selectedOptions[0].text.split(' ·')[0],until:Date.now()+duration*3600000}
 }
 zone.onchange=estimate;estimate()
 $('#hours').onclick=e=>{
   if(!e.target.closest('button'))return
   all('#hours button').forEach(b=>b.classList.toggle('active',b===e.target.closest('button')))
   estimate()
 }
 $('[data-act=startpark]').onclick=()=>{
   car.park=estimate();car.parking+=car.park.price
   car.transactions.unshift(['Парковка · '+car.park.zone,car.park.price])
   persist();refresh();parking()
 }
}
function log(){
 show('Сервисная книжка',kpi(car.km,'км пробега')+'<div class="list">'+row('wrench','Следующее ТО','15 000 км','Осталось '+fmt(next())+' км')+row('circle-check','Замена масла','10 000 км','Выполнено')+row('circle-check','Фильтр салона','5 000 км','Заменён')+'</div>'+action('maint','Записаться на ТО',null,'primary')+note)
}
const shops={
 wash:['Мойка','Детейлинг-центр','Комплексная мойка','120 000 сум','45 минут','droplets'],
 tyres:['Шиномонтаж','Шинный центр','Балансировка колёс','210 000 сум','40 минут','disc-3'],
 maint:['Обслуживание','Сервисный центр','Диагностика двигателя','485 000 сум','90 минут','wrench']
}
function shop(key){
 const [title,loc,op,cost,time,ic]=shops[key]
 if(mode==='services'){
   main.classList.add('serviceDetail')
   scene.travel(key==='tyres'?1:0)
 }
 const booking=car.events.find(ev=>ev.key===key)
 show(title,(key==='wash'?'<div class="forecast">'+ico('cloud-sun')+'<div><strong>Индекс мойки · 92 из 100</strong><small>Ташкент · 3 дня без осадков</small></div></div>':'')+(key==='maint'?kpi(next(),'км до ТО')+'<p>Пробег '+fmt(car.km)+' км. Следующее ТО по плану на 15 000 км.</p>':'')+'<div class="list">'+row(ic,op,cost,loc)+row('clock-3','Продолжительность',time)+'</div>'+(booking?'<div class="success">'+ico('calendar-check')+'Запись на '+booking.day+' · '+booking.slot+'</div>'+action('cancel-'+key,'Отменить запись',null,'secondary'):'<p>Свободное время на завтра</p><div class="slots">'+['10:00','13:30','17:00'].map((t,i)=>action('slot',t,null,i?'':'active')).join('')+'</div>'+action('book-'+key,'Записаться',null,'primary'))+note)
}
function cars(){
 show('Мои авто','<div class="list">'+state.garage.map((v,i)=>row('car-front','Ferrari 458 Spider',state.selected===i?'В гараже':'',plate(v.plate),'car-'+i)).join('')+'</div>'+action('edit','Изменить номер','square-pen','secondary')+action('add','Добавить авто','plus','primary')+'<p class="lab">В демо доступна одна модель. Для каждого номера можно сохранить свой тюнинг.</p>')
}
function inputCar(add){
 show(add?'Добавить авто':'Номер автомобиля','<p>Ferrari 458 Spider</p><form id="enterPlate"><label>Госномер Узбекистана<input type="text" name="plate" maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="01 F 458 SP" required></label><button class="primary">'+(add?'Добавить и показать заезд':'Сохранить')+'</button><p class="lab">Для демо используйте вымышленный номер. Данные хранятся в этом браузере.</p></form>')
 const input=$('#enterPlate input')
 if(!add)input.value=plate(car.plate)
 input.oninput=()=>{input.setCustomValidity('');input.value=input.value.toUpperCase()}
 input.focus()
 $('#enterPlate').onsubmit=e=>{
  e.preventDefault()
  const x=input.value.toUpperCase().replaceAll(' ','')
  const invalid=!/^\d{2}[A-Z]\d{3}[A-Z]{2}$/.test(x)
  if(invalid||state.garage.some(c=>c.plate===x&&(add||c!==car))){
   input.setCustomValidity(invalid?'Введите номер в формате 01 F 458 SP':'Этот номер уже в гараже')
   input.reportValidity();return
  }
  if(add){
   car={plate:x,colors:[0,0,0],soc:52,km:12750,amount:382000,parking:92000,events:[],transactions:[],budget:1500000}
   state.selected=state.garage.push(car)-1
  }else car.plate=x
  persist();refresh();modal.close()
  if(add)intro(true)
 }
}
modal.addEventListener('click',e=>{
 if(importing)return
 const r=modal.getBoundingClientRect()
 if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
})
modal.addEventListener('close',()=>{if(modal.open)return;main.classList.remove('serviceDetail');if(mode==='services')scene.travel(0)})
function modelControls(){
 const meta=scene.model()
 $('[data-act=door]').disabled=!!meta&&!meta.doors
 $('[data-act=steer]').disabled=!!meta&&meta.wheels<4
 $('.console [data-act=tune]').title=meta?'Доступность зависит от материалов модели':''
}
function vehicleSheet(){
 const meta=scene.model()
 const spec=meta?
  '<p class="assetFile"></p><p class="lab">'+meta.triangles.toLocaleString('ru-RU')+' треугольников · Колёса '+meta.wheels+'/4 · Передние двери '+meta.doors+'/2</p>':
  '<p><a href="https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6" target="_blank" rel="noopener">Ferrari 458 Spider</a> · vicent091036 · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Для демо адаптированы геометрия, материалы и анимация</p>'
 show('3D-модель',spec+
  '<p class="lab">Для всех авто в этом демо. Выберите GLB или FBX с текстурами внутри файла. Анимация зависит от отдельных узлов колёс и дверей.</p>'+
  '<input type="file" hidden id="vehicleFile" accept=".glb,.fbx">'+
  '<p role="status" class="assetStatus" hidden></p>'+
  action('pickmodel',meta?'Заменить модель':'Выбрать файл',null,'primary')+
  (meta?action('flipmodel','Развернуть на 180°',null,'secondary')+action('clearmodel','Вернуть встроенную модель',null,'secondary'):'')+
  '<p class="lab">Файл хранится в этом браузере. Для импорта нужен WebGL 2. Используйте модель, на которую у вас есть права.</p>')
 if(meta)$('.assetFile').textContent=meta.name
 $('#vehicleFile').onchange=e=>{if(e.target.files.length)importModel(e.target.files[0])}
}
// ---------- digital key
const tyreBox=$('#tyres'),tyres=[['ПЛ',-.86,-1.32,'2,3'],['ПП',.86,-1.32,'2,3'],['ЗЛ',-.86,1.33,'2,2'],['ЗП',.86,1.33,'2,0']],at=new Vector3()
function key3(){
 setMode('key');keyPanel();scene.view(38,24,1)
 tyreBox.innerHTML=tyres.map(([n,,,p])=>'<span class="'+(p==='2,0'?'low':'')+'"><b>'+p+'</b> бар</span>').join('')
 tyreBox.hidden=!!scene.model()
 scene.watch(cam=>tyres.forEach(([,x,z],i)=>{at.set(x*1.12,.36,z).project(cam);tyreBox.children[i].style.transform='translate('+(at.x+1)/2*innerWidth+'px,'+(1-at.y)/2*innerHeight+'px) translate(-50%,-50%)'}))
}
function closeKey(){scene.watch(null);tyreBox.hidden=true;if(state.engine){state.engine=false;setLight(false)}}
function keyPanel(){
 const t=state.degree??21,b=(cmd,ic,name,sub,on)=>'<button data-act="'+cmd+'" aria-pressed="'+!!on+'">'+ico(ic)+'<b>'+name+'</b><small>'+sub+'</small></button>'
 panel.innerHTML='<div class="top"><h2>Цифровой ключ</h2>'+round('back','Закрыть','x')+'</div><div class="pads">'+b('lock',state.open?'lock-open':'lock',state.open?'Открыта':'Закрыта',state.open?'Нажмите, чтобы закрыть':'Нажмите, чтобы открыть',state.open)+b('engine','power',state.engine?'Работает':'Запуск',state.engine?'Заглушить':'Прогреть двигатель',state.engine)+b('climate','fan','Климат',state.climate?'Включён':'Выключен',state.climate)+b('find','map-pin','На карте','Tashkent City')+'</div>'+(state.climate?'<div class="degree">'+round('degree-down','Холоднее','minus')+'<b>'+t+'°</b>'+round('degree-up','Теплее','plus')+'</div>':'')+'<p class="tight">Заднее правое колесо чуть спущено, норма 2,2 бар.</p>'
}
let importing=false
async function importModel(input){
 if(importing)return
 const label=$('.assetStatus')
 label.hidden=false
 label.textContent='Подготовка модели…'
 const buttons=all('dialog button')
 buttons.forEach(e=>e.disabled=true)
 importing=true
 try{
  const saved=await scene.replaceVehicle(input)
  modelControls()
  if(input!=='flip'){car.colors=[0,0,0];persist()}
  intro(true)
  if(!saved)toast('Изменение доступно только в этом сеансе')
 }catch(e){label.textContent=e.message}
 finally{importing=false;buttons.forEach(e=>e.disabled=false)}
}
modal.addEventListener('cancel',e=>{if(importing)e.preventDefault()})

function command(cmd,b){
 const [key,param,more]=cmd.split('-')
 if(key!=='month'&&key!=='day'&&key!=='extra'&&modal.open&&['share','rent','find','fuelmap'].includes(key))modal.close()
 if(share.command(key,key==='month'&&more?'':param,b))return
 switch(key){
  case 'garage':share.leave();setMode('home');break
  case 'share':case 'rent':if(!share.busy()||!map.state.open)share.enter(key);break
  case 'find':if(mode==='key')closeKey();share.enter('share',{find:true});break
  case 'fuelmap':share.enter('share',{stations:true});break
  case 'night':setLight(!light);break
  case 'key':key3();break
  case 'lock':state.open=!state.open;sound.chirp(state.open?2:1);scene.blink(state.open?2:1);persist();keyPanel();break
  case 'engine':state.engine=!state.engine;if(state.engine)sound.engine();keyPanel();setLight(state.engine);break
  case 'climate':state.climate=!state.climate;keyPanel();break
  case 'degree':state.degree=Math.max(16,Math.min(28,(state.degree??21)+(param==='up'?1:-1)));keyPanel();break
  case 'sound':toast(sound.toggle()?'Звук включён':'Звук выключен');modal.close();break
  case 'pause':scene.pause();break
  case 'skip':scene.skip();break
  case 'again':intro(true);break
  case 'back':back();break
  case 'model':vehicleSheet();break
  case 'pickmodel':$('#vehicleFile').click();break
  case 'clearmodel':importModel(null);break
  case 'flipmodel':importModel('flip');break
  case 'more':
   show('Моё авто',row('rotate-ccw','Повторить заезд','','','again')+row('plus','Добавить авто','','','add')+row(sound.enabled()?'volume-2':'volume-x','Звук','','','sound')+row('car-front','3D-модель','',scene.model()?'Загружена с устройства':'Ferrari 458 Spider','model')+row('file-text','О демо','','','about'));break
  case 'full':if(mode!=='home')break;modal.close();setMode('full');scene.showcase();break
  case 'light':setLight(!light);b?.setAttribute('aria-pressed',light);break
  case 'spin':scene.spinAround();break
  case 'door':scene.door();break
  case 'steer':scene.steering();break
  case 'reset':scene.travel(0);setLight(false);break
  case 'left':case 'right':scene.turn(key==='left'?-40:40);break
  case 'tune':tune();break
  case 'tab':selectTab(+param);break
  case 'paint':
   editing[tab]=+param;updateSwatch();scene.finish(editing,tab);break
  case 'save':
   car.colors=[...editing];persist();back();toast('Тюнинг сохранён');break
  case 'services':
   if(mode!=='full')services();break
  case 'close':modal.close();break
  case 'energy':energy();break
  case 'stations':stations(param);break
  case 'charger':charger(+param);break
  case 'park':if(car.park?.until<Date.now())car.park=null;parking();break
  case 'leave':car.park=null;persist();show('Парковка',report('Парковка завершена')+action('cost','К расходам',null,'secondary'));break
  case 'history':show('Операции','<div class="list">'+[...car.transactions,['Топливо',382000],['ТО',385000],['Парковка',92000],['Мойка',100000]].map(([k,v])=>row('receipt-text',k,fmt(v)+' сум')).join('')+'</div>'+action('cost','К расходам',null,'secondary'));break
  case 'budget':
   show('Бюджет на месяц','<form id="limit"><label>Сумма, сум<input type="number" required min="1000" max="999999999" value="'+car.budget+'"></label><button class="primary">Сохранить</button></form>')
   $('#limit').onsubmit=e=>{e.preventDefault();car.budget=+$('#limit input').value;persist();costs()};break
  case 'log':log();break
  case 'bookings':show('Мои записи',(car.events.length?'<div class="list">'+car.events.map(({key,slot,day})=>row(shops[key][5],shops[key][0],slot,day||'Завтра',key)).join('')+'</div>':'<p>Пока нет записей</p>')+action('wash','Выбрать время мойки',null,'secondary')+note);break

  case 'cost':costs();break
  case 'wash':case 'tyres':case 'maint':shop(key);break
  case 'slot':all('.slots button').forEach(n=>n.classList.toggle('active',n===b));break
  case 'book':
   car.events.push({key:param,day:tomorrow(),slot:$('.slots .active').textContent});persist();shop(param);break
  case 'cancel':
   car.events=car.events.filter(ev=>ev.key!==param);persist();shop(param);break
  case 'ins':show('Страховка','<div class="list">'+row('shield-check','ОСАГО','Действует','Осталось 185 дней')+row('file-text','Автомобиль',plate(car.plate))+'</div>'+action('remind',car.reminder?'Отключить напоминание':'Напомнить за 7 дней','calendar-clock','primary')+'<p class="lab">В демо сохраняется только выбор в браузере. Уведомления не отправляются.</p>');break
  case 'remind':car.reminder=!car.reminder;persist();command('ins');break
  case 'fines':show('Штрафы',kpi(0,'сум')+'<p>Неоплаченных штрафов нет</p>'+row('car-front','Ferrari 458 Spider',plate(car.plate))+note);break
  case 'about':show('Моё авто','<p>Проведите пальцем по машине для вращения. Разведите два пальца для приближения. Нажмите на машину, чтобы осмотреть её целиком. Там можно открыть дверь со стороны камеры и повернуть руль.</p><p>'+(scene.model()?'Загруженная с устройства 3D-модель.':'<a href="https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6" target="_blank" rel="noopener">Ferrari 458 Spider</a> · vicent091036 · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Для демо адаптированы геометрия, материалы и анимация.')+'</p><h3>Машины каршеринга и аренды</h3><p>Tesla Model 3: Cyberbotics Webots, CC BY 4.0. Mercedes-Benz Sprinter: Cyberbotics Webots, Apache 2.0. Concept EV: Khronos Group, CC BY 4.0. Kia XCeed: <a href="https://sketchfab.com/3d-models/suv-car-a8cb5f05f13341af8b1cfc0958f88260" target="_blank" rel="noopener">Futurealiti</a>, CC BY 4.0. Модели упрощены и перекрашены.</p><h3>Карта</h3><p>© участники OpenStreetMap, Overture Maps Foundation (ODbL). Часть высот зданий и деревья достроены для вида. Маршрут не учитывает пробки.</p><p class="lab">Парк машин, цены, поездки и брони вымышлены. Оплата и бронирование не проводятся.</p>');break
  case 'car':
   if(param==null){cars();break}
   state.selected=+param;car=state.garage[state.selected];refresh();persist();modal.close()
   scene.home(car.colors);setLight(false);break
  case 'add':case 'edit':inputCar(key==='add');break
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]')
 if(b&&!b.disabled)command(b.dataset.act,b)
})
window.onkeydown=e=>{
 if(modal.open)return
 if(main.classList.contains('intro')){
   if(e.key==='Escape')scene.skip()
   if(e.code==='Space'&&document.activeElement===document.body){e.preventDefault();scene.pause()}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')scene.turn(e.key==='ArrowLeft'?-28:28)
   return
 }
 if(share.active()){if(e.key==='Escape')share.escape();else if(map.key(e))e.preventDefault();return}
 if(e.key==='Escape')back()
 if(['home','full'].includes(mode)){
  if(e.key==='ArrowLeft')command('left')
  if(e.key==='ArrowRight')command('right')
 }
}

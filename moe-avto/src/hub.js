// «Сервисы»: everything around a car. All prices, offers and records are made up for the prototype.
import * as scene from './drive.js'
import * as share from './share.js'
import * as sound from './sound.js'
import {models,picture} from './park.js'
import {Vector3} from 'three'
const $=s=>document.querySelector(s),page=$('#hub'),calls=$('#calls')
let ui,S,at=null
const sum=n=>ui.fmt(n)+' сум',mln=n=>(n/1e6).toLocaleString('ru-RU',{maximumFractionDigits:1})+' млн'
const act=(id,label,cls='primary',ic)=>ui.action('h-'+id,label,ic,cls)
const lab='<p class="lab">Демо. Данные вымышлены, деньги не списываются.</p>'
const G={road:'',care:'',docs:'',money:'',fun:'',dark:''}
const arc=p=>p+' 300'
const badge=(ic,g)=>'<i class="badge" style="--g:'+G[g]+'">'+ui.icon(ic)+'</i>'
const kpi=(n,l)=>'<div class="kpi">'+n+' <small>'+l+'</small></div>'
const stat=(l,v)=>'<div class="stat"><small>'+l+'</small><b>'+v+'</b></div>'
const two=(...a)=>'<div class="split2">'+a.join('')+'</div>'
const list=h=>'<div class="list">'+h+'</div>',good=t=>'<div class="success">'+ui.ico('circle-check')+t+'</div>'
const chips=(id,items,now)=>'<div class="chips" role="group">'+items.map(([k,n])=>'<button data-act="h-'+id+'-'+k+'" class="'+(k==now?'active':'')+'" aria-pressed="'+(k==now)+'">'+n+'</button>').join('')+'</div>'
const slider=(id,label,min,max,step,v,out)=>'<div class="field"><div><span>'+label+'</span><b id="o-'+id+'">'+out(v)+'</b></div><input type="range" id="'+id+'" aria-label="'+label+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" style="--p:'+((v-min)/(max-min)*100)+'%"></div>'
const wire=(map,fn)=>{for(const [id,out] of Object.entries(map)){const n=$('#'+id);n.oninput=()=>{n.style.setProperty('--p',(n.value-n.min)/(n.max-n.min)*100+'%');$('#o-'+id).textContent=out(+n.value);fn()}}fn()}
const val=id=>+$('#'+id).value
const spend=(name,amount,kind)=>{const c=ui.car();c.transactions.unshift([name,amount]);c.other=(c.other??0)+amount;S.cash=(S.cash??0)+Math.round(amount*.01);ui.persist();ui.refresh()}
const book=(key,title,ic,when)=>{const c=ui.car();c.events=c.events.filter(e=>e.key!==key);c.events.push({key,title,ic,day:when?.day??ui.tomorrow(),slot:when?.slot??'11:00',at:Date.now()});ui.persist()}
const seeded=n=>()=>(n=(n*16807)%2147483647)/2147483647
const plural=(n,a,b,c)=>n+' '+(n%10===1&&n%100!==11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c)
// A decorative code, it holds no data.
const code=()=>{const r=seeded(77);let s='';for(let y=0;y<21;y++)for(let x=0;x<21;x++){const f=(a,b)=>x>=a&&x<a+7&&y>=b&&y<b+7,c=f(0,0)?[0,0]:f(14,0)?[14,0]:f(0,14)?[0,14]:null;let on=r()>.52;if(c){const u=x-c[0],v=y-c[1];on=u===0||v===0||u===6||v===6||u>1&&u<5&&v>1&&v<5}if(on)s+='M'+x+' '+y+'h1v1h-1z'}return '<span class="code"><svg viewBox="0 0 21 21"><path d="'+s+'" fill="#10141b"/></svg></span>'}

const shelf={sos:'help',sober:'road',diag:'help',mech:'help',crash:'help'}
const about={find:'Показать на карте',stations:'Цены и очередь рядом',charge:'Батарея и станции',park:'Оплатить стоянку',wash:'Записаться на время',sos:'Эвакуатор, колесо, аккумулятор, топливо',sober:'Довезёт вас на вашей машине',tour:'Топливо и время до города',pool:'Найти попутчика',cams:'Где стоят на карте',
 diag:'Проверить машину по узлам',mech:'Подскажет причину по симптомам',maint:'Запись в сервис',tyres:'Шиномонтаж и хранение',parts:'Подобрано для вашей машины',film:'Примерить цвет на машине',tint:'Примерить на стёклах',log:'Что и когда делали',sub:'Мойка и ТО за одну цену в месяц',
 docs:'Права, техпаспорт, полис',fines:'Проверить и оплатить',cover:'ОСАГО и КАСКО',crash:'Схема и извещение по шагам',plates:'Аукцион красивых номеров',check:'Подготовиться и записаться',trust:'Выдать ключ близкому',exam:'Пройти пробный билет',
 market:'Новые и с пробегом',sell:'Узнать цену за минуту',loan:'Рассчитать платёж',vin:'История перед покупкой',customs:'Рассчитать ввоз из-за рубежа',versus:'Две машины рядом',tco:'Сколько стоит в месяц',cost:'Траты за месяц',bonus:'Накоплено за покупки',
 style:'Оценка и советы',test:'Прокатиться по Ташкенту в 3D',race:'Проверить реакцию',rev:'Послушать разные моторы',place:'Графит, горы, пустыня, студия',award:'За что вы их получили',plan:'Записи и напоминания'}
const svc=[
 // id, group, name, icon, words for the search
 ['find','road','Где машина','map-pin','карта найти припаркована'],['stations','road','Заправки','fuel','азс бензин топливо'],['charge','road','Зарядка','plug-zap','электро станция ток'],
 ['park','road','Парковка','circle-parking','стоянка'],['wash','road','Мойка','droplets','чистая помыть'],['sos','road','Помощь на дороге','life-buoy','эвакуатор колесо прикурить аккумулятор сломалась бензин кончился'],
 ['sober','road','Трезвый водитель','user-check','алкоголь выпил довезти'],['tour','road','Путешествие','mountain','поездка самарканд бухара чимган маршрут'],['pool','road','Попутчики','users-round','довезти место поездка'],['cams','road','Камеры и радары','cctv','скорость штраф карта'],
 ['diag','care','3D-диагностика','activity','ошибка датчик проверка obd'],['mech','care','ИИ-механик','stethoscope','звук стук дым вибрация сломалось причина'],['maint','care','Сервис и ТО','wrench','масло обслуживание'],['tyres','care','Шины','disc-3','шиномонтаж колеса зимние хранение'],
 ['parts','care','Запчасти','package','магазин фильтр масло щётки аккумулятор'],['film','care','Оклейка','spray-can','плёнка винил цвет матовый'],['tint','care','Тонировка','blinds','стекла плёнка разрешение'],['log','care','Сервисная книжка','notebook-text','история'],['sub','care','Абонемент','ticket','подписка мойка то'],
 ['docs','docs','Документы','id-card','права техпаспорт'],['fines','docs','Штрафы','scan-line','нарушение оплатить камера'],['cover','docs','Страхование','shield-check','осаго каско полис'],['crash','docs','ДТП-помощник','triangle-alert','авария европротокол схема'],
 ['plates','docs','Номера','gavel','аукцион красивый номер'],['check','docs','Техосмотр','list-checks','проверка'],['trust','docs','Доступ семье','key-round','доверенность поделиться ключ'],['exam','docs','Экзамен ПДД','graduation-cap','тест правила вопросы'],
 ['market','money','Купить авто','shopping-bag','рынок объявления новая машина'],['sell','money','Продать авто','hand-coins','оценка цена выкуп'],['loan','money','Автокредит','badge-percent','рассрочка платёж лизинг'],['vin','money','Проверка VIN','scan-search','история пробег дтп'],
 ['customs','money','Растаможка','ship','импорт пошлина ввоз'],['versus','money','Сравнить','scale','что лучше машины'],['tco','money','Цена владения','chart-column','сколько стоит содержать'],['cost','money','Расходы','receipt-text','траты бюджет история'],['bonus','money','Кешбэк','coins','бонусы баллы'],
 ['style','fun','Стиль вождения','gauge','рейтинг оценка ускорение'],['test','fun','Тест-драйв','flag-triangle-right','покататься город попробовать'],['race','fun','Старт со светофора','timer','реакция игра гонка'],['rev','fun','Звук мотора','music','рёв газ тахометр'],['place','fun','Фон для машины','image','горы пустыня студия'],['award','fun','Награды','trophy','достижения'],['plan','fun','Календарь авто','bell','напоминания']
].map(([id,g,name,ic,words])=>({id,g:shelf[id]??g,name,ic,words,d:about[id]}))
// Six sections by what the owner came to do. The first line of each says what is inside.
const groups={road:['В дороге','Заправка, парковка, мойка, камеры','navigation'],help:['Поломка или ДТП','Эвакуатор, диагностика, схема ДТП','life-buoy'],docs:['Штрафы и документы','Оплата, страховка, техосмотр, номера','file-text'],care:['Ремонт и уход','ТО, шины, запчасти, плёнка, тонировка','wrench'],money:['Купить, продать, кредит','Оценка, автокредит, проверка VIN, расходы','wallet'],fun:['Ещё','Тест-драйв, стиль вождения, фон, награды','layout-grid']}
const wishes=[['fines','Оплатить штраф'],['sos','Вызвать эвакуатор'],['maint','Записаться на ТО'],['cover','Оформить КАСКО'],['sell','Продать машину'],['loan','Взять автокредит']]
const fines=()=>S.fines??=[{id:1,n:'Превышение скорости на 14 км/ч',p:'Малая кольцевая, камера 118',d:'19 декабря, 08:42',c:187500,v:'74 при 60 км/ч'},{id:2,n:'Остановка под знаком',p:'Улица Шота Руставели',d:'11 декабря, 18:05',c:112500,v:'Фото инспектора'}]
const sub=id=>{
 const c=ui.car()
 return {fines:()=>fines().length?null:'нет',park:()=>c.park?.until>Date.now()?'до '+c.park.end:'',cost:()=>'',bonus:()=>ui.fmt(S.cash??12400),cover:()=>'185 дней',maint:()=>'через '+ui.fmt(ui.next())+' км',film:()=>c.wrap?'стоит':'',trust:()=>S.keys?.length?plural(S.keys.length,'ключ','ключа','ключей'):''}[id]?.()??''
}
const line=(cmd,ic,name,text,mark='',cls='svc')=>'<button class="'+cls+'" data-act="'+cmd+'"><i>'+ui.icon(ic)+'</i><span>'+name+'<small>'+text+'</small></span>'+(mark?'<em>'+mark+'</em>':'')+ui.icon('chevron-right')+'</button>'
const tile=s=>line('svc-'+s.id,s.ic,s.name,s.d,s.id==='fines'&&fines().length?fines().length+' новых':sub(s.id))
let shelfOpen=''
// g: a section to open, '' for the first page, nothing to redraw what is shown
export function pageHtml(g){
 const crew=share.crewInfo();if(g!=null){shelfOpen=g;page.scrollTop=0}
 if(shelfOpen){
  page.innerHTML='<button class="crumb" data-act="h-cat">'+ui.icon('chevron-right')+'Все сервисы</button><h1>'+groups[shelfOpen][0]+'</h1><div id="all" class="index">'+svc.filter(s=>s.g===shelfOpen).map(tile).join('')+'</div>';return
 }
 page.innerHTML='<h1>Сервисы</h1><label class="find">'+ui.icon('search')+'<input type="search" placeholder="Штраф, эвакуатор, кредит" aria-label="Поиск по сервисам" autocomplete="off" enterkeyhint="search"></label><div id="found"></div><div id="all">'+
  (crew?line('h-crew','truck',crew.title,'Смотреть на карте'):'')+
  '<h2>Часто ищут</h2><div class="wrap">'+wishes.map(([id,n])=>'<button data-act="svc-'+id+'">'+n+'</button>').join('')+'</div><h2>Все разделы</h2><div class="index">'+
  Object.entries(groups).map(([k,[n,t,ic]])=>line('h-cat-'+k,ic,n,t,k==='docs'&&fines().length?plural(fines().length,'штраф','штрафа','штрафов'):'','sect')).join('')+'</div></div>'
 page.querySelector('input').oninput=e=>{
  const q=e.target.value.trim().toLowerCase(),box=$('#found'),stem=w=>w.length>4?w.slice(0,-2):w
  $('#all').hidden=!!q;if(!q){box.innerHTML='';return}
  const w=q.split(/\s+/).map(stem),hit=svc.map(s=>({s,k:w.filter(x=>(s.name+' '+s.words+' '+s.d).toLowerCase().includes(x)).length})).filter(x=>x.k).sort((a,b)=>b.k-a.k)
  box.innerHTML=hit.length?'<h2>Найдено</h2><div class="index">'+hit.map(x=>tile(x.s)).join('')+'</div>':'<p class="none">Ничего не нашлось. Попробуйте «эвакуатор», «штраф» или «кредит».</p>'
 }
}
export function install(ctx){ui=ctx;S=ctx.state}
// what is worth a look today
export function today(){
 const c=ui.car(),f=fines(),card=(cmd,l,v,ic)=>'<button class="card" data-act="'+cmd+'">'+ui.icon(ic)+'<span>'+l+'</span><b>'+v+ui.icon('chevron-right')+'</b></button>'
 return (c.park?.until>Date.now()?card('park','Парковка активна','до '+c.park.end,'circle-parking'):'')+(f.length?card('svc-fines','Оплатить '+plural(f.length,'штраф','штрафа','штрафов'),sum(f.reduce((a,x)=>a+x.c,0)*.7),'scan-line'):'')+card('maint','Записаться на ТО','через '+ui.fmt(ui.next())+' км','wrench')+card('cost','Расходы за месяц',mln(ui.total())+' сум','chart-column')+card('svc-style','Стиль вождения','86 из 100','gauge')
}

// ---------- labels on the car
function callouts(items){
 const v=new Vector3();calls.hidden=!items;if(!items){scene.watch(null);calls.innerHTML='';return}
 calls.innerHTML=items.map(q=>'<span class="'+(q.s??'')+'">'+q.t+'</span>').join('')
 // labels that would cover each other move apart
 scene.watch(cam=>{const l=items.map((q,i)=>{v.set(...q.p).project(cam);const n=calls.children[i],w=n.offsetWidth/2+8;return {n,w,x:Math.max(w,Math.min(innerWidth-w,(v.x+1)/2*innerWidth)),y:(1-v.y)/2*innerHeight}}).sort((a,b)=>a.y-b.y)
  l.forEach((a,i)=>{for(let k=0;k<i;k++){const b=l[k];if(Math.abs(a.x-b.x)<a.w+b.w-8&&a.y-b.y<38)a.y=b.y+38}a.n.style.transform='translate('+a.x+'px,'+a.y+'px) translate(-50%,-50%)'})})
}
let leave=null
const studio=(title,body,off)=>{leave=off;ui.lab(title,body)}
export function closeLab(){const f=leave;leave=null;callouts(null);f?.()}

// ---------- the services
const tours=[['Чимган',85,'Горы, канатная дорога','mountain',1.6],['Чарвак',95,'Вода и пляжи','droplets',1.8],['Самарканд',300,'Регистан, 4 часа','landmark',4.2],['Фергана',320,'Перевал Камчик','trees',5],['Бухара',570,'Старый город','castle',7.4],['Хива',990,'Ичан-Кала','castle',13]]
const parts=[['Масло 5W-30, 4 л',420000,'droplets'],['Салонный фильтр',95000,'fan'],['Щётки стеклоочистителя',130000,'cloud-rain'],['Тормозные колодки',540000,'disc-3'],['Аккумулятор 60 А·ч',1150000,'battery-charging'],['Видеорегистратор',890000,'camera']]
const lots=[['01777AAA',48e6],['01001BYD',36e6],['10888ASD',21e6],['01707UZB',14e6]]
const quiz=[
 ['На перекрёстке равнозначных дорог вы едете прямо. Справа приближается машина. Кто проедет первым?',['Вы','Машина справа','Кто быстрее'],1,'Работает правило «помеха справа».'],
 ['Горит жёлтый после зелёного. Что делать?',['Ускориться','Остановиться, если это не требует резкого торможения','Сигналить'],1,'Жёлтый запрещает движение, кроме случаев, когда остановиться можно только экстренно.'],
 ['Где нельзя разворачиваться?',['На пешеходном переходе','На широкой улице','Во дворе'],0,'На переходах, в тоннелях, на мостах и рядом с ними разворот запрещён.'],
 ['Сзади машина с включёнными синими маячками и сиреной. Ваши действия?',['Ехать дальше','Уступить дорогу','Прибавить скорость'],1,'Спецмашине с маячками и сиреной нужно уступить дорогу.'],
 ['Как меняется тормозной путь, если скорость выросла вдвое?',['Вдвое','Примерно вчетверо','Не меняется'],1,'Путь торможения растёт как квадрат скорости.'],
 ['Можно ли обгонять на пешеходном переходе, где есть люди?',['Да','Нет','Только справа'],1,'Обгон на переходе при наличии пешеходов запрещён.'],
 ['На круге с приоритетом вы въезжаете на перекрёсток. Кому уступить?',['Тем, кто уже на круге','Никому','Тем, кто сзади'],0,'Приоритет у машин, которые уже едут по кругу.'],
 ['Машину занесло на скользкой дороге. Что делать с рулём?',['Повернуть в сторону заноса','Держать прямо','Повернуть от заноса'],0,'Руль поворачивают в сторону заноса, без резкого торможения.']]
const clinic={
 start:['Что случилось?',[['Посторонний звук','noise','ear'],['Горит лампа','light','circle-alert'],['Вибрация','shake','activity'],['Не заводится','dead','power'],['Запах или дым','smoke','flame']]],
 noise:['Когда слышно?',[['При торможении','=brake'],['На кочках','=susp'],['При повороте руля','=cv'],['На ходу, растёт со скоростью','=bearing']]],
 light:['Какая лампа?',[['Двигатель, жёлтая','=check'],['Масло, красная','=oil'],['Аккумулятор','=alt'],['Давление в шинах','=tpms']]],
 shake:['Когда трясёт?',[['На скорости выше 80','=balance'],['При торможении','=rotor'],['На холостых','=check']]],
 dead:['Что происходит?',[['Щелчки, лампы тускнеют','=batt'],['Крутит, но не схватывает','=check'],['Тишина','=batt']]],
 smoke:['Какой?',[['Белый пар, сладкий запах','=cool'],['Сизый дым','=oilburn'],['Запах горелого после горы','=rotor']]],
 _:{brake:['Износ тормозных колодок',88,540000,'Можно ехать до сервиса, но не откладывайте.'],susp:['Стойки стабилизатора',74,360000,'Ехать можно, избегайте ям.'],cv:['Шарнир привода',71,980000,'Избегайте резкого разгона с вывернутым рулём.'],bearing:['Ступичный подшипник',79,620000,'Запишитесь на этой неделе.'],check:['Свеча или катушка зажигания',66,450000,'Нужна диагностика, не давите на газ.'],oil:['Низкое давление масла',91,300000,'Остановитесь и заглушите двигатель.','stop'],alt:['Генератор или ремень',77,870000,'Хватит на 20–40 км, выключите лишнее.'],tpms:['Давление в заднем правом колесе',95,0,'Подкачайте до 2,3 бар.'],balance:['Балансировка колёс',90,210000,'Не опасно, но изнашивает подвеску.'],rotor:['Перегретые тормозные диски',72,780000,'Дайте тормозам остыть 20 минут.'],batt:['Разряжен аккумулятор',86,1150000,'Можно вызвать помощь и прикурить.','sos'],cool:['Утечка охлаждающей жидкости',83,540000,'Остановитесь, не открывайте крышку горячей.','stop'],oilburn:['Расход масла через кольца',61,3400000,'Проверьте уровень масла и запишитесь.']}
}
const cheap={xceed:285e6,model3:520e6,sprinter:610e6,concept:1450e6,song:359e6,ferrari:3100e6}
let filmPick={color:'#174a86',film:'gloss'}
const vinyl=['#174a86','#0d5c63','#1f7a4d','#6b8e23','#c7a13a','#e2711d','#c1121f','#8e1c4a','#5a2a83','#8fa3b8','#b8bdc4','#eceeee','#c9b79c','#5b4636','#2b3038','#090a0c']
const run={
 // --- road
 tour(k,n){
  at??={};if(k!=null)at.tour=+k;at.tour??=2;const [name,km,what,,h]=tours[at.tour],p=at.people??=2,use=ui.SPEC.use
  ui.show('Путешествие',chips('tour',tours.map((t,i)=>[i,t[0]]),at.tour)+kpi(ui.fmt(km),'км. '+what)+'<svg class="chart" viewBox="0 0 330 74"><path d="M12 52C70 6 110 70 170 34S270 14 318 30" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 5"/>'+[[12,52,'Ташкент','start'],[170,34,'обед','middle'],[318,30,name,'end']].map(([x,y,t,a])=>'<circle cx="'+x+'" cy="'+y+'" r="5" fill="var(--sheet)" stroke="var(--champagne)" stroke-width="2"/><text x="'+x+'" y="'+(y+24)+'" text-anchor="'+a+'">'+t+'</text>').join('')+'</svg>'+slider('ppl','Едем вместе',1,5,1,p,v=>plural(v,'человек','человека','человек'))+list('<div id="tourbill"></div>')+act('tourgo','Составить чек-лист','primary','list-checks')+lab)
  wire({ppl:v=>plural(v,'человек','человека','человек')},()=>{const v=at.people=val('ppl'),l=km*use/100*2,c=l*12900;$('#tourbill').innerHTML=ui.row('clock-3','В пути',Math.floor(h)+' ч '+Math.round(h%1*60)+' мин','Примерно, без пробок')+ui.row('fuel','Топливо туда и обратно',sum(c),Math.round(l)+' л')+ui.row('users','На каждого',sum(c/v))+ui.row('gauge','Хватит бака',ui.range()>km?'да':'заправка в пути')})
 },
 tourgo(k){
  const t=['Давление в шинах','Запаска и домкрат','Аптечка и огнетушитель','Документы и ОСАГО','Вода, зарядка, перекус'];S.trail??=[];if(k!=null)S.trail=S.trail.includes(+k)?S.trail.filter(x=>x!==+k):[...S.trail,+k];ui.persist()
  ui.show('Перед дорогой','<div class="steps">'+t.map((_,i)=>'<i class="'+(i<S.trail.length?'on':'')+'"></i>').join('')+'</div><div class="pick">'+t.map((x,i)=>'<button data-act="h-tourgo-'+i+'" class="'+(S.trail.includes(i)?'right':'')+'">'+ui.ico(S.trail.includes(i)?'circle-check':'circle-dot')+x+'</button>').join('')+'</div>'+(S.trail.length===t.length?good('Можно ехать'):'')+ui.action('svc-tour','К маршруту',null,'secondary'))
 },
 charge(k){
  ui.show('Зарядка','<p>Song Pro ездит на бензине и на токе. Полная батарея даёт около 71 км без бензина.</p><div class="dial"><svg viewBox="0 0 210 130"><path d="M20 118A85 85 0 0 1 190 118" fill="none" stroke="var(--rule)" stroke-width="3" pathLength="100"/><path id="arc" d="M20 118A85 85 0 0 1 190 118" pathLength="100" fill="none" stroke="var(--champagne)" stroke-width="3" stroke-dasharray="0 300"/></svg><b id="pc">0 %</b><small id="pk">12,9 кВт·ч</small></div>'+list(ui.row('plug-zap','Мощность','6,6 кВт')+ui.row('clock-3','До полной','<span id="pt"></span>')+ui.row('wallet','Стоимость','<span id="pm"></span>'))+act('chargego','<span id="cgo">Начать зарядку</span>','primary','zap')+ui.action('layer-charge','Станции на карте','map-pin','secondary')+lab);paintCharge()
 },
 chargego(){const c=ui.car();if(at?.charging){clearInterval(at.charging);at.charging=null;c.bat=Math.round(c.bat);ui.persist();ui.refresh();paintCharge();return}if(c.bat>=100){ui.toast('Батарея полная');return}at={...at,from:c.bat};sound.chirp(1);at.charging=setInterval(()=>{c.bat=Math.min(100,c.bat+1);if(!$('#arc')||c.bat>=100){clearInterval(at.charging);at.charging=null;const kw=(c.bat-at.from)*.129;if(kw>0)spend('Зарядка, '+kw.toFixed(1).replace('.',',')+' кВт·ч',Math.round(kw*1800/100)*100);if($('#arc')){sound.done();ui.toast('Зарядка завершена')}ui.persist();ui.refresh()}paintCharge()},90);paintCharge()},
 sos(){ui.show('Помощь на дороге','<p>Выберите, что случилось. Бригада поедет к машине, вы увидите её на карте.</p><div class="pick">'+[['tow','truck','Эвакуатор','от 350 000 сум'],['tyre','disc-3','Пробито колесо','от 120 000 сум'],['jump','battery-charging','Сел аккумулятор','от 90 000 сум'],['fuel','fuel','Кончилось топливо','10 литров, 169 000 сум'],['open','key-round','Ключ внутри','от 150 000 сум']].map(([k,ic,n,p])=>'<button data-act="h-send-'+k+'">'+badge(ic,'road')+'<span>'+n+'<small>'+p+'</small></span></button>').join('')+'</div>'+lab)},
 send(k){
  const d={tow:['Эвакуатор едет',350000,[69.2375,41.3239],'Машину погрузят и отвезут в сервис'],tyre:['Шиномонтаж едет',120000,[69.2697,41.3158],'Мастер поменяет колесо за 15 минут'],jump:['Помощь едет',90000,[69.2496,41.2972],'Мастер запустит двигатель'],fuel:['Топливо едет',169000,[69.2712,41.3105],'10 литров АИ-95'],open:['Мастер едет',150000,[69.2622,41.2968],'Откроет без повреждений'],driver:['Водитель едет',180000,[69.2662,41.3208],'Довезёт вас на вашей машине'],shop:['Курьер едет',0,[69.2790,41.3143],'Привезёт запчасти'],wash:['Мойка едет',140000,[69.2532,41.3230],'Помоет машину там, где она стоит']}[k]
  ui.closeModal();share.dispatch({title:d[0],cost:d[1],from:d[2],text:d[3],model:k==='driver'?'xceed':'sprinter',paint:k==='driver'?'#e9eae8':'#eeeeea',paid:()=>d[1]&&spend(d[0].replace(' едет',''),d[1])})
 },
 sober(){ui.show('Трезвый водитель','<div class="lot">'+badge('user-check','road')+'<div><b>Водитель рядом</b><small>Приедет за 6–10 минут, повезёт на вашей машине</small></div></div>'+list(ui.row('map-pin','Откуда','Tashkent City')+ui.row('wallet','По городу','180 000 сум')+ui.row('shield-check','Поездка застрахована','да'))+act('send-driver','Вызвать водителя','primary','phone')+lab)},
 pool(k){
  const r=[['Самарканд','завтра, 08:00','Камила','4,9',2,85000],['Фергана','завтра, 09:30','Тимур','4,8',1,95000],['Чимган','суббота, 07:00','Нодира','5,0',3,40000],['Бухара','воскресенье, 06:00','Аббос','4,7',2,150000]];S.seats??=[]
  if(k!=null){S.seats=S.seats.includes(+k)?S.seats.filter(x=>x!==+k):[...S.seats,+k];ui.persist()}
  ui.show('Попутчики',r.map(([to,w,n,s,f,p],i)=>'<div class="lot">'+badge('user-round','road')+'<div><b>'+to+'</b><small>'+w+'. '+n+', '+s+' ★, '+plural(f-(S.seats.includes(i)?1:0),'место','места','мест')+'</small></div><button class="chipbtn" data-act="h-pool-'+i+'">'+(S.seats.includes(i)?'Отменить':ui.fmt(p))+'</button></div>').join('')+lab)
 },
 // --- care
 diag(){
  const L=[{p:[0,1.05,-1.75],t:'Двигатель 92 °C'},{p:[0,.45,.2],t:'Батарея, здоровье 97 %'},{p:[-.95,.42,-1.38],t:'Колодки 6 мм'},{p:[-.95,.42,1.38],t:'Шина 2,0 бар',s:'low'},{p:[.2,1.62,-.2],t:'Климат в норме'}]
  studio('3D-диагностика','<div id="scan"><p class="tight">Проверяем 42 блока</p><div class="meter"><b style="width:2%"></b></div></div>',()=>clearInterval(at?.scan))
  scene.view(52,17,.92);callouts(L);let n=0
  at={scan:setInterval(()=>{n++;const m=$('#scan .meter b');if(!m){clearInterval(at.scan);return}m.style.width=n*4+'%';const k=Math.floor(n/5);for(let i=0;i<k;i++)calls.children[i]?.classList.add('on');if(n===13)scene.view(128,17,.92)
   if(n>=25){clearInterval(at.scan);sound.done();scene.view(52,17,.92);$('#scan').innerHTML=two(stat('Состояние','94 из 100'),stat('Замечаний','1'))+list(ui.row('disc-3','Заднее колесо, 2,0 бар','норма 2,3','Подкачайте на ближайшей АЗС','stations')+ui.row('battery-charging','Батарея 12,9 кВт·ч','97 %')+ui.row('droplets','Масло','62 % ресурса'))+ui.action('svc-mech','Спросить ИИ-механика','stethoscope','secondary')}
  },110)}
 },
 mech(k='start'){
  if(k[0]==='='){const [n,p,c,t,x]=clinic._[k.slice(1)]
   ui.show('ИИ-механик','<div class="lot">'+badge(x==='stop'?'octagon-alert':'stethoscope',x==='stop'?'fun':'care')+'<div><b>'+n+'</b><small>Вероятность '+p+' %</small></div></div><div class="meter"><b style="width:'+p+'%"></b></div><p>'+t+'</p>'+list(ui.row('wallet','Ремонт',c?'≈ '+sum(c):'бесплатно'))+(x?ui.action('svc-sos','Вызвать помощь','life-buoy','primary'):ui.action('maint','Записаться в сервис','wrench','primary'))+ui.action('svc-mech','Начать заново',null,'secondary')+'<p class="lab">Подсказка работает по готовым сценариям и не заменяет осмотр.</p>');return}
  const [q,a]=clinic[k];ui.show('ИИ-механик','<div class="steps"><i class="on"></i><i class="'+(k==='start'?'':'on')+'"></i><i></i></div><p>'+q+'</p><div class="pick">'+a.map(([n,to,ic])=>'<button data-act="h-mech-'+to+'">'+(ic?badge(ic,'care'):'')+n+'</button>').join('')+'</div>')
 },
 parts(k){
  S.cart??={};if(k!=null)S.cart[k]=((S.cart[k]??0)+1)%4;const total=parts.reduce((a,p,i)=>a+p[1]*(S.cart[i]??0),0)
  ui.show('Запчасти','<p>Подобрано для '+ui.SPEC.name+'</p>'+parts.map(([n,p,ic],i)=>'<div class="lot">'+badge(ic,'care')+'<div><b>'+n+'</b><small>'+sum(p)+'</small></div><button class="chipbtn" data-act="h-parts-'+i+'">'+(S.cart[i]?S.cart[i]+' шт.':'Добавить')+'</button></div>').join('')+(total?act('buyparts','Заказать за '+sum(total),'primary','truck'):'')+lab)
 },
 buyparts(){const total=parts.reduce((a,p,i)=>a+p[1]*(S.cart[i]??0),0);spend('Запчасти',total);S.cart={};run.send('shop')},
 film(k,v){
  const c=ui.car();if(k==null)filmPick={...(c.wrap??{color:'#0d5c63',film:'satin'})};if(k==='c')filmPick.color=vinyl[+v];if(k==='f')filmPick.film=v
  scene.film(filmPick,c.tint);const body=chips('film-f',[['gloss','Глянец'],['satin','Сатин'],['matte','Мат'],['pearl','Перламутр'],['chrome','Хром']],filmPick.film)+'<div class="dots3">'+vinyl.map((h,i)=>'<button data-act="h-film-c-'+i+'" style="--color:'+h+'" class="'+(h===filmPick.color?'active':'')+'" aria-label="Цвет '+(i+1)+'"></button>').join('')+'</div>'+act('filmok','Оклеить за '+sum({gloss:9e6,satin:11e6,matte:12e6,pearl:15e6,chrome:22e6}[filmPick.film]))+(c.wrap?act('filmoff','Снять плёнку','secondary'):'')
  if(k==null){studio('Оклейка',body,()=>scene.film(ui.car().wrap,ui.car().tint));scene.view(46,8,1)}else ui.labBody(body)
 },
 filmok(){const c=ui.car();c.wrap={...filmPick};ui.persist();book('film','Оклейка','spray-can');ui.back();ui.toast('Запись на оклейку создана')},
 filmoff(){const c=ui.car();c.wrap=null;ui.persist();ui.back();ui.toast('Вернули заводской цвет')},
 tint(){
  const c=ui.car();studio('Тонировка',slider('vlt','Пропускает света',5,85,5,Math.round((1-(c.tint??.42))*100/5)*5,v=>v+' %')+'<p class="tight" id="law"></p>'+act('tintok','Сохранить','primary'),()=>scene.film(ui.car().wrap,ui.car().tint));scene.view(64,9,1.25)
  wire({vlt:v=>v+' %'},()=>{const v=val('vlt');at={tint:1-v/100};scene.film(c.wrap,at.tint);$('#law').textContent=v>=70?'Почти незаметно.':v>=35?'Видно, что внутри. Перед установкой уточните правила и разрешение.':'Очень темно. Обычно нужно отдельное разрешение.'})
 },
 tintok(){ui.car().tint=at.tint;ui.persist();ui.back();ui.toast('Тонировка сохранена')},
 sub(k){
  const p=[['Лёгкий',190000,'4 мойки, проверка давления'],['Город',390000,'8 моек, помощь на дороге'],['Всё включено',890000,'Мойка без лимита, ТО, шины, хранение']];if(k!=null){S.plan=S.plan===+k?null:+k;if(S.plan!=null)spend('Абонемент «'+p[k][0]+'»',p[k][1]);ui.persist()}
  ui.show('Абонемент',p.map(([n,c,t],i)=>'<button class="pass" style="--g:'+[G.care,G.road,G.fun][i]+';min-height:112px" data-act="h-sub-'+i+'"><h4>'+n+(S.plan===i?', подключён':'')+'</h4><dl><dt>'+t+'</dt><dd></dd><dt style="font-size:19px;opacity:1">'+sum(c)+' в месяц</dt></dl></button>').join('')+lab)
 },
 // --- documents
 docs(k){
  const c=ui.car(),d=[['Техпаспорт',G.docs,[['Машина','BYD Song Pro'],['Номер',ui.plate(c.plate)],['Год','2026'],['Цвет','синий']]],['Водительские права',G.road,[['Категории','B, C'],['Действуют до','14.05.2034'],['Стаж','9 лет']]],['Полис ОСАГО',G.care,[['Действует','ещё 185 дней'],['Водители','без ограничений']]]],open=+(k??0)
  ui.show('Документы',chips('docs',d.map((x,i)=>[i,x[0].split(' ')[0]]),open)+'<div class="pass hold" id="pass" style="--g:'+d[open][1]+'"><h4>'+d[open][0]+'</h4><dl>'+d[open][2].map(([a,b])=>'<dt>'+a+'</dt><dd>'+b+'</dd>').join('')+'</dl>'+code()+'</div><p class="lab">Образец для демо, не документ. Код не содержит данных.</p>'+ui.action('svc-trust','Поделиться доступом','share-2','secondary'))
  const n=$('#pass');n.onpointermove=e=>{const r=n.getBoundingClientRect(),x=(e.clientX-r.x)/r.width-.5,y=(e.clientY-r.y)/r.height-.5;n.style.transform='perspective(700px) rotateY('+x*14+'deg) rotateX('+-y*12+'deg)';n.style.setProperty('--turn',40+x*160+'deg')};n.onpointerleave=()=>n.style.transform=''
 },
 fines(){
  const f=fines();ui.show('Штрафы',f.length?kpi(ui.fmt(f.reduce((a,x)=>a+x.c,0)*.7),'сум со скидкой')+f.map(x=>'<div class="lot">'+badge(x.id===1?'cctv':'camera','fun')+'<div><b>'+x.n+'</b><small>'+x.p+', '+x.d+'</small></div></div>'+two(stat('Без скидки',ui.fmt(x.c)),stat('Сейчас',ui.fmt(x.c*.7)))+two(act('pay-'+x.id,'Оплатить'),act('argue-'+x.id,'Оспорить','secondary'))).join(''):good('Неоплаченных штрафов нет')+list(ui.row('car-front',ui.SPEC.name,ui.plate(ui.car().plate))),);$('dialog').insertAdjacentHTML('beforeend',lab)
 },
 pay(id){const x=fines().find(f=>f.id==id);if(!x)return;S.fines=S.fines.filter(f=>f!==x);spend('Штраф, '+x.n.toLowerCase(),x.c*.7);sound.done();run.fines();ui.toast('Штраф оплачен')},
 argue(id){const x=fines().find(f=>f.id==id);ui.show('Оспорить штраф','<p>'+x.n+', '+x.v+'</p><div class="pick">'+['За рулём был другой человек','Знака не было видно','Номер распознан неверно'].map((t,i)=>'<button data-act="h-argued-'+id+'">'+ui.ico('file-text')+t+'</button>').join('')+'</div>'+ui.action('svc-fines','Назад',null,'secondary'))},
 argued(id){const x=fines().find(f=>f.id==id);if(x)x.d='жалоба на рассмотрении';ui.persist();run.fines();ui.toast('Черновик жалобы сохранён')},
 cover(k){
  if(k)at={...at,cover:k};const t=at?.cover??'casco'
  ui.show('Страхование',chips('cover',[['casco','КАСКО'],['osago','ОСАГО']],t)+(t==='osago'?list(ui.row('shield-check','Полис','Действует','Осталось 185 дней'))+ui.action('remind',ui.car().reminder?'Отключить напоминание':'Напомнить за 7 дней','bell','secondary'):'<div id="coverkpi"></div>'+slider('worth','Цена машины',100,900,10,360,v=>v+' млн')+slider('yrs','Стаж',0,20,1,9,v=>plural(v,'год','года','лет'))+slider('own','Платите сами при ущербе',0,10,1,3,v=>v?v+' млн':'ничего')+act('covered','Оформить в демо','primary','shield-check'))+lab)
  if(t==='casco')wire({worth:v=>v+' млн',yrs:v=>plural(v,'год','года','лет'),own:v=>v?v+' млн':'ничего'},()=>{const c=val('worth')*1e6*.031*(1.45-Math.min(.5,val('yrs')*.05))*(1-val('own')*.045);at={...at,sum:Math.round(c/12/1000)*1000};$('#coverkpi').innerHTML=kpi(ui.fmt(at.sum),'сум в месяц')})
 },
 covered(){spend('КАСКО, первый платёж',at.sum);S.casco=true;ui.persist();ui.show('Полис готов','<div class="pass" style="--g:'+G.care+'"><h4>КАСКО</h4><dl><dt>Машина</dt><dd>'+ui.SPEC.name+'</dd><dt>Платёж</dt><dd>'+sum(at.sum)+' в месяц</dd></dl>'+code()+'</div>'+ui.action('close','Готово',null,'primary')+lab)},
 crash(k){
  const s=+(k??0);const n=['Безопасность','Схема','Повреждения','Извещение']
  const head='<div class="steps">'+n.map((_,i)=>'<i class="'+(i<=s?'on':'')+'"></i>').join('')+'</div>'
  if(s===0)ui.show('ДТП-помощник',head+'<div class="pick">'+[['triangle-alert','Включите аварийку и выставьте знак'],['users','Проверьте, нет ли пострадавших. Если есть, звоните 103'],['camera','Снимите машины с четырёх сторон, пока не сдвинули']].map(([ic,t])=>'<button data-act="h-tick">'+badge(ic,'fun')+t+'</button>').join('')+'</div>'+act('crash-1','Дальше: схема'))
  if(s===1){ui.show('Схема ДТП',head+'<p>Перетащите машины. Нажмите на машину, чтобы повернуть её.</p><svg class="scene" id="plan" viewBox="0 0 340 260"><rect width="340" height="260" fill="#8fae7c"/><path d="M0 85h340v90H0zM125 0h90v260h-90z" fill="#59606b"/><path d="M0 130h110M230 130h110M170 0v70M170 190v70" stroke="#fff" stroke-width="3" stroke-dasharray="14 10"/><path d="M118 85v90M222 85v90M125 78h90M125 182h90" stroke="#fff" stroke-width="4" stroke-dasharray="5 5"/>'+[['a','#1f6fd0','Вы'],['b','#e0393e','Он']].map(([i,c,t])=>'<g data-car="'+i+'" style="cursor:grab"><rect x="-17" y="-33" width="34" height="66" rx="9" fill="'+c+'" stroke="#fff" stroke-width="2"/><rect x="-12" y="-17" width="24" height="12" rx="3" fill="#0d1420"/><rect x="-12" y="14" width="24" height="8" rx="3" fill="#0d1420"/><text y="8" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">'+t+'</text></g>').join('')+'</svg>'+act('crash-2','Дальше: повреждения'))
   at??={};at.plan??={a:[148,205,0],b:[262,108,-90]};const v=$('#plan'),put=()=>v.querySelectorAll('[data-car]').forEach(g=>{const p=at.plan[g.dataset.car];g.setAttribute('transform','translate('+p[0]+' '+p[1]+') rotate('+p[2]+')')});put();let d=null
   v.onpointerdown=e=>{const g=e.target.closest('[data-car]');if(!g)return;d={p:at.plan[g.dataset.car],x:e.clientX,y:e.clientY,m:0};v.setPointerCapture(e.pointerId)};v.onpointermove=e=>{if(!d)return;const q=340/v.clientWidth,x=(e.clientX-d.x)*q,y=(e.clientY-d.y)*q;d.m+=Math.abs(x)+Math.abs(y);d.p[0]=Math.max(20,Math.min(320,d.p[0]+x));d.p[1]=Math.max(20,Math.min(240,d.p[1]+y));d.x=e.clientX;d.y=e.clientY;put()};v.onpointerup=v.onpointercancel=()=>{if(d&&d.m<6)d.p[2]+=45;d=null;put()}}
  if(s===2){at??={};at.hit??=[];ui.show('Повреждения',head+'<p>Отметьте места удара</p><svg class="scene" id="body" viewBox="0 0 340 190"><rect width="340" height="190" rx="22" fill="var(--well)"/><path d="M40 95c0-38 14-52 46-55l150-6c42 0 66 14 66 61s-24 61-66 61l-150-6c-32-3-46-17-46-55z" fill="#1f5fae" stroke="#fff" stroke-width="2"/><path d="M112 50c-10 26-10 64 0 90l24-6c-5-25-5-53 0-78zM232 54c7 26 7 56 0 82l26-6c6-22 6-48 0-70z" fill="#0d1420"/><path d="M140 47h86l-6 9h-76zM140 143h86l-6-9h-76z" fill="#0d1420"/></svg>'+act('crash-3','Дальше: извещение'))
   const v=$('#body'),put=()=>{v.querySelectorAll('.hit').forEach(n=>n.remove());at.hit.forEach(([x,y])=>v.insertAdjacentHTML('beforeend','<g class="hit" transform="translate('+x+' '+y+')"><circle r="15" fill="#ff335566"/><circle r="7" fill="#ff3355" stroke="#fff" stroke-width="2"/></g>'))};put();v.onclick=e=>{const r=v.getBoundingClientRect(),q=340/r.width,x=(e.clientX-r.x)*q,y=(e.clientY-r.y)*q,i=at.hit.findIndex(h=>Math.hypot(h[0]-x,h[1]-y)<18);i<0?at.hit.push([x,y]):at.hit.splice(i,1);put()}}
  if(s===3)ui.show('Извещение готово',head+list(ui.row('car-front','Ваша машина',ui.plate(ui.car().plate))+ui.row('map-pin','Место','Tashkent City')+ui.row('clock-3','Время',new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}))+ui.row('triangle-alert','Повреждений отмечено',at?.hit?.length??0))+ui.action('svc-sos','Вызвать эвакуатор','truck','primary')+ui.action('close','Сохранить черновик',null,'secondary')+'<p class="lab">Демо. Извещение никуда не отправляется.</p>')
 },
 plates(k){
  S.lots??=lots.map(l=>l[1]);at??={};if(k!=null)at.lot=+k;at.lot??=0;const p=lots[at.lot][0]
  const body=lots.map(([n],i)=>'<button class="lot" data-act="h-plates-'+i+'">'+ui.miniPlate(n)+'<div></div><b>'+mln(S.lots[i])+'</b></button>').join('')+act('bid','Поставить '+mln(S.lots[at.lot]*1.05)+' сум','primary','gavel')
  scene.plate(p);if(k==null){studio('Аукцион номеров',body,()=>{clearInterval(at?.rival);scene.plate(ui.car().plate)});scene.view(12,5,1.35);at.rival=setInterval(()=>{const i=Math.random()*lots.length|0;S.lots[i]=Math.round(S.lots[i]*1.02/1e5)*1e5;if($('#panel [data-act^=h-plates]'))run.plates(at.lot);else clearInterval(at.rival)},7000)}else ui.labBody(body)
 },
 bid(){S.lots[at.lot]=Math.round(S.lots[at.lot]*1.05/1e5)*1e5;ui.persist();sound.chirp(1);ui.toast('Ваша ставка лучшая');run.plates(at.lot)},
 check(k){
  const t=['Фары и поворотники','Тормоза','Протектор шин','Стёкла и щётки','Аптечка и огнетушитель','Выхлоп'];S.look??=[];if(k!=null){S.look=S.look.includes(+k)?S.look.filter(x=>x!==+k):[...S.look,+k];ui.persist()}
  ui.show('Техосмотр','<p>Проверьте сами, чтобы не ездить дважды.</p><div class="pick">'+t.map((x,i)=>'<button data-act="h-check-'+i+'" class="'+(S.look.includes(i)?'right':'')+'">'+ui.ico(S.look.includes(i)?'circle-check':'circle-dot')+x+'</button>').join('')+'</div>'+act('checked','Записаться на осмотр','primary','calendar-check')+lab)
 },
 checked(){book('check','Техосмотр','list-checks');run.plan()},
 trust(){
  S.keys??=[];ui.show('Доступ семье','<div class="pass" style="--g:'+G.dark+';min-height:150px"><h4>Ключ в телефоне</h4><dl><dt>Машина</dt><dd>'+ui.plate(ui.car().plate)+'</dd></dl>'+code()+'</div>'+S.keys.map((k,i)=>'<div class="lot">'+badge('key-round','docs')+'<div><b>'+k.n+'</b><small>до '+k.v+' км/ч, '+k.d+'</small></div><button class="chipbtn" data-act="h-untrust-'+i+'">Отозвать</button></div>').join('')+chips('who',[['Сын','Сын'],['Дочь','Дочь'],['Супруг(а)','Супруг(а)'],['Друг','Друг']],at?.who??'Сын')+slider('vmax','Скорость не выше',60,140,10,90,v=>v+' км/ч')+slider('days','Срок',1,30,1,3,v=>plural(v,'день','дня','дней'))+act('trusted','Выдать ключ','primary','share-2')+lab);wire({vmax:v=>v+' км/ч',days:v=>plural(v,'день','дня','дней')},()=>{})
 },
 who(k){at={...at,who:k};ui.pressed(k)},trusted(){S.keys.push({n:at?.who??'Сын',v:val('vmax'),d:plural(val('days'),'день','дня','дней')});ui.persist();sound.chirp(1);run.trust();ui.toast('Ключ выдан')},untrust(i){S.keys.splice(+i,1);ui.persist();run.trust()},
 exam(k){
  if(k==null)at={q:0,ok:0};if(k==='next'){at.q++;at.done=null}else if(k!=null&&at.done==null){at.done=+k;if(+k===quiz[at.q][2])at.ok++}
  if(at.q>=quiz.length){S.exam=Math.max(S.exam??0,at.ok);ui.persist();ui.show('Экзамен ПДД',kpi(at.ok+' из '+quiz.length,'верно')+(at.ok>=7?good('Сдано'):'<p>Нужно 7 верных ответов. Попробуйте ещё раз.</p>')+act('exam','Пройти снова')+'<p class="lab">Общие правила. Точные нормы сверяйте с ПДД вашей страны.</p>');return}
  const [q,a,r,why]=quiz[at.q],d=at.done;ui.show('Вопрос '+(at.q+1)+' из '+quiz.length,'<div class="steps">'+quiz.map((_,i)=>'<i class="'+(i<=at.q?'on':'')+'"></i>').join('')+'</div><p style="color:var(--ink);font-weight:560">'+q+'</p><div class="pick">'+a.map((t,i)=>'<button data-act="h-exam-'+i+'" class="'+(d==null?'':i===r?'right':i===d?'wrong':'')+'">'+t+'</button>').join('')+'</div>'+(d!=null?'<p>'+why+'</p>'+act('exam-next','Дальше'):''))
 },
 // --- money
 market(k,v){
  at??={};if(k==='f')at.f=v;const f=at.f??'all',l=Object.entries(models).filter(([,m])=>f==='all'||(f==='new'?!m.used:f==='eco'?m.fuel!=='petrol'||m.hybrid:m.used))
  ui.show('Купить авто',chips('market-f',[['all','Все'],['new','Новые'],['used','С пробегом'],['eco','Электро и гибрид']],f)+l.map(([id,m])=>'<button class="lot" data-act="h-buy-'+id+'"><img class="pic" src="'+picture(id,m.paints[0])+'" alt=""><div><b>'+m.name+'</b><small>'+(m.used?ui.fmt(m.used)+' км':'новая')+', '+m.power+'</small></div><b>'+mln(cheap[id])+'</b></button>').join('')+lab)
 },
 buy(id){const m=models[id];at={...at,buy:id};ui.show(m.name,'<img class="car-pic big" src="'+picture(id,m.paints[0])+'" alt="">'+kpi(mln(cheap[id]),'сум')+two(stat('Мощность',m.power),stat('Коробка',m.box))+list(ui.row('scan-search','Проверка истории','чисто')+ui.row('badge-percent','В кредит от',sum(pmt(cheap[id]*.7,24,60))))+two(act('drive-'+id,'Тест-драйв','primary'),act('loan-'+id,'Кредит','secondary'))+act('deal-'+id,'Забронировать','secondary')+lab)},
 deal(id){book('deal','Осмотр: '+models[id].name,'shopping-bag');run.plan();ui.toast('Машина ждёт вас завтра')},
 drive(id){ui.closeModal();share.testDrive(id)},
 loan(id){
  const m=id&&cheap[id]?cheap[id]/1e6:360;ui.show('Автокредит','<div id="loankpi"></div>'+slider('price','Цена',50,1500,5,m,v=>v+' млн')+slider('first','Первый взнос',0,80,5,30,v=>v+' %')+slider('term','Срок',12,84,6,60,v=>v+' мес.')+'<svg class="chart" id="debt" viewBox="0 0 330 112"></svg>'+list('<div id="loanbill"></div>')+act('loaned','Отправить заявку','primary','badge-percent')+'<p class="lab">Расчёт для демо по условной ставке 24 % годовых. Это не предложение банка.</p>')
  wire({price:v=>v+' млн',first:v=>v+' %',term:v=>v+' мес.'},()=>{const p=val('price')*1e6*(1-val('first')/100),n=val('term'),q=pmt(p,24,n),i=.02;$('#loankpi').innerHTML=kpi(ui.fmt(Math.round(q/1000)*1000),'сум в месяц');$('#loanbill').innerHTML=ui.row('wallet','Сумма кредита',mln(p)+' сум')+ui.row('chart-column','Переплата',mln(q*n-p)+' сум')
   let left=p,s='';const N=Math.round(n/6),w=330/N;for(let k=0;k<N;k++){let a=0,b=0;for(let j=0;j<6;j++){const x=left*i;b+=x;a+=q-x;left-=q-x}const h=a/(q*6)*78,g=b/(q*6)*78;s+='<rect x="'+(k*w+2)+'" y="'+(82-h)+'" width="'+(w-4)+'" height="'+h+'" rx="3" fill="var(--ink)"/><rect x="'+(k*w+2)+'" y="'+(82-h-g-1.5)+'" width="'+(w-4)+'" height="'+g+'" rx="3" fill="#5d6169"/>'}$('#debt').innerHTML=s+'<rect x="0" y="96" width="10" height="10" rx="3" fill="var(--ink)"/><text x="15" y="105">долг</text><rect x="62" y="96" width="10" height="10" rx="3" fill="#5d6169"/><text x="77" y="105">проценты</text><text x="330" y="105" text-anchor="end">по полугодиям</text>'})
 },
 loaned(){ui.show('Заявка отправлена',good('Предварительное решение: одобрено')+'<p>В настоящем приложении здесь появится ответ банка.</p>'+ui.action('svc-market','Выбрать машину','shopping-bag','primary')+ui.action('close','Готово',null,'secondary')+lab)},
 sell(k){
  if(k==='go'){at={...at,offers:[]};const o=[['Автосалон «Чиланзар»',.95],['Trade-in на новую BYD',1.02],['Частный покупатель, Мирзо-Улугбек',.98]];o.forEach(([n,q],i)=>setTimeout(()=>{if(!$('#offers'))return;$('#offers').insertAdjacentHTML('beforeend','<div class="lot">'+badge('hand-coins','money')+'<div><b>'+mln(at.worth*q)+' сум</b><small>'+n+'</small></div><button class="chipbtn" data-act="h-sold">Принять</button></div>');sound.chirp(1)},900+i*1300));ui.show('Предложения','<p>Собираем цены. Первые появятся сразу.</p><div id="offers"></div>'+lab);return}
  ui.show('Продать авто','<div id="sellkpi"></div><svg class="chart" id="worthline" viewBox="0 0 330 120"></svg>'+slider('km','Пробег',0,200,5,Math.round(ui.car().km/5000)*5,v=>v+' тыс. км')+slider('state','Состояние',1,5,1,4,v=>['','под ремонт','среднее','хорошее','отличное','как новая'][v])+act('sell-go','Получить предложения','primary','hand-coins')+lab)
  wire({km:v=>v+' тыс. км',state:v=>['','под ремонт','среднее','хорошее','отличное','как новая'][v]},()=>{const w=at={...at,worth:359e6*(1-val('km')*.0021)*(.72+val('state')*.055)};$('#sellkpi').innerHTML=kpi(mln(w.worth),'сум сегодня');const y=[0,1,2,3,4,5].map(i=>w.worth*Math.pow(.89,i)),Y=v=>14+(1-v/y[0])*140,X=i=>10+i*58;$('#worthline').innerHTML='<path d="M'+y.map((v,i)=>X(i)+' '+Y(v)).join('L')+'L'+X(5)+' 92L10 92Z" fill="#d3ba8e22"/><path d="M'+y.map((v,i)=>X(i)+' '+Y(v)).join('L')+'" fill="none" stroke="var(--champagne)" stroke-width="1.75" stroke-linejoin="round"/>'+y.map((v,i)=>'<circle cx="'+X(i)+'" cy="'+Y(v)+'" r="3" fill="var(--champagne)" stroke="var(--sheet)" stroke-width="2"/><text x="'+X(i)+'" y="112" text-anchor="'+(i?'middle':'start')+'">'+(2027+i)+'</text>').join('')+'<text x="'+(X(5)+6)+'" y="'+(Y(y[5])-10)+'" text-anchor="end">'+mln(y[5])+'</text>'})
 },
 sold(){ui.show('Сделка',good('Покупатель ждёт вас завтра в 14:00')+list(ui.row('shield-check','Деньги через счёт банка','после осмотра'))+ui.action('close','Готово',null,'primary')+lab)},
 vin(k){
  if(!k){ui.show('Проверка VIN','<form id="vinf"><label>VIN-номер<input name="v" maxlength="17" autocomplete="off" autocapitalize="characters" value="LGXCE4CB0P0123456"></label><button class="primary">Проверить</button></form><p class="lab">Номер уже подставлен для примера.</p>');$('#vinf').onsubmit=e=>{e.preventDefault();const v=e.target.v.value.trim();if(!/^[A-HJ-NPR-Z0-9]{17}$/i.test(v)){ui.toast('В VIN 17 знаков, без букв I, O и Q');return}run.vin('ok')};return}
  ui.show('Отчёт о машине',two(stat('Оценка','96 из 100'),stat('Владельцев','1'))+list([['circle-check','Угон и арест','не числится'],['circle-check','Залог в банке','нет'],['circle-check','ДТП','не найдено'],['circle-check','Пробег','без скачков']].map(([a,b,c])=>ui.row(a,b,c)).join(''))+'<svg class="chart" viewBox="0 0 330 96"><path d="M10 78L90 62 170 46 250 26 320 14" fill="none" stroke="var(--champagne)" stroke-width="1.75"/>'+[[10,78,0],[90,62,4],[170,46,7],[250,26,10],[320,14,13]].map(([x,y,t])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="var(--champagne)"/><text x="'+x+'" y="'+(y-9)+'" text-anchor="'+(x<20?'start':x>300?'end':'middle')+'">'+t+' тыс.</text>').join('')+'</svg>'+ui.action('svc-vin','Проверить другую',null,'secondary')+lab)
 },
 customs(){
  ui.show('Растаможка','<div id="cusk"></div>'+slider('usd','Цена за рубежом',5,80,1,22,v=>'$'+v+' 000')+slider('eng','Объём двигателя',0,50,1,15,v=>v?(v/10).toFixed(1).replace('.',',')+' л':'электро')+slider('age','Возраст',0,10,1,1,v=>v?plural(v,'год','года','лет'):'новая')+list('<div id="cusb"></div>')+'<p class="lab">Ставки условные, чтобы показать расчёт. Действующие ставки уточняйте на таможне.</p>')
  wire({usd:v=>'$'+v+' 000',eng:v=>v?(v/10).toFixed(1).replace('.',',')+' л':'электро',age:v=>v?plural(v,'год','года','лет'):'новая'},()=>{const p=val('usd')*1000,e=val('eng'),a=val('age'),d=e?p*.15+e*100*(.4+a*.12):0,x=(p+d)*.12,u=e?120+a*90:0,t=p+d+x+u;$('#cusk').innerHTML=kpi('$'+ui.fmt(t),'в Ташкенте');$('#cusb').innerHTML=ui.row('ship','Пошлина','$'+ui.fmt(d))+ui.row('receipt-text','НДС','$'+ui.fmt(x))+ui.row('leaf','Утилизационный сбор','$'+ui.fmt(u))})
 },
 versus(k,v){
  at??={};at.v??=['song','xceed'];if(k!=null)at.v[+k]=v;const [a,b]=at.v.map(i=>models[i]),pw=m=>parseInt(m.power),rows=[['Мощность, л.с.',pw(a),pw(b),1],['Цена, млн сум',cheap[at.v[0]]/1e6,cheap[at.v[1]]/1e6,0],['Мест',a.seats,b.seats,1],['Километр, сум',a.perkm,b.perkm,0]]
  ui.show('Сравнить',[0,1].map(i=>'<div class="reel thumbs" style="margin-bottom:8px">'+Object.entries(models).map(([id,m])=>'<button data-act="h-versus-'+i+'-'+id+'" class="'+(at.v[i]===id?'active':'')+'" aria-label="'+m.name+'"><img src="'+picture(id,m.paints[0])+'" alt=""></button>').join('')+'</div>').join('')+two('<b>'+a.name+'</b>','<b style="text-align:right">'+b.name+'</b>')+rows.map(([n,x,y,hi])=>{const m=Math.max(x,y),w=x===y?-1:(x>y)===!!hi?0:1;return '<div class="field"><div><b style="font-size:20px;'+(w===0?'color:var(--ok)':'')+'">'+ui.fmt(x)+'</b><span>'+n+'</span><b style="font-size:20px;'+(w===1?'color:var(--ok)':'')+'">'+ui.fmt(y)+'</b></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:5px"><div class="meter" style="direction:rtl"><b style="width:'+x/m*100+'%"></b></div><div class="meter"><b style="width:'+y/m*100+'%"></b></div></div></div>'}).join('')+lab)
  document.querySelectorAll('dialog .thumbs').forEach(t=>{const x=t.querySelector('.active');t.scrollLeft=x.offsetLeft-t.clientWidth/2+48})
 },
 tco(){
  ui.show('Цена владения','<div id="tk"></div><div class="bar" id="tb"></div>'+slider('ykm','Пробег в год',5,60,1,18,v=>v+' тыс. км')+slider('ev','Езжу на токе',0,90,10,40,v=>v+' %')+list('<div id="tl"></div>')+lab)
  wire({ykm:v=>v+' тыс. км',ev:v=>v+' %'},()=>{const k=val('ykm')*1000,e=val('ev')/100,f=k*(1-e)*ui.SPEC.use/100*12900,z=k*e*.17*900,r=[['fuel','Бензин',f,'#e3cda4'],['zap','Электричество',z,'#a58a5e'],['wrench','Сервис',k*130+900000,'#7b828c'],['shield-check','Страховка',4200000,'#b4bac2'],['trending-down','Потеря цены',359e6*.09,'#4d535c']],t=r.reduce((a,x)=>a+x[2],0);$('#tk').innerHTML=kpi(mln(t/12),'сум в месяц');$('#tb').innerHTML=r.map(x=>'<span style="width:'+x[2]/t*100+'%;background:'+x[3]+'"></span>').join('');$('#tl').innerHTML=r.map(x=>ui.row(x[0],x[1],mln(x[2])+' в год').replace('<i>','<i style="background:'+x[3]+'">')).join('')})
 },
 bonus(k){S.cash??=12400;if(k==='use'){if(S.cash<1000){ui.toast('Пока нечего списывать');return}S.cash=0;ui.persist();ui.refresh();sound.done()}ui.show('Кешбэк','<div class="pass" style="--g:'+G.money+'"><h4>ANORBANK Авто</h4><dl><dt style="font:660 44px/1 var(--num);opacity:1">'+ui.fmt(S.cash)+' сум</dt></dl></div>'+list(ui.row('fuel','Заправки','3 %')+ui.row('car','Каршеринг','2 %')+ui.row('wrench','Сервис и запчасти','1 %'))+act('bonus-use','Списать на топливо')+lab)},
 // --- fun
 style(){
  const w=[72,80,78,88,84,90,86],X=i=>12+i*51,Y=v=>100-(v-60)*2.3;ui.show('Стиль вождения','<div class="dial"><svg viewBox="0 0 210 130"><path d="M20 118A85 85 0 0 1 190 118" fill="none" stroke="var(--rule)" stroke-width="3" pathLength="100"/><path d="M20 118A85 85 0 0 1 190 118" pathLength="100" fill="none" stroke="var(--champagne)" stroke-width="3" stroke-dasharray="'+arc(86)+'"/></svg><b>86</b><small>спокойный водитель</small></div><svg class="chart" viewBox="0 0 330 124"><path d="M'+w.map((v,i)=>X(i)+' '+Y(v)).join('L')+'" fill="none" stroke="var(--champagne)" stroke-width="1.75" stroke-linejoin="round"/>'+w.map((v,i)=>'<circle cx="'+X(i)+'" cy="'+Y(v)+'" r="3" fill="var(--champagne)"/><text x="'+X(i)+'" y="'+(Y(v)-10)+'" text-anchor="middle">'+v+'</text><text x="'+X(i)+'" y="120" text-anchor="middle">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][i]+'</text>').join('')+'</svg>'+list(ui.row('gauge','Резкие разгоны','2 за неделю')+ui.row('octagon-alert','Резкие торможения','1 за неделю')+ui.row('phone','Телефон за рулём','ни разу')+ui.row('badge-percent','Скидка на КАСКО','8 %'))+lab)
 },
 test(){ui.show('Тест-драйв','<p>Выберите машину и прокатитесь по центру Ташкента.</p>'+Object.entries(models).filter(([k])=>k!=='ferrari').map(([id,m])=>'<button class="lot" data-act="h-drive-'+id+'"><img class="pic" src="'+picture(id,m.paints[0])+'" alt=""><div><b>'+m.name+'</b><small>'+m.power+', '+m.box.toLowerCase()+'</small></div>'+ui.icon('chevron-right')+'</button>').join(''))},
 race(k){
  const body=(t,l)=>'<div class="lights">'+[0,1,2,3].map(i=>'<i class="'+(l==='go'?'go':i<l?'red':'')+'"></i>').join('')+'</div><p class="tight" style="text-align:center">'+t+'</p>'
  if(k==null){at={};studio('Старт со светофора',body('Когда огни станут зелёными, жмите «Газ».'+(S.best?' Рекорд '+(S.best/1000).toFixed(3).replace('.',',')+' с.':''),0)+act('race-arm','Приготовиться'),()=>clearTimeout(at?.t));scene.view(74,7,1);return}
  if(k==='arm'){let n=0;at={state:'wait'};const step=()=>{n++;if(!$('.lights'))return;if(n<=4){ui.labBody(body('Ждите зелёный',n)+'<button class="primary hold" data-act="h-race-gas">Газ</button>');sound.beep(440);at.t=setTimeout(step,n===4?700+Math.random()*1900:620)}else{at.state='go';at.zero=performance.now();ui.labBody(body('Жмите!','go')+'<button class="primary hold" data-act="h-race-gas">Газ</button>');sound.beep(880)}};step();return}
  if(k==='gas'){clearTimeout(at.t);const ms=performance.now()-at.zero;if(at.state!=='go'){at.state='';ui.labBody(body('Фальстарт. Рано нажали.',4)+act('race-arm','Ещё раз'));return}at.state='';S.best=Math.min(S.best??1e9,ms);ui.persist();sound.engine(true);scene.launch();ui.labBody(body('Реакция '+(ms/1000).toFixed(3).replace('.',',')+' с. '+(ms<250?'Как у гонщика!':ms<400?'Отлично.':'Можно быстрее.')+' Рекорд '+(S.best/1000).toFixed(3).replace('.',',')+' с.','go')+act('race-arm','Ещё раз'))}
 },
 rev(k){
  if(k!=null){at.car=k}else at={car:'ferrari',rpm:.12}
  const top={ferrari:9000,song:6200,xceed:6500}[at.car],body=chips('rev',[['ferrari','Ferrari V8'],['song','BYD 1.5'],['xceed','Kia 1.6']],at.car)+'<div class="dial"><svg viewBox="0 0 210 130"><path d="M20 118A85 85 0 0 1 190 118" fill="none" stroke="var(--rule)" stroke-width="14" stroke-linecap="round"/><path d="M20 118A85 85 0 0 1 190 118" pathLength="100" fill="none" stroke="#ff3355" stroke-width="14" stroke-dasharray="0 82 18 200"/><path id="needle" d="M105 118L34 118" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><circle cx="105" cy="118" r="9" fill="var(--ink)"/></svg></div><p id="rpm" style="text-align:center;font:660 34px/1 var(--num);color:var(--ink)">900</p><button class="primary hold" id="gas">Держите газ</button>'
  if(k==null)studio('Звук мотора',body,()=>{at&&(at.stop=true);sound.idle(null)});else ui.labBody(body)
  sound.idle(at.car);const g=$('#gas'),me=at;me.on=false;g.onpointerdown=e=>{g.setPointerCapture(e.pointerId);me.on=true;sound.idle(me.car)};g.onpointerup=g.onpointercancel=()=>me.on=false;g.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){me.on=true;sound.idle(me.car)}};g.onkeyup=()=>me.on=false
  if(k==null){let t0=performance.now();const f=t=>{if(me.stop||!$('#needle'))return;const d=Math.min(.05,(t-t0)/1000);t0=t;me.rpm+=((me.on?1.02:.11)-me.rpm)*(1-Math.exp(-d*(me.on?1.9:2.6)));let r=me.rpm;if(r>.95)r=.93+.05*Math.random();const T={ferrari:9000,song:6200,xceed:6500}[me.car];sound.rpm(r);$('#needle').setAttribute('transform','rotate('+r*180+' 105 118)');$('#rpm').textContent=ui.fmt(Math.round(r*T/50)*50);requestAnimationFrame(f)};requestAnimationFrame(f)}
 },
 place(k){if(k){S.venue=k;ui.persist();scene.venue(k)}const now=S.venue??'soft',body='<div class="pick">'+[['soft','square','Графит'],['mountains','mountain','Горное озеро'],['desert','sun','Закат в пустыне'],['studio','aperture','Студия']].map(([id,ic,n])=>'<button data-act="h-place-'+id+'" class="'+(id===now?'right':'')+'">'+ui.ico(ic)+n+'</button>').join('')+'</div>'+ui.action('light','День и ночь','moon','secondary');if(!k){studio('Фон для машины',body);scene.view(46,6.8,.92)}else ui.labBody(body)},
 award(){const t=[['Первая поездка','car',S.trips.length>0],['Без штрафов','badge-check',!fines().length],['Знаток правил','graduation-cap',(S.exam??0)>=7],['Быстрая реакция','timer',(S.best??1e9)<350],['Свой стиль','spray-can',!!ui.car().wrap],['Путешественник','mountain',(S.trail?.length??0)===5]];ui.show('Награды',kpi(t.filter(x=>x[2]).length+' из '+t.length,'получено')+t.map(([n,ic,on])=>'<div class="lot" style="'+(on?'':'opacity:.5')+'">'+badge(ic,on?'money':'dark')+'<div><b>'+n+'</b><small>'+(on?'Получена':'Впереди')+'</small></div></div>').join(''))},
 plan(){const c=ui.car(),e=c.events;ui.show('Календарь авто',list(e.map(x=>ui.row(x.ic??'calendar-check',x.title??ui.shopName(x.key),x.slot,x.day)).join('')+ui.row('shield-check','ОСАГО заканчивается','через 185 дней')+ui.row('list-checks','Техосмотр','через 94 дня','','svc-check')+ui.row('wrench','ТО на 15 000 км',ui.fmt(ui.next())+' км','','maint')+ui.row('snowflake','Зимние шины','пора','Ниже +7 °C летние хуже держат дорогу','tyres')))},
 crew(){share.enter('share',{crew:true})}
}
const pmt=(p,rate,n)=>{const i=rate/1200;return p*i/(1-Math.pow(1+i,-n))}
function paintCharge(){const c=ui.car();c.bat??=78;const a=$('#arc');if(!a)return;a.setAttribute('stroke-dasharray',arc(c.bat));$('#pc').textContent=Math.round(c.bat)+' %';$('#pt').textContent=Math.round((100-c.bat)*1.25)+' мин';$('#pm').textContent=sum(Math.round((100-c.bat)*.129*1800/100)*100);$('#pk').textContent=Math.round(c.bat*.71)+' км на токе';$('#cgo').textContent=at?.charging?'Остановить':'Начать зарядку'}
// Services that live elsewhere in the app.
const there={find:'find',stations:'stations',park:'park',wash:'wash',cams:'layer-cams',maint:'maint',tyres:'tyres',log:'log',cost:'cost'}
export function open(id){if(there[id])return there[id];at=id==='sell'||id==='crash'?null:at?.charging?at:null;run[id]?.();return null}
export function command(raw,b){const [,id,...a]=raw.split('-');if(id==='tick'){b?.classList.toggle('right');return}if(id==='cat'){pageHtml(a[0]??'');return}if(run[id])run[id](...a)}
export const count=svc.length

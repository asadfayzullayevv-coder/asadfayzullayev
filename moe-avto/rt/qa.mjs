// Functional check of the running app: npm start, then node rt/qa.mjs
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {launch,url} from './browser.mjs'
const b=await launch(),errors=[]
async function open(query='?skip=1&quick=1',opts={}){
 const c=await b.newContext({viewport:{width:390,height:844},...opts}),t=await c.newPage()
 t.setDefaultTimeout(+(process.env.WAIT||60000))
 t.on('pageerror',e=>errors.push(String(e)))
 t.on('console',m=>m.type()==='error'&&errors.push(m.text()))
 await t.goto(url+query)
 t.tap=async(k,scope='')=>{if(scope==='#hub'&&k.startsWith('svc-'))await t.section(k);return t.locator(`${scope} [data-act="${k}"]:visible`).first().click()}
 t.section=async k=>{for(const g of ['','road','help','docs','care','money','fun']){if(await t.locator(`#hub .svc[data-act="${k}"]`).count())return;if(await t.locator('#hub .crumb').count())await t.locator('#hub .crumb').click();if(g)await t.locator(`#hub [data-act=h-cat-${g}]`).click()}}
 t.ready=()=>t.waitForFunction("!document.querySelector('.intro')")
 return t
}
const checks={
 async intro(){
  const t=await open('?quick=1')
  await t.waitForFunction("parseFloat(document.querySelector('.track').style.transform.slice(7))>.3")
  await t.tap('pause')
  assert.equal(await t.locator('[data-act=pause]').innerText(),'Продолжить')
  const at=await t.locator('.track').getAttribute('style');await t.waitForTimeout(500)
  assert.equal(await t.locator('.track').getAttribute('style'),at)
  await t.tap('pause');await t.tap('skip');await t.ready()
  assert(await t.locator('main.lit').count())
 },
 async fuel(){
  const t=await open();await t.ready()
  await t.tap('services');await t.tap('svc-stations','#hub');await t.tap('stations-price','dialog')
  assert.match(await t.locator('dialog .stationlist button').first().innerText(),/Tatneft/)
  await t.tap('charger-1','dialog');await t.locator('#soc').fill('10');await t.tap('charge','dialog')
  assert.match(await t.locator('dialog').innerText(),/51 л/)
  await t.tap('cost','dialog');await t.tap('history','dialog')
  assert.match(await t.locator('dialog').innerText(),/Заправка · Tatneft/)
  await t.tap('close','dialog');await t.tap('garage')
  assert.match(await t.locator('#stats').innerText(),/51 из 52 л/)
 },
 async booking(){
  const t=await open();await t.ready()
  await t.tap('services');await t.tap('svc-wash','#hub');await t.tap('book-wash','dialog')
  assert.match(await t.locator('dialog').innerText(),/Запись на/)
  await t.tap('close','dialog');await t.tap('svc-park','#hub');await t.tap('hours-2','dialog');await t.tap('startpark','dialog')
  assert.match(await t.locator('dialog').innerText(),/Парковка активна/)
  await t.tap('close','dialog');await t.tap('svc-plan','#hub')
  assert.match(await t.locator('dialog').innerText(),/10:00/)
 },
 async tuning(){
  const t=await open();await t.ready()
  await t.tap('tune');await t.tap('tab-2')
  assert.equal(await t.locator('main.lit').count(),0)
  await t.tap('paint-1');await t.tap('tab-0');await t.tap('paint-3');await t.tap('save')
  assert.equal(await t.locator('main.lit').count(),1)
  assert.deepEqual(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).garage[0].colors),[3,0,1])
  await t.tap('edit');await t.locator('#enterPlate input').fill('bad');await t.locator('#enterPlate button').click()
  assert(await t.locator('dialog[open]').count())
  await t.locator('#enterPlate input').fill('10 a 777 bc');await t.locator('#enterPlate button').click()
  assert.match((await t.locator('.plate').innerText()).replace(/\s+/g,' '),/10 A 777 BC/)
 },
 async inspect(){
  const t=await open('?skip=1&quick=1',{reducedMotion:'reduce'});await t.ready();await t.waitForTimeout(600)
  const size=await t.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);assert.equal(...size)
  await t.tap('full');await t.waitForTimeout(400)
  const a=await t.screenshot(),r=await t.locator('#surface').boundingBox()
  await t.mouse.move(r.x+190,r.y+300);await t.mouse.down();await t.mouse.move(r.x+290,r.y+280,{steps:5});await t.mouse.up();await t.waitForTimeout(900)
  assert(!a.equals(await t.screenshot()))
  for(const k of ['door','steer','light']){await t.tap(k,'.inspector');assert.equal(await t.locator(`.inspector [data-act=${k}]`).getAttribute('aria-pressed'),'true')}
  await t.tap('back','.inspector');assert.equal(await t.locator('main').getAttribute('data-mode'),'home')
 },
 async sharing(){
  const t=await open('?skip=1&quick=1&pace=1',{reducedMotion:'reduce'});await t.ready()
  await t.tap('share');await t.locator('.tile').first().waitFor()
  assert.match(await t.locator('#deck h2').innerText(),/22 машины/)
  await t.tap('kind-cargo');assert.equal(await t.locator('.tile').count(),3)
  await t.tap('kind-all');await t.tap('pickcar-0','#deck');await t.tap('rate-hour');await t.tap('reserve')
  assert.match(await t.locator('#left').innerText(),/^1[45]:/)
  await t.reload();await t.ready();await t.tap('share');await t.locator('#left').waitFor()
  await t.tap('inspect');for(const k of ['front','left','rear','right','cabin'])await t.tap('okay-'+k)
  await t.tap('place-7');await t.tap('go');await t.tap('wait');await t.tap('wait');await t.tap('tripview');await t.tap('speedup')
  await t.tap('endtrip');assert.match(await t.locator('.kpi').innerText(),/сум/)
  const s=await t.evaluate(()=>JSON.parse(localStorage.anorAuto2));assert.equal(s.trips.length,1);assert.equal(s.rides,s.trips[0].cost);assert([79000,109000,99000,219000].includes(s.rides),'hour tariff '+s.rides);assert(!s.ride)
  await t.tap('sharehome');await t.locator('.tile').first().waitFor();await t.tap('garage');assert.equal(await t.locator('main').getAttribute('data-mode'),'home')
 },
 async rental(){
  const t=await open('?skip=1&quick=1',{reducedMotion:'reduce'});await t.ready()
  await t.tap('rent');await t.tap('rentcar-ferrari');assert.match(await t.locator('.split').innerText(),/3 дня/)
  await t.tap('dates');await t.tap('month-1','dialog');const d=t.locator('.days button:not([disabled])')
  await d.getByText('10',{exact:true}).click();await d.getByText('20',{exact:true}).click();assert.match(await t.locator('#toast').innerText(),/занятые/)
  await d.getByText('20',{exact:true}).click();await t.tap('month-1','dialog');await t.tap('month--1','dialog');await d.getByText('21',{exact:true}).click();await d.getByText('14',{exact:true}).click()
  assert.match(await t.locator('dialog').innerText(),/7 дней, скидка 18 %/);await t.tap('datesok','dialog')
  await t.tap('offices');await t.tap('office-1','#deck');assert.match(await t.locator('#deck').innerText(),/Северный вокзал/)
  await t.tap('extras');await t.tap('extra-child','dialog');await t.tap('book2','dialog');assert.match(await t.locator('dialog').innerText(),/подтверждена/)
  await t.tap('close','dialog');await t.tap('rents');await t.tap('rentcard-0','dialog');await t.locator('dialog [data-act^=unrent]').click()
  assert.equal(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).rents.length),0)
 },
 async key(){
  const t=await open('?skip=1&quick=1',{reducedMotion:'reduce'});await t.ready()
  await t.tap('key');assert.equal(await t.locator('#tyres span').count(),4)
  await t.tap('lock','#panel');assert.match(await t.locator('#panel').innerText(),/Открыта/)
  await t.tap('engine');assert.equal(await t.locator('main.lit').count(),0)
  await t.tap('climate');await t.tap('degree-up');assert.match(await t.locator('.degree').innerText(),/22/)
  await t.tap('find');await t.locator('#deck h2').waitFor();assert.match(await t.locator('#deck').innerText(),/Tashkent City/);await t.tap('garage')
  await t.tap('stations');await t.tap('fuelmap','dialog');await t.tap('station-1','#deck')
 },
 async services(){
  const t=await open('?skip=1&quick=1',{reducedMotion:'reduce'});await t.ready();await t.tap('services')
  const ids=[];for(const g of ['road','help','docs','care','money','fun']){await t.tap('h-cat-'+g,'#hub');ids.push(...await t.locator('#hub .svc').evaluateAll(l=>l.map(n=>n.dataset.act)));await t.tap('h-cat','#hub')}assert.equal(new Set(ids).size,ids.length);assert(ids.length>=40,'tiles '+ids.length)
  const seen={},faults=[]
  for(const id of ids.filter(i=>!['svc-find','svc-cams'].includes(i))){
   await t.tap(id,'#hub');await t.waitForTimeout(60)
   const q=await t.evaluate(()=>{const d=document.querySelector('dialog[open]'),p=document.querySelector('main').dataset.mode==='lab'&&document.querySelector('#panel'),n=d||p;return n?{t:n.querySelector('h2').textContent,bad:/undefined|NaN|Infinity|\[object/.test(n.innerText)?n.innerText.slice(0,200):'',wide:Math.max(0,n.scrollWidth-n.clientWidth-1),lab:!!p&&!d}:null})
   if(!q){faults.push(id+' ничего не открыл');continue}if(q.bad)faults.push(id+': '+q.bad);if(q.wide)faults.push(id+' шире экрана на '+q.wide);seen[id]=q.t
   if(q.lab)await t.tap('back','#panel');else await t.tap('close','dialog')
  }
  assert.deepEqual(faults,[]);if(await t.locator('#hub .crumb').count())await t.tap('h-cat','#hub');await t.locator('#hub input').fill('эвакуатор');assert.equal(await t.locator('#found .svc').count(),1)
  return Object.keys(seen).length+' экранов'
 },
 async money(){
  const t=await open('?skip=1&quick=1',{reducedMotion:'reduce'});await t.ready()
  await t.tap('services');await t.tap('svc-fines','#hub');await t.tap('h-pay-1','dialog');await t.tap('h-pay-2','dialog');assert.match(await t.locator('dialog').innerText(),/штрафов нет/)
  await t.tap('close','dialog');assert.equal(await t.locator('#hub [data-act=svc-fines]').filter({hasText:'новых'}).count(),0)
  await t.tap('svc-loan','#hub');const a=await t.locator('#loankpi').innerText();await t.locator('#term').fill('24');assert.notEqual(a,await t.locator('#loankpi').innerText());await t.tap('close','dialog')
  await t.tap('svc-crash','#hub');await t.tap('h-crash-1','dialog');await t.waitForTimeout(700);const r=await t.locator('[data-car=b]').boundingBox(),was=await t.locator('[data-car=b]').getAttribute('transform')
  await t.mouse.move(r.x+r.width/2,r.y+r.height/2);await t.mouse.down();await t.mouse.move(r.x-40,r.y+30,{steps:4});await t.mouse.up();assert.notEqual(was,await t.locator('[data-car=b]').getAttribute('transform'))
  await t.tap('h-crash-2','dialog');await t.locator('#body').click();assert.equal(await t.locator('.hit').count(),1);await t.tap('h-crash-3','dialog');assert.match(await t.locator('dialog').innerText(),/отмечено\s*1/);await t.tap('close','dialog')
  await t.tap('svc-exam','#hub');for(const n of [1,1,0,1,1,1,0,0]){await t.tap('h-exam-'+n,'dialog');await t.tap('h-exam-next','dialog')}assert.match(await t.locator('dialog').innerText(),/8 из 8/);await t.tap('close','dialog')
  await t.tap('svc-trust','#hub');await t.tap('h-who-Дочь','dialog');await t.tap('h-trusted','dialog');assert.match(await t.locator('dialog').innerText(),/Дочь\s*до 90/);await t.tap('close','dialog')
  await t.tap('svc-mech','#hub');await t.tap('h-mech-noise','dialog');await t.tap('h-mech-=brake','dialog');assert.match(await t.locator('dialog').innerText(),/колодок/);await t.tap('close','dialog')
  await t.tap('garage');assert.doesNotMatch(await t.locator('#today').innerText(),/штраф/)
 },
 async studio(){
  const t=await open('?skip=1&quick=1',{reducedMotion:'reduce'});await t.ready();await t.tap('services')
  await t.tap('svc-film','#hub');await t.tap('h-film-f-matte','#panel');await t.tap('h-film-c-4','#panel');await t.tap('h-filmok','#panel')
  assert.equal(await t.locator('main').getAttribute('data-mode'),'services');assert.deepEqual(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).garage[0].wrap),{color:'#c7a13a',film:'matte'})
  await t.tap('svc-tint','#hub');await t.locator('#vlt').fill('10');await t.tap('h-tintok','#panel');assert.equal(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).garage[0].tint),.9)
  await t.tap('svc-race','#hub');await t.tap('h-race-arm','#panel');await t.tap('h-race-gas','#panel');assert.match(await t.locator('#panel').innerText(),/Фальстарт/)
  await t.tap('h-race-arm','#panel');await t.locator('.lights .go').first().waitFor();await t.tap('h-race-gas','#panel');assert.match(await t.locator('#panel').innerText(),/Реакция/);await t.tap('back','#panel')
  await t.tap('svc-place','#hub');for(const p of ['desert','studio','mountains'])await t.tap('h-place-'+p,'#panel');await t.tap('back','#panel')
  await t.tap('garage');await t.tap('car');await t.tap('add','dialog');await t.locator('#enterPlate input').fill('01a111aa');await t.locator('#enterPlate button').click();await t.waitForFunction("!document.querySelector('.intro')||(document.querySelector('[data-act=skip]').click(),false)")
  await t.tap('car');await t.tap('remove','dialog');assert.equal(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).garage.length),1)
 },
 async streets(){
  const t=await open('?skip=1&quick=1&pace=1',{reducedMotion:'reduce'});await t.ready();await t.tap('services')
  await t.tap('svc-sos','#hub');await t.tap('h-send-tyre','dialog');await t.locator('#crewt').waitFor();await t.tap('garage');await t.tap('services');assert.match(await t.locator('#hub').innerText(),/Шиномонтаж едет|Мастер на месте/)
  if(await t.locator('#hub .crumb').count())await t.tap('h-cat','#hub');await t.tap('h-crew','#hub');await t.tap('crewdone','#deck');await t.locator('.tile').first().waitFor();assert.equal(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).garage[0].other),120000)
  await t.tap('services');await t.tap('svc-test','#hub');await t.tap('h-drive-model3','dialog');await t.locator('#speed').waitFor();await t.tap('tripview');await t.tap('tripview');assert.equal(await t.locator('main').getAttribute('data-view'),'hood')
  await t.tap('speedup');await t.tap('h-drive-model3','#deck');await t.locator('#speed').waitFor();await t.reload();await t.ready();assert.equal(await t.evaluate(()=>JSON.parse(localStorage.anorAuto2).trips.length),0)
 },
 async offline(){
  const file=new URL('../../Ferrari-458.html',import.meta.url)
  if(!existsSync(file))return 'пропущено: нет Ferrari-458.html'
  const t=await (await b.newContext({viewport:{width:390,height:844}})).newPage()
  t.on('pageerror',e=>errors.push(String(e)));t.on('request',r=>/^https?:/.test(r.url())&&errors.push('request '+r.url()))
  await t.goto(file.href+'?skip=1',{timeout:60000});await t.waitForFunction("!document.querySelector('.intro')",null,{timeout:60000})
 }
}
let failed=0
const queue=Object.entries(checks).filter(([n])=>process.argv.length<3||process.argv.includes(n))
await Promise.all([0,1,2].map(async()=>{let n;while(n=queue.shift())try{console.log('OK  ',n[0],await n[1]()??'')}catch(e){failed++;console.log('FAIL',n[0],e.message.slice(0,500))}}))
console.log('Ошибки страницы:',errors.length?errors:'нет')
await b.close();process.exit(failed||errors.length?1:0)

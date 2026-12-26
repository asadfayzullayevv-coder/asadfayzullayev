// Frame-exact capture of the running app: node rt/reel.mjs out.mp4 [phone|wide]
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {launch,url} from './browser.mjs'
const [,,out='Ferrari-458.mp4',kind='phone']=process.argv
const fps=30,workers=3,phone=kind==='phone'
const script=phone
 ?{seconds:23.5,acts:{7.6:'full',15.9:'light',17.9:'back',18.0:'tune',19.1:'paint-3',20.6:'paint-1',22.1:'paint-0'}}
 :{seconds:17,acts:{6.8:'full',15.2:'light'}}
const total=Math.round(script.seconds*fps),acts=Object.fromEntries(Object.entries(script.acts).map(([t,a])=>[Math.round(t*fps),a]))
const dir=mkdtempSync(join(tmpdir(),'reel-'))
await Promise.all(Array.from({length:workers},async(_,w)=>{
 const b=await launch()
 const t=await b.newPage(phone?{viewport:{width:390,height:844},deviceScaleFactor:2}:{viewport:{width:1280,height:720},deviceScaleFactor:1.5})
 t.setDefaultTimeout(120000);t.on('pageerror',e=>console.log('ERR',String(e)))
 await t.addInitScript(()=>{
  let q=new Map,n=0;const seen=new WeakMap,P=WebGL2RenderingContext.prototype
  // every worker simulates the whole take but only draws its own frames
  for(const k of ['drawElements','drawArrays']){const f=P[k];P[k]=function(...a){if(!window.dry)f.apply(this,a)}}
  window.requestAnimationFrame=f=>(q.set(++n,f),n);window.cancelAnimationFrame=i=>q.delete(i);window.waiting=()=>q.size
  const styles=ms=>document.getAnimations().forEach(a=>{if(!seen.has(a)){seen.set(a,ms);a.pause()}a.currentTime=ms-seen.get(a)})
  window.tick=(ms,act)=>{
   if(act)[...document.querySelectorAll(`[data-act="${act}"]`)].find(e=>e.checkVisibility({visibilityProperty:true}))?.click()
   if(!window.dry)dispatchEvent(new Event('resize')) // an idle app must still redraw a frame we keep
   styles(ms);const run=[...q.values()];q.clear();run.forEach(f=>f(100+ms));styles(ms)
  }
 })
 await t.goto(url+'?quality=high');await t.waitForFunction('waiting()>0&&document.fonts.status==="loaded"',null,{polling:200});await t.waitForTimeout(1500)
 const shot=(m)=>m%workers===w
 for(let i=0;i<total;i++){
  await t.evaluate(([ms,act,dry])=>{window.dry=dry;tick(ms,act)},[i*1000/fps,acts[i],!shot(i)&&i>1])
  if(shot(i))await t.screenshot({path:join(dir,String(i).padStart(4,'0')+'.jpg'),type:'jpeg',quality:95})
 }
 await b.close()
}))
spawnSync('ffmpeg',['-loglevel','error','-y','-framerate',fps,'-i',join(dir,'%04d.jpg'),'-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',out].map(String),{stdio:'inherit'})
rmSync(dir,{recursive:true})

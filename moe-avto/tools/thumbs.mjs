// Cut-out pictures of the park, rendered by the app itself: npm run dev, then URL=... node tools/thumbs.mjs
import {launch} from '../rt/browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
const url=process.env.URL||'http://127.0.0.1:3002/',b=await launch()
const list=[['song','#174a86',.42],['song','#eceeee',.05],['song','#0b0d11',.35],['xceed','#1d4f8f',.35],['xceed','#e9eae8',.1],['xceed','#7d1218',.35],['model3','#e9eae8',.1],['model3','#17191d',.4],['model3','#8b1016',.35],['sprinter','#eeeeea',.0],['concept','#b9bec5',.55],['concept','#a3121a',.5],['ferrari']]
if(process.env.ONLY)list.splice(0,99,...list.filter(l=>l[0]===process.env.ONLY))
const save=[]
mkdirSync('src/pics',{recursive:true})
await Promise.all([0,1].map(async k=>{
 const p=await b.newPage({viewport:{width:960,height:540},reducedMotion:'reduce'});p.on('pageerror',e=>console.log(String(e)))
 await p.goto(url+'?skip=1&quality=high');await p.waitForFunction("!document.querySelector('.intro')",null,{timeout:25000})
 for(const [i,[id,paint,metal]] of list.entries()){
  if(i%2!==k)continue
  const shot=await p.evaluate(async([id,paint,metal])=>{
   const d=await import('/src/drive.js'),r=await d.ready(),T=await import('/node_modules/.vite/deps/three.js')
   document.querySelector('main').dataset.mode='full';d.venue('studio');await d.stand(id,{paint,metal,plate:'01A000AA'});d.home([0,0,0]);d.turn(-6)
   await new Promise(z=>setTimeout(z,900))
   const g=r.gl,view=r.guest()?.scene??r.owner,stage=view.children.find(o=>o.userData.stage),out=[]
   for(const c of ['#ffffff','#000000']){stage.visible=false;view.background=new T.Color(c);g.render(view,r.camera);out.push(await createImageBitmap(g.domElement))}
   view.background=null;stage.visible=true
   const W=out[0].width,H=out[0].height,c=new OffscreenCanvas(W,H),x=c.getContext('2d'),px=out.map(o=>(x.drawImage(o,0,0),x.getImageData(0,0,W,H))),A=px[0].data,B=px[1].data
   let x0=W,x1=0,y0=H,y1=0
   for(let i=0;i<A.length;i+=4){const a=Math.max(0,Math.min(255,255-(A[i+1]-B[i+1])));for(let k=0;k<3;k++)A[i+k]=a?Math.min(255,B[i+k]*255/a):0;A[i+3]=a;if(a>40){const q=i/4%W,y=i/4/W|0;x0=Math.min(x0,q);x1=Math.max(x1,q);y0=Math.min(y0,y);y1=Math.max(y1,y)}}
   x.putImageData(px[0],0,0)
   const w=x1-x0+1,h=y1-y0+1,k=440/w,o=new OffscreenCanvas(440,Math.round(h*k)),z=o.getContext('2d');z.imageSmoothingQuality='high';z.drawImage(c,x0,y0,w,h,0,0,o.width,o.height)
   const f=new Uint8Array(await (await o.convertToBlob({type:'image/webp',quality:.84})).arrayBuffer());return [...f]
  },[id,paint,metal])
  const n=`src/pics/${id}${paint?'-'+paint.slice(1):''}.webp`;save.push([n,Buffer.from(shot)]);console.log(n,shot.length>>10,'KB')
 }
}));await b.close();for(const [n,d] of save)writeFileSync(n,d)

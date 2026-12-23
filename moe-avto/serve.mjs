import {createServer} from 'node:http'
import {createReadStream,statSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('dist/',import.meta.url))
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.bin':'application/octet-stream','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4','.txt':'text/plain; charset=utf-8'}
createServer((req,res)=>{
 const reject=(code)=>{res.writeHead(code);res.end()}
 if(!['GET','HEAD'].includes(req.method))return reject(405)
 let path
 try{path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{return reject(400)}
 const file=resolve(dir,'.'+(path==='/'?'/index.html':path))
 const type=mime[extname(file)]
 if(!type||!file.startsWith(dir))return reject(404)
 const stats=statSync(file,{throwIfNoEntry:false})
 if(!stats?.isFile())return reject(404)
 const size=stats.size
 const headers={'Content-Type':type,'Accept-Ranges':'bytes','Cache-Control':file.endsWith('.html')?'no-cache':'private,max-age=3600','X-Content-Type-Options':'nosniff'}
 let start=0,end=size-1
 const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'')
 if(range){
  if(range[1]){
    start=Number(range[1])
    if(range[2])end=Math.min(end,Number(range[2]))
  }else start=Math.max(0,size-Number(range[2]))
  if(start>end){res.setHeader('Content-Range','bytes */'+size);return reject(416)}
  headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 }
 headers['Content-Length']=end-start+1
 res.writeHead(range?206:200,headers)
 if(req.method==='HEAD')return res.end()
 const stream=createReadStream(file,{start,end})
 stream.on('error',()=>res.destroy())
 res.on('close',()=>stream.destroy());stream.pipe(res)
}).listen(3000,'0.0.0.0',()=>console.log('ANOR Garage on port 3000'))

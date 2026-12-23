// Packs the small cars for the map: node tools/mini.mjs <dir with *.mini.json> public/fleet/mini.bin
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {mini} from './fleet.mjs'
const [,,dir,out]=process.argv,cars={}
for(const id of ['xceed','model3','sprinter','concept','song'])cars[id]=JSON.parse(readFileSync(`${dir}/${id}.mini.json`))
{
 let b=readFileSync('public/mesh/458.bin');if(b[0]===31)b=gunzipSync(b);b=b.buffer.slice(b.byteOffset,b.byteOffset+b.length)
 const parts=[],roles={body:'body',glass:'glass',tire:'tire',chrome:'chrome',lights_red:'lens',leds:'drl',wheel:'alloy'};let i=0
 const text=n=>new TextDecoder().decode(new Uint8Array(b,(i+=n)-n,n)).replace(/\0/g,'')
 while(i<b.byteLength){
  const id=text(24),group=text(12),[v,n]=new Uint32Array(b.slice(i,i+8));i+=8
  const p=Float32Array.from(new Int16Array(b,i,v*3),x=>x/14000);i+=v*6
  const N=Float32Array.from(new Int16Array(b,i,v*3),x=>x/32767);i+=v*6
  const I=Uint32Array.from(new Uint16Array(b,i,n));i+=n*2+v+v%2
  if(/^(leather|steering|carpet|grills|nuts|brake|caliper|centre|yellow|lights$|carbon)/.test(id))continue
  parts.push({role:roles[id]??(id.startsWith('rim')?'alloy':'black'),group:'main',at:[0,0,0],p,n:N,u:new Float32Array(v*2),i:I})
 }
 cars.ferrari=mini(parts,{id:'ferrari',size:[1.95,1.2,4.53]})
}
const head={},bufs=[];let off=0
const put=a=>{const b=Buffer.from(a.buffer);const pad=(4-b.length%4)%4,at=off;bufs.push(b,Buffer.alloc(pad));off+=b.length+pad;return at}
for(const [id,m] of Object.entries(cars))head[id]={size:m.size,v:m.K.length,i:m.I.length,P:put(Int16Array.from(m.P)),N:put(Int8Array.from(m.N)),K:put(Uint8Array.from(m.K)),I:put(Uint16Array.from(m.I))}
let j=Buffer.from(JSON.stringify(head));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)])
const n=Buffer.alloc(8);n.write('MINI');n.writeUInt32LE(j.length,4)
const z=gzipSync(Buffer.concat([n,j,...bufs]),{level:9});writeFileSync(out,z);console.log('KB',z.length>>10)

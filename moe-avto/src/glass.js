// Liquid glass: Chromium bends the picture at the rim of a pill, other browsers keep the plain frosted glass.
const can=!!navigator.userAgentData&&!matchMedia('(prefers-reduced-transparency: reduce)').matches&&!location.search.includes('quick=1')
let box,n=0
// Displacement map of a rounded rectangle: red moves along x, green along y, only near the rim.
function bend(w,h,r){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d'),d=g.createImageData(w,h),rim=Math.min(18,r)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const px=x+.5-w/2,py=y+.5-h/2,qx=Math.abs(px)-w/2+r,qy=Math.abs(py)-h/2+r,ox=Math.max(qx,0),oy=Math.max(qy,0),l=Math.hypot(ox,oy)
  const inside=r-l-Math.min(Math.max(qx,qy),0)*(qx<=0&&qy<=0?1:0),k=Math.max(0,1-Math.max(0,inside)/rim),f=k*k
  let nx=l?ox/l*Math.sign(px):0,ny=l?oy/l*Math.sign(py):0;if(!l){if(qx>qy)nx=Math.sign(px);else ny=Math.sign(py)}
  const i=(y*w+x)*4;d.data[i]=128-nx*f*127;d.data[i+1]=128-ny*f*127;d.data[i+3]=255
 }
 g.putImageData(d,0,0);return c.toDataURL()
}
function lens(el){
 const w=Math.round(el.offsetWidth),h=Math.round(el.offsetHeight);if(!w||!h||el._lens===w+'x'+h)return
 el._lens=w+'x'+h;const id=el._id??='lens'+n++,r=Math.min(parseFloat(getComputedStyle(el).borderRadius)||0,h/2,w/2)
 document.getElementById(id)?.remove()
 box.insertAdjacentHTML('beforeend','<filter id="'+id+'" x="0" y="0" width="'+w+'" height="'+h+'" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="'+bend(w,h,r)+'" width="'+w+'" height="'+h+'" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="46" xChannelSelector="R" yChannelSelector="G"/></filter>')
 el.style.backdropFilter='url(#'+id+') blur(5px) saturate(1.7)'
}
export function install(){
 if(!can)return
 box=document.createElementNS('http://www.w3.org/2000/svg','svg');box.style.cssText='position:absolute;width:0;height:0';document.body.append(box)
 const seen=new ResizeObserver(l=>l.forEach(e=>lens(e.target)))
 document.querySelectorAll('.lens').forEach(e=>seen.observe(e))
}

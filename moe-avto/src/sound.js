// Short synthesised cues, no samples.
let ctx,on=true
try{on=localStorage.getItem('moeAvtoSound')!=='off'}catch{}
export const enabled=()=>on
export function toggle(){on=!on;try{localStorage.setItem('moeAvtoSound',on?'on':'off')}catch{};if(on)chirp(1);return on}
const ready=()=>{if(!on||navigator.webdriver)return null;try{ctx??=new AudioContext();ctx.resume();return ctx}catch{return null}}
function tone(f,at,len,vol=.06,type='sine',to=f){const c=ready();if(!c)return;const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+at;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0004,t+len);o.connect(g).connect(c.destination);o.start(t);o.stop(t+len+.02)}
export function chirp(n=2){for(let i=0;i<n;i++)tone(1980,i*.14,.075,.05,'square',2050)}
export function done(){tone(523,0,.22,.06);tone(659,.11,.24,.06);tone(784,.22,.4,.06)}
export function horn(){tone(420,0,.32,.05,'sawtooth');tone(525,0,.32,.05,'sawtooth')}
export function engine(electric){
 const c=ready();if(!c)return
 if(electric){tone(220,0,.7,.05,'triangle',660);tone(330,.1,.7,.03,'sine',990);return}
 const t=c.currentTime,g=c.createGain(),f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(260,t);f.frequency.linearRampToValueAtTime(900,t+.75);f.frequency.exponentialRampToValueAtTime(240,t+2.2)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.12);g.gain.setValueAtTime(.05,t+.5);g.gain.linearRampToValueAtTime(.17,t+.72);g.gain.exponentialRampToValueAtTime(.0005,t+2.5);f.connect(g).connect(c.destination)
 for(const [m,v] of [[1,1],[1.5,.5],[2.02,.6],[3.01,.3]]){const o=c.createOscillator(),k=c.createGain();o.type='sawtooth';k.gain.value=v*.5;o.frequency.setValueAtTime(24*m,t);o.frequency.setValueAtTime(30*m,t+.5);o.frequency.exponentialRampToValueAtTime(118*m,t+.86);o.frequency.exponentialRampToValueAtTime(46*m,t+2);o.connect(k).connect(f);o.start(t);o.stop(t+2.6)}
}

export function beep(f){tone(f,0,.16,.05,'square')}
// A running engine for the rev pedal: harmonics of the firing order through one filter.
const motors={ferrari:{base:58,mult:9,h:[[.5,.35],[1,1],[1.5,.4],[2,.7],[3,.45],[4,.3]],cut:900,open:5200},song:{base:26,mult:6.4,h:[[1,1],[2,.55],[3,.2]],cut:380,open:1900},xceed:{base:28,mult:6.6,h:[[.5,.3],[1,1],[2,.6],[3,.3]],cut:420,open:2500}}
let motor=null
export function idle(kind){
 if(motor&&motor.kind===kind)return
 if(motor){const m=motor;motor=null;m.gain.gain.setTargetAtTime(0,m.c.currentTime,.06);setTimeout(()=>m.o.forEach(o=>o.stop()),400)}
 const c=kind&&ready();if(!c)return
 const k=motors[kind],gain=c.createGain(),f=c.createBiquadFilter(),o=[];f.type='lowpass';f.Q.value=1.4;gain.gain.value=0;gain.gain.setTargetAtTime(.05,c.currentTime,.2);f.connect(gain).connect(c.destination)
 for(const [m,v] of k.h){const x=c.createOscillator(),g=c.createGain();x.type='sawtooth';x.frequency.value=k.base*m;x.detune.value=(m*7)%5*3;g.gain.value=v*.5;x.connect(g).connect(f);x.start();o.push(x)}
 motor={kind,c,k,gain,f,o}
}
export function rpm(r){if(!motor)return;const {c,k,gain,f,o}=motor,t=c.currentTime;o.forEach((x,i)=>x.frequency.setTargetAtTime(k.base*k.h[i][0]*(1+r*(k.mult-1)),t,.02));f.frequency.setTargetAtTime(k.cut+(k.open-k.cut)*r*r,t,.03);gain.gain.setTargetAtTime(.04+.09*r,t,.04)}

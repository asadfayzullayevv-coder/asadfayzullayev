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

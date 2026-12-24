// An original house loop, synthesised with Web Audio. No samples, so nothing to license.
// mood 0 is pads only, 1 adds drums and bass, 2 is everything.
let ac,out,filt,side,noise,timer,step=0,next=0,mood=0,muted=false;
const CH=[[57,60,64,67],[53,57,60,64],[60,64,67,71],[55,59,62,65]],hz=m=>440*2**((m-69)/12),S=.4918/4;
export function boot(){if(ac)return;const A=window.AudioContext||window.webkitAudioContext;if(!A)return;try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}ac=new A();
 out=ac.createGain();out.gain.value=.55;const c=ac.createDynamicsCompressor();out.connect(c);c.connect(ac.destination);
 filt=ac.createBiquadFilter();filt.type='lowpass';filt.frequency.value=900;side=ac.createGain();filt.connect(side);side.connect(out);
 noise=ac.createBuffer(1,ac.sampleRate*.4,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 next=ac.currentTime+.08;timer=setInterval(tick,25)}
export const resume=()=>ac&&ac.resume();
export const suspend=()=>ac&&ac.suspend();
export const isMuted=()=>muted;
export function setMuted(v){muted=v;if(ac)out.gain.setTargetAtTime(v?0:.55,ac.currentTime,.03)}
const env=(t,a,d,to=out)=>{const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(a,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+d);g.connect(to);return g};
const osc=(type,f,t,d,g,det=0)=>{const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.detune.value=det;o.connect(g);o.start(t);o.stop(t+d+.05);return o};
function hiss(t,a,d,f,type='highpass'){const s=ac.createBufferSource();s.buffer=noise;const q=ac.createBiquadFilter();q.type=type;q.frequency.value=f;s.connect(q);q.connect(env(t,a,d));s.start(t);s.stop(t+d+.05)}
function playStep(s,t){const b=s%16,ch=CH[(s>>4)%4],m=mood;
 if(m&&b%4==0){const o=osc('sine',150,t,.32,env(t,.95,.32));o.frequency.exponentialRampToValueAtTime(44,t+.11)}
 if(b%4==0){side.gain.cancelScheduledValues(t);side.gain.setValueAtTime(m?.25:.8,t);side.gain.linearRampToValueAtTime(1,t+.3)}
 if(m&&b%4==2)hiss(t,.2,.09,8000);
 if(m>1&&b%2)hiss(t,.06,.03,9500);
 if(m>1&&(b==4||b==12))hiss(t,.42,.16,1700,'bandpass');
 if(m&&[2,3,6,10,11,14].includes(b)){const g=env(t,.4,.17);osc('triangle',hz(ch[0]-24+(b==11?12:0)),t,.17,g)}
 if(m>1&&[0,3,6,10,13].includes(b))ch.forEach(n=>{const g=env(t,.085,.26,filt);osc('sawtooth',hz(n),t,.26,g,-7);osc('sawtooth',hz(n),t,.26,g,7)});
 if(m<2&&b==0)ch.forEach(n=>{const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.06,t+.6);g.gain.linearRampToValueAtTime(0,t+2.3);g.connect(filt);osc('sawtooth',hz(n),t,2.3,g,-6);osc('sawtooth',hz(n),t,2.3,g,6)});
 if(m>1&&(s>>6)%2&&[0,3,7,10,14].includes(b))osc('square',hz(ch[(b*3+(s>>4))%4]+12),t,.14,env(t,.045,.14))}
function tick(){if(ac.state!='running')return;if(next<ac.currentTime-.2)next=ac.currentTime+.05;while(next<ac.currentTime+.14){playStep(step++,next);next+=S}}
export function setMood(m){mood=m;if(ac)filt.frequency.setTargetAtTime(mood>1?2600:mood?1300:750,ac.currentTime,.5)}
export function blip(ok){if(!ac||muted)return;(ok?[72,76,79,84]:[64,60]).forEach((n,i)=>osc('square',hz(n),ac.currentTime+i*.08,.16,env(ac.currentTime+i*.08,.12,.16)))}

import {palette} from './palette.js';
// Use the same mixer and voice envelopes for the headphones and the WAV file.
export const rate = 24000;
export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export const defaults = {
  speed:1, pitch:0, volume:.85, pan:0, lowpass:11000, highpass:25,
  attack:.003, release:.05, soften:0, echo:0, space:0, reverse:false, mute:false
};
export const records = [
  ['weird','A','drums',4.710,1.56,'lake-song'],
  ['valley','S','bass',4.189,1.016,'hill-photo'],
  ['peak','D','piano',22.077,1.84,'peak-photo'],
  ['avalanches','F','drop',15.270,.952,'listener'],
  ['daft','J','synth',16.174,.965,'clock-reward'],
  ['minimum','K','sax',254.67,2.1,'valley-hint'],
  ['sweet','L','texture',159.55,2.36,null]
].map(([id,key,role,start,length,place])=>({id,key,role,start,length,place}));
export const original = id => records.find(item=>item.id===id);

// The original windows still back old projects and the example arrangements.
// New defaults outside those windows have their own tiny local preview.
export function previewWindow({id,start,length}){
  const within=c=>start>=c.start-.0001&&start+length<=c.start+c.length+.0001;
  const old=original(id);
  if(within(old))return {at:old.start,suffix:''};
  const first=palette[id][0];
  if(within(first))return {at:first.start,suffix:'-soft'};
}
let decoder, worker, nextTicket=0;
const jobs=new Map();
const previews=new Map();
async function decode(id,signal,suffix){
  const tracks=window.recordPlayer.tracks;
  const path=suffix!=null?'cuts/'+tracks[id].src.replace('.opus',suffix+'.mp3'):tracks[id].src;
  const response=await fetch('/assets/'+path,{signal});
  if(!response.ok)throw new Error(path);
  decoder ||= new OfflineAudioContext(2,1,rate);
  return decoder.decodeAudioData(await response.arrayBuffer());
}
async function preview(clip){
  const {id,start,length}=clip;
  const {at,suffix}=previewWindow(clip);
  const key=id+suffix;
  if(!previews.has(key))previews.set(key,decode(id,null,suffix).catch(err=>{
    previews.delete(key);throw err;
  }));
  return slice(await previews.get(key),Math.max(0,start-at),length);
}

// Keep only the selected long recording decoded. Sliced voices are independent.
let source, loading;
export function unload(){
  loading?.controller.abort();
  source=loading=null;
}
export function getSource(id){
  if(source?.id===id)return Promise.resolve(source.audio);
  if(loading?.id===id)return loading.task;
  unload();
  const controller=new AbortController();
  const task=decode(id,controller.signal).then(audio=>{
    if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
    source={id,audio};
    return audio;
  }).finally(()=>{if(loading?.controller===controller)loading=null;});
  loading={id,task,controller};
  return task;
}
function process(args){
  if(!worker){
    worker=new Worker('/clip-audio.js?v=195');
    worker.onmessage=({data})=>{
      const entry=jobs.get(data.ticket);
      jobs.delete(data.ticket);entry.resolve(data);
    };
    worker.onerror=err=>{
      for(const job of jobs.values())job.reject(err);
      jobs.clear();worker.terminate();worker=null;
    };
  }
  return new Promise((resolve,reject)=>{
    const ticket=++nextTicket;
    jobs.set(ticket,{resolve,reject});
    worker.postMessage({...args,ticket},args.samples.map(a=>a.buffer));
  });
}
export function slice(audio,start,length){
  const at=Math.round(start*rate),end=at+Math.round(length*rate);
  return Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i).slice(at,end));
}
export function prepare(clip,match){
  const {pitch,speed,reverse,id,raw,start,length}=clip;
  const previous=clip.job;
  const signature=[pitch,speed,reverse,match,start,length].join('/');
  if(previous&&previous.raw===raw && previous.signature===signature)return previous.task;
  const job={signature,raw};
  clip.job=job;
  job.task=(async()=>{
    const samples=raw?raw.map(x=>x.slice()):await preview({id,start,length});
    if(reverse)for(const channel of samples)channel.reverse();
    const {data,ratio,gain,shift}=await process({samples,match,pitch,speed,drums:id==='weird'});
    const buffer=new AudioBuffer({length:data[0].length,numberOfChannels:data.length,sampleRate:rate});
    data.forEach((a,i)=>buffer.copyToChannel(a,i));
    if(clip.job===job)clip.sound={buffer,ratio,gain,shift,speed,reverse};
  })().catch(error=>{if(clip.job===job)clip.job=null;throw error;});
  return job.task;
}

function impulse(ctx){
  const room=ctx.createBuffer(2,Math.round(ctx.sampleRate*1.55),ctx.sampleRate);
  let seed=345;
  for(let c=0;c<2;c++){
    const a=room.getChannelData(c);
    for(let i=0;i<a.length;i++){
      seed=seed*16807%2147483647;
      a[i]=(seed/1073741824-1)*(1-i/a.length)**3;
    }
  }
  return room;
}
// Keep the underlying mix editable. Softening can only darken the filter,
// even when the player has already rolled off most of the high end.
export function softened(clip){
  const amount=clip.soften||0;
  return {
    lowpass:clip.lowpass*2**(-2.4*amount),
    volume:clip.volume*(1-.32*amount),
    attack:clip.attack+.038*amount**2
  };
}
export function mixer(ctx,bpm,output=ctx.destination){
  const bus=ctx.createGain();
  bus.gain.value=.84;
  const limit=ctx.createDynamicsCompressor();
  limit.threshold.value=-10;limit.knee.value=9;limit.ratio.value=8;
  limit.attack.value=.002;limit.release.value=.135;
  bus.connect(limit).connect(output);
  const space=ctx.createConvolver();space.buffer=impulse(ctx);
  space.connect(bus);
  const echo=ctx.createDelay(2),feedback=ctx.createGain(),damping=ctx.createBiquadFilter();
  echo.delayTime.value=45/bpm;
  feedback.gain.value=.41;damping.frequency.value=3800;
  echo.connect(damping).connect(feedback).connect(echo);
  damping.connect(bus);
  const voices=new Map(),ringing=new Set();
  function cut(voice,time){
    if(!voice||time>=voice.end)return;
    const t=Math.max(time,voice.time);
    voice.kill.gain.cancelScheduledValues(t);
    voice.kill.gain.setValueAtTime(time<voice.time?0:1,t);
    voice.kill.gain.linearRampToValueAtTime(0,t+.009);
    voice.src.stop(t+.01);voice.end=t+.01;
  }
  function stop(key){
    for(const voice of ringing)if(voice.key===key)cut(voice,ctx.currentTime);
    voices.delete(key);
  }
  function note(clip,time,level=1,extra=0,loop=false){
    if(!clip.sound||clip.mute)return;
    const {buffer,ratio,gain}=clip.sound;
    cut(voices.get(clip.key),time);
    const src=ctx.createBufferSource(),env=ctx.createGain(),kill=ctx.createGain();
    const pan=ctx.createStereoPanner(),lp=ctx.createBiquadFilter(),hp=ctx.createBiquadFilter();
    src.playbackRate.value=ratio*2**(extra/12);
    const duration=buffer.duration/src.playbackRate.value;
    const peak=level*gain;
    const tone=softened(clip);
    const rise=Math.min(tone.attack,duration*.48);
    const fall=Math.min(clip.release,duration-rise);
    if(loop){
      // Bake only the envelope into a copy so the audio thread wraps each
      // cut exactly, even if a browser frame or JS timer is delayed.
      const copy=ctx.createBuffer(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
      for(let c=0;c<buffer.numberOfChannels;c++){
        const x=copy.getChannelData(c);
        x.set(buffer.getChannelData(c));
        const a=rise/duration*x.length,b=fall/duration*x.length;
        for(let i=0;i<a;i++)x[i]*=i/a;
        for(let i=0;i<b;i++)x[x.length-1-i]*=i/b;
      }
      src.buffer=copy;src.loop=true;env.gain.value=peak;
    }else{
      src.buffer=buffer;
      env.gain.setValueAtTime(0,time);
      env.gain.linearRampToValueAtTime(peak,time+rise);
      env.gain.setValueAtTime(peak,time+duration-fall);
      env.gain.linearRampToValueAtTime(0,time+duration);
    }
    const levelNode=ctx.createGain();
    levelNode.gain.value=tone.volume;
    pan.pan.value=clip.pan;
    hp.type='highpass';hp.frequency.value=clip.highpass;lp.frequency.value=tone.lowpass;
    hp.Q.value=lp.Q.value=-3;
    src.connect(hp).connect(lp).connect(env).connect(kill).connect(levelNode).connect(pan).connect(bus);
    const params={volume:levelNode.gain,pan:pan.pan,highpass:hp.frequency,lowpass:lp.frequency};
    for(const [destination,field] of [[echo,'echo'],[space,'space']]){
      if(!clip[field]&&ctx instanceof OfflineAudioContext)continue;
      const send=ctx.createGain();send.gain.value=clip[field];
      pan.connect(send).connect(destination);params[field]=send.gain;
    }
    const voice={key:clip.key,src,kill,time,duration,params,end:loop?Infinity:time+duration};
    voices.set(clip.key,voice);ringing.add(voice);
    src.onended=()=>{
      ringing.delete(voice);
      if(voices.get(clip.key)===voice)voices.delete(clip.key);
    };
    src.start(time);
    return voice;
  }
  function move(clip,field){
    const tone=softened(clip);
    const fields=field==='soften'?['lowpass','volume']:[field];
    for(const voice of ringing)if(voice.key===clip.key)
      for(const name of fields)voice.params[name]?.setTargetAtTime(tone[name]??clip[name],ctx.currentTime,.014);
  }
  function stopAll(){
    for(const voice of ringing)cut(voice,ctx.currentTime);
    voices.clear();
  }
  return {note,stop,stopAll,voices,move,tempo:bpm=>echo.delayTime.setTargetAtTime(45/bpm,ctx.currentTime,.08),
    disconnect(){stopAll();limit.disconnect();feedback.disconnect();}};
}
export const stepTime=(step,bpm,swing)=>15/bpm*(step+(step%2?swing:0));
export function wav(audio,at,frames){
  const bytes=new ArrayBuffer(44+frames*4),view=new DataView(bytes);
  const text=(i,s)=>Array.from(s,(c,j)=>view.setUint8(i+j,c.charCodeAt(0)));
  const word=(i,n)=>view.setUint16(i,n,true),long=(i,n)=>view.setUint32(i,n,true);
  text(0,'RIFF');long(4,36+frames*4);text(8,'WAVEfmt ');long(16,16);
  word(20,1);word(22,2);long(24,audio.sampleRate);long(28,audio.sampleRate*4);
  word(32,4);word(34,16);text(36,'data');long(40,frames*4);
  for(let c=0;c<2;c++){
    const x=audio.getChannelData(c);
    for(let i=0;i<frames;i++)word(44+i*4+c*2,Math.round(clamp(x[at+i],-1,1)*32767));
  }
  return new Blob([bytes],{type:'audio/wav'});
}
export async function renderLoop({clips,notes,bars,bpm,swing,solo},passes=1){
  const sr=44100,length=stepTime(bars*16,bpm,swing);
  // Warm up the tails and compressor. Export whole bars for seamless repeats.
  const pre=Math.ceil(3/length),offset=Math.round(pre*length*sr)+Math.round(.006*sr);
  const frames=Math.round(length*passes*sr);
  const ctx=new OfflineAudioContext(2,offset+frames,sr),mix=mixer(ctx,bpm);
  const ordered=notes.filter(n=>!n.off).sort((a,b)=>a.step-b.step);
  for(let i=0;i<passes+pre;i++){
    for(const n of ordered){
      const clip=clips.find(item=>item.key===n.key);
      if(clip&&(!solo||solo===n.key))mix.note(clip,i*length+stepTime(n.step,bpm,swing),n.level,n.pitch);
    }
  }
  return wav(await ctx.startRendering(),offset,frames);
}

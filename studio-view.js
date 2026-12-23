import {records,original,clamp,defaults,getSource,unload,slice,prepare,mixer,stepTime,renderLoop} from './instrument.js';
import {waveEditor} from './waveform.js';
import {examples} from './patterns.js';
const $=id=>document.getElementById(id);
const {photoJourney:journey,recordPlayer:player}=window;
const {tracks}=player;
const $all=s=>document.querySelectorAll(s);
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
const initial=record=>({...defaults,...record});
const keys='ASDFJKLGHQWERTYUIOPZXCVBNM';
const bank=new Map();
const clipFor=id=>bank.get(id)||clips.find(c=>c.id===id);
const byKey=key=>clips.find(c=>c.key===key);
const wave=waveEditor(audio=>{
  selected.raw=slice(audio,selected.start,selected.length);
  updateSound(selected,true);
});
let clips=[],selected,full,matched=false,repeat=false,solo,tab='trim',active=false,resume=false;
let audio,mix,frame,pulse=0,loading=0,voices=0;
let notes=[],bars=1,bpm=77,swing=0,bar=0,running=false,armed=false,origin=0,next=0,timer;
let history=[],previewKey,recordTake=false,firstPress=null;
const pending=new Map(),flashes=[];
const minStep=()=>15/bpm;
function button(label,action,title=label){
  const el=document.createElement('button');
  el.textContent=label;el.title=title;el.onclick=action;
  return el;
}
function message(text){
  $('cut-message').textContent=text;
}
function catchError(error){
  if(error.name==='AbortError')return;
  console.error(error);
  message('Couldn’t load sound. Tap the record to try again.');
}
function enable(){
  if(!audio)audio=new AudioContext({latencyHint:'interactive'});
  if(audio.state!=='running')audio.resume().catch(catchError);
  mix ||= mixer(audio,bpm);
}
function audible(clip){return !clip.mute&&(!solo||solo===clip.key);}
function flash(clip,when){
  flashes.push({clip,when});
}
function light(clip){
  const disc=$('record-'+clip.id),pin=document.querySelector('.order-pin[data-track="'+clip.id+'"]');
  for(const el of [disc,pin]){
    if(!el)continue;
    el.classList.remove('struck');
    void el.offsetWidth;
    el.classList.add('struck');
  }
}
function animate(){
  if(!active)return;
  frame=requestAnimationFrame(animate);
  if(!audio)return;
  const now=audio.currentTime;
  for(let i=flashes.length-1;i>=0;i--)if(flashes[i].when<=now){
    light(flashes.splice(i,1)[0].clip);
  }
  const voice=mix.voices.get(selected.key);
  if(voice||pulse){
    const t=voice?clamp((now-voice.time)/(voice.end-voice.time),0,1):null;
    pulse=!!voice;
    $('audition').querySelector('span').textContent=voice?'Ⅱ':'▶';
    if(tab==='trim')wave.head(voice&&selected.reverse?1-t:t);
  }
  if(running){
    const raw=(now-origin)/minStep();
    let step=Math.max(0,Math.floor(raw));
    if(step%2&&raw-step<swing)step--;
    showBeat(step%(16*bars));
  }
}
function hit(clip,record=true,at=performance.now()){
  enable();
  const ticket=++voices;
  pending.set(clip.key,ticket);
  const play=()=>{
    if(!active||pending.get(clip.key)!==ticket||!clips.includes(clip))return;
    if(!audible(clip)){message(clip.mute?'This clip is muted':'Another clip is soloed');return;}
    const now=audio.currentTime;
    if(armed&&record){
      if(!running){start(now);firstPress=at;}
      if(!recordTake){checkpoint();recordTake=true;}
      // A cold audio device can stall its currentTime on the first notes.
      // Preserve the player's tap spacing throughout the initial take.
      const index=nearestStep(firstPress==null?now:origin+(at-firstPress)/1000);
      put(clip.key,index%(bars*16));
      schedule();
    }
    const voice=mix.note(clip,now);
    flash(clip,now);
    if(!record&&repeat&&voice){
      // Retrigger the envelope along with the sample.
      previewKey=clip.key;
      voice.src.addEventListener('ended',()=>{
        if(active&&repeat&&previewKey===clip.key&&pending.get(clip.key)===ticket)hit(clip,false);
      });
    }
  };
  if(clip.sound)play();
  else prepare(clip,matched).then(play).catch(catchError);
}
function stopPreview(){
  if(previewKey){
    pending.delete(previewKey);mix?.stop(previewKey);previewKey=null;
  }
}
function audition(){
  if(mix?.voices.has(selected.key)){
    stopPreview();mix.stop(selected.key);
  }else hit(selected,false);
}
async function updateSound(clip,preview=false){
  if(preview)enable();
  try{
    const task=prepare(clip,matched);
    await task;
    if(!active||clip.job?.task!==task||selected!==clip)return;
    adjustments();
    if(preview)hit(clip,false);
  }catch(error){catchError(error);}
}
function showPins(){
  for(const pin of $all('.order-pin')){
    const label=pin.querySelector('small'),clip=clipFor(pin.dataset.track);
    if(!clip)continue;
    label.dataset.number ||= label.textContent;
    label.textContent=active?clip.key:label.dataset.number;
    pin.classList.toggle('chosen',active&&clip===selected);
    if(!active)pin.classList.remove('struck');
  }
}
function drawRecords(){
  const row=$('sleeves');row.replaceChildren();
  for(const record of records){
    const clip=clipFor(record.id);
    if(!clip)continue;
    const track=tracks[clip.id];
    const el=button('',null,clip.key+' · '+track.title+' — '+clip.role);
    el.setAttribute('aria-label',el.title);
    el.id='record-'+record.id;
    const disc=document.createElement('i'),cover=document.createElement('img'),label=document.createElement('span');
    cover.src='/assets/'+track.cover;cover.alt='';cover.draggable=false;disc.append(cover);
    label.textContent=clip.key;
    el.append(disc,label);row.append(el);
    const play=e=>{const item=clipFor(record.id);hit(item,true,e.timeStamp);choose(item);};
    el.onpointerdown=e=>{if(e.button===0)play(e);};
    el.onclick=e=>{if(!e.detail)play(e);};
  }
}
function drawKeys(){
  const row=$('cuts');row.replaceChildren();
  for(const clip of clips.filter(c=>c.id===selected.id)){
    const key=button(clip.key,()=>{choose(clip);hit(clip);},'Play '+clip.role);
    pressed(key,clip===selected);
    row.append(key);
  }
  const role=document.createElement('em');role.textContent=selected.role;row.append(role);
  const select=document.createElement('select');
  select.setAttribute('aria-label','Assign a keyboard key');
  for(const k of keys){
    const option=new Option(k,k,false,k===selected.key);
    option.disabled=!!byKey(k)&&k!==selected.key;
    select.add(option);
  }
  select.onchange=()=>{
    const old=selected.key;mix?.stop(old);stopPreview();
    for(const n of notes)if(n.key===old)n.key=select.value;
    if(solo===old)solo=select.value;
    selected.key=select.value;
    history=[];drawRecords();refresh();
  };
  const assign=document.createElement('label');assign.textContent='⌄';assign.title='Change key';
  assign.append(select);row.append(assign);
  $('add-intro').hidden=selected.id!=='minimum'||clips.some(c=>c.role==='opening');
  $('remove-cut').hidden=!selected.extra;
  $('add-cut').disabled=clips.length>=keys.length;
}
function addClip(intro=false){
  const key=[...keys].find(k=>!byKey(k));
  if(!key||!full)return;
  const clip={...selected,key,extra:true,role:'cut '+(clips.filter(c=>c.id===selected.id).length+1)};
  if(intro){
    Object.assign(clip,defaults,{start:.281,length:3.68,role:'opening',sound:null});
    clip.raw=slice(full,clip.start,clip.length);
  }
  clips.push(clip);choose(clip);setTab('trim');hit(clip,false);
}
$('remove-cut').onclick=()=>{
  if(!selected.extra)return;
  const {key,id}=selected;
  history=[];mix?.stop(key);
  if(solo===key)solo=null;
  clips=clips.filter(c=>c!==selected);notes=notes.filter(n=>n.key!==key);
  choose(clips.find(c=>c.id===id));controls();
};
function refresh(){
  const track=tracks[selected.id];
  $('audition').querySelector('img').src='/assets/'+track.cover;
  for(const [el,str] of [['em',track.title],['span',track.artist]]){
    const node=document.querySelector('.credit '+el);
    node.textContent=str;node.title=str;
  }
  for(const c of records){
    const el=$('record-'+c.id);if(!el)continue;
    pressed(el,c.id===selected.id);
    el.querySelector('span').textContent=clipFor(c.id).key;
  }
  drawKeys();showPins();adjustments();grid();controls();
}
function choose(clip){
  if(!clip||clip===selected&&full)return;
  stopPreview();
  const same=selected?.id===clip.id&&full;
  selected=clip;bank.set(clip.id,clip);
  if(!same)full=null;
  refresh();
  wave.set(clip,full);$('add-cut').disabled=!full||clips.length>=keys.length;
  message('');
  if(same)return;
  const ticket=++loading;
  message('Opening the record…');
  getSource(clip.id).then(audio=>{
    if(ticket!==loading||!active)return;
    full=audio;wave.set(clip,full);message('');
    $('add-cut').disabled=clips.length>=keys.length;
  }).catch(catchError);
}
function setTab(name){
  tab=name;
  for(const el of $all('#editor nav button')){
    const on=el.dataset.tab===tab;
    pressed(el,on);$(el.dataset.tab).hidden=!on;
  }
  message('');
  if(tab==='trim')wave.draw();
  if(tab==='score')grid();
}
for(const el of $all('#editor nav button'))el.onclick=()=>setTab(el.dataset.tab);
$('add-cut').onclick=()=>addClip();
$('add-intro').onclick=()=>addClip(true);
$('audition').onclick=audition;
$('repeat').onclick=()=>{
  repeat=!repeat;pressed($('repeat'),repeat);
  if(repeat)hit(selected,false);else stopPreview();
};
$('reset').onclick=()=>{
  const record=original(selected.id);
  Object.assign(selected,{speed:1,pitch:0,start:record.start,length:record.length,raw:null});
  wave.set(selected,full);updateSound(selected,true);
};
$('match').onclick=()=>{
  matched=!matched;pressed($('match'),matched);
  for(const clip of clips)updateSound(clip);
  adjustments();
  message(matched?'G major / E minor · estimated from each cut · drums unchanged':'Original tuning');
};
const pct=x=>Math.round(x*100)+'%';
const signed=x=>(x>0?'+':'')+x;
const hz=x=>x>=1000?(x/1000).toFixed(1)+'k':x+' Hz';
const tones=[
  ['volume','Volume',0,1.5,.01,pct],['pan','Pan',-1,1,.01,x=>x===0?'center':(x<0?'L ':'R ')+pct(Math.abs(x))],
  ['highpass','Low cut',25,2400,5,hz],['lowpass','High cut',200,11000,50,hz],
  ['attack','Attack',.002,.8,.001,x=>Math.round(x*1000)+' ms'],['release','Fade',.005,2,.005,x=>Math.round(x*1000)+' ms'],
  ['echo','Echo',0,1,.01,pct],['space','Room',0,1,.01,pct]
];
for(const [name,label,min,max,step] of tones){
  const wrap=document.createElement('div');
  const range=document.createElement('input'),title=document.createElement('label'),value=document.createElement('output');
  Object.assign(range,{id:name,type:'range',min,max,step});
  title.htmlFor=name;title.textContent=label;
  value.id=name+'-value';
  wrap.append(title,value,range);$('tones').append(wrap);
}
function adjustments(){
  for(const [field,,,,,display] of tones){
    $(field).value=selected[field];$(field+'-value').textContent=display(selected[field]);
  }
  $('speed').value=selected.speed;$('pitch').value=selected.pitch;
  $('rate').textContent=selected.speed.toFixed(2)+'×';
  const shift=matched?selected.sound?.shift||0:0;
  $('tuning').textContent=signed(selected.pitch)+(shift?' ('+signed(shift)+')':'')+' st';
  for(const field of ['reverse','mute'])pressed($(field),selected[field]);
  pressed($('solo'),selected.key===solo);pressed($('match'),matched);
  $('match').textContent=matched?'✓ matched':'Match keys';
}
for(const el of $all('.adjust input')){
  el.oninput=()=>{selected[el.id]=+el.value;adjustments();};
  el.onchange=()=>updateSound(selected,!running);
  el.ondblclick=()=>{selected[el.id]=defaults[el.id];adjustments();updateSound(selected,!running);};
}
$('reverse').onclick=()=>{selected.reverse=!selected.reverse;adjustments();updateSound(selected,!running);};
$('mute').onclick=()=>{selected.mute=!selected.mute;if(selected.mute)mix?.stop(selected.key);adjustments();};
$('solo').onclick=()=>{solo=solo===selected.key?null:selected.key;adjustments();};
$('dry').onclick=()=>{
  for(const [field] of tones)selected[field]=defaults[field];
  selected.reverse=selected.mute=false;solo=null;
  adjustments();updateSound(selected,!running);
};

function checkpoint(){
  history.push({notes:notes.map(n=>({...n})),bars,bar});
  if(history.length>64)history.shift();
  controls();
}
function put(key,step,toggle=false){
  const index=notes.findIndex(n=>n.key===key&&n.step===step);
  if(index<0)notes.push({key,step,level:1,pitch:0});
  else if(toggle)notes.splice(index,1);
  grid();controls();
}
function grid(){
  if(tab!=='score')return;
  const roll=$('roll');roll.replaceChildren();
  for(const clip of clips){
    const row=document.createElement('div'),key=button(clip.key,()=>{choose(clip);hit(clip,false);},clip.role);
    key.className='part';pressed(key,clip===selected);row.append(key);
    for(let i=0;i<16;i++){
      const step=bar*16+i,note=notes.find(n=>n.step===step&&n.key===clip.key);
      const cell=button('',event=>{
        checkpoint();
        if(event.shiftKey&&note){note.level=note.level===1?.48:note.level===.48?1.3:1;grid();}
        else put(clip.key,step,true);
        if(!running&&(!note||event.shiftKey))hit(clip,false);
      },clip.role+' · '+(i+1));
      cell.setAttribute('aria-label',cell.title);cell.dataset.step=step;pressed(cell,!!note);
      if(note)cell.style.setProperty('--velocity',note.level);
      row.append(cell);
    }
    roll.append(row);
  }
  $('bar').textContent='bar '+(bar+1)+' / '+bars;
  for(const name of ['earlier','later','delete-bar'])$(name).disabled=bars===1;
  for(const name of ['extend','copy-bar'])$(name).disabled=bars>=8;
}
$('earlier').onclick=()=>{bar=(bar-1+bars)%bars;grid();};
$('later').onclick=()=>{bar=(bar+1)%bars;grid();};
function extend(copy){
  checkpoint();
  if(copy)notes.push(...notes.filter(n=>Math.floor(n.step/16)===bar).map(n=>({...n,step:n.step%16+16*bars})));
  bar=bars++;grid();
}
$('extend').onclick=()=>extend(false);
$('copy-bar').onclick=()=>extend(true);
$('delete-bar').onclick=()=>{
  checkpoint();
  notes=notes.filter(n=>Math.floor(n.step/16)!==bar);
  for(const n of notes)if(n.step>=16*bar)n.step-=16;
  bars--;bar=Math.min(bar,bars-1);grid();controls();
};
$('undo').onclick=()=>{
  if(!history.length)return;
  ({notes,bars,bar}=history.pop());recordTake=false;
  grid();controls();
};
$('clear').onclick=()=>{checkpoint();stop();notes=[];bar=0;bars=1;grid();controls();};
let lastStep;
function showBeat(index){
  if(lastStep===index)return;
  lastStep=index;
  for(const el of $all('#beats i,#roll button[data-step]'))el.classList.toggle('playing',
    index>=0&&+el.dataset.step===(el.tagName==='I'?index%16:index));
}
function nearestStep(time){
  const raw=Math.max(0,(time-origin)/minStep());
  const i=Math.floor(raw);
  return raw-i>(1+swing)/2?i+1:i;
}
function schedule(){
  if(!running)return;
  const now=audio.currentTime;
  // Rejoin the correct beat after tab suspension without replaying missed bars.
  next=Math.max(next,Math.floor((now-origin)/minStep())-1);
  for(;;next++){
    const when=origin+stepTime(next,bpm,swing);
    if(when>now+.105)return;
    if(when<now-.025)continue;
    for(const note of notes){
      if(note.step!==next%(bars*16))continue;
      const clip=byKey(note.key);
      if(!clip||!audible(clip))continue;
      mix.note(clip,when,note.level,note.pitch);
      flash(clip,when);
    }
  }
}
function start(time){
  if(running)return;
  enable();stopPreview();
  firstPress=null;origin=time??audio.currentTime+.04;
  next=0;running=true;controls();
  schedule();timer=setInterval(schedule,22);
}
function stop(){
  running=armed=recordTake=false;
  clearInterval(timer);pending.clear();stopPreview();mix?.stopAll();
  flashes.length=0;showBeat(-1);controls();
}
function controls(){
  $('arm').textContent=armed?'● recording':'● record';
  pressed($('arm'),armed);
  $('run').textContent=running?'Ⅱ':'▶';
  $('run').setAttribute('aria-label',running?'Stop pattern':'Play pattern');
  $('tempo').textContent=bpm+' bpm';$('bpm').value=bpm;$('swing').value=swing;
  $('clear').disabled=$('save').disabled=!notes.length;
  $('undo').disabled=!history.length;
  $('tips').textContent=armed?running?'Overdub · tap record to finish':'Play your first hit to begin':'Play the records or press their keys';
  for(const el of $('beats').children)el.classList.toggle('filled',notes.some(n=>n.step%16===+el.dataset.step));
}
for(let i=0;i<16;i++){
  const el=document.createElement('i');el.dataset.step=i;$('beats').append(el);
}
$('arm').onclick=()=>{enable();armed=!armed;firstPress=null;recordTake=false;controls();};
$('run').onclick=()=>{
  if(!notes.length&&!armed){setTab('score');message('Tap the dots to place your first notes');}
  if(running)stop();else start();
};
$('tempo').onclick=()=>{
  $('examples').hidden=true;$('timing').hidden=!$('timing').hidden;
  $('tempo').setAttribute('aria-expanded',String(!$('timing').hidden));
};
$('bpm').oninput=()=>{
  const value=+$('bpm').value;firstPress=null;
  if(running)origin=audio.currentTime-(audio.currentTime-origin)*bpm/value;
  bpm=value;mix?.tempo(bpm);controls();
};
$('swing').oninput=()=>swing=+$('swing').value;
$('save').onclick=async()=>{
  if(!notes.length)return;
  const state={notes:notes.map(n=>({...n})),clips:clips.map(c=>({...c})),bpm,bars,swing,solo};
  $('save').textContent='rendering…';
  try{
    await Promise.all(state.clips.map(async (clip,i)=>{
      await prepare(clips[i],matched);clip.sound=clips[i].sound;
    }));
    const url=URL.createObjectURL(await renderLoop(state));
    const link=document.createElement('a');link.href=url;link.download='landscape-'+state.bpm+'.wav';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(err){catchError(err);}
  finally{$('save').textContent='save wav ↓';}
};
$('songs').onclick=()=>{
  $('timing').hidden=true;$('examples').hidden=!$('examples').hidden;
};
function examplesList(){
  $('examples').replaceChildren();
  for(const example of examples){
    $('examples').append(button(example.name,()=>loadExample(example)));
  }
}
function toggleView(on){
  active=journey.sampling=on;document.body.classList.toggle('sampling',on);
  $('studio').hidden=!on;
  $('open-studio').querySelector('span').textContent=on?'done':'sampler';
  $('open-studio').setAttribute('aria-expanded',String(on));
  document.dispatchEvent(new Event('samplerview'));
}
export function open(){
  if(active)return;
  resume=!$('song').paused;$('song').pause();
  toggleView(true);
  for(const r of records)if((!r.place||journey.discovered(r.place))&&!clipFor(r.id))clips.push(initial(r));
  drawRecords();examplesList();
  const first=selected||clipFor(new URLSearchParams(location.search).has('play')?'peak':player.current)||clips[0];
  choose(first);
  for(const c of clips)updateSound(c);
  frame=requestAnimationFrame(animate);
  requestAnimationFrame(showPins);
  if(innerWidth<=760)scrollTo({top:0,behavior:'instant'});
}
export function close(){
  if(!active)return;
  stop();cancelAnimationFrame(frame);mix?.disconnect();mix=null;
  toggleView(false);showPins();
  unload();full=null;loading++;wave.set(null,null);
  if(resume)$('song').play().catch(()=>{});
}
window.addEventListener('click',e=>{
  if(!active)return;
  const landmark=e.target.closest('.order-pin,.hill-target,#listener');
  if(!landmark)return;
  e.preventDefault();e.stopImmediatePropagation();
  const place=landmark.dataset.place||landmark.id;
  const c=clipFor(records.find(r=>r.place===place)?.id);
  if(c){choose(c);hit(c);}
},true);
window.addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('select,textarea,[contenteditable]'))return;
  const c=byKey(e.key.toUpperCase());
  if(c){
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat)hit(c,true,e.timeStamp);
  }else if(e.code==='Space'&&!e.target.matches('button:focus-visible,input:focus-visible')){
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat){if(running)stop();else audition();}
  }else if(e.key==='Escape'){
    e.stopImmediatePropagation();close();$('open-studio').focus({preventScroll:true});
  }
},true);
window.addEventListener('resize',()=>{if(active)wave.draw();});
new MutationObserver(()=>{if(active)wave.draw();}).observe(document.body,{attributeFilter:['class']});

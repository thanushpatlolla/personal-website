import {palette,settings} from './palette.js';
import {toggleStep,applyRidge,isOn} from './steps.js';
import {scoreFile,parseScore,restoreScore} from './session.js';
import {ridgeEditor} from './ridge.js?v=196';
import {records,original,previewWindow,clamp,defaults,getSource,unload,slice,prepare,mixer,stepTime,renderLoop} from './instrument.js';
import {waveEditor} from './waveform.js';
import {exampleName,loadCountour,addCountourParts} from './patterns.js?v=196';
const $=id=>document.getElementById(id);
const {photoJourney:journey,recordPlayer:player}=window;
const {tracks}=player;
const $all=s=>document.querySelectorAll(s);
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
const initial=record=>({...defaults,...record,...settings(palette[record.id][0])});
const keys='ASDFJKLGHQWERTYUIOPZXCVBNM';
let bank=new Map();
const clipFor=id=>bank.get(id)||clips.find(c=>c.id===id);
const byKey=key=>clips.find(c=>c.key===key);
// A later discovery must still be able to claim its normal key.
function freeKey(k,list=clips){
  if(list.some(c=>c.key===k))return false;
  const owner=records.find(r=>r.key===k);
  return !owner||list.some(c=>c.id===owner.id);
}
let countour;
const found=r=>!r.place||journey.discovered(r.place);
function addDiscoveries(name,state){
  if(name===exampleName){
    addCountourParts(countour,state,found);
    return;
  }
  const list=state.clips;
  for(const r of records){
    if(!found(r)||list.some(c=>c.id===r.id))continue;
    const key=list.some(c=>c.key===r.key)?[...keys].find(k=>freeKey(k,list)):r.key;
    if(key)list.push({...initial(r),key});
  }
}
const wave=waveEditor(audio=>{
  selected.raw=slice(audio,selected.start,selected.length);adjustments();
  updateSound(selected,true);
});
let clips=[],selected,full,matched=false,repeat=false,solo,tab='trim',active=false,resume=false;
let audio,mix,frame,pulse=0,loading=0,voices=0;
let notes=[],bars=1,bpm=77,swing=0,bar=0,running=false,armed=false,origin=0,next=0,timer;
let history=[],previewKey,recordTake=false,firstPress=null,follow=true,dragging=false;
let project='Your loop',projectVersion=0,needsPlay=false;
const sessions=new Map();
const pending=new Map(),flashes=[];
const minStep=()=>15/bpm;
function button(label,action,title=label){
  const el=document.createElement('button');
  el.textContent=label;el.title=title;el.onclick=action;
  return el;
}
function message(text){
  $('cut-message').textContent=text||({
    trim:'Drag either end to trim · tap the lower wave to seek',
    mix:matchMedia('(hover: hover)').matches?'Double-click a slider to reset it':''
  })[tab]||'';
}
function catchError(error){
  if(error.name==='AbortError')return;
  console.error(error);
  message('Couldn’t load sound. Tap the record to try again.');
}
// Load once per context. Keep the live mixer audible during worklet startup
// and leave offline exports connected directly to their destination.
let registration,deck;
const clockLabel=$('clock').getAttribute('aria-label');
function detachDeck(){
  document.body.classList.remove('turntable');
  $('clock').setAttribute('aria-label',clockLabel);
  if(!deck)return;
  deck.port.postMessage({type:'dispose'});
  deck.disconnect();
  deck=null;
}
async function connectDeck(output){
  if(!audio.audioWorklet)return;
  const owner=mix;
  function bypass(error){
    if(mix!==owner)return;
    detachDeck();
    output.disconnect();output.connect(audio.destination);
    console.warn('Clock scratching unavailable',error);
  }
  try{
    registration ||= audio.audioWorklet.addModule('./turntable.js?v=203');
    await registration;
    if(mix!==owner)return;
    deck=new AudioWorkletNode(audio,'landscape-turntable',{outputChannelCount:[2]});
    deck.onprocessorerror=bypass;
    output.disconnect();
    output.connect(deck).connect(audio.destination);
    document.body.classList.add('turntable');
    $('clock').setAttribute('aria-label','Drag or use arrow keys to scratch the mix. Flick backward for a spinback.');
  }catch(error){bypass(error);}
}
document.addEventListener('clockdrag',e=>{
  deck?.port.postMessage({type:'move',turns:e.detail,period:running?bars*16*minStep():0});
});
document.addEventListener('clockrelease',()=>deck?.port.postMessage({type:'release'}));
document.addEventListener('clockcancel',()=>deck?.port.postMessage({type:'cancel'}));
window.addEventListener('blur',()=>deck?.port.postMessage({type:'cancel'}));

function enable(){
  if(!audio)audio=new AudioContext({latencyHint:'interactive'});
  if(audio.state!=='running')audio.resume().catch(catchError);
  if(!mix){
    const output=audio.createGain();
    output.connect(audio.destination);
    mix=mixer(audio,bpm,output);
    connectDeck(output);
  }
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
  if(!mix)return;
  const now=audio.currentTime;
  for(let i=flashes.length-1;i>=0;i--)if(flashes[i].when<=now){
    light(flashes.splice(i,1)[0].clip);
  }
  const voice=mix.voices.get(selected.key);
  if(voice||pulse){
    const elapsed=voice?Math.max(0,(now-voice.time)/voice.duration):0;
    const t=voice?(voice.src.loop?elapsed%1:Math.min(elapsed,1)):null;
    pulse=!!voice;
    $('audition').querySelector('span').textContent=voice?'Ⅱ':'▶';
    if(tab==='trim')wave.head(voice&&selected.reverse?1-t:t);
  }
  if(running&&now>=playAfter){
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
      const slot=index%(bars*16);
      put(clip.key,slot);
      // A slow device may not yet have reached a live hit. Do not double it.
      if(index>=next)skip.add(index+'/'+clip.key);
      schedule();
    }
    const loop=!record&&repeat;
    if(loop)previewKey=clip.key;
    else if(previewKey===clip.key)stopPreview();
    mix.note(clip,now,1,0,loop);
    flash(clip,now);
  };
  if(clip.sound)play();
  else prepare(clip,matched).then(play).catch(catchError);
}
function stopPreview(){
  if(previewKey){
    pending.delete(previewKey);mix?.stop(previewKey);previewKey=null;
    repeat=false;pressed($('repeat'),false);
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
  for(const trigger of $all('.hill-target,#listener')){
    const place=trigger.dataset.place||trigger.id;
    const clip=journey.discovered(place)&&clipFor(records.find(r=>r.place===place)?.id);
    if(active){
      trigger.dataset.photoLabel ||= trigger.getAttribute('aria-label');
      trigger.setAttribute('aria-label',clip?'Play '+clip.role+' ('+clip.key+')':'Undiscovered');
      trigger.setAttribute('aria-disabled',String(!clip));
    }else if(trigger.dataset.photoLabel){
      trigger.setAttribute('aria-label',trigger.dataset.photoLabel);
      trigger.removeAttribute('aria-disabled');delete trigger.dataset.photoLabel;
    }
  }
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
    const role=document.createElement('em');role.textContent=record.role;
    el.append(disc,label,role);row.append(el);
    const play=e=>{const item=clipFor(record.id);hit(item,true,e.timeStamp);choose(item);};
    const describe=()=>{if(!armed)$('tips').textContent=clipFor(record.id).role+' · '+track.title;};
    el.onpointerenter=describe;el.onfocus=describe;
    el.onpointerleave=el.onblur=()=>{if(!armed)$('tips').textContent='Play the records or press their keys';};
    el.onpointerdown=e=>{if(e.button===0)play(e);};
    el.onclick=e=>{if(!e.detail)play(e);};
  }
}
// One reversible swap per key. Do not retain decoded masters in this history.
const previousCut=new WeakMap();
function swapCut(next){
  previousCut.set(selected,{...settings(selected),raw:selected.raw});
  mix?.stop(selected.key);
  Object.assign(selected,next,{sound:null,job:null});
  wave.set(selected,full);
  adjustments();
  updateSound(selected,!running||repeat);
}
$('previous-cut').onclick=()=>{
  const previous=previousCut.get(selected);
  if(previous)swapCut(previous);
};
function drawPalette(){
  const row=$('palette');
  row.replaceChildren();
  for(const choice of palette[selected.id]){
    const b=button(choice.name,()=>{
      if(!full)return;
      if(b.getAttribute('aria-pressed')==='true'){hit(selected,false);return;}
      const cached=previewWindow({id:selected.id,...choice});
      swapCut({...settings(choice),raw:cached?null:slice(full,choice.start,choice.length)});
    },'Try '+choice.name+' on '+selected.key+' · + clip keeps both');
    b.disabled=!full;
    row.append(b);
  }
  paletteState();
}
function paletteState(){
  const choices=palette[selected.id];
  for(const [i,b] of [...$('palette').children].entries()){
    const choice=choices[i];
    pressed(b,selected.start===choice.start&&selected.length===choice.length);
  }
  $('previous-cut').disabled=!previousCut.has(selected);
  $('soften').value=selected.soften;
  $('soften').setAttribute('aria-valuetext',pct(selected.soften));
}
function drawKeys(){
  drawPalette();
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
    option.disabled=k!==selected.key&&!freeKey(k);
    select.add(option);
  }
  select.onchange=()=>{
    const old=selected.key;mix?.stop(old);stopPreview();pending.delete(old);
    for(const n of notes)if(n.key===old)n.key=select.value;
    if(solo===old)solo=select.value;
    selected.key=select.value;
    history=[];drawRecords();refresh();
  };
  const assign=document.createElement('label');assign.textContent='⌄';assign.title='Change key';
  assign.append(select);row.append(assign);
  $('add-intro').hidden=!full||selected.id!=='minimum'||clips.some(c=>c.role==='opening');
  $('remove-cut').hidden=!selected.extra;
  $('bar').setAttribute('aria-label','Bar '+(bar+1)+' of '+bars+', follow playback');
  $('add-cut').disabled=!full||![...keys].some(k=>freeKey(k));
}
function addClip(intro=false){
  const key=[...keys].find(k=>freeKey(k));
  if(!key||!full)return;
  const clip={...selected,job:null,key,extra:true,role:'cut '+(clips.filter(c=>c.id===selected.id).length+1)};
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
    const item=clipFor(c.id);
    el.querySelector('span').textContent=item.key;
    el.title=item.key+' · '+tracks[c.id].title+' — '+item.role;
    el.setAttribute('aria-label',el.title);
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
  wave.set(clip,full);$('add-cut').disabled=!full||![...keys].some(k=>freeKey(k));
  message('');
  if(same)return;
  const ticket=++loading;
  message('Opening the record…');
  // Fast finger-drumming should use the small cuts, not fetch seven masters.
  setTimeout(()=>{
    if(ticket!==loading||!active)return;
    getSource(clip.id).then(audio=>{
      if(ticket!==loading||!active)return;
      full=audio;wave.set(clip,full);drawKeys();if(tab==='score')grid();else message('');
      $('add-cut').disabled=!full||![...keys].some(k=>freeKey(k));
    }).catch(catchError);
  },150);
}
function setTab(name){
  tab=name;
  $('pattern-match').hidden=tab!=='score';
  for(const el of $all('#editor nav button')){
    const on=el.dataset.tab===tab;
    pressed(el,on);$(el.dataset.tab).hidden=!on;
  }
  message('');
  if(tab==='trim')wave.draw();
  if(tab==='score')grid();else ridge.close();
}
for(const el of $all('#editor nav button'))el.onclick=()=>setTab(el.dataset.tab);
$('add-cut').onclick=()=>addClip();
$('add-intro').onclick=()=>addClip(true);
$('audition').onclick=audition;
function fitLength(){
  const beats=selected.length*bpm/60;
  const target=2**Math.round(Math.log2(beats));
  const display=target>=1?target:'1/'+Math.round(1/target);
  return {speed:beats/target,label:'Fit '+display+(target>1?' beats':' beat')};
}
$('fit').onclick=()=>{
  selected.speed=fitLength().speed;
  adjustments();updateSound(selected,!running);
};
$('repeat').onclick=()=>{
  repeat=!repeat;pressed($('repeat'),repeat);
  if(repeat)hit(selected,false);else stopPreview();
};
$('reset').onclick=()=>{
  const record=original(selected.id);
  Object.assign(selected,{speed:1,pitch:0});
  swapCut({...settings(initial(record)),raw:null});
};
$('pattern-match').onclick=$('match').onclick=()=>{
  matched=!matched;pressed($('match'),matched);
  for(const clip of clips)updateSound(clip,clip===selected&&repeat);
  adjustments();
  message(matched?'G major / E minor estimate · drums unchanged':'Auto pitch off · manual edits kept');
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
  paletteState();
  for(const [field,,,,,display] of tones){
    $(field).value=selected[field];$(field+'-value').textContent=display(selected[field]);
  }
  $('fit').textContent=fitLength().label;
  $('speed').value=selected.speed;$('pitch').value=selected.pitch;
  $('rate').textContent=selected.speed.toFixed(2)+'×';
  const shift=matched?selected.sound?.shift||0:0;
  $('tuning').textContent=signed(selected.pitch)+(shift?' ('+signed(shift)+')':'')+' st';
  for(const field of ['reverse','mute'])pressed($(field),selected[field]);
  pressed($('solo'),selected.key===solo);pressed($('match'),matched);
  pressed($('pattern-match'),matched);
  $('match').textContent=$('pattern-match').textContent=matched?'✓ Auto pitch':'Auto pitch';
}
for(const el of $all('.adjust input,#soften')){
  const live=!['speed','pitch','attack','release'].includes(el.id);
  el.oninput=()=>{
    selected[el.id]=+el.value;
    if(live)mix?.move(selected,el.id);
    adjustments();
  };
  el.onchange=()=>{
    if(el.id==='soften'&&repeat){hit(selected,false);return;}
    if(!live||!mix?.voices.has(selected.key))updateSound(selected,!running||repeat);
  };
  el.ondblclick=()=>{selected[el.id]=defaults[el.id];adjustments();updateSound(selected,!running);};
}
$('reverse').onclick=()=>{selected.reverse=!selected.reverse;adjustments();updateSound(selected,!running);};
$('mute').onclick=()=>{selected.mute=!selected.mute;if(selected.mute){stopPreview();mix?.stop(selected.key);}adjustments();};
$('solo').onclick=()=>{solo=solo===selected.key?null:selected.key;
  if(solo)for(const c of clips)if(!audible(c))mix?.stop(c.key);
  adjustments();};
$('dry').onclick=()=>{
  for(const [field] of tones)selected[field]=defaults[field];
  selected.soften=0;
  selected.reverse=selected.mute=false;solo=null;
  adjustments();updateSound(selected,!running);
};

function checkpoint(){
  history.push({notes:notes.map(n=>({...n})),bars,bar});
  if(history.length>64)history.shift();
  controls();
}
function put(key,step){
  const i=notes.findIndex(n=>n.key===key&&n.step===step);
  if(i<0)notes.push({key,step,level:1,pitch:0});
  else if(notes[i].off)notes[i]={key,step,level:1,pitch:0};
  grid();controls();
}
const ridge=ridgeEditor((step,pitch,index)=>{
  checkpoint();
  const note=toggleStep(notes,selected.key,step,pitch,index);
  if(!note.off&&!running)hear(selected,note.level,note.pitch);
  grid();controls();
},phrase=>{
  checkpoint();
  notes=notes.filter(n=>n.key!==selected.key||Math.floor(n.step/16)!==bar);
  notes.push(...phrase.map(n=>({...n,key:selected.key})));
  grid();controls();
  if(!running)start(undefined,bar);
},grid,(index,degrees)=>{
  checkpoint();
  applyRidge(notes,selected.key,bar,index,degrees);
  grid();controls();
  message(selected.key+' · bar '+(bar+1)+' repitched · rhythm kept');
});
function hear(clip,level,pitch){
  enable();
  if(!audible(clip))return;
  mix.note(clip,audio.currentTime,level,pitch);flash(clip,audio.currentTime);
}
function cellFor(clip,step){
  const note=notes.find(n=>n.step===step&&n.key===clip.key);
  const cell=button('',event=>{
    if(cell.dataset.dragged){delete cell.dataset.dragged;return;}
    checkpoint();
    let hit=note;
    if(event.shiftKey&&note&&!note.off)note.level=note.level===1?.48:note.level===.48?1.3:1;
    else hit=toggleStep(notes,clip.key,step);
    grid();controls();
    if(!running&&!hit.off)hear(clip,hit.level,hit.pitch);
    if(!event.detail)document.querySelector('#roll [data-key="'+clip.key+'"][data-step="'+step+'"]')?.focus({preventScroll:true});
  });
  cell.dataset.step=step;cell.dataset.key=clip.key;
  pressed(cell,!!note&&!note.off);
  function mark(n){
    const label=clip.role+' · '+(step%16+1)+(n?' · '+signed(n.pitch)+' st · '+pct(n.level)+(n.off?' · off':''):'');
    cell.title=label;
    cell.setAttribute('aria-label',label);
    if(!n)return;
    cell.style.setProperty('--velocity',n.level);
    cell.toggleAttribute('data-up',n.pitch>0);cell.toggleAttribute('data-down',n.pitch<0);
    cell.toggleAttribute('data-off',!!n.off);
    cell.dataset.pitch=signed(n.pitch);
  }
  mark(note);
  let point,item;
  cell.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    dragging=true;
    point={x:e.clientX,y:e.clientY,pitch:note?.pitch||0,level:note?.level??1};
    cell.setPointerCapture(e.pointerId);
  };
  cell.onpointermove=e=>{
    if(!point||!cell.hasPointerCapture(e.pointerId))return;
    const dy=point.y-e.clientY,dx=e.clientX-point.x;
    if(!item&&Math.hypot(dx,dy)<7)return;
    if(!item){
      checkpoint();enable();
      item=note||{key:clip.key,step,level:1,pitch:0};
      if(!note)notes.push(item);
      delete item.off;
      pressed(cell,true);cell.classList.add('adjusting');cell.dataset.dragged='yes';
    }
    const pitch=clamp(point.pitch+Math.round(dy/10),-12,12);
    const level=clamp(point.level+Math.round(dx/7)/20,.1,1.4);
    if(pitch!==item.pitch||level!==item.level){
      Object.assign(item,{pitch,level});mark(item);
      message(clip.key+' · '+signed(pitch)+' st · '+pct(level));
      if(!running)hear(clip,level,pitch);
    }
  };
  cell.onlostpointercapture=()=>{
    if(item){grid();controls();}
    item=point=null;dragging=false;
  };
  cell.onkeydown=e=>{
    if(!note||note.off||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();checkpoint();
    if(e.key==='ArrowUp'||e.key==='ArrowDown')note.pitch=clamp(note.pitch+(e.key==='ArrowUp'?1:-1),-12,12);
    else note.level=clamp(note.level+(e.key==='ArrowRight'?.05:-.05),.1,1.4);
    mark(note);message(clip.key+' · '+signed(note.pitch)+' st · '+pct(note.level));
    if(!running)hear(clip,note.level,note.pitch);
  };
  return cell;
}
function grid(){
  if(tab!=='score')return;
  const roll=$('roll'),top=roll.scrollTop;
  roll.replaceChildren();
  const mapped=ridge.show(selected,notes,bar,true);
  if(!mapped)for(const clip of clips){
    const row=document.createElement('div'),key=button(clip.key,()=>{choose(clip);hit(clip,false);},clip.role);
    key.className='part';pressed(key,clip===selected);row.append(key);
    for(let i=0;i<16;i++)row.append(cellFor(clip,bar*16+i));
    roll.append(row);
  }
  const rowHeight=roll.firstChild?.offsetHeight||0;
  const rowTop=clips.indexOf(selected)*rowHeight;
  roll.scrollTop=rowTop<top?rowTop:Math.max(top,rowTop+rowHeight-roll.clientHeight);
  $('bar').textContent='bar '+(bar+1)+' / '+bars;
  pressed($('bar'),follow);
  $('bar').title=follow?'Keep this bar in view':'Follow the playing bar';
  for(const name of ['earlier','later','delete-bar'])$(name).disabled=bars===1;
  for(const name of ['extend','copy-bar'])$(name).disabled=bars>=8;
  if(needsPlay)message('Press ▶ to start '+project);
  else message(mapped?'Repitch keeps hits · trace replaces them':'Drag ↕ pitch, ↔ volume · tap to toggle');
  if(running)lastStep=null;
}
$('bar').onclick=()=>{
  follow=!follow;
  if(follow&&running)bar=Math.floor((lastStep||0)/16);
  grid();
};
$('earlier').onclick=()=>{follow=false;bar=(bar-1+bars)%bars;grid();};
$('later').onclick=()=>{follow=false;bar=(bar+1)%bars;grid();};
function extend(copy){
  checkpoint();
  if(copy)notes.push(...notes.filter(n=>Math.floor(n.step/16)===bar).map(n=>({...n,step:n.step%16+16*bars})));
  follow=false;bar=bars++;grid();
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
let lastStep,playAfter=0;
function showBeat(index){
  if(lastStep===index)return;
  const playingBar=Math.floor(index/16);
  if(index>=0&&follow&&!dragging&&playingBar!==bar&&tab==='score'){
    bar=playingBar;
    grid();
  }
  $('position').textContent=index>=0&&bars>1?(playingBar+1)+'/'+bars:'';
  lastStep=index;ridge.step(index);
  for(const el of $all('#beats i,#roll button[data-step]'))el.classList.toggle('playing',
    index>=0&&+el.dataset.step===(el.tagName==='I'?index%16:index));
}
function nearestStep(time){
  const raw=Math.max(0,(time-origin)/minStep());
  const i=Math.floor(raw);
  return raw-i>(1+swing)/2?i+1:i;
}
const skip=new Set();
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
      if(note.off||note.step!==next%(bars*16)||skip.delete(next+'/'+note.key))continue;
      const clip=byKey(note.key);
      if(!clip||!audible(clip))continue;
      mix.note(clip,when,note.level,note.pitch);
      flash(clip,when);
    }
  }
}
function start(time,fromBar=0){
  if(running)return;
  if(needsPlay){needsPlay=false;grid();}
  enable();stopPreview();
  skip.clear();firstPress=null;origin=time??audio.currentTime+.04;
  follow=true;pressed($('bar'),true);
  playAfter=origin;next=16*fromBar;origin-=minStep()*next;running=true;controls();
  schedule();timer=setInterval(schedule,22);
}
function stop(){
  deck?.port.postMessage({type:'reset'});
  needsPlay=running=armed=recordTake=false;
  clearInterval(timer);pending.clear();stopPreview();mix?.stopAll();
  flashes.length=0;showBeat(-1);controls();
}
function controls(){
  $('arm').textContent=armed?(running?'● recording':'● ready'):'● record';
  pressed($('arm'),armed);
  $('run').textContent=running?'Ⅱ':'▶';
  $('run').setAttribute('aria-label',running?'Stop pattern':'Play pattern');
  $('tempo').textContent=bpm+' bpm';$('bpm').value=bpm;$('swing').value=swing;
  $('clear').disabled=!notes.length; $('save').disabled=!notes.some(isOn);
  $('undo').disabled=!history.length;
  $('tips').textContent=armed?running?'Overdub · tap record to finish':'Play your first hit to begin':'Play the records or press their keys';
  $('collection').classList.toggle('recording',armed);
  const starter=!!clipFor('weird')&&!notes.length&&!history.length&&!armed;
  $('starter').hidden=!starter;
  $('undo').hidden=$('clear').hidden=starter;
  for(const el of $('beats').children)el.classList.toggle('filled',notes.some(n=>!n.off&&n.step%16===+el.dataset.step));
}
for(let i=0;i<16;i++){
  const el=document.createElement('i');el.dataset.step=i;$('beats').append(el);
}
$('arm').onclick=()=>{enable();armed=!armed;firstPress=null;recordTake=false;controls();};
$('beats').onclick=()=>setTab('score');
$('starter').onclick=()=>{
  const drums=clipFor('weird');
  if(!drums)return;
  enable();checkpoint();
  for(let i=0;i<bars*16;i+=8)notes.push({key:drums.key,step:i,pitch:0,level:i%16?.88:1});
  setTab('score');controls();start();
};
$('run').onclick=()=>{
  if(!notes.some(isOn)&&!armed&&!running){
    if(!$('starter').hidden){$('starter').click();return;}
    setTab('score');message('Tap the dots to place your first notes');
  }
  if(running)stop();else start();
};
function fileDownload(blob,name){
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function menus(id){
  for(const [target,control] of [['examples','songs'],['timing','tempo'],['exports','files']]){
    const show=id===target&&$(target).hidden;
    $(target).hidden=!show;
    $(control).setAttribute('aria-expanded',String(show));
  }
}
$('songs').onclick=()=>menus('examples');
$('files').onclick=()=>menus('exports');
$('tempo').onclick=()=>menus('timing');
document.addEventListener('pointerdown',event=>{
  if(active&&!event.target.closest('#tape'))menus();
});
$('write').onclick=()=>{
  const data=scoreFile({clips,notes,bars,bpm,swing,matched,solo,selected});
  fileDownload(new Blob([data],{type:'application/json'}),'landscape-'+bpm+'.json');
  menus();
};
$('read').onclick=()=>$('project-file').click();
$('project-file').onchange=async e=>{
  const file=e.target.files[0];if(!file||!active)return;
  e.target.value='';
  const version=++projectVersion,previous=project;
  menus();
  try{
    if(file.size>512000)throw new Error();
    const state=parseScore(await file.text());
    if(!active||version!==projectVersion)return;
    if(state.clips.some(c=>!found(c))){
      message('Find the remaining records before opening this project.');return;
    }

    const name='Take '+(1+[...sessions.keys()].filter(k=>k.startsWith('Take ')).length);
    stop();message('Opening your project…');
    await restoreScore(state,()=>active&&version===projectVersion);
    if(!active||version!==projectVersion)return;
    sessions.set(name,state);
    await loadExample(name,false);
  }catch(err){
    if(err.name!=='AbortError'&&active&&version===projectVersion&&project===previous)
      message('Couldn’t read that project. Your loop is still here.');
  }
};
$('bpm').oninput=()=>{
  const value=+$('bpm').value;firstPress=null;
  if(running)origin=audio.currentTime-(audio.currentTime-origin)*bpm/value;
  bpm=value;mix?.tempo(bpm);controls();adjustments();
};
$('swing').oninput=()=>swing=+$('swing').value;
$('save').onclick=async()=>{
  if(!notes.some(isOn))return;
  const state={notes:notes.map(n=>({...n})),clips:clips.map(c=>({...c})),bpm,bars,swing,solo};
  const name=project.toLowerCase().replace(/ /g,'-');
  $('save').textContent='rendering…';
  try{
    await Promise.all(state.clips.map(clip=>{clip.job=null;return prepare(clip,matched);}));
    fileDownload(await renderLoop(state),name+'-'+state.bpm+'.wav');menus();
  }catch(err){catchError(err);}
  finally{$('save').textContent='WAV loop ↓';}
};
function examplesList(){
  const list=$('examples');
  list.replaceChildren();
  $('songs').textContent=project+' ↑';
  const imports=[...sessions.keys()].filter(k=>k.startsWith('Take '));
  for(const name of [exampleName,'Your loop',...imports]){
    const el=button(name,()=>loadExample(name,true));
    pressed(el,name===project);
    el.disabled=name!==project&&!sessions.has(name);
    list.append(el);
  }
}
async function loadExample(name,play){
  menus();
  if(play)enable();
  if(name===project){if(play&&!running&&notes.some(isOn))start();return;}
  const state=sessions.get(name);
  if(!state)return;
  const version=++projectVersion;
  stop();
  sessions.set(project,{clips,bank,notes,bars,bar,bpm,swing,matched,solo,history,selected});
  project=name;ridge.close();addDiscoveries(name,state);
  ({clips,notes,bars,bpm,swing,bank=new Map(),bar=0,matched=false,solo=null,history=[]}=state);
  mix?.tempo(bpm);
  selected=null;repeat=false;pressed($('repeat'),false);
  drawRecords();examplesList();
  const preferred=project===exampleName&&byKey(countour.selected.key);
  choose(state.selected||preferred||clipFor(player.current)||clips[0]);
  setTab('score');ridge.open();
  try{
    await Promise.all(clips.map(clip=>prepare(clip,matched)));
    if(version!==projectVersion||!active)return;
    adjustments();
    if(play&&notes.some(isOn))playWhenReady();
  }catch(error){catchError(error);}
}
function toggleView(on){
  active=journey.sampling=on;document.body.classList.toggle('sampling',on);
  $('studio').hidden=!on;
  $('open-studio').querySelector('span').textContent=on?'done':'sampler';
  $('open-studio').setAttribute('aria-expanded',String(on));
  document.dispatchEvent(new Event('samplerview'));
}
function playWhenReady(){
  // Direct links can open before the browser has allowed audio.
  if(audio.state==='running')start();
  else{needsPlay=true;message('Press ▶ to start '+project);}
}
export async function open(){
  if(active)return;
  resume=!$('song').paused;$('song').pause();
  toggleView(true);
  addDiscoveries(project,{clips,notes,history});
  const firstVisit=!sessions.has(exampleName);
  if(firstVisit){
    enable();
    const version=++projectVersion;
    $('studio').inert=true;
    message('Opening '+exampleName+'…');
    try{
      const state=await loadCountour();
      if(!active||version!==projectVersion)return;
      countour=state;
      const {bars,bpm,swing,matched,solo}=state;
      sessions.set(exampleName,{bars,bpm,swing,matched,solo,clips:[],notes:[]});
    }catch(error){
      if(!active||version!==projectVersion)return;
      catchError(error);
    }finally{
      if(version===projectVersion)$('studio').inert=false;
    }
  }
  if(firstVisit&&sessions.has(exampleName)){
    loadExample(exampleName,true);
  }else{
    drawRecords();examplesList();
    choose(selected||clipFor(player.current)||clips[0]);
    setTab('score');ridge.open();
    const replay=project===exampleName&&notes.some(isOn);
    if(replay)enable();
    const version=projectVersion;
    Promise.all(clips.map(c=>updateSound(c))).then(()=>{
      if(replay&&active&&version===projectVersion)playWhenReady();
    });
  }
  frame=requestAnimationFrame(animate);
  requestAnimationFrame(showPins);
  if(innerWidth<=760)scrollTo({top:0,behavior:'instant'});
}
export function close(){
  if(!active)return;
  stop();ridge.close();cancelAnimationFrame(frame);mix?.disconnect();mix=null;detachDeck();
  pulse=false;wave.head(null);$('audition').querySelector('span').textContent='▶';
  projectVersion++;$('studio').inert=false;menus();toggleView(false);showPins();
  unload();full=null;loading++;wave.set(null,null);
  if(resume)$('song').play().catch(()=>{});
}
function playPlace(place){
  if(!journey.discovered(place))return;
  const clip=clipFor(records.find(r=>r.place===place)?.id);
  if(clip){choose(clip);hit(clip);}
}
function interceptLandmark(e){
  const landmark=e.target.closest('.order-pin,.hill-target,#listener');
  if(!landmark)return false;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat)playPlace(landmark.dataset.place||landmark.id);
  return true;
}
document.addEventListener('clocktap',()=>{if(active)playPlace('clock-reward');});
window.addEventListener('click',e=>{if(active)interceptLandmark(e);},true);
window.addEventListener('keydown',e=>{
  if(!active||$('studio').inert||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('select,textarea,[contenteditable]'))return;
  if((e.key==='Enter'||e.key===' ')&&interceptLandmark(e))return;
  const c=byKey(e.key.toUpperCase());
  if(c){
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat)hit(c,true,e.timeStamp);
  }else if(e.code==='Space'&&!e.target.matches('button:focus-visible,input:focus-visible')){
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat){if(running)stop();else if(notes.some(isOn))start();else audition();}
  }else if(e.key==='Escape'){
    e.stopImmediatePropagation();close();$('open-studio').focus({preventScroll:true});
  }
},true);
window.addEventListener('resize',()=>{if(active)wave.draw();});
new MutationObserver(()=>{if(active)wave.draw();}).observe(document.body,{attributeFilter:['class']});

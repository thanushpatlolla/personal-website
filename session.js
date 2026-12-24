// A session file is a score. It references only named recordings on this site.
// Neither the original audio nor any rendered samples are written into it.
import {isOn} from './steps.js';
import {records, defaults, original, previewWindow, getSource, slice, prepare} from './instrument.js';

const check=condition=>{if(!condition)throw new Error('Invalid landscape score');};
const bounded=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
const limits={
  soften:[0,1],speed:[.5,1.5],pitch:[-12,12],volume:[0,1.5],pan:[-1,1],lowpass:[200,11000],
  highpass:[25,2400],attack:[.002,.8],release:[.005,2],echo:[0,1],space:[0,1]
};
export function scoreFile({clips,notes,bars,bpm,swing,matched,solo,selected}){
  const rows=clips.map(c=>{
    const fields=Object.fromEntries(Object.keys(defaults).map(k=>[k,c[k]]));
    return {...fields,id:c.id,key:c.key,start:c.start,length:c.length,extra:!!c.extra,opening:c.role==='opening',full:!!c.raw};
  });
  return JSON.stringify({landscape:1,clips:rows,notes:notes.filter(isOn),
    inactive:notes.filter(n=>n.off),bars,bpm,swing,matched,solo,selected:selected.key});
}
export function parseScore(text){
  check(typeof text==='string'&&text.length<=512000);
  const {landscape,clips:rows,notes,inactive=[],bars,bpm,swing,matched,solo,selected}=JSON.parse(text);
  check(landscape===1&&Array.isArray(rows)&&rows.length>=1&&rows.length<=26);
  check(Number.isInteger(bars)&&bounded(bars,1,8)&&bounded(bpm,55,165)&&bounded(swing,0,.4));
  check(Array.isArray(notes)&&Array.isArray(inactive)&&notes.length+inactive.length<=bars*16*rows.length&&typeof matched==='boolean');
  const keys=new Set(),seen=new Set(),steps=new Set();
  const clips=rows.map(row=>{
    const {id,key,start,length,extra,full}=row;
    const record=original(id);
    check(record&&typeof key==='string'&&/^[A-Z]$/.test(key)&&!keys.has(key));
    check(typeof extra==='boolean'&&typeof full==='boolean');
    check(bounded(start,0,600)&&bounded(length,.039999,12.000001));
    if(!full)check(previewWindow(row));
    if(!extra){check(!seen.has(id));seen.add(id);}
    keys.add(key);
    const clip={...record,key,start,length,extra,role:extra?(row.opening&&id==='minimum'?'opening':'cut '+key):record.role};
    // Projects saved before the soften control used the unmodified envelope.
    if(!('soften' in row))row.soften=0;
    for(const k of Object.keys(defaults)){
      check(limits[k]?bounded(row[k],...limits[k]):typeof row[k]==='boolean');
      clip[k]=row[k];
    }
    return clip;
  });
  check(keys.has(selected)&&(solo==null||keys.has(solo)));
  check(clips.every(c=>seen.has(c.id)));
  check(records.every(r=>seen.has(r.id)||!keys.has(r.key)));
  const phrase=notes.concat(inactive).map(({key,step,pitch,level,ridge},i)=>{
    check(keys.has(key)&&Number.isInteger(step)&&bounded(step,0,bars*16-1));
    check(bounded(level,.1,1.4)&&Number.isInteger(pitch)&&bounded(pitch,-12,12));
    check(!steps.has(key+step));steps.add(key+step);
    check(ridge==null||ridge===0||ridge===1);
    return {key,step,pitch,level,ridge,...(i>=notes.length?{off:true}:{})};
  });
  return {clips,notes:phrase,bars,bpm,swing,matched,solo,selected:clips.find(c=>c.key===selected),
    full:clips.filter((_,i)=>rows[i].full)};
}
export async function restoreScore(state,valid){
  // Decode one recording at a time, even when many cuts reference it.
  for(const record of records){
    const group=state.full.filter(c=>c.id===record.id);
    if(!group.length)continue;
    const audio=await getSource(record.id);
    if(!valid())throw new DOMException('Cancelled','AbortError');
    for(const clip of group){
      check(clip.start+clip.length<=audio.duration+.002);
      clip.raw=slice(audio,clip.start,clip.length);
    }
  }
  await Promise.all(state.clips.map(clip=>prepare(clip,state.matched)));
}

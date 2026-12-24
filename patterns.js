import {parseScore} from './session.js';
import {rate} from './instrument.js';

export const exampleName='Countour';

// Only the six master-sourced cuts need a cache. They are stored in project
// order, left then right, as lossless 24 kHz float samples before processing.
// The other four use the same short previews as an imported project.
export function countourState(json,buffer){
  const state=parseScore(json);
  let offset=0;
  for(const clip of state.full){
    const frames=Math.round(clip.length*rate);
    clip.raw=Array.from({length:2},()=>{
      const channel=new Float32Array(buffer,offset,frames);
      offset+=channel.byteLength;
      return channel;
    });
  }
  if(offset!==buffer.byteLength)throw new Error('Unexpected Countour cut data');
  return state;
}

export async function loadCountour(){
  const [score,cuts]=await Promise.all([fetch('/assets/countour.json'),fetch('/assets/cuts/countour.f32')]);
  if(!score.ok||!cuts.ok)throw new Error('Could not load Countour');
  return countourState(await score.text(),await cuts.arrayBuffer());
}

// Copy whole record groups (including secondary keys) only when first found.
// Never rebuild a part the player has already edited, muted, or removed.
export function addCountourParts(score,state,found){
  const used=new Set(state.clips.map(c=>c.key));
  const known=new Set(state.clips.map(c=>c.id));
  const added=new Map();
  const reserved=new Set(score.clips.map(c=>c.key));
  for(const clip of score.clips){
    if(known.has(clip.id)||!found(clip))continue;
    // An earlier duplicate may already use an extra key such as G or H.
    const key=used.has(clip.key)
      ? [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(k=>!used.has(k)&&!reserved.has(k))
      : clip.key;
    if(!key)continue;
    used.add(key);
    added.set(clip.key,key);
    state.clips.push({...clip,key});
  }
  if(!added.size)return;
  const parts=score.notes.filter(n=>added.has(n.key)).map(n=>({...n,key:added.get(n.key)}));
  state.notes.push(...parts);
  // Undoing a previous grid edit must not also erase a later discovery.
  for(const snapshot of state.history||[])snapshot.notes.push(...parts.map(n=>({...n})));
}

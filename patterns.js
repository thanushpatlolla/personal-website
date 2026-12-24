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

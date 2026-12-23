/* Offline clip processing. Work on short cuts, never on the whole song. */
'use strict';
const rate=24000;

// Pitch-class energy in the selected passage. A short phrase can suggest
// several keys, so use the closest useful shift and leave fine tuning editable.
function matchPitch(channels){
  const x=channels[0],n=512,decimate=8;
  const frame=new Float64Array(n),chroma=new Float64Array(12);
  const hop=Math.max(1200,Math.floor(x.length/28));
  for(let start=0;start<x.length;start+=hop){
    for(let i=0;i<n;i++){
      let sum=0;
      for(let j=0;j<decimate;j++)sum+=x[start+i*decimate+j]||0;
      frame[i]=sum*(.5-.5*Math.cos(2*Math.PI*i/n));
    }
    const power=[];
    for(let note=35;note<=85;note++){
      const a=2*Math.cos(2*Math.PI*440*2**((note-69)/12)*decimate/rate);
      let p=0,q=0;
      for(const s of frame){const y=s+a*p-q;q=p;p=y;}
      power[note]=Math.sqrt(Math.max(0,p*p+q*q-a*p*q));
    }
    for(let note=36;note<=84;note++){
      const v=power[note];
      if(v>power[note-1]&&v>=power[note+1])chroma[note%12]+=v;
    }
  }
  if(!chroma.some(v=>v>1e-6))return 0;
  const profile=[1,-.85,.55,-.75,.83,.42,-.72,.94,-.73,.76,-.69,.45];
  let best=-Infinity,shift=0;
  for(let s=-6;s<=5;s++){
    let score=0;
    for(let k=0;k<12;k++)score+=chroma[k]*(profile[(k+s-7+24)%12]-.032*Math.abs(s));
    if(score>best){best=score;shift=s;}
  }
  return shift;
}

// Waveform-similarity overlap-add. Match both stereo channels at the same
// offset. Playback at the pitch ratio afterward restores the chosen duration.
function stretch(input,ratio){
  if(Math.abs(1-ratio)<.0001)return input;
  const len=input[0].length,size=Math.round(len*ratio);
  const out=input.map(()=>new Float32Array(size));
  const hop=720,overlap=384,search=192;
  for(let pos=0;pos<size;pos+=hop){
    const target=Math.round(pos/ratio);
    let src=target;
    const count=Math.min(overlap,size-pos);
    if(pos){
      let best=-Infinity;
      for(let j=Math.max(0,target-search);j<=Math.min(len-count,target+search);j+=2){
        let dot=0,norm=1e-7;
        for(let k=0;k<count;k+=4){
          const v=input[0][j+k];dot+=out[0][pos+k]*v;norm+=v*v;
        }
        const score=dot/Math.sqrt(norm)-.0002*Math.abs(j-target);
        if(score>best){best=score;src=j;}
      }
    }
    for(let c=0;c<input.length;c++){
      const dest=out[c],data=input[c];
      const end=Math.min(hop+overlap,size-pos,len-src);
      for(let j=0;j<end;j++){
        const fade=pos&&j<overlap?j/overlap:1;
        dest[pos+j]=data[src+j]*fade+dest[pos+j]*(1-fade);
      }
    }
  }
  return out;
}

function processCut({samples,speed,pitch,match,drums}){
  const shift=match&&!drums?matchPitch(samples):0;
  const ratio=2**((pitch+shift)/12);
  let energy=0,peak=0;
  for(const x of samples)for(const y of x){energy+=y*y;peak=Math.max(peak,Math.abs(y));}
  const rms=Math.sqrt(energy/(samples.length*samples[0].length));
  const gain=Math.min(3,.118/(rms+.0001),.82/(peak+.0001));
  return {data:stretch(samples,ratio/speed),gain,shift,ratio};
}
if(typeof module!=='undefined')module.exports={processCut,matchPitch};
else self.onmessage=({data})=>{
  const out=processCut(data);
  self.postMessage({...out,ticket:data.ticket},out.data.map(a=>a.buffer));
};

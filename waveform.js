import {clamp,rate} from './instrument.js';
const $=id=>document.getElementById(id);
const clock=t=>Math.floor(t/60)+':'+(t%60).toFixed(3).padStart(6,'0');
const minLength=.04, maxLength=12;
function amplitudes(channel,start,end,n){
  const peaks=new Float32Array(n);
  const width=(end-start)/n;
  for(let i=0;i<n;i++){
    let v=0;
    for(let j=Math.floor(start+i*width);j<start+(i+1)*width;j++)v=Math.max(v,Math.abs(channel[j]||0));
    peaks[i]=v;
  }
  return peaks;
}
// Locate rising edges at 5 ms intervals. A bit of pre-roll preserves the attack.
function hits(samples,from,to){
  const hop=120,points=[];
  let floor=0,peak=0;
  for(let i=Math.max(hop,Math.floor(from*rate)-3600);i<to*rate;i+=hop){
    let energy=0;
    for(let j=i;j<i+hop;j++)energy+=(samples[j]||0)**2;
    const rms=Math.sqrt(energy/hop),rise=Math.max(0,rms-floor*1.24);
    if(i>=from*rate){
      const at=Math.max(0,i/rate-.006),last=points.at(-1);
      if(!last||last.at<at-.07)points.push({at,rise});
      else if(last.rise<rise)Object.assign(last,{at,rise});
      peak=Math.max(peak,rise);
    }
    floor=.71*floor+.29*rms;
  }
  return points.filter(x=>x.rise>Math.max(.002,peak*.16)).map(x=>x.at);
}
function setup(canvas){
  const d=window.devicePixelRatio||1;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  const ctx=canvas.getContext('2d');ctx.scale(d,d);
  const style=getComputedStyle(canvas);
  return {ctx,w,h,ink:style.color,accent:style.getPropertyValue('--accent')};
}
export function waveEditor(change){
  const wave=$('wave'),overview=$('overview'),low=$('in-point'),high=$('out-point');
  let clip,audio,start=0,span=6,summary,signal,drag;
  const playhead=document.createElement('i');
  playhead.id='needle';playhead.hidden=true;wave.after(playhead);
  function head(progress){
    playhead.hidden=progress==null||!audio;
    if(!playhead.hidden)playhead.style.left=((clip.start+clip.length*progress-start)*100/span)+'%';
  }
  function center(){
    start=clamp(clip.start+(clip.length-span)/2,0,audio.duration-span);
  }
  function set(item,source){
    clip=item;drag=null;head(null);
    if(audio!==source){
      audio=source;signal=audio?.getChannelData(0);
      summary=audio?amplitudes(signal,0,signal.length,1050):null;
    }
    if(audio){
      span=Math.min(audio.duration,Math.max(2,clip.length*3.6));
      center();
    }
    draw();
  }
  function draw(){
    if(!clip||!wave.clientWidth)return;
    const {ctx,w,h,ink,accent}=setup(wave),ov=setup(overview);
    const a=clip.start,b=a+clip.length;
    $('times').textContent=clock(a)+' – '+clock(b);
    for(const el of [low,high,overview,$('prev-hit'),$('next-hit'),$('zoom-in'),$('zoom-out')])el.disabled=!audio;
    if(!audio)return;
    low.min=Math.max(0,b-maxLength);low.max=b-minLength;low.value=a;
    high.min=a+minLength;high.max=Math.min(a+maxLength,audio.duration);high.value=b;
    overview.setAttribute('aria-valuemax',audio.duration.toFixed(2));
    overview.setAttribute('aria-valuenow',a.toFixed(2));
    overview.setAttribute('aria-valuetext',clock(a));
    const x=t=>(t-start)/span*w,x1=x(a),x2=x(b);
    const peaks=amplitudes(signal,start*rate,(start+span)*rate,Math.floor(w/2));
    const peak=Math.max(.08,...peaks);
    ctx.fillStyle=accent;ctx.globalAlpha=.115;ctx.fillRect(x1,0,x2-x1,h);
    ctx.fillStyle=ink;
    peaks.forEach((p,i)=>{
      const l=i*w/peaks.length,v=Math.max(.62,p/peak*(h*.47));
      ctx.globalAlpha=l<x1||l>x2?.31:1;
      ctx.fillRect(l,h/2-v,1.38,v*2);
    });
    ctx.fillStyle=accent;ctx.globalAlpha=1;
    for(const [x,d] of [[x1,1],[x2,-1]]){
      ctx.fillRect(x-1,0,2,h);
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+d*8,0);ctx.lineTo(x,9);ctx.fill();
      ctx.fillRect(x,h-4,d*5,4);
    }
    ov.ctx.fillStyle=ov.ink;
    const ox=t=>t/audio.duration*ov.w;
    summary.forEach((p,i)=>{
      const v=Math.max(.6,p*(ov.h*.46)),left=i*ov.w/summary.length;
      ov.ctx.globalAlpha=left<ox(start)||left>ox(start+span)?.35:.9;
      ov.ctx.fillRect(left,ov.h/2-v,ov.w/summary.length,v*2);
    });
    ov.ctx.globalAlpha=1;ov.ctx.fillStyle=ov.accent;
    ov.ctx.fillRect(ox(a),0,Math.max(2,ox(b)-ox(a)),ov.h);
  }
  function move(which,t,final){
    if(!audio)return;
    const end=clip.start+clip.length;
    if(which==='left'){
      clip.start=clamp(t,Math.max(0,end-maxLength),end-minLength);clip.length=end-clip.start;
    }else if(which==='right'){
      clip.length=clamp(t-clip.start,minLength,Math.min(maxLength,audio.duration-clip.start));
    }else clip.start=clamp(t,0,audio.duration-clip.length);
    if(which==='seek'||(!drag&&(start>clip.start||start+span<clip.start+clip.length)))center();
    draw();
    if(final)change(audio);
  }
  function xAt(e){
    const r=e.currentTarget.getBoundingClientRect();
    return clamp((e.clientX-r.left)/r.width,0,1);
  }
  function target(e){
    const t=start+xAt(e)*span;
    const dl=Math.abs(t-clip.start),dr=Math.abs(t-clip.start-clip.length);
    if(Math.min(dl,dr)*wave.clientWidth/span<(e.pointerType==='touch'?21:10))return dl<dr?'left':'right';
    return t>clip.start&&t<clip.start+clip.length?'inside':'jump';
  }
  for(const canvas of [wave,overview]){
    canvas.onpointerdown=e=>{
      if(!audio||e.button!==0||!e.isPrimary)return;
      const which=canvas===overview?'seek':target(e);
      canvas.setPointerCapture(e.pointerId);
      drag={which,offset:which==='inside'?start+xAt(e)*span-clip.start:0};
      canvas.onpointermove(e);
    };
    canvas.onpointermove=e=>{
      if(!audio||!e.isPrimary)return;
      if(drag&&canvas.hasPointerCapture(e.pointerId)){
        const {which,offset}=drag;
        move(which,canvas===overview?xAt(e)*audio.duration:start+xAt(e)*span-offset,false);
      }else if(canvas===wave)wave.style.cursor=({left:'ew-resize',right:'ew-resize',inside:'grab',jump:'crosshair'})[target(e)];
    };
    canvas.onlostpointercapture=()=>{
      if(!drag)return;
      drag=null;
      if(clip.start<start||clip.start+clip.length>start+span)center();
      draw();change(audio);
    };
  }
  for(const [el,which] of [[low,'left'],[high,'right']]){
    el.oninput=()=>move(which,+el.value,false);
    el.onchange=()=>change(audio);
    el.onfocus=()=>wave.dataset.active=which;
    el.onblur=()=>delete wave.dataset.active;
  }
  overview.onkeydown=e=>{
    if(!audio||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    move('seek',e.key==='Home'?0:e.key==='End'?audio.duration:clip.start+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?5:.25),true);
  };
  for(const dir of [1,-1]){
    $(dir===1?'next-hit':'prev-hit').onclick=()=>{
      if(!audio)return;
      const from=dir===1?clip.start+.035:Math.max(0,clip.start-6);
      const to=dir===1?Math.min(audio.duration,clip.start+6):clip.start-.035;
      const points=hits(signal,from,to);
      move('seek',points.at(dir===1?0:-1)??clip.start+dir*.12,true);
    };
    $(dir===1?'zoom-in':'zoom-out').onclick=()=>{
      if(!audio)return;
      span=clamp(span*2**(-dir),clip.length*1.1,Math.min(32,audio.duration));
      center();draw();
    };
  }
  return {set,draw,head};
}

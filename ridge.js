// Read the same unwarped landmark coordinates used by the photo hit areas.
// The contour sets intervals, never timing. Window size and melting must not
// rewrite a recorded phrase. The moving light follows the *rendered* contour.
const $=id=>document.getElementById(id);
export function profile(points){
  const heights=[];
  const [first]=points[0],[last]=points.at(-1);
  const lo=Math.min(...points.map(p=>p[1])),hi=Math.max(...points.map(p=>p[1]));
  for(let i=0;i<16;i++){
    const x=first+(i+.5)/16*(last-first);
    const j=points.findIndex(p=>p[0]>=x);
    const [x0,y0]=points[j-1],[x1,y1]=points[j];
    heights.push((hi-y0-(y1-y0)*(x-x0)/(x1-x0))/(hi-lo||1));
  }
  return heights;
}
export function ridgeEditor(onClick,onTrace,onMode,onRetune){
  const sites=['peak-photo','valley-hint'].map(id=>{
    const target=document.querySelector('.hill-target[data-place="'+id+'"]');
    return {id,target,outline:target?.nextElementSibling,points:target?JSON.parse(target.dataset.profile):[]};
  });
  let active=false,index=0,degrees=[],bar=0,buttons=[],last,previous;
  const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
  dot.setAttribute('r',4);dot.setAttribute('class','traveller');
  function set(which){
    index=which;dot.remove();last=null;onMode();
  }
  $('map').onclick=()=>{
    active=!active;
    set(index);
  };
  $('saddle').onclick=()=>set(1);
  $('crest').onclick=()=>set(0);
  $('retune').onclick=()=>onRetune(index,degrees);
  $('scatter').onclick=()=>{
    const steps=index?[0,3,6,10,14]:[0,4,7,9,12,15];
    onTrace(steps.map(i=>({ridge:index,step:i+bar*16,pitch:degrees[i],level:i%4?.72:1})));
  };
  function show(clip,notes,currentBar,visible){
    dot.remove();last=null;bar=currentBar;
    // Both silhouettes are visible terrain. They never grant their records.
    const allowed=sites.map(s=>s.points.length>1);
    $('map').hidden=!allowed.some(Boolean);
    if(!visible||$('map').hidden)active=false;
    $('map').textContent=active?'grid ↙':'ridge ↗';
    $('ridge').hidden=!active;$('roll').hidden=active;
    if(!active)return false;
    if(!allowed[index])index=1-index;
    const id=clip.key+'/'+bar;
    if(previous!==id){
      const n=notes.find(n=>n.key===clip.key&&Math.floor(n.step/16)===bar&&!n.off&&n.ridge!=null);
      if(n&&allowed[n.ridge])index=n.ridge;
      previous=id;
    }
    $('retune').disabled=!notes.some(n=>n.key===clip.key&&!n.off&&Math.floor(n.step/16)===bar);
    const site=sites[index];
    const h=profile(site.points);
    const choices=[-5,-3,0,2,4,7,9];
    degrees=h.map(y=>choices[Math.round(6*y)]);
    const melody=$('melody');
    $('crest').disabled=!allowed[0];$('saddle').disabled=!allowed[1];
    $('crest').setAttribute('aria-pressed',String(!index));$('saddle').setAttribute('aria-pressed',String(!!index));
    melody.querySelector('path').setAttribute('d',h.map((y,i)=>(i?'L':'M')+(10+i*20)+' '+(84-y*68)).join(' '));
    for(const b of buttons)b.remove();
    buttons=h.map((y,i)=>{
      const b=document.createElement('button');
      const step=bar*16+i;
      const n=notes.find(n=>n.key===clip.key&&n.step===step);
      b.style.setProperty('--rise',(84-y*68)+'%');
      const pitch=n?.pitch??degrees[i];
      b.setAttribute('aria-pressed',String(!!n&&!n.off));
      b.setAttribute('aria-label',clip.role+' · '+(i+1)+' · '+pitch+' semitones'+(n?.off?' · off':''));
      if(n&&!n.off)b.dataset.pitch=(pitch>0?'+':'')+pitch;
      b.title=b.getAttribute('aria-label');
      b.dataset.step=step;
      b.onclick=e=>{
        onClick(step,degrees[i],index);
        if(!e.detail)buttons[i].focus({preventScroll:true});
      };
      melody.append(b);
      return b;
    });
    dot.style.visibility='hidden';site.target.parentNode.append(dot);
    return true;
  }
  function step(n){
    if(!active||!dot.isConnected)return;
    if(n<0){dot.style.visibility='hidden';return;}
    dot.style.visibility='visible';
    const line=sites[index].outline;
    const p=line.getPointAtLength(line.getTotalLength()*((n%16)+.5)/16);
    dot.setAttribute('cx',p.x);dot.setAttribute('cy',p.y-3);
    const button=buttons[n%16];
    last?.classList.remove('playing');button.classList.add('playing');last=button;
  }
  return {show,step,open:()=>{previous=null;active=true;onMode();},
    close:()=>{dot.remove();active=false;previous=null;}};

}

/* A photo-space landmark follows the exact rendered landscape deformation. */
(() => {
  const api=window.melting,photo=document.querySelector('#mountain-photo');if(!api)return;
  const touch=matchMedia('(hover: none)');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const music=document.querySelector('#music-toggle');
  function landmark(config){
  const hasCard=!!config.src;
  const pad=window.sampler.forPlace(config.id);
  const ns='http://www.w3.org/2000/svg',layer=document.createElementNS(ns,'svg');
  layer.classList.add('hill-ui','hill-layer');layer.setAttribute('aria-label','Landscape photo');
  const target=document.createElementNS(ns,'path');target.classList.add('hill-target');
  target.dataset.pad=config.id;
  target.setAttribute('tabindex','0');target.setAttribute('role','button');target.setAttribute('aria-label',hasCard?'Open '+config.label:config.label);
  if(hasCard){target.setAttribute('aria-expanded','false');target.setAttribute('aria-controls',config.id);}else target.setAttribute('aria-pressed','false');
  const outline=document.createElementNS(ns,'path');outline.classList.add('hill-outline');
  layer.append(target,outline);document.body.append(layer);
  let hint;
  if(config.hint){
    hint=document.createElementNS(ns,'g');hint.classList.add('lake-hint');hint.setAttribute('aria-hidden','true');
    for(const [text,y] of [[config.hintLabel||'?',-25],['⌄',-16]]){
      const label=document.createElementNS(ns,'text');label.textContent=text;
      if(config.hintLabel&&text===config.hintLabel)label.style.fontSize='12px';
      label.setAttribute('y',y);label.setAttribute('text-anchor','middle');hint.append(label);
    }
    layer.append(hint);
  }
  const card=document.createElement('aside');card.id=config.id;card.className='hill-ui hill-photo';card.hidden=true;
  card.setAttribute('role','dialog');card.setAttribute('aria-label',config.label);
  if(hasCard)card.innerHTML=`<button class="hill-close" aria-label="Close photograph" type="button">×</button><img src="${config.src}" alt="${config.alt}"><span class="hill-caret" aria-hidden="true"></span>`;
  if(hasCard){
    const caption=document.createElement('div');caption.className='hill-caption';caption.textContent=pad.caption;
    card.prepend(caption);card.classList.add('has-caption');
    document.body.append(card);
    window.photoJourney.addFullscreen(card);
  }
  const dot=document.createElementNS(ns,'circle');
  if(!hasCard){
    dot.setAttribute('r',3.5);dot.setAttribute('fill','#fff6da');
    dot.setAttribute('pointer-events','none');dot.style.opacity='0';layer.append(dot);
  }
  let open=false,focused=false,hover=false,started=0;
  function show(value){
    if(value&&!window.photoJourney.open(config.id))return;
    open=value;
    if(open)config.action();
    if(!hasCard){
      started=performance.now();
      target.setAttribute('aria-pressed',String(open));
      target.setAttribute('aria-label',open?'a local minimum':config.label);
      hint.firstChild.textContent=open?'a local minimum':config.hintLabel;
      dot.style.opacity=open?'1':'0';
    }else{
      card.hidden=!open;
      target.setAttribute('aria-expanded',String(open));
      if(open)card.querySelector('.hill-close').focus({preventScroll:true});
    }
    update();
  }
  target.addEventListener('click',()=>show(!open));
  target.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)show(!open);}});
  target.addEventListener('pointerenter',()=>{hover=true;});target.addEventListener('pointerleave',()=>{hover=false;});
  target.addEventListener('focus',()=>{focused=true;});target.addEventListener('blur',()=>{focused=false;});
  if(hasCard)card.querySelector('.hill-close').addEventListener('click',()=>{show(false);target.focus({preventScroll:true});});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open&&!document.querySelector('#viewer').open){show(false);target.focus({preventScroll:true});}});
  document.addEventListener('click',e=>{if(open&&!card.contains(e.target)&&e.target!==target&&!e.target.closest('#viewer'))show(false);},true);
  function update(){
    const unlocked=window.photoJourney.canOpen(config.id);
    layer.style.display=unlocked&&!(config.id==='valley-hint'&&api.getState().clockStyle==='draped')?'':'none';
    target.setAttribute('tabindex',unlocked?'0':'-1');
    if(!unlocked)return;
    if(!api.getState().ready)return;
    const w=innerWidth,h=parseFloat(document.querySelector('#liquid-surface').style.height),scale=Math.max(w/photo.naturalWidth,h/photo.naturalHeight);
    // On portrait crops use the central saddle and pine, and keep the lake
    // reachable at the edge of the frame. Keep the original routes on desktop.
    const pw=photo.naturalWidth*scale,ph=photo.naturalHeight*scale;
    const x=w/2+(config.hint[0]-.5)*pw,y=h/2+(config.hint[1]-.5)*ph;
    let dx=0,dy=0,labelLeft=6;
    const saddle=config.id==='valley-hint'&&x>w-58;
    if(saddle){dx=(.519-config.hint[0])*pw;dy=-.011*ph;}
    if(config.id==='hill-photo'&&x>w-30){dx=(.475-config.hint[0])*pw;dy=.023*ph;}
    if(config.id==='lake-song'){
      const player=music.getBoundingClientRect();
      if(w>760&&y>player.top+scrollY-30)labelLeft=player.right+12;
      dx=Math.max(0,43-x);
      dy=Math.min(0,h-35-y);
      if(y+dy>player.top+scrollY-30&&x<player.right+20){
        if(w>760)dx=player.right+25-x;
        else dy=player.top+scrollY-40-y;
      }
    }
    if(config.id==='peak-photo')dx=Math.min(0,w-37-x);
    const map=([u,v])=>api.samplePoint(w/2+(u-.5)*pw+dx,h/2+(v-.5)*ph+dy);
    // The broad summit hit area formerly swallowed the neighboring saddle.
    const ridge=saddle?config.ridge.slice(2,-2):config.ridge;
    const compactPeak=config.id==='peak-photo'&&w/2+.270*pw>w-58;
    layer.setAttribute('viewBox',`0 0 ${w} ${h}`);layer.style.height=h+'px';
    const points=[];
    for(let j=0;j<ridge.length-1;j++)for(let i=0;i<=5;i++){const t=i/5,a=ridge[j],b=ridge[j+1];points.push(map([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]));}
    if(open&&!hasCard){
      // Damped oscillation along the very same polyline as the ridge.
      const t=reducedMotion.matches?2:(performance.now()-started)/1000;
      const k=(points.length-1)*(.5+.49*Math.exp(-3*t)*Math.cos(9*t));
      const i=Math.floor(k),a=points[i],b=points[i+1];
      dot.setAttribute('cx',a[0]+(k-i)*(b[0]-a[0]));
      dot.setAttribute('cy',a[1]+(k-i)*(b[1]-a[1])-4);
    }
    const path=points.map((p,i)=>(i?'L':'M')+p[0]+','+p[1]).join(' ');
    const bottomA=map(config.bottom[0]),bottomB=map(config.bottom[1]);
    const hitPath=compactPeak||saddle?'M'+map(config.hint).slice(0,2).join(',')+' m-5,-6 l10,12':null;
    target.style.strokeWidth=hitPath?'72px':w<=760?'54px':(config.hitPadding||56)*2+'px';
    target.setAttribute('d',hitPath||path+` L${bottomA[0]},${bottomA[1]} L${bottomB[0]},${bottomB[1]} Z`);
    const face=config.face||[];
    const facePoints=[];
    for(let j=0;j<face.length-1;j++)for(let i=0;i<=6;i++){const t=i/6,a=face[j],b=face[j+1];facePoints.push(map([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]));}
    const facePath=facePoints.map((p,i)=>(i?'L':'M')+p[0]+','+p[1]).join(' ');
    const revealed=window.photoJourney.showing(config.id);
    const highlighted=hover||focused||revealed;
    outline.setAttribute('d',path+' '+facePath);outline.classList.toggle('sounding',pad.playing);outline.style.opacity=highlighted||open?'1':'0';
    if(hint){
      const a=map(config.hint);
      if(revealed)pad.position(a[0],a[1]-8,labelLeft);
      hint.setAttribute('transform',`translate(${a[0]},${a[1]})`);
      hint.style.opacity=highlighted||(open&&!hasCard)?'1':touch.matches&&!open&&!window.photoJourney.reviewing?'.65':'0';
    }
    if(open&&hasCard){
      const a=map(config.anchor),cw=card.offsetWidth,ch=card.offsetHeight;
      const left=Math.max(12,Math.min(w-cw-12,a[0]-cw/2));
      card.style.left=left+'px';card.style.top=Math.max(scrollY+12,Math.min(scrollY+innerHeight-ch-12,a[1]-ch-15))+'px';
      card.style.setProperty('--caret-x',Math.max(14,Math.min(cw-14,a[0]-left))+'px');
    }
  }
  function tick(){if(!document.hidden)update();requestAnimationFrame(tick);}tick();
  }
  landmark({id:'valley-hint',action:()=>window.playMinimumSong(),label:'loss landscape?',hintLabel:'loss landscape?',hint:[.770,.558],
    ridge:[[.697,.547],[.717,.551],[.738,.556],[.756,.559],[.770,.558],[.786,.554],[.802,.547],[.817,.538],[.833,.528]],
    bottom:[[.825,.588],[.713,.590]]});
  landmark({id:'lake-song',hitPadding:72,hint:[.343,.847],anchor:[.343,.847],src:'/assets/lake-time.jpg',alt:'Vintage computers, game consoles and controllers scattered across a room',label:'time photograph and play Weird Fishes',action:()=>window.playLakeSong(),
    ridge:[[.300,.866],[.310,.860],[.322,.856],[.332,.850],[.343,.847],[.349,.852],[.359,.855],[.369,.862],[.380,.865]],
    bottom:[[.380,.886],[.300,.887]]});
  landmark({id:'hill-photo',action:()=>window.playValleySong(),hint:[.725,.713],label:'hiking photograph',src:'/assets/hill-memory.jpg',alt:'Hikers following a trail through a green mountain valley',
    ridge:[[.695,.752],[.709,.731],[.716,.718],[.718,.706],[.722,.703],[.728,.706],[.736,.710],[.746,.710],[.759,.703],[.773,.695]],
    face:[[.682,.799],[.699,.787],[.717,.773],[.736,.760],[.755,.745],[.773,.730]],bottom:[[.775,.755],[.695,.79]],anchor:[.725,.713]});
  landmark({id:'peak-photo',action:()=>window.playPeakSong(),hint:[.586,.529],label:'summit photograph',src:'/assets/peak-memory.jpg',alt:'The moon above a rocky summit with backpacks and weathered timbers',
    ridge:[[.497,.542],[.508,.547],[.522,.549],[.537,.547],[.551,.542],[.565,.536],[.574,.534],[.581,.528],[.586,.525],[.593,.529],[.601,.534],[.617,.537],[.638,.540]],
    bottom:[[.638,.590],[.510,.590]],anchor:[.586,.529]});
})();

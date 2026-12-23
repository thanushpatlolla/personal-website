/* The lake reveals a final clock easter egg. */
(() => {
  const api=window.melting;if(!api)return;
  const ns='http://www.w3.org/2000/svg',layer=document.createElementNS(ns,'svg');
  layer.classList.add('hill-ui','clock-clue');layer.setAttribute('aria-hidden','true');
  const cue=document.createElementNS(ns,'g');cue.classList.add('lake-hint');
  for(const [value,y] of [['?',-13],['⌄',-4]]){
    const text=document.createElementNS(ns,'text');text.textContent=value;
    text.setAttribute('y',y);text.setAttribute('text-anchor','middle');cue.append(text);
  }
  layer.append(cue);document.body.append(layer);
  const counter=document.querySelector('#photo-count');
  const card=document.createElement('aside');card.id='clock-reward';card.className='hill-ui hill-photo has-caption';
  card.hidden=true;card.setAttribute('role','dialog');card.setAttribute('aria-label','Two watches');
  card.innerHTML='<div class="hill-caption"><a class="congratulations-link" href="https://www.youtube.com/watch?v=oyFQVZ2h0V8" target="_blank" rel="noopener noreferrer">congratulations!</a></div><button class="hill-close" type="button" aria-label="Close watch photograph">×</button><img data-full="/assets/two-watches.webp" width="1800" height="2400" alt="Two silver wristwatches among pink wildflowers on the rocks"><span class="hill-caret" aria-hidden="true"></span>';
  document.body.append(card);
  window.photoJourney.addFullscreen(card);
  const clock=document.querySelector('#clock');
  const preview=window.photoJourney.preparePreview(card,clock);
  const awaitingDiscovery=()=>window.photoJourney.canOpen(card.id)&&!window.photoJourney.discovered(card.id);
  function showPhoto(){
    if(window.photoJourney.sampling||!card.hidden||!window.photoJourney.open(card.id))return;
    preview();
    card.hidden=false;update();
    document.dispatchEvent(new Event('clockreward'));
  }
  // Winding reveals the photo once. Later turns leave the photo and song alone.
  document.addEventListener('lakeactivate',()=>{card.hidden=true;update();});
  document.addEventListener('clockwind',()=>{if(awaitingDiscovery())showPhoto();});
  document.addEventListener('clocktap',showPhoto);
  clock.addEventListener('click',e=>{if(e.detail===0)showPhoto();});
  clock.addEventListener('keydown',e=>{
    if(e.repeat)return;
    if(e.key==='Enter'||e.key===' '||(awaitingDiscovery()&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)))showPhoto();
  });
  card.querySelector('.hill-close').addEventListener('click',()=>{
    card.hidden=true;clock.focus({preventScroll:true});
  });
  document.addEventListener('discoveryviewchange',()=>{if(window.photoJourney.reviewing)card.hidden=true;});
  document.addEventListener('pointerdown',event=>{
    if(!card.hidden&&!event.target.closest('#viewer,#clock-reward,#clock'))card.hidden=true;
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('#viewer').open)card.hidden=true;});
  function update(){
    const revealed=window.photoJourney.showing(card.id),armed=awaitingDiscovery();
    if(!revealed&&!armed&&card.hidden){cue.style.opacity='0';return;}
    const b=api.getClockBounds();if(!b)return;
    const h=parseFloat(document.querySelector('#liquid-surface').style.height);
    layer.setAttribute('viewBox',`0 0 ${innerWidth} ${h}`);layer.style.height=h+'px';
    const anchor=api.getClockCue();
    const cueScale=Math.max(.55,Math.min(1,(b.right-b.left)/265));
    cue.setAttribute('transform',`translate(${anchor.point[0]+72*cueScale},${anchor.point[1]-22*cueScale})`);
    const hint=armed&&(anchor.hovered||(!window.photoJourney.reviewing&&matchMedia('(hover: none)').matches));
    cue.style.opacity=hint&&!window.photoJourney.reviewing?'1':'0';
    if(revealed){
      const x=innerWidth<=760?b.left-16:anchor.point[0]+68;
      const y=innerWidth<=760?(b.top+b.bottom)/2:anchor.point[1]-34;
      window.photoJourney.pin(card.id,Math.max(136,x),Math.max(44,y),'congratulations!',clock);
    }
    if(!card.hidden){
      const cw=card.offsetWidth,ch=card.offsetHeight,cy=(b.top+b.bottom)/2;
      if(innerWidth<=760){
        card.style.left=(innerWidth-cw)/2+'px';
        card.style.top=Math.max(scrollY+56,b.bottom+28)+'px';
        return;
      }
      card.style.left=Math.max(12,Math.min(innerWidth-cw-12,b.right+18))+'px';
      const margin=counter.getBoundingClientRect().bottom+8;
      const top=Math.min(scrollY+innerHeight-ch-12,Math.max(scrollY+margin,cy-ch/2));
      card.style.top=top+'px';card.style.setProperty('--caret-y',Math.max(40,Math.min(ch-18,cy-top))+'px');
    }
  }
  function tick(){if(!document.hidden)update();requestAnimationFrame(tick);}tick();
})();

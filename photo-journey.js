/* The lake unlocks the clock. The order of the other discoveries is yours. */
(() => {
  const tracks={
    listener:'avalanches','valley-hint':'minimum','lake-song':'weird',
    'clock-reward':'daft','hill-photo':'valley','peak-photo':'peak'
  };
  const places=Object.keys(tracks);
  const discovered=new Set();
  const canOpen=id=>id!=='clock-reward'||discovered.has('lake-song');
  const counter=document.querySelector('#photo-count');
  const count=counter.querySelector('span');
  // Sweet Trip is already on the player. It has no landmark to unlock.
  const recordCount=()=>1+discovered.size;
  function updateCount(){
    const found=recordCount(),total=1+places.length;
    count.textContent=found+' / '+total;
    counter.setAttribute('aria-label','Show records, '+found+' of '+total+' found');
    counter.hidden=false;
  }
  updateCount();
  const pins=new Map();
  let reviewing=false,playing=null;
  function review(value){
    if(reviewing===value)return;
    reviewing=value;
    counter.setAttribute('aria-pressed',String(value));
    if(!value){
      for(const pin of pins.values())pin.remove();
      pins.clear();
    }
    document.dispatchEvent(new Event('discoveryviewchange'));
  }
  counter.addEventListener('click',()=>review(!reviewing));
  document.addEventListener('click',event=>{
    if(reviewing&&!window.photoJourney.sampling&&!counter.contains(event.target)&&
      !event.target.closest?.('.music,.order-pin,#open-studio'))review(false);
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')review(false);
  });
  const viewer=document.querySelector('#viewer');
  const image=viewer.querySelector('img');
  function keepClearOfPlayer(pin,y){
    const edge=window.photoJourney.sampling?165:68;
    pin.style.visibility=innerWidth<=760&&y-scrollY>innerHeight-edge?'hidden':'';
  }
  function updateScroll(){
    document.body.classList.toggle('past-clock',scrollY>102);
    for(const pin of pins.values())keepClearOfPlayer(pin,parseFloat(pin.style.top));
  }
  window.addEventListener('scroll',updateScroll,{passive:true});
  viewer.addEventListener('click',event=>{
    if(event.target===viewer||event.target.closest('.hill-close'))viewer.close();
  });
  window.photoJourney={
    canOpen,
    sampling:false,
    discovered:id=>discovered.has(id),
    get recordCount(){return recordCount();},
    get reviewing(){return reviewing;},
    showing:id=>reviewing&&discovered.has(id),
    nowPlaying(track){
      playing=track;
      for(const [id,pin] of pins)pin.classList.toggle('playing',tracks[id]===playing);
    },
    pin(id,x,y,caption,target){
      if(!reviewing||!discovered.has(id))return;
      let pin=pins.get(id);
      if(!pin){
        pin=document.createElement('button');
        pin.className='hill-ui order-pin';
        pin.dataset.place=id;
        pin.dataset.track=tracks[id];
        pin.classList.toggle('playing',tracks[id]===playing);
        const n=document.createElement('small');
        n.textContent=String([...discovered].indexOf(id)+2).padStart(2,'0');
        pin.append(n,caption);
        pin.addEventListener('click',()=>{
          review(false);
          if(id==='clock-reward')document.dispatchEvent(new Event('clocktap'));
          else if(id==='listener')document.dispatchEvent(new Event('pedalreplay'));
          else target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        });
        document.body.append(pin);
        pins.set(id,pin);
      }
      keepClearOfPlayer(pin,y);
      pin.style.left=x+'px';
      pin.style.top=y+'px';
    },
    open(id){
      if(!canOpen(id))return false;
      if(places.includes(id)&&!discovered.has(id)){
        discovered.add(id);
        updateCount();
        document.dispatchEvent(new Event('discoverychange'));
      }
      return true;
    },
    placeAbove(card,x,y){
      const cw=card.offsetWidth,ch=card.offsetHeight;
      const left=Math.max(12,Math.min(innerWidth-cw-12,x-cw/2));
      card.style.left=left+'px';
      card.style.top=Math.max(scrollY+12,Math.min(scrollY+innerHeight-ch-12,y-ch-15))+'px';
      card.style.setProperty('--caret-x',Math.max(14,Math.min(cw-14,x-left))+'px');
    },
    // Start only the small card image when a desktop visitor points at it.
    // The same loader runs on direct taps and keyboard activation.
    preparePreview(card,trigger){
      const image=card.querySelector('img');
      function load(){
        if(image.src||!canOpen(card.id))return;
        image.src=image.dataset.src||image.dataset.full.replace('/assets/','/assets/preview/').replace('.jpg','.webp');
        image.decode().catch(()=>{}); // The browser can still display it after a deferred decode.
      }
      trigger.addEventListener('pointerenter',load);
      trigger.addEventListener('focus',load);
      return load;
    },
    addFullscreen(card){
      const button=document.createElement('button');
      button.type='button';
      button.className='hill-expand';
      button.setAttribute('aria-label','Enlarge photograph');
      button.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 6V1H6 M10 1H15V6 M15 10V15H10 M6 15H1V10"/></svg>';
      button.addEventListener('click',()=>{
        viewer.dataset.photo=card.id;
        viewer.querySelector('.hill-caption').replaceWith(card.querySelector('.hill-caption').cloneNode(true));
        const photo=card.querySelector('img');
        // Keep the preview visible while the browser fetches the full photograph.
        image.src=photo.currentSrc||photo.src;
        if(photo.dataset.full){
          const full=new Image();
          full.src=photo.dataset.full;
          full.decode().then(()=>{
            if(viewer.open&&viewer.dataset.photo===card.id)image.src=full.src;
          }).catch(()=>{}); // A failed full-size request still leaves a usable preview.
        }
        image.alt=photo.alt;
        viewer.showModal();
      });
      card.append(button);
    }
  };
})();

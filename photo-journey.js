/* The lake unlocks the clock. The order of the other discoveries is yours. */
(() => {
  // This order defines permanent links. Keep it independent of display text.
  const tracks={
    listener:'avalanches','valley-hint':'minimum','lake-song':'weird',
    'clock-reward':'daft','hill-photo':'valley','peak-photo':'peak'
  };
  const places=Object.keys(tracks);
  const discovered=new Set();
  const canOpen=(id,seen=discovered)=>id!=='clock-reward'||seen.has('lake-song');
  // 6!/2 routes, numbered clockwise from 0°. Only build this on completion or arrival via a link.
  let routes;
  function orders(){
    if(routes)return routes;
    routes=[];
    function visit(path){
      if(path.size===places.length){routes.push([...path]);return;}
      for(const id of places){
        if(path.has(id)||!canOpen(id,path))continue;
        path.add(id);visit(path);path.delete(id);
      }
    }
    visit(new Set());
    return routes;
  }

  const counter=document.querySelector('#photo-count');
  const count=counter.querySelector('span');
  const share=document.querySelector('#share-order');
  const pins=new Map();
  let reviewing=false,playing=null,degree=null;
  function review(value){
    if(reviewing===value)return;
    reviewing=value;
    counter.setAttribute('aria-pressed',String(value));
    share.hidden=!value||degree===null;
    if(!value){
      for(const pin of pins.values())pin.remove();
      pins.clear();
    }
    document.dispatchEvent(new Event('discoveryviewchange'));
  }
  function updateCount(){
    counter.hidden=false;
    count.textContent=degree===null?discovered.size+' / '+places.length:degree+'°';
    counter.setAttribute('aria-label','Show discoveries, '+discovered.size+' of '+places.length+' found'+(degree===null?'':', '+degree+' degrees'));
    document.dispatchEvent(new Event('discoverychange'));
  }
  function readOrder(){
    const hash=window.location.hash;
    if(!/^#(0|[1-9]\d{0,2})$/.test(hash))return;
    const route=orders()[Number(hash.slice(1))];
    if(!route)return;
    degree=Number(hash.slice(1));
    discovered.clear();
    for(const id of route)discovered.add(id);
    review(false);
    updateCount();
    document.dispatchEvent(new Event('orderloaded'));
    review(true);
  }
  window.addEventListener('hashchange',readOrder);
  readOrder();
  let copied;
  share.addEventListener('click',async()=>{
    try{
      const address=new URL(window.location.href);
      address.hash=degree;
      await navigator.clipboard.writeText(address.href);
      share.classList.add('copied');
      share.setAttribute('aria-label','Link copied');
      clearTimeout(copied);
      copied=setTimeout(()=>{
        share.classList.remove('copied');
        share.setAttribute('aria-label','Copy link to this discovery order');
      },1800);
    }catch{window.prompt('Copy this link',window.location.href);}
  });
  counter.addEventListener('click',()=>review(!reviewing));
  document.addEventListener('click',event=>{
    if(reviewing&&!counter.contains(event.target)&&!share.contains(event.target)&&
      !event.target.closest?.('.music,.order-pin'))review(false);
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')review(false);
  });
  const viewer=document.querySelector('#viewer');
  const image=viewer.querySelector('img');
  function keepClearOfPlayer(pin,y){
    pin.style.visibility=innerWidth<=760&&y-scrollY>innerHeight-68?'hidden':'';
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
    get playlist(){return [...discovered].map(id=>tracks[id]);},
    discovered:id=>discovered.has(id),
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
        pin.classList.toggle('playing',tracks[id]===playing);
        const n=document.createElement('small');
        n.textContent=String([...discovered].indexOf(id)+1).padStart(2,'0');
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
        if(discovered.size===places.length){
          const order=[...discovered];
          degree=orders().findIndex(route=>route.every((place,i)=>place===order[i]));
          window.history.replaceState(window.history.state,'','#'+degree);
        }
        updateCount();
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

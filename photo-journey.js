/* The lake unlocks the clock. Review reuses the hover cues without replaying discoveries. */
(() => {
  const places=['peak-photo','hill-photo','lake-song','clock-reward','valley-hint','listener'];
  const discovered=new Set();
  const counter=document.querySelector('#photo-count');
  const count=counter.querySelector('span');
  let reviewing=false;
  function review(value){
    if(reviewing===value)return;
    reviewing=value;
    counter.setAttribute('aria-pressed',String(value));
    document.dispatchEvent(new Event('discoveryviewchange'));
  }
  counter.addEventListener('click',()=>review(!reviewing));
  document.addEventListener('click',event=>{
    if(reviewing&&!counter.contains(event.target))review(false);
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')review(false);
  });
  const viewer=document.querySelector('#viewer');
  const image=viewer.querySelector('img');
  const canOpen=id=>id!=='clock-reward'||discovered.has('lake-song');

  viewer.addEventListener('click',event=>{
    if(event.target===viewer||event.target.closest('.hill-close'))viewer.close();
  });
  window.photoJourney={
    canOpen,
    discovered:id=>discovered.has(id),
    get reviewing(){return reviewing;},
    showing:id=>reviewing&&discovered.has(id),
    open(id){
      if(!canOpen(id))return false;
      if(places.includes(id)&&!discovered.has(id)){
        discovered.add(id);
        counter.hidden=false;
        count.textContent=discovered.size+' / '+places.length;
        counter.setAttribute('aria-label','Show discoveries, '+discovered.size+' of '+places.length+' found');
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
        image.src=photo.src;
        image.alt=photo.alt;
        viewer.showModal();
      });
      card.append(button);
    }
  };
})();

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
    addFullscreen(card,video){
      const button=video?video.cloneNode(false):document.createElement('button');
      if(!video)button.type='button';
      button.className='hill-expand';
      button.setAttribute('aria-label',video?'Open congratulations video on YouTube':'Enlarge photograph');
      if(video)button.title='Open video on YouTube';
      button.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 6V1H6 M10 1H15V6 M15 10V15H10 M6 15H1V10"/></svg>';
      if(!video)button.addEventListener('click',()=>{
        viewer.dataset.photo=card.id;
        viewer.querySelector('.hill-caption').textContent=card.querySelector('.hill-caption').textContent;
        const photo=card.querySelector('img');
        image.src=photo.src;
        image.alt=photo.alt;
        viewer.showModal();
      });
      card.append(button);
    }
  };
})();

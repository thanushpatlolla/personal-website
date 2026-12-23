/* The lake unlocks the clock. Only the four photographs count. */
(() => {
  const photos=['peak-photo','hill-photo','lake-song','clock-reward'];
  const discovered=new Set();
  const counter=document.querySelector('#photo-count');
  const viewer=document.querySelector('#viewer');
  const image=viewer.querySelector('img');
  const canOpen=id=>id!=='clock-reward'||discovered.has('lake-song');

  viewer.addEventListener('click',event=>{
    if(event.target!==image)viewer.close();
  });
  window.photoJourney={
    canOpen,
    open(id){
      if(!canOpen(id))return false;
      if(photos.includes(id)&&!discovered.has(id)){
        discovered.add(id);
        counter.hidden=false;
        counter.textContent=discovered.size+' / '+photos.length;
        counter.setAttribute('aria-label',discovered.size+' of '+photos.length+' photos found');
        document.dispatchEvent(new Event('discoverychange'));
      }
      return true;
    },
    addFullscreen(card){
      const button=document.createElement('button');
      button.type='button';
      button.className='hill-expand';
      button.setAttribute('aria-label','View photograph full screen');
      button.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 6V1H6 M10 1H15V6 M15 10V15H10 M6 15H1V10"/></svg>';
      button.addEventListener('click',()=>{
        const photo=card.querySelector('img');
        image.src=photo.src;
        image.alt=photo.alt;
        viewer.showModal();
      });
      card.append(button);
    }
  };
})();

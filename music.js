/* Songs are added in discovery order, independently of the landmark count. */
(() => {
  const button=document.querySelector('#music-toggle'),audio=document.querySelector('#song');
  const status=document.querySelector('#music-status'),icon=document.querySelector('.record-play');
  const tracks={
    avalanches:{title:"Can’t Get Over Losing You",artist:'The Avalanches feat. Portraits Of Tracy',src:'cant-get-over-losing-you.opus',cover:'avalanches-cover.jpg',alt:'No Bad Memories album cover',start:8.607},
    minimum:{title:'Movement 7',artist:'Floating Points, Pharoah Sanders & London Symphony Orchestra',src:'movement-7.opus',cover:'promises-cover.jpg',alt:'Promises album cover',start:0},
    sweet:{title:'To All the Dancers of the World, a Round Form of Fantasy',artist:'Sweet Trip',src:'sweet-trip.opus',cover:'sweet-trip-cover.jpg',alt:'Velocity: Design: Comfort. album cover',start:46},
    peak:{title:'Nardis',artist:'Bill Evans Trio',src:'nardis.opus',cover:'explorations-cover.jpg',alt:'Explorations album cover',start:0},
    valley:{title:'Mysterons',artist:'Portishead',src:'mysterons.opus',cover:'dummy-cover.jpg',alt:'Dummy album cover',start:0},
    weird:{title:'Weird Fishes / Arpeggi',artist:'Radiohead',src:'weird-fishes.opus',cover:'in-rainbows-cover.jpg',alt:'In Rainbows album cover',start:7},
    daft:{title:'One More Time',artist:'Daft Punk',src:'one-more-time.opus',cover:'discovery-cover.jpg',alt:'Discovery album cover',start:27.4}
  };
  let current='sweet',pending=false,request=0;
  let discovered=['sweet'],mutedByUser=false;
  const controls=document.querySelector('.track-nav');
  const listener=document.querySelector('#listener');
  const pedal=document.querySelector('#pedal-photo');
  window.photoJourney.addFullscreen(pedal);
  function neighbor(step){
    const index=discovered.indexOf(current);
    return discovered[(index+step+discovered.length)%discovered.length];
  }
  const buttons=[['previous',-1],['next',1]];
  for(const [id,step] of buttons){
    document.getElementById(id).addEventListener('click',()=>{mutedByUser=false;select(neighbor(step),true);});
  }
  const listenerPick=()=>current==='avalanches'?'sweet':'avalanches';
  function updateNavigation(){
    if(!discovered.includes(current))discovered.push(current);
    controls.hidden=discovered.length<2;
    for(const [id,step] of buttons){
      const track=tracks[neighbor(step)];
      document.getElementById(id).title=track.artist+' — '+track.title;
    }
    const pick=tracks[listenerPick()];
    listener.title='♪ '+pick.artist+' — '+pick.title;
    listener.setAttribute('aria-label','Guitar pedal photo and play '+pick.title+' by '+pick.artist);
  }
  let pedalFrame;
  function positionPedal(){
    if(pedal.hidden)return;
    const b=listener.getBoundingClientRect();
    // When scrolled down on a phone, keep Snoopy and both controls in view.
    const beside=b.top<(pedal.classList.contains('beside')?250:230);
    pedal.classList.toggle('beside',beside);
    if(beside){
      const left=Math.min(innerWidth-pedal.offsetWidth-12,b.right+22);
      const counter=document.querySelector('#photo-count').getBoundingClientRect();
      const margin=left+pedal.offsetWidth>counter.left?counter.bottom+8:12;
      const top=Math.min(innerHeight-pedal.offsetHeight-12,Math.max(margin,b.top-pedal.offsetHeight/2));
      pedal.style.left=left+'px';
      pedal.style.top=scrollY+top+'px';
      pedal.style.setProperty('--caret-y',Math.max(46,b.top+b.height/2-top)+'px');
    }else{
      pedal.style.setProperty('--image-room',Math.floor(b.top-82)+'px');
      window.photoJourney.placeAbove(pedal,b.left+b.width/2,b.top+scrollY-8);
    }
    pedalFrame=requestAnimationFrame(positionPedal);
  }
  function showPedal(open){
    pedal.hidden=!open;
    listener.setAttribute('aria-expanded',String(open));
    updateListener();
    if(!open){cancelAnimationFrame(pedalFrame);return;}
    const img=pedal.querySelector('img');
    if(!img.src)img.src=img.dataset.src;
    positionPedal();
    pedal.querySelector('.hill-close').focus({preventScroll:true});
  }
  listener.addEventListener('click',()=>{
    window.photoJourney.open('listener');
    showPedal(pedal.hidden);
    select(listenerPick(),!mutedByUser);
  });
  document.addEventListener('pedalreplay',()=>{
    showPedal(true);
    select('avalanches',!mutedByUser);
  });
  function dismissPedal(){
    showPedal(false);
    if(!listener.hidden)listener.focus({preventScroll:true});
  }
  pedal.querySelector('.hill-close').addEventListener('click',dismissPedal);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!pedal.hidden&&!document.querySelector('#viewer').open)dismissPedal();
  });
  document.addEventListener('click',e=>{
    if(!pedal.hidden&&!e.target.closest('#pedal-photo,#listener,#viewer'))showPedal(false);
  },true);
  function updateListener(){
    const revealed=window.photoJourney.showing('listener');
    listener.classList.toggle('revealed',revealed);
    listener.hidden=!window.melting?.getState().ready||(pedal.hidden&&!revealed&&(audio.paused||audio.ended));
  }
  document.addEventListener('discoveryviewchange',updateListener);
  document.addEventListener('sceneready',updateListener);
  function sync(){
    const t=tracks[current],playing=!audio.paused&&!audio.ended;
    window.photoJourney.nowPlaying(playing?current:null);
    button.setAttribute('aria-pressed',String(playing));
    button.setAttribute('aria-label',`${playing?'Pause':'Play'} ${t.title} by ${t.artist}`);
    status.textContent='';icon.textContent=playing?'Ⅱ':'▶';
    updateListener();
    document.dispatchEvent(new Event('musicchange'));
  }
  async function select(key,autoplay=false){
    const resume=autoplay||(!audio.paused&&!audio.ended);
    if(autoplay&&key===current&&!audio.ended){
      try{await audio.play();return true;}
      catch{sync();status.textContent='· retry playback';return false;}
    }
    const ticket=++request,t=tracks[key];audio.pause();current=key;
    updateNavigation();
    const title=document.querySelector('.music-title');
    if(key==='sweet')title.innerHTML='To All the Dancers of the World,<br>a Round Form of Fantasy';
    else title.textContent=t.title;
    document.querySelector('.music-artist').replaceChildren(document.createTextNode(t.artist+' '),status);
    const cover=document.querySelector('.record-cover img');
    cover.addEventListener('load',()=>document.dispatchEvent(new Event('musicchange')),{once:true});
    cover.src='/assets/'+t.cover;cover.alt=t.alt;
    audio.src='/assets/'+t.src;audio.currentTime=t.start;sync();
    if(!resume)return ticket===request;
    try{await audio.play();return ticket===request;}
    catch{if(ticket===request){sync();status.textContent='· retry playback';}return false;}
  }
  function restore(){
    audio.pause();
    discovered=['sweet',...window.photoJourney.playlist];
    select(discovered[1]);
  }
  document.addEventListener('orderloaded',restore);
  if(window.photoJourney.playlist.length)restore();
  window.playPeakSong=()=>select('peak',!mutedByUser);
  window.playMinimumSong=()=>select('minimum',!mutedByUser);
  window.playSweetTrip=()=>select('sweet');
  updateNavigation();
  window.playValleySong=()=>select('valley',!mutedByUser);
  window.playLakeSong=()=>{document.dispatchEvent(new Event('lakeactivate'));return select('weird',!mutedByUser);};
  document.addEventListener('clockreward',()=>select('daft',!mutedByUser));
  button.addEventListener('click',async()=>{
    if(!audio.paused){mutedByUser=true;audio.pause();return;}
    if(pending)return;
    mutedByUser=false;pending=true;status.textContent='· loading';
    try{if(audio.ended||audio.currentTime<tracks[current].start)audio.currentTime=tracks[current].start;await audio.play();}
    catch{sync();status.textContent='· retry playback';}finally{pending=false;}
  });
  // Space toggles playback on the page; focused controls keep their own keys.
  document.addEventListener('keydown',event=>{
    if(document.querySelector('#viewer[open]')||event.key!==' '||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    if(event.target.closest('button,a,input,textarea,select,summary,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="slider"]'))return;
    event.preventDefault();
    if(!event.repeat)button.click();
  });
  for(const event of ['playing','pause','ended'])audio.addEventListener(event,sync);
  audio.addEventListener('error',()=>{sync();status.textContent='· audio unavailable';});
})();

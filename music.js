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
  const discovered=['sweet'];
  const controls=document.querySelector('.track-nav');
  const listener=document.querySelector('#listener');
  function neighbor(step){
    const index=discovered.indexOf(current);
    return discovered[(index+step+discovered.length)%discovered.length];
  }
  const buttons=[['previous',-1],['next',1]];
  for(const [id,step] of buttons){
    document.getElementById(id).addEventListener('click',()=>select(neighbor(step),true));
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
    listener.setAttribute('aria-label','Play '+pick.title+' by '+pick.artist);
  }
  listener.addEventListener('click',()=>{
    window.photoJourney.open('listener');
    select(listenerPick(),true);
  });
  function updateListener(){
    const revealed=window.photoJourney.showing('listener');
    listener.classList.toggle('revealed',revealed);
    listener.hidden=!window.melting?.getState().ready||(!revealed&&(audio.paused||audio.ended));
  }
  document.addEventListener('discoveryviewchange',updateListener);
  function sync(){
    const t=tracks[current],playing=!audio.paused&&!audio.ended;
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
  window.playPeakSong=()=>select('peak',true);
  window.playMinimumSong=()=>select('minimum',true);
  window.playSweetTrip=()=>select('sweet');
  updateNavigation();
  window.playValleySong=()=>select('valley',true);
  window.playLakeSong=()=>{document.dispatchEvent(new Event('lakeactivate'));return select('weird',true);};
  let clockArmed=false;
  document.addEventListener('lakeactivate',()=>{clockArmed=true;});
  function playClockSong(){
    if(!clockArmed)return;
    clockArmed=false;
    if(!window.photoJourney.open('clock-reward'))return;
    document.dispatchEvent(new Event('clockreward'));
    select('daft',true);
  }
  const clock=document.querySelector('#clock');
  document.addEventListener('clockwind',playClockSong);
  clock.addEventListener('click',e=>{if(e.detail===0)playClockSong();});
  clock.addEventListener('keydown',e=>{if(['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))playClockSong();});
  button.addEventListener('click',async()=>{
    if(pending)return;if(!audio.paused){audio.pause();return;}pending=true;status.textContent='· loading';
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

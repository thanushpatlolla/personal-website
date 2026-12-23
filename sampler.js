// A local instrument sketch. Each landmark owns one short, hand-cued sound.
(() => {
  const song=document.querySelector('#song');
  const record=document.querySelector('#photo-count');
  const places=new Map(),keys=new Map();
  let context,compressor,resumeSong=false;
  const cuts=[
    ['lake-song','A','mind the cables','weird-fishes'],
    ['listener','S','on repeat','cant-get-over-losing-you'],
    ['peak-photo','D','that dot is the moon','nardis'],
    ['hill-photo','J','wait up','mysterons'],
    ['valley-hint','K','close enough','movement-7'],
    ['clock-reward','L','again?','one-more-time']
  ];
  function mixer(){
    if(!context){
      context=new AudioContext();
      compressor=context.createDynamicsCompressor();
      compressor.threshold.value=-12;
      compressor.connect(context.destination);
    }
    return context;
  }
  for(const [id,key,caption,track] of cuts){
    const button=document.createElement('button');
    button.className='sample-key hill-ui';button.hidden=true;
    button.dataset.pad=id;
    button.setAttribute('aria-label','Play sample — '+caption);
    button.setAttribute('aria-keyshortcuts',key);
    button.innerHTML='<kbd>'+key+'</kbd><span>'+caption+'</span>';
    document.body.append(button);
    let buffer,voice,width,height,version=0;
    const pad={
      id,caption,button,
      get playing(){return !!voice;},
      position(x,y,minLeft=6){
        if(button.hidden)return;
        const left=Math.max(minLeft,Math.min(innerWidth-width-6,x-width/2));
        button.style.transform='translate('+left+'px,'+Math.max(0,y-height)+'px)';
      },
      show(show){
        button.hidden=!show;
        if(show){
          width=button.offsetWidth;height=button.offsetHeight;
          buffer??=fetch('/assets/samples/'+track+'.mp3').then(r=>r.arrayBuffer())
            .then(data=>mixer().decodeAudioData(data)).catch(()=>{buffer=null;return null;});
        }else this.stop();
      },
      stop(){
        version++;
        if(!voice)return;
        const t=context.currentTime;
        voice.gain.gain.setTargetAtTime(0,t,.008);
        voice.source.stop(t+.035);
        voice=null;button.classList.remove('playing');
      },
      async play(){
        this.stop();
        const ticket=version,ctx=mixer();
        await ctx.resume();
        const clip=await buffer;
        if(!clip||ticket!==version||button.hidden)return;
        const source=ctx.createBufferSource(),gain=ctx.createGain();
        source.buffer=clip;
        source.connect(gain).connect(compressor);
        voice={source,gain};
        source.onended=()=>{
          if(voice?.source===source){voice=null;button.classList.remove('playing');}
        };
        source.start();
        button.style.setProperty('--duration',clip.duration+'s');
        void button.offsetWidth;
        button.classList.add('playing');
      }
    };
    keys.set(key,pad);places.set(id,pad);
  }
  window.sampler={forPlace:id=>places.get(id)};
  const clock=document.querySelector('#clock');
  clock.dataset.pad='clock-reward';
  document.querySelector('#listener').dataset.pad='listener';
  function change(){
    const open=window.photoJourney.reviewing;
    document.body.classList.toggle('sampling',open);
    for(const pad of places.values())pad.show(window.photoJourney.showing(pad.id));
    if(open){
      resumeSong=!song.paused;
      if(resumeSong)song.pause();
    }else if(resumeSong){
      resumeSong=false;
      song.play().catch(()=>{});
    }
  }
  document.addEventListener('discoveryviewchange',change);
  window.addEventListener('resize',()=>{
    if(window.photoJourney.reviewing)for(const pad of places.values())pad.show(window.photoJourney.showing(pad.id));
  });
  function active(e){
    if(!window.photoJourney.reviewing)return;
    const id=e.target.closest('[data-pad]')?.dataset.pad;
    if(id&&window.photoJourney.showing(id))return places.get(id);
  }
  window.addEventListener('pointerdown',e=>{
    const pad=active(e);
    if(!pad||e.button!==0)return;
    e.stopPropagation();
    pad.play();
  },true);
  window.addEventListener('click',e=>{
    const pad=active(e);
    if(!pad)return;
    e.stopPropagation();e.preventDefault();
    if(!e.detail)pad.play();
  },true);
  window.addEventListener('keydown',e=>{
    if(!window.photoJourney.reviewing||e.altKey||e.ctrlKey||e.metaKey)return;
    const pad=keys.get(e.key.toUpperCase())||(['Enter',' '].includes(e.key)&&active(e));
    if(!pad||pad.button.hidden)return;
    e.stopPropagation();e.preventDefault();
    if(!e.repeat)pad.play();
  },true);
  // The shortcut lets a reviewer try all six sounds immediately.
  if(new URLSearchParams(location.search).has('play')){
    function demo(){
      if(!window.melting?.getState().ready){requestAnimationFrame(demo);return;}
      for(const id of places.keys())window.photoJourney.open(id);
      record.click();
    }
    requestAnimationFrame(demo);
  }
})();

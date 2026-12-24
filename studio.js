// The ordinary site loads no sample audio until the visitor opens the instrument.
const $=id=>document.getElementById(id);
const journey=window.photoJourney;
let instrument,pending=false;
async function open(){
  pending=true;
  try{
    instrument ||= await import('./studio-view.js');
    if(pending&&journey.reviewing)await instrument.open();
  }catch(error){
    console.error(error);
    $('open-studio').querySelector('span').textContent='retry sampler';
  }
}
document.addEventListener('discoveryviewchange',()=>{
  $('open-studio').hidden=!journey.reviewing;
  if(!journey.reviewing){
    pending=false;
    instrument?.close();
  }
});
$('open-studio').onclick=()=> $('studio').hidden?open():instrument.close();
// Direct entry for trying the instrument without going on the full walk.
if(new URLSearchParams(location.search).has('play')){
  const preview=()=>{
    for(const place of ['peak-photo','lake-song','listener','valley-hint','hill-photo','clock-reward'])journey.open(place);
    $('photo-count').click();
    open();
  };
  if(window.melting?.getState().ready)preview();
  else document.addEventListener('sceneready',preview,{once:true});
}

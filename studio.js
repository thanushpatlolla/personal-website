// The ordinary site loads no sample audio until the visitor opens the instrument.
const $=id=>document.getElementById(id);
const journey=window.photoJourney;
let instrument,pending=false;
async function open(){
  pending=true;
  try{
    instrument ||= await import('./studio-view.js?v=202');
    if(pending&&journey.reviewing)await instrument.open();
  }catch(error){
    console.error(error);
    $('open-studio').querySelector('span').textContent='retry sampler';
  }
}
function updateCounterAction(){
  const hint=journey.recordCount===1&&!journey.sampling;
  $('find-more').hidden=!journey.reviewing||!hint;
  $('open-studio').hidden=!journey.reviewing||hint;
}
document.addEventListener('discoverychange',updateCounterAction);
document.addEventListener('samplerview',updateCounterAction);
document.addEventListener('discoveryviewchange',()=>{
  updateCounterAction();
  if(!journey.reviewing){
    pending=false;
    instrument?.close();
  }
});
$('open-studio').onclick=()=> $('studio').hidden?open():instrument.close();
// Direct entry opens the sampler without awarding any discoveries.
if(new URLSearchParams(location.search).has('play')){
  const preview=()=>{
    $('photo-count').click();
    open();
  };
  if(window.melting?.getState().ready)preview();
  else document.addEventListener('sceneready',preview,{once:true});
}

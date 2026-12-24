const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require('node:path').join(__dirname,'../turntable.js'),'utf8');

// Feed numbered frames to the worklet so the read direction, stereo
// alignment and exact return to live input are observable without speakers.
function setup(sampleRate=48000){
  let deck,frame=0;
  vm.runInNewContext(code,{
    sampleRate, Math, Float32Array,
    AudioWorkletProcessor:class {port={}},
    registerProcessor(name,Processor){deck=new Processor();}
  });
  function run(ms,quiet=false){
    const n=Math.round(ms*sampleRate/1000);
    const x=Float32Array.from({length:n},(_,i)=>quiet?0:(frame+i)/sampleRate);
    frame+=n;
    const l=new Float32Array(n),r=new Float32Array(n);
    const ok=deck.process([[x,x.map(v=>-v)]],[[l,r]]);
    assert.ok(l.every((v,i)=>Number.isFinite(v)&&v===-r[i]));
    return {l,x,ok};
  }
  const send=(type,turns)=>deck.port.onmessage({data:{type,turns,period:2.5}});
  return {run,send};
}

test('idle is transparent, dragging follows the hand, holding stops and letting go rejoins live',()=>{
  const {run,send}=setup();
  const idle=run(1000);
  assert.deepEqual(idle.l,idle.x);
  send('move',-.05);
  const back=run(35).l;
  assert.ok(back.at(-1)<back[600]-.025);
  send('move',.04);
  const forward=run(35).l;
  assert.ok(forward.at(-1)>forward[600]+.01);
  assert.ok(Math.abs(run(300).l.at(-1))<1e-4);
  send('release');run(12);
  const live=run(20);
  assert.deepEqual(live.l,live.x);
});

test('a reverse flick coasts, slows down, and returns to the underlying beat',()=>{
  const {run,send}=setup(44100);
  run(3600);
  send('move',-.08);send('release');
  const fly=run(350).l;
  const first=fly[500]-fly[4500],last=fly[11000]-fly[15000];
  assert.ok(first>last&&last>0);
  run(200);
  const live=run(50);
  assert.deepEqual(live.l,live.x);
});

test('crossing live wraps by one loop, cancel skips inertia and reset prevents stale playback',()=>{
  const {run,send}=setup();
  run(13000);
  send('move',.05);
  const wrap=run(35).l.at(-1);
  assert.ok(wrap>10.5&&wrap<10.6);
  send('move',-.1);run(15);send('cancel');run(10);
  const live=run(10);
  assert.deepEqual(live.l,live.x);
  send('move',-.1);run(10);send('reset');
  send('move',-.05);
  assert.ok(run(200,true).l.every(v=>v===0));
  send('dispose');assert.equal(run(1).ok,false);
});

test('a last-moment forward stroke cancels a backward fling',()=>{
  const {run,send}=setup();
  run(900);
  send('move',-.08);run(20);
  send('move',.05);send('release');run(10);
  const live=run(20);
  assert.deepEqual(live.l,live.x);
});

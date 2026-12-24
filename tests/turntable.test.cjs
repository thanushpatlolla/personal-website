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
  send('move',-.5);run(300);
  send('move',-.1);
  const back=run(35).l;
  assert.ok(back.at(-1)<back[600]-.025);
  send('move',.08);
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
  send('move',-.16);send('release');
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
  send('move',.5);
  const wrap=run(24).l.at(-1);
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

test('light drags slow the motor progressively and need half a turn to hold still',()=>{
  const {run,send}=setup();
  run(2000);
  for(const [turns,expected] of [[-.05,.972],[-.2,.5],[-.25,0]]){
    send('move',turns);run(300);
    const out=run(100).l;
    const speed=(out.at(-1)-out[0])/.1;
    assert.ok(Math.abs(speed-expected)<.002,`speed ${speed} expected ${expected}`);
  }
});

test('a small nudge does not trigger a spinback on release',()=>{
  const {run,send}=setup();
  run(1200);
  send('move',-.025);send('release');run(20);
  const live=run(50);
  assert.deepEqual(live.l,live.x);
});

test('a gentle turn stays close to the live playhead in either direction',()=>{
  for(const direction of [-1,1]){
    const {run,send}=setup();
    run(3000);
    send('move',direction*.05);
    const {l,x}=run(100);
    assert.ok(l.every((v,i)=>Math.abs(v-x[i])<.01));
  }
});

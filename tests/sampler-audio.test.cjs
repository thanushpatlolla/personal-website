const {test} = require('node:test');
const assert = require('node:assert/strict');
const {processCut, matchPitch} = require('../clip-audio.js');
function tone(hz,n=24000){
  return Float32Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*i*hz/24000)*.35);
}
function frequency(x){
  let n=0;
  for(let i=1;i<x.length;i++)if(x[i-1]<=0&&x[i]>0)n++;
  return n*24000/x.length;
}

test('changing speed preserves pitch and pitch preserves duration',()=>{
  for(const [pitch,speed] of [[0,1],[0,.75],[0,1.25],[-4,1],[3,1.2],[7,.88]]){
    const {data,ratio}=processCut({samples:[tone(440)],pitch,speed});
    assert.ok(Math.abs(data[0].length/24000/ratio-1/speed)<.0001);
    assert.ok(Math.abs(frequency(data[0])*ratio-440*2**(pitch/12))<5);
  }
});
test('stereo offsets stay identical and drums keep their pitch when matching',()=>{
  const x=tone(277);
  const {data,shift}=processCut({samples:[x,x],speed:.78,pitch:0,match:true,drums:true});
  assert.deepEqual(data[0],data[1]);
  assert.equal(shift,0);
});
test('short and silent chops have finite output, bounded gain and neutral tuning',()=>{
  const x=tone(0,970);
  const {data,shift,gain}=processCut({samples:[x],speed:.5,pitch:-3,match:true});
  assert.ok(data[0].every(y=>y===0));
  assert.equal(shift,0);
  assert.ok(Number.isFinite(gain)&&gain<=3);
});
test('matching chooses a playable pitch near a sustained out-of-key note',()=>{
  const shift=matchPitch([tone(277.18)]);
  assert.ok([0,2,4,6,7,9,11].includes((1+shift+12)%12));
});

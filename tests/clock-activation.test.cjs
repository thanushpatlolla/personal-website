const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../scene.js'),'utf8');
const release=src.slice(src.indexOf('  function release(event)'),src.indexOf('  function pointerAngle'));
function scenario(event,gesture={startedClear:true,moved:false,startedAt:0},overrides={}){
 const c={holding:true,keyWinding:false,clockGesture:gesture,gestureTurned:false,performance:{now:()=>100},windingGain:1.5,windingOffset:0,paused:false,handTime:0,localClockSeconds:()=>100,clockHintDismissed:false,windHint:{style:{}},angle:0,gestureCenter:{},charge:1,energy:1,meltEnabled:false,note:{},activations:0,refreshTimeControl:()=>{}};
 c.heldFor=0;c.taps=0;c.Event=Event;c.document=new EventTarget();
 c.document.addEventListener('clocktap',()=>c.taps++);
 Object.assign(c,overrides);
 c.beginMelting=()=>{c.meltEnabled=true;c.activations++;};vm.createContext(c);vm.runInContext(release,c);c.release({type:event});return c;
}
const click=scenario('pointerup');assert.equal(click.activations,1);assert.equal(click.meltEnabled,true);
click.release({type:'lostpointercapture'});assert.equal(click.meltEnabled,true);assert.equal(click.activations,1);
assert.equal(scenario('pointercancel').activations,0);
assert.equal(scenario('pointerup',{startedClear:true,moved:true,startedAt:0}).activations,0);
assert.equal(scenario('pointerup',{startedClear:false,moved:false,startedAt:0}).activations,0);
const wound=scenario('pointerup',{startedClear:false,moved:true,startedAt:0},{gestureTurned:true});
assert.equal(wound.meltEnabled,true,'Fully wound clock resumes melting on release');
assert.equal(wound.energy,1);wound.release({type:'lostpointercapture'});assert.equal(wound.meltEnabled,true);
const partial=scenario('pointerup',null,{charge:.6,energy:.6,gestureTurned:true});assert.equal(partial.meltEnabled,true);assert.equal(partial.charge,.6);
const keyboard=scenario('keyup',null,{holding:false,keyWinding:true});assert.equal(keyboard.meltEnabled,true);
assert.equal(scenario('pointerup',null,{paused:true}).meltEnabled,false,'Explicit pause is preserved');
assert.equal(click.taps,1,'Lost capture must not duplicate a tap');
assert.equal(scenario('pointerup',{startedClear:false,moved:false,startedAt:0}).taps,1);
assert.equal(scenario('pointercancel').taps,0);
assert.equal(wound.taps,0);
assert.equal(scenario('pointerup',undefined,{heldFor:.45}).taps,0);
module.exports={checks:14,result:'PASS'};

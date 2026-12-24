const assert=require('node:assert/strict');
const {test}=require('node:test');

async function setup(){
  const {records,defaults,stepTime}=await import('../instrument.js');
  const {examples,arrange}=await import('../patterns.js');
  const {scoreFile,parseScore}=await import('../session.js');
  const build=(example,found=records)=>arrange(example,found,records,defaults);
  return {examples,records,defaults,scoreFile,parseScore,build,stepTime};
}

test('all the example scores reopen with the same timing, note edits and tunings',async()=>{
  const {examples,build,parseScore,scoreFile}=await setup();
  for(const example of examples){
    const original=build(example);
    const score=scoreFile({...original,matched:true,selected:original.clips[0]});
    const restored=parseScore(score);
    assert.equal(restored.matched,true);
    assert.equal(restored.bars,original.bars);
    assert.equal(restored.bpm,original.bpm);
    assert.equal(restored.swing,original.swing);
    assert.equal(restored.selected.key,original.clips[0].key);
    assert.deepEqual(JSON.parse(JSON.stringify(restored.notes)),original.notes);
    for(const [i,c] of original.clips.entries()){
      const r=restored.clips[i];
      assert.deepEqual([r.id,r.key,r.pitch,r.start,r.length],[c.id,c.key,c.pitch,c.start,c.length]);
    }
  }
});

test('examples never unlock an undiscovered recording',async()=>{
  const {examples,records,build}=await setup();
  for(const example of examples){
    assert.equal(build(example,[]),undefined);
    const required=records.filter(c=>example.clips[c.key]);
    const subset=build(example,required);
    assert.ok(subset.clips.every(c=>required.some(r=>r.id===c.id)));
    assert.equal(build(example,required.slice(1)),undefined);
  }
});

test('swing delays offbeats only, without drift after a long set',async()=>{
  const {stepTime}=await setup();
  assert.equal(stepTime(1,120,.2),.15);
  assert.equal(stepTime(2,120,.2),.25);
  assert.equal(stepTime(16*7200,120,.4),14400);
});

test('invalid clip sources, duplicate keys, missing samples and out-of-range mix settings are rejected',async()=>{
  const {examples,build,scoreFile,parseScore}=await setup();
  const s=build(examples[0]);
  const source=scoreFile({...s,matched:false,selected:s.clips[0]});
  for(const edit of [
    x=>x.clips[0].id='missing',
    x=>x.clips[0].key=x.clips[1].key,
    x=>x.notes[0].key='?',
    x=>x.clips[0].volume=30,
    x=>x.clips[0].length=45,
    x=>x.bars=0,
    x=>x.notes[0].pitch=13,
    x=>x.notes.push(x.notes[0])
  ]){
    const value=JSON.parse(source);
    edit(value);
    assert.throws(()=>parseScore(JSON.stringify(value)));
  }
});

test('switching a hit off and on across views preserves edits even across a save',async()=>{
  const {toggleStep}=await import('../steps.js');
  const {examples,build,scoreFile,parseScore}=await setup();
  const state=build(examples[0]);
  const selected=state.clips[0],key=selected.key,notes=[];
  const hit=toggleStep(notes,key,0,3,0);
  hit.level=.45;
  hit.pitch=-2;
  const expected={...hit};
  toggleStep(notes,key,0);
  const saved=scoreFile({...state,selected,notes,matched:false});
  const file=JSON.parse(saved);
  assert.deepEqual(file.notes,[]);
  const restored=parseScore(saved);
  assert.deepEqual(toggleStep(restored.notes,key,0,7,1),expected);
  assert.equal(restored.notes.length,1);
  file.notes.push(expected);
  assert.throws(()=>parseScore(JSON.stringify(file)));
  delete file.inactive;
  assert.deepEqual(parseScore(JSON.stringify(file)).notes,[expected]);
});

test('repitch touches only active pitches in the selected row and bar',async()=>{
  const {applyRidge}=await import('../steps.js');
  const hit={key:'J',step:17,level:.37,pitch:0};
  const other=[{...hit,key:'A'},{...hit,step:1},{...hit,step:18,off:true}];
  const before=structuredClone(other);
  applyRidge([hit,...other],'J',1,0,Array(16).fill(2));
  assert.deepEqual(hit,{key:'J',step:17,level:.37,pitch:2,ridge:0});
  assert.deepEqual(other,before);
});

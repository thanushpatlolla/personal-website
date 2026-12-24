const assert=require('node:assert/strict');
const {test}=require('node:test');

async function setup(){
  const {records,defaults,stepTime}=await import('../instrument.js');
  const {countourState}=await import('../patterns.js');
  const {scoreFile,parseScore}=await import('../session.js');
  const fs=require('node:fs'),path=require('node:path');
  const json=fs.readFileSync(path.join(__dirname,'../assets/countour.json'),'utf8');
  const data=fs.readFileSync(path.join(__dirname,'../assets/cuts/countour.f32'));
  const build=()=>countourState(json,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
  return {records,defaults,scoreFile,parseScore,build,stepTime};
}

test('Countour reopens with its revised mix, selected Avalanches clip, swing and edited steps',async()=>{
  const {build,parseScore,scoreFile}=await setup();
  const original=build();
  assert.equal(original.matched,true);
  assert.equal(original.bars,1);
  assert.equal(original.bpm,96);
  assert.equal(original.swing,.14);
  assert.equal(original.selected.key,'F');
  const byKey=key=>original.clips.find(c=>c.key===key);
  assert.deepEqual([byKey('A').volume,byKey('A').lowpass,byKey('A').highpass],[.95,9800,130]);
  assert.equal(byKey('D').pitch,6);
  assert.equal(byKey('D').soften,.34);
  assert.deepEqual([byKey('J').lowpass,byKey('J').highpass,byKey('J').soften],[6200,335,.06]);
  assert.equal(byKey('K').volume,.8);
  assert.deepEqual(['S','H','L'].map(k=>byKey(k).volume),[.9,1,.55]);
  const f=byKey('F');
  assert.deepEqual([f.id,f.volume,f.highpass,f.lowpass],['avalanches',1.45,250,8050]);
  assert.equal(original.notes.filter(n=>!n.off).length,22);
  const steps=off=>original.notes.filter(n=>n.key==='F'&&!!n.off===off).map(n=>n.step).sort((a,b)=>a-b);
  assert.deepEqual(steps(false),[0,6,10,12]);
  assert.deepEqual(steps(true),[9,11,13,15]);
  assert.equal(original.clips.length,10);
  assert.equal(original.notes.find(n=>n.key==='J'&&n.step===0).pitch,-3);
  const saved=scoreFile(original);
  const restored=parseScore(saved);
  assert.deepEqual(restored.notes,original.notes);
  assert.deepEqual(restored.full.map(c=>c.key),['L','D','S','H','K','Q']);
  for(const c of restored.full)c.raw=true;
  assert.equal(scoreFile(restored),saved);
});

test('Countour caches isolated stereo cuts without mutating the discovered record defaults',async()=>{
  const {build,records}=await setup();
  const before=structuredClone(records);
  const state=build();
  for(const clip of state.full){
    assert.equal(clip.raw.length,2);
    for(const channel of clip.raw){
      assert.equal(channel.length,Math.round(clip.length*24000));
      assert.ok(channel.every(Number.isFinite)&&channel.some(x=>Math.abs(x)>.001));
    }
  }
  state.clips[0].start=0;
  assert.deepEqual(records,before);
  assert.notEqual(build().clips[0].start,0);
});

test('swing delays offbeats only, without drift after a long set',async()=>{
  const {stepTime}=await setup();
  assert.equal(stepTime(1,120,.2),.15);
  assert.equal(stepTime(2,120,.2),.25);
  assert.equal(stepTime(16*7200,120,.4),14400);
});

test('invalid clip sources, duplicate keys, missing samples and out-of-range mix settings are rejected',async()=>{
  const {build,scoreFile,parseScore}=await setup();
  const s=build();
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
  const {build,scoreFile,parseScore}=await setup();
  const state=build();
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

test('each record has three usable cuts and a lightweight first choice',async()=>{
  const {palette,settings}=await import('../palette.js');
  const {previewWindow}=await import('../instrument.js');
  const {records,defaults,scoreFile,parseScore}=await setup();
  const fs=require('node:fs'),path=require('node:path');
  for(const record of records){
    const choices=palette[record.id];
    assert.equal(new Set(choices.map(c=>c.name)).size,3);
    for(const choice of choices){
      const clip={...record,...defaults,...settings(choice)};
      const source=previewWindow(clip);
      if(choice===choices[0]){
        assert.ok(source);
        if(source.suffix){
          const stem={minimum:'movement-7',sweet:'sweet-trip',daft:'one-more-time'}[record.id];
          assert.ok(fs.existsSync(path.join(__dirname,'../assets/cuts',stem+source.suffix+'.mp3')));
        }
      }
      if(!source)clip.raw=true;
      const saved=scoreFile({clips:[clip],notes:[],bars:1,bpm:80,swing:0,matched:false,selected:clip});
      assert.deepEqual(settings(parseScore(saved).clips[0]),settings(choice));
    }
  }
});

test('legacy projects retain their tone and invalid soften settings are rejected',async()=>{
  const {build,scoreFile,parseScore}=await setup();
  const state=build();
  const saved=JSON.parse(scoreFile({...state,matched:false,selected:state.clips[0]}));
  for(const clip of saved.clips)delete clip.soften;
  assert.ok(parseScore(JSON.stringify(saved)).clips.every(c=>c.soften===0));
  for(const bad of [-.1,1.01,null,'0']){
    saved.clips[0].soften=bad;
    assert.throws(()=>parseScore(JSON.stringify(saved)));
  }
});

test('soften is neutral at zero and rolls off level and treble while easing attack',async()=>{
  const {softened}=await import('../instrument.js');
  const clip={lowpass:1500,volume:.7,attack:.004};
  assert.deepEqual(softened(clip),clip);
  let last=clip;
  for(const soften of [.1,.5,1]){
    const next=softened({...clip,soften});
    assert.ok(next.lowpass<last.lowpass&&next.volume<last.volume&&next.attack>last.attack);
    last=next;
  }
});

test('every discovery subset gets exactly its Countour keys and hits',async()=>{
  const {build,records}=await setup();
  const {addCountourParts}=await import('../patterns.js');
  const score=build(),sites=records.filter(r=>r.place);
  for(let mask=0;mask<64;mask++){
    const discovered=new Set(sites.filter((r,i)=>mask&(1<<i)).map(r=>r.place));
    const found=c=>!c.place||discovered.has(c.place);
    const state={clips:[],notes:[]};
    addCountourParts(score,state,found);
    const keys=new Set(score.clips.filter(found).map(c=>c.key));
    assert.deepEqual(state.clips,score.clips.filter(found));
    assert.deepEqual(state.notes,score.notes.filter(n=>keys.has(n.key)));
    assert.ok(state.clips.some(c=>c.id==='sweet'));
  }
});

test('adding a record preserves edits, remaps occupied extra keys and keeps undo safe',async()=>{
  const {build}=await setup();
  const {addCountourParts}=await import('../patterns.js');
  const score=build(),state={clips:[],notes:[],history:[]};
  addCountourParts(score,state,c=>c.id==='sweet');
  state.clips.push({...state.clips[0],key:'G',extra:true});
  state.history.push({notes:state.notes.map(n=>({...n}))});
  state.notes[0].pitch=9;
  state.clips[0].volume=.2;
  for(let i=0;i<2;i++)addCountourParts(score,state,c=>['sweet','weird'].includes(c.id));
  const extra=state.clips.find(c=>c.id==='weird'&&c.extra);
  assert.notEqual(extra.key,'G');
  assert.equal(state.clips.length,4);
  assert.equal(state.clips[0].volume,.2);
  assert.equal(state.notes[0].pitch,9);
  assert.equal(state.notes.length,9);
  assert.equal(state.history[0].notes.filter(n=>n.key===extra.key).length,6);
  assert.equal(state.notes.filter(n=>n.key==='G').length,0);
  assert.notEqual(score.clips[0].volume,.2);
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../scene.js'),'utf8');

// Feed a known displacement into the actual renderer, with all motion sources
// fixed, to isolate the reader's effect from the original simulation.
const context={
  prepareBase(){},basePoint:(x,y)=>[x+30,y+60,1],
  feel:{settling:()=>0},meltAge:0,fluidActive:false,manualMelt:1,
  lakeRegion:null,controlRegions:[],clarity:0,
  readingBox:{left:150,top:125,right:480,bottom:385,lineBreak:149,bioBottom:173,socialTop:189},
};
const lines=src.split('\n');
const flow=vm.runInNewContext([
  lines.find(l=>l.includes('const smooth=')),
  lines.find(l=>l.includes('const readingDepth=')),
  src.slice(src.indexOf('  function flow('),src.indexOf("  document.addEventListener('pointermove',event=>")),
  'flow'
].join('\n'),context);

test('only the melted intro closes up between the lines and above the links',()=>{
  const y=(row,m)=>flow(200,row,m,'text')[1];
  assert.equal(y(200,0),200);
  assert.equal(y(137,1),197);
  assert.equal(y(161,1),218);
  assert.equal(y(200,0.5),255.5);
  assert.equal(y(200,1),251);
  assert.equal(y(280,1)-y(200,1),80);
  assert.equal(flow(200,200,1)[1],260);
  assert.equal(flow(900,200,1,'text')[1],260);
  assert.equal(y(720,1),780);
});

test('reading settles only the intro and the terrain directly beneath it',()=>{
  assert.deepEqual(flow(200,200,1,'text'),[230,251,1]);
  context.clarity=1;
  assert.deepEqual(flow(200,200,1,'text'),[200,246,1]);
  assert.deepEqual(flow(200,246,1),[200,246,1]);
  assert.deepEqual(flow(200,425,1),[200,425,1]);
  assert.deepEqual(flow(900,200,1),[930,260,1]);
  assert.deepEqual(flow(200,720,1,'text'),[230,780,1]);
  let last=0;
  for(let x=480;x<=660;x++){
    const dx=flow(x,200,1)[0]-x;
    assert(dx>=last&&dx-last<.4,'transition into the surrounding terrain must be gradual');
    last=dx;
  }
  assert.equal(last,30);
});

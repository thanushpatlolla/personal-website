const assert=require('node:assert/strict');
const {test}=require('node:test');
const Feel=require('../melt-feel.js');

test('cached coordinates match direct sampling while melting and rewinding',()=>{
  const feel=new Feel(),nx=16,ny=19;
  for(const [w,h] of [[390,1090],[1280,800]]){
    feel.resize(w,h,-40,h+80,{left:40,top:100,width:330,height:280});
    for(const preset of ['wax','quiet','syrup']){
      feel.preset(preset);
      for(const kind of ['landscape','text']){
        const sample=feel.prepareGrid(nx,ny,kind);
        const out=new Float32Array((nx+1)*(ny+1)*2);
        for(const m of [0,.259,1,.51,.125]){
          sample(m,out);
          let i=0;
          for(let row=0;row<=ny;row++)for(let col=0;col<=nx;col++){
            const x=col*w/nx,y=row*h/ny;
            const [dx,dy]=feel.displacement(x,y,0,0,m,kind);
            assert.equal(out[i++],Math.fround(dx));
            assert.equal(out[i++],Math.fround(dy));
            const strength=feel.settleStrength(x,y,kind);
            assert.equal(feel.settling(x,y,m,3,kind,strength),feel.settling(x,y,m,3,kind));
          }
        }
      }
    }
  }
});

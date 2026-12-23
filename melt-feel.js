/* Art direction only. Does not modify the pointer-fluid or mouse-wave simulation. */
(() => {
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
  const presets={
    original:{text:{swirl:1,sag:0,drip:0,settle:0},sky:{swirl:1,sag:0,drip:0,settle:0},mountains:{swirl:1,sag:0,drip:0,settle:0}},
    wax:{text:{swirl:.412,sag:.55,drip:1,settle:.22},sky:{swirl:.23,sag:.32,drip:.38,settle:.12},mountains:{swirl:.55,sag:.055,drip:.035,settle:.025}},
    syrup:{text:{swirl:.05,sag:.5,drip:.85,settle:.5},sky:{swirl:.08,sag:.2,drip:.25,settle:.25},mountains:{swirl:.12,sag:.6,drip:.5,settle:.45}},
    quiet:{text:{swirl:.08,sag:.12,drip:.25,settle:.1},sky:{swirl:.05,sag:.06,drip:0,settle:.05},mountains:{swirl:.12,sag:.2,drip:.15,settle:.12}}
  };
  class MeltFeel {
    constructor(){this.settings=structuredClone(presets.wax);this.version=0;this.resize(1,1,0,1,{left:0,top:0,width:1,height:1});}
    resize(width,height,photoTop,photoHeight,text){Object.assign(this,{width,height,photoTop,photoHeight,text});this.version++;}
    configure(region,values){
      if(!this.settings[region])return;
      for(const key of ['swirl','sag','drip','settle'])if(Number.isFinite(Number(values[key])))this.settings[region][key]=clamp(Number(values[key]),0,key==='swirl'?1:1.25);
      this.version++;return this.snapshot();
    }
    preset(name){if(!presets[name])return;this.settings=structuredClone(presets[name]);this.version++;return this.snapshot();}
    snapshot(){return structuredClone(this.settings);}
    weights(y){return smooth(.43,.62,(y-this.photoTop)/this.photoHeight);}
    values(y,kind){
      if(kind==='text')return this.settings.text;
      const t=this.weights(y),a=this.settings.sky,b=this.settings.mountains;
      return {swirl:a.swirl+(b.swirl-a.swirl)*t,sag:a.sag+(b.sag-a.sag)*t,drip:a.drip+(b.drip-a.drip)*t,settle:a.settle+(b.settle-a.settle)*t};
    }
    noise(x,y){
      // Smooth seeded value noise: no repeating columns or sinusoidal bands.
      const hash=(a,b)=>{let n=Math.imul(a+71,374761393)^Math.imul(b+19,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
      const ix=Math.floor(x),iy=Math.floor(y),fade=t=>t*t*t*(t*(t*6-15)+10),fx=fade(x-ix),fy=fade(y-iy);
      return (hash(ix,iy)*(1-fx)+hash(ix+1,iy)*fx)*(1-fy)+(hash(ix,iy+1)*(1-fx)+hash(ix+1,iy+1)*fx)*fy;
    }
    materialAt(x,y,kind){
      const unit=Math.min(this.width,this.height),text=kind==='text';
      // Broad coherent soft patches keep words and ridges recognizable.
      const length=text?Math.max(170,this.text.width*.68):Math.max(80,unit*.12);
      const broad=this.noise(x/length+3.7,y/(length*1.4)+8.1);
      const detail=this.noise(x/(length*.57)+31.4,y/(length*.9)+17.2);
      return {mobility:.15+.85*smooth(.15,.85,.8*broad+.2*detail),side:this.noise(x/(length*1.3)+62,y/length+9)-.5,yield:.04+.20*(1-broad),unit:text?Math.min(400,unit):unit};
    }
    // The material at a fixed coordinate is independent of clock progress.
    displacementBasis(x,y,kind){
      const u=x/this.width,v=y/this.height,s=this.values(y,kind);
      if(s.swirl===1&&s.sag===0&&s.drip===0&&s.settle===0)return null;
      const edge=smooth(0,.10,u)*smooth(0,.10,1-u)*smooth(0,.20,v)*smooth(0,.24,1-v);
      const wax=this.materialAt(x,y,kind);
      // Immediate deformation without a yield threshold. Vertical
      // displacement is bounded, not multiplied by height within the material.
      const sag=wax.unit*.10*s.sag*(.25+.75*wax.mobility);
      const run=wax.unit*.13*s.drip*wax.mobility*wax.mobility;
      const side=wax.unit*.055*s.swirl*wax.side;
      const limit=wax.unit*.045;
      // Small isolated downward pulls preserve the mountain silhouette.
      const terrain=this.weights(y),scale=Math.min(1,wax.unit/800);
      const patch=this.noise(x/48+11,y/95+28);
      const drips=7*scale*terrain*Math.pow(smooth(.32,.78,patch),2);
      const textLobe=Math.pow(.5+.5*Math.sin(x/43+y/190),2);
      // Increase height variation around the same mean descent.
      const hanging=kind==='text'?21.384*(.375+1.15*(textLobe-.375)):drips;
      const down=Math.max(0,limit*Math.tanh((sag+run)/limit)*(kind==='text'?4.0392:1)-(kind==='text'?wax.unit*.06:0))+hanging;
      return [side,down,edge];
    }
    progress(m){return m*(.65+.35*m);}
    displacement(x,y,dx,dy,m,kind){
      const basis=this.displacementBasis(x,y,kind);
      if(!basis)return [dx,dy];
      const [side,down,edge]=basis,progress=this.progress(m);
      return [side*progress*edge,down*progress*edge];
    }
    // Preserve the multiplication order and round only at the original
    // Float32 output. Legacy presets use the material field directly instead.
    prepareGrid(nx,ny,kind){
      const basis=new Float64Array((nx+1)*(ny+1)*3);
      let i=0;
      for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
        basis.set(this.displacementBasis(x*this.width/nx,y*this.height/ny,kind),i);
        i+=3;
      }
      return (m,out)=>{
        const progress=this.progress(m);
        for(let i=0,j=0;i<basis.length;i+=3){
          out[j++]=basis[i]*progress*basis[i+2];
          out[j++]=basis[i+1]*progress*basis[i+2];
        }
      };
    }
    drift(x,y,m,time,kind){
      const u=x/this.width,v=y/this.height;
      const edge=smooth(0,.10,u)*smooth(0,.10,1-u)*smooth(0,.20,v)*smooth(0,.24,1-v);
      // Opposing circular pulls: bounded motion in both axes, no accumulated sag.
      const terrain=this.weights(y),text=kind==='text';
      const amplitude=(text?10.3:11.33*terrain)*Math.min(1,this.width/900)*m*edge;
      const phase=time*.32,a=u*8+phase,b=v*7-phase*.73;
      const sky=text?0:24*(1-terrain)*Math.min(1,this.width/900)*m*edge;
      const fineA=x/80+phase*.7,fineB=y/95-phase*.5;
      return [amplitude*Math.sin(a)*Math.cos(b)+sky*Math.sin(fineA)*Math.cos(fineB),
        -amplitude*.72*Math.cos(a)*Math.sin(b)+sky*.9*Math.cos(fineA)*Math.sin(fineB)];
    }
    settleStrength(x,y,kind){
      const s=this.values(y,kind),wax=this.materialAt(x,y,kind);
      return (kind==='text'?4.0392:1)*wax.unit*.025*s.settle*wax.mobility;
    }
    settling(x,y,m,age,kind,strength=this.settleStrength(x,y,kind)){
      const u=x/this.width,v=y/this.height;
      const edge=smooth(0,.10,u)*smooth(0,.10,1-u)*smooth(0,.20,v)*smooth(0,.24,1-v);
      return strength*(1-Math.exp(-age/22))*edge*m;
    }

  }
  MeltFeel.presets=presets;
  if(typeof module!=='undefined'&&module.exports)module.exports=MeltFeel;else globalThis.MeltFeel=MeltFeel;
})();

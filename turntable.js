// Live stereo insert, downstream of the limiter. The transport never stops:
// the hand moves a second read head over the last few seconds of the mix.
class Turntable extends AudioWorkletProcessor {
  constructor(){
    super();
    this.size=Math.ceil(sampleRate*12);
    this.tape=[new Float32Array(this.size),new Float32Array(this.size)];
    this.follow=1/(sampleRate*.022);
    this.smooth=1-Math.exp(-1/(sampleRate*.005));
    this.flickDecay=Math.exp(-1/(sampleRate*.035));
    this.fade=1/(sampleRate*.008);
    this.control({type:'reset'});
    this.port.onmessage=({data})=>this.control(data);
  }

  control({type,turns,period}){
    if(type==='dispose'){this.done=true;return;}
    if(type==='reset'){
      this.seam=this.lastL=this.lastR=0;
      this.write=this.wet=this.velocity=this.coast=0;
      this.held=false;
    }else if(type==='move'){
      if(!this.held){
        // Start at playing speed. Re-grabbing a spinback catches the disc.
        this.travel=this.wet ? .5 : 0;
        this.flick=0;
        if(!this.wet){
          this.read=Math.max(0,this.write-3);
          this.velocity=1;
        }
        this.target=this.read;
        this.period=period*sampleRate;
        this.held=true;
        this.coast=0;
      }
      // Ease from free running to hand control over half a revolution.
      // Count travel in either direction, so scratching back doesn't let go.
      this.travel=Math.min(.5,this.travel+Math.abs(turns));
      const t=2*this.travel;
      this.grip=t*t*(3-2*t);
      const seconds=turns*.9;
      if(turns)this.backward=turns<0;
      this.flick+=seconds/.035;
      const ahead=this.target-this.read+seconds*this.grip*sampleRate;
      this.target=this.read+Math.max(-.14*sampleRate,Math.min(.14*sampleRate,ahead));
    }else if(this.held){
      this.held=false;
      // Catch short flicks even when move and release arrive in one quantum.
      if(type==='release'&&this.backward&&this.flick<-1.5){
        this.velocity=Math.max(-5,this.flick);
        this.coast=Math.round(sampleRate*(.12-.075*this.velocity));
        this.brake=this.velocity/this.coast;
      }
    }
  }

  process(inputs,outputs){
    if(this.done)return false;
    const [left,right=left]=inputs[0], [l,r]=outputs[0];
    const [a,b]=this.tape;
    for(let i=0;i<l.length;i++){
      const x=left?left[i]:0,y=right?right[i]:0;
      const w=this.write%this.size;
      a[w]=x;b[w]=y;
      const dragging=this.held||this.coast>0;
      if(!dragging&&!this.wet){
        l[i]=x;r[i]=y;
        this.write++;
        continue;
      }
      if(this.held){
        const motor=1-this.grip;
        const goal=Math.max(-5,Math.min(5,motor+(this.target-this.read)*this.follow));
        this.target+=motor;
        this.flick*=this.flickDecay;
        this.velocity+=(goal-this.velocity)*this.smooth;
      }else if(this.coast>0){
        this.velocity-=this.brake;
        this.coast--;
      }
      this.wet=Math.max(0,Math.min(1,this.wet+(dragging?this.fade:-this.fade)));
      // Wrap by a whole phrase when pushing past live, or by recent audio
      // on the first pass. Never read uninitialized or overwritten samples.
      const first=Math.max(0,this.write-this.size+1);
      const end=this.write-1, span=end-first;
      if(span>0){
        this.read+=this.velocity;
        // A small clockwise nudge at live speed must not jump to an older bar.
        if(this.grip<.5&&this.read>=end){
          this.target-=this.read-end+1;
          this.read=end-1;
        }else if(this.read<first||this.read>=end){
          const loop=this.period>0&&this.period<=span?this.period:Math.min(span,sampleRate*.45);
          const jump=this.read<first?Math.ceil((first-this.read)/loop)*loop
            :-(1+Math.floor((this.read-end)/loop))*loop;
          this.read+=jump;this.target+=jump;
          this.seam=1;
          this.fromL=this.lastL;this.fromR=this.lastR;
        }
        // Average across skipped frames to soften aliasing on fast flicks.
        const speed=Math.abs(this.velocity),count=Math.max(1,Math.ceil(speed));
        let u=0,v=0;
        for(let n=0;n<count;n++){
          const pos=Math.max(first,Math.min(end,this.read-n*this.velocity/count));
          const k=Math.floor(pos),t=pos-k,j=k%this.size,h=(j+1)%this.size;
          u+=a[j]+t*(a[h]-a[j]);
          v+=b[j]+t*(b[h]-b[j]);
        }
        // A stationary stylus is silent, even at a nonzero sample value.
        const gain=Math.min(1,speed*12)/count;
        u*=gain;v*=gain;
        if(this.seam>0){
          u+=(this.fromL-u)*this.seam;v+=(this.fromR-v)*this.seam;
          this.seam-=1/(sampleRate*.003);
        }
        this.lastL=u;this.lastR=v;
        l[i]=x+(u-x)*this.wet;r[i]=y+(v-y)*this.wet;
      }else{l[i]=x;r[i]=y;}
      this.write++;
      if(!this.wet)this.velocity=this.seam=0;
    }
    return true;
  }
}
registerProcessor('landscape-turntable',Turntable);

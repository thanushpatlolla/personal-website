/* A shared continuous material surface, not per-word transforms. */
(() => {
  'use strict';
  const root = document.documentElement;
  const clock = document.querySelector('#clock');
  const still = document.querySelector('#still');
  const intro=document.querySelector('.intro');
  const listener=document.querySelector('#listener');
  let readingBox,readingHover=false,readingPinned=false,readingProgress=0,clarity=0;
  const readingDepth=46; // CSS pixels, near the mean descent of the melted type.
  // The document owns selection and copying. Align its native line boxes
  // with the settled reader, then undo that translation for texture coordinates.
  let readerOffset=0,hasSelection=false,selectionDirty=false;
  function alignReader(offset){
    if(readerOffset===offset)return;
    readerOffset=offset;
    intro.style.setProperty('--reader-offset',offset+'px');
  }
  function selectedRange(){
    const s=window.getSelection();
    if(!s?.rangeCount||s.isCollapsed)return null;
    const range=s.getRangeAt(0);
    return range.intersectsNode(intro)?range:null;
  }
  for(const link of intro.querySelectorAll('.reading a'))link.draggable=false;
  const note = document.querySelector('#time-note');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // Load clear, then immediately melt; reduced-motion preference stays still.
  let paused = motion.matches, energy = 1, charge = 1, holding = false, angle = null;
  let meltEnabled=!motion.matches,meltAge=0,clockGesture=null;
  let heldFor=0, ratchet=0, turn=0, recoil=0, lastKey=0, gestureCenter=null, gestureTurned=false;
  const DETENT=Math.PI/24;
  const secondsPerTurn=3*3600,secondsPerMelt=3*secondsPerTurn,day=24*3600;
  let windingOffset=0,keyWinding=false;
  let windingGain=1,lightSeconds=0,nightfall=0,defocus=0;
  const softLimit=1/6; // Half a turn of extra blur beyond the automatic melt.
  const nightAmount=()=>(1-Math.cos(2*Math.PI*lightSeconds/day))*.5;
  function advanceClock(turns){
    // One shared time scale for hand movement and the sky, including touch and hold.
    let seconds=turns*windingGain*secondsPerTurn;
    windingOffset+=seconds;
    // Retrace the light first. Blur that faded between gestures stays gone.
    if(seconds*lightSeconds<0){
      const reverse=Math.sign(seconds)*Math.min(Math.abs(lightSeconds),Math.abs(seconds));
      lightSeconds+=reverse;
      seconds-=reverse;
    }
    const next=charge-defocus-seconds/secondsPerMelt;
    charge=Math.max(0,Math.min(1,next));
    defocus=Math.max(0,Math.min(softLimit,-next));
    // Only time beyond the clear or blurred endpoints changes the light.
    lightSeconds+=(charge-defocus-next)*secondsPerMelt;
    if(Math.abs(lightSeconds)<1e-6)lightSeconds=0;
  }
  function settleClock(dt){
    // Return to the standard melt from either side without moving the sky.
    charge=Math.max(0,charge-dt/5.5);
    defocus=Math.max(0,defocus-dt*.09);
  }
  function ratchetStep(direction){
    advanceClock(direction/48);
    turn=Math.max(-.55,Math.min(.55,turn+direction*.035));
    recoil=direction*.018;
  }
  function localClockSeconds(){
    const now=new Date();return now.getHours()*3600+now.getMinutes()*60+now.getSeconds();
  }
  let last = 0, elapsed = 0, handTime = localClockSeconds(), frame;
  let W = 1, H = 1, timeBounds=null, controlRegions=[], lakeRegion=null, easterRegions=[], clockBox, ready = false, rebuilding = false;
  const material=new MeltField();
  const feel=new MeltFeel();
  const motionSettings={speed:1.633,sway:1,wave:1.0125,smoothing:0,persistence:1};
  let manualMelt=null,fluidActive=false,geometryDirty=true,pauseTween=null;
  const currentMelt=()=>pauseTween?pauseTween.from*(1-pauseTween.progress*pauseTween.progress*(3-2*pauseTween.progress)):(manualMelt===null?(paused?0:1-energy):manualMelt);
  const timing={frameMs:0,frames:0};
  let hoverPointer=null,clockHintDismissed=false;
  const hint=document.createElementNS('http://www.w3.org/2000/svg','svg');
  hint.id='interaction-hints';hint.setAttribute('aria-hidden','true');
  hint.innerHTML='<defs><marker id="wind-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 L7 4 L1 7" fill="none" stroke="#171b19"/></marker></defs><path id="time-underline" fill="none" stroke="currentColor"/><g id="wind-hint"><path fill="none" stroke="currentColor" marker-end="url(#wind-arrow)"/></g><text id="clock-cue" text-anchor="middle" fill="currentColor">click</text>';
  document.body.append(hint);
  const timeUnderline=hint.querySelector('#time-underline'),windHint=hint.querySelector('#wind-hint'),clockCue=hint.querySelector('#clock-cue');
  function updateHints(m){
    if(!ready)return;
    hint.setAttribute('viewBox',`0 0 ${W} ${H}`);hint.style.height=H+'px';
    const turning=meltEnabled||m>.025;
    const cueText=document.body.classList.contains('turntable')?'↺ scratch':turning?'↺ turn':'click';
    if(clockCue.textContent!==cueText)clockCue.textContent=cueText;
    const cueRim=clockRimPoints.map(([u,v])=>watchPoint(u,v,m));
    if(cueRim.length){
      // The traced lower rim sits left of the hands on the tilted face.
      const cueX=turning&&clockStyle!=='draped'
        ?watchPoint(340/700,.5,m)[0]
        :(Math.min(...cueRim.map(p=>p[0]))+Math.max(...cueRim.map(p=>p[0])))/2;
      clockCue.setAttribute('x',cueX);
      clockCue.setAttribute('y',Math.max(...cueRim.map(p=>p[1]))+24);
    }
    const p=hoverPointer,focus=document.activeElement;
    const pointerOnClock=p&&nearShape(boundary((u,v)=>watchPoint(u,v,m),.09,.01,.91,.99),p.x,p.y,24);
    if(p&&!pointerOnClock)clockHintDismissed=false;
    const onClock=holding||keyWinding||(!clockHintDismissed&&((focus===clock&&clock.matches(':focus-visible'))||pointerOnClock));
    const b=still.getBoundingClientRect();
    const onTime=(focus===still&&still.matches(':focus-visible'))||(p&&contains(boundary((x,y)=>flow(x,y,m,'text'),b.left-28,b.top+scrollY-22,b.right+28,b.bottom+scrollY+22),p.x,p.y));
    const showRim=onClock||window.photoJourney?.showing('clock-reward');
    timeUnderline.style.display=onTime&&W>760?'':'none';windHint.style.display=showRim?'':'none';
    if(onTime){let d='';for(let i=0;i<=16;i++){const a=flow(b.left+12+(b.width-12)*i/16,b.bottom+scrollY+3,m,'text');d+=(i?'L':'M')+a[0]+','+a[1];}timeUnderline.setAttribute('d',d);}
    if(showRim){
      // The arc is attached to UV points just outside the painted rim, so it
      // shares every deformation, perspective change and mouse pull of the dial.
      const edge=clockRimPoints;
      if(edge.length<2)return;
      let d='';
      for(let j=0;j<edge.length-1;j++)for(let i=0;i<8;i++){
        const t=i/8,a=edge[Math.max(0,j-1)],b=edge[j],c=edge[j+1],e=edge[Math.min(edge.length-1,j+2)];
        const curve=k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-e[k])*t*t+(-a[k]+3*b[k]-3*c[k]+e[k])*t*t*t);
        const q=watchPoint(curve(0),curve(1),m);
        d+=(d?'L':'M')+q[0]+','+q[1];
      }
      windHint.removeAttribute('transform');windHint.querySelector('path').setAttribute('d',d);
    }
    const onLink=p&&readingHover&&paintedLink(p.x,p.y,m);
    document.body.style.cursor=onClock?'grab':onTime||onLink?'pointer':readingHover?'text':'';
  }
  function overCopy(event){
    if(document.body.classList.contains('sampling')||!ready||!readingBox||event.target.closest('.hill-ui,.music,#still,#clock'))return false;
    const b=readingBox,x=event.clientX,y=event.clientY+scrollY;
    return x>b.left-16&&x<b.right+16&&y>b.top-10&&y<b.bottom+80*currentMelt()+12;
  }
  document.addEventListener('pointermove',e=>{
    hoverPointer=e.target.closest('.music,#still,.hill-ui')?null:{x:e.clientX,y:e.clientY+scrollY};
    readingHover=e.pointerType!=='touch'&&!holding&&overCopy(e);
    if(ready)updateHints(currentMelt());
  },{passive:true});
  document.addEventListener('pointerleave',()=>{hoverPointer=null;readingHover=false;if(ready)updateHints(currentMelt());});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!document.querySelector('#viewer').open)readingPinned=false;
  });
  const surface = document.createElement('canvas');
  surface.id = 'liquid-surface'; surface.setAttribute('aria-hidden','true');
  document.body.append(surface);
  const gl = surface.getContext('webgl', {alpha:false, antialias:true});
  // Leave real HTML and the photograph readable if the renderer is unavailable.
  if (!gl) return;
  function shader(type, source) {
    const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `
    attribute vec2 position; attribute vec2 uv; attribute float shade;
    varying vec2 tex; varying float light;
    void main(){gl_Position=vec4(position,0.,1.);tex=uv;light=shade;}`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 resolution;
    uniform float terrain; uniform float meltTint;
    uniform vec4 skyInk;
    varying vec2 tex; varying float light;
    uniform sampler2D image; uniform float night; uniform float sunset; uniform float isClock; uniform float clockWarm;
    void main(){vec4 c=texture2D(image,tex);if(c.a<.005)discard;
      // Include antialiased edges. Only the apricot selection and its
      // lettering are opaque with low blue in this part of the text layer.
      if(tex.y<skyInk.a && (c.a<.99 || c.b>.76)) c.rgb=skyInk.rgb;
      c.rgb*=light;
      if(isClock>.5){
        float l=dot(c.rgb,vec3(.2126,.7152,.0722));
        c.rgb=mix(vec3(l),c.rgb,.85);
        c.rgb=mix(c.rgb,vec3(.51,.53,.50),.09);
        c.rgb*=mix(vec3(1.),vec3(1.10,1.025,.88),clockWarm);
        // Warm variants share the photograph's subdued contrast and air color.
        c.rgb=mix(c.rgb,(c.rgb-.5)*.86+.5,clockWarm);
        c.rgb=mix(c.rgb,vec3(.55,.54,.45),clockWarm*.17);
      }
      c.rgb=mix(c.rgb,c.rgb*vec3(.65,.75,.88),meltTint);
      // Warm the horizon first, retaining the silhouettes through blue hour.
      float horizon=1.-smoothstep(.0,.31,abs(tex.y-.43));
      c.rgb+=sunset*horizon*vec3(.16,.033,-.04);
      vec3 moonlight=c.rgb*vec3(.14,.24,.42)+vec3(.009,.014,.046);
      c.rgb=mix(c.rgb,moonlight,night);
      if(terrain>.5 && night>.32 && tex.y<.46){
        // One stationary candidate per cell, with a soft horizon fade.
        vec2 grid=tex*resolution/38.;
        vec3 seed=fract(floor(grid).xyx*vec3(.1031,.1030,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        vec3 star=fract((seed.xxy+seed.yzz)*seed.zyx);
        float r=length(fract(grid)-(.1+.8*star.xy))*38.;
        float glow=1.-smoothstep(.15,1.25,r);
        c.rgb+=glow*star.z*star.z*.78*smoothstep(.32,1.,night)*(1.-smoothstep(.22,.46,tex.y));
      }
      gl_FragColor=c;}`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const pos = gl.getAttribLocation(program,'position'), uv = gl.getAttribLocation(program,'uv');
  const shade = gl.getAttribLocation(program,'shade');
  const night = gl.getUniformLocation(program,'night'), isClock = gl.getUniformLocation(program,'isClock');
  const terrain=gl.getUniformLocation(program,'terrain'),resolution=gl.getUniformLocation(program,'resolution');
  const meltTint=gl.getUniformLocation(program,'meltTint');
  const skyInk=gl.getUniformLocation(program,'skyInk');
  let inkBottom=0,inkProgress=0;
  const dayInk=[22,42,50],nightInk=[238,232,217];
  let ink=dayInk;
  root.style.setProperty('--sky-ink',`rgb(${ink.join(',')})`);
  function updateInk(dt){
    // Finish the fade even if the clock stops at dusk, so the text can't
    // get stuck at the same brightness as the sky.
    const target=nightfall>.41?1:0;
    if(inkProgress===target)return false;
    const step=dt/.38;
    inkProgress=paused||motion.matches?target:
      Math.max(0,Math.min(1,inkProgress+(target?step:-step)));
    const t=smooth(0,1,inkProgress);
    ink=dayInk.map((v,i)=>Math.round(v+(nightInk[i]-v)*t));
    root.style.setProperty('--sky-ink',`rgb(${ink.join(',')})`);
    return true;
  }
  const sunset=gl.getUniformLocation(program,'sunset');
  const clockWarm=gl.getUniformLocation(program,'clockWarm');
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  function texture() {
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;
  }
  const sceneTexture=texture(), textTexture=texture(), watchTexture=texture();
  const scene=document.createElement('canvas'), paint=document.createElement('canvas');
  const ctx=scene.getContext('2d'), brush=paint.getContext('2d');
  paint.width=paint.height=700;
  const photo=document.querySelector('#mountain-photo');
  let clockRequest=0;
  const clockModes=['original','warm','ridge','draped'];
  let clockStyle=new URLSearchParams(location.search).get('clock')||'warm';
  if(!clockModes.includes(clockStyle))clockStyle='warm';
  const originalWatch=new Image();originalWatch.src='/assets/user-crash-clock.webp';
  const drapedWatch=new Image();
  const drapedSrc='/assets/draped-clock-v1.png';
  if(clockStyle==='draped')drapedWatch.src=drapedSrc;
  const clockRimPoints=[];
  const album=document.querySelector('.record-cover img');
  let watch=clockStyle==='draped'?drapedWatch:originalWatch;
  document.body.dataset.clock=clockStyle;
  clock.querySelector('img').src=watch.src;
  function loaded(img){
    return new Promise((resolve,reject)=>{
      const cleanup=()=>{img.removeEventListener('load',onLoad);img.removeEventListener('error',onError);};
      const onLoad=()=>{cleanup();resolve();};
      const onError=()=>{cleanup();reject(new Error('Image failed to load: '+img.src));};
      // The warm and original clock share an Image. Each caller needs its own
      // listener; assigning onload twice strands one cold-cache startup waiter.
      img.addEventListener('load',onLoad,{once:true});
      img.addEventListener('error',onError,{once:true});
      if(img.complete){if(img.naturalWidth)onLoad();else onError();}
    });
  }
  const icons=[];
  async function prepareIcons(){
    for(const svg of document.querySelectorAll('.social-links svg')){
      const copy=svg.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
      copy.setAttribute('width','24');copy.setAttribute('height','24');
      copy.setAttribute('fill','#eee8d9');copy.setAttribute('color','#eee8d9');
      const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(copy));
      await loaded(img);icons.push({svg,img});
    }
  }
  function upload(t,c){gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);}
  function paintText() {
    const selection=selectedRange();
    const colors=selection&&getComputedStyle(root);
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    let n;
    while((n=walker.nextNode())){
      const el=n.parentElement;
      if(W<=760&&el.closest('#still,.music'))continue;
      if(!n.textContent.trim()||el.closest('script,style,svg,.landscape,#clock,.visually-hidden,.melt-ui,.hill-ui')||el.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
      const style=getComputedStyle(el);if(style.display==='none'||style.visibility==='hidden')continue;
      const range=document.createRange();let line='',left=0,top=0,height=0;
      ctx.font=`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      ctx.fillStyle=style.color;ctx.textBaseline='alphabetic';
      const inReader=intro.contains(n),offset=scrollY-(inReader?readerOffset:0);
      // Restrict each highlight to actual glyph runs. A range spanning a
      // block includes its whole bounding box, even the empty margins.
      let highlight;
      if(selection&&inReader&&selection.intersectsNode(n)){
        range.setStart(n,selection.startContainer===n?selection.startOffset:0);
        range.setEnd(n,selection.endContainer===n?selection.endOffset:n.length);
        highlight=new Path2D();
        for(const r of range.getClientRects()){
          if(r.width)highlight.rect(r.left,r.top+offset-1,r.width,r.height+2);
        }
      }
      const lines=[];
      const flush=()=>{if(line)lines.push([line,left,top+height*.79]);line='';};
      for(let i=0;i<n.length;i++){
        range.setStart(n,i);range.setEnd(n,i+1);const r=range.getBoundingClientRect();
        if(!r.width&&!r.height)continue;
        const y=r.top+offset;
        if(line&&Math.abs(y-top)>2)flush();
        if(!line){left=r.left;top=y;height=r.height;}line+=n.textContent[i];
      }
      flush();
      for(const args of lines)ctx.fillText(...args);
      if(highlight){
        ctx.save();
        ctx.fillStyle=colors.getPropertyValue('--selection-paper');
        ctx.fill(highlight);
        ctx.clip(highlight);
        ctx.fillStyle=colors.getPropertyValue('--selection-ink');
        for(const args of lines)ctx.fillText(...args);
        ctx.restore();
      }
    }
  }
  function paintTerrain(){
    ctx.clearRect(0,0,W,H);
    const scale=Math.max(W/photo.naturalWidth,H/photo.naturalHeight);
    ctx.filter='saturate(1.08)';
    ctx.drawImage(photo,(W-photo.naturalWidth*scale)/2,(H-photo.naturalHeight*scale)/2,photo.naturalWidth*scale,photo.naturalHeight*scale);
    ctx.filter='none';
    const veil=ctx.createLinearGradient(0,0,0,H);veil.addColorStop(0,'#12212a30');veil.addColorStop(.5,'#10233318');veil.addColorStop(1,'#03151e85');
    ctx.fillStyle=veil;ctx.fillRect(0,0,W,H);
    if(clockStyle==='ridge'&&clockBox){
      // Soft contact shadow follows the same terrain mesh as the watch.
      ctx.save();ctx.translate(clockBox.x+clockBox.size*.52,clockBox.y+clockBox.size*.67);
      ctx.scale(clockBox.size*.49,clockBox.size*.075);
      const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'#12201d66');shadow.addColorStop(1,'#12201d00');
      ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    upload(sceneTexture,scene);
  }
  let paintedFocus=false;
  function captureScene(){
    ctx.clearRect(0,0,W,H);
    if(document.body.classList.contains('sampling')){
      upload(textTexture,scene);
      return;
    }
    if(W>760&&album.complete&&album.naturalWidth){
      const cover=album.getBoundingClientRect();
      ctx.save();ctx.globalAlpha=.85;ctx.filter='saturate(.6)';
      ctx.drawImage(album,cover.left,cover.top+scrollY,cover.width,cover.height);ctx.restore();
    }
    paintText();
    for(const {svg,img} of icons){const b=svg.getBoundingClientRect();ctx.drawImage(img,b.left,b.top+scrollY-readerOffset,b.width,b.height);}
    const focus=document.activeElement;
    paintedFocus=focus&&!(W<=760&&focus.closest('#still,.music'))&&!focus.closest('.melt-ui,.hill-ui')&&focus.matches('a:focus-visible,#still:focus-visible,.music button:focus-visible');
    if(paintedFocus){
      const b=focus.getBoundingClientRect();ctx.strokeStyle='#fff1c9';ctx.lineWidth=1;
      if(focus===still){
        ctx.beginPath();ctx.moveTo(b.left+12,b.bottom+scrollY-3);
        ctx.lineTo(b.right,b.bottom+scrollY-3);ctx.stroke();
      }else ctx.strokeRect(b.left-4,b.top+scrollY-(intro.contains(focus)?readerOffset:0)-3,b.width+8,b.height+6);
    }
    upload(textTexture,scene);
  }
  function paintWatch(){
    if(clockStyle==='draped'){
      if(paint.width!==900||paint.height!==300){paint.width=900;paint.height=300;clockRimPoints.length=0;}
      brush.clearRect(0,0,900,300);brush.drawImage(drapedWatch,0,0,900,300);
      // Project live hands toward the numeral positions of the flattened face.
      const dial=[[.53,.34],[.64,.40],[.72,.36],[.82,.35],[.76,.46],[.65,.61],[.535,.67],[.39,.58],[.27,.52],[.21,.45],[.355,.40],[.45,.34]];
      const center=[.53,.47];
      for(const [hour,length,width,color] of [[handTime/3600%12,.58,4,'#28333b'],[handTime/300%12,.85,2.7,'#27323a'],[(Math.floor(handTime)%60)/5,.94,2.5,'#bc593b']]){
        const h=((hour%12)+12)%12,a=dial[Math.floor(h)],b=dial[(Math.floor(h)+1)%12],t=h%1;
        const end=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        brush.strokeStyle=color;brush.lineWidth=width;brush.lineCap='round';brush.beginPath();brush.moveTo(center[0]*900,center[1]*300);brush.lineTo((center[0]+(end[0]-center[0])*length)*900,(center[1]+(end[1]-center[1])*length)*300);brush.stroke();
      }
      brush.fillStyle='#8f754c';brush.beginPath();brush.arc(center[0]*900,center[1]*300,3,0,Math.PI*2);brush.fill();
      if(!clockRimPoints.length)clockRimPoints.push([.10,.66],[.3,.77],[.52,.84],[.7,.69],[.9,.55]);
      upload(watchTexture,paint);return;
    }
    if(paint.width!==700||paint.height!==700){paint.width=paint.height=700;clockRimPoints.length=0;}
    brush.clearRect(0,0,700,700);
    // Preserve the exact supplied PNG's aspect ratio and transparency.
    const scale=Math.min(700/watch.naturalWidth,700/watch.naturalHeight);
    const width=watch.naturalWidth*scale,height=watch.naturalHeight*scale;
    brush.drawImage(watch,(700-width)/2,(700-height)/2,width,height);
    if(!clockRimPoints.length){
      // Trace the actual alpha silhouette, not an estimated oval. This side
      // becomes the underside after banking the original dial to the left.
      const pixels=brush.getImageData(0,0,700,700).data;
      for(let y=42;y<665;y+=12){
        for(let x=1;x<697;x++)if(pixels[(y*700+x)*4+3]>180&&pixels[(y*700+x+2)*4+3]>180){
          clockRimPoints.push([(x-27)/700,y/700]);break;
        }
      }
    }
    // Hands are painted into the same texture, so numerals AND hands fold with it.
    brush.save();brush.translate(340,350);brush.scale(.63,1);
    for(const [a,len,width,color] of [[handTime/43200*2*Math.PI,105,7,'#28333b'],[handTime/3600*2*Math.PI,155,4,'#27323a'],[Math.floor(handTime)/60*2*Math.PI,182,5.5,'#d85b32']]){
      brush.save();brush.rotate(a);brush.strokeStyle=color;brush.lineWidth=width;brush.lineCap='round';brush.beginPath();brush.moveTo(0,17);brush.lineTo(0,-len);brush.stroke();brush.restore();
    }
    brush.fillStyle='#ac783d';brush.beginPath();brush.arc(0,0,8,0,7);brush.fill();brush.restore();
    upload(watchTexture,paint);
  }
  function resize(){
    if(!ready||rebuilding)return;rebuilding=true;
    // Exclude the previous canvas height when measuring a smaller viewport.
    surface.style.height='0px';
    hint.style.height='0px';
    for(const layer of document.querySelectorAll('.hill-layer,.clock-clue'))layer.style.height='0px';
    alignReader(0);
    W=innerWidth;
    if(W<=760)document.body.style.minHeight=Math.max(innerHeight,Math.ceil((intro.getBoundingClientRect().bottom+scrollY+115)/.549))+'px';
    else document.body.style.minHeight='';
    H=Math.max(innerHeight,document.body.scrollHeight);
    const dpr=Math.min(devicePixelRatio||1,2);
    surface.width=Math.round(W*dpr);surface.height=Math.round(H*dpr);
    surface.style.height=H+'px';scene.width=Math.round(W*dpr);scene.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    gl.uniform2f(resolution,W,H);
    gl.viewport(0,0,surface.width,surface.height);
    const area=document.querySelector('.clock-area');
    area.removeAttribute('style');clock.style.height='';
    const b=clock.getBoundingClientRect();
    const size=Math.min(b.width,b.height)*(W<761?.90:1.05);
    clockBox={x:b.left+(b.width-size)/2,y:b.top+scrollY-12,size};
    if(clockStyle==='ridge'){
      const cover=Math.max(W/photo.naturalWidth,H/photo.naturalHeight);
      const peakX=(W-photo.naturalWidth*cover)/2+photo.naturalWidth*.586*cover;
      const peakY=(H-photo.naturalHeight*cover)/2+photo.naturalHeight*.527*cover;
      const ridgeSize=W<761?Math.min(235,W*.60):Math.min(350,W*.30);
      clockBox={x:Math.max(8,Math.min(W-ridgeSize-8,peakX-ridgeSize*.23)),y:peakY-ridgeSize*.48,size:ridgeSize};
      Object.assign(area.style,{left:clockBox.x+'px',top:clockBox.y+'px',right:'auto',width:ridgeSize+'px',height:ridgeSize+'px'});
      clock.style.height=ridgeSize+'px';
    }
    const photoScale=Math.max(W/photo.naturalWidth,H/photo.naturalHeight);
    if(clockStyle==='draped'){
      const width=W<761?Math.min(220,W*.56):photo.naturalWidth*photoScale*.145;
      const height=width/3;
      const rawX=(W-photo.naturalWidth*photoScale)/2+photo.naturalWidth*.770*photoScale;
      const seatX=Math.max(width*.52+8,Math.min(W-width*.48-8,rawX));
      const seatY=(H-photo.naturalHeight*photoScale)/2+photo.naturalHeight*.558*photoScale;
      clockBox={x:seatX-width*.53,y:seatY-height*.48,width,height,size:width};
      Object.assign(area.style,{left:clockBox.x+'px',top:clockBox.y+'px',right:'auto',width:width+'px',height:height+'px'});clock.style.height=height+'px';
    }
    lakeRegion={x:(W-photo.naturalWidth*photoScale)/2+.343*photo.naturalWidth*photoScale,
      y:(H-photo.naturalHeight*photoScale)/2+.863*photo.naturalHeight*photoScale,
      rx:.085*photo.naturalWidth*photoScale,ry:.065*photo.naturalHeight*photoScale};
    easterRegions=[[.343,.863],[.725,.735],[.586,.545],[.770,.558]].map(([u,v])=>({
      x:(W-photo.naturalWidth*photoScale)/2+u*photo.naturalWidth*photoScale,
      y:(H-photo.naturalHeight*photoScale)/2+v*photo.naturalHeight*photoScale,
      rx:Math.max(72,.065*photo.naturalWidth*photoScale),ry:Math.max(64,.055*photo.naturalHeight*photoScale)}));
    material.resize(W,H);
    const bounds=intro.getBoundingClientRect();
    readingBox={left:bounds.left,top:bounds.top+scrollY,right:bounds.right,bottom:bounds.bottom+scrollY};
    feel.resize(W,H,(H-photo.naturalHeight*photoScale)/2,photo.naturalHeight*photoScale,{...readingBox,width:bounds.width,height:bounds.height});
    // Lift the content without moving the simulation's masks or changing page height.
    const besideClock=clockStyle==='warm'||clockStyle==='original';
    // The tilted face begins 14% down the square texture. Match the top
    // of the capitals (5px below the line box). On phones the bio sits below the clock.
    const dialTop=clockBox.y+.14*clockBox.size;
    const shift=besideClock?(W>760?dialTop-5-readingBox.top:-16):-4;
    intro.style.setProperty('--intro-shift',shift+'px');
    const bio=intro.querySelector('.bio');
    readingBox.top+=shift;readingBox.bottom+=shift;
    readingBox.lineBreak=readingBox.top+parseFloat(getComputedStyle(bio).lineHeight);
    readingBox.bioBottom=bio.getBoundingClientRect().bottom+scrollY;
    readingBox.socialTop=intro.querySelector('.social-links').getBoundingClientRect().top+scrollY;
    // In shallow windows the reading list lands on the dark ridges. Keep
    // the entire group ivory instead of changing color halfway down a link.
    const list=intro.querySelector('aside.reading').getBoundingClientRect();
    inkBottom=(list.bottom+scrollY+readingDepth>H*.52
      ? list.top+scrollY : readingBox.bottom+8)/H;
    const regions=W<=760?[]:[['.music',.70],['#still',.94]];
    const masks=[['.intro',.82],...regions].map(([selector,strength])=>{
      const b=document.querySelector(selector).getBoundingClientRect();
      return [(b.left-12)/W,(b.top+scrollY-12)/H,(b.right+12)/W,(b.bottom+scrollY+12)/H,strength,65/W,65/H];
    });
    material.setMasks(masks);
    const tb=still.getBoundingClientRect();timeBounds=W<=760?null:{left:tb.left,right:tb.right,top:tb.top+scrollY,bottom:tb.bottom+scrollY};
    controlRegions=regions.map(([selector])=>{const b=document.querySelector(selector).getBoundingClientRect();return {left:b.left-16,right:b.right+16,top:b.top+scrollY-16,bottom:b.bottom+scrollY+16};});
    // The navigation arrows protrude below the player. Allow for their height,
    // new song titles, keyboard focus rings and texture filtering at the edges.
    restrictTextGrid([readingBox,...controlRegions]);
    resetFluid();resetAmbient();geometryDirty=true;paintTerrain();captureScene();paintWatch();rebuilding=false;render(currentMelt());
  }
  const smooth=(a,b,x)=>{let t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
  const gauss=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
  // Viscous vector displacement: mouse motion deposits directional momentum.
  // Diffusion carries nearby paint along; friction stops motion without ripples.
  const FLUID_N=80;
  let fluidH=80, dragX,dragY,velX,velY,nextX,nextY,nextVX,nextVY;
  let fluidTime=0, previousPointer=null;
  function resetFluid(){
    fluidH=Math.max(40,Math.min(180,Math.round(FLUID_N*H/W)));
    [dragX,dragY,velX,velY,nextX,nextY,nextVX,nextVY]=Array.from({length:8},()=>new Float32Array(FLUID_N*fluidH));
    previousPointer=null;fluidTime=0;fluidActive=false;
  }
  function dragPaint(px,py,dx,dy){
    const radius=Math.min(110,Math.max(70,W*.085));
    const cx=px/W*(FLUID_N-1),cy=py/H*(fluidH-1);
    const rx=radius/W*(FLUID_N-1),ry=radius/H*(fluidH-1);
    for(let y=Math.max(1,Math.floor(cy-ry));y<Math.min(fluidH-1,cy+ry);y++)
      for(let x=Math.max(1,Math.floor(cx-rx));x<Math.min(FLUID_N-1,cx+rx);x++){
        const r=((x-cx)/rx)**2+((y-cy)/ry)**2;
        if(r>1)continue;
        const weight=Math.exp(-r*3)*(1-r),i=y*FLUID_N+x;
        velX[i]+=dx*material.options.drag*weight;velY[i]+=dy*material.options.drag*weight;
        fluidActive=true;
      }
  }
  function advanceFluid(dt){
    if(!fluidActive)return false;
    fluidTime+=dt;
    const viscosity=material.options.viscosity,damping=Math.exp(-material.options.damping/60);
    const retention=Math.pow(.994,1/motionSettings.persistence);
    while(fluidTime>=1/60){
      let activity=0;
      for(let y=1;y<fluidH-1;y++)for(let x=1;x<FLUID_N-1;x++){
        const i=y*FLUID_N+x;
        const lap=a=>a[i-1]+a[i+1]+a[i-FLUID_N]+a[i+FLUID_N]-4*a[i];
        nextVX[i]=(velX[i]+lap(velX)*viscosity)*damping;
        nextVY[i]=(velY[i]+lap(velY)*viscosity)*damping;
        nextX[i]=(dragX[i]+nextVX[i]/60+lap(dragX)*viscosity*.3235)*retention;
        // Disturbed pigment continues a small downward creep as momentum dies.
        nextY[i]=(dragY[i]+nextVY[i]/60+lap(dragY)*viscosity*.3235+Math.hypot(dragX[i],dragY[i])*.0006)*retention;
        activity=Math.max(activity,Math.abs(nextX[i]),Math.abs(nextY[i]),Math.abs(nextVX[i])*.1,Math.abs(nextVY[i])*.1);
      }
      [velX,nextVX]=[nextVX,velX];[velY,nextVY]=[nextVY,velY];
      [dragX,nextX]=[nextX,dragX];[dragY,nextY]=[nextY,dragY];
      fluidTime-=1/60;
      if(activity<.015){resetFluid();break;}
    }
    return true;
  }
  function fluidAt(field,u,v){
    const x=Math.max(0,Math.min(FLUID_N-1.001,u*(FLUID_N-1)));
    const y=Math.max(0,Math.min(fluidH-1.001,v*(fluidH-1)));
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,i=iy*FLUID_N+ix;
    return (field[i]*(1-fx)+field[i+1]*fx)*(1-fy)+(field[i+FLUID_N]*(1-fx)+field[i+FLUID_N+1]*fx)*fy;
  }
  // Slow, deterministic ambient creep. Manual progress holds a still reference
  // shape; normal clock mode breathes without requiring pointer movement.
  const AMBIENT_N=32;
  // Broad, low-amplitude traveling disturbances, separate from local dragging.
  let mouseWaves=[],waveTime=0,lastWaveTime=-1,waveDistance=0,lastWaveInput=-1;
  function emitMouseWave(x,y,dx,dy){
    const distance=Math.hypot(dx,dy);
    const freshGesture=waveTime-lastWaveInput>.18;
    lastWaveInput=waveTime;
    if(freshGesture){waveDistance=0;lastWaveTime=-1;}
    waveDistance+=distance;
    if(waveTime-lastWaveTime<.15||waveDistance<1||distance===0)return;
    mouseWaves.push({x,y,dx:dx/distance,dy:dy/distance,born:waveTime,strength:Math.max(.4,Math.min(1,waveDistance/65))});
    waveDistance=0;
    // Retire the oldest active front gradually instead of removing its displacement.
    const active=mouseWaves.filter(w=>w.retired===undefined);
    if(active.length>5)active[0].retired=waveTime;
    lastWaveTime=waveTime;
  }
  let ambientH=32,ambientX,ambientY,mouseWaveX,mouseWaveY,ambientTime=0,ambientBlend=0;
  function resetAmbient(){
    mouseWaves=[];waveTime=0;lastWaveTime=-1;waveDistance=0;lastWaveInput=-1;
    ambientH=Math.max(24,Math.min(90,Math.round(AMBIENT_N*H/W)));
    ambientX=new Float32Array(AMBIENT_N*ambientH);ambientY=new Float32Array(ambientX.length);mouseWaveX=new Float32Array(ambientX.length);mouseWaveY=new Float32Array(ambientX.length);ambientBlend=0;
  }
  function advanceAmbient(dt){
    if(manualMelt!==null){ambientBlend=0;return false;}
    waveTime+=dt;mouseWaves=mouseWaves.filter(w=>waveTime-w.born<16&&(w.retired===undefined||waveTime-w.retired<.45));
    ambientTime+=dt*motionSettings.speed;ambientBlend+=(1-ambientBlend)*(1-Math.exp(-dt*2));

    const copy=document.querySelector('.intro').getBoundingClientRect(),scroll=scrollY;
    for(let y=0;y<ambientH;y++)for(let x=0;x<AMBIENT_N;x++){
      const u=x/(AMBIENT_N-1),v=y/(ambientH-1),i=y*AMBIENT_N+x;
      const edge=smooth(0,.10,u)*smooth(0,.10,1-u)*smooth(0,.07,v)*smooth(0,.08,1-v);
      const protection=1-.45*smooth(copy.left-60,copy.left,u*W)*(1-smooth(copy.right,copy.right+60,u*W))*smooth(copy.top+scroll-60,copy.top+scroll,v*H)*(1-smooth(copy.bottom+scroll,copy.bottom+scroll+60,v*H));
      const copyWeight=(1-protection)/.45;
      const time=ambientTime*.10,fastTime=ambientTime*.20;
      const quiet=.53+.57*copyWeight;
      const strength=quiet*ambientBlend*edge*protection*(.18+.82*smooth(.08,.5,v))*material.options.intensity;
      const waveX=t=>material.noise(u*2.3+9.1+t,v*1.7+32.5+t*.37)-material.noise(u*2.3+9.1,v*1.7+32.5);
      const waveY=t=>material.noise(u*2.4+71.3-t*.24,v*2.1+6.8+t)-material.noise(u*2.4+71.3,v*2.1+6.8);
      const oldX=ambientX[i],oldY=ambientY[i];
      ambientX[i]=motionSettings.sway*28*(waveX(time)*(1-copyWeight)+waveX(fastTime)*copyWeight)*strength;
      ambientY[i]=motionSettings.sway*38*(waveY(time)*(1-copyWeight)+waveY(fastTime)*copyWeight)*strength;
      // Quiet, non-periodic sideways drift; gravity-driven sag lives in MeltFeel.
      // Keep the mouse-wave calculation below exactly as at checkpoint1bfb4fa.
      ambientX[i]*=.18;ambientY[i]*=.08;
      let rippleX=0,rippleY=0;
      for(const wave of mouseWaves){
        const age=waveTime-wave.born,rx=u*W-wave.x,ry=v*H-wave.y,r=Math.hypot(rx,ry);
        const width=Math.max(65,Math.min(W,H)*.085),front=age*114;
        const q=(r-front)/width;
        const retirement=wave.retired===undefined?1:1-smooth(0,.45,waveTime-wave.retired);
        const pulse=retirement*16*wave.strength*(1-Math.exp(-age*35))*Math.exp(-age*.10)*(1-smooth(12,16,age))*Math.exp(-q*q*1.5)*Math.cos(q*2);
        rippleX+=pulse*(wave.dx*.2+(r?rx/r:0)*.8);
        rippleY+=pulse*(wave.dy*.2+(r?ry/r:0)*.8);
      }
      const waveResponse=1-Math.exp(-dt/.08);
      mouseWaveX[i]+=(10.8*Math.tanh(rippleX/12)*edge*protection-mouseWaveX[i])*waveResponse;
      mouseWaveY[i]+=(10.8*Math.tanh(rippleY/12)*edge*protection-mouseWaveY[i])*waveResponse;
      const response=motionSettings.smoothing>0?1-Math.exp(-dt/motionSettings.smoothing):1;
      ambientX[i]=oldX+(ambientX[i]-oldX)*response;ambientY[i]=oldY+(ambientY[i]-oldY)*response;
    }
    return true;
  }
  function ambientAt(field,u,v){
    const x=Math.max(0,Math.min(AMBIENT_N-1.001,u*(AMBIENT_N-1))),y=Math.max(0,Math.min(ambientH-1.001,v*(ambientH-1)));
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,i=iy*AMBIENT_N+ix;
    return (field[i]*(1-fx)+field[i+1]*fx)*(1-fy)+(field[i+AMBIENT_N]*(1-fx)+field[i+AMBIENT_N+1]*fx)*fy;
  }
  function interaction(x,y,out=[0,0]){
    const u=x/W,v=y/H;
    const edge=smooth(0,.055,u)*smooth(0,.055,1-u)*smooth(0,.035,v)*smooth(0,.035,1-v);
    const scale=Math.max(.60,Math.min(1,W/980));
    out[0]=65*Math.tanh(fluidAt(dragX,u,v)/65)*edge*scale;out[1]=65*Math.tanh(fluidAt(dragY,u,v)/65)*edge*scale;
    return out;
  }
  // Cache the expensive static material map separately from the moving paint.
  // Ambient motion must not force reintegration of 20,000 unchanged base points.
  const mountainSettings={sideways:.897,vertical:.483,curlX:.01632,curlY:.00856,stretch:.1575};
  let baseMap=null;
  const dragA=new Float64Array(2),dragB=new Float64Array(2);
  function prepareBase(m){
    if(baseMap&&baseMap.version===material.version&&baseMap.feelVersion===feel.version){
      if(baseMap.m===m)return;
      if(baseMap.paint){
        baseMap.paint(m,baseMap.data);
        baseMap.type(m,baseMap.textData);
        baseMap.m=m;
        return;
      }
    }
    const nx=96,ny=Math.max(48,Math.min(144,Math.round(96*H/W)));
    const data=new Float32Array((nx+1)*(ny+1)*2),textData=new Float32Array(data.length);
    const photoHeight=photo.naturalHeight*Math.max(W/photo.naturalWidth,H/photo.naturalHeight);
    const photoTop=(H-photoHeight)/2;
    // Remove each column's shared ridge drift, not its vertical variation.
    // This leaves opposing pulls above/below the ridge instead of sinking land.
    const legacyShape=Object.values(feel.settings).some(s=>s.swirl===1&&s.sag===0&&s.drip===0&&s.settle===0);
    if(!legacyShape){
      const paint=feel.prepareGrid(nx,ny,'landscape'),type=feel.prepareGrid(nx,ny,'text');
      paint(m,data);type(m,textData);
      baseMap={nx,ny,data,textData,paint,type,m,version:material.version,feelVersion:feel.version};
      return;
    }
    const ridgeY=photoTop+photoHeight*.52;
    const ridgeDrift=Array.from({length:nx+1},(_,x)=>{
      const px=x*W/nx;return material.map(px,ridgeY,m)[1]-ridgeY;
    });
    for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
      const px=x*W/nx,py=y*H/ny,p=material.map(px,py,m),i=(y*(nx+1)+x)*2;
      const photoY=(py-photoTop)/photoHeight,u=px/W,v=py/H;
      const ridgeWeight=smooth(.10,.40,photoY)*(1-smooth(.70,1,photoY));
      const edge=smooth(0,.10,u)*smooth(0,.10,1-u)*smooth(0,.08,v)*smooth(0,.08,1-v);
      // Overlapping, smoothly feathered stretch bands: each has both upward
      // and downward motion. Their overlap mixes gently across the skyline.
      const stretchBand=(lo,hi)=>{
        const t=Math.max(0,Math.min(1,(photoY-lo)/(hi-lo)));
        return Math.sin(2*Math.PI*t)*Math.sin(Math.PI*t)**2;
      };
      const variation=.75+.25*material.noise(u*3.1+18,photoY*2+7);
      const stretch=photoHeight*.045*(stretchBand(.06,.59)+stretchBand(.45,1))*variation*m*material.options.intensity;
      // Stronger mountain curvature, with opposing curls rather than a shared sag.
      const mountainBend=smooth(.46,.56,photoY)*(1-smooth(.84,1,photoY));
      const curl=m*material.options.intensity*mountainBend*edge;
      data[i]=(p[0]-px)*(1+mountainSettings.sideways*mountainBend)
        +photoHeight*mountainSettings.curlX*Math.sin((photoY-.5)*14+u*4)*curl;
      const dy=p[1]-py;
      const terrain=smooth(.28,.44,photoY)*(1-smooth(.70,.96,photoY));
      const gentle=dy>0?dy*(1-.85*terrain):dy;
      const stretched=dy-.92*ridgeDrift[x]*ridgeWeight*smooth(0,.08,v)*smooth(0,.08,1-v)+stretch*edge;
      // Mostly the restrained mountain balance, with only a touch of stretch.
      const verticalBend=smooth(.56,.66,photoY)*(1-smooth(.84,1,photoY));
      data[i+1]=(gentle+mountainSettings.stretch*(stretched-gentle))*(1+mountainSettings.vertical*verticalBend)
        +photoHeight*mountainSettings.curlY*Math.sin(u*13+photoY*4)*curl;
      const landscape=feel.displacement(px,py,data[i],data[i+1],m,'landscape');
      const type=feel.displacement(px,py,data[i],data[i+1],m,'text');
      data[i]=landscape[0];data[i+1]=landscape[1];textData[i]=type[0];textData[i+1]=type[1];
    }
    baseMap={nx,ny,data,textData,m,version:material.version,feelVersion:feel.version};
  }
  function basePoint(x,y,kind){
    const {nx,ny}=baseMap,a=kind==='text'?baseMap.textData:baseMap.data;
    const gx=Math.max(0,Math.min(nx-1e-6,x/W*nx)),gy=Math.max(0,Math.min(ny-1e-6,y/H*ny));
    const ix=Math.floor(gx),iy=Math.floor(gy),fx=gx-ix,fy=gy-iy,i=(iy*(nx+1)+ix)*2,stride=(nx+1)*2;
    return [x+(a[i]*(1-fx)+a[i+2]*fx)*(1-fy)+(a[i+stride]*(1-fx)+a[i+stride+2]*fx)*fy,
      y+(a[i+1]*(1-fx)+a[i+3]*fx)*(1-fy)+(a[i+stride+1]*(1-fx)+a[i+stride+3]*fx)*fy,1];
  }
  function flow(x,y,m,kind='landscape',strength){
    if(m===0)return [x,y,1];
    prepareBase(m);const p=basePoint(x,y,kind);
    p[1]+=feel.settling(x,y,m,meltAge,kind,strength);
    if(fluidActive){
      const beforeX=p[0],beforeY=p[1];
      const step=m/4;
      for(let i=0;i<4;i++){
        interaction(p[0],p[1],dragA);
        // A stationary point samples the same velocity on every remaining step.
        if(dragA[0]===0&&dragA[1]===0)break;
        interaction(p[0]+dragA[0]*step*.5,p[1]+dragA[1]*step*.5,dragB);
        const nextX=p[0]+dragB[0]*step,nextY=p[1]+dragB[1]*step;
        if(nextX===p[0]&&nextY===p[1])break;
        p[0]=nextX;p[1]=nextY;
      }
      let protection=0;
      for(const b of easterRegions)protection=Math.max(protection,Math.exp(-(((x-b.x)/b.rx)**2+((y-b.y)/b.ry)**2)));
      p[0]=beforeX+(p[0]-beforeX)*(1-.85*protection);
      p[1]=beforeY+(p[1]-beforeY)*(1-.85*protection);
      // Protect this control from mouse pulls, while letting ambient waves pass.
      if(timeBounds){
        const b=timeBounds;
        const weight=smooth(b.left-65,b.left-12,x)*(1-smooth(b.right+12,b.right+65,x))*smooth(b.top-60,b.top-10,y)*(1-smooth(b.bottom+10,b.bottom+60,y));
        p[0]=beforeX+(p[0]-beforeX)*(1-.86*weight);
        p[1]=beforeY+(p[1]-beforeY)*(1-.86*weight);
      }
    }
    if(manualMelt===null&&(!paused||pauseTween)&&ambientBlend>0){
      const u=p[0]/W,v=p[1]/H;
      const cover=Math.max(W/photo.naturalWidth,H/photo.naturalHeight),photoHeight=photo.naturalHeight*cover;
      const photoY=(y-(H-photoHeight)/2)/photoHeight;
      const mountainMotion=1-.19*smooth(.46,.58,photoY);
      const swirl=feel.values(y,kind).swirl;
      const drift=feel.drift(x,y,m,ambientTime,kind);
      p[0]+=drift[0]*ambientBlend;p[1]+=drift[1]*ambientBlend;
      p[0]+=(ambientAt(ambientX,u,v)*swirl+ambientAt(mouseWaveX,u,v))*m*mountainMotion;
      p[1]+=(ambientAt(ambientY,u,v)*swirl+ambientAt(mouseWaveY,u,v))*m*mountainMotion;
    }
    // Keep the lake recognizable and easier to catch as the surrounding paint moves.
    if(lakeRegion){
      const b=lakeRegion,weight=Math.exp(-(((x-b.x)/b.rx)**2+((y-b.y)/b.ry)**2));
      p[0]=x+(p[0]-x)*(1-.75*weight);p[1]=y+(p[1]-y)*(1-.75*weight);
    }
    if(kind==='text')for(const b of controlRegions){
      const weight=smooth(b.left-35,b.left,x)*(1-smooth(b.right,b.right+35,x))*smooth(b.top-35,b.top,y)*(1-smooth(b.bottom,b.bottom+35,y));
      p[0]=x+(p[0]-x)*(1-.88*weight);p[1]=y+(p[1]-y)*(1-.88*weight);
    }
    // Take up extra space between rows as they melt, before the reader
    // restores the normal spacing. Hit testing uses this same displacement.
    if(kind==='text'){
      const b=readingBox;
      if(x>=b.left-24&&x<=b.right+24&&y<b.bottom+24){
        p[1]-=m*(3*smooth(b.lineBreak-5,b.lineBreak+5,y)+6*smooth(b.bioBottom,b.socialTop,y));
      }
    }
    // Leave the simulation running, including pointer waves. Only taper
    // the final displacement inside the reader and its feathered margin.
    if(clarity>0){
      const b=readingBox;
      const dx=Math.max(0,b.left-x,x-b.right);
      const dy=Math.max(0,b.top-y,y-b.bottom-(kind==='text'?0:readingDepth*m));
      const weight=clarity*(1-smooth(18,158,Math.hypot(dx,dy)));
      p[0]+=(x-p[0])*weight;
      // Settle the letters near their melted baseline so links stay in reach.
      p[1]+=(y+(kind==='text'?readingDepth*m:0)-p[1])*weight;
    }
    return p;
  }
  document.addEventListener('pointermove',event=>{
    if(!ready||holding||paused||event.pointerType==='touch'||event.target.closest('.melt-ui,.hill-ui')){previousPointer=null;return;}
    const x=event.clientX,y=event.clientY+scrollY;
    if(previousPointer){
      const dx=x-previousPointer.x,dy=y-previousPointer.y,distance=Math.hypot(dx,dy);
      if(distance>0&&distance<250){
        emitMouseWave(x,y,dx,dy);
        const steps=Math.max(1,Math.ceil(distance/16));
        for(let i=1;i<=steps;i++)dragPaint(previousPointer.x+dx*i/steps,previousPointer.y+dy*i/steps,dx/steps,dy/steps);
      }
    }
    previousPointer={x,y};
  },{passive:true});
  document.addEventListener('pointerleave',()=>{previousPointer=null;});
  let centerCache=null;
  function watchPoint(u,v,m){
    // Keep clock softening and world-space descent gentler than the landscape.
    m*=.75;
    if(clockStyle==='draped'){
      // No independent wandering: the cutout, hands, shadow, and terrain share flow.
      return flow(clockBox.x+u*clockBox.width,clockBox.y+v*clockBox.height,m);
    }
    // A restrained painted Crash is the resting shape. The watch then enters
    // precisely the same world-space paint/water field as the mountain and type.
    const softness=m*material.options.intensity;
    const lower=smooth(.48,.98,v);
    // A stable spindle, a soft waist, and a heavier, slightly swollen trailing end.
    const width=1+softness*(.10*gauss(v,.84,.13)-.07*gauss(v,.66,.12));
    let x=.5+(u-.5)*width+softness*.028*lower*lower;
    let y=v+softness*.09*lower*lower;
    // Bank across the sky: a shallow, slightly receding plane rather than
    // an upright hanging dial. Shared world flow still bends the whole face.
    const tilt=(clockStyle==='ridge'?-1.37:-1.047)+turn*.12+recoil;
    const px=(x-.5)*.82,py=y-.5;
    const bankX=px*Math.cos(tilt)-py*Math.sin(tilt);
    const bankY=px*Math.sin(tilt)+py*Math.cos(tilt);
    // Yaw AFTER banking: the screen-right edge recedes and becomes smaller.
    const yaw=.60,depth=1+bankX*Math.sin(yaw)*.85;
    x=.5+bankX*Math.cos(yaw)/depth;
    y=.5+bankY/depth+softness*.065*material.options.gravity*lower*lower;
    if(clockStyle==='ridge'){
      // Lay the same painted dial over a shoulder, sagging between supports.
      x=.5+bankX*.98;
      // Shoulder rests on the ridge; the far end spills down its slope.
      // A one-sided drape avoids a suspended hammock silhouette.
      y=.49+bankY*.83+(.07+softness*.035)*gauss(bankX,.04,.29)
        +.13*smooth(-.20,.43,bankX);
    }
    const originalX=clockBox.x+x*clockBox.size,originalY=clockBox.y+y*clockBox.size;
    const world=flow(originalX,originalY,m);
    if(!centerCache||centerCache.m!==m)centerCache={m,p:flow(clockBox.x+clockBox.size*.5,clockBox.y+clockBox.size*.5,m)};
    const center=centerCache.p;
    // Freeze the spindle relative to the case while letting its perimeter soften.
    const rigid=(clockStyle==='ridge'?0:material.options.anchoring*.75)*Math.exp(-((u-.5)**2+(v-.5)**2)/.038);
    const anchorX=originalX+center[0]-(clockBox.x+clockBox.size*.5);
    const anchorY=originalY+center[1]-(clockBox.y+clockBox.size*.5);
    // A small extra wander of the whole case, shared by hands and hit targets.
    const driftTime=typeof ambientTime==='number'?ambientTime:0;
    const driftBlend=typeof ambientBlend==='number'?ambientBlend:0;
    const driftScale=clockStyle==='ridge'?0:m*material.options.intensity*driftBlend*clockBox.size/265;
    const driftX=(12*Math.sin(driftTime*.13)+5*Math.sin(driftTime*.23))*driftScale;
    const driftY=(8*Math.sin(driftTime*.11)+3*Math.sin(driftTime*.19))*driftScale;
    return [world[0]*(1-rigid)+anchorX*rigid+driftX,world[1]*(1-rigid)+anchorY*rigid+driftY,(clockStyle==='ridge'?.97-.13*smooth(.30,.95,v):1)-softness*.045*gauss(v,.72,.14)];
  }
  function createGrid(nx,ny){
    const vertices=new Float32Array((nx+1)*(ny+1)*5),indices=new Uint16Array(nx*ny*6);
    let k=0;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const a=j*(nx+1)+i,b=a+nx+1;
      for(const n of [a,b,a+1,a+1,b,b+1])indices[k++]=n;
    }
    const vb=gl.createBuffer(),ib=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    return {nx,ny,vertices,vb,ib,count:indices.length};
  }
  const sceneGrid=createGrid(128,112),textGrid=createGrid(128,112),watchGrid=createGrid(64,80);
  // Keep the exact original UV grid and triangles wherever the text texture
  // can contain ink. Empty cells need neither a draw nor a fluid simulation.
  function restrictTextGrid(boxes){
    const {nx,ny,ib}=textGrid;
    const active=new Uint8Array((nx+1)*(ny+1)),indices=[];
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=i*W/nx,y=j*H/ny;
      if(!boxes.some(b=>x+W/nx>=b.left-20&&x<=b.right+40&&y+H/ny>=b.top-40&&y<=b.bottom+60))continue;
      const a=j*(nx+1)+i,b=a+nx+1;
      active[a]=active[a+1]=active[b]=active[b+1]=1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    textGrid.count=indices.length;textGrid.active=active;
  }
  let lastGeometryMelt=-1,lastTurn=-1,lastRecoil=-1;
  function mesh(tex,m,watchLayer,dirty,textLayer=false){
    const grid=watchLayer?watchGrid:textLayer?textGrid:sceneGrid,{nx,ny,vertices}=grid;
    gl.bindBuffer(gl.ARRAY_BUFFER,grid.vb);
    if(dirty){
      const kind=textLayer?'text':'landscape';
      // Only the fixed meshes can reuse material samples. The watch itself moves.
      if(!watchLayer&&grid.version!==feel.version){
        grid.strength=new Float64Array((nx+1)*(ny+1));
        for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
          grid.strength[j*(nx+1)+i]=feel.settleStrength(i/nx*W,j/ny*H,kind);
        }
        grid.version=feel.version;
      }
      let k=0;for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        if(textLayer&&!grid.active[j*(nx+1)+i]){k+=5;continue;}
        const u=i/nx,v=j/ny,p=watchLayer?watchPoint(u,v,m):flow(u*W,v*H,m,kind,grid.strength[j*(nx+1)+i]);
        vertices[k++]=p[0]/W*2-1;vertices[k++]=1-p[1]/H*2;vertices[k++]=u;vertices[k++]=v;vertices[k++]=p[2];
      }
      gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
    }
    for(const [loc,size,offset] of [[pos,2,0],[uv,2,8],[shade,1,16]]){
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,20,offset);
    }
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1f(isClock,watchLayer?1:0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,grid.ib);
    gl.drawElements(gl.TRIANGLES,grid.count,gl.UNSIGNED_SHORT,0);
  }
  function render(melt){
    root.style.setProperty('--melt',melt.toFixed(3));
    if(!ready||!clockBox)return;
    alignReader(readingDepth*melt);
    if(pendingCopy){
      pendingCopy=false;
      if(selectionDirty||W>760||document.activeElement?.closest('.intro')||paintedFocus)captureScene();
      selectionDirty=false;
    }
    const started=performance.now();centerCache=null;
    const dirty=geometryDirty||melt!==lastGeometryMelt;
    gl.clearColor(.035,.075,.09,1);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(meltTint,melt*.12);
    const blur=defocus>0?'blur('+(1.8*defocus/softLimit).toFixed(2)+'px)':'none';
    if(surface.style.filter!==blur)surface.style.filter=blur;
    gl.uniform1f(clockWarm,clockStyle==='original'||clockStyle==='draped'?0:.45);
    if(document.body.classList.contains('sampling'))document.body.classList.toggle('studio-night',nightfall>.46);
    gl.uniform1f(night,nightfall);
    gl.uniform1f(sunset,4*nightfall*(1-nightfall));
    gl.uniform1f(terrain,1);
    mesh(sceneTexture,melt,false,dirty);
    gl.uniform1f(terrain,0);
    gl.uniform1f(sunset,0);
    gl.uniform1f(night,0);
    gl.uniform4f(skyInk,ink[0]/255,ink[1]/255,ink[2]/255,inkProgress===1?0:inkBottom);
    mesh(textTexture,melt,false,dirty,true);
    gl.uniform4f(skyInk,0,0,0,0);
    gl.uniform1f(night,nightfall*.46);
    mesh(watchTexture,melt,true,dirty||turn!==lastTurn||recoil!==lastRecoil);
    if(!listener.hidden){
      const scale=Math.max(W/photo.naturalWidth,H/photo.naturalHeight);
      const seat=flow(W/2-.065*photo.naturalWidth*scale,H/2+.049*photo.naturalHeight*scale,melt);
      window.photoJourney?.pin('listener',seat[0]-4,seat[1]-66,'a guitar pedal',listener);
      listener.style.transform=`translate(${seat[0]}px,${seat[1]}px) translate(-59%,-99%)`;
    }
    lastGeometryMelt=melt;lastTurn=turn;lastRecoil=recoil;geometryDirty=false;
    updateHints(melt);
    timing.frameMs=performance.now()-started;timing.frames++;
  }
  let lastSecond=-1, previousMelt=-1;
  function update(now){
    const dt=Math.min(.15,(now-(last||now))/1000);last=now;
    if(pauseTween){
      pauseTween.progress=Math.min(1,pauseTween.progress+dt/3);geometryDirty=true;
      if(pauseTween.progress===1){pauseTween=null;charge=energy=1;resetFluid();resetAmbient();}
    }
    if(!paused){
      const motionDt=dt;
      if(currentMelt()>.001&&!holding)meltAge+=dt;else if(currentMelt()<=.001)meltAge=0;
      if(motionDt>0&&advanceFluid(motionDt))geometryDirty=true;
      if(motionDt>0&&advanceAmbient(motionDt)&&currentMelt()>.001)geometryDirty=true;
      heldFor=holding?heldFor+dt:0;
      if(holding&&heldFor>.42&&!gestureTurned)advanceClock(-dt*.8);
      handTime=localClockSeconds()+((holding||keyWinding)?windingOffset:0);
      if(!holding&&!keyWinding&&meltEnabled)settleClock(dt);
      const targetNight=nightAmount();
      if(Math.abs(targetNight-nightfall)>.0001){
        nightfall+=(targetNight-nightfall)*(1-Math.exp(-dt*9));
        geometryDirty=true;
      }
      const reading=readingHover||readingPinned||hasSelection||(intro.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'));
      const next=Math.max(0,Math.min(1,readingProgress+dt*(reading?1/1.6:-1/2)));
      if(next!==readingProgress){
        readingProgress=next;
        clarity=smooth(0,1,next);
        geometryDirty=true;
      }
      energy+=(charge-energy)*(1-Math.exp(-dt*16));
      recoil*=Math.exp(-dt*19);
      if(!holding){turn*=Math.exp(-dt*10);}
      elapsed+=dt;
    }
    { // Render active deformation on every animation frame; idle geometry is cached.
      const melt=currentMelt();
      const tick=Math.floor(handTime)!==lastSecond;
      if(ready&&(holding||tick)){paintWatch();lastSecond=Math.floor(handTime);}
      const inkChanged=updateInk(dt);
      if(inkChanged||geometryDirty||holding||keyWinding||tick||Math.abs(previousMelt-melt)>.0001||Math.abs(turn)>.0001||Math.abs(recoil)>.0001||paused){render(melt);previousMelt=melt;}
      elapsed=0;
    }
    if(!paused||pauseTween)frame=requestAnimationFrame(update);
  }
  function start() { cancelAnimationFrame(frame); last = 0; frame = requestAnimationFrame(update); }
  function syncTimeControl(){
    const stopped=paused||(!meltEnabled&&currentMelt()<.001);
    still.textContent=stopped?'let time pass':'pause time';
    still.setAttribute('aria-pressed',String(stopped));
  }
  function refreshTimeControl(){syncTimeControl();if(ready){captureScene();geometryDirty=true;}}
  function setPaused(value) {
    const from=currentMelt(),wasTransitioning=!!pauseTween;
    pauseTween=null;
    defocus=0;
    if(!value&&wasTransitioning)charge=energy=1-from;
    manualMelt=null;
    paused = value;
    windingOffset=0;keyWinding=false;
    if(!paused)handTime=localClockSeconds();
    holding = false;
    angle = null;
    document.body.classList.toggle('paused', paused);
    syncTimeControl();
    note.textContent = paused ? 'a moment, held' : 'time is passing';
    if(paused){
      if(ready&&!motion.matches&&from>.001)pauseTween={from,progress:0};
      else {charge=energy=1;resetFluid();resetAmbient();}
      geometryDirty=true;
    }
    if(ready)captureScene();
    render(currentMelt());
    start();
  }
  function wind(pointerType) {
    windingGain=pointerType==='touch'?2:1;
    document.dispatchEvent(new Event('clockwind'));
    if(currentMelt()>.025)meltEnabled=true;
    useClock();
    if (paused) setPaused(false);
    holding = true;heldFor=0;gestureTurned=false;ratchet=0;
    note.textContent = 'turning back time';
  }
  function beginMelting(){
    lightSeconds=0;manualMelt=null;meltEnabled=true;
    if(paused)setPaused(false);
    geometryDirty=true;refreshTimeControl();start();
  }
  function showClear(){
    lightSeconds=0;meltEnabled=false;manualMelt=null;pauseTween=null;
    defocus=0;charge=energy=1;meltAge=0;resetFluid();resetAmbient();geometryDirty=true;refreshTimeControl();
    if(paused&&!motion.matches)setPaused(false);else {render(0);start();}
  }
  function release(event) {
    const wasWinding=holding||keyWinding;
    const gesture=clockGesture;
    clockGesture=null;
    if(wasWinding){
      const released=event?.type==='pointerup'||event?.type==='keyup';
      document.dispatchEvent(new Event(released?'clockrelease':'clockcancel'));
    }
    const tap=event?.type==='pointerup'&&gesture&&!gesture.moved&&!gestureTurned&&performance.now()-gesture.startedAt<500;
    windingGain=1;windingOffset=0;keyWinding=false;
    if(!paused)handTime=localClockSeconds();
    clockHintDismissed=true;windHint.style.display='none';holding=false;angle=null;gestureCenter=null;
    if(wasWinding&&charge>=.999)charge=energy=1;
    if(wasWinding&&!paused){meltEnabled=true;refreshTimeControl();}
    if(tap&&gesture.startedClear)beginMelting();
    if(tap&&heldFor<=.42)document.dispatchEvent(new Event('clocktap'));
    note.textContent=paused?'a moment, held':meltEnabled?'time is passing':'click the clock to melt';
  }
  function pointerAngle(event) {
    const center=gestureCenter||watchPoint(.5,.5,currentMelt());
    return Math.atan2(event.clientY+scrollY-center[1],event.clientX-center[0]);
  }
  function contains(polygon,x,y){
    let inside=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[i],b=polygon[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }
    return inside;
  }
  function nearShape(polygon,x,y,padding){
    if(contains(polygon,x,y))return true;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[j],b=polygon[i],dx=b[0]-a[0],dy=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
      if(Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)<=padding)return true;
    }
    return false;
  }
  function boundary(map,x0,y0,x1,y1){
    const points=[];
    for(let i=0;i<=16;i++)points.push(map(x0+(x1-x0)*i/16,y0));
    for(let i=1;i<=16;i++)points.push(map(x1,y0+(y1-y0)*i/16));
    for(let i=1;i<=16;i++)points.push(map(x1-(x1-x0)*i/16,y1));
    for(let i=1;i<16;i++)points.push(map(x0,y1-(y1-y0)*i/16));
    return points;
  }
  document.addEventListener('pointerdown',event=>{
    if(!ready||!event.isPrimary||event.button!==0||event.target.closest('.music,#still,.hill-ui')||overCopy(event))return;
    const m=currentMelt();
    const outline=boundary((u,v)=>watchPoint(u,v,m),.09,.01,.91,.99);
    if(!nearShape(outline,event.clientX,event.clientY+scrollY,24))return;
    event.preventDefault();clock.focus({preventScroll:true});
    clockGesture={startedClear:m<.025&&!pauseTween,startedAt:performance.now(),x:event.clientX,y:event.clientY,moved:false};
    gestureCenter=watchPoint(.5,.5,m);clock.setPointerCapture(event.pointerId);wind(event.pointerType);angle=pointerAngle(event);
  });
  // Follow the same mesh throughout the transition. The HTML provides
  // real links and keyboard focus, and never replaces the painted type.
  function paintedHit(el,x,y,m,padX=0,padY=0){
    const b=el.getBoundingClientRect();
    if(!b.width||!b.height)return false;
    const offset=intro.contains(el)?readerOffset:0;
    if(clarity===1&&intro.contains(el)){
      const localY=y-scrollY;
      return x>=b.left-padX&&x<=b.right+padX&&localY>=b.top-padY&&localY<=b.bottom+padY;
    }
    const shape=boundary((u,v)=>flow(u,v,m,'text'),b.left-padX,b.top+scrollY-offset-padY,b.right+padX,b.bottom+scrollY-offset+padY);
    return contains(shape,x,y);
  }
  function paintedLink(x,y,m){
    for(const link of intro.querySelectorAll('a')){
      if(paintedHit(link,x,y,m,W<=760?5:0,W<=760?3:0))return link;
    }
  }
  document.addEventListener('click',event=>{
    if(!ready||event.detail===0)return;
    if(selectedRange()&&overCopy(event)){
      event.preventDefault();event.stopPropagation();return;
    }
    readingPinned=overCopy(event);
    if(event.target.closest('.melt-ui,.hill-ui')||(W<=760&&event.target.closest('#still,.music')))return;
    if(document.body.classList.contains('sampling'))return;
    const x=event.clientX,y=event.clientY+scrollY,m=currentMelt();
    const link=paintedLink(x,y,m);
    if(link&&link===event.target.closest('a'))return;
    event.preventDefault();event.stopPropagation();
    if(link){link.click();return;}
    if(W<=760)return;
    if(paintedHit(still,x,y,m,28,22)){toggleTime();return;}
    for(const button of document.querySelectorAll('.music button')){
      if(paintedHit(button,x,y,m)){button.click();return;}
    }
  },true);
  clock.addEventListener('pointermove', event => {
    if (!holding || angle === null) return;
    if(clockGesture&&Math.hypot(event.clientX-clockGesture.x,event.clientY-clockGesture.y)>6)clockGesture.moved=true;
    const center=gestureCenter;
    // Ignore the singularity at the spindle; crossing it is not a turn.
    if(Math.hypot(event.clientX-center[0],event.clientY+scrollY-center[1])<clockBox.size*.055){angle=pointerAngle(event);return;}
    const next = pointerAngle(event);
    const delta = Math.atan2(Math.sin(next-angle),Math.cos(next-angle));
    ratchet+=delta;
    if(Math.abs(ratchet)>.04)gestureTurned=true;
    if(gestureTurned&&document.body.classList.contains('turntable')){
      document.dispatchEvent(new CustomEvent('clockdrag',{detail:delta/(2*Math.PI)}));
    }
    while(ratchet>=DETENT){ratchetStep(1);ratchet-=DETENT;}
    while(ratchet<=-DETENT){ratchetStep(-1);ratchet+=DETENT;}
    angle=next;
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture','blur']) clock.addEventListener(type, release);
  clock.addEventListener('keydown', event => {
    lastKey=performance.now();
    if(['ArrowRight','ArrowUp','ArrowLeft','ArrowDown'].includes(event.key)){
      event.preventDefault();useClock();if(paused)setPaused(false);keyWinding=true;const d=['ArrowLeft','ArrowDown'].includes(event.key)?-1:1;ratchetStep(d);ratchetStep(d);
      if(document.body.classList.contains('turntable'))document.dispatchEvent(new CustomEvent('clockdrag',{detail:d/24}));
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();if(currentMelt()<.025&&!holding){beginMelting();return;}if(!holding)wind();
    }
  });
  clock.addEventListener('keyup', event => {
    if ([' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {event.preventDefault();lastKey=performance.now();release(event);}
  });
  clock.addEventListener('click', event => {
    if(event.detail===0&&!holding&&performance.now()-lastKey>500){
      if(currentMelt()<.025){beginMelting();return;}
      useClock();if(paused)setPaused(false);for(let i=0;i<4;i++)ratchetStep(-1);
    }
  });
  function useClock(){
    if(manualMelt!==null){charge=energy=1-manualMelt;manualMelt=null;}
  }
  window.melting={
    getFeel(){return feel.snapshot();},
    configureFeel(region,values){feel.configure(region,values);baseMap=null;geometryDirty=true;if(ready)render(currentMelt());return feel.snapshot();},
    presetFeel(name){feel.preset(name);baseMap=null;geometryDirty=true;if(ready)render(currentMelt());return feel.snapshot();},
    melt:beginMelting,clear:showClear,
    previewMelt(value){pauseTween=null;manualMelt=null;meltEnabled=false;charge=energy=1-Math.max(0,Math.min(1,Number(value)||0));geometryDirty=true;if(paused&&!motion.matches)setPaused(false);start();},
    getMotionSettings(){return {...motionSettings,viscosity:material.options.viscosity,damping:material.options.damping};},
    setMotionSettings(values){
      const limits={speed:[.1,4],sway:[0,3],wave:[0,3],smoothing:[0,3],persistence:[.25,5]};
      for(const [key,[lo,hi]] of Object.entries(limits)){const value=Number(values[key]);if(Number.isFinite(value))motionSettings[key]=Math.max(lo,Math.min(hi,value));}
      const fluid={};for(const key of ['viscosity','damping'])if(Number.isFinite(Number(values[key])))fluid[key]=Number(values[key]);
      material.configure(fluid);geometryDirty=true;return this.getMotionSettings();
    },
    getMountainSettings(){return {...mountainSettings};},
    setMountainSettings(values){
      const limits={sideways:[0,2],vertical:[0,1.5],curlX:[0,.04],curlY:[0,.03],stretch:[0,1]};
      for(const [key,[lo,hi]] of Object.entries(limits)){const v=Number(values[key]);if(Number.isFinite(v))mountainSettings[key]=Math.max(lo,Math.min(hi,v));}
      baseMap=null;geometryDirty=true;if(ready)render(currentMelt());return {...mountainSettings};
    },
    async setClockStyle(value){
      if(!clockModes.includes(value))return;
      const change=++clockRequest;
      if(value==='draped'&&!drapedWatch.naturalWidth){
        drapedWatch.src=drapedSrc;
        await loaded(drapedWatch);
        if(change!==clockRequest)return;
      }
      release();clockStyle=value;watch=value==='draped'?drapedWatch:originalWatch;clockRimPoints.length=0;
      document.body.dataset.clock=value;clock.querySelector('img').src=watch.src;
      centerCache=null;if(ready)resize();
    },
    configure(values){material.configure(values);geometryDirty=true;render(currentMelt());return {...material.options};},
    setMeltProgress(value){
      if(!Number.isFinite(Number(value)))return;
      pauseTween=null;manualMelt=Math.max(0,Math.min(1,Number(value)));resetFluid();ambientBlend=0;geometryDirty=true;render(currentMelt());
    },
    useClock(){useClock();if(paused)setPaused(false);start();},
    resetInteraction(){resetFluid();geometryDirty=true;render(currentMelt());},
    setRegions(regions){material.setRegions(regions);geometryDirty=true;render(currentMelt());},
    get frame(){return timing.frames;},
    getState(){return {ready,paused,meltEnabled,clockStyle,meltProgress:currentMelt(),defocus,nightfall,clarity,manual:manualMelt!==null,options:{...material.options},fluidActive,ambientTime,ambientActive:manualMelt===null&&!paused,renderMs:timing.frameMs};},
    mapPoint(x,y,progress=currentMelt()){return material.map(x,y,progress);},
    samplePoint(x,y){return flow(x,y,currentMelt());},
    getClockCue(){
      if(!ready)return null;
      const m=currentMelt(),p=hoverPointer;
      return {point:watchPoint(.47,.08,m),hovered:!!p&&nearShape(boundary((u,v)=>watchPoint(u,v,m),.09,.01,.91,.99),p.x,p.y,24)};
    },
    getClockBounds(){
      if(!ready)return null;
      const points=boundary((u,v)=>watchPoint(u,v,currentMelt()),.15,.06,.85,.94);
      return {left:Math.min(...points.map(p=>p[0])),right:Math.max(...points.map(p=>p[0])),
        top:Math.min(...points.map(p=>p[1])),bottom:Math.max(...points.map(p=>p[1]))};
    },
    defaults:{...MeltField.defaults},limits:MeltField.limits
  };
  function toggleTime(){
    if(paused||(!meltEnabled&&currentMelt()<.001)){beginMelting();}
    else {meltEnabled=false;setPaused(true);}
  }
  still.addEventListener('click',toggleTime);
  motion.addEventListener('change', event => setPaused(event.matches));
  document.addEventListener('visibilitychange', () => {
    release();
    if (document.hidden) cancelAnimationFrame(frame); else start();
  });
  document.querySelector('.clock-area').hidden = false;
  still.hidden = false;
  Promise.all([loaded(photo),loaded(watch),loaded(album),prepareIcons()]).then(()=>{
    ready=true;document.dispatchEvent(new Event('sceneready'));resize();document.body.classList.add('liquid-ready');setPaused(paused);
  }).catch(error=>{console.warn('Painting unavailable; readable HTML retained.',error);document.querySelector('.clock-area').hidden=true;still.hidden=true;});
  window.addEventListener('resize',resize);
  document.addEventListener('discoveryviewchange',()=>requestAnimationFrame(()=>render(currentMelt())));
  // A track change can fire pause, playing, artwork and focus events in one
  // frame. Upload the new lettering once, and reuse the normal render pass.
  let pendingCopy=false;
  function refreshCopy(){
    if(!ready||pendingCopy)return;
    pendingCopy=true;
    // Paused scenes may have no animation frame scheduled.
    requestAnimationFrame(()=>{if(pendingCopy)render(currentMelt());});
  }
  document.addEventListener('selectionchange',()=>{
    const selected=!!selectedRange();
    if(!selected&&!hasSelection)return;
    hasSelection=selected;selectionDirty=true;
    refreshCopy();
  });
  document.addEventListener('musicchange',refreshCopy);
  document.addEventListener('samplerview',()=>{
    readingHover=false;readingPinned=false;
    if(ready){captureScene();render(currentMelt());}
  });
  for(const event of ['focusin','focusout'])document.addEventListener(event,e=>{
    if(paintedFocus||e.target.matches('.intro a:focus-visible,.music button:focus-visible,#still:focus-visible'))refreshCopy();
  });
  surface.addEventListener('webglcontextlost',event=>{
    event.preventDefault();cancelAnimationFrame(frame);ready=false;
    alignReader(0);
    document.body.classList.remove('liquid-ready');
    listener.hidden=true;
    document.querySelector('.clock-area').hidden=true;still.hidden=true;
  });
})();

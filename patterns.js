// Each example is a regular editable pattern. Steps start at zero.
// The optional numbers after a step specify velocity and transposition.
const part=(key,bar,...steps)=>steps.map(item=>{
  const [step,level=1,pitch=0]=Array.isArray(item)?item:[item];
  return {key,step:16*bar+step,level,pitch};
});
const cycle=(bars,fn)=>Array.from({length:bars},(_,i)=>fn(i)).flat();
export const examples=[
  {
    // Written in the ridge view. Each phrase preserves the contour of the
    // corresponding photographed landmark, independent of viewport size.
    name:'Contour',bpm:96,bars:4,swing:.14,ridge:true,
    clips:{
      L:{length:.32,pitch:7,space:.40,echo:.24,highpass:450,volume:.77,attack:.01,release:.186,pan:.17},
      A:{offset:.394,length:.246,highpass:120,volume:1.12,space:.16,pan:-.06},
      G:{from:'A',offset:.192,length:.146,highpass:1100,volume:.66,release:.028,pan:.26,echo:.11},
      F:{length:.213,lowpass:1200,volume:1.16,release:.074},
      S:{length:.561,pitch:-4,lowpass:1250,attack:.009,release:.111,volume:.90},
      D:{length:1.35,pitch:3,highpass:195,lowpass:4600,pan:-.25,release:.42,space:.45,volume:.72,reverse:true}
    },
    notes:cycle(4,i=>[
      ...part('L',i,...(i%2
        ? [[0,1,0],[3,.72,-3],[6,.72,-5],[10,.72,-3],[14,.72,4]]
        : [[0,1,-3],[4,1,-5],[7,.72,2],[9,.72,7],[12,1,2],[15,.72,0]]
      )).map(n=>({...n,ridge:i%2})),
      ...part('F',i,...(i===3?[0,6]:[0,6,10])),
      ...part('A',i,4,12),
      ...part('G',i,2,6,8,10,14,...(i===3?[15]:[])),
      ...part('S',i,0,[6,.75,i%2?-2:0],[10,.9,i%2?-5:2]),
      ...part('D',i,...(i===1?[7]:i===3?[[5,.85,-5]]:[]))
    ])
  },
  {
    name:'Switchbacks',bpm:77,bars:4,swing:.075,
    clips:{
      A:{volume:1.05,space:.085},
      S:{volume:.94,pitch:-4,lowpass:690,attack:.009,release:.135},
      D:{volume:.88,pitch:3,highpass:170,release:.36,space:.23,pan:-.17},
      K:{volume:.63,pitch:-3,highpass:220,echo:.24,space:.28,pan:.16},
      G:{from:'A',offset:.394,length:.26,volume:.72,highpass:150,pan:.16,space:.19}
    },
    notes:[
      ...cycle(4,i=>[
        ...part('A',i,0,[8,i===3?.77:.9]),
        ...part('S',i,i===2?[0,1,-3]:0,[6,.7,i===1?7:0],[10,.87,i===3?-5:2]),
        ...part('D',i,i%2?[3,.84]:[2,.85])
      ]),
      ...part('K',1,6),...part('K',3,[1,.75,-2]),
      ...part('G',1,[15,.55]),...part('G',3,[12,.68],[14,.47,-2],[15,.43,-4])
    ]
  },
  {
    name:'Afterimage',bpm:124,bars:8,swing:.1,
    clips:{
      F:{length:.40,lowpass:3600,release:.154,volume:1.12},
      J:{length:.372,volume:.64,highpass:340,release:.084,echo:.096,pan:-.12},
      S:{length:.32,pitch:-4,lowpass:540,volume:.73,attack:.02,release:.11},
      A:{offset:.395,length:.23,speed:1.12,pitch:2,volume:.83,space:.18,highpass:265},
      L:{pitch:-5,volume:.45,attack:.14,release:.27,pan:.22,highpass:220,space:.26},
      G:{from:'F',offset:.486,length:.445,highpass:150,volume:.93,release:.045,echo:.16},
      H:{from:'A',offset:.195,length:.11,highpass:1200,volume:.59,pan:.25,release:.015}
    },
    notes:[
      ...cycle(8,i=>[
        ...part('F',i,0,[4,.92],8,...(i%4===3?[]:[12])),
        ...part('A',i,4,12),
        ...part('H',i,2,[6,.85],10,[14,.83]),
        ...part('S',i,[2,.82],[6,.88,i%2?-2:0],[10,.87,i%2?-5:-2],[14,.9,i%2?-2:0]),
        ...part('J',i,...[
          [2,[10,.9],[13,.63]],[[2,.81],[5,.63],[10,.93,-2]],
          [[2,.8,-5],[8,.83],[11,.68]],[[2,.91],[6,.85,2]],
          [[2,.73],[5,.86],[10,.87,2]],[[3,.85,2],[7,.68],[10,.85,-2]],
          [[2,.8,-5],[6,.75,-5],[10,.8,-2],[14,.65]],[[1,.7],[2,.64],[6,.86],[10,.7,2]]
        ][i])
      ]),
      ...part('G',1,7),...part('G',3,12,[14,.8,2]),...part('G',5,6),...part('G',7,12),
      ...part('L',4,0),...part('L',5,[0,.88]),...part('L',6,0),...part('L',7,[0,.86,-2])
    ]
  },
  {
    name:'Snowmelt',bpm:66,bars:4,swing:.04,
    clips:{
      D:{reverse:true,speed:.7,pitch:3,volume:.81,highpass:150,attack:.38,release:.1,space:.57,echo:.22,pan:-.25},
      S:{pitch:-4,speed:.68,volume:.83,attack:.04,release:.34,lowpass:650},
      L:{pitch:-5,speed:.55,volume:.85,lowpass:3300,highpass:120,space:.6,attack:.48,release:.83,pan:.14},
      K:{pitch:-3,volume:.53,speed:.82,space:.68,echo:.26,pan:.18,release:.68},
      J:{offset:.18,length:.165,reverse:true,lowpass:3900,highpass:650,volume:.36,attack:.045,release:.07,echo:.42,space:.52,pan:-.29}
    },
    notes:[
      ...part('D',0,3),...part('D',2,[4,.82,-5]),
      ...part('L',0,0),...part('L',1,[1,.85]),...part('L',2,[0,.95,-5]),...part('L',3,[1,.84,-5]),
      ...part('S',0,0,[9,.7,7]),...part('S',1,0),
      ...part('S',2,[0,1,-5],[9,.68,2]),...part('S',3,[0,.85,-5],[12,.6,-2]),
      ...part('K',1,1),...part('K',3,[2,.95,-5]),
      ...part('J',0,6,13),...part('J',1,[6,.8,7]),...part('J',2,[8,.9,-5],[13,.6,-5]),...part('J',3,14)
    ]
  }
];
export function arrange(example,clips,records,defaults){
  const preset=[];
  for(const [key,settings] of Object.entries(example.clips)){
    const {from=key,offset=0,...rest}=settings;
    const record=records.find(r=>r.key===from);
    if(!clips.some(c=>c.id===record.id))return;
    const start=record.start+offset;
    const extra=key!==from;
    preset.push({...record,...defaults,...rest,start,key,extra,role:extra?'cut 2':record.role});
  }
  for(const record of records){
    if(!preset.some(c=>c.key===record.key)&&clips.some(c=>c.id===record.id))preset.push({...record,...defaults});
  }
  return {bpm:example.bpm,bars:example.bars,swing:example.swing,clips:preset,notes:example.notes.map(n=>({...n}))};
}

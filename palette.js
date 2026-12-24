// Times are in the local masters. Keep each first choice in a tiny
// local preview so opening a fresh pattern doesn't download seven records.
function cut(name,start,length,highpass,lowpass,attack,release,soften){
  return {name,start,length,highpass,lowpass,attack,release,soften};
}
export const palette={
  weird:[
    cut('kick',4.711,.184,25,7600,.002,.045,0),
    cut('snare',5.104,.209,120,8400,.002,.065,.23),
    cut('hat',5.521,.115,1800,11000,.002,.035,.13)
  ],
  valley:[
    cut('pluck',4.189,.395,35,1500,.003,.095,.12),
    cut('round',4.256,.638,35,650,.028,.165,.28),
    cut('slide',4.868,.388,45,2400,.012,.095,.23)
  ],
  peak:[
    cut('chord',23.28,.615,115,9000,.005,.19,.18),
    cut('open',336.51,.62,140,7300,.011,.24,.24),
    cut('bell',326.12,.625,190,7200,.006,.24,.29)
  ],
  avalanches:[
    cut('drop',15.273,.235,65,8600,.004,.075,.35),
    cut('chop',15.803,.181,160,8600,.004,.055,.26),
    cut('voice',2.364,.30,270,9000,.013,.09,.19)
  ],
  daft:[
    cut('haze',144.83,.524,135,7600,.024,.18,.19),
    cut('stab',16.18,.178,220,5100,.007,.095,.56),
    cut('tick',180.73,.19,1250,11000,.003,.066,.08)
  ],
  minimum:[
    cut('air',564.72,1.32,160,9200,.155,.48,.20),
    cut('sax',255.367,.795,205,7800,.055,.265,.48),
    cut('glow',521.16,.69,210,7200,.105,.245,.33),
  ],
  sweet:[
    cut('ping',178.071,.312,220,8200,.013,.125,.13),
    cut('wash',160.18,.565,280,5600,.052,.225,.58),
    cut('choir',331.55,.86,270,8100,.112,.34,.38)
  ]
};

export function settings({start,length,highpass,lowpass,attack,release,soften}){
  return {start,length,highpass,lowpass,attack,release,soften};
}

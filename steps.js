// A step remembers its edits when switched off. Recording a fresh take over
// an inactive step deliberately replaces it with the live, unpitched hit.
export const isOn = note => !note.off;

export function toggleStep(notes,key,step,pitch=0,ridge){
  let note=notes.find(n=>n.key===key&&n.step===step);
  if(!note){
    note={key,step,pitch,level:1,ridge};
    notes.push(note);
  }else if(note.off)delete note.off;
  else note.off=true;
  return note;
}

export function applyRidge(notes,key,bar,ridge,degrees){
  for(const note of notes){
    if(note.key!==key||Math.floor(note.step/16)!==bar||note.off)continue;
    note.ridge=ridge;
    note.pitch=degrees[note.step%16];
  }
}

import {pitch} from './instruments.js'

// Four variations on one theme. Voicings are given relative to the low tonic.
// Kicks, bass, chord swells, the answering synth and a high counter-line have
// independent arrangements so they can enter and leave at different times.
const chords=[
  [0,12,19,22,27,31],   // i7
  [-4,12,15,19,20,27],  // VImaj7
  [3,10,15,19,24,31],   // IIIadd9
  [-2,10,17,22,24,26],  // VIIsus2
  [5,12,17,20,27,34],   // iv
  [-5,10,14,19,22,26]   // v7
]
const movements=[
  {root:38,tempo:124,verse:[0,1,2,3,0,1,4,3],chorus:[1,3,0,2,1,4,0,3]},
  {root:37,tempo:131,verse:[0,5,1,4,0,5,1,3],chorus:[4,1,0,5,4,1,3,3]},
  {root:40,tempo:127,verse:[1,2,0,3,1,2,4,5],chorus:[0,3,4,1,0,2,3,5]},
  {root:36,tempo:136,verse:[0,4,1,5,0,3,4,5],chorus:[1,4,0,3,1,3,0,5]}
]
const motifs=[
  [[0,4],[3,5],[6,4],[10,2],[14,3]],
  [[2,2],[6,3],[7,4],[12,5]],
  [[0,4],[5,5],[8,4],[10,3],[12,2]],
  [[0,3],[3,4],[6,5],[11,4]]
]
const rhythm=[
  [0,4,8,12],[0,3,7,10,12],[0,4,8,11,12],[0,2,6,8,11,14]
]
// A two-bar vocal-like response to the short keyboard figure. Entries are
// sixteenth position, voice in the current chord, duration in sixteenths.
const answers=[
  [[0,4,6],[7,5,2],[10,4,5],[16,2,9],[26,3,3],[30,4,2]],
  [[2,1,4],[6,3,5],[14,4,2],[17,2,3],[23,4,5],[28,3,3]],
  [[0,3,8],[10,2,2],[12,4,3],[16,5,10],[27,4,2],[30,3,2]],
  [[0,2,5],[6,4,3],[10,3,4],[16,1,6],[24,4,3],[27,5,4]]
]
export function sequencer(play){
  let world=0,level=0,subdivision=0,next=Infinity,beat=.5,high=false,running=false
  function schedule(now){
    const movement=movements[world]
    const bar=Math.floor(subdivision/16),step=subdivision%16
    const cycle=bar%64,phrase=cycle%8
    const chorus=cycle>=16&&cycle<32||cycle>=48
    const intro=cycle<4,breakdown=cycle>=32&&cycle<36
    const full=!(intro||breakdown)
    const root=movement.root
    const chord=(chorus?movement.chorus:movement.verse)[phrase]
    const notes=chords[chord]
    const pan=step%4===0?-.19:.19
    const dt=beat/4
    const note=(name,midi,base,gain,length,attack,position,send)=>{
      play(name,now,gain,pitch(midi)/base,length,attack,position,send)
    }

    if(step===0){
      // Keep a small space around the kick. The chord swells into the backbeat.
      for(let i=1;i<=4;i++){
        note('pad',root+notes[i],220,i===4?.074:.102,beat*4.65,beat*.82,(i-2.5)*.32,.26)
      }
      if(phrase===0)play('hat',now,.061,.62,.65,.015,-.3,.86)
    }
    if(!breakdown){
      const pattern=world%2===1&&!chorus?rhythm[world]:rhythm[0]
      if((!intro||step%8===0)&&pattern.includes(step))play('kick',now,.44,world===3?1.025:1,.45,.002,0,0)
      if((step===4||step===12)&&!intro){
        play('snare',now,.21,.94,.34,.001,.06,.32)
        play('snare',now+.016,.092,1.23,.2,.001,-.22,.33)
      }
      if(!intro&&step%4===2)play('hat',now,.077,1.06,chorus?.19:.084,.001,pan,.09)
      if((high||chorus)&&step%2===1)play('hat',now+.01,.027+(step%4)*.003,1.32,.043,.001,step%4===1?-.46:.37,.04)
      if(phrase===7&&step>=13&&full)play('snare',now,.055+.021*(step-13),1.15,.114,.001,-.22,.17)
    }

    if(intro||breakdown){
      if(step===0)note('bass',root+notes[0],55,.142,beat*3.62,.098,0,0)
    }else{
      const bassPattern=chorus?[2,5,7,10,13,15]:[2,6,10,13]
      if(bassPattern.includes(step)){
        const octave=step===7||step===15?12:0
        note('bass',root+notes[0]+octave,55,octave?.139:.234,step%2?dt*1.06:dt*1.86,.012,0,0)
      }
    }

    const melody=motifs[(world+phrase+Math.floor(bar/8))%4]
    const event=melody.find(e=>e[0]===step)
    if(event&&(!intro||step<9)){
      const top=root+notes[event[1]]+12
      note('keys',top,329.63,step? .101:.14,beat*1.34,.009,pan,.45)
      if(chorus&&phrase%2===0&&step<10){
        note('lead',top-12,440,.067,beat*.83,.033,-pan,.51)
      }
    }
    if((high||chorus)&&full&&[1,5,9,13].includes(step)){
      const i=1+((step-1)/4+phrase)%4
      note('keys',root+notes[i]+24,329.63,.043,dt*1.81,.006,-pan*2,.52)
    }
    if(cycle>=40&&cycle<48&&step===0){
      note('lead',root+notes[phrase%2?4:2]+12,440,.08,beat*3.37,.19,.09,.43)
    }
    if(chorus||cycle>=8&&cycle<16&&phrase<4||breakdown){
      const answer=answers[world].find(e=>e[0]===step+16*(phrase%2))
      if(answer){
        const register=chorus&&phrase>=4?12:0
        note('strings',root+notes[answer[1]]+register,329.63,chorus?.134:.108,
          dt*(answer[2]+.86),breakdown?.14:.049,-pan,.42)
      }
    }
  }
  return {
    start(n,now){
      level=n;world=Math.floor(level/5)
      beat=60/(movements[world].tempo+(level%5)*1.25)
      subdivision=0;next=now+.018;running=true
    },
    pause(){running=false},
    resume(now){running=true;next=now+.024},
    tick(now,charged){
      if(!running)return
      high=charged
      // If a hidden tab throttles the scheduler, skip late notes, never stack them.
      while(next<now-.02){next+=beat/4;subdivision++}
      while(next<now+.32){
        schedule(next)
        next+=beat/4;subdivision++
      }
    },
    get key(){return movements[world].root}
  }
}

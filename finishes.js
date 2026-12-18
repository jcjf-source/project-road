// The six finishes alter only the materials and UV artwork on the same hull.
export const finishes=[
  {name:'Ignition',medals:0,body:'#edf1f3',accent:'#ff4613',wing:'#e8edf3',keel:'#111929',glass:'#082641',trim:'#d59550',ink:'#18202b'},
  {name:'Glacier',medals:1,body:'#1b4174',accent:'#39efff',wing:'#d6f4ff',keel:'#091938',glass:'#0a455c',trim:'#a4c3cc',ink:'#ecf9ff'},
  {name:'Voltage',medals:6,body:'#303740',accent:'#d6ff27',wing:'#424653',keel:'#151824',glass:'#214636',trim:'#b9ca54',ink:'#aab4af'},
  {name:'Aurora',medals:15,body:'#433280',accent:'#ff479c',wing:'#ab82ef',keel:'#24103f',glass:'#17325a',trim:'#ec9fab',ink:'#ffd7fe',foil:.57},
  {name:'Solstice',courses:20,body:'#ffeaba',accent:'#ffac27',wing:'#ffbf44',keel:'#362636',glass:'#432437',trim:'#ffe098',ink:'#44312d',metal:.73},
  {name:'Spectrum',medals:60,body:'#f3f0ff',accent:'#7effee',wing:'#fbfaff',keel:'#2a1c50',glass:'#38206c',trim:'#88a4ea',ink:'#533ca6',metal:.68,foil:1}
]

export function earned(scheme,progress){
  return scheme.courses?progress.courses>=scheme.courses:progress.medals>=scheme.medals
}

export function newlyEarned(before,after){
  return finishes.filter(s=>!earned(s,before)&&earned(s,after))
}

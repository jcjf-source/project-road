export const names = [
 'Cloudbreak','High Cirrus','Sun Pillars','Cumulonimbus','Exosphere',
 'Lunar Drift','Ice Field','Night Transit','Ghost Light','Eventide',
 'Cassini Crossing','Shepherd Moon','Ice Division','Ringfall','Golden Arc',
 'Ammonia Veil','Jet Stream','Red Spot','Thunderhead','Eye of Jupiter'
]
export const worlds=['Earth • Stratosphere','Deep space','Saturn • Rings','Jupiter • Atmosphere']
export const length=6000
// Each level favours a different combination of driving challenges.
const patterns=[
 'bsjvbswj','vjbbsvjj','hhwjsbwj','sswbvwjv','jjbvsjbs',
 'jvjssbjj','vvsswhvj','bwbwsbwj','ssjvssbj','whsjwhsj',
 'vbswjbsj','ssbjswsv','vsjvshvj','jjsvjjbs','bsbwhvjv',
 'whswsvjb','bbvjbsbj','hhvshwjv','wswjshvj','shvjwbjs'
]
const challenges={b:'boost',s:'split',j:'gap',v:'bridge',w:'walls',h:'heat'}
export function course(n){
 let seed=123+n*739, rand=()=> (seed=seed*16807%2147483647)/2147483647
 let route=0
 let track=Array.from({length:50},(_,i)=>{
   let checkpoint=i%10===0
   let last=route
   const shift=rand()<.32+n*.026?2:1
   route=checkpoint?0:last+(last>=1?-1:last<=-1?1:rand()<.5?-1:1)*shift
   let type=checkpoint||i===49?'clear':i===1?'boost':i===2?'gap':challenges[patterns[n][(i+Math.floor(i/10)*3)%8]]
   let width=[2,1,3,2,1,2,1,2,3,1,2,3,1,2,3,2,1,3,2,1][n]
   let radius=checkpoint?width:Math.min(3,Math.floor(rand()*3)+(n<4?1:0))
   if(type==='walls'||type==='heat')radius=Math.max(2,radius)
   if(type==='split'&&route===0)route=last>0?1:-1
   let lanes=[-3,-2,-1,0,1,2,3].map(x=>{
     let near=x===route
     if(type==='gap')return 'void'
     if(type==='split')return Math.abs(x)===Math.abs(route)?'road':'void'
     if(Math.abs(x-route)>radius)return 'void'
     if(type==='clear')return 'road'
     if(type==='boost')return x===route?'boost':Math.abs(x-route)===1?'void':'road'
     if(near)return 'road'
     return {walls:'wall',heat:'heat',bridge:'void'}[type]
   })
   const start=i*120+48+Math.floor(rand()*10)
   const end=start+(type==='gap'?32+n*.68+rand()*3:39+Math.floor(rand()*22))
   const cut=!checkpoint&&i<49&&type!=='gap'&&(i===1||rand()<.61+n*.018)
   const lip=i*120+8+Math.floor(rand()*6)
   const landing=lip+24+Math.floor(rand()*10)
   const pair=!checkpoint&&i<49&&i>1&&((i+n)%5===2||type==='bridge'||(n>=8&&(i+n)%7===3))
   const gaps=pair?[[i*120+8,i*120+37+rand()*7],[i*120+71,i*120+99+rand()*10]]:
     type==='gap'?[[start,end]]:cut?[[lip,landing]]:[]
   return {start,end,lanes,route,type,checkpoint,cut,lip,landing,pair,gaps}
 })
 // Keep Cloudbreak's original seed and geometry. Rank the other sections
 // before assigning doubles so each subsequent course adds exactly one gap.
 if(n){
   const doubles=new Set(track.filter((a,i)=>!a.checkpoint&&i<49&&i>1)
     .map(a=>({a,rank:rand()+(a.type==='bridge'?.45:0)}))
     .sort((a,b)=>b.rank-a.rank).slice(0,5+n).map(entry=>entry.a))
   track.forEach((a,i)=>{
     const z=i*120
     if(a.checkpoint){
       if(n>=7)a.limit=44-Math.floor((n-7)/3)
       return
     }
     if(i===49)return
     a.pair=doubles.has(a)
     a.cut=!a.pair&&a.type!=='gap'
     a.landing=a.lip+23+n*.51+rand()*5
     if(a.cut){
       // Leave a full touchdown stripe before the challenge starts.
       a.start=Math.max(a.landing+3,a.start)
     }
     a.gaps=a.pair?[[z+8,z+36+n*.57+rand()*4],[z+71,z+98+n*.6+rand()*4]]:
       a.cut?[[a.lip,a.landing]]:[[a.start,a.end]]
     if(n>=2&&i%4===2)a.wind=(i%8===2?1:-1)*(2+n*.11)
     if(n>=6&&i%4===3)a.ice=true
     if(n>=11&&a.pair&&i%3!==0)a.exit=a.route+(a.route>0?-1:1)*(n>=16?2:1)
   })
 }
 // The home straight leads to the centre of the finish gantry on every course.
 track[49].route=0
 track[49].lanes=['void','road','road','road','road','road','void']
 // Leave a connected apron between consecutive spans, including the jump landing.
 track.forEach((a,i)=>{
   let prev=track[i-1]?.exit??track[i-1]?.route??0
   const apron=(x,y,pad)=>a.lanes.map((_,j)=>j-3>=Math.min(x,y)-pad&&j-3<=Math.max(x,y)+pad?'road':'void')
   const pad=n<4?1:0
   const island=apron(a.route,a.route,0)
   const launch=apron(prev,prev,pad)
   a.spans=[]
   const add=(start,end,lanes,lip=false)=>a.spans.push({start,end,lanes,lip})
   const z=i*120
   if(i===49){
     add(z,z+45,apron(prev,0,2))
     add(z+45,z+120,a.lanes)
   }else if(a.pair){
     const [[first,mid],[second,end]]=a.gaps
     add(z,first,launch,true)
     add(mid,second,island,true)
     add(end,z+120,a.exit==null?island:apron(a.exit,a.exit,0))
   }else if(a.type==='gap'){
     add(z,a.start,apron(prev,a.route,0),true)
     add(a.end,z+120,island)
   }else{
     if(a.cut){
       add(z,a.lip,launch,true)
       add(a.landing,a.start,a.type==='split'?apron(-a.route,a.route,0):apron(a.route,a.route,pad))
     }else add(z,a.start,apron(prev,a.route,a.checkpoint?1:0))
     add(a.start,a.end,a.lanes)
     add(a.end,z+120,a.type==='split'?apron(-a.route,a.route,0):apron(a.route,a.route,a.checkpoint?1:0))
   }
 })
 addFixtures(track)
 return track
}

// Track data is the common source for gates, their physics and their HUD cues.
// The helpful gold rings are holograms. Only the full-size gantries have posts.
export const wall={halfWidth:1.31,height:4.54,face:.18}
export const chargeCapacity=3
export const arch={pillar:1.5,halfDepth:1.1,ceiling:8.4}
export const kmh=v=>Math.round(v*3.6)
export const overspeed=(v,limit)=>kmh(v)>kmh(limit)
function addFixtures(track){
 track.gates=[{kind:'launch',d:28,half:7,label:'LAUNCH'}]
 track.jumps=[]
 track.walls=[]
 for(const [i,a] of track.entries()){
   const z=i*120
   if(a.checkpoint&&i){
     track.gates.push({kind:'save',d:z,half:12,label:'SECTOR   0'+(i/10+1)})
   }
   if(a.limit){
     track.gates.push({kind:'speed',d:z+82,half:Math.max(6,a.lanes.filter(l=>l==='road').length*2+.6),
       label:kmh(a.limit)+' KM/H',limit:a.limit})
   }
   for(const span of a.spans)span.lanes.forEach((lane,k)=>{
     if(lane==='wall')track.walls.push({x:(k-3)*4,from:span.start-wall.face,to:span.end})
   })
   for(const [j,[lip,landing]] of a.gaps.entries()){
     const x=(j&&a.exit!=null?a.exit:a.route)*4
     const id=track.jumps.length
     const jump={lip,landing,x,id}
     if(id%3===0||j&&a.exit!=null){
       // Aim between the takeoff and landing lanes on lateral transfers.
       const start=j?a.route*4:(track[i-1]?.exit??track[i-1]?.route??0)*4
       const offset=a.type==='gap'&&!a.pair?0:(start-x)*.32
       jump.ring={id,d:lip+Math.min(20,(landing-lip)*.62),x:x+offset,y:4.26,r:2.12}
     }
     track.jumps.push(jump)
   }
 }
 track.gates.push({kind:'finish',d:length,half:10.5,label:'FINISH'})
 track.rings=track.jumps.filter(j=>j.ring).map(j=>j.ring)
 // Avoid scanning a 6 km course for every 120 Hz physics tick.
 track.forEach((a,i)=>{
   const near=d=>d>=120*i-8&&d<=120*(i+1)+8
   a.gates=track.gates.filter(g=>near(g.d))
   a.rings=track.rings.filter(g=>near(g.d))
   a.walls=track.walls.filter(w=>near(w.from)||near(w.to))
 })
}
const empty=Array(7).fill('void')
export function surface(a,d){
 return a.spans.find(s=>d>=s.start&&d<s.end)?.lanes??empty
}
export function nextGap(track,d){
 for(let i=Math.floor(d/120);i<track.length;i++){
   const a=track[i]
   for(const [lip,landing] of a.gaps)if(lip>d)return [lip-d,landing-lip]
 }
 return [Infinity,0]
}
export function targetLane(a,d){
 return a.exit!=null&&d>=a.gaps[1][0]-4?a.exit:a.route
}

export function spawn(d=0){
 return {d,save:d,x:0,y:0,v:0,vx:0,vy:0,roll:0,steering:0,
   grace:.095,buffer:0,boost:0,grounded:true,crossed:false,
   charge:0,sling:null,jumpId:-1,chain:0,notice:0,award:0,scrape:0,ringId:-1,
   compression:0,steerTime:0,turn:0}
}

function steer(p,k,section,t){
 const input=(+!!k.right)-(+!!k.left)
 const ice=section.ice&&p.grounded
 p.steerTime=input&&p.turn===input?p.steerTime+t:0
 p.turn=input
 // A tap makes a fine correction. A held direction crosses a full lane quickly.
 const top=11.5+5*Math.min(1,p.steerTime/.16)
 const response=ice?4.1:!input?25:input*p.vx<0?32:p.grounded?21:18
 p.vx+=(input*top-p.vx)*(1-Math.exp(-response*t))
 const drift=p.y>0?section.wind||0:0
 p.x+=(p.vx+drift)*t
 if(!input&&p.grounded&&!ice&&Math.abs(p.vx)<2){
   const delta=Math.round(p.x/4)*4-p.x
   if(Math.abs(delta)<.48)p.x+=delta*(1-Math.exp(-8*t))
 }
 p.steering+=(p.vx/16.5-p.steering)*(1-Math.exp(-14*t))
 p.roll+=(-p.steering*.39-p.roll)*(1-Math.exp(-15*t))
}

// Only the two hover pickups support the fuselage. Wing tips may overhang
// a landing strip. Thermal panels and boosters use their actual painted edges.
export function contact(a,d,x){
 const lanes=surface(a,d)
 if(lanes===empty)return 'void'
 let support='void'
 for(const pad of [x-.44,x+.44]){
   const lane=Math.floor((pad+14)/4)
   const tile=lanes[lane]
   const local=Math.abs(pad-(lane-3)*4)
   if(!tile||tile==='void'||local>1.99)continue
   if(tile==='heat'&&local<=1.86)return 'heat'
   if(tile==='boost'&&local<1.7)support='boost'
   else if(support==='void')support='road'
 }
 return support
}

// Slim nose, cockpit, engine pods and swept outer wings, in track coordinates.
// At most 52 cm of forward travel per fixed tick, shorter than any solid.
const hull=[
 {front:3.65,rear:1.65,r:.31,bottom:1.02},
 {front:1.65,rear:-.38,r:1.04,bottom:.79},
 {front:-.38,rear:-1.78,r:1.49,bottom:.98},
 {front:-1.78,rear:-2.45,r:1.04,bottom:.81}
]

function solid(p,x,from,to,half,height,emit){
 for(const {front,rear,r,bottom} of hull){
   if(p.d+front<from||p.d+rear>to||p.y+bottom>=height||p.y< -2.1)continue
   const sign=p.x<x?-1:1
   const overlap=half+r-Math.abs(p.x-x)
   if(overlap<=0)continue
   // A wing graze should spark and kick the ship away, not count as a nose strike.
   if(overlap<.36&&(p.d>from+.1||r>1.1)){
     p.x+=sign*(overlap+.015)
     p.vx=sign*2.7
     if(!p.scrape){
       p.v*=.92
       emit('scrape',-sign)
     }
     p.scrape=.22
   }else return true
 }
 return false
}

function obstacles(p,section,prev,emit){
 for(const block of section.walls){
   if(solid(p,block.x,block.from,block.to,wall.halfWidth,wall.height,emit))return 'impact'
 }
 for(const g of section.gates){
   const post=g.half+arch.pillar/2
   if(solid(p,Math.sign(p.x||1)*post,g.d-arch.halfDepth,g.d+arch.halfDepth,arch.pillar/2,arch.ceiling,emit))return 'gate'
   if(prev>=g.d||p.d<g.d)continue
   if(Math.abs(p.x)>=g.half||p.y<-.3)return g.kind==='finish'?'miss':'fall'
   if(g.kind==='speed'&&overspeed(p.v,g.limit))return 'speed'
   if(g.kind==='save')p.save=g.d
   emit('gate',g)
   if(g.kind==='finish')return 'finish'
 }
}

function charge(p,emit){
 if(p.charge<chargeCapacity&&++p.charge===chargeCapacity)emit('ready')
}
export function canSling(p,track){
 if(p.charge<chargeCapacity||p.sling||p.y<.18||p.vy< -9||p.grounded)return null
 const jump=track.jumps[p.jumpId]
 if(!jump||p.d>jump.landing-6||jump.lip>p.d+38)return null
 if(track.gates.some(g=>g.d>=p.d&&g.d<jump.landing+10))return null
 return jump
}

// A long gap gets up to 110 ms more hang time when launching early at speed.
// The take-off cue uses the same range calculation as the actual leap.
const maxAir=1.11
export function approach(p,track){
 const [gap,width]=nextGap(track,p.d)
 const speed=Math.min(52,p.v)
 const reach=(maxAir-.01)*speed-width
 const window=Math.max(0,Math.min(speed*.36,reach-.45))
 const queue=p.sling?p.sling.duration-p.sling.age<=.2:p.vy< -9&&p.y>0
 const available=p.grounded||queue&&p.crossed&&gap<27
 return {gap,width,window,slow:reach<1,available,now:available&&gap<=window}
}
function lift(p,jump){
 if(!jump||p.v<20||jump.lip-p.d>p.v*.37)return 15
 const time=(jump.landing+.45-p.d)/Math.min(52,p.v)+.01
 return 15*Math.max(1,Math.min(maxAir,time))
}

function advanceSling(p,t){
 const s=p.sling
 s.age+=t
 const u=Math.min(1,s.age/s.duration)
 const ease=u*u*(3-2*u)
 // Ease into the dash and back out at racing speed. The last few metres
 // always line up with the deck, even on short, offset second islands.
 const portion=u-.35*Math.sin(u*2*Math.PI)/(2*Math.PI)
 p.d=s.d+(s.end-s.d)*portion
 p.x=s.x+(s.target-s.x)*ease
 p.y=s.y*(1-u)+4*u*(1-u)*(4.6-s.y*.45)
 p.vy=0
 p.vx=0
 p.roll=s.roll*(1-u)+Math.sin(u*Math.PI)*.5*Math.sign(s.x-s.target)
 p.steering=0
 p.v=(s.end-s.d)/s.duration*(1-.35*Math.cos(u*2*Math.PI))
 if(u===1){p.v=60;p.boost=0;p.sling=null}
}

function throttle(p,k,t){
 if(k.down){p.boost=0;p.v=Math.max(0,p.v-44*t)}
 else if(p.boost&&p.v>0)p.v=Math.min(62,p.v+40*t)
 else if(p.v>52)p.v=Math.max(52,p.v-22*t)
 else if(k.up)p.v=Math.min(52,p.v+24*t)
}

// Where would the hover pads land if the pilot released the steering now?
// Integrate the short remaining arc with the same drag, wind, boost, braking
// and gravity as the physics step. No mutations, collisions or scoring here.
export function forecast(p,track,keys){
 if(p.grounded||p.y<=0||!track.jumps[p.jumpId])return null
 const jump=track.jumps[p.jumpId]
 if(p.sling)return {x:p.sling.target,d:p.sling.end,state:'sling'}
 const q={x:p.x,d:p.d,v:p.v,vx:p.vx,y:p.y,vy:p.vy,boost:p.boost}
 const dt=1/120,drag=Math.exp(-25*dt)
 for(let tick=0;tick<144&&q.y>0;tick++){
   const a=track[Math.floor(q.d/120)]
   if(!a)return null
   q.boost=Math.max(0,q.boost-dt)
   throttle(q,keys,dt)
   q.vx*=drag
   q.x+=(q.vx+(a.wind||0))*dt
   q.d+=q.v*dt
   q.vy-=30*dt
   q.y+=q.vy*dt
 }
 const a=track[Math.floor(q.d/120)]
 if(!a)return null
 const kind=contact(a,q.d,q.x)
 const block=a.walls.some(w=>q.d+1.65>w.from&&q.d-1.78<w.to&&Math.abs(w.x-q.x)<wall.halfWidth+1.04)
 const miss=block||kind==='void'||kind==='heat'||q.d<jump.landing
 const state=miss?'miss':Math.abs(q.x-jump.x)<.87?'perfect':'safe'
 return {x:q.x,d:q.d,state}
}

const noop=()=>{}
export function step(p,track,k,t,emit=noop){
 const prev=p.d
 if(prev>=length)return 'finish'
 const section=track[Math.floor(prev/120)]
 p.notice=Math.max(0,p.notice-t)
 p.scrape=Math.max(0,p.scrape-t)
 p.boost=Math.max(0,p.boost-t)
 p.compression*=Math.exp(-12*t)
 if(k.jump){
   const target=canSling(p,track)
   if(target){
     const end=target.landing+10
     p.sling={d:p.d,end,x:p.x,y:p.y,target:target.x,roll:p.roll,age:0,duration:Math.max(.18,(end-p.d)/91)}
     p.charge=0
     p.boost=0
     p.buffer=0
     p.crossed=true
     emit('sling')
   }else if(!p.sling||p.sling.duration-p.sling.age<=.2)p.buffer=.22
   k.jump=false
 }
 p.buffer=Math.max(0,p.buffer-t)
 const phasing=!!p.sling
 if(phasing)advanceSling(p,t)
 else{
   throttle(p,k,t)
   steer(p,k,section,t)
   p.d+=p.v*t
   if(p.buffer>0&&p.grace>0){
     const jump=track.jumps.find(j=>j.landing>p.d&&j.lip>=p.d-7)
     p.jumpId=jump?.id??-1
     p.y=Math.max(0,p.y)
     p.vy=lift(p,jump);p.grace=p.buffer=0;p.grounded=false
     emit('jump')
   }
   p.vy-=30*t
   p.y+=p.vy*t
   p.grace-=t
   const hit=obstacles(p,section,prev,emit)
   if(hit)return hit
 }
 const a=track[Math.floor(p.d/120)]
 for(const ring of section.rings){
   if(prev<ring.d&&p.d>=ring.d&&Math.hypot(p.x-ring.x,p.y+1.14-ring.y)<=ring.r){
     p.ringId=ring.id
     emit('ring',ring)
     charge(p,emit)
   }
 }
 if(p.y>0&&surface(a,p.d)===empty)p.crossed=true
 const tile=contact(a,p.d,p.x)
 if(p.y<=0&&p.y>-.17&&p.vy<=0&&tile!=='void'){
   if(tile==='heat')return 'heat'
   if(tile==='boost'&&!k.down&&p.v>0){
     if(!p.boost)emit('boost')
     p.boost=.68
   }
   if(!p.grounded){
     p.compression=1
     emit('touchdown',phasing?1:Math.min(1,-p.vy/15))
   }
   if(p.crossed){
     const offset=Math.abs(p.x-(track.jumps[p.jumpId]?.x??targetLane(a,p.d)*4))
     p.chain=offset<.87?p.chain+1:0
     p.award=p.chain?100*Math.min(p.chain,10):25
     p.notice=.78
     p.crossed=false
     emit('score',p.award)
     if(p.chain&&!phasing)charge(p,emit)
   }
   p.y=p.vy=0;p.grace=.095;p.grounded=true;p.jumpId=-1
 }else p.grounded=false
 if(p.y< -6.5)return 'fall'
}


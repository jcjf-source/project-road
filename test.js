import assert from 'node:assert/strict'
import {course,spawn,step,names,kmh,contact,approach,canSling,chargeCapacity,length} from './course.js'
import {clock,Race,sampleReplay,resultBadges,gridDuration,flyoutDuration,retryDelay} from './race.js'
import {testPilot} from './pilot.js'

const dt=1/120
const intro=course(0)
const at=(d,data)=>Object.assign(spawn(d),data)
const close=(a,b,tolerance=.0001)=>assert(Math.abs(a-b)<tolerance,a+' != '+b)
function simulate(p,k,steps,track=intro){
  const events=[]
  let hit
  for(let i=0;i<steps&&!hit;i++)hit=step(p,track,k,dt,(name,value)=>events.push([name,value]))
  return {hit,events}
}

// Throttle, coasting and braking to a complete standstill.
{
  const p=spawn()
  simulate(p,{},120)
  assert.equal(p.d,0)
  simulate(p,{up:true},120)
  close(p.v,24)
  simulate(p,{},60)
  close(p.v,24)
  simulate(p,{down:true},120)
  assert.equal(p.v,0)
  const stopped=p.d
  simulate(p,{},120)
  assert.equal(p.d,stopped)
  simulate(p,{up:true},30)
  assert(p.d>stopped)
  const small=spawn(),large=spawn()
  simulate(small,{right:true},7)
  simulate(small,{},20)
  simulate(large,{right:true},34)
  simulate(large,{},20)
  assert(small.x>0&&small.x<1)
  assert(large.x>3.5&&large.x<4.5)
  simulate(large,{left:true},10)
  assert(large.vx< -8)
}

// A single edge jumps once. Just-after-lip and pre-landing inputs work.
{
  const gap=intro.jumps[0]
  const p=at(gap.lip-.2,{v:52,x:gap.x})
  simulate(p,{},7)
  assert(!p.grounded&&p.grace>0)
  const {events}=simulate(p,{jump:true},112)
  assert.equal(events.filter(([e])=>e==='jump').length,1)
  assert(p.y>0&&p.vy<0)
  simulate(p,{jump:true},15)
  assert(p.y>0&&p.vy>0)
  const missed=at(gap.lip-.2,{v:52})
  simulate(missed,{},16)
  assert.equal(simulate(missed,{jump:true},100).hit,'fall')
  assert.equal(contact(intro[1],gap.lip+1,0),'void')
  assert.equal(contact(intro[1],gap.landing+3,gap.x),'road')
  // Edge of a narrow landing is supported by one pad.
  const island=intro.jumps[1]
  assert.equal(contact(intro[2],island.landing+1,island.x+2.3),'road')
  assert.equal(contact(intro[2],island.landing+1,island.x+2.5),'void')
}

// The leading nose, shallow wing contact and a side scrape are different hits.
{
  const wall=intro.walls.find(w=>w.x===0)
  assert(wall)
  const nose=at(wall.from-3.8,{x:wall.x,v:52})
  assert.equal(simulate(nose,{},1).hit,'impact')
  const wing=at(wall.from+.51,{x:-2.57,v:52})
  const scrape=simulate(wing,{},1)
  assert(!scrape.hit&&scrape.events.some(([e])=>e==='scrape'))
  assert(wing.v<52&&wing.vx<0)
  const clear=at(wall.from-3.8,{x:-4,v:52})
  assert(!simulate(clear,{},20).hit)
  const heat=course(2)
  const zone=heat.find(a=>a.spans.some(s=>s.lanes.includes('heat')))
  const x=(zone.lanes.indexOf('heat')-3)*4
  assert.equal(simulate(at(zone.start+1,{x}),{},1,heat).hit,'heat')
  assert(!simulate(at(zone.start+1,{x,y:2,grounded:false}),{},1,heat).hit)
  const launch=intro.gates[0]
  assert.equal(simulate(at(launch.d-4.85,{x:launch.half+.2,v:52}),{},1).hit,'gate')
  assert.equal(simulate(at(length-.2,{v:50,y:-.7}),{},1).hit,'miss')
  assert.equal(simulate(at(length-.2,{v:50,x:16}),{},1).hit,'miss')
  assert.equal(simulate(at(length-.2,{v:50,y:2}),{},1).hit,'finish')
}

// Slingshot consumes the charge once, stays on its own jump, and can never
// phase through an intervening speed limit or checkpoint.
{
  const jump=intro.jumps[0]
  const p=at(jump.lip-6,{v:52,charge:3})
  assert(!canSling(p,intro))
  simulate(p,{jump:true},20)
  assert.equal(canSling(p,intro),jump)
  assert(!canSling({...p,charge:2},intro))
  assert(!canSling(p,{jumps:intro.jumps,gates:[{d:p.d+1}]}))
  simulate(p,{jump:true},1)
  assert(p.sling&&p.charge===0)
  const mid=p.sling
  while(p.sling)step(p,intro,{left:true},dt)
  assert(p.grounded)
  close(p.x,jump.x)
  close(p.d,mid.end)
  assert.equal(p.chain,1)
  assert(p.charge<=1)
  // Flying across the boundary at 360 m still scores the previous island.
  const across=at(359.99,{v:52,y:.02,x:-4,vy:-10,grounded:false,crossed:true,jumpId:2})
  step(across,intro,{},dt)
  assert.equal(across.award,100)
}

// Timed launch, rollback, clock, replay and finish are independent of graphics.
{
  const events=[]
  const run=new Race(0,name=>events.push(name))
  run.advance(gridDuration,{})
  assert.equal(run.phase,'run')
  run.advance(.12,{up:true})
  assert.equal(run.p.charge,1)
  run.advance(.75,{up:true})
  assert.equal(run.launchWindow,0)
  assert.equal(run.stats.points,0)
  const early=new Race(0)
  early.advance(gridDuration,{up:true})
  early.advance(.1,{up:true})
  assert.equal(early.p.charge,0)
  const late=new Race(0)
  late.go(true)
  late.advance(3,{})
  assert.equal(late.time,0)
  late.advance(.1,{up:true})
  assert.equal(late.p.charge,0)
  const driver=testPilot()
  while(run.p.d<1350&&run.phase==='run')run.advance(dt,driver(run.p,run.track))
  assert.equal(run.p.save,1200)
  assert(run.banked.points>0)
  const time=run.time
  run.crash('fall')
  assert.equal(run.stats.points,run.banked.points)
  run.advance(retryDelay+.01,{})
  assert.equal(run.p.d,1200)
  assert.equal(run.p.v,0)
  assert(run.time>time)
  assert.equal(run.p.charge,0)
  while(run.phase==='run'&&run.time<150)run.advance(dt,driver(run.p,run.track))
  assert.equal(run.phase,'victory')
  assert.equal(run.sectorTimes.length,5)
  assert.equal(run.crashes,1)
  assert.equal(events.filter(e=>e==='victory').length,1)
  const finish=run.time
  run.advance(flyoutDuration+.1,{up:true})
  assert.equal(run.phase,'finish')
  assert.equal(run.time,finish)
  assert(run.p.d>length&&run.p.y>10)
  assert.equal(events.filter(e=>e==='finish').length,1)
  assert.equal(clock(59.999),'01:00.00')
  assert.equal(sampleReplay(run.replay,500),null)
  assert.deepEqual(sampleReplay([0,0,0,0,100,300,400,20],.05),{d:5,x:1.5,y:2,roll:.1})
  assert.equal(sampleReplay([100,0,0,0,-1,0,0,0],.05),null)
  assert.equal(sampleReplay([100,0,0,0,95,0,0,0],.05),null)
  assert.deepEqual(resultBadges({rings:8,bestChain:7},17).map(b=>b.earned),[true,false,false])
  assert.deepEqual(resultBadges({rings:9,bestChain:8},17).map(b=>b.earned),[true,true,true])
}

function drive(track,from,options){
  const p=spawn(from),input=testPilot(options)
  let ticks=0,result,jumps=0,landings=0,slings=0,rings=0
  const collect=(kind,amount)=>{
    if(kind==='score'){
      landings++
      assert.equal(amount,p.chain?100*Math.min(10,p.chain):25)
    }
    if(kind==='jump')jumps++
    if(kind==='sling')slings++
    if(kind==='ring')rings++
  }
  while(!result&&ticks<150*120){
    result=step(p,track,input(p,track),dt,collect)
    assert(p.charge>=0&&p.charge<=chargeCapacity)
    ticks++
  }
  return {result,seconds:ticks*dt,jumps,landings,slings,rings,p}
}
let runs=0
names.forEach((name,n)=>{
 const track=course(n),jumps=track.jumps.length
 assert.equal(jumps,49+n)
 assert.equal(track.some(a=>a.wind),n>=2)
 assert.equal(track.some(a=>a.ice),n>=6)
 assert.equal(track.some(a=>a.exit!=null),n>=11)
 assert.equal(track.some(a=>a.limit),n>=7)
 assert.equal(track.gates.filter(g=>g.kind==='save').length,4)
 for(const [i,a] of track.entries()){
   let prev=i*120
   for(const span of a.spans){
     assert(span.start>=prev&&span.end>span.start&&span.end<=(i+1)*120,name+' section '+i)
     prev=span.end
   }
   assert.equal(prev,(i+1)*120)
 }
 for(const j of track.jumps){
   const a=track[Math.floor(j.landing/120)]
   assert.equal(contact(a,j.landing-.01,j.x),'void')
   assert(!['void','heat'].includes(contact(a,j.landing+.01,j.x)))
   assert(approach(at(j.lip-3,{v:52}),track).now)
 }
 if(n>=7){
   const g=track.gates.find(g=>g.kind==='speed')
   const fast=at(g.d-.1,{v:(kmh(g.limit)+1)/3.6})
   assert.equal(step(fast,track,{},dt),'speed')
   const legal=at(g.d-.1,{v:(kmh(g.limit)+.49)/3.6})
   assert(!step(legal,track,{},dt))
 }
 if(n>=2){
   const gust=at(250,{y:1})
   step(gust,track,{},dt)
   assert(gust.x>0)
 }
 if(n>=6){
   const slide=at(360,{vx:10})
   step(slide,track,{},dt)
   assert(slide.vx>9.5)
 }
 for(const skip of ['jump','steer',...(n>=7?['brake']:[])]){
   const attempt=drive(track,0,{[skip]:false})
   assert(['impact','heat','fall','speed','gate'].includes(attempt.result),name+' without '+skip)
 }
 const times=[]
 for(const sling of [false,true]){
   for(const from of [0,1200,2400,3600,4800]){
     const run=drive(track,from,{sling})
     const where=name+' at '+run.p.d+' from '+from
     assert.equal(run.result,'finish',where)
     assert.equal(run.jumps,track.jumps.filter(j=>j.lip>=from).length,where)
     assert.equal(run.landings,run.jumps,where)
     assert.equal(!!run.slings,sling,where)
     if(!from){
       assert(run.seconds>(sling?100:105)&&run.seconds<130)
       assert(run.rings>0&&run.rings<=track.rings.length)
       times.push(run.seconds)
     }
     runs++
   }
   // Follow the actual prompt at three reaction latencies.
   for(const reaction of [0,.16,.25]){
     const run=drive(track,0,{sling,reaction})
     assert.equal(run.result,'finish',name+' at '+run.p.d+' with reaction '+reaction)
     assert.equal(run.landings,jumps)
     runs++
   }
 }
 assert(times[0]>times[1],name)
 console.log(name,jumps+' jumps',clock(times[0]),clock(times[1]))
})
console.log('Passed controls, hull, hazards, scoring, replay and '+runs+' successful runs.')

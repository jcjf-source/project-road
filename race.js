import { course, spawn, step, length } from './course.js'

const tick=1/120
export const gridDuration=2.25
export const flyoutDuration=3.35
export const retryDelay=.93

export function clock(seconds){
  const hundredths=Math.round(seconds*100)
  const two=value=>String(value).padStart(2,'0')
  return two(Math.floor(hundredths/6000))+':'+two(Math.floor(hundredths/100)%60)+'.'+two(hundredths%100)
}
export const pointsText=n=>Math.floor(n).toLocaleString('en-GB')
export const crashNames={
  speed:'Overspeed',impact:'Hull impact',gate:'Clipped the gate',
  miss:'Missed the finish',fall:'Off the road',heat:'Overheated'
}

// Data captured at 10 Hz. Replay is indexed by the race clock rather than
// distance, so a retry in the recorded run costs the same time as the original.
export function sampleReplay(data,time){
  const i=Math.floor(time*10)*4
  if(!data||i+7>=data.length||data[i]<0||data[i+4]<data[i])return null
  const u=time*10-Math.floor(time*10)
  const read=k=>(data[i+k]+(data[i+k+4]-data[i+k])*u)
  return {d:read(0)/10,x:read(1)/100,y:read(2)/100,roll:read(3)/100}
}

export function resultBadges(stats,ringTotal){
  return [
    {name:'Finish',earned:true},
    {name:'Rings '+stats.rings+'/'+ringTotal,earned:stats.rings>=Math.ceil(ringTotal/2)},
    {name:'Streak ×8',earned:stats.bestChain>=8}
  ]
}

export class Race {
  constructor(index,callback=()=>{}){
    this.index=index
    this.track=course(index)
    this.p=spawn()
    this.stats={points:0,bestChain:0,rings:0,perfect:0,slings:0}
    this.banked={...this.stats}
    this.time=0
    this.crashes=0
    this.accumulator=0
    this.phase='grid'
    this.count=3
    this.grid=gridDuration
    this.launchWindow=0
    this.awaitingStart=true
    this.held=false
    this.armed=false
    this.sectorTimes=[]
    this.replay=[]
    this.notify=callback
    this.event=this.event.bind(this)
  }
  record(){
    if(this.time>360||this.replay.length>Math.floor(this.time*10)*4)return
    const p=this.p
    this.replay.push(this.phase==='crash'?-1:Math.round(p.d*10),
      Math.round(p.x*100),Math.round(p.y*100),Math.round(p.roll*100))
  }
  event(kind,value){
    const stats=this.stats
    switch(kind){
      case 'score':
        stats.points+=value
        stats.bestChain=Math.max(stats.bestChain,this.p.chain)
        if(this.p.chain)stats.perfect++
        break
      case 'ring':
        ++stats.rings
        stats.points+=250
        break
      case 'sling':
        stats.slings++
        break
      case 'gate':
        if(value.kind==='save'){
          this.banked={...stats}
          this.sectorTimes.push(this.time)
        }
        break
    }
    this.notify(kind,value,this)
  }
  go(skip=false){
    if(this.phase!=='grid')return
    this.grid=0;this.count=0
    this.phase='run'
    this.launchWindow=skip?0:.34
    if(skip)this.armed=false
    this.event('go')
  }
  crash(reason){
    this.phase='crash'
    this.cause=reason
    this.delay=retryDelay
    this.stats={...this.banked}
    this.crashes++
    this.event('crash',reason)
  }
  complete(){
    this.p.d=length
    this.phase='victory'
    this.flyout=0
    this.sectorTimes.push(this.time)
    this.exitPose={x:this.p.x,y:this.p.y,roll:this.p.roll,v:Math.max(32,this.p.v)}
    this.event('victory')
  }
  flyby(dt){
    const p=this.p,initial=this.exitPose
    const before=this.flyout
    const travel=p.d-length
    this.flyout=Math.min(flyoutDuration,this.flyout+dt)
    const u=this.flyout/flyoutDuration
    const rise=Math.min(1,Math.max(0,(u-.17)/.83))
    const ease=u*(2-u)
    p.d=length+initial.v*flyoutDuration*(u-u*u*.5)+37*u*u
    p.v=initial.v*(1-u)+38*u
    p.x=initial.x*(1-ease)
    p.y=initial.y*(1-ease)+13*rise*rise*(3-2*rise)
    p.vy=12*Math.sin(rise*Math.PI)
    p.steering=Math.sin(u*Math.PI)*.33
    p.roll=initial.roll*(1-ease)-.57*Math.sin(u*Math.PI)
    p.compression=0
    if(dt<.5){
      for(const mark of [11,25,39]){
        if(travel<mark-11&&p.d-length>=mark-11)this.event('fountain',mark)
      }
      for(const cue of [1.48,1.97,2.46]){
        if(before<cue&&this.flyout>=cue)this.event('salute',cue)
      }
    }
    if(u>=1){
      this.phase='finish'
      this.event('finish')
    }
  }
  advance(dt,k){
    if(this.phase==='finish')return
    if(this.phase==='victory'){this.flyby(dt);return}
    if(this.phase==='grid'){
      if(k.up&&!this.held&&this.grid<=.12)this.armed=true
      this.held=!!k.up
      this.grid=Math.max(0,this.grid-dt)
      const count=Math.ceil(this.grid*3/gridDuration)
      if(count!==this.count&&count>0)this.event('count',count)
      this.count=count
      if(!this.grid)this.go()
      k.jump=false
      return
    }
    if(this.phase==='crash'){
      this.delay-=dt
      this.time+=dt
      this.record()
      k.jump=false
      if(this.delay<=0){
        this.p=spawn(this.p.save)
        this.phase='run'
        this.event('respawn')
      }
      return
    }
    if(this.awaitingStart){
      const timed=this.launchWindow>0&&(this.armed||!this.held)
      this.held=!!k.up
      if(k.up||k.left||k.right||k.jump){
        this.awaitingStart=false
        if(k.up&&timed)this.p.charge=1
        this.event('launch',this.p.charge===1)
      }
    }
    this.launchWindow=Math.max(0,this.launchWindow-dt)
    this.accumulator+=dt
    while(this.accumulator>=tick){
      this.accumulator-=tick
      if(!this.awaitingStart)this.time+=tick
      const result=step(this.p,this.track,k,tick,this.event)
      this.record()
      if(result){
        this.accumulator=0
        if(result==='finish')this.complete()
        else this.crash(result)
        break
      }
    }
  }
}

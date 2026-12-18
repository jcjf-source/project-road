import { instruments, pitch } from './instruments.js'
import { sequencer } from './score.js'

const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const stepGain=(param,value,time,seconds=.035)=>param.setTargetAtTime(value,time,seconds)

// The mixer can also run against an OfflineAudioContext for deterministic
// previews and level checks. All events use the audio clock, never frame count.
export function mixer(ctx,bank){
  const samples=instruments(ctx,bank)
  function gain(to,level){
    const g=ctx.createGain();g.gain.value=level
    if(to)g.connect(to)
    return g
  }
  function filter(type,hz,q=.7){
    const f=ctx.createBiquadFilter()
    f.type=type;f.frequency.value=hz;f.Q.value=q
    return f
  }
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-9;limiter.knee.value=7;limiter.ratio.value=9
  limiter.attack.value=.002;limiter.release.value=.16
  const trim=gain(ctx.destination,.84)
  limiter.connect(trim)
  const master=gain(limiter,.86)
  const effects=gain(master,.82),motor=gain(effects,0),music=gain(master,.6)
  const airbus=filter('highpass',28)
  const lean=ctx.createStereoPanner()
  airbus.connect(lean);lean.connect(motor)
  const scoreFilter=filter('lowpass',9500,.58)
  scoreFilter.connect(music)
  const band=gain(scoreFilter,0)
  const sfx=gain(effects,1)
  // Separate returns let the user mute the music without losing engine cues.
  function space(out,level){
    const verb=ctx.createConvolver();verb.buffer=samples.room
    verb.connect(gain(out,level))
    return verb
  }
  const room=space(sfx,.68),hall=space(band,.74)
  const echo=ctx.createDelay(.8)
  echo.delayTime.value=.35
  const dark=filter('lowpass',3700,.37)
  echo.connect(dark);dark.connect(gain(band,.27));dark.connect(gain(echo,.26))
  const send=gain(hall,1);send.connect(echo)

  function bufferSource(name,rate,loop=false){
    const source=ctx.createBufferSource()
    source.buffer=samples[name];source.playbackRate.value=rate;source.loop=loop
    return source
  }
  function voice(source,bus,at,level,duration,attack,pan=0,wet=0,sendTo=room,release=.1){
    const envelope=gain(null,0)
    const length=Math.max(duration,.006)
    const start=Math.min(attack,length*.39)
    const sustain=length-Math.min(length*.52,release)
    envelope.gain.setValueAtTime(0,at)
    envelope.gain.linearRampToValueAtTime(level,at+start)
    envelope.gain.setValueAtTime(level,at+sustain)
    envelope.gain.exponentialRampToValueAtTime(.00001,at+length)
    source.connect(envelope)
    let end=envelope
    if(pan){
      const field=ctx.createStereoPanner()
      field.pan.value=clamp(pan,-1,1);end.connect(field);end=field
    }
    end.connect(bus)
    if(wet)end.connect(gain(sendTo,wet))
  }
  function play(name,at,level,rate,length,attack,pan,wet,bus=sfx){
    const source=bufferSource(name,rate,name==='pad')
    voice(source,bus,at,level,length,attack,pan,wet,bus===band?send:room,name==='pad'?1.05:name==='lead'?.3:.07)
    source.start(at);source.stop(at+length+.02)
  }
  const score=sequencer((...args)=>play(...args,band))
  function sweep(at,lo,hi,duration,level,pan=0,wet=.28,type='sine'){
    const osc=ctx.createOscillator()
    osc.type=type;osc.frequency.setValueAtTime(lo,at)
    osc.frequency.exponentialRampToValueAtTime(hi,at+duration)
    voice(osc,sfx,at,level,duration,.008,pan,wet,room,duration*.87)
    osc.start(at);osc.stop(at+duration+.02)
  }
  function burst(at,lo,hi,duration,level,q=.6,pan=0,wet=.17,attack=.008){
    const src=bufferSource('air',1,true)
    const f=filter('bandpass',lo,q)
    f.frequency.setValueAtTime(lo,at)
    f.frequency.exponentialRampToValueAtTime(hi,at+duration)
    src.connect(f)
    voice(f,sfx,at,level*.70,duration,attack,pan,wet,room,duration*.81)
    src.start(at,(at*2.784)%3);src.stop(at+duration+.02)
  }
  function bell(at,note,level,pan=0){
    play('bell',at,level,pitch(score.key+note)/659,1.54,.002,pan,.56)
  }
  function chord(at,tones,delay,level){
    tones.forEach((note,i)=>bell(at+i*delay,note,level,(i%3-1)*.25))
  }

  // Intake, subsonic turbulence, boundary wind and a high, quiet turbine band.
  function stream(hz,q,pan,rate){
    const noise=bufferSource('air',rate,true)
    const f=filter('bandpass',hz,q)
    const vol=gain(airbus,0)
    const field=ctx.createStereoPanner();field.pan.value=pan
    noise.connect(f);f.connect(field);field.connect(vol)
    noise.start(0,Math.abs(pan)*2)
    return (at,frequency,level)=>{
      stepGain(f.frequency,frequency,at,.085)
      stepGain(vol.gain,level,at,.08)
    }
  }
  const inlet=stream(132,.68,-.07,.69)
  const exhaust=stream(280,1.21,.32,.82)
  const wind=stream(840,.52,-.45,1.02)
  const hiss=stream(1300,.89,.49,.938)
  const spray=stream(5500,.49,.12,1.284)
  const bearing=stream(640,8,-.11,.52)
  const coreWave=ctx.createPeriodicWave(
    new Float32Array(11),new Float32Array([0,.82,.54,.27,.14,.11,.046,.01,.08,.045,.026]))
  function turbine(side){
    const rotor=ctx.createOscillator()
    rotor.setPeriodicWave(coreWave)
    const mod=ctx.createOscillator();mod.frequency.value=.46+side*.06
    mod.connect(gain(rotor.frequency,.43));mod.start()
    const vol=gain(airbus,0)
    const pos=ctx.createStereoPanner();pos.pan.value=side*.36
    rotor.connect(pos);pos.connect(vol);rotor.start()
    return (now,f,l)=>{
      stepGain(rotor.frequency,f*(1+side*.013),now,.15)
      stepGain(vol.gain,l,now,.1)
    }
  }
  const left=turbine(-1),right=turbine(1)
  let mode='menu',world=0,lastThunder=-10,nextRoll=0,charged=false,leaps=0
  const tones=[24,27,31,34,36,39,43,46,43,39,36,31]
  const impact=(at,scale=1)=>{
    play('kick',at,.52*scale,.65,.8,.002,0,.33)
    play('metal',at,.28*scale,.41,1.25,.001,.31,.64)
    burst(at,195,55,1.6,1.49*scale,.6,0,.46)
    burst(at,3750,115,.64,.62*scale,.55,-.26,.41)
    for(let i=0;i<6;i++)play('metal',at+.083+i*.052,.068*scale/(1+i*.3),.75+.54*Math.sin(i*4),.38,.001,Math.sin(i*2)*.87,.34)
  }
  function cue(kind,value,at=ctx.currentTime){
    switch(kind){
      case 'ui':
        play('metal',at,.064,2.43,.078,.001,.06,.08)
        play('keys',at,.076,1.33,.19,.003,0,.21)
        break
      case 'musicSample':
        for(const [i,note] of [0,3,7,12].entries()){
          play('keys',at+i*.113,.18,pitch(score.key+24+note)/329.63,.7,.009,.18*(i-1.5),0,music)
        }
        play('pad',at,.16,pitch(score.key+12)/220,1.2,.13,0,0,music)
        break
      case 'count':
        play('metal',at,.162,1.04,.32,.001,-.18,.48)
        play('kick',at,.31,.84,.32,.001,0,.14)
        bell(at,31,.145)
        break
      case 'go':
        chord(at,[36,43,48],.052,.183)
        play('kick',at,.51,.92,.6,.001,0,.32)
        burst(at,260,1800,.75,.235,.69,.1,.38,.062)
        break
      case 'launch':
        burst(at,68,865,.86,.49,.81,-.14,.19,.05)
        sweep(at,74,148,.51,.103)
        if(value)chord(at,[31,36,39],.066,.151)
        break
      case 'jump':
        leaps++
        play('lift',at,.39,1+Math.sin(leaps*5.3)*.062,.73,.003,0,.15)
        burst(at,290,1720,.34,.132,.92,.12,.16,.048)
        break
      case 'touchdown':
        play('gear',at,.14+.28*value,1.04+.074*Math.cos(leaps*3.6),.46,.002,0,.09)
        play('metal',at+.022,.025+.021*value,.5,.18,.001,-.13,.14)
        break
      case 'scrape':
        burst(at,4640,1100,.31,.34,1.2,value*.8,.1)
        for(let i=0;i<4;i++)play('metal',at+i*.026,.08,1+i*.33,.11,.001,value*.75,.06)
        break
      case 'boost':
        burst(at,133,1960,.61,.245,.69,0,.3,.105)
        burst(at+.14,2310,340,.77,.172,.72,.33,.29)
        sweep(at,62,182,.55,.082)
        break
      case 'ring':
        chord(at,[31,43],.052,.17)
        burst(at,2370,730,.29,.162,.74,.28)
        break
      case 'perfect':
        bell(at,tones[(value-1)%tones.length],value===1?.155:.112)
        if(value%4===0)bell(at+.083,value%8===0?48:39,.086)
        break
      case 'ready':
        chord(at+.09,[36,39,43,48],.066,.124)
        break
      case 'sling':
        sweep(at,193,36,.52,.151,0,.38)
        play('pass',at,.58,1.42,.62,.024,0,.5)
        burst(at,170,3100,.48,.26,.64,-.4,.47,.084)
        burst(at+.126,2900,120,.75,.236,.76,.42,.41,.052)
        chord(at,[24,31,36,39,43],.062,.124)
        break
      case 'warning':
        for(const i of [0,1]){
          play('metal',at+.144*i,.081,.67,.22,.003,0,.12)
          play('keys',at+.144*i,.152,i?1.15:1.38,.132,.003,0,.09)
        }
        break
      case 'gate':
        play('pass',at,.53,value==='launch'?.82:1,.71,.007,0,.26)
        if(value==='save')chord(at,[19,31,36],.087,.163)
        break
      case 'fountain':
        burst(at,4000,630,.58,.123,1,value===25?.6:-.6,.4,.062)
        break
      case 'salute':
        play('gear',at,.213,.63,.83,.016,value>2?.42:-.42,.71)
        burst(at+.05,187,67,.75,.48,.51,.08,.38)
        break
      case 'crash':
        if(value==='fall'){
          burst(at,2100,80,.91,.61,.79,-.22,.29)
          sweep(at,153,32,.82,.172)
        }else impact(at,value==='heat'?.77:1)
        break
      case 'respawn':
        burst(at,160,1320,.44,.335,1.7,.16,.44,.12)
        play('keys',at,.152,1,.59,.013,0,.34)
        break
      case 'finish':
        play('kick',at,.56,.75,.76,.001,0,.39)
        burst(at,760,118,.91,.83,.46,-.16,.58)
        chord(at,[19,24,27,31,36,43],.092,.2)
        for(const [i,note] of [0,12,19,27,34,39].entries()){
          play('pad',at+i*.041,.151,pitch(score.key+note)/220,4.12,.28,(i-2.5)*.22,.54)
        }
        if(value)chord(at+1.4,[31,36,39,43,48],.143,.17)
        break
    }
  }
  let initial=true
  function levels({mute=false,fx=.82,music:mix=.68},at=ctx.currentTime){
    if(initial){
      initial=false
      master.gain.setValueAtTime(mute?0:.91,at)
      effects.gain.setValueAtTime(clamp(fx),at)
      music.gain.setValueAtTime(clamp(mix),at)
      return
    }
    stepGain(master.gain,mute?0:.91,at,.015)
    stepGain(effects.gain,clamp(fx),at,.026)
    stepGain(music.gain,clamp(mix),at,.026)
  }
  function state(next,level,now=ctx.currentTime){
    const before=mode
    mode=next;world=level
    if(next==='grid'){
      leaps=0
      score.start(level,now)
      stepGain(band.gain,.92,now,.22)
      stepGain(scoreFilter.frequency,2700,now,.24)
    }else if(next==='run'){
      if(before==='pause')score.resume(now)
      stepGain(band.gain,1,now,.12)
      stepGain(scoreFilter.frequency,10600,now,.23)
    }else if(next==='crash'){
      stepGain(band.gain,.55,now,.08)
      stepGain(scoreFilter.frequency,1350,now,.13)
    }else{
      score.pause()
      stepGain(band.gain,0,now,next==='victory'?.17:.08)
    }
    stepGain(motor.gain,next==='run'?.47:next==='grid'?.23:next==='victory'?.24:0,now,next==='victory'?.29:.074)
  }
  function motion(p,input,now=ctx.currentTime,sceneTime=now){
    charged=p.charge===3
    if(mode!=='run'&&mode!=='grid'&&mode!=='victory')return
    const speed=clamp(p.v/62),sling=!!p.sling
    const throttle=input.down?0:input.up?1:.42
    const boost=sling?1:p.boost?.65:0
    const rush=speed*speed
    const core=36+speed*35+throttle*6+boost*16
    const level=(.065+throttle*.071+boost*.024)*(p.grounded===false?.8:1)
    stepGain(lean.pan,.28*(p.steering||0),now,.082)
    left(now,core,level);right(now,core,level*.91)
    inlet(now,84+speed*83,.32+speed*.22)
    exhaust(now,136+speed*277+boost*132,.09+.13*throttle+.09*boost)
    bearing(now,427+speed*608+throttle*150,.052+throttle*.049)
    wind(now,402+speed*1195,.013+rush*.052+boost*.044)
    hiss(now,912+speed*1860,.008+rush*.028+Math.abs(p.steering)*.032)
    const storm=world===3||world===18||world===19
    spray(now,4700,input.down&&speed>.03?.09:storm?.039:.005*speed)
    if(storm&&mode==='run'&&Math.cos(sceneTime*1.17+.48*Math.sin(sceneTime*.48))>.986&&now-lastThunder>3){
      lastThunder=now
      burst(now+.21,131,55,2.42,1.31,.57,-.3,.54)
      burst(now+.53,193,60,1.81,.97,.57,.4,.44)
    }
    if(now>=nextRoll&&p.v>20&&p.grounded){
      // Panel seams in the road, audible just under the drive.
      nextRoll=now+12/p.v
      burst(now,192,87,.105,.121,.64,-.09,0)
    }
  }
  return {levels,state,motion,cue,tick:(now=ctx.currentTime)=>score.tick(now,charged)}
}

// Browsers require a gesture to start audio. Avoid allocating a second bank
// after pause, changing levels or toggling the mute switch.
export function gameAudio(options){
  let ctx,mix,bank,worker,pending
  let mode='menu',level=0
  function wire(){
    if(!ctx||mix||worker)return
    mix=mixer(ctx,bank)
    bank=null
    mix.levels(options)
    mix.state(mode,level)
    if(pending&&ctx.currentTime-pending.at<.6)mix.cue(pending.kind,pending.value)
    pending=null
    setInterval(()=>mix.tick(),65)
  }
  function finish(data){
    bank=data
    worker?.terminate();worker=null
    wire()
  }
  try{
    worker=new Worker(new URL('./bank-worker.js',import.meta.url),{type:'module'})
    worker.onmessage=e=>finish(e.data)
    worker.onerror=()=>finish()
  }catch{worker=null}
  function unlock(){
    if(!ctx){
      const Engine=window.AudioContext||window.webkitAudioContext
      if(!Engine)return
      try{ctx=new Engine({latencyHint:'interactive'})}catch{return}
      wire()
    }
    if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{})
  }
  return {
    unlock,
    levels:()=>mix?.levels(options),
    state:(next,n)=>{mode=next;level=n;mix?.state(mode,level)},
    cue:(kind,value)=>{
      if(mix)mix.cue(kind,value)
      else if(ctx)pending={kind,value,at:ctx.currentTime}
    },
    motion:(p,k,clock)=>mix?.motion(p,k,ctx.currentTime,clock)
  }
}

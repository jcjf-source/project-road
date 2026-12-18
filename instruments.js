// Original instrument bank. Only the short impulse response needs to match
// the output sample rate. The rest is built on a worker while the title loads.
export const pitch = midi => 440 * 2 ** ((midi - 69) / 12)
const tau=2*Math.PI
export function bake(){
  let seed=712783
  const random=()=>((seed=seed*16807%2147483647)/1073741824-1)
  function buffer(duration,synth,stereo=false,rate=32000){
    const channels=[]
    for(let ch=0;ch<(stereo?2:1);ch++){
      const data=new Float32Array(Math.floor(duration*rate))
      const wave=synth(ch)
      for(let i=0;i<data.length;i++){
        data[i]=wave(i/rate,i)*Math.min(1,(data.length-i)/160)
      }
      channels.push(data)
    }
    return {channels,rate}
  }
  const air=buffer(4,()=>()=>random(),true)
  const room=buffer(1.62,side=>{
    let low=0
    return t=>{
      low+=.67*(random()-low)
      return t<.017?0:low*Math.exp(-4.1*t)*(.8+.2*Math.sin((47+side*6)*t))
    }
  },true,48000)
  const kick=buffer(.59,()=>t=>{
    const phase=tau*(48*t+132*.026*(1-Math.exp(-t/.026))+3.2*t*Math.exp(-8*t))
    const edge=random()*.19*Math.exp(-t*370)
    return Math.tanh(1.58*Math.sin(phase)+edge)*Math.min(1,t*1300)*Math.exp(-6.5*t)
  })
  const snare=buffer(.45,()=>{
    let slow=0,fast=0
    return t=>{
      const white=random()
      slow+=.23*(white-slow);fast+=.86*(white-fast)
      const env=Math.exp(-t*15)+.63*Math.exp(-Math.abs(t-.013)*250)+.35*Math.exp(-Math.abs(t-.029)*220)
      const drum=Math.sin(tau*(165*t+.88*(1-Math.exp(-92*t))))+.31*Math.sin(tau*291*t)
      return Math.tanh(.63*drum*Math.exp(-27*t)+1.65*(fast-slow)*env)*.87
    }
  })
  const hat=buffer(.36,()=>{
    let prev=0
    return t=>{
      const w=random(),h=w-prev
      prev=w
      return (.42*h+.083*Math.sin(tau*(5920*t+.28*Math.sin(tau*2143*t))))*Math.exp(-t*10)
    }
  })
  // A bowed, detuned stereo pad. All partials complete whole cycles in 4 s.
  const pad=buffer(4,side=>t=>{
    const x=side?1:-1
    const a=tau*220*t,b=tau*(220+x*1.25)*t,c=tau*(220-x*.5)*t
    const shimmer=.25*Math.sin(tau*t*.5)
    return .26*Math.sin(a+shimmer)+.23*Math.sin(b)+.25*Math.sin(c)
      +.14*Math.sin(2*b+.5)+.09*Math.sin(3*c)+.055*Math.sin(4*a+.4)
      +.032*Math.sin(5*b)+.022*Math.sin(7*c)
  },true)
  const bass=buffer(2,()=>t=>{
    const a=tau*55*t,fade=Math.exp(-t*14)
    return Math.tanh(1.1*Math.sin(a)+.37*Math.sin(a*2+.7*fade)+.26*Math.sin(a*3)*(.27+fade)
      +.14*fade*Math.sin(a*6)+.061*Math.sin(a*5))*.88
  })
  const keys=buffer(2.8,side=>t=>{
    const a=tau*(side?329.93:329.31)*t
    const mod=1.55*Math.exp(-t*18)*Math.sin(2.002*a)
    return (.64*Math.sin(a+mod)+.21*Math.sin(a*2.005)*Math.exp(-t*6)
      +.085*Math.sin(a*3.018)*Math.exp(-t*11))*Math.exp(-t*2.2)*Math.min(1,210*t)
  },true)
  const lead=buffer(2,side=>t=>{
    const a=tau*(440*t+.37*(side?1:-1)*t+.03*Math.sin(31*t))
    return .59*Math.sin(a)+.24*Math.sin(a*2+.35)+.13*Math.sin(a*3)
      +.084*Math.sin(4*a)+.057*Math.sin(5*a)+.045*Math.sin(6*a)
  },true)
  const bell=buffer(2.45,side=>t=>{
    const a=tau*(side?659.7:658.8)*t
    return Math.min(t*700,1)*(.6*Math.sin(a)*Math.exp(-3.35*t)
      +.19*Math.sin(a*2.004)*Math.exp(-5.6*t)+.083*Math.sin(a*3.038)*Math.exp(-8*t)
      +.043*Math.sin(a*5.28)*Math.exp(-30*t))
  },true)
  const metal=buffer(.9,()=>t=>{
    const a=t*tau*360
    return Math.tanh(Math.sin(a)+.37*Math.sin(a*1.56)+.31*Math.sin(a*2.786)+.31*Math.sin(a*5.15)+.39*random())*Math.exp(-10*t)
  })
  // Pressure pulse followed by a rising pair of resonant exhaust tones.
  // The two channels diverge only in their high partials.
  const lift=buffer(.78,side=>{
    let dark=0,air=0
    return t=>{
      const noise=random()
      dark+=.068*(noise-dark);air+=.32*(noise-air)
      const pitch=tau*(49*t+73*.037*(1-Math.exp(-t/.037)))
      const whine=tau*((148+side*3)*t+116*t*t+.12*Math.sin(21*t))
      const punch=.71*Math.sin(pitch)*Math.exp(-11*t)
      const resonance=.18*(Math.sin(whine)+.45*Math.sin(whine*2.017))*Math.min(1,t*24)*Math.exp(-5.7*t)
      const jet=(dark*1.85+(air-dark)*.51)*Math.min(1,t*16)*Math.exp(-6.4*t)
      return Math.min(1,t*380)*(punch+resonance+jet)
    }
  },true)
  // The gate travels from in front of the listener to behind them. Offset
  // the two pressure peaks slightly and let the far side lose high end.
  const pass=buffer(.76,side=>{
    let air=0,body=0
    return t=>{
      const u=t-.094-.047*side,noise=random()
      const width=.011+u*u
      air+=(.043+.0025/width)*(noise-air)
      body+=.029*(noise-body)
      const envelope=Math.min(1,t*47)*.011/width
      const frame=tau*(85*t-8*Math.sqrt(u*u*85+.17))
      return ((air-body)*.49+body*1.37+.13*Math.sin(frame))*envelope
    }
  },true)
  const gear=buffer(.56,side=>{
    let damp=0
    return t=>{
      damp+=.37*(random()-damp)
      const body=tau*(64*t+.78*(1-Math.exp(-46*t)))
      const click=Math.exp(-350*Math.abs(t-.009-side*.005))+.56*Math.exp(-184*Math.abs(t-.062+side*.01))
      return Math.min(1,t*650)*(.71*Math.sin(body)*Math.exp(-18*t)+click*damp*.82
        +.125*Math.sin(tau*(262+side*4)*t)*Math.exp(-34*t)+damp*.25*Math.exp(-11*t))
    }
  },true)
  const strings=buffer(3,side=>t=>{
    const a=tau*((330+side*.92)*t+.018*Math.sin(30*t))
    const b=tau*((329.3-side*.52)*t+.037*Math.sin(32*t))
    const mix=.28+.71*Math.exp(-4.6*t)
    return .24*(Math.sin(a)+Math.sin(b))
      +mix*(.13*Math.sin(2*b)+.109*Math.sin(3*a)+.063*Math.sin(4*b)
        +.056*Math.sin(5*a)+.033*Math.sin(6*b)+.027*Math.sin(7*a)+.016*Math.sin(10*a))
  },true)
  return {air,room,kick,snare,hat,pad,bass,keys,lead,bell,metal,lift,pass,gear,strings}
}

export function instruments(ctx,bank=bake()){
  const result={}
  for(const [name,{channels,rate}] of Object.entries(bank)){
    const hz=name==='room'?ctx.sampleRate:rate
    const size=Math.floor(channels[0].length*hz/rate)
    const buffer=ctx.createBuffer(channels.length,size,hz)
    channels.forEach((source,ch)=>{
      if(hz===rate)buffer.copyToChannel(source,ch)
      else{
        const out=buffer.getChannelData(ch)
        for(let i=0;i<size;i++){
          const t=i*rate/hz,k=Math.floor(t)
          out[i]=source[k]+((source[k+1]||0)-source[k])*(t-k)
        }
      }
    })
    result[name]=buffer
  }
  return result
}

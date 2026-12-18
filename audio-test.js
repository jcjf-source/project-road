import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'

const args=new Set(process.argv.slice(2))
const rate=Number(process.env.RATE||44100)
const level=Number(process.env.STAGE||0)
const browser=await chromium.launch({channel:'msedge'})
try{
  const page=await browser.newPage()
  const failures=[]
  page.on('pageerror',err=>failures.push(err.message))
  await page.route('**/listen.html',route=>route.fulfill({body:'<!DOCTYPE html><title>Monitor</title>',contentType:'text/html'}))
  await page.goto(process.env.ROAD_URL||'http://localhost:5173/listen.html')
  const report=await page.evaluate(async({fx,music,level,rate,race,duration,wav})=>{
    const {mixer}=await import('/sound.js')
    const {Race}=await import('/race.js')
    const {testPilot}=await import('/pilot.js')
    const ctx=new OfflineAudioContext(2,duration*rate,rate)
    const bank=await new Promise((resolve,reject)=>{
      const worker=new Worker('/bank-worker.js',{type:'module'})
      worker.onmessage=e=>resolve(e.data)
      worker.onerror=e=>reject(new Error(e.message))
    })
    const begin=performance.now()
    const audio=mixer(ctx,bank)
    const initMs=performance.now()-begin
    const events=[
      [0,'count'],[.75,'count'],[1.5,'count'],[2.25,'go'],[2.36,'launch',true],
      [3.85,'gate','launch'],[5.6,'jump'],[6,'ring'],[6.6,'touchdown',1],[6.6,'perfect',1],[6.6,'ready'],
      [7.6,'jump'],[7.95,'sling'],[8.45,'touchdown',1],[8.45,'perfect',2],
      [9.35,'boost'],[11.2,'scrape',1],[12,'gate','save'],[13.25,'warning'],[14,'crash','impact'],
      [15.13,'respawn'],[16.15,'launch'],[20,'boost'],[21,'jump'],[22,'perfect',3],
      [23.5,'jump'],[24.5,'perfect',4],[25.5,'ring'],[26,'finish',true]
    ]
    audio.levels({fx,music},0)
    audio.state('grid',level,0)
    let now=0
    const pilot=testPilot({sling:true,reaction:.18})
    const run=new Race(level,(kind,value,r)=>{
      if(kind==='go')audio.state('run',level,now)
      if(kind==='score'){
        if(r.p.chain)audio.cue('perfect',r.p.chain,now)
      }else if(kind==='gate')audio.cue('gate',value.kind,now)
      else if(kind==='victory'){
        audio.state('victory',level,now)
        audio.cue('finish',level===19,now)
      }else if(kind==='finish')audio.state('finish',level,now)
      else if(kind==='crash')throw new Error('Pilot crash at '+r.p.d)
      else audio.cue(kind,value,now)
    })
    if(race)audio.cue('count',null,0)
    for(let i=0;i<duration*120;i++){
      now=i/120
      if(race){
        const k=run.phase==='run'?pilot(run.p,run.track):{}
        run.advance(1/120,k)
        if(!(i%4))audio.motion(run.p,k,now,now)
      }else{
        if(i===270)audio.state('run',level,now)
        if(i===1680)audio.state('crash',level,now)
        if(i===1812)audio.state('run',level,now)
        if(i===3120)audio.state('victory',level,now)
        if(i===3522)audio.state('finish',level,now)
        if(!(i%4)){
          const p={charge:now>6.6&&now<7.95?3:0,steering:0,
            grounded:now<5.6||now>=6.6,sling:now>=7.95&&now<=8.45,boost:now>9.35&&now<10.3,
            v:Math.min(52,Math.max(0,(now<14?now-2.36:now-15.1)*24))}
          audio.motion(p,{up:now>2.36},now,now)
        }
      }
      if(!(i%8))audio.tick(now)
    }
    if(!race)for(const [time,kind,value] of events)audio.cue(kind,value,time)
    audio.levels({mute:true},duration-1.8)
    const output=await ctx.startRendering()
    const left=output.getChannelData(0),right=output.getChannelData(1)
    const bins=[]
    for(let i=0;i<duration;i++){
      let peak=0,square=0,diff=0,low=0,high=0,y=0,z=0
      for(let j=i*rate;j<(i+1)*rate;j++){
        const l=left[j],r=right[j]
        peak=Math.max(peak,Math.abs(l),Math.abs(r))
        square+=(l*l+r*r)/2
        diff+=(l-r)**2
        y+=.021*(l-y);z+=.368*(l-z)
        low+=y*y;high+=(l-z)**2
      }
      bins.push({s:i,peak,rms:Math.sqrt(square/rate),side:Math.sqrt(diff/rate),
        low:Math.sqrt(low/rate),high:Math.sqrt(high/rate)})
    }
    if(wav){
      window.pcm=new Int16Array(output.length*2)
      for(let i=0;i<output.length;i++){
        window.pcm[2*i]=Math.max(-32767,Math.min(32767,left[i]*32767))
        window.pcm[2*i+1]=Math.max(-32767,Math.min(32767,right[i]*32767))
      }
    }
    return {bins,initMs,phase:run.phase}
  },{
    fx:args.has('--music-only')?0:args.has('--max')?1:undefined,
    music:args.has('--fx-only')?0:args.has('--max')?1:undefined,
    level,rate,race:args.has('--race')||args.has('--full'),duration:args.has('--full')?122:32,wav:args.has('--wav')
  })
  const mix=report.bins
  if(args.has('--wav')){
    const chunks=[]
    for(let i=0;i<mix.length;i++){
      const data=await page.evaluate(([sec,rate])=>{
        const a=new Uint8Array(window.pcm.buffer,sec*rate*4,rate*4)
        let chars=''
        for(let j=0;j<a.length;j+=8192)chars+=String.fromCharCode(...a.subarray(j,j+8192))
        return btoa(chars)
      },[i,rate])
      chunks.push(Buffer.from(data,'base64'))
    }
    const length=rate*4*mix.length
    const head=Buffer.alloc(44)
    head.write('RIFF');head.writeUInt32LE(length+36,4);head.write('WAVEfmt ',8)
    head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(2,22)
    head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*4,28)
    head.writeUInt16LE(4,32);head.writeUInt16LE(16,34)
    head.write('data',36);head.writeUInt32LE(length,40)
    await mkdir('shots',{recursive:true})
    await writeFile('shots/mix.wav',Buffer.concat([head,...chunks]))
  }
  if(args.has('--details'))console.table(mix.map(row=>Object.fromEntries(Object.entries(row).map(([key,n])=>[key,Number(n.toFixed(4))]))))
  console.log({level:level+1,rate,init:Math.round(report.initMs)+' ms',peak:Math.max(...mix.map(m=>m.peak)),
    rms:Math.max(...mix.map(m=>m.rms)),muted:mix.at(-1).peak})
  assert.deepEqual(failures,[])
  assert(mix.every(m=>Number.isFinite(m.peak)&&m.peak<.98),'Signal overflow')
  if(!args.has('--music-only')&&!args.has('--fx-only'))assert(mix.slice(3,args.has('--full')?103:26).every(m=>m.rms>.018&&m.rms<.23&&m.side>.002),'Game mix lost stereo or exceeded headroom')
  assert(mix.at(-1).peak<.0001,'Mute should be silent')
  if(args.has('--full'))assert.equal(report.phase,'finish')
} finally {await browser.close()}

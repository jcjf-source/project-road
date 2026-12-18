// Exercise the actual menus and render selected frames of a full run on
// the Vite test server. Only the test page receives the fixed-clock adapter.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const options=process.argv.slice(2)
const mobile=options.includes('mobile')
const stage=Number(process.env.STAGE||0)
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
const issues=[]
try{
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile})
 page.on('pageerror',e=>{issues.push(e.message);console.log(e)})
 page.on('console',m=>{if(m.type()==='error'){issues.push(m.text());console.log(m.text())}})
 await page.route('**/main.js*',async route=>{
   const response=await route.fetch()
   const source=(await response.text()).replaceAll('requestAnimationFrame(frame)','void 0')
   await route.fulfill({response,body:source+`
     import {testPilot} from "/pilot.js"
     let driver
     const draw=dt=>frame(previousFrame+1000*dt)
     window.review={
       draw,
       info:()=>({view,phase:run?.phase,ship:run?.p,time:run?.time,stats:run?.stats}),
       drive:(distance,sling)=>{
         driver??=testPilot({sling})
         if(run.phase==='grid')run.go(true)
         // Tick real physics and HUD events. Suppress compressed audio from
         // the simulated minutes that elapse between captured frames.
         const cue=audio.cue
         audio.cue=()=>{}
         while(run.phase==='run'&&run.p.d<distance&&run.time<180){
           const k=driver(run.p,run.track)
           run.advance(1/120,k)
           feedbackTime-=1/120;splitTime-=1/120
         }
         audio.cue=cue
         if(run.phase==='crash')throw Error('Unexpected '+run.cause+' at '+run.p.d)
         sceneTime+=.42;draw(0)
       },
       hit:()=>{
         const a=run.track.walls[0]
         run.p.d=a?a.from-3.8:24;run.p.x=a?a.x:7.44;run.p.v=52
         draw(.01);draw(.12)
       },
       outro:t=>{
         for(let left=t;left>.0001;left-=.1)draw(Math.min(.1,left))
       }
     }
   `})
 })
 await page.goto('http://localhost:5173/')
 await page.waitForFunction(()=>!!window.review)
 await page.evaluate(()=>document.fonts.ready)
 const draw=dt=>page.evaluate(dt=>window.review.draw(dt),dt)
 const click=selector=>page.locator(selector).click({timeout:5000})
 const info=()=>page.evaluate(()=>window.review.info())
 await mkdir('shots',{recursive:true})
 async function shot(label){
   await draw(0)
   await page.waitForTimeout(470)
   await draw(0)
   const file='shots/'+(mobile?'phone-':'qa-')+stage+'-'+label+'.jpg'
   await page.screenshot({path:file,quality:91,animations:'allow'})
   console.log(file)
 }
 await draw(.01)
 if(!options.includes('short')){
   await shot('home')
   await click('#hangar')
   await shot('hangar')
   await click('[data-paint="3"]')
   assert(await page.locator('#equip').isDisabled())
   for(let i=0;i<6;i++)await page.keyboard.press('ArrowLeft')
   await shot('aurora')
   await page.keyboard.press('Escape')
   await click('#guide');await shot('guide');await click('#return')
   await click('#levels');await shot('levels')
   await click('#home')
 }
 if(stage===0)await click('#start')
 else{await click('#levels');await click('[data-level="'+stage+'"]')}
 await draw(.02)
 if(!options.includes('short'))await shot('grid')
 for(let i=0;i<16;i++)await draw(.15)
 assert.equal((await info()).phase,'run')
 await page.keyboard.down('ArrowUp')
 await draw(.12)
 await page.keyboard.up('ArrowUp')
 assert.equal((await info()).ship.charge,1)
 if(!options.includes('short')){
   await shot('go')
   await page.keyboard.press('Escape')
   await shot('paused')
   await click('#settings')
   await shot('settings')
   await page.keyboard.press('Escape')
   await click('#resume')
 }
 const distances=options.includes('short')?[150,5990,6001]:[60,117,148,184,263,600,1190,1274,3400,5980,6001]
 for(const d of distances){
   await page.evaluate(([d,sling])=>window.review.drive(d,sling),[d,!options.includes('normal')])
   if(d!==6001)await shot(d)
 }
 const end=await info()
 assert.equal(end.phase,'victory')
 assert(!end.ship.sling)
 console.log(end.time,end.stats)
 if(!options.includes('normal'))assert(end.stats.slings>0)
 else assert.equal(end.stats.slings,0)
 await page.evaluate(()=>window.review.outro(.54))
 await shot('clear')
 await page.evaluate(()=>window.review.outro(1.55))
 await shot('outro')
 await page.evaluate(()=>window.review.outro(1.5))
 await shot('results')
 assert.equal((await info()).view,'results')
 assert(await page.locator('[data-reward="1"]').count())
 await click('[data-reward="1"]')
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.roadOptions).livery),1)
 assert((await page.evaluate(i=>JSON.parse(localStorage.getItem('roadReplay.'+i)).length,stage))>4000)
 await click('#retry')
 await page.keyboard.press('Enter')
 await page.evaluate(()=>window.review.hit())
 assert.equal((await info()).phase,'crash')
 await shot('crash')
 for(let i=0;i<8;i++)await draw(.15)
 assert.equal((await info()).phase,'run')
 assert.equal((await info()).ship.d,0)
 await page.keyboard.press('Escape')
 await click('#levels')
 assert(await page.locator('[data-level="'+stage+'"] small').count())
 await page.reload()
 await page.waitForFunction(()=>!!window.review)
 await draw(.01)
 assert.equal(await page.locator('#start').innerText().then(s=>s.toLowerCase().includes('continue')),true)
 await click('#hangar')
 assert.equal(await page.locator('#paintName').textContent(),'Glacier')
 if(!options.includes('short'))await shot('glacier')
 assert.deepEqual(issues,[])
}finally{await browser.close()}

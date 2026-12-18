import {chromium} from 'playwright'
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:800,height:450}})
 page.on('pageerror',console.error)
 page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
 await page.route('**/inspect.html',r=>r.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="/style.css"><div id="sky"></div>'}))
 await page.goto('http://localhost:5173/inspect.html')
 await page.evaluate(async()=>{
   const {render}=await import('/scene.js'),{spawn,course}=await import('/course.js')
   window.sequence=async()=>{
     const p=spawn(125),track=course(0)
     window.advance=i=>{
       p.d=125+i*5.2;p.v=52
       p.x=Math.min(4,i*1.33);p.vx=i>0&&i<=3?13:0
       const t=Math.max(0,(i-4)/10)
       p.y=Math.max(0,15*t*(1-t));p.vy=t>0&&t<1?15-30*t:0
       const {x,y}=render(p,track,false,0,5+i*.1)
       return [x,y]
     }
     advance(0)
   }
   window.preview=(n,d)=>{
     const p=spawn(d);p.v=52;p.x=course(n)[Math.floor(d/120)].route*4
     const track=course(n)
     window.draw=()=>render(p,track,false,n,3.4)
     draw()
   }
 })
 for(const arg of process.argv.slice(2)){
   if(arg==='sequence'){
     await page.evaluate(()=>window.sequence())
     await page.waitForTimeout(500)
     for(let i=0;i<=15;i++){
       const [x,y]=await page.evaluate(i=>window.advance(i),i)
       console.log(i,x.toFixed(2),y.toFixed(2))
       if(Math.abs(x)>.8||Math.abs(y)>.85)throw Error('Pilot out of view')
       if([0,2,9,14].includes(i))await page.screenshot({path:'shots/move'+i+'.jpg'})
     }
     continue
   }
   let [n,d=403]=arg.split(':').map(Number)
   await page.evaluate(([n,d])=>window.preview(n,d),[n,d])
   await page.waitForTimeout(350)
   await page.evaluate(()=>window.draw())
   await page.screenshot({path:'shots/'+n+'-'+d+'.jpg',quality:90})
 }
}finally{await browser.close()}

import '@fontsource/orbitron/latin-900.css'
import '@fontsource/barlow-condensed/latin-600.css'
import {names,worlds,approach,kmh,overspeed,course,spawn,length,canSling} from './course'
import {Race,clock,pointsText,sampleReplay,crashNames,gridDuration,flyoutDuration,retryDelay} from './race'
import {options,saveOptions,personal,readRival,record,totals} from './profile'
import {finishes,earned} from './finishes'
import {gameAudio} from './sound'
import {render,sceneCue} from './scene'

const $=s=>document.querySelector(s)
const ui=$('main'),settings=$('#options')
const audio=gameAudio(options)
const demo={p:spawn(),track:course(0)}
const pad=i=>String(i).padStart(2,'0')
const coarse=matchMedia('(pointer:coarse)').matches
const logo='<div class="logo" aria-hidden="true"><i></i><i></i><i></i></div>'
const arrows='<span class="arrows" aria-hidden="true">❯❯</span>'
const mark=earned=>'<span class="badges" aria-label="'+earned.filter(Boolean).length+' of 3 medals">'+earned.map(on=>'<i class="'+(on?'earned':'')+'"></i>').join('')+'</span>'
let view,run,keys={},ghost,best,result,hud,sceneTime=0
let feedback='',feedbackTime=0,split='',splitTime=0,warningGate=-1
let previousFrame=performance.now(),lastPaint=-1
let paintIndex=0,angle=0
const held=new Set()

function soundIcon(){
  const label=options.mute?'Unmute audio':'Mute audio'
  const btn=$('#sound')
  btn.title=label
  btn.setAttribute('aria-label',label)
  btn.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9H7L12 5V19L7 15H3Z '+(options.mute?'M16 9L22 15M22 9L16 15':'M16 8Q20 12 16 16M19 5Q26 12 19 19')+'"/></svg>'
}
function applyOptions(){
  audio.levels()
  soundIcon()
  saveOptions()
  document.body.classList.toggle('reduced',options.reduced)
}
applyOptions()
$('#sound').onclick=()=>{
  audio.unlock()
  options.mute=!options.mute;applyOptions()
  if(!options.mute)audio.cue('ui')
  $('#sound').blur()
}
$('#full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{ $('#full').hidden=true }
  $('#full').blur()
}
if(!document.fullscreenEnabled)$('#full').hidden=true
$('#settings').onclick=()=>{
  audio.unlock()
  if(view==='race'&&['grid','run'].includes(run.phase))pause()
  for(const el of settings.querySelectorAll('input')){
    if(el.type==='range'){
      el.value=Math.round(options[el.id]*100)
      el.nextElementSibling.value=el.value+'%'
    }else el.checked=options[el.id]
  }
  settings.showModal()
}
settings.oninput=({target})=>{
  if(target.type==='range'){
    target.nextElementSibling.value=target.value+'%'
    options[target.id]=Number(target.value)/100
  }else options[target.id]=target.checked
  applyOptions()
}
settings.onchange=e=>{
  if(e.target.id==='fx')audio.cue('ui')
  if(e.target.id==='music')audio.cue('musicSample')
}
settings.onclose=()=>$('#settings').blur()

function screen(next,html,cls='overlay'){
  view=next
  keys={};held.clear()
  ui.className=cls
  ui.innerHTML=html
  ui.scrollTop=0
  document.body.dataset.screen=next
  lastPaint=-1
  if($('#levels'))$('#levels').onclick=levels
  if($('#home'))$('#home').onclick=home
  if($('#guide'))$('#guide').onclick=guide
  if($('#retry'))$('#retry').onclick=()=>start(run.index)
}
function home(){
  audio.state('menu',0)
  sceneCue('reset',null,demo.p,10)
  const all=totals()
  const next=Math.max(0,names.findIndex((_,i)=>!personal(i).time))
  const label=all.courses&&all.courses<20?'Continue '+pad(next+1):'Start game'
  screen('home',`
    <header>${logo} Orbital racing</header>
    <section class="title">
      <h1>Project<span>Road</span></h1>
      <div class="actions">
        <button class="primary" id="start">${label}${arrows}</button>
        <button id="levels">Level select</button>
      </div>
      <div class="row shortcuts">
        <button class="link" id="guide"><span>?</span> How to fly</button>
        <button class="link" id="hangar"><i style="--swatch:${finishes[options.livery].accent}"></i> Hangar</button>
      </div>
    </section>
    <footer class="controls">
      <span><kbd>↑</kbd> Accelerate</span><span><kbd>↓</kbd> Brake</span>
      <span><kbd>←</kbd><kbd>→</kbd> Steer</span><span><kbd>Space</kbd> Jump</span>
      <aside>${all.courses?all.courses+' / 20 cleared　·　'+all.medals+' medals':'20 courses　 /　 4 worlds'}</aside>
    </footer>`,'front')
  $('#start').onclick=()=>start(next)
  $('#hangar').onclick=hangar
}
function hangar(){
  const progress=totals()
  paintIndex=options.livery
  angle=.96
  screen('hangar',`
    <div id="turntable" role="img" aria-label="Rotate the ship with the arrow keys or by dragging"></div>
    <button class="link back" id="home">‹　Main menu</button>
    <section class="paintPanel">
      <em>Hangar / 07　 •　 ${progress.medals} medals</em>
      <h2 id="paintName"></h2>
      <div class="swatches">${finishes.map((s,i)=>`<button data-paint="${i}" aria-label="${s.name}" title="${s.name}"
        style="--swatch:${s.accent};--coat:${s.body}">${earned(s,progress)?'':'<svg viewBox="0 0 24 24"><path d="M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3"/></svg>'}</button>`).join('')}</div>
      <div id="paintStatus"></div>
      <div class="actions"><button id="equip" class="primary">Equip</button><button id="fly">Race ${arrows}</button></div>
    </section>
    <div class="rotateHint">‹　 Drag to rotate　 ›</div>`,'front showroom')
  function select(index){
    const s=finishes[index]
    paintIndex=index
    for(const el of ui.querySelectorAll('[data-paint]'))el.setAttribute('aria-pressed',Number(el.dataset.paint)===index)
    const available=earned(s,progress)
    $('#paintName').textContent=s.name
    $('#paintStatus').textContent=available?(index===0?'Factory colours':s.courses?'Tour reward':s.medals+' medal reward'):
      s.courses?'Complete every course　 •　 '+progress.courses+' / 20':'Earn '+s.medals+' medals　 •　 '+progress.medals+' / '+s.medals
    $('#equip').disabled=!available||index===options.livery
    $('#equip').textContent=available?(options.livery===index?'Equipped':'Equip'):'Locked'
  }
  select(paintIndex)
  for(const btn of ui.querySelectorAll('[data-paint]'))btn.onclick=()=>{select(Number(btn.dataset.paint));audio.unlock();audio.cue('ui')}
  $('#equip').onclick=()=>{
    options.livery=paintIndex
    saveOptions()
    select(paintIndex)
    audio.unlock();audio.cue('ui')
  }
  $('#fly').onclick=()=>start(Math.max(0,names.findIndex((_,i)=>!personal(i).time)))
  const surface=$('#turntable')
  let last=0
  surface.onpointerdown=e=>{last=e.clientX;surface.setPointerCapture(e.pointerId)}
  surface.onpointermove=e=>{
    if(!surface.hasPointerCapture(e.pointerId))return
    angle+=(e.clientX-last)*7/innerWidth
    last=e.clientX
  }
}
function levels(){
  audio.state('menu',0)
  sceneCue('reset',null,demo.p,10)
  const all=totals()
  screen('levels',`
    <button class="link back" id="home">‹　Main menu</button>
    <div class="row spread"><h2>Level select</h2><div class="collection">${all.courses} / 20 cleared　 <em>${all.medals} / 60 medals</em></div></div>
    <div class="grid">${worlds.map((w,j)=>`
      <article>
        <div class="photo"><img src="${import.meta.env.BASE_URL}${j}.png" alt=""><strong>${w}</strong></div>
        ${names.map((name,i)=>{
          if(Math.floor(i/5)!==j)return ''
          const pb=personal(i)
          return `<button data-level="${i}"><em>${pad(i+1)}</em><span>${name}
            ${pb.time?'<small>'+clock(pb.time)+'　'+pointsText(pb.points)+' pts</small>':''}
            </span>${mark(pb.medals)}</button>`
        }).join('')}
      </article>`).join('')}
    </div>`)
  ui.querySelectorAll('[data-level]').forEach(btn=>btn.onclick=()=>start(+btn.dataset.level))
}
function guide(){
  const playing=view==='pause'
  screen('guide',`
    <button class="link back" id="return">‹　${playing?'Pause menu':'Main menu'}</button>
    <h2>How to fly</h2>
    <div class="manual">
      <div><em>01　/　Launch</em><p>Hold ↑ or W to accelerate. Press it as the lights turn green to earn one charge. Release to coast. Brake with ↓ or S.</p></div>
      <div><em>02　/　Steer</em><p>Tap ← or → for a small correction, or hold to cross lanes. A and D work too. You can steer in the air.</p></div>
      <div><em>03　/　Jump</em><p>Press Space at the white stripes. The marker predicts where you’ll land if you release the steering. A red cross means danger. Turquoise builds your streak.</p></div>
      <div><em>04　/　Slingshot</em><p>Gold rings and perfect landings each fill one cell. With all three lit, jump towards a gap and tap jump again in the air to dash to the landing.</p></div>
      <div><em>05　/　Hazards</em><p>Avoid red walls and hot panels. Brake until a red speed gate turns green. Counter the wind in flight and let go early on ice.</p></div>
      <div><em>06　/　Medals</em><p>Finish, collect half the rings, and chain eight perfect landings. Medals carry over between runs. Beat your ghost to set a new best time.</p></div>
    </div>
    <button id="play" class="primary">${playing?'Resume':'Start game'} ${arrows}</button>`)
  $('#return').onclick=playing?pause:home
  $('#play').onclick=playing?resume:()=>start(0)
}

function start(index){
  audio.unlock()
  run=new Race(index,onRace)
  result=null;best=personal(index);ghost=readRival(index)
  feedbackTime=splitTime=0;warningGate=-1
  sceneCue('reset',null,run.p,index)
  showRace()
  audio.state('grid',index);audio.cue('count')
  previousFrame=performance.now()
}

function showRace(){
  const n=run.index
  screen('race',`
    <div class="telemetry">
      <header>${logo}<div><small>Course ${pad(n+1)}</small> ${names[n]}</div></header>
      <div class="progress">
        <div class="track"><div id="fill"></div><i></i><i></i><i></i><i></i></div>
        <div id="distance"></div>
      </div>
      <div class="readout">
        <div class="speed"><div id="limit"></div><div><b id="speed">0</b> km/h</div><div class="power"><div id="power"></div></div></div>
        <div class="drive" id="drive">
          <div class="cells"><i></i><i></i><i></i></div>
          <div id="charge">Slingshot</div>
        </div>
        <div class="time"><div id="timer">00:00.00</div><span id="points">0 pts</span></div>
      </div>
      <div id="hazard"></div>
      <div id="landing"></div>
      <div id="split"></div>
      <div id="warning"></div>
      <div id="instruction"></div>
    </div>
    <button id="pause" aria-label="Pause" title="Pause (Esc)">Ⅱ</button>
    <div id="gridInfo">
      <div id="intro"><em>${pad(n+1)}　 /　 ${worlds[Math.floor(n/5)]}</em>
        <h2>${names[n]}</h2><div class="launchTip">Hit accelerate on green for a charge</div></div>
      <div class="countBox"><div class="countLights"><i></i><i></i><i></i></div><b id="count"></b></div>
      <button class="skip" id="skip">Skip intro　❯</button>
    </div>
    <div id="touch">${['left','right','jump','down','up'].map((key,i)=>'<button data-key="'+key+'">'+['←','→','Jump','↓','↑'][i]+'</button>').join('')}</div>
    <div id="alert" role="status"></div>
    <div id="victory">
      <div class="finishLine"><em id="finishTag"></em><h2 id="finalTime"></h2></div>
      <button class="skip" id="showResults">Results　❯</button>
    </div>`,'flight')
  hud=Object.fromEntries([...ui.querySelectorAll('[id]')].map(el=>[el.id,el]))
  hud.pause.onclick=pause
  hud.skip.onclick=()=>run.go(true)
  hud.showResults.onclick=()=>run.flyby(flyoutDuration)
  ui.querySelectorAll('[data-key]').forEach(btn=>{
    btn.onpointerdown=e=>{
      e.preventDefault();btn.setPointerCapture(e.pointerId)
      keys[btn.dataset.key]=true
    }
    btn.onlostpointercapture=()=>{if(btn.dataset.key!=='jump')keys[btn.dataset.key]=false}
  })
  updateHud()
}
function pause(){
  audio.state('pause',run.index)
  screen('pause',`<section><em>${names[run.index]}　/　${clock(run.time)}</em><h2>Paused</h2>
    <div class="actions"><button class="primary" id="resume">Resume ${arrows}</button><button id="retry">Restart</button></div>
    <div class="row secondary"><button id="guide">How to fly</button><button id="levels">Level select</button><button id="home">Main menu</button></div>
    </section>`)
  $('#resume').onclick=resume
}
function resume(){
  showRace()
  audio.state(run.phase,run.index)
  previousFrame=performance.now()
}

function results(){
  const {stats,index,crashes,time}=run
  const all=totals()
  const firstSweep=all.courses===20&&!result.previous.time
  const ending=index===19||firstSweep
  const next=index===19?names.findIndex((_,i)=>!personal(i).time):index+1
  const bestTime=personal(index).time
  audio.state('finish',index)
  screen('results',`
    <section class="resultPanel">
      <em>${pad(index+1)}　 /　 ${names[index]} ${result.pb&&result.previous.time?'　 •　 New best':''}</em>
      <h2>${ending&&all.courses===20?'Tour complete':ending?'Jupiter cleared':'Course clear'}</h2>
      <div class="stats">
        <div><small>Time</small><b>${clock(time)}</b><small>Best　${clock(bestTime)}</small></div>
        <div><small>Score</small><b>${pointsText(stats.points)}</b><small>Best　${pointsText(personal(index).points)}</small></div>
      </div>
      <div class="awardRow">${result.badges.map(b=>`<span class="${b.earned?'lit':''}"><i>◆</i> ${b.name}</span>`).join('')}</div>
      <p class="summary">${stats.perfect} perfect　 /　 ${stats.slings} Slingshots　 /　 ${crashes} retries</p>
      ${ending?'<p class="tour">'+all.courses+' / 20 courses　 ·　 '+all.medals+' / 60 medals'+(all.courses===20?'　 ·　 '+clock(all.time)+' total best':'')+'</p>':''}
      ${result.unlocks.length?'<div class="rewards">'+result.unlocks.map(s=>'<button class="link" data-reward="'+finishes.indexOf(s)+'"><i style="--swatch:'+s.accent+'"></i> '+s.name+' unlocked　 •　 Equip ❯</button>').join('')+'</div>':''}
      ${result.saved?'':'<p class="tour">Records available for this session only</p>'}
      <div class="actions">
        <button id="next" class="primary">${next<0||firstSweep?'Tour overview':'Next level'} ${arrows}</button>
        <button id="retry">Race again</button>
      </div>
      <div class="secondary row"><button id="levels">Level select</button><button id="home">Main menu</button></div>
    </section>`,'results')
  $('#next').onclick=next<0||firstSweep?levels:()=>start(next)
  const rewards=ui.querySelectorAll('[data-reward]')
  for(const btn of rewards)btn.onclick=()=>{
    options.livery=Number(btn.dataset.reward)
    saveOptions()
    for(const el of rewards){
      const i=Number(el.dataset.reward),s=finishes[i]
      el.innerHTML='<i style="--swatch:'+s.accent+'"></i> '+s.name+(i===options.livery?' equipped':'　 •　 Equip ❯')
    }
    audio.cue('ui')
  }
}
function feedbackText(text,life=.86){
  feedback=text;feedbackTime=life
}
function onRace(kind,value,r){
  const {p,index}=r
  sceneCue(kind,value,p,index)
  switch(kind){
    case 'victory':
      result=record(r)
      audio.state('victory',index)
      audio.cue('finish',index===19||totals().courses===20)
      hud.finishTag.textContent=result.pb&&result.previous.time?'Personal best':'Finish'
      hud.finalTime.textContent=clock(r.time)
      break
    case 'finish': results();break
    case 'go':audio.state('run',index);audio.cue('go');break
    case 'launch':
      if(value)feedbackText('Perfect launch　+1 cell',1.25)
      audio.cue(kind,value);break
    case 'score':
      if(p.chain)audio.cue('perfect',p.chain)
      feedbackText((p.chain?'Perfect ×'+p.chain:'Landed')+'　+'+value)
      break
    case 'ring':audio.cue(kind);feedbackText('Ring　+250');break
    case 'sling':audio.cue(kind);feedbackText('Slingshot');break
    case 'scrape':audio.cue(kind,value);feedbackText('Wing scrape');break
    case 'gate':
      if(value.kind!=='finish')audio.cue('gate',value.kind)
      if(value.kind==='save'){
        const diff=r.time-best.splits[r.sectorTimes.length-1]
        split='Sector '+(r.sectorTimes.length+1)+(Number.isFinite(diff)?'　'+(diff>0?'+':'')+diff.toFixed(2)+' s':'　 /　 Saved')
        splitTime=1.24
      }
      break
    case 'crash':
      audio.state('crash',index);audio.cue(kind,value)
      hud.alert.innerHTML='<b>'+crashNames[value]+'</b><small>Retrying sector '+(1+p.save/1200)+'</small>'
      break
    case 'respawn':
      feedbackTime=splitTime=0;warningGate=-1
      audio.state('run',index);audio.cue(kind)
      break
    case 'count':case 'jump':case 'touchdown':case 'boost':case 'ready':case 'fountain':case 'salute':
      audio.cue(kind,value);break
  }
}
function write(el,text){
  if(el.textContent!==text)el.textContent=text
}

function updateHud(){
  const {p,track,phase,index,stats}=run
  if(ui.dataset.phase!==phase)ui.dataset.phase=phase
  if(phase==='grid'){
    write(hud.count,String(run.count))
    hud.gridInfo.style.setProperty('--fade',Math.min(1,run.grid*2.8))
    for(const [i,lamp] of hud.gridInfo.querySelectorAll('i').entries())lamp.classList.toggle('on',i<4-run.count)
    return
  }
  if(phase!=='run')return
  write(hud.timer,clock(run.time))
  write(hud.speed,String(kmh(p.v)))
  write(hud.points,pointsText(stats.points)+' pts')
  write(hud.landing,feedbackTime>0?feedback:'')
  write(hud.split,splitTime>0?split:'')
  hud.power.style.transform='scaleX('+Math.min(1,p.v/62)+')'
  hud.fill.style.transform='scaleX('+p.d/length+')'
  write(hud.distance,Math.ceil(length-p.d).toLocaleString('en-GB')+' m left')
  const charged=p.charge===3
  const active=canSling(p,track)
  for(let i=0;i<3;i++)hud.drive.firstElementChild.children[i].classList.toggle('on',i<p.charge)
  hud.drive.classList.toggle('armed',charged)
  write(hud.charge,p.sling?'Slingshot':active?'Tap jump now':charged?'Jump again in air':'Slingshot')
  const {gap,slow,now,available}=approach(p,track)
  const a=track[Math.floor(p.d/120)],z=p.d%120
  const hazard=z>99&&track[Math.floor(p.d/120)+1]||a
  const gate=a.limit&&z<82
  if(gate&&overspeed(p.v,a.limit)&&warningGate!==p.save){
    audio.cue('warning');warningGate=p.save
  }
  write(hud.limit,gate?kmh(a.limit)+' max　/　'+Math.ceil(82-z)+' m':'')
  hud.limit.classList.toggle('fast',!!gate&&overspeed(p.v,a.limit))
  hud.distance.parentElement.classList.toggle('passing',a.gates.some(g=>g.d-p.d<16&&p.d<g.d+1))
  const alert=hazard.wind?'Crosswind '+(hazard.wind>0?'→':'←')+'　·　 Countersteer':
    hazard.ice?'Ice　·　 Release steering early':
    hazard.exit!=null?'Offset landing '+(hazard.exit>hazard.route?'→':'←'):''
  write(hud.hazard,alert)
  const go=run.launchWindow>0||run.time<.58&&run.time>0
  const warning=go?'Go':gate?(overspeed(p.v,a.limit)?'Brake':''):
    available&&gap<78?slow?'Accelerate':now?'Jump':Math.ceil(gap)+' m to gap':
    p.boost?'Boost':''
  write(hud.warning,warning)
  const target=!gate&&available&&gap<78&&track.jumps.find(j=>j.lip>p.d)
  const direction=target&&Math.abs(target.x-p.x)>2?(target.x>p.x?'right':'left'):''
  if(hud.warning.dataset.dir!==direction)hud.warning.dataset.dir=direction
  hud.warning.classList.toggle('urgent',['Jump','Brake','Go'].includes(warning))
  hud.warning.classList.toggle('brake',warning==='Brake')
  let hint=''
  if(run.awaitingStart&&!go||p.v<1&&p.grounded)hint=coarse?'Hold ↑ to launch':'Hold ↑ or W to launch'
  else if(p.d<63&&index<2)hint=coarse?'Jump at the white stripes':'Space to jump at the white stripes'
  else if(p.d<178&&!p.charge)hint='Steer through the gold ring'
  else if(p.d<365&&!charged&&!stats.slings&&index<2)hint='Centre landings charge Slingshot'
  else if(charged&&!stats.slings&&index<2)hint='Slingshot ready'
  write(hud.instruction,hint)
}

const controls={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump'}
window.onkeydown=e=>{
  if(settings.open)return
  if(view==='hangar'&&['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault()
    angle+=e.code==='ArrowRight'?.12:-.12
    return
  }
  if(view==='race'&&controls[e.code])e.preventDefault()
  if(e.repeat)return
  if(e.code==='Escape'){
    if(view==='race'&&['grid','run'].includes(run.phase))pause()
    else if(view==='pause')resume()
    else if(view==='guide')$('#return').click()
    else if(view==='levels'||view==='results'||view==='hangar')home()
  }else if(view==='race'&&run.phase==='victory'&&['Enter','Space'].includes(e.code)){
    run.flyby(flyoutDuration)
  }else if(view==='race'&&e.code==='Enter'&&run.phase==='grid'){
    run.go(true)
  }else if(view==='race'&&controls[e.code]){
    held.add(e.code)
    keys[controls[e.code]]=true
  }else if(e.code==='Enter'&&document.activeElement===document.body){
    ui.querySelector('.primary')?.click()
  }
}
window.onkeyup=e=>{
  held.delete(e.code)
  const key=controls[e.code]
  if(key&&key!=='jump')keys[key]=[...held].some(code=>controls[code]===key)
}
function loseFocus(){
  keys={};held.clear()
  if(view==='race'&&['grid','run'].includes(run.phase))pause()
}
window.onblur=loseFocus
document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus()})

function frame(now){
  const dt=Math.min(.15,Math.max(0,(now-previousFrame)/1000))
  previousFrame=now
  if(view==='race'){
    feedbackTime-=dt;splitTime-=dt
    run.advance(dt,keys)
    if(view==='race'){
      updateHud()
      audio.motion(run.p,keys,sceneTime)
    }
  }
  const game=view==='race'
  const showroom=view==='hangar'
  const menu=view==='home'||view==='levels'||view==='guide'||showroom
  const paused=view==='pause'
  if(!paused)sceneTime+=dt
  if(game||showroom||now-lastPaint>1000/(view==='home'||view==='results'?36:8)||lastPaint===-1){
    lastPaint=now
    const state=menu?demo:run
    render(state.p,state.track,menu,menu?10:run.index,sceneTime,{
      count:state.count,grid:(state.grid||0)/gridDuration,brake:keys.down&&state.p.v>0,
      livery:showroom?paintIndex:options.livery,orbit:showroom?angle:null,
      crash:state.phase==='crash'?1-state.delay/retryDelay:0,reason:state.cause,
      victory:(state.flyout||0)/flyoutDuration,reduced:options.reduced,
      guidance:options.guidance&&state.phase==='run'?keys:null,
      ghost:options.ghost&&state.phase==='run'?sampleReplay(ghost,state.time):null
    })
  }
  requestAnimationFrame(frame)
}
home()
requestAnimationFrame(frame)

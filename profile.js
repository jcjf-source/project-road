import {names} from './course.js'
import {resultBadges} from './race.js'
import {finishes,earned,newlyEarned} from './finishes.js'

function read(key,empty){
  try { return JSON.parse(localStorage.getItem(key))??empty }
  catch { return empty }
}
function save(key,data){
  try { localStorage.setItem(key,JSON.stringify(data));return true }
  catch { return false }
}

const times=read('roadTimes',{})
const points=read('roadPoints',{})
const medals=read('roadMedals',{})
const splits=read('roadSplits',{})
const rivalKey=i=>'roadReplay.'+i
export const options={
  mute:false,fx:.82,music:.68,ghost:true,guidance:true,livery:0,
  reduced:!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  ...read('roadOptions',{})
}
export const saveOptions=()=>save('roadOptions',options)
export const personal=i=>({
  time:times[i],points:points[i]||0,medals:medals[i]||[!!times[i],false,false],
  splits:splits[i]||[]
})
export function totals(){
  return names.reduce((all,name,i)=>{
    const best=personal(i)
    if(best.time){
      all.courses++
      all.time+=best.time
    }
    all.medals+=best.medals.filter(Boolean).length
    return all
  },{time:0,courses:0,medals:0})
}
export function readRival(i){
  const data=read(rivalKey(i),null)
  return Array.isArray(data)&&data.length%4===0?data:null
}
if(!Number.isInteger(options.livery)||!finishes[options.livery]||!earned(finishes[options.livery],totals())){
  options.livery=0
}
export function record(race){
  const before=totals()
  const i=race.index, previous=personal(i)
  const badges=resultBadges(race.stats,race.track.rings.length)
  const pb=!previous.time||race.time<previous.time
  const high=race.stats.points>previous.points
  if(pb){
    times[i]=race.time
    splits[i]=race.sectorTimes
  }
  points[i]=Math.max(previous.points,race.stats.points)
  medals[i]=badges.map((badge,k)=>badge.earned||previous.medals[k])
  const saved=[
    save('roadTimes',times),save('roadPoints',points),
    save('roadMedals',medals),save('roadSplits',splits)
  ].every(Boolean)
  // Never replace a faster clean trace with a slower race. Long runs keep
  // their score and medals even when no replay fits in the recording window.
  if(pb)save(rivalKey(i),race.time<360?race.replay:null)
  return {badges,previous,pb,high,saved,unlocks:newlyEarned(before,totals())}
}

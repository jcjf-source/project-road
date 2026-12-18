import {nextGap,targetLane,canSling,approach} from './course.js'

// Test driver. One rising edge per jump, just like the keyboard. Keep it
// separate from the game bundle so the game never takes over steering.
export function testPilot({sling=false,margin=3,steer=true,jump=true,brake=true,reaction}={}){
  let last=-100,delay=null
  return (p,track)=>{
    const a=track[Math.floor(p.d/120)]
    const airTarget=track.jumps[p.jumpId]
    const x=airTarget&&airTarget.lip-p.d<=22?airTarget.x:targetLane(a,p.d)*4
    const slow=brake&&a.limit&&p.d%120>49&&p.d%120<83
    let takeoff=false
    if(jump&&p.d-last>33){
      if(reaction==null)takeoff=nextGap(track,p.d)[0]<margin
      else{
        if(delay==null&&approach(p,track).now)delay=Math.round(120*reaction)
        if(delay!=null&&delay--<=0)takeoff=true
      }
    }
    if(takeoff){last=p.d;delay=null}
    const tapAgain=sling&&p.d-last>11&&p.d-last<23&&!!canSling(p,track)
    return {
      up:!slow, down:slow&&p.v>a.limit-1,
      left:steer&&p.x+p.vx*.055>x+.13,
      right:steer&&p.x+p.vx*.055<x-.13,
      jump:takeoff||tapAgain
    }
  }
}

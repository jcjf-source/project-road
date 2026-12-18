import * as T from 'three'
import {effects, rival} from './effects'
import {wake} from './wake'
import {landingGuide} from './guidance'
import {courseGates} from './gates'
import {craft} from './craft'
import {highway} from './road'
import {themes} from './themes'
const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
document.body.prepend(renderer.domElement)
renderer.shadowMap.enabled=true
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=.78
renderer.shadowMap.type=T.PCFSoftShadowMap
const world=new T.Scene(),camera=new T.PerspectiveCamera(59,1,.1,600)

world.environmentIntensity=.85
const sun=new T.DirectionalLight(0xffdaab,3.1)
sun.position.set(18,22,-28)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,far:120})
sun.shadow.normalBias=.025
world.add(sun.target,sun,new T.HemisphereLight(0xb0daff,0x463c66,1.35))

const metal=(color,metalness=.65,roughness=.32)=>new T.MeshStandardMaterial({color,metalness,roughness})
const dummy=new T.Object3D()
let c=document.createElement('canvas');c.width=c.height=128
let ctx=c.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64)
grad.addColorStop(0,'white');grad.addColorStop(.18,'#ffffff99');grad.addColorStop(1,'#ffffff00')
ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)

const flare=new T.CanvasTexture(c)
const fx=effects(world,flare),updateRival=rival(world)
fx.cue('reset',null,{x:0,y:0,d:0},themes[0])
export function sceneCue(kind,value,p,n){fx.cue(kind,value,p,themes[n])}
const updateWake=wake(world,flare),updateGates=courseGates(world)
const updateGuide=landingGuide(world)
const updateCraft=craft(world,flare),updateTrack=highway(world)
const rock=new T.IcosahedronGeometry(1,3)
const pos=rock.attributes.position
for(let i=0;i<pos.count;i++){
 const v=new T.Vector3().fromBufferAttribute(pos,i)
 v.multiplyScalar(1+.12*Math.sin(v.x*7+v.y*4)*Math.cos(v.z*8)+.045*Math.sin(v.y*36+v.z*17))
 pos.setXYZ(i,v.x,v.y,v.z)
}
rock.computeVertexNormals()
const debris=new T.InstancedMesh(rock,metal(0x837e78,.16,.92),260)
world.add(debris)
for(let i=0;i<debris.count;i++){
 let r=Math.random()**4*5+.08
 dummy.position.set((i%2?1:-1)*(64+Math.random()*105),Math.random()*60-40,-Math.random()*500)
 dummy.scale.set(r,r*.63,r*.86);dummy.rotation.set(i,i*2,0);dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix)
}
// Particles in the slipstream lengthen during acceleration.
const streaks=new T.BufferGeometry()
const particles=new Float32Array(360*6)
for(let i=0;i<particles.length;i+=6){
 particles[i]=particles[i+3]=(Math.random()>.5?1:-1)*(5+Math.random()*32)
 particles[i+1]=particles[i+4]=Math.random()*29-10
 particles[i+2]=particles[i+5]=Math.random()*88-78
}
streaks.setAttribute('position',new T.BufferAttribute(particles,3))
const wind=new T.LineSegments(streaks,new T.ShaderMaterial({
 transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 uniforms:{travel:{value:0},speed:{value:0},tint:{value:new T.Color()}},
 vertexShader:`uniform float travel,speed;varying float alpha;
 void main(){
   vec3 p=position;
   p.z=mod(p.z+travel,88.)-78.;
   float tip=float(gl_VertexID%2);
   p.z+=tip*speed*speed*1.7;
   alpha=speed*(.11+tip*.45)*smoothstep(-68.,-16.,p.z);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`varying float alpha;uniform vec3 tint;
 void main(){gl_FragColor=vec4(tint,alpha);}`
}))
wind.frustumCulled=false;world.add(wind)

const sky=document.querySelector('#sky')
const loader=new T.TextureLoader()
import {cloudLayer} from './clouds'
const atmosphere=cloudLayer(renderer,world)
const rim=new T.DirectionalLight(0x8ad6ff,1.25)
rim.position.set(-15,6,7);world.add(rim)
const flash=new T.PointLight(0xb794ff,0,145)
world.add(flash)
const drops=new Float32Array(1450*6)
for(let i=0;i<drops.length;i+=6){
 drops[i]=drops[i+3]=Math.random()*66-33
 drops[i+1]=drops[i+4]=Math.random()*30
 drops[i+2]=drops[i+5]=-Math.random()*68
}
const rainGeometry=new T.BufferGeometry()
rainGeometry.setAttribute('position',new T.BufferAttribute(drops,3))
const rain=new T.LineSegments(rainGeometry,new T.ShaderMaterial({
 transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 uniforms:{clock:{value:0},travel:{value:0},strength:{value:0}},
 vertexShader:`uniform float clock,travel;varying float sheen;
 void main(){
   vec3 p=position;
   p.y=mod(p.y-clock*26.,30.)-7.;
   p.z=mod(p.z+travel,68.)-60.;
   float tip=float(gl_VertexID%2);
   p+=tip*vec3(.18,-.92,.2);
   sheen=(.03+tip*.29)*smoothstep(-48.,-5.,p.z);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`uniform float strength;varying float sheen;
 void main(){gl_FragColor=vec4(.58,.79,1.,sheen*strength);}`
}))
rain.frustumCulled=false;world.add(rain)
let active,env
function climate(t,d,time,dx,menu){
 if(active!==t){
   active=t
   sky.style.backgroundImage='url('+import.meta.env.BASE_URL+t.sky+'.png)'
   sky.style.filter='hue-rotate('+t.hue+'deg)'
   env?.dispose()
   env=loader.load(import.meta.env.BASE_URL+t.sky+'.png')
   env.mapping=T.EquirectangularReflectionMapping
   env.colorSpace=T.SRGBColorSpace;world.environment=env
   world.fog=new T.FogExp2(t.fog,t.density)
   sun.color.set(t.sun);rim.color.set(t.neon)
   wind.material.uniforms.tint.value.set(t.neon).lerp(new T.Color(0xffffff),.52)
   debris.visible=t.id>=5&&t.id<15
   debris.material.color.set(t.arch==='shard'?0xa9dbff:0x928374)

 }
 const storm=t.id===3||t.id===18||t.id===19
 const pulse=storm?Math.pow(Math.max(0,Math.cos(time*1.17+.48*Math.sin(time*.48))),52)*.72:0
 flash.position.set(Math.sin(time)*18,14,-22);flash.intensity=pulse*6400
 const shadow=t.cloud*(.5+.5*Math.cos(d*.028+t.id))
 sun.intensity=(t.id===3||t.id===7||t.id===18?1.4:3.25)*(1-.58*shadow)

 world.environmentRotation.y=1.45
 world.fog.density=t.density*(1+shadow*.26)
 rain.visible=t.id===3||t.id===18
 if(rain.visible){
   const cell=.5+.5*Math.sin(d*.013)
   world.fog.density*=.76+.61*cell
   world.fog.color.set(t.fog).lerp(new T.Color(0xc4dcff),pulse*.68)
   rain.material.uniforms.clock.value=time
   rain.material.uniforms.travel.value=d
   rain.material.uniforms.strength.value=.51+cell*.56+pulse
 }
 atmosphere(t,time,pulse)
}
// Follow the pilot with a damped horizontal and vertical response. Reset the
// chase rig on launch or respawn so it never pans across a checkpoint jump.
const chase={pilot:null,last:0,x:0,height:0,bank:0,speed:0}
export function render(p,track,menu,n,time,presentation={}){
 let w=innerWidth,h=innerHeight
 if(renderer.domElement.clientWidth!==w||renderer.domElement.clientHeight!==h){
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.55));renderer.setSize(w,h)
 }
 const {grid=0,victory=0,crash=0,reason,reduced=false,ghost}=presentation
 const d=menu?24:p.d,t=themes[menu?10:n]
 const show=reduced?0:1
 const swing=menu?show*Math.sin(time*.23):0
 const intro=T.MathUtils.smootherstep(grid,.07,1)
 const hero=T.MathUtils.smootherstep(victory,.09,.96)
 const view={...presentation,menu}
 updateTrack(track,t,d,time,p,view)
 updateGates(p,track,t,time,view)
 updateGuide(p,track,t,presentation.guidance)
 const dx=(t.x(d+1)-t.x(d-1))/2,dy=(t.y(d+1)-t.y(d-1))/2
 climate(t,d,time,dx,menu)
 const reset=menu||chase.pilot!==p||time-chase.last>.4
 const dt=Math.max(0,time-chase.last)
 chase.last=time;chase.pilot=menu?null:p
 const follow=(key,target,rate)=>{
   chase[key]=reset?target:T.MathUtils.damp(chase[key],target,rate,dt)
 }
 const curve=(t.x(d+12)+t.x(d-12)-2*t.x(d))/144
 follow('x',p.x,5.4)
 follow('height',Math.max(-1,p.y),9)
 follow('speed',p.v,5)
 follow('bank',T.MathUtils.clamp(-curve*p.v*p.v*.009,-.23,.23),6)
 follow('surge',p.sling?1:p.boost?.26:0,10)
 const ship=updateCraft(p,menu,time,presentation)
 const explode=crash&&reason!=='fall'
 ship.visible=!explode||crash<.095
 updateRival(ghost,p,t)
 const origin=new T.Vector3(t.x(d),t.y(d),-d)
 ship.position.add(origin)
 if(!menu){
   ship.rotation.y-=Math.atan(dx)
   ship.rotation.x+=Math.atan(dy)+.006*Math.sin(time*4)
   ship.rotation.z+=chase.bank-.074*hero+.02*hero*Math.sin(time*1.6)
   ship.position.y+=.043*Math.sin(time*4)
   if(explode)ship.position.z+=crash*5
 }
 sun.target.position.copy(origin)
 sun.position.copy(origin).add(new T.Vector3(14,19,-25))
 flash.position.add(origin)
 rain.position.copy(origin)
 wind.position.copy(origin)
 updateWake(p,ship,track,menu,dx,dy,dt)
 wind.visible=!menu&&!crash&&victory<.86
 wind.material.uniforms.travel.value=d
 wind.material.uniforms.speed.value=p.v/67
 if(debris.visible){
   for(let i=0;i<debris.count;i++){
     debris.getMatrixAt(i,dummy.matrix)
     let z=dummy.matrix.elements[14]
     const newZ=z-500*Math.ceil((z+d-12)/500)
     dummy.matrix.elements[14]=newZ

     debris.setMatrixAt(i,dummy.matrix)
   }
   debris.instanceMatrix.needsUpdate=true
   debris.frustumCulled=false
 }

 camera.aspect=w/h
 const portrait=T.MathUtils.smoothstep(1-camera.aspect,.05,.58)
 camera.fov=menu?43:57+portrait*5*(1-hero)+show*(Math.min(4,Math.max(0,chase.speed-52)*.29)+chase.surge*6.5)-hero*13-intro*11
 camera.clearViewOffset()
 if(menu){
   const pos=w/h
   const orbit=presentation.orbit
   if(orbit!=null)camera.position.set(Math.sin(orbit)*7.9,5.64,Math.cos(orbit)*7.9)
   else camera.position.set(6.95+.54*swing,3.68+.37*show*Math.cos(time*.29),6.14-.72*swing)
   camera.position.multiplyScalar(Math.max(1,(orbit!=null?1.03:.89)/pos)).add(origin)
   camera.lookAt(origin.x,origin.y+1.34,-d-.28)
   camera.setViewOffset(w,h,-w*(pos>1.1?.198:0),-h*(pos>1.1?.093:.17),w,h)
 }else{
   // A fixed vanishing point lets the player bank across the horizon.
   const back=9.4+portrait*2.45+.012*chase.speed+show*chase.surge*.65
   const offset=Math.min(camera.aspect*3,4.5-3.63*portrait)
   const error=T.MathUtils.clamp(p.x-chase.x*.59,-offset,offset)
   const x=origin.x+p.x-error
   const climb=13*T.MathUtils.smoothstep(victory,.17,1)
   const y=origin.y+5.85+portrait*.51+chase.height*.54+climb*.46
   camera.position.set(x,y,back-d)
   camera.lookAt(x,y-7.3,-d-18)
   if(grid>0||victory>0){
     const end=victory>0
     const blend=end?hero:intro
     const aspect=w/h
     const anchor=ship.position
     const aim=new T.Vector3(x,y-7.3,-d-18)
     // The vanishing point is far beyond the ship. Bring the initial focus
     // onto the subject's plane before blending, to keep both wingtips framed.
     const range=camera.position.distanceTo(anchor)
     aim.sub(camera.position).setLength(range).add(camera.position)
     const side=end?(-6.95-.32*show*Math.sin(time*.51)):6.67
     const pose=new T.Vector3(side,2.41,end?6.25:4.48)
       .multiplyScalar(Math.max(1,(end?.91:1)/aspect))
     const radius=T.MathUtils.lerp(range,pose.length(),blend)+Math.sin(blend*Math.PI)*.62
     camera.position.sub(anchor).lerp(pose,blend).setLength(radius).add(anchor)
     const target=anchor.clone()
     target.z-=.4
     aim.lerp(target,blend)
     camera.lookAt(aim)
     camera.setViewOffset(w,h,aspect>1.1?-w*.207*blend:0,-h*(aspect>1.1?.02:.19)*blend,w,h)
   }
 }


 fx.update(Math.min(.08,dt),time,camera,reduced)
 camera.updateProjectionMatrix()
 renderer.render(world,camera)
 return ship.position.clone().project(camera)
}



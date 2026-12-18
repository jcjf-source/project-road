import {exhaustPorts} from './craft'
import * as T from 'three'
import {surface} from './course'

// Keep exhaust samples in world coordinates. Each ribbon fades over 160 ms.
export function wake(world,flare){
 const shadow=new T.Mesh(new T.PlaneGeometry(5.7,7.4),new T.MeshBasicMaterial({
   map:flare,color:0x010511,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
 }))
 world.add(shadow)
 const ribbons=[-1,1].map(side=>{
   const geometry=new T.PlaneGeometry(1,1,1,19)
   geometry.attributes.position.setUsage(T.DynamicDrawUsage)
   const material=new T.ShaderMaterial({
     side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
     uniforms:{power:{value:0},boost:{value:0}},
     vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
     fragmentShader:`varying vec2 st;uniform float power,boost;
     void main(){
       float r=abs(st.x*2.-1.);
       vec3 tint=mix(vec3(.02,.45,1.),vec3(.65,.08,1.),boost);
       float core=exp(-r*r*50.);
       gl_FragColor=vec4(tint+core*.7,(core*.65+.44*exp(-r*r*4.))*st.y*st.y*power);
     }`
   })
   const mesh=new T.Mesh(geometry,material)
   mesh.frustumCulled=false;world.add(mesh)
   return {mesh,side,samples:[]}
 })
 let prev,travel=0,age=0
 return (p,ship,track,menu,dx,dy,dt)=>{
   const reset=prev!==p||menu||dt>.25||p.d<travel
   const moving=!reset&&p.d>travel
   prev=menu?null:p;travel=p.d
   if(moving)age+=dt
   const section=track[Math.floor(p.d/120)]
   const tile=section&&surface(section,p.d)[Math.floor((p.x+14)/4)]
   shadow.visible=!menu&&p.y>=0&&!!tile&&tile!=='void'&&tile!=='wall'
   shadow.position.copy(ship.position)
   shadow.position.y-=p.y+1.04
   shadow.rotation.set(-Math.PI/2+Math.atan(dy),-Math.atan(dx),0,'YXZ')
   shadow.material.opacity=.83/(1+p.y*.84)
   shadow.scale.setScalar(1+p.y*.11)
   ship.updateMatrixWorld()
   for(const {mesh,side,samples} of ribbons){
     if(reset||p.v<4)samples.length=0
     if((moving||reset)&&p.v>=4){
       const nozzle=new T.Vector3(side*exhaustPorts[0],exhaustPorts[1],exhaustPorts[2]).applyMatrix4(ship.matrixWorld)
       samples.unshift({nozzle,age})
       while(samples.length>20||age-samples.at(-1).age>.16)samples.pop()
     }
     mesh.visible=!menu&&samples.length>1
     if(!mesh.visible)continue
     const attr=mesh.geometry.attributes.position
     for(let j=0;j<20;j++){
       const f=j/19*(samples.length-1)
       const pos=samples[Math.floor(f)].nozzle.clone().lerp(samples[Math.ceil(f)].nozzle,f%1)
       const width=(.43+.014*j)*(p.boost||p.sling?1.45:1)
       attr.setXYZ(j*2,pos.x-width,pos.y,pos.z)
       attr.setXYZ(j*2+1,pos.x+width,pos.y,pos.z)
     }
     attr.needsUpdate=true
     mesh.material.uniforms.power.value=p.v/52
     mesh.material.uniforms.boost.value=+!!(p.boost||p.sling)
   }
 }
}

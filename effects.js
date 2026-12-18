import * as T from 'three'
import {length} from './course.js'

// Event particles are emitted once in course coordinates. They do not turn
// with the camera or drift along with the ship.
export function effects(world,flare){
  const capacity=1080
  const positions=new Float32Array(3*capacity)
  const velocities=new Float32Array(3*capacity)
  const colors=new Float32Array(3*capacity)
  const age=new Float32Array(capacity)
  const life=new Float32Array(capacity)
  const size=new Float32Array(capacity)
  const gravity=new Float32Array(capacity)
  const opacity=new Float32Array(capacity)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  geometry.setAttribute('scale',new T.BufferAttribute(size,1))
  geometry.setAttribute('alpha',new T.BufferAttribute(opacity,1))
  const sparks=new T.Points(geometry,new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{screen:{value:600}},
    vertexShader:`attribute float alpha,scale;uniform float screen;varying vec4 tint;
      void main(){
        tint=vec4(color,alpha);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(scale*screen/max(.1,-mv.z),1.,80.);
      }`,
    fragmentShader:`varying vec4 tint;
      void main(){
        float v=length(gl_PointCoord-.5)*2.;
        float a=max(0.,1.-v);
        gl_FragColor=vec4(tint.rgb+pow(a,10.),(a*a+pow(a,7.)*3.)*tint.a);
      }`
  }))
  sparks.frustumCulled=false;world.add(sparks)
  const lamp=new T.PointLight(0xff7733,0,19)
  const flash=new T.Sprite(new T.SpriteMaterial({
    map:flare,depthWrite:false,blending:T.AdditiveBlending,transparent:true,toneMapped:false
  }))
  world.add(lamp,flash)
  let index=0,impact=0
  const tone=new T.Color()
  function spray(count,color,loc,radius,energy,duration,pull,arc=false,fountain=0){
    for(let i=0;i<count;i++){
      const j=index++%capacity,k=j*3,a=Math.random()*Math.PI*2
      const x=Math.cos(a),y=Math.sin(a),vel=energy*(.25+Math.random())
      positions[k]=loc.x+radius*x;positions[k+1]=loc.y+(arc?radius*y:0)
      positions[k+2]=loc.z+(arc?0:radius*y)
      velocities[k]=vel*x
      velocities[k+1]=arc?vel*y:vel*(Math.random()*.94+.06)
      velocities[k+2]=arc?vel*(Math.random()-.75):vel*y
      if(fountain){
        velocities[k]=vel*(x*.39-fountain*.51)
        velocities[k+1]=vel+5
        velocities[k+2]=vel*y*.26
      }
      tone.set(Math.random()<.23?0xffffff:color).toArray(colors,k)
      age[j]=0;life[j]=duration*(.42+.58*Math.random())
      size[j]=.11+.34*Math.random();gravity[j]=pull
    }
  }
  function burst(color,loc,force){
    lamp.color.set(color);lamp.position.copy(loc);lamp.position.z+=.7
    lamp.intensity=force
    flash.position.copy(lamp.position)
    flash.material.color.set(color)
    flash.material.opacity=Math.min(.94,force/270)
    flash.scale.setScalar(force>180?10:5)
  }
  function cue(kind,value,p,t){
    const loc=new T.Vector3(t.x(p.d)+p.x,t.y(p.d)+p.y+1,-p.d)
    switch(kind){
      case 'reset':
        age.fill(0);life.fill(0);opacity.fill(0);impact=0
        flash.material.opacity=0;lamp.intensity=0
        break
      case 'launch':
        loc.z+=2.24
        for(const side of [-1,1]){
          const jet=loc.clone()
          jet.x+=.79*side
          spray(54,value?0xffbf22:0x70ebff,jet,.24,5,.42,17,true)
        }
        burst(value?0xffb921:0x45baff,loc,140)
        break
      case 'ring':
        loc.set(t.x(value.d)+value.x,t.y(value.d)+value.y,-value.d)
        spray(85,0xffae12,loc,value.r,7,.57,3,true)
        burst(0xffc626,loc,83)
        break
      case 'sling':
        spray(140,0xad6fff,loc,1.3,13,.65,0,true)
        burst(0xb451ff,loc,150)
        break
      case 'touchdown':
        loc.y-=.79
        spray(29,0x58edff,loc,.84,4,.28,16)
        burst(0x41dfff,loc,26)
        break
      case 'scrape':
        loc.x+=value*1.4
        spray(48,0xffaa44,loc,.08,9,.43,26)
        burst(0xff7c15,loc,77)
        impact=.28
        break
      case 'gate':
        if(value.kind==='save'){
          spray(78,0x33ffd9,loc,2.4,17,.6,12,true)
          burst(0x4bfce2,loc,91)
        }
        break
      case 'crash':
        if(value==='fall')break
        loc.z-=1.4
        spray(210,0xff6016,loc,.23,17,.88,19)
        spray(87,0xffd727,loc,.4,12,.58,28,true)
        burst(0xff761e,loc,570)
        impact=1
        break
      case 'victory':
        for(const side of [-1,1]){
          const corner=loc.clone().set(t.x(p.d)+side*8.4,t.y(p.d)+.3,-p.d-4)
          spray(182,0xffbc26,corner,.5,25,1.6,14)
        }
        burst(0xffce6e,loc,150)
        break
      case 'fountain':
        for(const side of [-1,1]){
          const d=length+value
          const base=new T.Vector3(t.x(d)+side*10.35,t.y(d)+.8,-d)
          spray(153,0xffbd21,base,.38,25,1.14,16,false,side)
        }
        break
      case 'salute':
        for(const side of [-1,1]){
          const point=loc.clone()
          point.x+=side*12+(value-1.25)*11
          point.y+=side*3+5
          point.z-=17
          spray(136,side>0?0xffbc33:0x82eaff,point,1,18,1.7,6,true)
        }
        break
    }
  }
  function update(dt,time,camera,reduced){
    let live=false
    for(let j=0;j<capacity;j++){
      if(age[j]>=life[j])continue
      live=true
      age[j]+=dt
      const k=3*j
      velocities[k+1]-=gravity[j]*dt
      for(let i=k;i<k+3;i++)positions[i]+=velocities[i]*dt
      opacity[j]=Math.max(0,1-age[j]/life[j])
    }
    sparks.visible=live
    if(live){
      sparks.material.uniforms.screen.value=innerHeight
      for(const attr of Object.values(geometry.attributes))attr.needsUpdate=true
    }
    flash.material.opacity*=Math.exp(-dt*10)
    flash.visible=flash.material.opacity>.008
    lamp.intensity*=Math.exp(-dt*9)
    if(!reduced&&impact>.005){
      camera.position.x+=Math.cos(time*79)*.21*impact
      camera.position.y+=Math.sin(time*92)*.13*impact
    }
    impact*=Math.exp(-dt*9)
  }
  return {cue,update}
}

// Use a stripped silhouette for the time-trial rival. Hide it whenever the
// best line would overlap the player or obstruct the immediate landing zone.
export function rival(world){
  const ghost=new T.Group()
  world.add(ghost)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,.14,-3.76, -.58,.17,-.88, -1.67,.14,1.58, -.73,.13,1.31,
    0,.1,2, .73,.13,1.31, 1.67,.14,1.58, .58,.17,-.88,
    0,.62,-.5, -.78,.17,2.41, .78,.17,2.41, -.78,1,1.27, .78,1,1.27
  ],3))
  geometry.setIndex([0,1,8,1,2,8,2,3,8,3,4,8,4,5,8,5,6,8,6,7,8,7,0,8,
    2,3,9,6,5,10,3,11,9,5,12,10])
  const smooth=new T.MeshBasicMaterial({color:0x7bdbff,transparent:true,side:T.DoubleSide,opacity:.17,depthWrite:false})
  const lines=new T.LineBasicMaterial({color:0xa7ebff,transparent:true,opacity:.64,depthWrite:false})
  ghost.add(new T.Mesh(geometry,smooth),new T.LineSegments(new T.EdgesGeometry(geometry),lines))
  return (sample,p,t)=>{
    const delta=sample?sample.d-p.d:0
    ghost.visible=!!sample&&delta>5&&delta<150
    if(!ghost.visible)return
    const strength=Math.min(1,(delta-5)/6,(150-delta)/50)
    smooth.opacity=.18*strength;lines.opacity=.68*strength
    ghost.position.set(t.x(sample.d)+sample.x,t.y(sample.d)+1.14+sample.y,-sample.d)
    ghost.rotation.z=sample.roll
    ghost.rotation.y=-Math.atan((t.x(sample.d+1)-t.x(sample.d-1))/2)
  }
}

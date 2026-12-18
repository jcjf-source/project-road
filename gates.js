import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { arch, overspeed } from './course.js'

const lit = color => new T.MeshBasicMaterial({color, toneMapped:false})
const paint = (color, metalness=.64, roughness=.31) =>
  new T.MeshStandardMaterial({color,metalness,roughness})
const graphite=paint(0x151d2d), silver=paint(0x8491a4), enamel=paint(0xe5e8ea,.41)
const orange=paint(0xe44611,.41), black=paint(0x070c16), ivory=lit(0xfafcff)

// Group repeated hard-surface details by finish. One draw call per material.
function assembly(parent){
  const parts=new Map()
  function add(g,m,x,y,z,roll=0){
    if(!parts.has(m)) parts.set(m,[])
    g.rotateZ(roll).translate(x,y,z)
    parts.get(m).push(g.index?g.toNonIndexed():g)
  }
  function box(m,x,y,z,w,h,d,roll=0,b=.0){
    const g=b?new RoundedBoxGeometry(w,h,d,2,b):new T.BoxGeometry(w,h,d)
    add(g,m,x,y,z,roll)
  }
  function finish(){
    for(const [m,list] of parts){
      const mesh=new T.Mesh(mergeGeometries(list),m)
      mesh.castShadow=mesh.receiveShadow=!!m.isMeshStandardMaterial
      parent.add(mesh)
    }
  }
  return {box,add,finish}
}

function panel(g){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=192
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#040910';ctx.fillRect(0,0,1024,192)
  for(let i=0;i<1024;i+=8){
    ctx.fillStyle='#132135'
    ctx.fillRect(i,0,2,192)
  }
  const color=g.kind==='finish'?'#ffb227':g.kind==='speed'?'#ff6926':'#54f9ea'
  ctx.fillStyle=color
  ctx.fillRect(5,3,1014,5);ctx.fillRect(5,184,1014,5)
  for(const side of [0,1]){
    ctx.save()
    if(side){ctx.translate(1024,0);ctx.scale(-1,1)}
    if(g.kind==='finish'){
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        ctx.fillStyle=(i+j)%2?'#fcfdff':'#151a26'
        ctx.fillRect(14+i*37,22+j*37,37,37)
      }
    }else{
      ctx.strokeStyle=color;ctx.lineWidth=19
      for(let i=0;i<3;i++){
        ctx.beginPath();ctx.moveTo(20+43*i,40);ctx.lineTo(54+43*i,96)
        ctx.lineTo(20+43*i,152);ctx.stroke()
      }
    }
    ctx.restore()
  }
  ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='italic 900 128px Orbitron, Arial Black, sans-serif'
  ctx.fillText(g.label,512,103,654)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return new T.MeshBasicMaterial({map,toneMapped:false})
}

function gantry(g){
  const frame=new T.Group()
  const {box,finish}=assembly(frame)
  const post=g.half+arch.pillar*.5
  const h=arch.ceiling
  const band=lit(0x40ffef)
  const end=g.kind==='finish'
  for(const s of [-1,1]){
    const x=post*s
    box(graphite,x,3.3,0,arch.pillar,12,arch.halfDepth*2,0,.13)
    box(silver,x,3.4,1.1,1.26,11.3,.23,0,.08)
    box(black,x,3.25,1.25,.97,10.35,.17)
    box(band,x-s*.24,3.58,1.35,.16,9.6,.1)
    box(band,x-s*.69,3.86,.18,.13,8.4,1.75)
    box(enamel,x+s*.92,3.9,-.18,.53,8.9,1.44,0,.12)
    for(const y of [-.25,2.7,5.65,8.6]){
      box(orange,x+s*.72,y,.06,.92,1.27,2.58,0,.1)
      box(graphite,x+s*.75,y,1.37,.65,.86,.09)
      for(let i=-1;i<=1;i++)box(end?ivory:silver,x+s*.75,y+i*.23,1.44,.52,.068,.07)
    }
    for(let j=0;j<19;j++)box(j%4?band:ivory,x+s*.21,j*.45-.34,1.36,.19,.29,.1)
    // Outer outriggers sit clear of the playable footprint.
    box(graphite,x+s*2,3.33,-.37,1.1,10.5,1.91,s*.22,.1)
    box(silver,x+s*2,3.33,.64,.57,10.35,.15,s*.22)
    box(band,x+s*2,3.33,.73,.13,9.6,.08,s*.22)
    box(silver,x,8.91,.15,2.51,1.45,3.1,0,.16)
    box(band,x,8.91,1.79,1.86,.34,.13)
    const gap=Math.max(.5,post-5.5)
    for(let i=0;i<Math.floor(gap/.68);i++)
      box(i%3===0?ivory:band,s*(5.68+i*.68),9.18,1.22,.34,.83,.12,s*.36)
  }
  box(graphite,0,h+.8,0,post*2,1.6,2.2,0,.18)
  box(band,0,h+.09,1.17,post*2,.16,.13)
  box(silver,0,h+1.6,.07,post*2,.14,1.9)
  box(black,0,h+1.04,.83,11.2,2.44,1.45,0,.18)
  box(silver,0,h+1.04,1.56,10.96,2.29,.11,0,.05)
  box(panel(g),0,h+1.04,1.63,10.74,2.03,.058)
  for(let i=-4;i<=4;i++){
    box(black,i*1.1,h-.12,.24,.92,.32,1.75,0,.05)
    box(ivory,i*1.1,h-.28,.29,.68,.08,1.46)
  }
  finish()
  const shutter=new T.Mesh(new T.PlaneGeometry(2*g.half,h),new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,
    uniforms:{clock:{value:0}},
    vertexShader:`varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock;varying vec2 st;
      void main(){
        float wire=pow(.5+.5*cos(st.y*119.38),18.);
        float scan=pow(.5+.5*sin(6.283*st.y-clock*5.),8.);
        float edge=pow(abs(st.x-.5)*2.,8.);
        gl_FragColor=vec4(1.,.075+wire*.13,.025,.11+wire*.47+scan*.16+edge*.4);
      }`
  }))
  shutter.position.y=h/2
  frame.add(shutter)
  const lamps=[]
  if(g.kind==='launch'){
    for(let i=-1;i<=1;i++){
      const m=lit(0x162235)
      const o=new T.Mesh(new T.CapsuleGeometry(.22,.95,6,12),m)
      o.rotation.z=Math.PI/2
      o.position.set(i*1.86,h-.47,1.57)
      frame.add(o);lamps.push(m)
    }
  }
  return {frame,update(p,time,presentation,g){
    const closed=g.kind==='speed'&&overspeed(p.v,g.limit)&&p.d<g.d
    const count=presentation.count
    const ready=g.kind==='launch'&&count>0
    band.color.setHex(end?0xffba28:closed?0xff3111:ready?0xff7724:0x33ffee)
    shutter.visible=closed
    shutter.material.uniforms.clock.value=time
    lamps.forEach((m,i)=>m.color.setHex(!ready?0x44ffb8:i<4-count?0xff6c19:0x18202b))
  }}
}

function goldRing(){
  const root=new T.Group(),rotor=new T.Group()
  root.add(rotor)
  const {add,finish}=assembly(rotor)
  const gold=lit(0xffac19),core=lit(0xfff7ce)
  const TAU=Math.PI*2
  add(new T.TorusGeometry(2.12,.057,8,80),core,0,0,0)
  for(let i=0;i<8;i++){
    add(new T.TorusGeometry(2.26,.112,8,14,TAU/8-.073),gold,0,0,0,i*TAU/8)
    add(new T.TorusGeometry(2.48,.033,6,8,.17),core,0,0,0,i*TAU/8+.22)
  }
  finish()
  const halo=new T.Mesh(new T.PlaneGeometry(6.6,6.6),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 st;void main(){
      float radius=length(st-.5)*6.6;
      float w=exp(-abs(radius-2.2)*3.9);
      gl_FragColor=vec4(1.,.45,.02,w*.83);
    }`
  }))
  root.add(halo)
  return {root,rotor}
}

// A pair of illuminated race flags on each mast marks the last stretch.
// The pole is fixed in the world. Only the free edge of the fabric ripples.
function finishFlags(world){
  const graphic=document.createElement('canvas')
  graphic.width=256;graphic.height=1024
  const ctx=graphic.getContext('2d')
  ctx.fillStyle='#ffb518';ctx.fillRect(0,0,256,1024)
  ctx.fillStyle='#0c1320';ctx.fillRect(12,0,236,984)
  for(let y=0;y<5;y++)for(let x=0;x<5;x++){
    if((x+y)%2===0){
      ctx.fillStyle='#f5faff'
      ctx.fillRect(12+x*47,32+y*47,47,47)
    }
  }
  ctx.save();ctx.translate(91,630);ctx.rotate(-Math.PI/2)
  ctx.font='italic 900 84px Arial'
  ctx.textAlign='center';ctx.fillStyle='#ffb718'
  ctx.fillText('FINISH',0,71,605)
  ctx.restore()
  for(let y=0;y<3;y++){
    ctx.fillStyle='#ffba26'
    ctx.beginPath();ctx.moveTo(37,904+y*26);ctx.lineTo(131,874+y*26);ctx.lineTo(226,904+y*26)
    ctx.lineTo(226,920+y*26);ctx.lineTo(131,890+y*26);ctx.lineTo(37,920+y*26);ctx.fill()
  }
  const map=new T.CanvasTexture(graphic)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const clock={value:0}
  const fabric=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.62,roughness:.61,side:T.DoubleSide})
  fabric.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        float time=clock*4.+instanceMatrix[3].z;
        float edge=(gl_InstanceID%2==0)?1.-uv.x:uv.x;
        transformed.z+=edge*(.32*sin(time+edge*5.+uv.y*9.)+.13*cos(time*1.31+uv.y*14.));
      `)
  }
  const group=new T.Group()
  const pole=new T.InstancedMesh(new T.BoxGeometry(),graphite,14)
  const strip=new T.InstancedMesh(new T.BoxGeometry(),lit(0xffbd31),14)
  const sleeve=new T.InstancedMesh(new T.BoxGeometry(),silver,14)
  const flag=new T.InstancedMesh(new T.PlaneGeometry(2.83,11.6,12,25),fabric,14)
  group.add(pole,strip,sleeve,flag)
  for(const mesh of group.children)mesh.frustumCulled=false
  world.add(group)
  const dummy=new T.Object3D()
  let theme
  function set(mesh,i,x,y,d,w,h,l,angle){
    dummy.position.set(theme.x(d)+x,theme.y(d)+y,-d)
    dummy.rotation.set(0,angle,0)
    dummy.scale.set(w,h,l);dummy.updateMatrix()
    mesh.setMatrixAt(i,dummy.matrix)
  }
  return (d,g,t,time)=>{
    group.visible=g&&g.d-d<280&&d-g.d<80
    if(!group.visible)return
    clock.value=time
    if(theme===t)return
    theme=t
    let i=0
    for(const off of [-68,-51,-34,-17,11,25,39])for(const side of [-1,1]){
      const z=g.d+off,x=side*11.94
      set(pole,i,x,1,z,.56,22,.81,0)
      set(strip,i,x,3.32,z-.42,.17,16.68,.036,0)
      set(sleeve,i,x,.21,z,.92,2.3,1.1,0)
      set(flag,i,x+side*1.46,5.73,z+.33,1,1,1,.27*side)
      i++
    }
    for(const mesh of group.children)mesh.instanceMatrix.needsUpdate=true
  }
}

// Reuse the closest fixtures. No geometry rebuild during the approach.
export function courseGates(world){
  const cache=new Map()
  const flags=finishFlags(world)
  const lights=[0,1].map(()=>{
    const light=new T.PointLight(0xffffff,0,18)
    world.add(light)
    return light
  })
  const rings=Array.from({length:5},goldRing)
  for(const ring of rings)world.add(ring.root)
  return (p,model,t,time,presentation)=>{
    flags(p.d,!presentation.menu&&model.gates.at(-1),t,time)
    for(const item of cache.values())item.frame.visible=false
    for(const light of lights)light.intensity=0
    let nearest=32
    if(!presentation.menu)for(const g of model.gates){
      if(g.d-p.d>360||p.d-g.d>48)continue
      const key=[g.kind,g.half,g.label].join('/')
      if(!cache.has(key)){
        const item=gantry(g)
        cache.set(key,item);world.add(item.frame)
      }
      const item=cache.get(key)
      item.frame.visible=true
      item.frame.position.set(t.x(g.d),t.y(g.d),-g.d)
      item.update(p,time,presentation,g)
      if(Math.abs(g.d-p.d)<nearest){
        nearest=Math.abs(g.d-p.d)
        let lamp=0
        const active=g.kind==='speed'&&overspeed(p.v,g.limit)
        for(const side of [-1,1]){
          const light=lights[lamp++]
          light.position.set(t.x(g.d)+side*(g.half-.8),t.y(g.d)+2.6,-g.d+1)
          light.color.setHex(active?0xff2811:g.kind==='finish'?0xff9d14:0x25dfff)
          light.intensity=36
        }
      }
    }
    let index=0
    for(const ring of model.rings){
      if(presentation.menu||ring.d<p.d-9||ring.d>p.d+220||index===rings.length)continue
      if(p.ringId===ring.id)continue
      const {root,rotor}=rings[index++]
      root.visible=true
      root.position.set(t.x(ring.d)+ring.x,t.y(ring.d)+ring.y,-ring.d)
      rotor.rotation.z=time*.7+ring.id
    }
    for(;index<rings.length;index++)rings[index].root.visible=false
  }
}

import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {finishes} from './finishes.js'

// Dimensions here and in the hit model are metres. The nose points down -Z.
export const exhaustPorts = [.79,.015,2.49]

// Monotone cubic sections keep the long chines smooth without rounding off
// the wing tips or overshooting the small section at the nose.
function interpolate(rows,i,t,k){
  const a=rows[i],b=rows[i+1]
  const slope=(x,y)=>(y[k]-x[k])/(y[0]-x[0])
  const mean=(x,y)=>x*y>0?2*x*y/(x+y):0
  const d=slope(a,b)
  const m=i?mean(slope(rows[i-1],a),d):d
  const n=i+2<rows.length?mean(d,slope(b,rows[i+2])):d
  return a[k]+(b[k]-a[k])*t*t*(3-2*t)+(b[0]-a[0])*t*(1-t)*(m*(1-t)-n*t)
}

// Each row gives longitudinal station, lateral offset, centre height and
// the two radii. UVs are shared by the clearcoat, paint, and engraved seams.
function loft(rows,power=.72,facets=52){
  const pos=[],uv=[],idx=[],steps=7,segments=(rows.length-1)*steps
  const edge=x=>Math.sign(x)*Math.abs(x)**power
  for(let l=0;l<=segments;l++){
    const i=Math.min(rows.length-2,Math.floor(l/steps)),u=l/steps-i
    const [z,x,y,w,h]=rows[i].map((_,k)=>interpolate(rows,i,u,k))
    for(let j=0;j<=facets;j++){
      const a=(j/facets-.25)*Math.PI*2
      const rise=edge(Math.sin(a))
      pos.push(x+w*edge(Math.cos(a)),y+h*rise*(rise<0?.76:1),z)
      uv.push(j/facets,(z-rows[0][0])/(rows.at(-1)[0]-rows[0][0]))
      const k=l*(facets+1)+j
      if(l<segments&&j<facets)idx.push(k,k+1,k+facets+1,k+1,k+facets+2,k+facets+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Average the UV seam at the keel.
  const normals=g.attributes.normal
  const normal=new T.Vector3(),end=new T.Vector3()
  for(let j=0;j<normals.count;j+=facets+1){
    normal.fromBufferAttribute(normals,j).add(end.fromBufferAttribute(normals,j+facets)).normalize()
    normals.setXYZ(j,normal.x,normal.y,normal.z)
    normals.setXYZ(j+facets,normal.x,normal.y,normal.z)
  }
  return g
}

function livery(pod,scheme,texture){
  const c=texture?.image||document.createElement('canvas')
  c.width=1024;c.height=2048
  const ctx=c.getContext('2d')
  const paint=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  const {accent,ink}=scheme
  paint(scheme.body,0,0,1024,2048)
  for(const side of [-1,1]){
    ctx.save()
    ctx.translate(512,0);ctx.scale(side,1)
    paint(ink,320,0,200,2048)
    paint(accent,274,0,42,2048)
    paint(ink,260,0,5,2048)
    ctx.beginPath()
    ctx.moveTo(65,0);ctx.lineTo(145,0);ctx.lineTo(145,490)
    ctx.lineTo(215,990);ctx.lineTo(215,2048)
    ctx.lineTo(172,2048);ctx.lineTo(172,1024);ctx.lineTo(65,370)
    ctx.fillStyle=accent;ctx.fill()
    if(scheme!==finishes[0]){
      ctx.save()
      ctx.transform(1,0,.19,1,-216,0)
      for(let i=0;i<3;i++)paint(i===0?ink:accent,10,998+i*55,128,32)
      ctx.restore()
      if(scheme.foil){
        for(let j=0;j<11;j++)paint(accent,6,1422+j*16,155-j*11,5)
      }
    }
    for(const y of [110,277,981,1394,1680]){
      paint('#5e6978',0,y,312,3)
      paint('#fff',0,y+3,312,2)
      for(let x=30;x<290;x+=42)paint('#637080',x,y+9,5,6)
    }
    paint(ink,146,29,4,420)
    paint(ink,153,486,4,481)
    for(let j=0;j<9;j++)paint(ink,206,549+j*23,37,10)
    ctx.restore()
  }
  if(pod){
    paint(accent,472,0,80,2048)
    paint(ink,458,0,6,2048);paint(ink,560,0,6,2048)
    paint(scheme.body,425,603,174,216)
    ctx.save();ctx.translate(512,717);ctx.rotate(Math.PI)
    ctx.font='italic 900 112px Arial';ctx.fillStyle=ink;ctx.textAlign='center'
    ctx.fillText('07',0,44,140);ctx.restore()
    for(let j=0;j<3;j++)paint(ink,420,874+j*12,185,6)
  }else{
    paint(accent,413,0,198,618)
    paint(ink,455,0,114,264)
    paint(accent,490,1500,44,548)
  }
  const tex=texture||new T.CanvasTexture(c)
  tex.anisotropy=8;tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
  return tex
}

export function craft(world,flare){
  const ship=new T.Group()
  ship.rotation.order='YXZ'
  world.add(ship)
  const finish=(color,metalness,roughness,clearcoat=0)=>new T.MeshPhysicalMaterial({
    color,metalness,roughness,clearcoat,clearcoatRoughness:.135
  })
  const pearl=finish(0xe8edf3,.36,.26,.9)
  const pod=pearl.clone(),body=pearl.clone()
  let current
  const titanium=finish(0x97a3b5,.93,.28)
  const carbon=finish(0x111929,.65,.32,.24)
  const copper=finish(0xff450d,.39,.23,.83)
  const bronze=finish(0xd59550,.9,.24)
  const glass=finish(0x082641,.64,.105,1)
  glass.iridescence=.59;glass.iridescenceIOR=1.35
  glass.envMapIntensity=1.65
  const luminous=color=>new T.MeshBasicMaterial({color,toneMapped:false})
  const ice=luminous(0xbefaff),red=luminous(0xff341c),hot=luminous(0xffffff),throat=luminous(0x3fdfff)
  const components=new Map()
  function mesh(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
    if(!components.has(m))components.set(m,[])
    components.get(m).push(g.index?g.toNonIndexed():g)
  }
  const bevel=(m,x,y,z,w,h,d,r,...rot)=>mesh(new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z,...rot)
  const skin=(m,rows,power,facets)=>mesh(loft(rows,power,facets),m)

  skin(carbon,[[-3.86,0,0,.012,.016],[-2.36,0,-.04,.36,.19],[-.28,0,-.08,.63,.37],[.9,0,-.084,.57,.31],[1.98,0,.01,.324,.19],[2.03,0,0,.01,.01]],.64)
  skin(body,[[-3.85,0,.01,.015,.02],[-2.65,0,.075,.245,.149],[-1.1,0,.127,.49,.225],[-.32,0,.12,.569,.30],[.42,0,.1,.552,.335],[1.71,0,.12,.366,.123],[2,0,.1,.275,.04]],.66,64)
  skin(carbon,[[-2.61,0,.21,.008,.002],[-1.72,0,.27,.285,.183],[-.65,0,.32,.395,.314],[.31,0,.342,.316,.186],[.83,0,.34,.02,.003]],.94)
  skin(glass,[[-2.57,0,.218,.008,.009],[-1.71,0,.29,.265,.181],[-.65,0,.357,.371,.311],[.21,0,.38,.303,.186],[.66,0,.346,.056,.067]],.97,72)
  skin(copper,[[.03,0,.529,.25,.046],[.36,0,.452,.316,.126],[1.13,0,.305,.233,.128],[1.91,0,.175,.135,.046]],.65)
  skin(carbon,[[.26,0,.565,.09,.017],[.46,0,.537,.171,.048],[1.31,0,.35,.133,.05],[1.88,0,.202,.077,.035]],.62)
  for(let i=0;i<10;i++)bevel(titanium,0,.566-i*.024,.575+i*.108,.23-i*.009,.028,.059,.012,.29)
  bevel(carbon,0,.001,1.986,.614,.34,.16,.069)
  for(let i=0;i<5;i++)bevel(i===1?red:titanium,0,.118-i*.057,2.071,.5-i*.034,.022,.043,.01)

  const brakes=[],jets=[]
  for(const s of [-1,1]){
    // The wing is a tapered lifting surface, with a shadow seam at its root.
    const wingRows=[[-2.3,.25,.002,.045,.024],[-1.25,.51,.012,.34,.085],[-.18,.81,.061,.57,.074],[1.22,1.11,.12,.543,.056],[1.61,1.14,.13,.55,.042],[1.79,1.48,.16,.167,.013],[1.82,1.59,.16,.046,.005]]
    const reflect=rows=>rows.map(([z,x,y,w,h])=>[z,s*x,y,w,h])
    skin(carbon,reflect(wingRows),.62,32)
    skin(pearl,reflect(wingRows.map(([z,x,y,w,h])=>[z,x,y+.022,w*.94,h])),.68,32)
    skin(copper,reflect([[-1.23,.806,.059,.008,.008],[-.18,1.31,.111,.057,.025],[1.21,1.571,.16,.078,.033],[1.68,1.606,.167,.06,.018],[1.82,1.595,.165,.021,.002]]),.65,32)
    bevel(ice,s*1.582,.17,1.814,.122,.023,.04,.009)
    const x=s*exhaustPorts[0],y=exhaustPorts[1]
    skin(carbon,reflect([[-1.83,.46,.015,.025,.021],[-1.1,.605,.044,.207,.14],[-.06,.745,.011,.333,.26],[1.69,.79,.015,.364,.36],[2.02,.79,.015,.319,.32]]),.87)
    skin(pod,reflect([[-1.92,.43,.061,.016,.015],[-1.04,.602,.103,.2,.18],[.07,.737,.08,.339,.314],[.89,.78,.061,.368,.358],[1.52,.79,.055,.36,.325],[1.89,.79,.04,.33,.286]]),.84)
    for(let i=0;i<7;i++)bevel(carbon,x,.40-i*.009,1.22+i*.078,.168,.022,.041,.009,.13)
    for(let i=0;i<8;i++)bevel(titanium,s*.416,.235-i*.011,.74+i*.118,.095,.045,.063,.016,.28)

    // Thin carbon fins with tapered profiles and an inlaid edge strip.
    const finRows=[[-.46,1.134,.123,.012,.015],[.36,1.201,.25,.048,.16],[1.15,1.28,.45,.056,.36],[1.61,1.376,.607,.041,.503],[1.87,1.45,.851,.029,.278],[1.956,1.516,1.088,.004,.012]]
    const fin=new T.Group()
    const finMesh=new T.Mesh(loft(reflect(finRows),.64,32),carbon)
    // Sweep the top of each section outboard while keeping its root planted.
    const cant=geometry=>{
      const v=geometry.attributes.position
      for(let i=0;i<v.count;i++)v.setX(i,v.getX(i)+s*(v.getY(i)-.45)*.15)
      geometry.computeVertexNormals()
      return geometry
    }
    mesh(cant(finMesh.geometry),carbon)
    mesh(cant(loft(reflect(finRows.map(([z,x,y,w,h])=>[z,x,y+h*.84,w*.93,h*.16+.005])),.84,24)),copper)
    bevel(ice,s*1.57,1.124,1.822,.048,.022,.179,.008,-.055,-s*.14)
    const airbrake=new T.Mesh(new RoundedBoxGeometry(.29,.042,.68,2,.019),copper)
    airbrake.position.z=.34;airbrake.castShadow=true
    fin.add(airbrake)
    fin.position.set(s*1.105,.18,.84);fin.rotation.y=s*.11;ship.add(fin)
    brakes.push(fin)

    // Concentric ceramic petals, a recessed annular chamber, and turbine vanes.
    const drum=(r,z,l,m,r2=r)=>mesh(new T.CylinderGeometry(r,r2,l,64),m,x,y,z,Math.PI/2)
    const ring=(r,z,w,m)=>mesh(new T.TorusGeometry(r,w,8,64),m,x,y,z)
    drum(.32,2.043,.45,carbon,.337)
    for(let i=0;i<6;i++)ring(.33-i*.003,1.886+i*.068,.018,[titanium,bronze,carbon,titanium,carbon,throat][i])
    drum(.308,2.278,.227,titanium,.317)
    for(let i=0;i<28;i++){
      const a=i*Math.PI/14
      mesh(new T.BoxGeometry(.063,.029,.206),i%4?carbon:bronze,x+.312*Math.sin(a),y+.312*Math.cos(a),2.324,-.1,0,-a)
    }
    drum(.286,2.398,.029,carbon)
    ring(.262,2.43,.014,throat);ring(.223,2.439,.018,titanium)
    drum(.197,2.45,.039,throat);ring(.17,2.486,.014,hot)
    drum(.132,2.48,.031,hot)
    const effect=new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
      uniforms:{tick:{value:0},boost:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 v;uniform float tick,boost;
      void main(){float f=1.-v.y;float waves=sin(25.*v.y-16.*tick+sin(v.x*44.));
      vec3 tint=mix(vec3(.025,.37,1.),vec3(.82,.16,1.),boost);
      gl_FragColor=vec4(mix(tint,vec3(1.),pow(f,5.)),pow(f,1.6)*(.63+.23*waves));}`
    })
    const jet=new T.Mesh(new T.CylinderGeometry(.026,.178,1,48,1,true),effect)
    jet.rotation.x=Math.PI/2;ship.add(jet)
    const glow=new T.Sprite(new T.SpriteMaterial({map:flare,color:0x29bfff,opacity:.78,depthWrite:false,blending:T.AdditiveBlending}))
    glow.position.set(x,y,2.529);ship.add(glow)
    jets.push({jet,glow,x})
  }
  for(const [m,parts] of components){
    const o=new T.Mesh(mergeGeometries(parts),m)
    o.castShadow=o.receiveShadow=true;ship.add(o)
  }
  const lamp=new T.PointLight(0x12bfff,7,5)
  lamp.position.set(0,0,2.6);ship.add(lamp)
  return (p,menu,time,presentation={})=>{
    const paint=finishes[presentation.livery]||finishes[0]
    if(current!==paint){
      current=paint
      pod.map=livery(true,paint,pod.map)
      body.map=livery(false,paint,body.map)
      for(const surface of [pearl,pod,body]){
        surface.metalness=paint.metal??.36
        surface.iridescence=paint.foil||0
        surface.iridescenceIOR=1.39
        surface.iridescenceThicknessRange=[210,530]
        surface.needsUpdate=true
      }
      pearl.color.set(paint.wing)
      carbon.color.set(paint.keel)
      glass.color.set(paint.glass)
      copper.color.set(paint.accent);copper.metalness=paint.metal??.39
      bronze.color.set(paint.trim)
    }
    const brake=!menu&&presentation.brake
    const pulse=!menu&&(p.sling||presentation.victory)
    const boost=pulse||!menu&&p.boost
    const speed=menu?0:p.v
    ship.position.set(menu?0:p.x,1.14+(menu?.064*Math.sin(time*1.6):p.y-.129*p.compression),0)
    ship.rotation.z=menu?-.078:p.roll
    ship.rotation.x=menu?.026:p.vy*.012+(brake?.036:0)
    ship.rotation.y=menu?0:-p.steering*.155
    for(const surface of brakes)surface.rotation.x=brake?-.68:0
    for(const {jet,glow,x} of jets){
      const l=(menu?.48:brake?.27:.31+speed/39+(boost?.67:0))*(1+.045*Math.sin(time*38))
      jet.scale.y=l;jet.position.set(x,exhaustPorts[1],exhaustPorts[2]+l*.5)
      jet.material.uniforms.tick.value=time;jet.material.uniforms.boost.value=+!!boost
      glow.scale.setScalar(1.46+l*.51)
      glow.material.color.set(boost?0xb762ff:0x28bdff)
    }
    throat.color.set(boost?0xfb8aff:0x58edff)
    red.color.set(brake?0xff694b:0xff2010)
    lamp.intensity=brake?12:boost?18:3+speed*.073
    lamp.color.set(brake?0xff2304:boost?0xc545ff:0x12bfff)
    return ship
  }
}

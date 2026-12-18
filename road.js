import * as T from 'three'
import {wall, length, overspeed} from './course.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'


// Albedo, height and micro-roughness are painted in the same UV space.
function panels(style){
 const c=document.createElement('canvas');c.width=512;c.height=768
 const pen=c.getContext('2d')
 function rect(x,y,w,h,fill){pen.fillStyle=fill;pen.fillRect(x,y,w,h)}
 rect(0,0,512,768,'#cccccc')
 const inset=(x,y,w,h)=>{
   rect(x,y,w,h,'#525252');rect(x+3,y+3,w-6,h-6,'#eeeeee');rect(x+5,y+5,w-9,h-8,'#aaaaaa')
 }
 if(style==='solar'){
   for(let x=0;x<8;x++)for(let y=0;y<12;y++){
     rect(x*64,y*64,60,60,'#707070')
     for(let k=1;k<7;k++)rect(x*64+8*k,y*64,1,60,'#999999')
   }
 }else if(style==='grid'){
   for(let i=0;i<16;i++)for(let j=0;j<16;j++){
     pen.beginPath()
     for(let k=0;k<6;k++){
       let a=k*Math.PI/3
       pen.lineTo(i*32+Math.cos(a)*19,j*54+27*(i%2)+Math.sin(a)*23)
     }
     pen.closePath();pen.strokeStyle='#777';pen.lineWidth=3;pen.stroke()
   }
 }else if(style==='ice'){
   for(let j=0;j<65;j++){
     let x=Math.random()*512,y=Math.random()*768;pen.beginPath();pen.moveTo(x,y)
     for(let i=0;i<14;i++)pen.lineTo(x+=Math.random()*27-10,y+=Math.random()*24-7)
     pen.strokeStyle='#ffffff88';pen.lineWidth=2;pen.stroke()
   }
 }else if(style==='rib'){
   for(let i=0;i<12;i++)inset(43,i*64,426,60)
 }else{
   for(let i=0;i<2;i++){
     pen.save();if(i){pen.translate(512,768);pen.rotate(Math.PI)}
     pen.beginPath();pen.moveTo(52,0);pen.lineTo(52,145);pen.lineTo(95,188)
     pen.lineTo(95,570);pen.lineTo(52,613);pen.lineTo(52,768)
     pen.lineWidth=5;pen.strokeStyle='#626262';pen.stroke()
     inset(105,24,145,96)
     pen.font='bold 52px Arial';pen.fillStyle='#555';pen.fillText('P R',126,91)
     for(let j=0;j<15;j++)rect(31,270+j*16,48,8,'#333')
     pen.restore()
   }
 }
 for(let x of [0,490]){
   rect(x,0,22,768,'#505050');rect(x+6,0,8,768,'#e3e3e3')
   for(let j=0;j<9;j++)rect(x+5,j*85,12,16,'#252525')
 }
 for(let i=0;i<38000;i++)rect(Math.random()*512,Math.random()*768,1,Math.random()*9,i%2?'#11111120':'#ffffff40')
 const tex=new T.CanvasTexture(c)
 tex.anisotropy=8
 return tex
}

export function highway(world){
 const group=new T.Group(),unit=new T.BoxGeometry(),batches=[],textures={}
 group.matrixAutoUpdate=false;world.add(group)
 const mat=(color,metalness=.68,roughness=.36)=>new T.MeshStandardMaterial({color,metalness,roughness})
 const lit=color=>new T.MeshBasicMaterial({color,toneMapped:false})
 const panelMat=new T.MeshPhysicalMaterial({metalness:.62,clearcoat:.45,clearcoatRoughness:.25})
 const neonMat=lit(0xffffff),trimMat=mat(0xffffff,.55),frameMat=mat(0x354456)
 const tick={value:0},accent={value:neonMat.color}
 // Animate the guide lights in deck UVs, preserving the PBR shading and shadows.
 panelMat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{tick,accent})
   shader.fragmentShader='uniform float tick; uniform vec3 accent;\n'+shader.fragmentShader.replace(
     '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
       float side=min(vMapUv.x,1.-vMapUv.x);
       float pulse=pow(.5+.5*cos(6.28318*vMapUv.y-tick*4.),4.);
       totalEmissiveRadiance+=accent*(.08+.3*pulse)*exp(-side*28.);
     `)
 }
 const heatMat=new T.ShaderMaterial({
   uniforms:{tick},
   vertexShader:`varying vec2 st;
   void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform float tick;varying vec2 st;
   void main(){
     float bar=smoothstep(.14,.21,abs(fract(st.y*9.)-.5));
     float edge=abs(st.x-.5)*2.;
     float flow=.5+.5*sin(tick*5.+st.y*6.283+sin(st.x*24.));
     vec3 color=mix(vec3(.26,.006,.01),vec3(1.,.14+.29*flow,.01),bar);
     gl_FragColor=vec4(mix(color,vec3(1.,.78,.15),smoothstep(.89,.93,edge)),1.);
   }`
 })
 const m=new T.Matrix4(),o=new T.Object3D()
 let theme,track,chunk
 function batch(material,g=unit,size=2400,shadow=true){
   const b=new T.InstancedMesh(g,material,size)
   b.frustumCulled=false;b.receiveShadow=true;b.castShadow=shadow&&!!material.isMeshStandardMaterial&&material!==panelMat
   group.add(b);batches.push(b)
   return (x,y,d,w,h,l,ry=0,rz=0)=>{
     const a=d-l/2,e=d+l/2
     const xa=theme.x(a),xe=theme.x(e),ya=theme.y(a),ye=theme.y(e)
     o.position.set(x+(xa+xe)/2,y+(ya+ye)/2,-d)
     o.rotation.set(0,ry,rz);o.scale.set(w,h,l);o.updateMatrix()
     m.copy(o.matrix)
     // Shear the longitudinal axis so adjacent lane edges meet exactly.
     m.elements[8]+=xa-xe;m.elements[9]+=ya-ye
     b.setMatrixAt(b.count++,m)
   }
 }
 const deck=batch(panelMat),base=batch(mat(0x121924)),steel=batch(frameMat),trim=batch(trimMat)
 const line=batch(neonMat),white=batch(lit(0xf7ffff)),boost=batch(lit(0x00ffdc)),danger=batch(lit(0xff2510))
 // Directional strips set into the deck. The moving glint follows the
 // longitudinal coordinate, so the pulse is continuous across tile seams.
 function runway(color){
   const tint=new T.Color(color)
   const draw=batch(new T.ShaderMaterial({
     uniforms:{tone:{value:tint},tick},
     vertexShader:`varying float z;void main(){
       vec4 p=instanceMatrix*vec4(position,1.);
       z=-p.z;
       gl_Position=projectionMatrix*modelViewMatrix*p;
     }`,
     fragmentShader:`uniform float tick;uniform vec3 tone;varying float z;
       void main(){
         float flash=pow(.5+.5*cos(z*.31-tick*6.),6.);
         gl_FragColor=vec4(mix(tone*(.52+flash*.48),vec3(1.),flash*.65),1.);
         #include <colorspace_fragment>
       }`
   }))
   return {draw,tint}
 }
 const grid=runway(0xff7622),brake=runway(0xff2c0c),finish=runway(0xffbd24)
 const hot=batch(heatMat)
 const hoop=batch(frameMat,new T.TorusGeometry(1,.054,10,80),64)
 const halo=batch(neonMat,new T.TorusGeometry(1,.012,8,80),64)
 const frost=panels('ice')
 const crystal=new T.MeshPhysicalMaterial({vertexColors:true,metalness:.25,roughness:.34,clearcoat:1,iridescence:.34,bumpMap:frost,bumpScale:.19,roughnessMap:frost})
 function iceGeometry(detail){
   const rawIce=new T.IcosahedronGeometry(1,detail)
   rawIce.deleteAttribute('normal')
   const iceberg=mergeVertices(rawIce)
   const vertices=iceberg.attributes.position,colors=[]
   for(let i=0;i<vertices.count;i++){
     const v=new T.Vector3().fromBufferAttribute(vertices,i)
     const ridge=Math.sin(7*v.x+3*v.y)*Math.sin(8*v.z+2*v.y)+.15*Math.cos(19*v.y+17*v.x)
     const color=new T.Color(0x075993).lerp(new T.Color(0xe9ffff),Math.min(1,Math.max(0,.39+v.y*.54+ridge*.19)))
     colors.push(...color.toArray())
     v.multiplyScalar(1+.14*ridge)
     vertices.setXYZ(i,v.x,v.y,v.z)
   }
   iceberg.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   iceberg.computeVertexNormals()
   return iceberg
 }
 crystal.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float grain=texture2D(bumpMap,vBumpMapUv*4.).r;
     float seam=abs(sin(vBumpMapUv.y*75.+sin(23.*vBumpMapUv.x)*2.+grain));
     diffuseColor.rgb+=vec3(.19,.32,.4)*pow(seam,36.)*grain;
   `)
 }
 frost.wrapS=frost.wrapT=T.RepeatWrapping
 // All three meshes sample the same relief. High detail stays on nearby
 // ridges. The two more distant bands are outside the light's shadow box.
 const nearIce=batch(crystal,iceGeometry(16),120)
 const midIce=batch(crystal,iceGeometry(8),120,false)
 const farIce=batch(crystal,iceGeometry(4),150,false)
 function shard(x,y,d,...shape){
   const depth=d-(chunk*40+20)
   if(depth< -42||depth>335)return
   const draw=depth<75?nearIce:depth<163?midIce:farIce
   draw(x,y,d,...shape)
 }
 function segment(lanes,a,e,lip){
   const count=Math.ceil((e-a)/6)
   for(let j=0;j<count;j++){
     const l=(e-a)/count,d=a+(j+.5)*l
     lanes.forEach((tile,k)=>{
       if(tile==='void')return
       let x=(k-3)*4
       base(x,-.55,d,3.99,.86,l)
       deck(x,-.102,d,3.955,.204,l-.043)
       for(let s of [-1,1]){
         if(!lanes[k+s]||lanes[k+s]==='void'){
           steel(x+s*1.89,-.39,d,.47,.87,l)
           line(x+s*1.81,.06,d,.19,.04,l-.045)
           trim(x+s*1.55,.013,d,.19,.024,l-.035)
           white(x+s*2.05,.065,d,.09,.04,l*.47)
           if(j%3===0)base(x+s*2.12,-.41,d,.29,1.04,.68)
         }else{
           white(x+s*1.9,.012,d,.056,.018,.68)
         }
         if(tile==='boost')boost(x+s*.78,.048,d,.47,.035,2.24,s*.8)
       }
       if(tile==='heat')hot(x,.02,d,3.72,.024,l-.2)
       if(tile==='wall'){
         base(x,2.25,d,wall.halfWidth*2-.08,wall.height-.04,l)
         trim(x,4.49,d,2.58,.1,l)
         for(let s of [-1,1]){
           steel(x+s*1.28,2.24,d,.11,4.42,.42)
           danger(x+s*1.29,.34,d,.08,.1,l)
           danger(x+s*1.29,4.19,d,.08,.1,l)
         }
         if(!j){
           for(let i=0;i<6;i++)steel(x,.49+i*.68,a-.06,2.43,.51,.15)
           for(let s of [-1,1]){
             danger(x+s*1.17,2.28,a-.17,.12,4.3,.09)
             danger(x,2.26,a-.18,.19,2.66,.08,0,s*.63)
           }
         }
       }
       if(lip&&j===count-1){
         for(let r=0;r<3;r++)white(x,.04,e-.24-r*.57,3.84,.05,.19)
       }
     })
   }
 }
 function architecture(z){
   const kind=theme.arch
   if(kind==='halo'||kind==='tube'){
     let r=kind==='tube'?16.3:19
     hoop(0,3,z,r,r,25);halo(0,3,z-1.35,r,r,5)
     if(kind==='tube')for(let side of [-1,1])for(let h of [5,11]){
       steel(side*(h===5?16.5:14.6),h,z,.8,.8,14)
       line(side*(h===5?16:14.1),h,z,.12,.36,14)
     }
     return
   }
   for(let s of [-1,1]){
     const variation=(Math.sin(z*73+s*41)+1)*.5
     if(kind==='shard'){
       for(let i=0;i<6;i++){
         const r=.5+.5*Math.cos(i*5.7+z*6.3+s)
         shard(s*(21+i*3),-7,z+i*3,1.3+4*r,7+24*variation*r,3+r*4,r,-s*(r-.25)*.64)
       }
     }else if(kind==='wing'){
       const h=8+variation*14
       steel(s*21,-3,z,13,.62,4,0,s*.38)
       line(s*21,-2.63,z,13,.12,3,0,s*.38)
       base(s*25,1,z,1.5,h,4,0,-s*.38)
       trim(s*25,1,z-2.04,1.19,h,.14,0,-s*.38)
       line(s*25,1,z-2.14,.24,h,.11,0,-s*.38)
       for(let k=-2;k<=2;k++)steel(s*(25+.37*k*h*.17),1+.93*k*h*.17,z,1.7,.33,4.5,0,-s*.38)
       white(s*(25+.185*h),1+.465*h,z,1.54,.23,4.1,0,-s*.38)
     }else{
       let pillar=kind==='pillar',h=pillar?85:29,w=pillar?21:16
       base(s*w,1,z,1.9,h,3,0,s*.105)
       trim(s*(w+.13),1,z-1.56,1.33,h,.21,0,s*.105)
       line(s*(w-.19),1,z-1.7,.21,h,.12,0,s*.105)
       if(pillar){
         for(let j=0;j<6;j++){
           let x=s*(w+2.4-j*.84),y=-21+j*8
           steel(x,y,z,3.25,1.12,4)
           line(x,y,z-2.03,3.1,.11,.1)
           white(x,y,z-2.11,.52,.24,.1)
         }
       }else{
         steel(s*12.7,13,z,7,1.45,3,0,-s*.67)
         line(s*12.7,12,z,7,.24,3,0,-s*.67)
       }
     }
   }
   if(kind==='arch'){
     base(0,15,z,22,1.62,3)
     line(0,14.4,z-1.54,22,.25,.12)
     for(let i=-3;i<=3;i++)white(i*3,15.24,z-1.57,2,.24,.1)
   }
 }
 return (model,t,d,time,p,presentation)=>{
   tick.value=time
   grid.tint.setHex(presentation.count||presentation.menu?0xff7622:0x35ffbd)
   const gate=model.gates.find(g=>g.kind==='speed'&&g.d>=p.d-8)
   brake.tint.setHex(gate&&overspeed(p.v,gate.limit)?0xff240d:0x35ffbc)
   if(track!==model||theme!==t||chunk!==Math.floor(d/40)){
     if(theme!==t){
       theme=t
       const map=textures[t.surface]??=panels(t.surface)
       panelMat.map=panelMat.bumpMap=panelMat.roughnessMap=map
       panelMat.bumpScale=t.surface==='ice'?.04:.16
       panelMat.roughness=t.id===3?.24:t.surface==='ice'?.21:.53
       panelMat.color.set(t.deck);neonMat.color.set(t.neon);trimMat.color.set(t.neon)
       frameMat.color.set(t.deck).lerp(new T.Color(0x8a93a4),.42)
     }
     track=model;chunk=Math.floor(d/40)
     for(let b of batches)b.count=0
     for(let i=Math.max(0,Math.floor((chunk*40-100)/120));i<=Math.min(50,Math.floor((chunk*40+460)/120));i++){
       let z=i*120,a=track[i]
       if(!a){
         // The solid exit runway gives way to a flight over open sky.
         segment(['void','road','road','road','road','road','void'],z,z+46)
         for(let j=0;j<3;j++)for(let k=0;k<28;k++)
           if((j+k)%2)white(-9.64+k*.714,.071,z+.72*j,.71,.034,.72)
         for(const side of [-1,1]){
           for(let j=0;j<39;j++){
             const u=z-69+j*3
             const x=side*8.6
             finish.draw(x,.081,u,.22,.035,2.46)
             if(j%2===0){
               for(const k of [-1,1])
                 white(side*7.5+k*.32,.049,u,.15,.025,1.31,k*.55)
             }
           }
           for(let j=0;j<3;j++){
             const u=z+11+j*14
             steel(side*10.35,-.32,u,1.23,1.65,1.7)
             base(side*10.35,.48,u,1.08,.45,1.12)
             finish.draw(side*10.35,.74,u,.84,.083,.88)
           }
         }
         continue
       }
       if(i===0){
         segment(['void','void','road','road','road','void','void'], -22,0)
         for(const side of [-1,1]){
           for(let j=0;j<9;j++){
             const u=-8+4*j
             steel(6.8*side,-.6,u,1.28,1.78,3.6)
             trim(6.8*side,.32,u,1.08,.14,3)
             white(6.54*side,.43,u,.23,.066,2.5)
           }
           for(let j=0;j<9;j++){
             grid.draw(6.97*side,.405,-8+4*j,.32,.06,3)
             white(1.74*side,.041,j*3.4,.094,.026,2)
             for(let k of [-1,1])grid.draw(3.45*side+k*.54,.051,j*3.4,.28,.038,1.62,k*.76)
           }
           white(side*1.76,.036,-.7,.11,.025,7)
           white(side*1.26,.036,-4.16,1.1,.025,.11)
           white(side*1.26,.036,2.76,1.1,.025,.11)
           for(let j=0;j<11;j++)white(side*4.7,.042,-4+j*.8,.46,.027,.085)
         }
       }
       for(const span of a.spans)segment(span.lanes,span.start,span.end,span.lip)
       // Light the landing lane without placing an obstacle in the flight path.
       for(const [,landing] of a.gaps){
         const target=(a.exit!=null&&landing===a.gaps[1][1]?a.exit:a.route)*4
         for(let s of [-1,1]){
           steel(target+s*1.96,.58,landing+.18,.14,1.32,.32)
           boost(target+s*1.96,1.02,landing,.12,.85,.14)
           boost(target+s*1.04,.06,landing+.32,1.76,.08,.43)
           for(let j=0;j<4;j++)boost(target+s*.87,.057,landing+1.4+j*1.4,.085,.04,.75)
           white(target+s*.47,.069,landing+3.4,.16,.04,1.36,s*.78)
         }
       }
       if(!a.pair&&['split','walls','bridge','heat'].includes(a.type)){
         for(let k=0;k<7;k++)if(a.lanes[k]==='road'){
           for(let j=0;j<3;j++)for(let s of [-1,1])
             if(!a.cut||a.start-4-j*4>a.landing)white((k-3)*4+s*.45,.05,a.start-3-j*4,.16,.03,1.25,s*.81)
         }
       }
       if(a.limit){
         for(const side of [-1,1])for(let j=0;j<5;j++)brake.draw(side*1.52,.08,z+51+j*6,.36,.12,3)
         for(let j=0;j<4;j++)brake.draw(0,.035,z+81-j*.88,3.9,.035,.26)
       }
       if(a.ice)for(const side of [-1,1])for(let j=0;j<10;j++)
         white(a.route*4+side*1.32,.057,z+58+j*4,.14,.035,2.8)
       let spacing=t.arch==='tube'?14:t.arch==='halo'?38:t.arch==='arch'?78:32
       for(let u=18;u<117;u+=spacing){
         const d=z+u
         if(d<50||d>length-96||t.arch==='tube'&&i%3===2)continue
         if(model.gates.some(g=>Math.abs(g.d-d)<24))continue
         architecture(d)
       }
     }
     for(const b of batches){
       b.visible=b.count>0
       if(b.visible)b.instanceMatrix.needsUpdate=true
     }
   }

 }
}

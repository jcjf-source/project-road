import * as T from 'three'
import {forecast} from './course.js'

// A light projected onto the surface in course space, kept low enough that
// the ship can cover it during the last few metres of the descent.
export function landingGuide(world){
  const colors={perfect:0x55ffe6,safe:0xffc349,miss:0xff4527,sling:0xd47dff}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    uniforms:{ink:{value:new T.Color()},opacity:{value:0},miss:{value:0}},
    vertexShader:`varying vec2 mark;
      void main(){
        mark=(uv-.5)*2.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 mark;uniform vec3 ink;uniform float opacity,miss;
      float band(float value,float thickness,float aa){
        return 1.-smoothstep(thickness-aa,thickness+aa,value);
      }
      void main(){
        vec2 p=abs(mark);
        float r=length(p);
        float aa=clamp(fwidth(r)*.62,.003,.09);
        float gap=smoothstep(.032,.12,min(p.x,p.y));
        float arc=abs(r-.62);
        float glyph=miss>.5?max(abs(p.x-p.y)-.055,r-.39):abs(p.x+p.y-.27)-.065;
        float shape=min(arc-.055,glyph);
        float body=max(gap*band(arc,.065,aa),band(glyph,0.,aa));
        float white=band(glyph,-.007,aa);
        float frame=band(shape,.073,aa);
        float haze=.21*exp(-max(shape,0.)*7.);
        vec3 c=mix(vec3(.013,.026,.053),ink,body);
        c=mix(c,vec3(1.),white*.81);
        gl_FragColor=vec4(c,opacity*max(frame*.87,max(body,haze)));
        #include <colorspace_fragment>
      }`
  })
  const marker=new T.Mesh(new T.PlaneGeometry(3.74,6.75),material)
  marker.renderOrder=3
  world.add(marker)
  return (p,track,theme,keys)=>{
    const aim=keys&&forecast(p,track,keys)
    marker.visible=!!aim&&aim.d>p.d+5
    if(!marker.visible)return
    const {x,d,state}=aim
    marker.position.set(theme.x(d)+x,theme.y(d)+.16,-d)
    const dx=(theme.x(d+1)-theme.x(d-1))*.5
    const dy=(theme.y(d+1)-theme.y(d-1))*.5
    marker.rotation.set(-Math.PI/2+Math.atan(dy),-Math.atan(dx),0,'YXZ')
    material.uniforms.ink.value.setHex(colors[state])
    material.uniforms.miss.value=state==='miss'?1:0
    material.uniforms.opacity.value=T.MathUtils.smoothstep(d-p.d,5,12)
  }
}

import * as T from 'three'

// Periodic density volume. Bake the noise octaves once instead of evaluating
// them at every sample along each camera ray.
function densityField(){
 let seed=117
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 const size=96, field=new Float32Array(size**3)
 for(let n=4;n<=64;n*=2){
   const grid=Float32Array.from({length:n**3},random)
   const sample=(x,y,z)=>grid[x%n+n*(y%n+n*(z%n))]
   const smooth=v=>v*v*(3-2*v)
   let index=0
   for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
     const scale=n/size,i=Math.floor(x*scale),j=Math.floor(y*scale),k=Math.floor(z*scale)
     const a=smooth(x*scale-i),b=smooth(y*scale-j),c=smooth(z*scale-k)
     const row=(y,z)=>sample(i,y,z)*(1-a)+sample(i+1,y,z)*a
     const plane=z=>row(j,z)*(1-b)+row(j+1,z)*b
     field[index++]+=(plane(k)*(1-c)+plane(k+1)*c)*2/n
   }
 }
 const texture=new T.Data3DTexture(Uint8Array.from(field,v=>v*255),size,size,size)
 texture.format=T.RedFormat
 texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping
 texture.minFilter=texture.magFilter=T.LinearFilter
 texture.needsUpdate=true
 return texture
}
export function cloudLayer(renderer,world){
 const buffer=new T.WebGLRenderTarget(640,360,{depthBuffer:false})
 const layer=new T.Scene(),camera=new T.Camera()
 const uniforms={mode:{value:0},field:{value:densityField()},wind:{value:0},tint:{value:new T.Color()},flash:{value:0},coverage:{value:1},aspect:{value:1}}
 const quad=new T.PlaneGeometry(2,2)
 const vertexShader='varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}'
 const volume=new T.Mesh(quad,new T.ShaderMaterial({
   uniforms,vertexShader,depthTest:false,
   fragmentShader:`
   precision highp sampler3D;
   uniform sampler3D field;
   uniform float mode,wind,flash,coverage,aspect;
   uniform vec3 tint;
   varying vec2 st;
   // Combine billowing low-frequency cells with finer turbulent erosion.
   float cloudMass(vec3 p){
     vec3 q=p*.128+vec3(wind,.175,.39);
     float billow=texture(field,q).r;
     float erosion=texture(field,q*4.1+vec3(.12,wind,0.)).r;
     float height=mode==1.?-2.55:mode==2.?-.45:-1.55;
     float profile=abs(p.y-height)*.077;
     float tower=mode==1.?0.:smoothstep(.9,3.8,abs(p.x))*.095;
     float density=billow+.49*(erosion-.48)-profile+tower-(mode==2.?-.043:.062);
     return density;
   }
   void main(){
     vec3 ray=normalize(vec3((st.x-.5)*aspect,st.y-.67,1.));
     vec4 cloud=vec4(0.);
     float jitter=.3+.4*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
     vec3 sun=normalize(vec3(.78,.71,.27));
     for(int i=0;i<58;i++){
       float d=1.7+(float(i)+jitter)*.179;
       vec3 p=ray*d;
       float mass=cloudMass(p);
       if(mass<.376)continue;
       mass+=.21*(texture(field,p*1.45+wind).r-.48);
       float v=smoothstep(.43,.535,mass)*smoothstep(1.7,3.7,d)*(1.-smoothstep(10.,12.,d));
       if(v<.005)continue;
       float tau=max(0.,cloudMass(p+sun*.18)-.42)*7.
                +max(0.,cloudMass(p+sun*.52)-.42)*6.
                +max(0.,cloudMass(p+sun*1.1)-.42)*4.;
       float direct=exp(-tau*1.42);
       float ambient=smoothstep(-3.1,1.1,p.y);
       vec3 base=mix(vec3(.085,.126,.22),vec3(.31,.38,.51),ambient);
       vec3 light=base+vec3(1.,.82,.58)*direct*(0.72+.19*max(0.,dot(ray,sun)));
       float a=(1.-exp(-v*1.32))*(1.-cloud.a);
       cloud+=vec4(light*tint,1.)*a;
       if(cloud.a>.992)break;
     }
     gl_FragColor=vec4(cloud.rgb/max(cloud.a,.001),cloud.a*coverage);
   }`
 }))
 volume.frustumCulled=false;layer.add(volume)
 const backdrop=new T.Mesh(quad,new T.ShaderMaterial({
   vertexShader,transparent:true,depthWrite:false,toneMapped:false,
   uniforms:{clouds:{value:buffer.texture},pulse:{value:0},stormSide:{value:0}},
   fragmentShader:`varying vec2 st;uniform sampler2D clouds;uniform float pulse,stormSide;
   void main(){
     vec2 pixel=vec2(.65/640.,.65/360.);
     gl_FragColor=.25*(texture2D(clouds,st+pixel)+texture2D(clouds,st-pixel)
       +texture2D(clouds,st+vec2(pixel.x,-pixel.y))+texture2D(clouds,st+vec2(-pixel.x,pixel.y)));
     gl_FragColor.rgb+=vec3(.39,.56,.93)*pulse;
     if(pulse>.01){
       float y=st.y;
       float crack=.016*sin(y*34.)+.006*sin(y*111.)+.003*sin(y*277.)+.0015*sin(y*500.);
       float bolt=st.x-.5-stormSide*(.31-.11*y+crack);
       float fork=bolt+stormSide*(.33*(y-.71)+crack*.9);
       float arc=exp(-abs(bolt)*640.)+.34*exp(-abs(bolt)*47.);
       arc+=.61*exp(-abs(fork)*780.)*step(y,.71)*smoothstep(.48,.66,y);
       gl_FragColor.rgb+=vec3(.71,.85,1.)*arc*pulse*3.*smoothstep(.33,.6,y);
     }

   #include <colorspace_fragment>
   }`
 }))
 backdrop.frustumCulled=false;backdrop.renderOrder=-1000;world.add(backdrop)
 let last=-1,previous,band=0
 return (t,time,pulse)=>{
   backdrop.visible=!!t.cloud
   backdrop.material.uniforms.pulse.value=pulse
   backdrop.material.uniforms.stormSide.value=Math.cos(time*.585)>0?1:-1
   const refresh=previous!==t||uniforms.aspect.value!==innerWidth/innerHeight
   if(!t.cloud||!refresh&&time-last<.04)return
   // Amortise ray marching over successive frames. Flash illumination is
   // composited every frame and never baked into a partially updated region.
   buffer.scissorTest=!refresh
   buffer.scissor.set(0,band*30,640,30)
   band=(band+1)%12
   previous=t;last=time
   uniforms.mode.value=t.id===3?2:t.id===1||t.id===16?1:0
   uniforms.wind.value=time*.00078
   uniforms.tint.value.set(t.fog).lerp(new T.Color(0xffffff),t.id>=15?.15:.64)
   uniforms.coverage.value=t.cloud
   uniforms.aspect.value=innerWidth/innerHeight
   if(t.id===3)uniforms.tint.value.set(0x637ea1)
   renderer.setRenderTarget(buffer);renderer.render(layer,camera);renderer.setRenderTarget(null)
 }
}

// Body-space shading. Textures contain display colours, calculations use linear radiance.
const createPlanet = (() => {
  const surfaces = new Map(), annuli = new Map();
  function sphere(n) {
    if (!surfaces.has(n)) surfaces.set(n,new THREE.SphereGeometry(1,n,n/2));
    return surfaces.get(n);
  }
  const vertex = `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    uniform float spin, polar, offset, relief;
    uniform sampler2D bumpTex;
    varying vec2 uv0;
    varying vec3 pos;
    void main() {
      uv0 = uv - vec2(spin,0.);
      pos = position;
      #ifndef RINGS
        float alt = offset;
        #ifndef AIR
          if (relief > 0.) alt += relief * (texture2D(bumpTex,uv0).r-.5);
        #endif
        pos *= vec3(1.,polar,1.) * (1.+alt);
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos,1.);
      #include <logdepthbuf_vertex>
    }
  `;
  const common = `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec2 uv0;
    varying vec3 pos;
    uniform vec3 lightDir, eye, airColor;
    uniform vec4 eclipsing;
    uniform float polar, exposure, sunRadius, height, time, detail;
    uniform int rings;
    uniform bool withRings;
    uniform sampler2D ringTex;
    vec3 sph(vec3 x){ return x/vec3(1.,polar,1.); }
    float hash21(vec2 a){
      vec3 p=fract(a.xyx*vec3(.1031,.103,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float lattice(vec2 a){
      vec2 i=floor(a), f=fract(a);
      f=f*f*(3.-2.*f);
      return mix(mix(hash21(i), hash21(i+vec2(1.,0.)), f.x),
                 mix(hash21(i+vec2(0.,1.)),hash21(i+1.), f.x), f.y);
    }
    vec3 displayRGB(vec3 x) {
      // Gentle highlight roll-off after photographic exposure compensation
      x=max(x,vec3(0.));
      return pow(min(x,.7)+.30*(1.-exp(-max(x-.7,vec3(0.))/.30)),vec3(.45455));
    }
    float transmission(vec3 p){
      if(eclipsing.w<=0.) return 1.;
      vec3 q=eclipsing.xyz-p;
      float along=dot(q,lightDir);
      if(along<=0.) return 1.;
      float edge=length(q-lightDir*along), s=along*sunRadius;
      float w=eclipsing.w;
      return 1.-min(1.,(w*w)/max(s*s,1e-10)) *
        (1.-smoothstep(abs(w-s),w+s+.00001,edge));
    }
    float band(float r,float a,float b,float w){
      return smoothstep(a-w,a+w,r)*(1.-smoothstep(b-w,b+w,r));
    }
    vec4 ringAt(float r){
      if (r<1.16 || r>2.33) return vec4(0.);
      if(rings==2) {
        float w=clamp(fwidth(r)*.6,.0005,.008);
        float tau=.22*band(r,1.636,1.670,w)+.38*band(r,1.749,1.758,w)
          +.22*band(r,1.788,1.795,w)+.36*band(r,1.854,1.858,w)
          +.41*band(r,1.891,1.896,w)+.72*band(r,1.989,2.001,w);
        return vec4(.53,.56,.58,tau);
      }
      if(withRings) return texture2D(ringTex,vec2((r-1.16)/1.17,.5));
      float tau=.3*band(r,1.23,1.52,.012)+.94*band(r,1.52,1.95,.004)
        +.72*band(r,2.02,2.26,.004)+.38*band(r,2.316,2.32,.003);
      return vec4(.82,.76,.70,1.)*tau*(.93+.07*sin(430.*r));
    }
  `;
  const surface = common + `
    uniform sampler2D dayTex,cloudTex,nightTex,specTex,bumpTex,normalTex;
    uniform bool hasCloud,hasNight,hasSpec,hasBump,hasNormal;
    uniform int mode;
    // Close-up traces through a moving spherical cloud deck, accounting for parallax.
    float cloudLayer(vec2 tc,vec2 slope){
      tc.x+=.000065*time+.002*sin(21.*tc.y+time*.012);
      float f=texture2D(cloudTex,tc+.0024*slope).r;
      if(detail>.72){
        // Integrate a height-varying extinction profile, from low cumulus to cirrus.
        float column=0.;
        for(int j=0;j<7;j++){
          float h=(float(j)+.5)/7.;
          vec2 at=tc+slope*(.00019+.00215*h);
          float mass=texture2D(cloudTex,at).r;
          float profile=smoothstep(.03,.24,h)*(1.-smoothstep(.59,1.,h));
          float density=mass*smoothstep(.02+.26*h,.3+.5*h,mass);
          column+=profile*(.28*mass+.72*density);
        }
        f=mix(f,1.-exp(-.51*column),smoothstep(.72,1.,detail));
      }else if(detail>.1){
        f=.5*f+.29*texture2D(cloudTex,tc+.00155*slope).r+
          .21*texture2D(cloudTex,tc+.0031*slope).r;
      }
      return smoothstep(.034,.88,pow(max(f,.00001),.68));
    }
    // GGX specular distribution with Schlick Fresnel, integrated against a small solar disk.
    float glitter(vec3 n,vec3 v,vec3 l) {
      vec3 h=normalize(v+l);
      float nv=max(dot(n,v),.001), nl=max(dot(n,l),.001);
      float nh=max(dot(n,h),.001), vh=max(dot(v,h),.001);
      float a2=.008, f=.021+.979*pow(1.-min(vh,1.),5.);
      float d=(nh*nh*(a2-1.)+1.);
      return f*a2*nl/(4.*PI*d*d*(nv*.94+.06)*(nl*.94+.06));
    }
    void main(){
      #include <logdepthbuf_fragment>
      vec2 tc=uv0;
      vec3 n=normalize(sph(sph(pos))), v=normalize(eye-pos), l=lightDir;
      vec3 tangent=normalize(vec3(n.z,0.,-n.x)+vec3(1e-7,0.,0.));
      vec3 north=cross(n,tangent);
      float facing=max(.0,dot(n,v)), m=dot(n,l);
      float sun=transmission(pos);
      if(rings!=0 && pos.y*l.y<0.) {
        vec3 hit=pos-l*(pos.y/l.y);
        float tau=ringAt(length(hit.xz)).a;
        sun*=1.-.91*pow(tau,.77);
      }
      if(mode==3 || mode==4) {
        float clouds=mode==3?.003:.012;
        float wave=sin(tc.y*120.+sin(tc.y*37.));
        tc.x+=clouds*(wave*.25+sin(tc.y*35.+time*.08)) * sin(time*.035+tc.y*14.);
        tc.y+=clouds*.32*(lattice(vec2(tc.x*105.+time*.045,tc.y*50.))-.5);
      }
      vec3 day=texture2D(dayTex,tc).rgb;
      vec3 base=pow(day,vec3(2.2));
      vec3 normalSurf=n;
      if(hasNormal && detail>.0){
        vec2 perturb=texture2D(normalTex,tc).rg*2.-1.;
        normalSurf=normalize(n+detail*.85*(tangent*perturb.x+north*perturb.y));
      } else if((mode==0 || mode==2 || hasBump) && detail>0.){
        float elev=hasBump?texture2D(bumpTex,tc).r:dot(day,vec3(.33333));
        vec3 dx=dFdx(pos), dy=dFdy(pos), a=cross(dy,n), b=cross(n,dx);
        float det=dot(dx,a);
        vec3 g=sign(det)*(dFdx(elev)*a+dFdy(elev)*b)/max(abs(det),1.e-13);
        normalSurf=normalize(n-min(1.3,length(g)*.007)*detail*g/max(.001,length(g)));
      }
      float sunlit=max(dot(normalSurf,l),0.)*smoothstep(-.075,.085,m);
      float fill=.0028;
      if(mode==0 || mode==5) sunlit*=1.24/(.40+.60*max(.0,m)+.20*facing);
      if(mode==3 || mode==4) sunlit=pow(max(0.,m),.72)*(.81+.19*facing);
      vec3 rgb=base*(sun*sunlit*1.35+fill);
      // Red, refracted sunlight inside Earth's umbra, approximate extinction.
      if(mode==5 && eclipsing.w>0. && sun<.999){
        vec3 delta=eclipsing.xyz-pos;
        float offset=length(delta-dot(delta,l)*l)/eclipsing.w;
        rgb+=base*vec3(.39,.069,.021)*(.48+offset*1.52)*(1.-sun)*sunlit;
      }
      if(mode==1){
        float sea=hasSpec?texture2D(specTex,tc).r:smoothstep(.03,.20,day.b-day.r);
        rgb*=mix(vec3(1.12,1.10,1.0),vec3(.65,.77,.94),sea);
        if(m>.0) rgb+=vec3(1.,.945,.84)*glitter(normalSurf,v,l)*sea*sun;
        if(hasNight){
          vec3 lights=texture2D(nightTex,tc).rgb;
          rgb+=pow(max(lights-vec3(.02,.025,.074),vec3(.0)),vec3(1.55))*
               .95*(1.-sun*smoothstep(-.14,.095,m))/exposure;
        }
        if(hasCloud){
          vec2 stretch=vec2(.159/max(.12,length(n.xz)),.3183);
          float cloud=cloudLayer(tc,stretch*vec2(dot(tangent,v),dot(north,v))/max(.12,facing));
          if(detail>0. && m>.01){
            float shadow=cloudLayer(tc,stretch*vec2(dot(tangent,l),dot(north,l))/max(.12,m));
            rgb*=1.-.43*shadow;
          }
          float edgeLight=smoothstep(-.16,.045,m)*(max(0.,m)*.96+.12);
          rgb=mix(rgb,vec3(1.,.977,.95)*sun*edgeLight+vec3(.0015,.002,.003),cloud*.96);
        }
      }
      if(mode==2 && detail>0.){
        vec2 drift=vec2(tc.x*22.+time*.025,tc.y*12.);
        float dust=smoothstep(.66,.93,.75*lattice(drift)+.25*lattice(drift*4.6));
        rgb=mix(rgb,vec3(.79,.43,.22)*sun*sunlit,dust*detail*.3);
      }
      if(height>.0){
        float path=1./sqrt(facing*facing+height);
        float depth=height*path;
        float rim=1.-exp(-depth*4.);
        float light=smoothstep(-.19,.33,m)*sun;
        float sunset=smoothstep(-.13,.02,m)*(1.-smoothstep(-.01,.22,m));
        rgb*=exp(-airColor*depth*2.7);
        rgb+=airColor*rim*(.37+.53*rim)*light;
        if(mode==1) rgb+=vec3(1.,.26,.046)*sunset*rim*.43*sun;
      }
      gl_FragColor=vec4(displayRGB(rgb*exposure),1.);
    }
  `;
  const sky = common + `
    void main() {
      #include <logdepthbuf_fragment>
      // Approximate slant optical depth through an exponential atmosphere.
      vec3 dir=normalize(sph(pos-eye)), p=sph(pos);
      vec3 closest=p-dir*dot(p,dir);
      float alt=max(0.,length(closest)-1.);
      float mu=dot(normalize(closest),lightDir);
      float c=dot(dir,lightDir);
      float rayleigh=.75*(1.+c*c);
      float mie=.36/pow(max(.04,1.64-1.60*c),1.5);
      float density=exp(-alt/height)*(1.-smoothstep(height*3.1,height*5.,alt));
      float light=smoothstep(-.21,.30,mu)*transmission(pos);
      vec3 rgb=airColor*rayleigh*.72+min(.60,mie*.048)*vec3(1.,.91,.73);
      gl_FragColor=vec4(displayRGB(rgb*exposure*light),density*.90);
    }
  `;
  const ring = common + `
    void main(){
      #include <logdepthbuf_fragment>
      float r=length(pos.xz);
      vec4 tex=ringAt(r);
      if(tex.a<.004) discard;
      vec3 p=sph(pos), ray=normalize(sph(lightDir)), v=normalize(eye-pos);
      float d=max(.0,-dot(ray,p));
      float sun=smoothstep(.99-d*sunRadius,1.01+d*sunRadius,length(p+d*ray));
      float diffuse=.57+.43*sqrt(abs(lightDir.y));
      if(v.y*lightDir.y<0.) diffuse*=.64;
      float grains=1.;
      if(detail>.15) {
        vec2 p2=vec2(r*1330.,atan(pos.x,pos.z)*1700.+time*9./pow(r,1.5));
        grains+=(lattice(p2)-.5)*.24*detail;
      }
      float forward=pow(max(.0,-dot(v,lightDir)),8.);
      vec3 rgb=tex.rgb*vec3(1.16,1.135,1.055)*grains;
      rgb=rgb*rgb*exposure*(.014+sun*(diffuse+.30*forward));
      gl_FragColor=vec4(displayRGB(rgb),1.-pow(max(0.,1.-tex.a),1./max(.28,abs(v.y))));
    }
  `;
  // Effective scale heights in planet radii and scatter colour in linear space
  const atmospheres = {
    earth:[.007, .095,.40,1.], mars:[.005,.97,.45,.18], venus:[.011,1.,.76,.41],
    jupiter:[.003,.94,.75,.61], saturn:[.004,.97,.84,.59], uranus:[.005,.46,.91,1.],
    neptune:[.005,.23,.55,1.], pluto:[.002,.175,.44,.87], titan:[.018,1.,.53,.135]
  };
  const flatten={earth:.99665,mars:.9941,jupiter:.9351,saturn:.902,uranus:.977,
    neptune:.983,ceres:.926,haumea:.58,phobos:.726,deimos:.75};
  const modes={earth:1,moon:5,mars:2,jupiter:3,saturn:3,venus:4,neptune:3,uranus:3,titan:4};
  const mapNames=['day','night','cloud','spec','bump','normal','ring'];
  return function createPlanet(b,maps){
    const group=new THREE.Group(), id=b.id;
    const [height,r,g,blue]=atmospheres[id] || [0,0,0,0];
    const rings=id==='saturn'?1:id==='uranus'?2:0;
    const u={};
    for (const [k,v] of Object.entries({
      mode:modes[id]||0, rings, time:0, spin:0, offset:0, relief:0,
      height, airColor:new THREE.Vector3(r,g,blue), polar:flatten[id]||1,
      lightDir:new THREE.Vector3(1,0,0), eye:new THREE.Vector3(0,0,4),
      eclipsing:new THREE.Vector4(0,0,0,0), exposure:1, sunRadius:.00465, detail:0
    })) u[k]={value:v};
    const flags={cloud:'hasCloud',night:'hasNight',spec:'hasSpec',bump:'hasBump',normal:'hasNormal',ring:'withRings'};
    for(const k of Object.values(flags)) u[k]={value:false};
    for(const k of mapNames) u[k+'Tex']={value:null};
    function syncMaps(){
      for (const k of mapNames){
        const tex=maps[k]||maps.day, slot=u[k+'Tex'];
        if(tex!==slot.value) {
          if(tex && k!=='ring' && tex.wrapS!==THREE.RepeatWrapping) {
            tex.wrapS=THREE.RepeatWrapping;
            tex.needsUpdate=true;
          }
          slot.value=tex;
        }
        if(flags[k]) u[flags[k]].value=!!maps[k];
      }
    }
    syncMaps();
    const make=(geometry, fragmentShader, opts={})=>{
      const m = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
        vertexShader:vertex, fragmentShader, uniforms:u, ...opts
      }));
      m.material.forceSinglePass=true;
      m.onBeforeRender=(renderer,scene,camera)=>{
        camera.getWorldPosition(u.eye.value);
        group.worldToLocal(u.eye.value);
        if(scene.userData.quality===0) u.detail.value=0;
      };
      group.add(m);
      return m;
    };
    const body=make(sphere(32),surface);
    const shell=height?make(sphere(32),sky,{
      defines:{AIR:1},transparent:true,side:THREE.BackSide,depthWrite:false,
      uniforms:{...u,offset:{value:5*height}}, blending:THREE.AdditiveBlending
    }):null;
    if (rings) {
      if(!annuli.has(rings)) annuli.set(rings,new THREE.RingGeometry(
        rings===1?1.16:1.55, rings===1?2.33:2.06,384,1).rotateX(-Math.PI/2));
      const disc=make(annuli.get(rings),ring,{defines:{RINGS:1},transparent:true,side:THREE.DoubleSide,depthWrite:false});
      disc.renderOrder=1;
      if(rings===1){
        // Tiny independent ice grains sharing the optical density map of the rings.
        let seed=179;
        const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
        const count=matchMedia('(pointer:coarse)').matches?17000:72000;
        const a=new Float32Array(count*3);
        for(let i=0;i<a.length;i+=3){
          a[i]=random()*6.2831853;a[i+1]=1.16+1.17*random();a[i+2]=random();
        }
        const iceGeometry=new THREE.BufferGeometry();
        iceGeometry.setAttribute('position',new THREE.BufferAttribute(a,3));
        const ice=new THREE.Points(iceGeometry,new THREE.ShaderMaterial({
          uniforms:u,transparent:true,depthWrite:false,
          vertexShader:`
            #include <common>
            #include <logdepthbuf_pars_vertex>
            uniform float time, detail;
            uniform sampler2D ringTex;
            uniform vec3 lightDir, eye;
            varying vec4 grain;
            void main(){
              float r=position.y;
              float angle=position.x+.07*time/pow(r,1.5);
              vec3 p=vec3(cos(angle)*r,(position.z-.5)*.003,sin(angle)*r);
              vec4 tex=texture2D(ringTex,vec2((r-1.16)/1.17,.5));
              float sun=smoothstep(.981,1.01,length(p+max(0.,-dot(p,lightDir))*lightDir));
              float nearEye=1.-smoothstep(.05,5.,length(p-eye));
              grain=vec4(tex.rgb*(.62+position.z*.91)*(.11+.89*sun),tex.a*detail*(.19+.57*nearEye));
              gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
              gl_PointSize=(1.+position.z*1.7)*(1.+nearEye*1.6);
              #include <logdepthbuf_vertex>
            }`,
          fragmentShader:`
            #include <common>
            #include <logdepthbuf_pars_fragment>
            varying vec4 grain;
            void main(){
              #include <logdepthbuf_fragment>
              vec2 d=gl_PointCoord-.5;
              gl_FragColor=vec4(grain.rgb,grain.a*(1.-smoothstep(.02,.24,dot(d,d))));
            }`
        }));
        ice.frustumCulled=false;ice.renderOrder=2;
        group.add(ice);
      }
    }
    return {
      group,
      update(t,lod,rotation,sunDir,au,occluder){
        syncMaps();
        u.time.value=t;
        u.spin.value=(rotation/(2*Math.PI))%1;
        u.lightDir.value.copy(sunDir);
        if(occluder) u.eclipsing.value.copy(occluder);
        else u.eclipsing.value.w=0;
        const distance=Math.max(au,.1);
        u.sunRadius.value=.00465047/distance;
        // Solar flux scales as 1/r², with automatic exposure for the outer planets.
        const flux=1/(distance*distance);
        u.exposure.value=flux*Math.pow(distance,1.91);
        u.detail.value=THREE.MathUtils.smoothstep(lod,22,154);
        u.relief.value=maps.bump?u.detail.value*(id==='earth'?.0025:.007):0;
        const segments=lod<4?12:lod<22?32:lod<90?64:lod<320?128:lod<900?192:320;
        body.geometry=sphere(segments);
        if(rings===1)group.children[3].visible=lod>64&&!!maps.ring;
        if(shell){
          shell.visible=lod>12;
          shell.geometry=body.geometry;
        }
      }
    };
  };
})();



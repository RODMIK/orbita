// Procedural photosphere, coronal streamers and magnetic loops.
function createSun() {
  const T = THREE, group = new T.Group();
  let seed = 19384;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;

  // Two channels contain adjacent slices of a periodic 3D noise volume.
  const bytes = new Uint8Array(256 * 256 * 4);
  for (let i=0; i<bytes.length; i+=4) {
    bytes[i] = rand()*256;
    bytes[i+3] = 255;
  }
  for (let y=0; y<256; ++y) for (let x=0; x<256; ++x)
    bytes[4*(x+y*256)+1] = bytes[4*(((x+37)&255)+((y+17)&255)*256)];
  const lattice = new T.DataTexture(bytes, 256, 256);
  lattice.magFilter = lattice.minFilter = T.LinearFilter;
  lattice.wrapS = lattice.wrapT = T.RepeatWrapping;
  lattice.needsUpdate = true;
  const uniforms = {
    lattice: {value:lattice}, seconds: {value:0}, pixels: {value:128}
  };
  const vertexShader = `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vLocal, vSunEye;
    void main() {
      vLocal = position;
      vec3 basis = modelViewMatrix[0].xyz;
      vSunEye = -(modelViewMatrix[3].xyz * mat3(modelViewMatrix)) / dot(basis,basis);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      #include <logdepthbuf_vertex>
    }`;
  const shared = `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform sampler2D lattice;
    uniform float seconds, pixels;
    varying vec3 vLocal, vSunEye;
    float solarNoise(vec3 p) {
      vec3 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      vec2 n = texture2D(lattice,(i.xy+f.xy+vec2(37.,17.)*i.z+.5)/256.).rg;
      return mix(n.r,n.g,f.z);
    }
    float cells(vec3 p) {
      // Narrow darker downflows between bright granules.
      float n = solarNoise(p);
      return smoothstep(.015,.13,abs(n-.5))-.6;
    }`;
  const photosphere = new T.ShaderMaterial({
    uniforms, vertexShader,
    fragmentShader: shared + `
      void main() {
        #include <logdepthbuf_fragment>
        vec3 p=normalize(vLocal);
        float mu=max(0.,dot(p, normalize(vSunEye-vLocal)));
        float limb=pow(mu,.52);
        vec3 col=mix(vec3(1.,.452,.112),vec3(1.,.864,.581),limb);
        if (pixels>6.) {
          float t=seconds*.045;
          vec3 q=p*5.7+vec3(0.,t*.11,3.8);
          vec3 flow=vec3(solarNoise(q),solarNoise(q+16.),solarNoise(q+48.))-.5;
          vec3 c=p+flow*.032;
          float magnet=solarNoise(c*13.7+4.);
          float faculae=smoothstep(.57,.84,magnet)*
            (1.-smoothstep(.43,.69,abs(p.y)));
          float mottling=(solarNoise(c*25.+t*.23)-.5)*.24;
          float spot=0.;
          if (pixels>22.) {
            vec3 g=c*70.0+flow+vec3(.3*t,0.,0.);
            float gran=solarNoise(g);
            float small=solarNoise(g*1.53+vec3(0.,.5*t,0.));
            mottling+=(gran-.5)*.18+(small-.5)*.11;
            spot=faculae*smoothstep(.70,.925,magnet*.48+gran*.34+small*.18);
            faculae*=.36+.64*gran;
            if (pixels>95.) {
              vec3 fine=p*187.+flow*1.8+vec3(gran,small,gran)*.65+t;
              float detail=cells(fine)*.24+(solarNoise(fine*1.63)-.5)*.18;
              if (pixels>450.) detail+=cells(fine*2.7+t*.5)*.18*
                smoothstep(450.,1100.,pixels);
              mottling+=detail*smoothstep(95.,360.,pixels*sqrt(mu));
            }
          }
          col+=vec3(.29,.83,1.25)*mottling;
          col+=vec3(.09,.17,.22)*faculae*(1.55-.65*limb);
          col=mix(col,vec3(.66,.256,.068),smoothstep(.06,.43,spot)*.87);
          col=mix(col,vec3(.185,.055,.022),smoothstep(.37,.72,spot));
        }
        gl_FragColor=vec4(col,1.);
      }`
  });
  const sphereLOD = [12,36,96,192].map(n => new T.SphereGeometry(1,n,n/2+2));
  const surface = new T.Mesh(sphereLOD[2], photosphere);
  group.add(surface);

  // Project the sight line onto its closest approach to the centre.
  // This keeps the glow aligned with the limb even in close flybys.
  const halo = new T.Mesh(new T.SphereGeometry(3.5, 40, 28), new T.ShaderMaterial({
    uniforms, vertexShader, transparent:true, depthWrite:false,
    side:T.BackSide, blending:T.AdditiveBlending,
    fragmentShader:shared+`
      void main() {
        #include <logdepthbuf_fragment>
        vec3 ray=normalize(vLocal-vSunEye);
        vec3 impact=cross(ray,cross(vLocal,ray));
        float r=length(impact);
        float h=max(0.,r-1.);
        float fade=(1.-smoothstep(2.6,3.4,r))*
          (1.-smoothstep(-.4,.15,dot(normalize(vSunEye),ray)));
        vec3 glow=vec3(.29,.154,.064)*exp(-h*2.76)
                 +vec3(.058,.034,.018)*exp(-h*1.15);
        if(h<1.15) {
          float streams=.5, wisps=.45;
          if (pixels>19.) {
            vec3 p=impact/max(.001,r);
            float t=seconds*.031;
            vec3 bend=p+vec3(h*.04,0.,0.)+vec3(0.,h*.21*p.y,0.);
            float a=solarNoise(bend*9.+t);
            float b=solarNoise(bend*36.-t*1.4);
            streams=a*a+b*.34;
            wisps=solarNoise(bend*117.-t*2.1)*.7+solarNoise(bend*267.+t*4.)*.3;
          }
          glow+=vec3(.82,.46,.24)*exp(-h*8.)*(streams*.87+wisps*.21);
          glow+=vec3(1.,.62,.29)*exp(-h*33.)*(wisps*.76+streams*.26);
          glow+=vec3(.64,.22,.076)*exp(-h*135.);
        }
        gl_FragColor=vec4(glow*fade,1.);
      }`
  }));
  group.add(halo);

  // Bundles of coiled plasma filaments. Draw ribbons facing the eye
  // so that a prominence remains visible when seen edge-on.
  const points=[], params=[], idx=[];
  for(let i=0;i<24;i++){
    const lon=i*2.39996, lat=(rand()-.5)*1.01, theta=rand()*Math.PI;
    const radial=new T.Vector3(Math.cos(lon)*Math.cos(lat),Math.sin(lat),Math.sin(lon)*Math.cos(lat));
    const across=new T.Vector3(-Math.sin(lon),0,Math.cos(lon)).applyAxisAngle(radial,theta);
    const side=new T.Vector3().crossVectors(radial,across);
    const power=(i%5===0? .113:.024+.046*rand()), skew=(rand()-.5)*.74;
    for(let j=0;j<7;j++){
      const height=power*(.65+.46*rand()), width=power*(.44+.31*rand());
      const phase=rand()*6.283, base=points.length/3, steps=32;
      for(let k=0;k<=steps;k++){
        const u=k/steps, a=Math.PI*u;
        const pos=radial.clone().multiplyScalar(.993+height*Math.sin(a))
          .addScaledVector(across,width*Math.cos(a)+skew*height*Math.sin(a))
          .addScaledVector(side,height*(.14*Math.sin(a*2+phase)+.09*(j/7-.5)));
        for(const v of [-1,1]){
          points.push(pos.x,pos.y,pos.z);
          params.push(u,v,phase,i);
        }
        const m=base+2*k;
        if (k<steps) idx.push(m,m+1,m+2,m+2,m+1,m+3);
      }
    }
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));
  mesh.setAttribute('filament',new T.Float32BufferAttribute(params,4));
  mesh.setIndex(idx);
  const loops = new T.Mesh(mesh,new T.ShaderMaterial({
    transparent:true, side:T.DoubleSide, depthWrite:false, blending:T.AdditiveBlending,
    uniforms,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 filament;
      uniform float seconds, pixels;
      varying vec4 vFlux;
      void main() {
        float u=filament.x, phase=filament.z;
        float rise=.5+.5*sin(seconds*.21+filament.w*13.6);
        float wave=sin(seconds*.74-10.*u+phase);
        vec3 p=position;
        p+=normalize(p)*(length(p)-1.)*((rise-.48)*.51+wave*.055);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vec3 n=normalMatrix*normalize(p);
        float scale=length(modelViewMatrix[0].xyz);
        vec2 shift=vec2(cos(u*PI),sin(u*PI));
        vec2 outwards=normalize(n.xy+vec2(.0001));
        vec2 edge=mat2(outwards.x,outwards.y,-outwards.y,outwards.x)*shift.yx;
        mv.xy+=edge*scale*filament.y*max(.004,1.2/pixels);
        gl_Position=projectionMatrix*mv;
        vFlux=vec4(u,filament.y,phase,.16+.84*rise*rise);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float seconds;
      varying vec4 vFlux;
      void main() {
        #include <logdepthbuf_fragment>
        float core=exp(-7.*vFlux.y*vFlux.y);
        float f=.62+.38*sin(vFlux.x*22.-seconds*1.9+vFlux.z);
        gl_FragColor=vec4(vec3(1.,.31+.24*core,.115)*core*f*vFlux.w*.69,1.);
      }`
  }));
  loops.material.forceSinglePass=true;
  group.add(loops);
  // Expanding arcs of ejected plasma, staggered across active longitudes.
  const plasma=[],phase=[];
  for(let n=0;n<11;n++){
    const long=n*2.399963, lat=(rand()-.5)*.81;
    const axis=new T.Vector3(Math.cos(long)*Math.cos(lat),Math.sin(lat),Math.sin(long)*Math.cos(lat));
    for(let j=0;j<620;j++){
      plasma.push(...axis.toArray());phase.push(n/11,rand(),rand(),rand());
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(plasma,3));
  geo.setAttribute('pulse',new T.Float32BufferAttribute(phase,4));
  const ejecta=new T.Points(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec4 pulse;
    uniform float seconds,pixels;
    varying float alpha;
    void main(){
      vec3 a=normalize(cross(position,vec3(0.,1.,0.))),b=cross(a,position);
      float t=fract(seconds/33.+pulse.x),f=clamp(t*2.2,0.,1.);
      float phi=(pulse.y-.5)*3.54;
      float radius=(.041+.35*f)*(.81+.19*pulse.z);
      vec3 p=position*(.97+radius*(.37+cos(phi)))+
        radius*(a*(sin(phi)*.33+f*.42)+b*((pulse.w-.5)*.27+.11*sin(phi*4.)));
      alpha=.51*smoothstep(.0,.11,f)*(1.-smoothstep(.19,1.,f));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(pixels*.018,1.3,9.);
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying float alpha;
    void main(){
      #include <logdepthbuf_fragment>
      vec2 p=gl_PointCoord-.5;
      gl_FragColor=vec4(vec3(1.,.26,.04)*alpha*exp(-dot(p,p)*18.),1.);
    }`
  }));
  group.add(ejecta);
  return {
    group,
    update(t,lod){
      uniforms.seconds.value=t;
      uniforms.pixels.value=lod;
      surface.geometry=sphereLOD[lod<5?0:lod<44?1:lod<178?2:3];
      loops.visible=lod>36;ejecta.visible=lod>80;
    }
  };
}


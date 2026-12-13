'use strict';
const $=id=>document.getElementById(id), T=THREE, V=T.Vector3, TAU=2*Math.PI, DEG=TAU/360,AU=149597870.7, epoch=Date.UTC(2000,0,1,12),DAY=86400000;
const clamp=T.MathUtils.clamp, small=()=>innerWidth<=760||innerHeight<=625;
const flags={paths:true,names:true,sat:true,stars:true,belts:true,info:true,hd:true};
let real=false, selected=3, days=(Date.UTC(2026,6,2,14,30)-epoch)/DAY, speed=60, running=true, anim=0, focusShift=0;
const mobile=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<=3;
let quality=Math.min(devicePixelRatio,mobile?1.35:1.75);
const canvas=$('space'), scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.005,9e10);
const ctx=canvas.getContext('webgl2',{alpha:false,antialias:!mobile,powerPreference:'high-performance'});
if(!ctx){$('loading').textContent='Для планетария нужен WebGL 2. Включите аппаратное ускорение браузера.';throw Error('WebGL 2 required')}
const renderer=new T.WebGLRenderer({canvas,context:ctx,logarithmicDepthBuffer:true,antialias:!mobile});
scene.userData.quality=mobile?0:1;
function resize(){renderer.setPixelRatio(quality);renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
resize();addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('loading').hidden=false;$('loading').textContent='Сбой WebGL. Перезагрузите страницу для восстановления сцены.'});
const waiting=new Map(),assets=new Map();
function receive(name,data){
 const im=new Image();
 im.onload=()=>{
   let source=im;
   const auxiliary=['cloudHD','nightHD','normalHD','specHD'].includes(name);
   const limit=Math.min(renderer.capabilities.maxTextureSize,mobile?2048:auxiliary?4096:8192);
   if(im.width>limit){
     source=document.createElement('canvas');source.width=limit;source.height=Math.round(im.height*limit/im.width);
     source.getContext('2d').drawImage(im,0,0,source.width,source.height);
   }
   const tex=new T.Texture(source);tex.needsUpdate=true;
   tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
   waiting.get(name)(tex);waiting.delete(name);
 };
 im.onerror=()=>{waiting.get(name)(null);waiting.delete(name)};
 im.src=data;
}
function load(key){
 if(!assets.has(key))assets.set(key,new Promise(resolve=>{
   waiting.set(key,resolve);
   const script=document.createElement('script');script.src='res/'+key+'.js';
   script.onload=()=>script.remove();script.onerror=()=>{script.remove();resolve(null);console.warn(key)};
   document.head.append(script);
 }));
 return assets.get(key);
}
const baseKeys=b=>{
 let keys={day:b.id};
 if(b.id==='earth')Object.assign(keys,{night:'night',cloud:'cloud',normal:'normal',spec:'spec'});
 if(['moon','mars','mercury','ceres','pluto'].includes(b.id))keys.normal=b.id+'Normal';
 if(b.id==='moon')keys.bump='moonBump';
 if(b.id==='saturn')keys.ring='ring';
 return keys;
};
const objects=bodies.map((b,i)=>{
 const maps={}, obj=i?createPlanet(b,maps):createSun(),g=obj.group;
 if(i===3)g.rotation.x=-b.tilt*DEG;
 else g.rotation.z=(b.tilt>90?b.tilt-180:b.tilt)*DEG;
 scene.add(g);
 const tag=document.createElement('button');tag.className='marker';tag.textContent=b.name;tag.hidden=true;
 tag.onclick=()=>go(i);$('markers').append(tag);
 return {b,i,obj,g,maps,low:{},tag,keys:i?baseKeys(b):{},pos:new V(),actual:new V(),screen:new V(),R:1,dist:0,pix:0};
});
const texturesReady=Promise.all(objects.flatMap(o=>Object.entries(o.keys).map(async([k,id])=>{
 const tex=await load(id);
 if(!tex)throw Error('Нет файла res/'+id+'.js');
 o.maps[k]=o.low[k]=tex;
})));
let hiVersion=0,hiMode='';
function textures(){
 const o=objects[selected], mode=!flags.hd||!o||!selected?'off':selected+'-'+(o.pix>520&&!mobile?'ultra':'hd');
 if(mode===hiMode)return;
 hiMode=mode;const token=++hiVersion;
 for(const x of objects)for(const [k,tex] of Object.entries(x.maps)){
   if(tex!==x.low[k] && (x!==o||mode==='off'||(mode.endsWith('hd')&&x.i===3&&k!=='day'))){
     x.maps[k]=x.low[k];tex.dispose();assets.delete(x.keys[k]+'HD');
     for(const m of x.g.children){const s=m.material.uniforms[k+'Tex'];if(s)s.value=x.low[k]}
   }
 }
 if(mode==='off')return;
 (async()=>{
 for(const [k,id] of Object.entries(o.keys)){
   if(o.i===3 && k!=='day' && (!mode.endsWith('ultra')||((k==='normal'||k==='spec')&&(navigator.deviceMemory||4)<8)))continue;
   if(mobile && o.low[k].image.width>=2048)continue;
   if(o.maps[k]!==o.low[k])continue;
   const key=id+'HD',tex=await load(key);
   if(token!==hiVersion){if(o!==objects[selected]||!flags.hd){tex?.dispose();assets.delete(key)}return}
   if(tex)o.maps[k]=tex;
 }
 })();
}
const demoR=[9,.74,1.08,1.18,.88,3.8,3.12,2.1,2.04,.62,.43,.48,.47,.54];
function demoA(a){return 12+28*Math.log(1+1.67*a)}
function setScale(){
 for(const o of objects){
   const {i,b}=o;
   o.R=real?b.radius:(demoR[i]??Math.max(.09,.36*Math.pow(b.radius/1737,.46)));
   o.g.scale.setScalar(o.R);
   o.factor=real||i===0?1:b.parent===0?demoA(b.a/AU)/b.a:
      (b.id==='moon'?5.15:(demoR[b.parent]*(1.55+Math.sqrt(b.a/bodies[b.parent].radius)*.87)))/b.a;
 }
 for(const p of paths)p.last=-Infinity;
 belts.forEach(item=>item.visible=item.userData.real===real);
}
function positions(){
 for(const o of objects){
   const b=o.b;
   o.actual.fromArray(orbit(b,days));
   o.pos.copy(o.actual).multiplyScalar(o.factor);
   if(b.parent>0){o.actual.add(objects[b.parent].actual);o.pos.add(objects[b.parent].pos)}
   o.g.position.copy(o.pos);
 }
}
function shadow(o,sun){
 if(!flags.sat)return null;
 let best=Infinity,cast=null;
 for(const x of objects){
   if(x.b.parent!==o.i && x.i!==o.b.parent || !x.i)continue;
   const d=x.actual.clone().sub(o.actual),along=d.dot(sun);
   if(along<=0)continue;
   const gap=d.clone().addScaledVector(sun,-along).length()-x.b.radius;
   if(gap>o.b.radius+along*695700/o.actual.length()||gap>=best)continue;
   best=gap;
   d.applyQuaternion(o.g.quaternion.clone().invert()).divideScalar(o.b.radius);
   cast=new T.Vector4(d.x,d.y,d.z,x.b.radius/o.b.radius);
 }
 return cast;
}
// Sky at infinity. The star catalogue here is synthetic.
let seed=361;function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const sky=new T.Group();scene.add(sky);
const galaxy=new T.Mesh(new T.SphereGeometry(4e10,64,32),new T.ShaderMaterial({
 uniforms:{skyMap:{value:null}},side:T.BackSide,depthWrite:false,depthTest:false,
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999;}',
 fragmentShader:'varying vec2 v;uniform sampler2D skyMap;void main(){vec3 c=texture2D(skyMap,v).rgb;gl_FragColor=vec4(vec3(.004,.009,.021)+pow(c,vec3(1.09))*vec3(.78,.86,1.04),1.);}'
}));galaxy.rotation.set(-.1,1.2,-.48);galaxy.renderOrder=-10;galaxy.frustumCulled=false;sky.add(galaxy);
load(mobile||navigator.deviceMemory<8?'sky':'skyHD').then(t=>{galaxy.material.uniforms.skyMap.value=t});
const stars=[],colors=[];
for(let i=0;i<19000;i++){
 const a=rand()*TAU,y=rand()*2-1,r=Math.sqrt(1-y*y),l=.1+.88*rand()**5;
 stars.push(r*Math.cos(a)*3e10,y*3e10,r*Math.sin(a)*3e10);
 colors.push(l*(.62+rand()*.45),l*(.82+.17*rand()),l*(.77+.4*rand()));
}
function geom(points,cols){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 if(cols)g.setAttribute('color',new T.Float32BufferAttribute(cols,3));return g;
}
const sparks=new T.Points(geom(stars,colors),new T.ShaderMaterial({
 vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
 vertexShader:`#include <common>
 #include <logdepthbuf_pars_vertex>
 varying vec3 v;uniform float dpr;
 void main(){v=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 gl_PointSize=dpr*(1.25+2.55*pow(color.g,4.));
 #include <logdepthbuf_vertex>
 }`,
 fragmentShader:`#include <common>
 #include <logdepthbuf_pars_fragment>
 varying vec3 v;
 void main(){
 #include <logdepthbuf_fragment>
 vec2 t=gl_PointCoord-.5;gl_FragColor=vec4(v,exp(-dot(t,t)*16.));}`,uniforms:{dpr:{value:quality}}
}));sparks.frustumCulled=false;sky.add(sparks);
const paths=[];
for(const o of objects.slice(1)){
 const n=o.b.parent?160:560,line=new T.LineLoop(geom(new Float32Array(3*n)),new T.LineBasicMaterial({color:o.i===3?0x72c6ff:0x9cb8da,transparent:true,depthWrite:false}));
 line.frustumCulled=false;scene.add(line);paths.push({o,line,last:-Infinity,n});
}
function updatePaths(){
 for(const p of paths){
  const {line,o,n}=p,b=o.b,parent=objects[b.parent],a=b.a*o.factor;
  const dist=camera.position.distanceTo(parent.pos);
  const close=selected!==-1&&radiusNow<objects[selected].R*10&&pan.length()<objects[selected].R*8;
  line.visible=flags.paths && (b.parent?flags.sat&&dist<a*22&&(selected===b.parent||selected===o.i||!close):!close);
  if(!line.visible)continue;
  if(Math.abs(days-p.last)>(b.id==='moon'?.075:300)){
    const pos=line.geometry.attributes.position;
    for(let j=0;j<n;j++){let v=orbit(b,days,j*TAU/n);pos.setXYZ(j,...v.map(z=>z*o.factor))}
    pos.needsUpdate=true;p.last=days;
  }
  line.position.copy(parent.pos);
  line.material.opacity=b.parent?.095:o.i>8?.12:o.i===3?.56:.29;
 }
}
// Radial bands have independent mean motions and vertical scatter.
const belts=[];
for(const metric of [false,true])for(const outer of [false,true])for(let j=0;j<9;j++){
 const buf=[],color=[],count=outer?1150:800;
 const mid=outer?31+(j+.5)*2.1:2.08+(j+.5)*.136;
 for(let i=0;i<count;i++){
   const a=mid+(rand()-.5)*(outer?2.1:.136),r=metric?a*AU:demoA(a),ang=rand()*TAU;
   const h=(rand()+rand()+rand()-1.5)*(outer?.115:.065);
   buf.push(r*Math.cos(ang),r*h,r*Math.sin(ang));
   const l=.08+.72*rand()**2;color.push(l,l*.93,l*.88);
 }
 const dust=new T.Points(geom(buf,color),new T.PointsMaterial({vertexColors:true,transparent:true,opacity:mobile?.24:.42,depthWrite:false,size:1.22,sizeAttenuation:false}));
 dust.userData={real:metric,period:365.25*mid**1.5};belts.push(dust);scene.add(dust);
}
const comets=[
 {a:17.834*AU,e:.96714,inc:162.26,L:169.75,peri:169.75,node:58.42,epoch:-5074,period:27509,parent:0},
 {a:2.215*AU,e:.8483,inc:11.78,L:347.7,peri:347.7,node:334.57,epoch:8695,period:1205,parent:0}
].map(b=>{
 const tail=[];
 for(let i=0;i<700;i++){const u=rand()**2;tail.push((rand()+rand()-1)*u*.13,(rand()+rand()-1)*u*.13,u)}
 const p=new T.Points(geom(tail),new T.PointsMaterial({color:0xb1e1ff,transparent:true,opacity:.28,size:1.6,sizeAttenuation:false,depthWrite:false,blending:T.AdditiveBlending}));
 scene.add(p);return {p,b};
});
function updateDust(){
 for(const d of belts){
   d.visible=flags.belts&&d.userData.real===real&&(selected<0||radiusNow>objects[selected].R*15);
   if(d.visible)d.rotation.y=days*TAU/d.userData.period;
 }
 for(const {p,b} of comets){
   const pos=new V().fromArray(orbit(b,days)),a=pos.length()/AU;
   p.visible=flags.belts&&a<5&&(selected<0||radiusNow>objects[selected].R*15);
   if(!p.visible)continue;
   p.position.copy(pos).normalize().multiplyScalar(real?a*AU:demoA(a));
   p.lookAt(p.position.clone().multiplyScalar(2));p.scale.setScalar((real?.18*AU:8)/Math.max(1,a));
   p.material.opacity=.36/(1+a*.6);
 }
}
let yaw=0,pitch=0,radiusNow=1,goal=1,flight=null,pan=new V(),anchor=new V(),keys=new Set();
function ball(y,p,r){return new V(Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)).multiplyScalar(r)}
function updateView(i,instant=false){
 const o=objects[i],v=o?.actual.clone().negate()||new V();
 let angle=o&&i?Math.atan2(v.x,v.z)+.94:.25;
 if(i===9)angle-=1.86;
 if(i===3&&innerWidth/innerHeight<.76)angle-=.235;
 const elevation=i<0?.73:i===6?.47:i===7?.31:i===3?(innerWidth/innerHeight<.76?.46:.36):i===9?.52:.17;
 const aspect=innerWidth/innerHeight,frac=Math.min(small()?.255:.314,aspect*(small()?.354:.282));
 const scale=i===6?1.78:i===7?1.38:1;
 goal=o?o.R*Math.sqrt(1+(scale/(2*frac*Math.tan(camera.fov*DEG/2)))**2):
      (real?40*AU:152)/Math.tan(camera.fov*DEG/2)*Math.max(.78,1.01/aspect);
 const prev=selected;
 const target=o?o.pos:new V(),start=camera.position.clone();
 const oldLook=anchor.clone(),oldDir=camera.position.clone().sub(oldLook).normalize();
 selected=i;pan.set(0,0,0);
 yaw=angle;pitch=elevation;
 if(instant){radiusNow=goal;flight=null}
 else flight={t:0,prev,start,oldLook,oldDir,from:radiusNow,span:start.distanceTo(target),source:objects[prev]?.pos.clone()};
}
function aim(dt){
 const o=objects[selected];
 anchor.copy(o?o.pos:new V()).add(pan);
 const dir=ball(yaw,pitch,1);
 if(flight){
   let f=flight;f.t+=dt/(f.prev===selected?.7:1.48);
   const t=Math.min(1,f.t),u=t*t*(3-2*t);
   const shift=f.source?objects[f.prev].pos.clone().sub(f.source):new V();
   anchor.lerp(f.oldLook.clone().add(shift),1-u);
   const d=f.oldDir.clone().lerp(dir,u).normalize();
   radiusNow=Math.exp(Math.log(f.from)*(1-u)+Math.log(goal)*u);
   if(f.prev!==selected){
     const peak=Math.max(f.span*.52,f.from,goal);
     radiusNow=Math.exp(Math.log(peak)+(t<.48?Math.log(f.from/peak)*(1-t/.48)**2:Math.log(goal/peak)*((t-.48)/.52)**2));
   }
   camera.position.copy(anchor).addScaledVector(d,radiusNow);
   if(t>=1)flight=null;
 }else{
   radiusNow+=(goal-radiusNow)*(1-Math.exp(-dt*12));
   camera.position.copy(anchor).addScaledVector(dir,radiusNow);
 }
 camera.lookAt(anchor);
 const margin=flags.info&&!$('ui').hidden&&o&&!small()?Math.min(.185,Math.max(.101,188/innerWidth)):0;
 focusShift+=(margin-focusShift)*(1-Math.exp(-dt*9));
 camera.setViewOffset(innerWidth,innerHeight,-focusShift*innerWidth,innerHeight*(small()?.034:.058),innerWidth,innerHeight);
 camera.updateMatrixWorld();sky.position.copy(camera.position);sky.visible=flags.stars;
}
function stopFlight(){
 if(!flight)return;
 const d=camera.position.clone().sub(anchor);yaw=Math.atan2(d.x,d.z);pitch=Math.asin(d.y/d.length());
 pan.copy(anchor).sub(objects[selected]?.pos||new V());goal=radiusNow;flight=null;
}
function zoom(f){
 stopFlight();const r=objects[selected]?.R||0;
 goal=clamp(goal*f,r?r*1.014:real?50:.015,real?3e10:2100);
}
function drawObjects(){
 const height=innerHeight,width=innerWidth,focal=height/(2*Math.tan(camera.fov*DEG/2));
 const labels=[],draw=[];
 for(const o of objects){
   const {b,i,g,pos,R}=o;
   o.dist=pos.distanceTo(camera.position);o.pix=R*focal/o.dist;
   o.screen.copy(pos).project(camera);
   const s=o.screen,px=o.pix;
   const front=s.z<1&&s.z>-1&&Math.abs(s.x)<1+5*px/width&&Math.abs(s.y)<1+5*px/height;
   const active=objects[selected],root=active&&(active.b.parent>0?active.b.parent:selected);
   const nearby=!real&&active&&pan.length()<active.R*8&&radiusNow<active.R*10&&!flight;
   const remote=nearby&&i!==root&&(root===0||b.parent!==root)&&i!==0;
   const allow=(b.parent<=0||flags.sat)&&!remote;
   g.visible=front&&allow&&(px>.27||i===0);
   o.hit=front&&allow;
   o.x=(1+s.x)*width/2;o.y=(1-s.y)*height/2;
   if(g.visible){
     if(!i){g.rotation.y=days*TAU/b.spin; o.obj.update(anim,px)}
     else{
      const sun=o.actual.clone().normalize().negate();
      const occ=px>3?shadow(o,sun):null;
      sun.applyQuaternion(g.quaternion.clone().invert());
      // Approximate initial prime meridians. Use sidereal time for Earth.
      let rot=TAU*((days/b.spin)%1)+({3:280.46*DEG,5:-2.331,8:-5.626,9:2.615}[i]||0);
      if(b.parent>0){
        const back=objects[b.parent].actual.clone().sub(o.actual).applyQuaternion(g.quaternion.clone().invert());
        rot=Math.atan2(-back.z,back.x);
      }
      o.obj.update(anim,px,rot,sun,o.actual.length()/AU,occ);
     }
     draw.push(o);
   }
   o.tag.hidden=true;
   if(!o.hit||!flags.names||$('ui').hidden||i===selected||b.parent>0&&(px<2||selected<0)||selected>=0&&radiusNow<objects[selected].R*12&&px<3)continue;
   labels.push(o);
 }
 const occupied=[];
 for(const o of labels){
   if(draw.some(a=>a.dist<o.dist&&Math.hypot(a.x-o.x,a.y-o.y)<a.pix+4)){o.hit=false;continue}
   let x=o.x+Math.max(3,o.pix)+2,y=o.y-12;
   if(x>width-82)x=o.x-Math.max(3,o.pix)-78;
   if(o.i>0&&o.i<=8){
     for(const shift of [0,-24,24,-48,48]){
       const top=y+shift;
       if(top<55||top>height-(small()?125:158))continue;
       if(!occupied.some(p=>Math.abs(p[0]-x)<80&&Math.abs(p[1]-top)<23)){y=top;break}
     }
   }
   if(x<0||x>width-68||y<60||y>height-144||occupied.some(p=>Math.abs(p[0]-x)<80&&Math.abs(p[1]-y)<23))continue;
   occupied.push([x,y]);o.tag.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';o.tag.hidden=false;
 }
}
function pick(x,y){
 let hit=objects.filter(o=>o.hit&&Math.hypot(o.x-x,o.y-y)<Math.max(o.pix,10))
 .sort((a,b)=>a.dist-b.dist)[0];
 if(hit)go(hit.i);
}
function move(dx,dy,depth=0){
 const d=new V(-dx,dy,-depth).applyQuaternion(camera.quaternion);
 pan.addScaledVector(d,radiusNow*.7/innerHeight);
}
let pointers=new Map(),drag=false,origin,prevPinch=0;
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);origin=[e.clientX,e.clientY];drag=pointers.size>1;prevPinch=0;
};
canvas.onpointermove=e=>{
 const a=pointers.get(e.pointerId);if(!a)return;
 const x=e.clientX,y=e.clientY; pointers.set(e.pointerId,[x,y]);
 if(Math.hypot(x-origin[0],y-origin[1])>4)drag=true;
 if(!drag)return;
 stopFlight();
 if(pointers.size===2){
   const [c,b]=[...pointers.values()],d=Math.hypot(b[0]-c[0],b[1]-c[1]);
   if(prevPinch&&d>0)zoom(prevPinch/d);prevPinch=d;
   move((x-a[0])*.5,(y-a[1])*.5);
 }else if(e.buttons===2||e.shiftKey||e.buttons===4)move(x-a[0],y-a[1]);
 else{yaw-=(x-a[0])*.005;pitch=clamp(pitch+(y-a[1])*.005,-1.568,1.568)}
};
canvas.onpointerup=e=>{pointers.delete(e.pointerId);if(!drag&&e.button===0)pick(e.clientX,e.clientY)};
canvas.onpointercancel=e=>pointers.delete(e.pointerId);
canvas.oncontextmenu=e=>e.preventDefault();canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.00125,-.65,.65)))};
function keyboard(dt){
 if(!keys.size)return;
 const val=(a,b)=>+keys.has(a)-+keys.has(b);
 stopFlight();const q=dt*innerHeight*(keys.has('ShiftLeft')?2:.65);
 move(q*val('KeyA','KeyD'),q*val('KeyE','KeyQ'),q*val('KeyW','KeyS'));
 yaw+=dt*val('ArrowRight','ArrowLeft');pitch=clamp(pitch+dt*val('ArrowUp','ArrowDown'),-1.566,1.566);
}
let lastTime=0,lastUi=0,measure=0,frames=0;
const minDays=(Date.UTC(1800,0,1)-epoch)/DAY,maxDays=(Date.UTC(2051,0,1)-epoch)/DAY-1/86400;
function frame(now){
 const dt=lastTime?Math.min((now-lastTime)/1000,.15):0;lastTime=now;
 if(running){
   days+=dt*speed/86400;anim+=dt*Math.sign(speed)*Math.min(4,.7+Math.log10(Math.abs(speed)+1)*.2);
   if(days>maxDays||days<minDays){days=clamp(days,minDays,maxDays);running=false;controls();toast('Граница диапазона 1800–2050')}
 }
 positions();keyboard(dt);aim(dt);updatePaths();updateDust();drawObjects();textures();
 if(now-lastUi>130){showTime();lastUi=now}
 renderer.render(scene,camera);
 if(!flight&&dt>0){
   measure+=dt;frames++;
   if(frames>90){
     const fps=frames/measure;let q=quality;
     if(fps<42)q=Math.max(.75,quality-.15);
     if(fps>58)q=Math.min(devicePixelRatio,mobile?1.35:1.75,quality+.1);
     if(q!==quality){quality=q;resize();sparks.material.uniforms.dpr.value=q}
     measure=frames=0;
   }
 }
 requestAnimationFrame(frame);
}
async function start(){
 try{
   await texturesReady;setScale();positions();updateView(3,true);focusShift=small()?0:Math.min(.185,Math.max(.101,188/innerWidth));
   setup();frame(performance.now());$('loading').hidden=true;
 }catch(e){console.error(e);$('loading').textContent='Не удалось открыть модель. '+e.message+' Проверьте, что папка res находится рядом с index.html.'}
}







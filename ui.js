'use strict';
const shapes={
 orbit:'<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="11" ry="6" transform="rotate(-35 12 12)"/><circle cx="19" cy="5" r="1.6" fill="currentColor"/>',
 scale:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M4 4l16 16 M4 20l5-5 M15 9l5-5',
 layers:'M12 3 2 8l10 5 10-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.4c-1.6.9-1.6 1.4-1.6 2.6M12 17v.2"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6 M12 7v.4"/>',
 full:'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5',
 shrink:'M8 4v5H3 M16 4v5h5 M16 20v-5h5 M8 20v-5H3',
 plus:'M5 12h14 M12 5v14',minus:'M5 12h14',close:'M5 5l14 14 M5 19 19 5',down:'M6 9l6 6 6-6',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 focus:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5 M12 17v5 M2 12h5 M17 12h5"/><circle cx="12" cy="12" r="1"/>',
 grid:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4 M16 3v4 M3 10h18 M8 14h2 M14 14h2 M8 17h2"/>',
 realtime:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 eye:'<path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 back:'M12 6l-7 6 7 6 M20 6l-7 6 7 6',forward:'M4 6l7 6-7 6 M12 6l7 6-7 6',
 pause:'<path d="M9 6v12M15 6v12" stroke-width="3.1"/>',play:'<path d="M7 5l11 7-11 7z" fill="currentColor"/>',
 diameter:'<circle cx="12" cy="12" r="9"/><path d="M5 19 19 5"/>',
 mass:'<path d="M6 9h12l3 11H3z"/><circle cx="12" cy="6" r="3"/>',
 temp:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0 M12 17v-6 M17 6h2 M17 10h2',
 gravity:'M12 3v13 M7 11l5 5 5-5 M4 21q8-3 16 0',
 distance:'M3 8v8 M21 8v8 M6 12h12 M9 9l-3 3 3 3 M15 9l3 3-3 3',
 speed:'M3 18a10 10 0 1 1 18 0 M12 14l5-5 M6 14H4 M9 9 7 7 M12 6v2 M18 14h2',
 turn:'M3 9a9 9 0 1 1 0 6 M3 4v5h5 M12 7v5l3 2',
 moon:'M19 16A9 9 0 0 1 9 4a9 9 0 1 0 10 12Z'
};
function icon(key){const v=shapes[key];return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(v[0]==='<'?v:'<path d="'+v+'"/>')+'</svg>'}
document.querySelectorAll('[data-i]').forEach(x=>{x.insertAdjacentHTML('afterbegin',icon(x.dataset.i));if(x.title)x.setAttribute('aria-label',x.title)});
const pop=$('pop'),dialog=$('dialog'),dates=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const rates=[-31557600,-2592000,-604800,-86400,-3600,-60,-1,1,60,3600,86400,604800,2592000,31557600];
const names={1:'1×',60:'1 мин/с',3600:'1 ч/с',86400:'1 сут/с',604800:'7 сут/с',2592000:'30 сут/с',31557600:'1 год/с'};
const fmt=(n,d=1)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d});
function duration(day){
 const d=Math.abs(day),min=Math.round(d*1440);
 return d>=730?fmt(d/365.25,2)+' г.':d>=2?fmt(d,2)+' сут':Math.floor(min/60)+' ч '+min%60+' мин';
}
function rateName(r){return (r<0?'−':'')+names[Math.abs(r)]}
let toastTimer;
function toast(text){$('toast').hidden=false;$('toast').textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2400)}
function thumb(i){
 const b=bodies[i],el=document.createElement('span');el.className='thumb '+b.id;
 if(i)el.style.backgroundImage='url("'+objects[i].low.day.image.src+'")';return el;
}
function bodyButton(i,extra=false){
 const el=document.createElement('button');el.className='body';el.dataset.index=i;
 el.append(thumb(i)); const text=document.createElement('span');text.textContent=bodies[i].name;
 if(extra&&bodies[i].parent>0){const s=document.createElement('small');s.textContent=bodies[bodies[i].parent].name;text.append(s)}
 el.append(text);el.onclick=()=>go(i);return el;
}
function controls(){
 $('rate').firstElementChild.textContent=rateName(speed);
 $('play').innerHTML=icon(running?'pause':'play');$('play').title=running?'Пауза (пробел)':'Запустить (пробел)';
 $('scaleName').textContent=real?'Реальный':'Наглядный';
 $('overview').classList.toggle('on',selected<0);
}
function showTime(){
 const t=new Date(epoch+days*DAY);
 $('dateText').textContent=dates.format(t).replace(/ г\.$/,'');$('clock').textContent=t.toISOString().slice(11,19);
 if(selected>=0&&!$('info').hidden)facts($('facts'));
}
function facts(target){
 const b=bodies[selected],o=objects[selected],dist=o.actual.length(),moon=b.parent>0;
 const r=moon?o.actual.distanceTo(objects[b.parent].actual):dist;
 const v=selected?Math.sqrt((moon?6.6743e-20*massValue(bodies[b.parent].mass):132712440018)*(2/r-1/b.a)):0;
 const values=[
 ['diameter','Диаметр',fmt(b.radius*2,b.radius<100?1:0)+' км'],['mass','Масса',b.mass],['temp','Температура',b.temp],['gravity','Гравитация',fmt(b.gravity,4)+' м/с²'],
 ['distance',selected?'До Солнца':'До Земли',fmt((selected?dist:objects[3].actual.length())/1e6,1)+' млн км'],
 ...(selected?[['speed','Скорость',fmt(v,2)+' км/с']]:[]),
 ['turn','Вращение',duration(b.spin)],
 ...(selected?[['orbit',moon?'Оборот':'Год',duration(b.period)]]:[['orbit','Планеты','8']]),
 ...(!moon&&selected?[['moon','Спутники',b.moons]]:[])];
 const html=values.map(([k,a,c])=>'<div class="row">'+icon(k)+a+'<strong>'+c+'</strong></div>').join('');
 if(target.dataset.current!==html){target.innerHTML=html;target.dataset.current=html}
}
function massValue(s){
 const [m,e]=s.split(' × 10');return parseFloat(m.replace(',','.'))*10**Number(e.split(' ')[0].split('').map(v=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(v)).join(''));
}
function tab(open){
 $('satlist').hidden=!open;$('facts').hidden=open;
 $('moonsTab').classList.toggle('active',open);$('factsTab').classList.toggle('active',!open);
}
function info(){
 const b=bodies[selected];
 $('info').hidden=!b||!flags.info;$('show').hidden=!b||flags.info;
 if(!b)return;
 $('show').innerHTML=icon('info')+b.name;
 $('kind').textContent=b.kind;
 $('object').textContent=b.name;$('object').style.fontSize=b.name.length>6?'clamp(39px,3.8vw,60px)':'';
 const list=objects.filter(o=>b.parent>0?o.i===b.parent:o.b.parent===selected);
 $('moonsTab').hidden=!list.length;
 $('moonsTab').textContent=b.parent>0?'Планета':selected===0?'Планеты':'Спутники · '+list.length;
 $('satlist').replaceChildren(...list.map(o=>{const el=bodyButton(o.i);el.insertAdjacentHTML('beforeend',icon('right'));return el}));
 tab(false);facts($('facts'));
}
function go(i,instant=false){
 dialog.close();pop.hidden=true;
 if(bodies[i]?.parent>0)flags.sat=true;
 updateView(i,instant);info();controls();
 for(const x of $('rail').children){
   const active=+x.dataset.index===i;x.classList.toggle('active',active);
   if(active)x.scrollIntoView({block:'nearest',inline:'center',behavior:instant?'instant':'smooth'});
 }
}
function cycle(dir){go((selected<0?0:(selected+dir+10)%10))}
function modal(title,html=''){
 pop.hidden=true;$('modalTitle').textContent=title;$('contents').innerHTML=html;
 dialog.showModal();dialog.scrollTop=0;return $('contents');
}
function catalog(){
 const el=modal('Каталог объектов','<input id="find" placeholder="Название объекта" aria-label="Найти объект">');
 for(const [a,b,t] of [[0,9,'Солнце и планеты'],[9,14,'Карликовые планеты'],[14,bodies.length,'Спутники']]){
   const section=document.createElement('section'),grid=document.createElement('div');grid.className='list';
   section.innerHTML='<h3>'+t+'</h3>';section.append(grid);el.append(section);
   for(let j=a;j<b;j++)grid.append(bodyButton(j,true));
 }
 $('find').oninput=e=>{const search=e.target.value.trim().toLowerCase().replaceAll('ё','е');
   for(const x of el.querySelectorAll('.body'))x.hidden=!x.textContent.toLowerCase().replaceAll('ё','е').includes(search);
   for(const x of el.querySelectorAll('section'))x.hidden=!x.querySelector('.body:not([hidden])');
 };if(!small())$('find').focus();
}
function help(){
 modal('Управление',`
 <p><b>Вращение камеры</b> — потяните мышью или пальцем. Для приближения используйте колесо, щипок или кнопки + и −.</p>
 <p><b>Свободное движение</b> — правая кнопка мыши или два пальца для сдвига, WASD для полёта, Q и E для высоты. Стрелки вращают камеру. R возвращает вид к объекту.</p>
 <p><b>Выбор</b> — нажмите на планету, её подпись или миниатюру. Все 35 объектов собраны в каталоге справа от миниатюр.</p>
 <p><b>0</b> — обзор системы, <b>1–8</b> — планеты, <b>9</b> — Плутон. Пробел — пауза. I — сведения, H — интерфейс, F — полный экран.</p>
 <h3>Время и масштаб</h3>
 <p>Нажмите дату, чтобы выбрать момент UTC или пример затмения. «Сейчас» синхронизирует часы и возвращает скорость 1×. Отрицательные значения перематывают время назад.</p>
 <p>В наглядном режиме тела увеличены, а расстояния сжаты по отдельности для каждой орбиты. В реальном режиме размеры и расстояния приведены к единому масштабу. Для поиска маленьких тел оставьте названия включёнными. В наглядном режиме крупный план скрывает далёкие планеты.</p>
 <h3>Точность</h3>
 <p>Использованы приближённые элементы <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html" target="_blank">NASA/JPL</a> для 1800–2050 годов. Ориентация полюсов, орбиты спутников и карликовых планет упрощены. Лунная орбита рассчитана по сокращённому ряду. Тени вычисляются в реальных пропорциях, даже в наглядном режиме. Модель не предназначена для прогноза затмений.</p>
 <p>Вращение указано относительно звёзд. Для спутников скорость и период относятся к движению вокруг планеты. Температуры ориентировочные. В параметрах приведено общее число известных спутников по данным на август 2026 года, на вкладке — доступные в модели.</p>
 <p>Облака, солнечная активность, звёздные точки, пояса и кометы визуализированы приближённо. Экспозиция автоматически компенсирует ослабление света. Для Хаумеа, Макемаке и Эриды использованы художественные поверхности.</p>
 <p>Камера открывается над Землёй 2 июля 2026 года в 14:30 UTC, скорость — одна минута за секунду. На некоторых картах области, для которых нет подробных снимков, показаны условно.</p><h3>Материалы</h3><p><a href="https://www.solarsystemscope.com/textures/" target="_blank">Solar System Scope</a> · CC BY 4.0, NASA/GSFC, <a href="https://github.com/CelestiaProject/CelestiaContent" target="_blank">Celestia</a> и авторы карт. <a href="credits.txt" target="_blank">Полные сведения и лицензии</a>.</p>`);
}
function mobileFacts(){
 if(!small()||selected<0)return;
 const el=modal(bodies[selected].name);const box=document.createElement('div');el.append(box);facts(box);
 if(!$('moonsTab').hidden){el.insertAdjacentHTML('beforeend','<h3>'+$('moonsTab').textContent+'</h3>');
 for(const x of $('satlist').children)el.append(bodyButton(+x.dataset.index))}
}
function menu(id,title,draw){
 const owner=$(id);
 if(!pop.hidden&&pop.dataset.owner===id){pop.hidden=true;return}
 pop.hidden=false;pop.dataset.owner=id;pop.innerHTML='<h3>'+title+'</h3>';
 const item=(text,action,active=false)=>{
   const el=document.createElement('button');el.textContent=text;el.classList.toggle('active',active);
   if(active)el.insertAdjacentHTML('beforeend','<span>✓</span>');
   el.onclick=()=>{pop.hidden=true;action()};pop.append(el);return el;
 };
 draw(item);
 const rec=owner.getBoundingClientRect();
 pop.style.left=clamp(rec.x+rec.width/2-pop.offsetWidth/2,8,innerWidth-pop.offsetWidth-8)+'px';
 pop.style.top=(rec.y>innerHeight/2?rec.top-pop.offsetHeight-9:rec.bottom+9)+'px';
 const active=pop.querySelector('.active');if(active)pop.scrollTop=Math.max(0,active.offsetTop-150);
}
function scaleSwitch(value){
 if(real===value)return;
 real=value;setScale();positions();go(selected,true);toast(real?'Реальный масштаб размеров и расстояний':'Наглядный масштаб · размеры увеличены');
}
function calendar(){
 menu('calendar','Дата и время UTC',item=>{
   const input=document.createElement('input');input.type='datetime-local';input.step=1;input.min='1800-01-01T00:00';input.max='2050-12-31T23:59:59';
   input.value=new Date(epoch+days*DAY).toISOString().slice(0,19);pop.append(input);
   function change(time,i){
     const d=(Date.parse(time+'Z')-epoch)/DAY;
     if(!Number.isFinite(d)||d<minDays||d>maxDays+.00001){toast('Выберите дату в диапазоне 1800–2050');return}
     days=d;running=false;positions();go(i??selected,true);showTime();
   }
   item('Применить',()=>change(input.value),true);
   item('Сейчас',()=>sync());
   pop.insertAdjacentHTML('beforeend','<h3>Затмения</h3>');
   function eclipse(time,i){
     flags.sat=true;scaleSwitch(true);change(time,i);
     const v=objects[i].actual.clone().negate();yaw=Math.atan2(v.x,v.z);pitch=Math.asin(v.y/v.length());
     toast(i===3?'8 апреля 2024 · тень Луны на Земле':'14 марта 2025 · Луна в тени Земли');
   }
   item('Солнечное · 2024',()=>eclipse('2024-04-08T18:17',3));
   item('Лунное · 2025',()=>eclipse('2025-03-14T06:58',14));
 });
}
function sync(){days=(Date.now()-epoch)/DAY;running=true;speed=1;positions();go(selected,true);showTime()}
function adjust(d){speed=rates[clamp(rates.indexOf(speed)+d,0,rates.length-1)];running=true;controls()}
function toggleInfo(){flags.info=!flags.info;info()}
function clean(){const hide=!$('ui').hidden;$('ui').hidden=hide;$('unhide').hidden=!hide;pop.hidden=true}
async function full(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{toast('Браузер не поддерживает полноэкранный режим. Попробуйте F11.')}
}
function setup(){
 for(let i=0;i<10;i++)$('rail').append(bodyButton(i));
 $('rail').onwheel=e=>{$('rail').scrollLeft+=e.deltaY};
 $('overview').onclick=()=>go(-1);$('plus').onclick=()=>zoom(.72);$('minus').onclick=()=>zoom(1/.72);$('center').onclick=()=>go(selected);
 $('hide').onclick=$('show').onclick=toggleInfo;$('info').onclick=mobileFacts;
 $('factsTab').onclick=()=>tab(false);$('moonsTab').onclick=()=>tab(true);
 $('next').onclick=()=>cycle(1);$('prev').onclick=()=>cycle(-1);$('catalog').onclick=catalog;
 $('calendar').onclick=calendar;$('now').onclick=sync;
 $('slower').onclick=()=>adjust(-1);$('faster').onclick=()=>adjust(1);
 $('rate').onclick=()=>menu('rate','Скорость времени',item=>rates.forEach(r=>item(rateName(r),()=>{speed=r;running=true;controls()},speed===r)));
 $('play').onclick=()=>{running=!running;controls()};
 $('scale').onclick=()=>menu('scale','Масштаб',item=>{
   item('Наглядный',()=>scaleSwitch(false),!real);item('Реальный',()=>scaleSwitch(true),real);
 });
 $('layers').onclick=()=>menu('layers','Отображение',()=>{
   for(const [key,name] of Object.entries({paths:'Орбиты',names:'Названия',sat:'Спутники',stars:'Звёзды и галактика',belts:'Пояса и кометы',info:'Параметры',hd:'HD-текстуры'})){
     const lab=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=flags[key];
     lab.append(name,box);pop.append(lab);
     box.onchange=()=>{flags[key]=box.checked;if(key==='info')info();if(key==='sat'&&!flags.sat&&bodies[selected]?.parent>0)go(bodies[selected].parent)};
   }
 });
 $('full').onclick=full;$('help').onclick=help;$('close').onclick=()=>dialog.close();
 $('clean').onclick=$('unhide').onclick=clean;
 document.onfullscreenchange=()=>{$('full').innerHTML=icon(document.fullscreenElement?'shrink':'full')};
 document.addEventListener('pointerdown',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!$(pop.dataset.owner).contains(e.target))pop.hidden=true});
 dialog.onclick=e=>{if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close()}};
 document.addEventListener('keydown',e=>{
   if(dialog.open||e.target.tagName==='INPUT')return;
   const k=e.code;
   if(k==='Escape'){pop.hidden=true;if($('ui').hidden)clean();return}
   if(k==='Space'){e.preventDefault();if(!e.repeat)$('play').click();return}
   if(e.ctrlKey||e.altKey||e.metaKey)return;
   if(k==='Equal'||k==='NumpadAdd')zoom(.85);
   if(k==='Minus'||k==='NumpadSubtract')zoom(1/.85);
   if(['KeyW','KeyS','KeyA','KeyD','KeyE','KeyQ','ShiftLeft','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(k))keys.add(k);
   if(e.repeat)return;
   if(k==='KeyR')go(selected);if(k==='KeyH')clean();if(k==='KeyI')toggleInfo();if(k==='KeyF')full();
   if(/^Digit\d$/.test(k))go(Number(k.at(-1))||-1);
 });
 document.addEventListener('keyup',e=>keys.delete(e.code));window.onblur=()=>keys.clear();
 go(3,true);showTime();
}
start();


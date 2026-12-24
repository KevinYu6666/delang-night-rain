(() => {
'use strict';
window.media = window.media || (path => path);
const $ = id => document.getElementById(id);
const body = document.body;
const book = window.BOOK;
const compact = matchMedia('(max-aspect-ratio:1/1), (max-width:700px) and (min-height:540px)');
const low = matchMedia('(max-height:550px) and (orientation:landscape)');
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const icon = (name,cls='') => '<svg aria-hidden="true" class="'+cls+'"><use href="#'+name+'"/></svg>';
const ambient = {rain:.55};
const key = 'delang-reading-'+book.version;
let settings = {size:0,lh:1.98,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
                muted:false,volume:65,offset:0};
try { Object.assign(settings, JSON.parse(localStorage.getItem(key))); } catch {}
function save() {try {localStorage.setItem(key, JSON.stringify(settings));} catch {}}
let noticeTimer;
function notify(message) {
  $('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(()=>$('notice').textContent='',2400);
}
const sound = window.createSound(notify);

// Desktop text anchor, phone anchor, photo focal point, ink, atmosphere, verbal rhythm.
const frames = {
  plane:   ['center','top',83,'gold','dust',1],
  tide:    ['center','top',18,'blue','none',1],
  desks:   ['left','top',65,'deep','none',1],
  after:   ['left','bottom',83,'blue','none',1],
  supper:  ['left','bottom',74,'gold','none',1],
  chalk:   ['left','top',72,'gold','dust',1],
  closing: ['right','top',9,'blue','none',1],
  door:    ['left','top',75,'gold','none',1.04],
  arrival: ['left','bottom',83,'blue','drizzle',1],
  gate:    ['left','top',76,'blue','drizzle',1.02],
  loss:    ['left','top',69,'deep','none',0.98],
  void:    ['center','bottom',85,'deep','none',1],
  wait:    ['right','bottom',13,'deep','none',1.01],
  sill:    ['left','bottom',86,'gold','dust',1],
  evening: ['left','top',83,'gold','none',1.02],
  snacks:  ['left','top',74,'gold','dust',1],
  street:  ['right','top',27,'gold','dust',1.01],
  book:    ['left','bottom',65,'gold','dust',1],
  graduate:['right','bottom',8,'blue','none',1],
  slum:    ['left','bottom',72,'deep','none',0.99],
  booth:   ['right','top',25,'gold','none',1],
  card:    ['right','top',32,'gold','none',1.04],
  dawn:    ['left','top',84,'blue','none',1.1],
  start:   ['right','top',28,'gold','none',1.02],
  success: ['right','top',17,'gold','none',1.04],
  glass:   ['left','top',70,'gold','none',1.13],
  taxi:    ['right','top',37,'blue','drizzle',1.04],
  cab:     ['left','top',77,'gold','none',.95],
  village: ['left','top',71,'blue','drizzle',1.0],
  valley:  ['right','top',24,'blue','drizzle',.99],
  alley:   ['right','bottom',13,'blue','drizzle',.99],
  walk:    ['left','bottom',73,'blue','drizzle',1],
  room:    ['left','bottom',75,'deep','none',.99],
  tv:      ['right','bottom',24,'blue','none',1],
  surface: ['center','bottom',50,'deep','water',1.03],
  water:   ['right','bottom',38,'deep','water',1.02],
  youth:   ['right','top',39,'gold','dust',1],
  window:  ['left','top',89,'gold','dust',1.02],
  bus:     ['right','bottom',20,'gold','dust',1],
  pub:     ['left','top',77,'gold','none',1],
  table:   ['right','top',53,'gold','none',1.04],
  toast:   ['right','bottom',28,'gold','none',1],
  train:   ['right','bottom',30,'gold','dust',1],
  office:  ['left','bottom',76,'gold','dust',1],
  city:    ['left','bottom',68,'blue','rain',1.02]
};
const descriptions = {
  plane:'水中的梧桐叶和树影',tide:'楼群在河水里的倒影',desks:'公司里空下来的工位',
  after:'晨光照到床边的空酒瓶',supper:'窗后亮着的老电视和灶台',chalk:'课桌上的铅笔和课本',closing:'逐渐合拢的卷帘门',
  glass:'木桌上的玻璃酒杯',
  door:'出租车门外的夜色', arrival:'山路上远去的尾灯', gate:'湿漉漉的木寨门', loss:'纸页上的婚戒', void:'暗处的侧脸', wait:'等在门前的人', sill:'作业本与窗闩', evening:'暮色里独自回家的男孩', snacks:'放学递来的零食', street:'梧桐树下去车站的小街', book:'阳光下的百科全书', graduate:'玻璃幕墙前的背影', slum:'城中村的窄楼', booth:'小饭馆的卡座', card:'信封里露出的一张卡', dawn:'凌晨街角的两个背影', start:'初创公司的账本', success:'落日下并肩的两人',
  taxi:'湿漉漉的盘山路', cab:'车窗与紧握的双手', village:'细雨中的德朗上寨', valley:'欧兑河与群山',
  walk:'石板路上的脚步',toast:'故人举杯',
  alley:'橱窗里的假人',room:'出租屋的窗',tv:'深夜的电视新闻',surface:'黑水上的涟漪',water:'水纹构成的人脸',
  youth:'两个男孩跑过梧桐树下',window:'楼下等待的男孩',bus:'回家路上的公交车',pub:'倒下的酒杯',
  table:'木桌上的信封',train:'车窗外的落日',office:'百叶窗后的小公司',city:'雨里的工地'
};
const scenes = [];
let length = 0;
for (const seq of book.pages) {
  seq.scenes.forEach((s,i) => {
    const start = length;
    const parts = s.lines.map(([n,t])=>{
      const p = {n,t,from:length};
      length += t.length;
      return p;
    });
    scenes.push({...s, index:scenes.length, start,end:length, parts, chapter:seq.chapter,
      focus:seq.focus, gate:i === seq.scenes.length-1 ? seq.gate : null});
  });
}
const findScene = offset => scenes.find(s=>s.end>offset) || scenes[scenes.length-1];
// Interleaves have no manuscript length. A bookmarked chapter title and its first
// paragraph share an offset but remain distinct destinations when going back.
const plates = book.chapters.map((chapter,i)=>{
  if (!chapter.plate) return null;
  const entry=scenes.find(s=>s.chapter===i);
  return {...chapter.plate,chapter:i,start:entry.start,end:entry.start,index:entry.index-1,
    titlePage:true,gate:'begin',parts:[],focus:false};
});
function adjacent(s,dir) {
  if (s.titlePage) return scenes[s.index+(dir>0?1:0)];
  if (dir===1 && s.gate==='chapter') return plates[s.chapter+1];
  if (dir===-1 && s.start===plates[s.chapter]?.start) return plates[s.chapter];
  return scenes[s.index+dir];
}
let current = null, sheet = 0, sheets = [], currentPhoto, requested, locked = false;
let weather = 'drizzle', lastGate = null, resizeTimer, turnTimer;
const imageUrl = name => window.media('assets/scenes/'+name+'.webp');
let cueTimer, settleTimer, drag, primeTimer;
const sounded = new Set();
const plateName = $('chapterName');
function openingScene() {
  const s=findScene(settings.offset);
  return settings.onPlate && plates[s.chapter] || s;
}
function audioPlan(scene) {
  const next=adjacent(scene,1);
  const after=next&&adjacent(next,1);
  const keys=[scene.soundCue?.name,next?.effect,next?.soundCue?.name,after?.effect,after?.soundCue?.name];
  return {effects:keys.filter(Boolean),tracks:scene.tracks,next:Object.keys(next?.tracks||{})};
}
function prepareAhead(scene) {
  const {effects,next}=audioPlan(scene);
  sound.warm(effects,next);
  aheadArt(adjacent(scene,1));
}
function primeReading(){
  const first=openingScene();
  aheadArt(first);
  clearTimeout(primeTimer);
  if(!settings.muted && settings.volume)primeTimer=setTimeout(()=>{
    if(!current&&!settings.muted && !document.hidden)sound.prime(audioPlan(first));
  },slowLink()?1800:700);
}
function sceneMix(scene,throughTitle) {
  clearTimeout(settleTimer);
  sound.mix(scene.tracks,throughTitle?2400:undefined);
  if (scene.settle) {
    settleTimer=setTimeout(()=>{
      if(current===scene)sound.mix(scene.settle.tracks,2100);
    },scene.settle.delay);
  }
}
// The offset is anchored in the book, not in the current line wrapping. Only a
// real forward reveal can arm a sound. A resize can keep, never restart, one.
function cueForPage(forward, reflow=false) {
  const scene=current, cue=scene.soundCue;
  if (!reflow)clearTimeout(cueTimer);
  if (!forward || !cue || sounded.has(scene.index))return;
  const range=sheets[sheet], pos=scene.start+cue.offset;
  if (pos<range.from || pos>=range.to) return;
  const delay=cue.delay??clamp(180+(pos-range.from)*38,330,3800);
  cueTimer=setTimeout(()=>{
    if(document.hidden || $('panel').open || $('landscape').open || scene!==current)return;
    const page=sheets[sheet];
    if(pos<page.from || pos>=page.to || settings.muted || !settings.volume)return;
    sounded.add(scene.index);
    sound.effect(cue.name,cue.level);
  },delay);
}
function cutTo(kind,reverse=false) {
  const lens=$('lens');
  lens.removeAttribute('data-cut');
  lens.classList.toggle('reverse',reverse);
  if (!settings.motion || !kind) return;
  void lens.offsetWidth;
  lens.dataset.cut=kind;
}
function transitionFor(before,after) {
  if(after.titlePage)return 'chapter';
  if(before?.titlePage)return 'leave';
  if(!before || before===after)return '';
  if(after.art==='room' && before.art==='water')return 'wake';
  if(after.art==='surface')return 'water';
  if(['loss','wait','slum','graduate','city','void','evening','dawn','desks'].includes(after.art))return 'night';
  if(['supper','book','chalk','office','success','after','train'].includes(after.art))return 'memory';
  return '';
}
function atmosphere() {
  body.classList.toggle('still',!settings.motion);
  body.classList.toggle('animate',settings.motion);
  window.setWeather(weather,settings.motion);
}
// All network paths end in a native-height image. A narrow screen can skip
// fetching off-screen pixels without losing any of the 941 original rows.
const stills=window.stills||{};
const pictures=$('pictures');
currentPhoto=$('poster');
const standalone=location.protocol==='file:' && imageUrl('village').startsWith('data:');
const phone=matchMedia('(max-aspect-ratio:3/5)');
function slowLink(){
  const c=navigator.connection;
  return !!c && (c.saveData || c.downlink<1.2 || c.effectiveType==='2g' || c.effectiveType==='slow-2g' || c.effectiveType==='3g');
}
let extrasLoaded=false;
function loadExtras(){
  if(extrasLoaded||standalone)return;
  const template=$('lateFonts');
  if(!template)return;
  extrasLoaded=true;
  const fonts=()=>document.head.appendChild(template.content);
  if(slowLink() && navigator.onLine)setTimeout(fonts,2200);else fonts();
  const album=document.createElement('script');
  album.src='assets/reserve.js';
  album.fetchPriority='low';
  album.onerror=()=>{extrasLoaded=false;album.remove();};
  document.head.appendChild(album);
}
const originalCache=new Map();
let nextTimer, retryTimer, fallbackTimer, activeCut='', prefetchTimer;
const keyFor=name=>!standalone&&phone.matches?'portrait/'+name:'wide/'+name;

function installFrame(img,name,cut,quality) {
  const old=currentPhoto;
  const sameScene=old?.dataset.frame===name;
  if(old===img){img.dataset.quality=quality;return;}
  const pos=frames[name][2]+'%';
  img.alt='';
  img.dataset.frame=name;
  img.dataset.quality=quality;
  img.style.setProperty('--x',pos);
  img.style.setProperty('--dissolve',({chapter:1280,leave:1140,night:1040,memory:1170,wake:570,water:1260}[cut]||880)+'ms');
  img.className='photo show';
  if(sameScene && old.isConnected) {
    pictures.replaceChild(img,old);
    currentPhoto=img;
    return;
  }
  currentPhoto=img;
  for(const stale of Array.from(pictures.children))if(stale!==old)stale.remove();
  if(old) {
    old.className='photo underlay';
    if(settings.motion)img.classList.add('incoming');
    setTimeout(()=>{if(old!==currentPhoto)old.remove();},settings.motion?1370:0);
  }
  pictures.appendChild(img);
}

function setBackdrop(name,url) {
  pictures.style.backgroundPosition=frames[name][2]+'% 50%';
  pictures.style.backgroundImage='url("'+url+'")';
}
function showOriginal(entry) {
  if(entry.key!==keyFor(requested) || entry.name!==requested || !entry.ready)return;
  const {name,img}=entry;
  // Never swap a sharp frame back to its preview, even for a single paint.
  if(stills[name])setBackdrop(name,stills[name]);
  else pictures.style.backgroundImage='none';
  installFrame(img,name,activeCut,'full');
  if(current || !slowLink())setTimeout(loadExtras,800);
  clearTimeout(fallbackTimer);
}
function presentDetail(src,name){
  if(current?.art!==name || $('detail').src===src)return;
  // Replace the element instead of changing its source during an ongoing
  // decode. A late response cannot replace the next scene's lightbox.
  const img=new Image();
  img.id='detail';
  img.alt=descriptions[name];
  img.src=src;
  $('detail').replaceWith(img);
}
function loadOriginal(name,priority='low',wide=false) {
  const key=wide?'wide/'+name:keyFor(name);
  let entry=originalCache.get(key);
  if(entry){
    originalCache.delete(key);originalCache.set(key,entry);
    if(priority==='high'&&entry.img)entry.img.fetchPriority='high';
    return entry;
  }
  const portrait=key.startsWith('portrait/');
  const sources=[];
  if(portrait){
    if(name==='village')sources.push('assets/portrait/village.avif');
    sources.push('assets/portrait/'+name+'.webp');
  }
  sources.push(imageUrl(name));
  if(!standalone)sources.push('assets/mobile/'+name+'.jpg');
  entry={name,key,ready:false,attempts:new Set(),wide:!portrait};
  originalCache.set(key,entry);
  // Bound decoded memory and abort obsolete work after a jump, but keep the
  // previous frame available for backtracking and the next two for reading.
  for(const [k,item] of originalCache){
    if(originalCache.size<=5)break;
    if(k===keyFor(requested)||k===key)continue;
    item.dispose(); originalCache.delete(k);
  }
  let delayed;
  entry.dispose=()=>{
    clearTimeout(delayed);
    for(const img of entry.attempts){
      img.onload=img.onerror=null;
      img.removeAttribute('src');
    }
    entry.attempts.clear();
  };
  function next() {
    clearTimeout(delayed);
    if(entry.ready || originalCache.get(key)!==entry)return;
    const url=sources.shift();
    if(!url){
      if(entry.attempts.size===0){
        originalCache.delete(key);
        if(key===keyFor(requested) && navigator.onLine!==false && !standalone){
          clearTimeout(retryTimer);
          retryTimer=setTimeout(()=>{if(key===keyFor(requested)&&!document.hidden)loadOriginal(name,'high');},8000);
        }
      }
      return;
    }
    const img=new Image();
    entry.img=img;
    entry.attempts.add(img);
    img.fetchPriority=key===keyFor(requested)?'high':priority;
    img.decoding='async';
    img.onerror=()=>{
      entry.attempts.delete(img);
      if(!entry.attempts.size)next();
    };
    img.onload=async()=>{
      if(img.decode)try{await img.decode();}catch{}
      if(entry.ready||originalCache.get(key)!==entry)return;
      if(!img.naturalWidth){entry.attempts.delete(img);next();return;}
      entry.attempts.delete(img);
      entry.ready=true;
      entry.img=img;
      entry.wide=img.naturalWidth>=1600;
      entry.dispose();
      showOriginal(entry);
      if($('landscape').open && entry.wide)presentDetail(img.src,name);
    };
    img.src=url;
    // Let a slow original finish. The parallel recovery path is full size too.
    if(sources.length)delayed=setTimeout(next,12000);
  }
  next();
  return entry;
}
function preview(name,cut) {
  if(!stills[name]){loadExtras();return;}
  if(currentPhoto?.dataset.frame===name&&currentPhoto.dataset.quality==='full')return;
  setBackdrop(name,stills[name]);
  if(currentPhoto?.dataset.frame!==name){
    const local=new Image();
    local.src=stills[name];
    installFrame(local,name,cut,'temporary');
  }
}
function photograph(name,focus=false,cut='',force=false) {
  weather=focus?'none':frames[name][4];
  atmosphere();
  body.dataset.art=name;
  if(requested===name&&!force)return;
  requested=name;
  activeCut=cut;
  clearTimeout(retryTimer);clearTimeout(fallbackTimer);
  $('practical').dataset.light=name;
  const entry=loadOriginal(name,'high');
  if(entry.ready)showOriginal(entry);
  else if(!force){
    // Allow an in-flight prefetch to reach the next animation frame. Cached
    // scenes, including back turns, bypass the temporary layer entirely.
    if(!currentPhoto || name==='village' || !settings.motion)preview(name,cut);
    else fallbackTimer=setTimeout(()=>{
      if(requested===name&&!entry.ready)preview(name,cut);
    },270);
  }
}
function aheadArt(next) {
  clearTimeout(nextTimer);
  clearTimeout(prefetchTimer);
  if(!next || standalone || document.hidden)return;
  // Start early for a reader lingering on the current frame. On slow links,
  // prefetch one shot at a time, never the whole chapter at once.
  const started=performance.now();
  function warmNext(){
    if(document.hidden)return;
    if(current && slowLink() && !originalCache.get(keyFor(current.art))?.ready && performance.now()-started<5000){
      nextTimer=setTimeout(warmNext,180);
      return;
    }
    loadOriginal(next.art,'low');
    if(navigator.connection?.saveData)return;
    const following=adjacent(next,1);
    if(following)prefetchTimer=setTimeout(()=>{
      if(!document.hidden && originalCache.get(keyFor(next.art))?.ready)loadOriginal(following.art,'low');
    },3500);
  }
  nextTimer=setTimeout(warmNext,current?500:(slowLink()?1500:800));
}
window.addEventListener('stills',()=>{
  if(requested && currentPhoto?.dataset.frame!==requested && !originalCache.get(keyFor(requested))?.ready)preview(requested,activeCut);
  if($('landscape').open && !$('detail').naturalWidth && stills[requested])presentDetail(stills[requested],requested);
});
function reselect(){
  if(!requested)return;
  photograph(requested,!!current?.focus,'',true);
  aheadArt(current?adjacent(current,1):openingScene());
}
if(phone.addEventListener)phone.addEventListener('change',reselect);
else phone.addListener(reselect);
window.addEventListener('online',()=>{reselect();loadExtras();});

function fontDefault() {
  return low.matches ? 17 : compact.matches ? (innerWidth>550 ? 22 : innerWidth<370 ? 17:19) : clamp(Math.round(innerWidth/65),19,28);
}
function textStyle(s) {
  const [side,pos,,tone,,factor] = frames[s.art];
  const size = clamp(fontDefault()+settings.size,15,34);
  const k = s.focus ? (compact.matches ? 1.45 : 1.78) : factor;
  body.dataset.side = s.focus ? 'center' : side;
  body.dataset.pos = pos;
  body.dataset.tone = tone;
  body.dataset.focus = s.focus;
  body.dataset.art = s.art;
  body.style.setProperty('--font',(Math.round(size*k*10)/10)+'px');
  body.style.setProperty('--lh',s.focus?1.65:settings.lh);
  $('measure').className = s.focus ? 'focus':'';
}
const special = new Set([1,20,21,24,26,28,34,51,62,70,78,83,85,91,95]);
const handwritten = new Set([20,21,34,42,43,45,47,51,52,53,54,55,56,61,62,83,85]);
function fragments(s,from,to) {
  const frag = document.createDocumentFragment();
  for (const p of s.parts) {
    const a = Math.max(0,from-p.from), b = Math.min(p.t.length,to-p.from);
    if (b<=a) continue;
    const para=document.createElement('p');
    para.dataset.line = p.n;
    // Short book titles and quoted vocabulary look awkward when split across lines.
    for(const bit of p.t.slice(a,b).split(/(《[^》]{1,6}》|"[\u4e00-\u9fff]{2,4}")/u)){
      if(/^(《[^》]{1,6}》|"[\u4e00-\u9fff]{2,4}")$/u.test(bit)){
        const term=document.createElement('span');
        term.style.whiteSpace='nowrap';
        term.textContent=bit;
        para.append(term);
      } else if(bit)para.append(bit);
    }
    if (special.has(p.n)) para.className='emphasis';
    else if (p.t.length>46) para.className='long';
    if (p.n===1) para.classList.add('lead');
    if (handwritten.has(p.n)) para.classList.add('hand');
    if (p.n===26) para.className='secret';
    if (p.n===26) para.dataset.echo=para.textContent;
    if (p.n===24 || p.n===85) para.classList.add('hush');
    frag.append(para);
  }
  return frag;
}

// Measure the actual browser's line breaks. Keep every page a contiguous slice of the manuscript.
function paginate(s) {
  textStyle(s);
  const measure = $('measure');
  const h = $('page').clientHeight;
  const finalRoom = s.gate || s.index===scenes.length-1;
  const reserve = finalRoom ? low.matches ? 58 : (s.gate==='open'?92:82) : 0;
  const cap = h - reserve - (compact.matches?innerHeight*.024:0) - 3;
  const phoneSpace = {supper:.34,closing:.37,after:.32,chalk:.39,desks:.35,door:.32,arrival:.36,snacks:.34,card:.36,street:.34,sill:.35,evening:.37,dawn:.37,success:.33,
                      surface:.52,youth:.345,window:.36,village:.36,water:.39,taxi:.45,cab:.37,
                      table:.42,toast:.34,pub:.34,bus:.40,alley:.42};
  const ideal = innerHeight * (compact.matches ? (phoneSpace[s.art]||.46) : low.matches ? .67 : .6);
  const max = Math.max(50,Math.min(ideal,cap));
  const raw = s.parts.map(x=>x.t).join('');
  const endings = s.parts.map(x=>x.from+x.t.length);
  const pages=[];
  const height=(from,to)=>{
    measure.replaceChildren(fragments(s,from,to));
    return measure.getBoundingClientRect().height;
  };
  let from=s.start;
  while(from<s.end) {
    let hi=s.end,lo=from+1;
    if (height(from,hi)<=max) lo=hi;
    else while(lo<hi) {
      const mid=Math.ceil((lo+hi)/2);
      if(height(from,mid)<=max) lo=mid; else hi=mid-1;
    }
    let to=lo;
    if (lo<s.end) {
      // Prefer an intact paragraph or sentence; avoid a dangling line at the end.
      const min=from+Math.floor((lo-from)*.47);
      const aim=(s.end-lo < (lo-from)*.32) ? Math.floor((s.end+from)*.5) : lo;
      const marks=[];
      for(let at=Math.max(from+1,min);at<=lo;at++) {
        const next=raw[at-s.start], prev=raw[at-s.start-1];
        if (/^[，。！？；：、”’）》…—]/.test(next)||/^[“‘（《]/.test(prev)) continue;
        let cost=Math.abs(at-aim);
        if(endings.includes(at)) cost-=(lo-from)*.42;
        else if (/[。！？…！”]/.test(prev)) cost-=(lo-from)*.34;
        else if (/[，；、—]/.test(prev)) cost-=(lo-from)*.19;
        else if (/\d/.test(prev) && /\d/.test(next)) cost+=12;
        marks.push({at,cost});
      }
      to=marks.sort((a,b)=>a.cost-b.cost)[0]?.at||lo;
      while(to>from+1 && height(from,to)>max) --to;
    }
    pages.push({from,to});
    from=to;
  }
  measure.replaceChildren();
  return pages;
}
function gateFor(s) {
  if (s.index === scenes.length-1) return 'end';
  return s.gate;
}
// Positions are in the uncropped frame. The same pull gesture links the two gifts.
const actions={
  shut:{label:'关上车门',point:[.77,.62],axis:[-1,0],hint:'向左滑动',ms:350},
  touch:{label:'触碰水面',ms:480},
  slide:{label:'推开窗户',point:[.815,.365],axis:[1,0],hint:'向右滑动',ms:550},
  take:{label:'接过零食',point:[.75,.71],axis:[0,1],hint:'向下轻拉',ms:540},
  open:{label:'接过信封',point:[.61,.736],axis:[0,1],hint:'向下轻拉',ms:700},
  raise:{label:'举起酒杯',point:[.70,.66],axis:[0,-1],hint:'向上滑动',ms:430}
};
function gateView(name) {
  const gate=$('gate');
  drag=null;
  lastGate=name;
  gate.hidden=!name;
  gate.className='';
  gate.removeAttribute('style');
  gate.removeAttribute('title');
  gate.removeAttribute('data-action');
  if(!name) return;
  const action=actions[name];
  const label=action?.label||{turn:'翻页',continue:'继续阅读',chapter:'下一章',begin:'进入本章',end:'试读至此　返回封面'}[name];
  const decoration=name==='touch'?'<span class="ripples" aria-hidden="true"></span>':
    action?'<span class="seal" aria-hidden="true"></span>':'';
  gate.innerHTML=decoration+'<span>'+label+'</span>'+(!decoration?icon('go','arrow'):'');
  gate.dataset.action=name;
  if(!action?.axis)return;
  gate.title=action.hint+'或轻点';
  const [dx,dy]=action.axis;
  gate.style.setProperty('--turn',Math.atan2(dy,dx)+'rad');
  gate.style.setProperty('--dx',dx*42+'px');
  gate.style.setProperty('--dy',dy*42+'px');
  if (!action.point)return;
  // First try the actual object in the photo. On a tight crop, use the inline text position.
  const scale=Math.max(innerWidth/16,innerHeight/9);
  const fx=frames[current.art][2]*.01;
  const left=innerWidth*fx+scale*16*(action.point[0]-fx);
  const top=innerHeight*.5+scale*9*(action.point[1]-.5);
  gate.classList.add('on-paper');
  const margin=gate.offsetWidth/2+12;
  gate.style.left=clamp(left,margin,innerWidth-margin)+'px';
  gate.style.top=clamp(top,$('page').getBoundingClientRect().top+32,$('page').getBoundingClientRect().bottom-30)+'px';
  const a=$('story').getBoundingClientRect(),b=gate.getBoundingClientRect();
  if(b.top<a.bottom+16 && a.top<b.bottom+16 && b.left<a.right+12 && b.right>a.left-12) {
    gate.classList.remove('on-paper');
    gate.style.left=gate.style.top='';
  }
}
function dragDistance(e){
  const [dx,dy]=actions[drag.name].axis;
  return (e.clientX-drag.x)*dx+(e.clientY-drag.y)*dy;
}
const handle=$('gate');
handle.addEventListener('pointerdown',e=>{
  if(locked||!e.isPrimary||e.button!==0||!actions[lastGate]?.axis)return;
  drag={name:lastGate,x:e.clientX,y:e.clientY,id:e.pointerId};
  handle.setPointerCapture(e.pointerId);
});
handle.addEventListener('pointermove',e=>{
  if(!drag || e.pointerId!==drag.id)return;
  handle.style.setProperty('--pull',clamp(dragDistance(e)/40,0,1));
});
let suppressClick=0;
function finishDrag(e){
  if(!drag || e.pointerId!==drag.id)return;
  const distance=dragDistance(e), movement=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
  drag=null;
  handle.style.removeProperty('--pull');
  if(movement<=10||e.type==='pointercancel')return;
  suppressClick=performance.now()+420;
  if(distance>=30)turn(1);
}
handle.addEventListener('pointerup',finishDrag);
handle.addEventListener('pointercancel',finishDrag);
function display(animate=true) {
  const {from,to}=sheets[sheet], s=current;
  const text=$('story'), chapter=book.chapters[s.chapter];
  const plate=!!s.titlePage;
  $('interleaf').hidden=!plate;
  text.hidden=plate;
  if(plate) {
    $('ordinal').textContent='第'+chapter.number+'章';
    plateName.replaceChildren(...Array.from(chapter.name,c=>{
      const glyph=document.createElement('span');
      glyph.textContent=c;
      return glyph;
    }));
    $('interleaf').classList.toggle('reveal',animate && settings.motion);
  } else $('interleaf').classList.remove('reveal');
  text.replaceChildren(plate?document.createDocumentFragment():fragments(s,from,to));
  const atEnd = sheet===sheets.length-1;
  gateView(atEnd ? gateFor(s) : null);
  const progress = s.end===length && atEnd ? 100 : Math.floor(from/length*100);
  $('progress').style.width=progress+'%';
  $('progress').parentElement.setAttribute('aria-valuenow',progress);
  $('percent').textContent=progress+'%';
  $('chapter').textContent='第'+chapter.number+'章';
  $('chapter').title='第'+chapter.number+'章 · '+chapter.name+'　目录';
  $('previous').disabled=from===0;
  $('next').title=lastGate?$('gate').textContent:'下一页';
  $('next').setAttribute('aria-label',$('next').title);
  const gateHeight=$('gate').hidden||$('gate').classList.contains('on-paper')?0:$('gate').offsetHeight+20;
  body.style.setProperty('--reach',clamp((text.clientHeight+gateHeight+61)/innerHeight*100,26,68)+'%');
  text.classList.remove('enter');
  if(animate && settings.motion) {void text.offsetWidth; text.classList.add('enter');}
  settings.onPlate=plate;
  settings.offset=from;
  save();
}
function goTo(offset, {animate=true, reset=false, title=false, jump=false, carry=false}={}) {
  const storyScene=findScene(offset);
  const s=(title && storyScene.start===offset && plates[storyScene.chapter]) || storyScene;
  const before=current;
  const previous=before ? sheets[sheet].from : offset;
  const changed=before!==s;
  const reverse=offset<previous || (before && !before.titlePage && s.titlePage && offset===previous);
  const plate=!!s.titlePage;
  if(!reset){
    clearTimeout(primeTimer);
    clearTimeout(cueTimer);
    sound.pageChanged({carry:carry&&!jump&&!reverse});
  }
  if(!before) {
    body.dataset.mode='book';
    $('start').blur();
  }
  const cut=transitionFor(before,s);
  if(changed || reset) {
    current=s;
    body.dataset.plate=String(plate);
    if(changed)cutTo(animate?cut:'',reverse);
    photograph(s.art,s.focus,cut);
    if (plate) {
      textStyle(s);
      sheets=[{from:s.start,to:s.start}];
    } else sheets=paginate(s);
    if(changed) {
      sceneMix(s,plate || before?.titlePage);
      prepareAhead(s);
    }
  } else if(animate) cutTo('');
  sheet=Math.max(0,sheets.findIndex(p=>offset<p.to));
  $('story').dataset.arrive=changed?(cut==='leave'?'leave':'scene'):(reverse?'back':'page');
  display(animate);
  cueForPage(!reset && !plate && (!offset || (!jump && !reverse && !!before)),reset);
}
function enter(offset,title=false){
  if(locked) return;
  settings.finished=false;
  if(!offset)sounded.clear();
  if($('panel').open) $('panel').close();
  goTo(offset,{title,jump:true});
  sound.unlock();
}
function cover() {
  clearTimeout(turnTimer); locked=false;
  clearTimeout(cueTimer);clearTimeout(primeTimer);clearTimeout(settleTimer);
  cutTo('');
  $('interleaf').hidden=true;
  $('interleaf').classList.remove('reveal');
  delete body.dataset.plate;

  $('transition').className='';
  sound.cancelEffect();
  sound.warm([]);
  current=null;
  lastGate=null;
  body.dataset.mode='cover';
  for(const k of ['tone','focus','side','pos']) delete body.dataset[k];
  $('start').firstElementChild.textContent=settings.finished?'重新阅读':settings.offset>0?'继续阅读':'开始阅读';
  $('quote').textContent=book.quote.join('\n');
  $('story').replaceChildren();
  $('gate').hidden=true;
  photograph('village');
  sound.mix(ambient);
  primeReading();
}
function turn(direction) {
  if(!current||locked||$('panel').open||$('landscape').open)return;
  if(direction<0) {
    const start=sheets[sheet].from;
    if(!current.titlePage && plates[current.chapter]?.start===start)goTo(start,{title:true});
    else if(start)goTo(start-1);
    return;
  }
  if(lastGate==='end'){settings.finished=true;settings.offset=0;save();cover();return;}
  const next=sheets[sheet].to;
  const action=actions[lastGate];
  if(!action){goTo(next,{title:lastGate==='chapter'});return;}
  locked=true;
  clearTimeout(cueTimer);
  const nextScene=scenes[current.index+1];
  sound.effect(nextScene.effect,.91);
  $('gate').classList.add('opened');
  const transition=$('transition');
  transition.className='';
  void transition.offsetWidth;
  transition.className=lastGate==='touch'?'wave':lastGate;
  const finish=()=>{locked=false;goTo(next,{carry:true});};
  if(settings.motion)turnTimer=setTimeout(finish,action.ms);else finish();
}
function resizeBook(){
  if(!current)return;
  const offset=settings.offset;
  const oldFrom=sheets[sheet].from,oldTo=sheets[sheet].to;
  goTo(offset,{animate:false,reset:true,title:current.titlePage});
  if(sheets[sheet].from!==oldFrom || sheets[sheet].to!==oldTo)sound.pageChanged();
  settings.offset=offset; save();
}
function label(el,text){
  el.title=text;
  el.setAttribute('aria-label',text);
}
function syncSettings() {
  sound.setVolume(settings.volume/100);
  sound.setMuted(settings.muted);
  $('audioLabel').textContent=settings.muted?'声音关':'声音开';
  $('audio').querySelector('use').setAttribute('href',settings.muted?'#mute':'#sound');
  $('audio').setAttribute('aria-pressed',String(!settings.muted));
  label($('audio'),settings.muted?'开启声音':'静音');
  $('volume').value=settings.muted?0:settings.volume;
  $('level').value=$('volume').value+'%';
  $('motion').checked=settings.motion;
  const size=clamp(fontDefault()+settings.size,15,34);
  $('fontSize').value=size;
  $('larger').disabled=size>=34;
  $('smaller').disabled=size<=15;
  document.querySelectorAll('[data-height]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.height===settings.lh)));
  save();
}
function dialog(index) {
  if(locked)return;
  $('panelTitle').textContent=index?'目录':'阅读设置';
  $('settings').hidden=index;
  $('index').hidden=!index;
  if(index){
    $('index').replaceChildren();
    const mark=findScene(settings.offset);
    book.chapters.forEach((c,i)=>{
      const chapter=document.createElement('button');
      chapter.innerHTML='<small>第'+c.number+'章</small>'+c.name;
      const s=scenes.find(s=>s.chapter===i);
      if((settings.offset>0||current)&&mark.chapter===i){
        chapter.classList.add('current');
        chapter.innerHTML+='<span>阅读中</span>';
      }else chapter.innerHTML+=icon('right');
      chapter.onclick=()=>enter(s.start,!!c.plate);
      $('index').append(chapter);
    });
  } else syncSettings();
  $('panel').showModal();
}
$('start').onclick=()=>enter(settings.offset,settings.onPlate);
$('catalog').onclick=$('chapter').onclick=$('contents').onclick=()=>dialog(true);
$('options').onclick=()=>dialog(false);
// Chromium can suppress the click immediately following a fast flick. Open these
// panels on a confirmed touch release, leaving native mouse/keyboard clicks alone.
for(const button of [$('contents'),$('chapter'),$('options')]){
  let down;
  button.addEventListener('touchstart',e=>{down=e.touches.length===1?e.touches[0]:null;},{passive:true});
  button.addEventListener('touchcancel',()=>{down=null;});
  button.addEventListener('touchend',e=>{
    const up=e.changedTouches[0],start=down;
    down=null;
    if(!start || !up || !e.cancelable || e.touches.length || up.identifier!==start.identifier)return;
    const over=document.elementFromPoint(up.clientX,up.clientY);
    e.preventDefault();
    if(button.contains(over) && Math.hypot(up.clientX-start.clientX,up.clientY-start.clientY)<13)button.click();
  },{passive:false});
}
$('close').onclick=()=>$('panel').close();
$('panel').onclick=e=>{
  if(e.target!==$('panel'))return;
  const r=$('panel').getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('panel').close();
};
$('picture').onclick=()=>{
  if(locked||!current)return;
  const name=current.art;
  const full=loadOriginal(name,'high',true);
  presentDetail(full.ready?full.img.src:currentPhoto?.dataset.frame===name?currentPhoto.src:(stills[name]||imageUrl(name)),name);
  $('landscape').showModal();
};
$('landscape').onclick=()=>$('landscape').close();
$('home').onclick=cover;
$('gate').onclick=e=>{if(!e.detail||performance.now()>suppressClick)turn(1);};
$('next').onclick=()=>turn(1);
$('previous').onclick=()=>turn(-1);
$('audio').onclick=()=>{
  settings.muted=!settings.muted;
  if(!settings.muted && !settings.volume)settings.volume=65;
  syncSettings();
  if(!settings.muted)sound.unlock();
};
$('volume').oninput=e=>{
  settings.volume=+e.target.value;
  settings.muted=settings.volume===0;
  syncSettings();
  if(!settings.muted)sound.unlock();
};
$('motion').onchange=e=>{settings.motion=e.target.checked;atmosphere();syncSettings();};
for(const id of ['larger','smaller'])$(id).onclick=()=>{
  settings.size=clamp(fontDefault()+settings.size,15,34)-fontDefault()+(id==='larger'?1:-1);
  syncSettings();resizeBook();
};
document.querySelectorAll('[data-height]').forEach(el=>el.onclick=()=>{
  settings.lh=+el.dataset.height;syncSettings();resizeBook();
});
if(!document.fullscreenEnabled){
  $('fullscreen').hidden=true;
  document.querySelector('.divider').hidden=true;
}
$('fullscreen').onclick=async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{notify('当前浏览器无法切换全屏');}
};
document.addEventListener('fullscreenchange',()=>{
  const full=!!document.fullscreenElement;
  $('fullscreen').innerHTML=icon(full?'unfull':'full');
  label($('fullscreen'),full?'退出全屏':'全屏');
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    clearTimeout(cueTimer);clearTimeout(nextTimer);clearTimeout(prefetchTimer);sound.pause();
  } else {sound.resume();reselect();}
});
window.addEventListener('pagehide',()=>sound.pause());
window.addEventListener('pageshow',()=>{if(!document.hidden)sound.resume();});
window.addEventListener('resize',()=>{
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{resizeBook();syncSettings();},120);
});
window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||$('panel').open||$('landscape').open)return;
  if(e.key==='Escape' && current && !document.fullscreenElement) {cover();return;}
  if(!current)return;
  if(e.key===' ' && e.target.closest('button') && e.target.matches(':focus-visible'))return;
  const dir=['ArrowRight','ArrowDown','PageDown',' '].includes(e.key)?1:
    ['ArrowLeft','ArrowUp','PageUp'].includes(e.key)?-1:0;
  if(dir){e.preventDefault();if(!e.repeat)turn(dir);}
});
let pointer=null, wheelTime=0;
$('reader').addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('button')){pointer=null;return;}
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now()};
});
$('reader').addEventListener('pointercancel',()=>pointer=null);
$('reader').addEventListener('pointerup',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  const p=pointer;pointer=null;
  if(e.target.closest('button')||!window.getSelection().isCollapsed)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y,distance=Math.hypot(dx,dy);
  if(distance>45)turn((Math.abs(dx)>Math.abs(dy)?dx:dy)>0?-1:1);
  else if(distance<10 && performance.now()-p.time<500)turn(e.clientX<innerWidth*.21 && (!lastGate || current.titlePage)?-1:1);
});
window.addEventListener('wheel',e=>{
  if(!current || e.ctrlKey || $('panel').open || $('landscape').open) return;
  const time=performance.now(), delta=time-wheelTime;
  wheelTime=time;
  if (delta<250 || Math.abs(e.deltaY)<3 || (e.deltaY>0 && (actions[lastGate]||lastGate==='end')))return;
  turn(e.deltaY>0?1:-1);
},{passive:true});
syncSettings();cover();
body.dataset.ready='true';
if(!standalone)setTimeout(loadExtras,!navigator.onLine?0:slowLink()?13500:3300);
if(window.deferredStart)$(window.deferredStart).click();
if(document.fonts)document.fonts.addEventListener('loadingdone',resizeBook);
if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='127.0.0.1')){
  document.addEventListener('DOMContentLoaded',()=>{
    navigator.serviceWorker.register('./sw.js')
      .then(()=>navigator.serviceWorker.ready)
      .then(reg=>reg.active?.postMessage('prime')).catch(()=>{});
  },{once:true});
}
})();

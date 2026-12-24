// 循环曲在线渐进播放。短音效、离线包和不允许媒体自动续播的浏览器走解码缓存。
window.createSound = function createSound(notify = () => {}) {
  const cache = new Map(), loading = new Map(), loops = new Map();
  const players = [], decodeInstead = new Set(), trackNames = new Set();
  const limit = 48 * 1024 * 1024, deadline = 800;
  const clamp = n => Math.max(0,Math.min(1,Number(n)||0));
  const valid = name => typeof name==='string' && /^[\p{L}\p{N}._-]+$/u.test(name);
  const keys = tracks => (Array.isArray(tracks)?tracks:Object.keys(tracks||{})).filter(valid);
  const src = name => window.media('assets/sound/'+name+'.mp3');
  const file = location.protocol==='file:';
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx, master, unlocked=false, paused=false, muted=false, volume=.65;
  let mix=new Map(), cues=new Set(), ahead=new Set(), priming=false, blendMs=1450;
  let pending, shot, tail, timeout, page=0, lastNotice=-Infinity, preloadTimer;
  const allowed = () => !paused && !document.hidden && !muted && volume>0;
  const audible = () => unlocked && allowed();
  const active = name => audible() && mix.has(name);
  const wanted = name => allowed() && (mix.has(name) || pending?.name===name || cues.has(name) || ahead.has(name));

  // 兼容原先 warm([音效名,曲名,...])，也允许显式分两组传入。
  for(const part of window.BOOK?.pages||[]) for(const s of part.scenes) {
    for(const key of [...keys(s.tracks),...keys(s.settle?.tracks)]) trackNames.add(key);
  }
  for(const chapter of window.BOOK?.chapters||[]) for(const key of keys(chapter.plate?.tracks))trackNames.add(key);

  function failed(error) {
    if(!audible() || error?.name==='AbortError' || performance.now()-lastNotice<4000)return;
    lastNotice=performance.now();
    notify(error?.name==='NotAllowedError'?'浏览器暂停了声音，点一下声音开关可重新开启':'部分声音暂时无法播放，可继续阅读');
  }

  // 保留被点击激活过的媒体元素。更换 src 时复用同一个 Web Audio 输出节点。
  function discard(name) {
    const item=cache.get(name);
    cache.delete(name);
    if(!item)return;
    clearTimeout(item.retry);
    if(item.tag) {
      item.tag.pause();
      item.tag.removeAttribute('src');
      item.tag.load();
      if(item.stream && players.length<5)players.push(item);
    }
  }
  function trim() {
    let bytes=0;
    for(const item of cache.values())bytes+=item.bytes||0;
    for(const [name,item] of cache) {
      if(loops.has(name) || [pending,shot,tail].some(v=>v?.name===name))continue;
      if((item.tag && !wanted(name)) || (!active(name) && (cache.size>8 || bytes>limit))) {
        discard(name);
        bytes-=item.bytes||0;
      }
    }
  }

  function media(name,stream,preload='auto') {
    const item=(stream && players.pop()) || {tag:new Audio(),stream};
    const el=item.tag;
    el.preload=preload;
    el.loop=stream;
    el.volume=0;
    el.src=src(name);
    cache.set(name,item);
    return item;
  }

  function failure(name,error,tries=0) {
    if(!wanted(name))return;
    const item={error,tries:tries+1};
    cache.set(name,item);
    if(tries<2)item.retry=setTimeout(()=>{
      if(cache.get(name)!==item)return;
      item.error=null;
      refresh();
    },tries?3500:650);
    if((active(name) && tries>=2)||pending?.name===name)failed(error);
  }

  async function bytesFor(url,signal) {
    if(url.startsWith('data:') && url.slice(0,url.indexOf(',')).includes(';base64')) {
      const raw=atob(url.slice(url.indexOf(',')+1)), data=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
      return data.buffer;
    }
    const response=await fetch(url,{signal,priority:'low'});
    if(!response.ok)throw new Error('Audio unavailable');
    return response.arrayBuffer();
  }
  function load(name,short,item) {
    const url=src(name);
    if(!AudioCtx || (unlocked && !ctx) || (file && !url.startsWith('data:'))) {
      return media(name,!short);
    }
    const task={controller:new AbortController(),short};
    loading.set(name,task);
    const timer=setTimeout(()=>{
      task.timeout=true;
      task.controller.abort();
    },short?6000:21000);
    const data=item?.raw ? Promise.resolve(item.raw) : bytesFor(url,task.controller.signal);
    data.then(async raw=>{
      if(task.controller.signal.aborted)return;
      if(!ctx) {
        // 封面静默预热，不在用户手势之前创建或恢复 AudioContext。
        cache.set(name,{raw,bytes:raw.byteLength});
        return;
      }
      task.decoding=true;
      const buffer=await ctx.decodeAudioData(raw);
      cache.set(name,{buffer,bytes:buffer.length*buffer.numberOfChannels*4});
    }).catch(error=>{
      if(error.name!=='AbortError' || task.timeout)failure(name,error,item?.tries);
    }).finally(()=>{
      clearTimeout(timer);
      loading.delete(name);
      refresh(); // 不在异步回调里直接播放，只按最新页面的需求更新。
    });
  }

  function release(v) {
    if(!v || v.done)return;
    v.done=true;
    clearTimeout(v.timer);
    clearTimeout(v.expires);
    cancelAnimationFrame(v.frame);
    if(v.tag) {
      v.tag.onended=v.tag.onwaiting=v.tag.onplaying=v.tag.onerror=null;
      v.tag.pause();
      v.link?.disconnect();
    } else {
      v.source.onended=null;
      v.source.stop();
      v.source.disconnect();
    }
    v.gain?.disconnect();
    if(loops.get(v.name)===v)loops.delete(v.name);
    if(shot===v)shot=null;
    if(tail===v)tail=null;
    trim();
  }

  function create(name,item,loop,level=0) {
    const v={name,level,current:level,loop,page};
    if(item.buffer) {
      const source=v.source=ctx.createBufferSource();
      source.buffer=item.buffer;
      source.loop=loop;
      source.onended=()=>release(v);
    } else {
      const busy=[loops.get(name),shot,tail].some(s=>s?.tag===item.tag);
      const tag=v.tag=busy?new Audio(item.tag.src):item.tag;
      tag.loop=loop;
      if(tag.currentTime)tag.currentTime=0;
      tag.onended=()=>release(v);
      // 相邻 file 资源可能受跨源限制，保留元素原生输出。
      if(loop && ctx && !file && !busy) {
        try {
          v.link=item.link || (item.link=ctx.createMediaElementSource(tag));
        } catch { /* 不支持媒体节点时由元素直接输出 */ }
      }
      tag.volume=v.link?1:level*volume;
    }
    if(v.source || v.link) {
      v.gain=ctx.createGain();
      v.gain.gain.value=level;
      (v.source||v.link).connect(v.gain).connect(master);
    }
    if(v.source) {
      v.startedAt=ctx.currentTime;
      v.source.start();
    }
    return v;
  }

  function playTag(v,remaining) {
    if(!v.tag || !v.tag.paused || v.done)return;
    const tag=v.tag;
    const lost=error=>{
      if(v.done || !audible())return;
      release(v);
      if(!v.loop || !active(v.name))return failed(error);
      // 部分内置浏览器只允许在同步触摸调用里播放媒体。降级到已激活的
      // AudioContext 解码完整原曲，不重放开头，也不额外请求低音质替代品。
      if(ctx && !file) {
        discard(v.name);
        decodeInstead.add(v.name);
        refresh();
      } else failed(error);
    };
    function watchdog() {
      clearTimeout(v.expires);
      v.expires=setTimeout(()=>lost(new Error('Media timed out')),12000);
    }
    if(v.loop) {
      tag.onwaiting=watchdog;
      tag.onplaying=()=>clearTimeout(v.expires);
      tag.onerror=()=>lost(tag.error);
      watchdog();
    } else v.expires=setTimeout(()=>release(v),remaining);
    if(tag.preload!=='auto')tag.preload='auto';
    const attempt=v.waiting=tag.play();
    attempt?.then(()=>{
      if(v.done || v.waiting!==attempt)return;
      clearTimeout(v.expires);
      v.waiting=null;
    },error=>{
      if(v.waiting===attempt)lost(error);
    });
  }
  function fade(v,to,ms) {
    if(v.level===to && !(to===0 && ms<v.fadeMs))return;
    clearTimeout(v.timer);
    v.level=to;
    v.fadeMs=ms;
    if(!to)v.timer=setTimeout(()=>release(v),ms);
    if(v.gain) {
      v.gain.gain.setTargetAtTime(to,ctx.currentTime,Math.max(.001,ms/5000));
      return;
    }
    cancelAnimationFrame(v.frame);
    const from=v.current, start=performance.now();
    function step(now) {
      const t=clamp((now-start)/ms);
      v.current=from+(to-from)*t*t*(3-2*t);
      v.tag.volume=audible()?v.current*volume:0;
      if(t<1)v.frame=requestAnimationFrame(step);
    }
    v.frame=requestAnimationFrame(step);
  }

  function retire(carry=false) {
    clearTimeout(timeout);
    pending=null;
    if(!shot)return;
    // 已入队但尚未走过第一个音频渲染块的节点不能随翻页带走。
    const started=shot.tag ? !shot.waiting && !shot.tag.paused && shot.tag.currentTime>0 :
      ctx.state==='running' && ctx.currentTime>shot.startedAt;
    if(!started) {release(shot);return;}
    if(carry)return;
    release(tail);
    tail=shot;
    shot=null;
    fade(tail,0,85);
  }

  let scheduled=false;
  function prune() {
    if(scheduled)return;
    scheduled=true;
    queueMicrotask(()=>{
      scheduled=false;
      for(const [name,task] of loading) {
        if(!task.decoding && !wanted(name))task.controller.abort();
      }
      trim();
    });
  }

  // 音效有独立加载位置，优先准备当前触发、当前页和接下来两幕的短素材。
  function get(name,short) {
    if(loading.has(name))return;
    const item=cache.get(name);
    if(item?.error)return;
    if(item?.buffer || item?.tag || (item?.raw && !ctx)) {
      cache.delete(name);
      cache.set(name,item);
      return item;
    }
    if(!short && !file && !decodeInstead.has(name) && !src(name).startsWith('data:'))return media(name,true);
    let count=0;
    for(const t of loading.values())if(t.short===short)count++;
    if(count<(pending?.name===name?3:2))return load(name,short,item);
  }
  function refresh() {
    prune();
    if(master)master.gain.setTargetAtTime(audible()?volume:0,ctx.currentTime,.02);
    if(!allowed()) {
      clearTimeout(timeout);
      clearTimeout(preloadTimer);
      pending=null;
      release(shot);
      release(tail);
      for(const v of loops.values()) {
        if(!mix.has(v.name))release(v);
        else if(v.tag) {
          clearTimeout(v.expires);
          v.tag.pause();
        }
      }
      return;
    }
    if(!unlocked && !priming)return;
    if(pending && (pending.page!==page || performance.now()>=pending.until))pending=null;
    if(pending) {
      const item=get(pending.name,true);
      const left=pending.until-performance.now();
      if(left>0 && (item?.tag || (item?.buffer && ctx.state==='running'))) {
        shot=create(pending.name,item,false,pending.level);
        playTag(shot,left);
        pending=null;
      }
    }
    if(shot?.tag)shot.tag.volume=shot.level*volume;
    for(const name of cues)get(name,true);
    if(!unlocked)return;
    for(const [name,level] of mix) {
      const item=get(name,false);
      if(!item || item.raw || item.error)continue;
      const v=loops.get(name)||create(name,item,true);
      loops.set(name,v);
      if(v.tag && !v.link)v.tag.volume=v.current*volume;
      playTag(v);
      fade(v,level,blendMs);
    }
  }

  function warm(names=[],tracks) {
    cues=new Set();
    ahead=new Set(keys(tracks));
    for(const name of keys(names)) {
      if(!tracks && trackNames.has(name))ahead.add(name);
      else cues.add(name);
    }
    clearTimeout(preloadTimer);
    refresh();
    // 给高优先级画面和短音效让路。只多预载下一首，不并发下载后面整章。
    if(!allowed() || file || (!priming && !unlocked))return;
    const cover=priming && !unlocked;
    preloadTimer=setTimeout(()=>{
      if(!allowed() || navigator.connection?.saveData)return;
      const target=Array.from(ahead).filter(n=>!active(n) && !decodeInstead.has(n));
      for(const name of target.slice(0,cover && !unlocked?2:1)) {
        if(!cache.has(name) && !src(name).startsWith('data:'))media(name,true,cover && !unlocked?'auto':'metadata');
      }
    },cover?260:900);
  }
  function unlock() {
    if(!unlocked) {
      clearTimeout(preloadTimer);
      unlocked=true;
      priming=false;
      if(AudioCtx) {
        try {
          ctx=new AudioCtx();
          master=ctx.createGain();
          master.gain.value=0;
          master.connect(ctx.destination);
        } catch {ctx=master=null;}
      }
    }
    if(!paused && ctx)ctx.resume().then(refresh,failed);
    refresh();
  }
  window.addEventListener('online',()=>{
    for(const [name,item] of cache)if(item.error)discard(name);
    refresh();
  });

  return {
    unlock, warm,
    prime({tracks={},effects=[]}={}) {
      if(unlocked || !allowed())return;
      priming=true;
      for(const name of keys(tracks))trackNames.add(name);
      warm(effects,tracks);
    },
    pageChanged({carry=false}={}) {
      page++;
      retire(carry);
      prune();
    },
    cancelEffect() {
      retire();
      prune();
    },
    mix(tracks={},duration=1450) {
      blendMs=duration;
      mix=new Map(Object.entries(tracks).filter(([name,n])=>valid(name)&&clamp(n)>0).map(([name,n])=>[name,clamp(n)]));
      for(const name of mix.keys())trackNames.add(name);
      for(const [name,v] of loops) {
        if(mix.has(name))continue;
        if(!v.level || v.waiting || (v.tag && v.tag.readyState<2) ||
          (v.source && (ctx.state!=='running' || ctx.currentTime<=v.startedAt)))release(v);
        else fade(v,0,mix.size?blendMs:180);
      }
      refresh();
    },
    effect(name,level=1) {
      if(!audible() || !valid(name) || !clamp(level))return;
      retire();
      pending={name,level:clamp(level),until:performance.now()+deadline,page};
      timeout=setTimeout(()=>{pending=null;prune()},deadline);
      refresh();
    },
    setVolume(value){volume=clamp(value);refresh();},
    setMuted(value){muted=Boolean(value);refresh();},
    pause() {
      paused=true;
      refresh();
      if(ctx)ctx.suspend().catch(failed);
    },
    resume() {
      paused=false;
      if(unlocked)unlock();
      else if(priming)warm(Array.from(cues),Array.from(ahead));
    }
  };
};

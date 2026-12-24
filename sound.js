// 根据场景中的键名取同名 MP3。素材、播放实例和当前想听的声音分开管理。
window.createSound = function createSound(notify = () => {}) {
  const cache = new Map(), loading = new Map(), loops = new Map();
  const limit = 48 * 1024 * 1024, deadline = 800;
  const clamp = n => Math.max(0, Math.min(1, Number(n) || 0));
  const valid = name => typeof name === 'string' && /^[\p{L}\p{N}._-]+$/u.test(name);
  let ctx, master, unlocked = false, paused = false, muted = false, volume = .65;
  let mix = new Map(), warm = new Set(), pending, shot, tail, timeout, lastNotice = -Infinity;
  let blendMs = 1450;
  const audible = () => unlocked && !paused && !muted && volume > 0;

  function failed(error) {
    if (!audible() || error?.name === 'AbortError' || performance.now() - lastNotice < 4000) return;
    lastNotice = performance.now();
    notify(error?.name === 'NotAllowedError'
      ? '浏览器暂停了声音，点一下声音开关可重新开启'
      : '部分声音暂时无法播放，可继续阅读');
  }

  // LRU 只淘汰非在用的素材。立体声每分钟解码约占 22 MiB，不能按 MP3 大小估算。
  function trim() {
    let bytes = 0;
    for (const item of cache.values()) bytes += item.bytes;
    for (const [name,item] of cache) {
      if (cache.size <= 8 && bytes <= limit) break;
      if (mix.has(name) || loops.has(name) || [pending,shot,tail].some(s => s?.name === name)) continue;
      if (item.tag) {
        item.tag.removeAttribute('src');
        item.tag.load();
      }
      cache.delete(name);
      bytes -= item.bytes;
    }
  }

  async function decode(src, task) {
    let data;
    if (src.startsWith('data:') && src.slice(0,src.indexOf(',')).includes(';base64')) {
      const raw = atob(src.slice(src.indexOf(',') + 1));
      const bytes = new Uint8Array(raw.length);
      for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i);
      data = bytes.buffer;
    } else {
      const response = await fetch(src, {signal:task.controller.signal,priority:'low'});
      if (!response.ok) throw new Error('Audio unavailable');
      data = await response.arrayBuffer();
    }
    task.decoding = true;
    return ctx.decodeAudioData(data);
  }

  function prepare(name) {
    const src = window.media('assets/sound/' + name + '.mp3');
    // 直接双击文件夹内的 HTML 时，跨文件 fetch 会受限，改用原生播放器。
    if (!ctx || (location.protocol === 'file:' && !src.startsWith('data:'))) {
      const tag = new Audio(src);
      tag.preload = 'auto';
      tag.volume = 0;
      cache.set(name, {tag,bytes:0});
      return;
    }
    const task = {controller:new AbortController()};
    loading.set(name,task);
    const deadlineTimer=setTimeout(()=>task.controller.abort(),18000);
    decode(src,task).then(buffer => {
      cache.set(name,{buffer,bytes:buffer.length * buffer.numberOfChannels * 4});
    },error => {
      if (error.name !== 'AbortError' || mix.has(name)) cache.set(name,{error,bytes:0,until:performance.now()+4000});
    }).finally(() => {
      clearTimeout(deadlineTimer);
      loading.delete(name);
      refresh(); // 只按最新场景决定播放，慢请求不能切回旧场景。
    });
  }

  function release(v) {
    if (!v || v.done) return;
    v.done = true;
    clearTimeout(v.timer);
    clearTimeout(v.expires);
    cancelAnimationFrame(v.frame);
    if (v.tag) {
      v.tag.onended = null;
      v.tag.pause();
    } else {
      v.source.onended = null;
      v.source.stop();
      v.source.disconnect();
      v.gain.disconnect();
    }
    if (loops.get(v.name) === v) loops.delete(v.name);
    if (shot === v) shot = null;
    if (tail === v) tail = null;
    trim();
  }

  function create(name,item,loop,level=0) {
    const v = {name,level,current:level};
    if (item.buffer) {
      const source = v.source = ctx.createBufferSource();
      source.buffer = item.buffer;
      source.loop = loop;
      v.gain = ctx.createGain();
      v.gain.gain.value = level;
      source.connect(v.gain).connect(master);
      source.onended = () => release(v);
      source.start();
    } else {
      const busy = [loops.get(name),shot,tail].some(s => s?.tag === item.tag);
      const tag = v.tag = busy ? new Audio(item.tag.src) : item.tag;
      tag.loop = loop;
      tag.currentTime = 0;
      tag.onended = () => release(v);
      tag.volume = level * volume;
    }
    return v;
  }

  function playTag(v,remaining) {
    if (!v.tag || !v.tag.paused || v.done) return;
    // 原生播放器的 play() 也可能在弱网下等很久。
    if (remaining != null) v.expires = setTimeout(() => release(v),remaining);
    const attempt = v.waiting = v.tag.play();
    attempt?.then(() => {
      if (v.waiting !== attempt) return;
      clearTimeout(v.expires);
      v.waiting = null;
    },error => {
      // 快速暂停再继续时，前一次延迟拒绝的 play 不能销毁已恢复的播放器。
      if (v.done || !audible() || v.waiting !== attempt) return;
      release(v);
      failed(error);
    });
  }

  function fade(v,to,ms) {
    if (v.level === to && !(to === 0 && ms < v.fadeMs)) return;
    clearTimeout(v.timer);
    v.level = to;
    v.fadeMs = ms;
    if (!to) v.timer = setTimeout(() => release(v),ms);
    if (v.gain) {
      v.gain.gain.setTargetAtTime(to,ctx.currentTime,ms / 5000);
      return;
    }
    cancelAnimationFrame(v.frame);
    const from = v.current, start = performance.now();
    function step(now) {
      const t = clamp((now-start)/ms);
      v.current = from + (to-from) * t*t*(3-2*t);
      v.tag.volume = audible() ? v.current*volume : 0;
      if (t<1) v.frame = requestAnimationFrame(step);
    }
    v.frame = requestAnimationFrame(step);
  }

  function retireEffect() {
    clearTimeout(timeout);
    pending = null;
    if (shot?.waiting) release(shot);
    if (shot) {
      release(tail);
      tail = shot;
      shot = null;
      fade(tail,0,85);
    }
  }

  // 同一次翻页可能依次更新音轨、音效和预取列表。合并清理，避免先取消再重复请求。
  let pruning = false;
  function prune() {
    if (!loading.size || pruning) return;
    pruning = true;
    queueMicrotask(() => {
      pruning = false;
      for (const [name,task] of loading) {
        const wanted = name === pending?.name || mix.has(name) || warm.has(name);
        if (!task.decoding && (!audible() || !wanted)) task.controller.abort();
      }
    });
  }

  function refresh() {
    if (!unlocked) return;
    prune();
    if (master) master.gain.setTargetAtTime(audible() ? volume : 0,ctx.currentTime,.02);
    if (!audible()) {
      pending = null;
      release(shot);
      release(tail);
      for (const v of loops.values()) {
        if (!mix.has(v.name)) release(v);
        else v.tag?.pause();
      }
      return;
    }
    if (shot?.tag) shot.tag.volume = shot.level * volume;
    if (pending && performance.now() >= pending.until) pending = null;
    const needed = new Set([...mix.keys(),...warm]);
    if (pending) needed.delete(pending.name);
    const order = pending ? [pending.name,...needed] : needed;
    for (const name of order) {
      if (loading.has(name)) continue;
      if (cache.get(name)?.until <= performance.now()) cache.delete(name);
      if (!cache.has(name)) {
        // 预取只占一个解码槽。音效优先，不能让慢速预取挡住关键音效。
        const max = pending?.name === name ? 3 : mix.has(name) ? 2 : 1;
        if (loading.size >= max) continue;
        prepare(name);
      }
      const item = cache.get(name);
      if (!item) continue;
      cache.delete(name);
      cache.set(name,item);
      warm.delete(name);
      if (item.error) {
        if (mix.has(name) || pending?.name === name) failed(item.error);
        if (pending?.name === name) pending = null;
        continue;
      }
      if (mix.has(name)) {
        const v = loops.get(name) || create(name,item,true);
        loops.set(name,v);
        if (v.tag) v.tag.volume = v.current * volume;
        playTag(v);
        fade(v,mix.get(name),blendMs);
      }
      if (pending?.name === name) {
        const left = pending.until - performance.now();
        if (left > 0) {
          shot = create(name,item,false,pending.level);
          playTag(shot,left);
        }
        pending = null;
      }
    }
    trim();
  }

  function unlock() {
    if (!unlocked) {
      unlocked = true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
          master = ctx.createGain();
          master.gain.value = 0;
          master.connect(ctx.destination);
        } catch { ctx = master = null; }
      }
    }
    if (!paused && ctx) ctx.resume().catch(failed);
    refresh();
  }

  return {
    unlock,
    cancelEffect() {
      retireEffect();
      prune();
    },
    mix(tracks = {},duration=1450) {
      blendMs=duration;
      const previous = mix;
      mix = new Map(Object.entries(tracks).filter(([name,n]) => valid(name) && clamp(n)>0)
        .map(([name,n]) => [name,clamp(n)]));
      for (const [name,v] of loops) {
        if (mix.has(name)) continue;
        // 快翻只留最近一组淡出。全静音段更快收住尾音。
        if (!previous.has(name) && mix.size) release(v);
        else fade(v,0,mix.size ? blendMs : 180);
      }
      refresh();
    },
    warm(names = []) {
      warm = new Set(names.filter(valid).slice(0,6));
      refresh();
    },
    effect(name,level=1) {
      if (!audible() || !valid(name) || !clamp(level)) return;
      retireEffect();
      pending = {name,level:clamp(level),until:performance.now()+deadline};
      timeout = setTimeout(() => {
        if (pending) { pending = null; prune(); }
      },deadline);
      refresh();
    },
    setVolume(value) { volume = clamp(value); refresh(); },
    setMuted(value) { muted = Boolean(value); refresh(); },
    pause() {
      paused = true;
      refresh();
      if (ctx) ctx.suspend().catch(failed);
    },
    resume() {
      paused = false;
      if (unlocked) unlock();
    }
  };
};

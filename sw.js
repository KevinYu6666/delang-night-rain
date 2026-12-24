// Only this novel's entry and successfully fetched assets are kept locally.
const root = new URL(self.registration.scope);
const home = new URL('index.html', root).href;
const name = 'delang-night-rain-v5';
const openStore = () => caches.open(name);
async function store(key, response) {
  if (response.status !== 200 || response.redirected) return;
  if (key===home && !response.headers.get('content-type')?.includes('text/html')) return;
  try {
    const copy=response.clone();
    await (await openStore()).put(key,copy);
  } catch {} // Storage may be disabled or full. The reader still works.
}
async function saved(key) {
  try {return await (await openStore()).match(key);} catch {return undefined;}
}
self.addEventListener('install',event=>{
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim());
});
self.addEventListener('message',event=>{
  // Prime from the browser's HTTP cache only, never download the entire site.
  if(event.data!=='prime'||!event.source?.url?.startsWith(root.href))return;
  const page=new URL(event.source.url);
  if(page.pathname!==root.pathname && page.pathname!==new URL(home).pathname)return;
  event.waitUntil((async()=>{
    if(await saved(home))return;
    const res=await fetch(page.href,{cache:'force-cache'});
    await store(home,res);
  })().catch(()=>{}));
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(root.href)||req.headers.has('range'))return;
  const url=new URL(req.url);
  const entry=req.mode==='navigate' && (url.pathname===root.pathname || url.pathname===new URL(home).pathname);
  const asset=url.pathname.startsWith(root.pathname+'assets/') && /\.(webp|avif|jpg|mp3|woff2|js)$/.test(url.pathname);
  if(!entry&&!asset)return;
  // Revalidate the small document. During an outage use the last working
  // version. Leave unknown routes to the host's existing 404 recovery.
  if(entry){
    const net=fetch(req);
    event.waitUntil(net.then(res=>store(home,res)).catch(()=>{}));
    event.respondWith((async()=>{
      const fallback=await saved(home);
      if(!fallback)return net;
      const timer=new Promise(resolve=>setTimeout(()=>resolve(fallback),950));
      return Promise.race([timer,net.then(r=>r.ok?r:fallback,()=>fallback)]);
    })());
  }else{
    const prior=saved(req);
    const network=prior.then(hit=>hit?null:fetch(req));
    event.waitUntil(network.then(r=>r&&store(req,r)).catch(()=>{}));
    event.respondWith(prior.then(hit=>hit||network));
  }
});

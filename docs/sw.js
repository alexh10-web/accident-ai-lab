const CACHE='accident-ai-lab-web-v40';
const FILES=['./','./index.html','./style.css?v=39','./renderer.js?v=39','./lab.js?v=39','./lab.css?v=39','./minimal-lab.css?v=39','./traffic.css?v=39','./spring-buttons.css?v=39','./refined.css?v=39','./realistic.css?v=39','./spring-buttons.js?v=39','./traffic.js?v=39','./crash.js?v=39','./realistic-scene.js?v=39','./camera.js?v=39','./traffic-scene.js?v=39','./weather.js?v=39','./model.js?v=39','./model.json','./manifest.webmanifest','./axi.png','./mascot.css?v=39','./mascot.js?v=39'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith('accident-ai-lab-web-')||k==='accident-web-v12')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 // Texture resolution is chosen by the active renderer. Cache only the maps the device actually uses.
 if(/\/textures\/[^/]+\.webp$/.test(url.pathname)){
   e.respondWith(caches.open(CACHE).then(async cache=>{
     const hit=await cache.match(e.request);if(hit)return hit;
     const response=await fetch(e.request);if(response.ok)await cache.put(e.request,response.clone());return response;
   }));return;
 }
 const networkFirst=e.request.mode==='navigate'||/\.(css|js)$/.test(url.pathname);
 e.respondWith(caches.open(CACHE).then(async cache=>networkFirst?fetch(e.request,{cache:'no-cache'}).catch(()=>cache.match(e.request)):(await cache.match(e.request))||fetch(e.request)));
});





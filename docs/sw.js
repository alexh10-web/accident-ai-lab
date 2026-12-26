const CACHE='accident-ai-lab-web-v34';
const FILES=['./','./index.html','./style.css?v=34','./renderer.js?v=34','./lab.js?v=34','./lab.css?v=34','./minimal-lab.css?v=34','./traffic.css?v=34','./spring-buttons.css?v=34','./refined.css?v=34','./realistic.css?v=34','./spring-buttons.js?v=34','./traffic.js?v=34','./crash.js?v=34','./realistic-scene.js?v=34','./traffic-scene.js?v=34','./weather.js?v=34','./model.js','./model.json','./manifest.webmanifest','./axi.png','./mascot.css?v=34','./mascot.js?v=34'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith('accident-ai-lab-web-')||k==='accident-web-v12')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const networkFirst=e.request.mode==='navigate'||/\.(css|js)$/.test(url.pathname);
 e.respondWith(caches.open(CACHE).then(async cache=>networkFirst?fetch(e.request,{cache:'no-cache'}).catch(()=>cache.match(e.request)):(await cache.match(e.request))||fetch(e.request)));
});


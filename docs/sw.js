const CACHE='accident-ai-lab-web-v30';
const FILES=['./','./index.html','./style.css?v=30','./renderer.js?v=30','./lab.js?v=30','./lab.css?v=30','./minimal-lab.css?v=30','./traffic.css?v=30','./spring-buttons.css?v=30','./refined.css?v=30','./realistic.css?v=30','./spring-buttons.js?v=30','./traffic.js?v=30','./crash.js?v=30','./realistic-scene.js?v=30','./traffic-scene.js?v=30','./weather.js?v=30','./model.js','./model.json','./manifest.webmanifest','./axi.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith('accident-ai-lab-web-')||k==='accident-web-v12')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const networkFirst=e.request.mode==='navigate'||/\.(css|js)$/.test(url.pathname);
 e.respondWith(caches.open(CACHE).then(async cache=>networkFirst?fetch(e.request,{cache:'no-cache'}).catch(()=>cache.match(e.request)):(await cache.match(e.request))||fetch(e.request)));
});


const CACHE='accident-ai-lab-web-v38';
const FILES=['./','./index.html','./style.css?v=38','./renderer.js?v=38','./lab.js?v=38','./lab.css?v=38','./minimal-lab.css?v=38','./traffic.css?v=38','./spring-buttons.css?v=38','./refined.css?v=38','./realistic.css?v=38','./spring-buttons.js?v=38','./traffic.js?v=38','./crash.js?v=38','./realistic-scene.js?v=38','./camera.js?v=38','./traffic-scene.js?v=38','./weather.js?v=38','./model.js?v=38','./model.json','./manifest.webmanifest','./axi.png','./mascot.css?v=38','./mascot.js?v=38','./textures/asphalt-2k.webp?v=38','./textures/grass-2k.webp?v=38','./textures/concrete-2k.webp?v=38','./textures/facade-2k.webp?v=38'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith('accident-ai-lab-web-')||k==='accident-web-v12')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const networkFirst=e.request.mode==='navigate'||/\.(css|js)$/.test(url.pathname);
 e.respondWith(caches.open(CACHE).then(async cache=>networkFirst?fetch(e.request,{cache:'no-cache'}).catch(()=>cache.match(e.request)):(await cache.match(e.request))||fetch(e.request)));
});



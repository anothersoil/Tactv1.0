// Never cache classroom HTML, API responses, manifests, credentials, or recordings.
const CACHE='tact-install-public-v1';
const PUBLIC=['/offline.html','/assets/app/icon-180.png','/assets/app/icon-192.png','/assets/app/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PUBLIC))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tact-install-public-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);if(u.origin!==location.origin||event.request.method!=='GET')return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')));return}
 if(PUBLIC.includes(u.pathname))event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});

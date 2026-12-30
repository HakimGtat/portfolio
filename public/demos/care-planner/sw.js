/* Offline cache for one exact build. A new build = new VERSION = new cache; the old one keeps
   serving until the user taps "Update". Only same-origin GETs inside the app folder are touched,
   so calls to Google (added later) go straight to the network and are never cached. */
const VERSION="ddb52e25ba6d",PREFIX="care-app-",CACHE=PREFIX+VERSION,FILES=["./", "assets/plus-jakarta-sans-latin-wght-normal.153fc85b70.woff2", "assets/plus-jakarta-sans-latin-ext-wght-normal.38e3b8fd80.woff2", "assets/app.19e5880e8b.css", "assets/shell.bb4f53aabb.js", "assets/app.8cfda7df78.js", "assets/config.50d2f26fdf.js", "assets/sync.d21294c6d9.js", "assets/drive.f5e1ce4105.js", "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon.svg", "icons/maskable-512.png", "manifest.webmanifest"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(async u=>{
 const r=await fetch(new Request(u,{cache:"reload"}));
 /* refuse errors and login redirects: a failed install leaves the old version working */
 if(!r.ok||r.redirected)throw new Error("precache "+u);
 await c.put(u,r)})))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys()
 .then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k))))
 .then(()=>self.clients.claim())));
self.addEventListener("message",e=>{if(e.data==="skipWaiting")self.skipWaiting()});
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url),base=new URL(self.registration.scope);
 if(r.method!=="GET"||u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;
 const rel=u.pathname.slice(base.pathname.length);
 const key=r.mode==="navigate"&&(rel===""||rel==="index.html")?"./":r.url;
 e.respondWith(caches.open(CACHE).then(c=>c.match(key,{ignoreVary:true})).then(hit=>hit||fetch(r)))});

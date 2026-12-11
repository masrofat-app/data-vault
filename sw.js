var CACHE = 'datavault-v15';
var ASSETS = ['./','./index.html','./app.js','./keys.js','./ui.js','./manifest.json',
  './icon-192.png','./icon-512.png','./icon-maskable-192.png','./icon-maskable-512.png',
  './apple-touch-icon.png'];
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(ASSETS.map(function(u){ return c.add(new Request(u, {cache:'reload'})); }));
  }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ if(k !== CACHE) return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  var url = e.request.url;
  /* never cache the vault file or the GitHub API */
  if(e.request.method !== 'GET' || url.indexOf('api.github.com') >= 0 ||
     url.indexOf('vault.json') >= 0 || url.indexOf('raw.githubusercontent.com') >= 0){
    return;
  }
  e.respondWith(caches.match(e.request, {ignoreSearch:true}).then(function(hit){
    return hit || fetch(e.request);
  }));
});

// Guarda os arquivos do aplicativo no aparelho para abrir sem internet.
// Rede primeiro, sempre conferindo no servidor se há versão nova; se não houver conexão em 4 s, usa a cópia guardada.
const VERSAO='f44-v5.0';
const ARQUIVOS=['./','index.html','config.js','firebase.js','divisao.js','nuvem.js','xlsx.full.min.js','emblema.png','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSAO).then(c=>c.addAll(ARQUIVOS)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==VERSAO).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  e.respondWith(new Promise(resolve=>{
    let feito=false;
    const doCache=()=>caches.match(req,{ignoreSearch:true}).then(r=>r||caches.match('index.html'));
    const t=setTimeout(()=>{if(!feito){feito=true;doCache().then(r=>resolve(r||fetch(req)))}},4000);
    fetch(req,{cache:'no-cache'}).then(r=>{
      if(r&&r.ok){const c=r.clone();caches.open(VERSAO).then(ca=>ca.put(req,c))}
      if(!feito){feito=true;clearTimeout(t);resolve(r)}
    }).catch(()=>{if(!feito){feito=true;clearTimeout(t);doCache().then(r=>resolve(r||Response.error()))}});
  }));
});

/* Installed-app glue: service worker + safe updates, storage persistence, iOS file saving.
   Loaded before app.js; does not depend on app internals beyond #modal, #panel, #cons and html[lang]. */
(function(){
"use strict";
const TXT={
 en:{upd:"A new version is ready.",go:"Update",reload:"This app was updated.",rl:"Reload",later:"Later",file:"Your file is ready.",save:"Save file"},
 fr:{upd:"Une nouvelle version est prête.",go:"Mettre à jour",reload:"L’application a été mise à jour.",rl:"Recharger",later:"Plus tard",file:"Votre fichier est prêt.",save:"Enregistrer le fichier"}};
const tx=()=>TXT[document.documentElement.lang==="fr"?"fr":"en"];

function bar(msg,label,onGo,kind){
 let b=document.getElementById("pwabar");if(b)b.remove();
 b=document.createElement("div");b.id="pwabar";b.className="pwabar"+(kind?" "+kind:"");b.setAttribute("role","status");
 const s=document.createElement("span"),go=document.createElement("button"),no=document.createElement("button");
 s.textContent=msg;go.type=no.type="button";go.className="pwago";go.textContent=label;no.className="pwano";no.textContent=tx().later;
 go.onclick=()=>onGo(b);no.onclick=()=>b.remove();
 b.append(s,go,no);document.body.appendChild(b)}

/* ---- ask the browser not to evict data once installed ---- */
const standalone=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
if(standalone&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});

/* ---- iOS Home Screen app: blob downloads/opens can trap the user, so use the share sheet ---- */
if(navigator.standalone===true&&navigator.share&&navigator.canShare){
 const blobs=new Map(),mk=URL.createObjectURL.bind(URL),rm=URL.revokeObjectURL.bind(URL);
 URL.createObjectURL=o=>{const u=mk(o);if(o instanceof Blob)blobs.set(u,o);return u};
 URL.revokeObjectURL=u=>{blobs.delete(u);rm(u)};
 const share=(data)=>navigator.share(data).catch(e=>{
  /* the tap "expired" while a large backup was being prepared: ask for one more tap */
  if(e&&e.name==="NotAllowedError")bar(tx().file,tx().save,b=>{b.remove();navigator.share(data).catch(()=>{})},"pwafile")});
 document.addEventListener("click",e=>{
  const a=e.target.closest&&e.target.closest('a[href^="blob:"]');if(!a)return;
  const blob=blobs.get(a.href);if(!blob)return;
  const row=a.closest(".frow"),shown=row&&row.querySelector(".fmeta b");
  const name=a.getAttribute("download")||(shown&&shown.textContent)||"file";
  let file=new File([blob],name,{type:blob.type});
  if(!navigator.canShare({files:[file]}))file=new File([blob],name,{type:"text/plain"});
  if(!navigator.canShare({files:[file]}))return;
  e.preventDefault();e.stopPropagation();share({files:[file]})},true)}

/* ---- service worker ---- */
if(!("serviceWorker"in navigator)||!window.isSecureContext)return;
let asked=false;const had=!!navigator.serviceWorker.controller;let controlled=had;
const offer=reg=>bar(tx().upd,tx().go,()=>{
 asked=true;if(reg.waiting)reg.waiting.postMessage("skipWaiting");else location.reload()});
navigator.serviceWorker.addEventListener("controllerchange",()=>{
 if(asked){location.reload();return}
 /* another window accepted the update: never reload under the user's fingers */
 if(controlled)bar(tx().reload,tx().rl,()=>location.reload());
 controlled=true});
navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(reg=>{
 const watch=w=>{if(!w)return;const check=()=>{if(w.state==="installed"&&navigator.serviceWorker.controller)offer(reg)};w.addEventListener("statechange",check);check()};
 if(reg.waiting&&navigator.serviceWorker.controller)offer(reg);
 watch(reg.installing);
 reg.addEventListener("updatefound",()=>watch(reg.installing));
 let last=Date.now();
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&Date.now()-last>36e5){last=Date.now();reg.update().catch(()=>{})}})
}).catch(()=>{});
})();

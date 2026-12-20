/* Video components use the surrounding MkDocs Material theme and navigation. */
(()=>{
'use strict';
const version=document.currentScript?.src||'kkt-videos-playlist';
if(window.kktVideosLoaded===version)return;
window.kktVideosLoaded=version;
const bound=new WeakSet();
const videos=new Set();
const clean=s=>String(s).toLowerCase().replace(/ё/g,'е').replace(/\u0301/g,'');
const terms=s=>clean(s).split(/\s+/).filter(Boolean);
const match=(s,q)=>q.every(w=>clean(s).includes(w));
const time=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
const indexes=new Map();
function searchIndex(url){
 if(!indexes.has(url))indexes.set(url,fetch(url).then(response=>{
  if(!response.ok)throw new Error('Video search index unavailable');
  return response.json();
 }).catch(error=>{indexes.delete(url);throw error}));
 return indexes.get(url);
}
function requestedTime(){
 const u=new URL(location.href), raw=u.searchParams.get('t')||u.hash.match(/^#t=([\d.]+)/)?.[1];
 const n=Number(raw);return Number.isFinite(n)&&n>=0?n:0;
}
function bindFigure(root,start=Number(root.dataset.kktStart)||0){
 if(bound.has(root))return;
 bound.add(root);
 const video=root.querySelector('video'),fault=root.querySelector('[role=alert]'),waiting=root.querySelector('[role=status]');
 videos.add(video);
 const chapterLinks=Array.from(root.querySelectorAll('.kkt-video-player__chapters [data-kkt-seek]'));
 const lineLinks=Array.from(root.querySelectorAll('[data-kkt-line]'));
 let pending=start;
 function sync(){
  const t=video.currentTime||0;
  let current=null;
  for(const a of chapterLinks)if(Number(a.dataset.kktSeek)<=t)current=a;
  for(const a of chapterLinks){if(a===current)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')}
  const share=root.querySelector('[data-kkt-share]');
  if(share)share.href=root.dataset.kktPage+'?t='+Math.floor(t);
 }
 function jump(t,play){
  fault.hidden=true;pending=Math.max(0,Number(t)||0);
  if(video.readyState>=1){video.currentTime=Math.min(pending,video.duration||pending);pending=0}
  else if(!play)video.load();
  if(play)video.play().catch(error=>{if(error.name!=='AbortError'&&root.isConnected)fault.hidden=false});
 }
 root.addEventListener('click',event=>{
  const a=event.target.closest('[data-kkt-seek]');
  if(!a||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();jump(a.dataset.kktSeek,true);
 });
 video.addEventListener('loadedmetadata',()=>{fault.hidden=true;if(pending){video.currentTime=Math.min(pending,video.duration);pending=0}sync()});
 video.addEventListener('playing',()=>{waiting.hidden=true;fault.hidden=true});
 video.addEventListener('waiting',()=>{if(!video.paused)waiting.hidden=false});
 video.addEventListener('pause',()=>{waiting.hidden=true});
 video.addEventListener('error',()=>{waiting.hidden=true;fault.hidden=false});
 video.addEventListener('timeupdate',sync);
 const search=root.querySelector('[data-kkt-line-search]');
 search.addEventListener('input',()=>{
  const q=terms(search.value);let count=0;
  for(const a of lineLinks){const visible=match(a.textContent+' '+a.dataset.kktChapter,q);a.parentElement.hidden=!visible;if(visible)count++}
  root.querySelector('[data-kkt-no-lines]').hidden=!!count;
 });
 if(start)jump(start,false);
 sync();
}
function bindCatalogue(root){
 if(bound.has(root))return;
 bound.add(root);
 const stage=root.querySelector('[data-kkt-stage]'),search=root.querySelector('[data-kkt-all-search]');
 const entries=Array.from(root.querySelectorAll('[data-kkt-select]')).map(link=>{
  const template=root.querySelector('template[data-kkt-template="'+link.dataset.kktSelect+'"]');
  return {link,template,no:Number(link.dataset.kktSelect),lines:Array.from(template.content.querySelectorAll('[data-kkt-line]')),hit:null};
 });
 let selected;
 function select(entry,t=0){
  const previous=stage.querySelector('video');
  if(previous){previous.pause();videos.delete(previous)}
  stage.replaceChildren(entry.template.content.cloneNode(true));
  selected=entry;
  for(const e of entries){if(e===entry)e.link.setAttribute('aria-current','true');else e.link.removeAttribute('aria-current')}
  bindFigure(stage.querySelector('.kkt-video-player'),t);
 }
 for(const entry of entries)entry.link.addEventListener('click',event=>{
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();select(entry,Number(entry.hit?.dataset.kktSeek)||0);
  history.replaceState(null,'','#'+entry.no);
  if(matchMedia('(max-width:62rem)').matches)stage.scrollIntoView({block:'start'});
 });
 search.addEventListener('input',()=>{
  const q=terms(search.value);let count=0;
  for(const entry of entries){
   const titleMatch=match(String(entry.no).padStart(2,'0')+' '+entry.link.dataset.kktTitle,q);
   entry.hit=!titleMatch&&q.length?entry.lines.find(a=>match(a.textContent+' '+a.dataset.kktChapter,q)):null;
   const show=titleMatch||!!entry.hit;entry.link.parentElement.hidden=!show;if(show)count++;
   const note=entry.link.querySelector('[data-kkt-match]');note.hidden=!entry.hit;
   note.textContent=entry.hit?time(Number(entry.hit.dataset.kktSeek))+' '+entry.hit.dataset.kktChapter:'';
  }
  root.querySelector('[data-kkt-no-videos]').hidden=!!count;
 });
 const no=Number(location.hash.slice(1).split('/')[0]);
 select(entries.find(e=>e.no===no)||entries[0],requestedTime());
 root.addEventListener('kkt:select',event=>{const e=entries.find(x=>x.no===event.detail);if(e&&e!==selected)select(e)});
}
function bindPlaylist(root){
 if(bound.has(root))return;
 bound.add(root);
 const search=root.querySelector('[data-kkt-all-search]');
 const entries=Array.from(root.querySelectorAll('[data-kkt-select]')).map(link=>({
  link,no:link.dataset.kktSelect,url:link.getAttribute('href'),note:link.querySelector('[data-kkt-match]')
 }));
 let sequence=0;
 function filter(q,index){
  let count=0;
  for(const entry of entries){
   const titleMatch=match(String(entry.no).padStart(2,'0')+' '+entry.link.dataset.kktTitle,q);
   const hit=!titleMatch&&q.length?(index?.[entry.no]||[]).find(row=>match(row.text+' '+row.label,q)):null;
   const show=titleMatch||!!hit;
   entry.link.parentElement.hidden=!show;if(show)count++;
   entry.note.hidden=!hit;entry.note.textContent=hit?time(hit.time)+' '+hit.label:'';
   entry.link.setAttribute('href',entry.url+(hit?'?t='+hit.time:''));
  }
  root.querySelector('[data-kkt-no-videos]').hidden=!!count;
 }
 search.addEventListener('input',async()=>{
  const current=++sequence,q=terms(search.value);
  filter(q,null);
  if(!q.length)return;
  try{
   const index=await searchIndex(root.dataset.kktIndex);
   if(current===sequence&&root.isConnected)filter(q,index);
  }catch(error){if(current===sequence&&root.isConnected)filter(q,null)}
 });
 requestAnimationFrame(()=>{
  const selected=root.querySelector('[aria-current="page"]');
  if(selected&&root.isConnected&&matchMedia('(min-width:62.001rem)').matches){
   root.scrollTop+=selected.getBoundingClientRect().top-root.getBoundingClientRect().top-root.clientHeight/2+selected.clientHeight/2;
  }
 });
}
function init(){
 for(const video of videos)if(!video.isConnected){video.pause();videos.delete(video)}
 for(const root of document.querySelectorAll('[data-kkt-catalog]'))bindCatalogue(root);
 for(const root of document.querySelectorAll('[data-kkt-playlist]'))bindPlaylist(root);
 for(const root of document.querySelectorAll('.kkt-video-player'))bindFigure(root,Number(root.dataset.kktStart)||requestedTime());
}
window.addEventListener('hashchange',()=>{
 const no=Number(location.hash.slice(1));
 const root=document.querySelector('[data-kkt-catalog]');
 if(root&&no)root.dispatchEvent(new CustomEvent('kkt:select',{detail:no}));
});
if(typeof document$!=='undefined')document$.subscribe(init);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

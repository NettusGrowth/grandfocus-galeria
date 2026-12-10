/* Grand Focus - indicadores de formulario: sem valores digitados, cookies ou perfil pessoal. */
(()=>{
'use strict';
if(location.hostname!=='galeria.grandfocus.com.br')return;
const params=new URLSearchParams(location.search);
if(params.get('preview')==='1'||params.get('sem_metricas')==='1')return;
if(navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return;
const part=location.pathname.split('/').filter(Boolean)[1]||'';
const aliases={'jardim-encantado-fada-acucarada-2026':'natal-fada-acucarada-2026',
 'natal-fada-acucarada-2026':'natal-fada-acucarada-2026','fada-natal':'natal-fada-acucarada-2026',
 'gente-que-danca':'gente-que-danca-2026','gente-que-danca-2026':'gente-que-danca-2026',
 'festival-de-danca-uftm-2026':'festival-de-danca-uftm-2026'};
const slug=aliases[part]||part;
if(!/^[a-z0-9-]{1,60}$/.test(slug)||['admin','planilha','metricas'].includes(slug))return;
if(typeof crypto?.randomUUID!=='function')return;
const clean=(value,max)=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,max);
const grupo=clean(params.get('gf_grupo')||params.get('grupo'),48)||'sem-grupo';
const origem=clean(params.get('utm_source'),24)||'direto';
const key='gf_metricas_sessao_'+slug+'_'+grupo;
let sessao=crypto.randomUUID();
try{
 const saved=JSON.parse(sessionStorage.getItem(key)||'null');
 if(saved&&/^[0-9a-f-]{36}$/i.test(saved.id)&&Date.now()-saved.at<1800000)sessao=saved.id;
 sessionStorage.setItem(key,JSON.stringify({id:sessao,at:Date.now()}));
}catch{}
const endpoint='https://selnsjtumkxjrtnqofqx.supabase.co/functions/v1/gf-form-metricas';
function registrar(tipo,detalhe='',segundos=0){
 const payload={action:'evento',slug,sessao,grupo,origem,tipo,detalhe:clean(detalhe,48),segundos};
 try{
  const blob=new Blob([JSON.stringify(payload)],{type:'text/plain;charset=UTF-8'});
  if(typeof navigator.sendBeacon==='function'&&navigator.sendBeacon(endpoint,blob))return;
  void fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},
   body:JSON.stringify(payload),mode:'cors',keepalive:true,credentials:'omit'}).catch(()=>{});
 }catch{}
}
const onceKeys=new Set();
function once(tipo,detalhe=''){
 const k=tipo+'|'+detalhe;
 if(onceKeys.has(k))return;
 onceKeys.add(k);registrar(tipo,detalhe);
}
const formatDay=d=>String(d||'').replace(/[^0-9-]/g,'').slice(0,10);
let selectedDay='';
function day(){
 return selectedDay||formatDay(document.querySelector('[data-day][aria-pressed="true"]')?.dataset.day)||'geral';
}
function formTarget(node){return node?.closest?.('#gf-fada-form,#gente-form,#uftm-form,#contract-form')}
function hasHoneypot(node){return !!node?.closest?.('.gf-honey,.trap,.honey,.honeypot')||['website','gf-website','company-website'].includes(node?.id)}
function started(e){
 if(!formTarget(e.target)||hasHoneypot(e.target))return;
 once('inicio');
}
document.addEventListener('input',started,{passive:true});
document.addEventListener('change',e=>{
 started(e);
 const target=e.target;
 if(target?.matches?.('input[name="pacote"]'))registrar('pacote',target.value);
},{passive:true});
document.addEventListener('click',e=>{
 const t=e.target?.closest?.('button');
 if(!t||t.disabled)return;
 if(t.matches('[data-day]')){selectedDay=formatDay(t.dataset.day);registrar('dia',selectedDay)}
 else if(t.matches('[data-period]'))registrar('periodo',day()+'_'+String(t.dataset.period||''));
 else if(t.matches('[data-count]'))registrar('quantidade',String(t.dataset.count||''));
 else if(t.matches('#gf-slots button:not(.gf-more-slots)')){
  registrar('horario',day()+'_'+String(t.textContent||'').trim().slice(0,5).replace(':',''));
 }else if(t.matches('#gente-times button.time-option')){
  registrar('horario','2026-12-15_'+String(t.dataset.time||'').replace(':',''));
 }else if(t.id==='form-step-next'||t.id==='form-step-back'){
  registrar('etapa',t.id==='form-step-next'?'avancar':'voltar');
 }
},{passive:true});
window.GFMetricas=Object.freeze({
 enviado:()=>once('envio'),
 checkout:()=>once('checkout'),
 evento:(tipo,detalhe)=>{if(['etapa','periodo','dia','sem_vagas'].includes(tipo))registrar(tipo,detalhe)},
 semVagas:(dia,periodo)=>once('sem_vagas',String(dia||'geral')+'_'+String(periodo||'geral'))
});
registrar('visita');

// Primeira-parte: profundidade de leitura e elementos que realmente apareceram na tela.
// Nunca registramos nome, telefone, texto, rolagem exata ou identificador pessoal.
const maxDocumentScroll=()=>Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
let scrollQueued=false;
function checkScrollDepth(){
 scrollQueued=false;
 const total=maxDocumentScroll();
 if(total<150)return;
 const viewed=Math.min(100,Math.floor(100*window.scrollY/total));
 for(const threshold of [25,50,75,90])if(viewed>=threshold)once('etapa','rolagem-'+threshold);
}
window.addEventListener('scroll',()=>{
 if(scrollQueued)return;
 scrollQueued=true;
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(checkScrollDepth);
 else checkScrollDepth();
},{passive:true});
function observeExposure(selector,stage){
 if(typeof IntersectionObserver!=='function')return;
 const el=document.querySelector(selector);
 if(!el)return;
 const observer=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting && e.target.getClientRects().length)){
   once('etapa',stage);
   observer.disconnect();
  }
 },{threshold:0});
 observer.observe(el);
}
observeExposure('#gente-form, #gf-fada-form, #uftm-form, #contract-form','formulario-visivel');
observeExposure('.price-cards, .gf-pricing, .gf-price-cards','precos-visiveis');
observeExposure('#gente-schedule-question, #gf-time-block','horarios-visiveis');

// Tempo ativo aproximado, sem registrar teclas, texto, rolagem ou identidade.
let last=Date.now(),active=true,lastActivity=Date.now(),buffer=0;
function activeNow(){return !document.hidden&&document.hasFocus()&&Date.now()-lastActivity<60000;}
function flush(){
 const seconds=Math.min(30,Math.floor(buffer/1000));
 if(seconds>0){buffer-=seconds*1000;registrar('tempo','',seconds)}
}
function tick(){
 const now=Date.now();
 if(active)buffer+=Math.max(0,Math.min(20000,now-last));
 last=now;active=activeNow();flush();
}
for(const name of ['pointerdown','keydown','scroll']){
 window.addEventListener(name,()=>{lastActivity=Date.now()},{passive:true});
}
document.addEventListener('visibilitychange',tick);
window.addEventListener('focus',tick);
window.addEventListener('blur',tick);
window.addEventListener('pagehide',tick);
setInterval(tick,15000);
})();
import {packages,money,normalizePhone,validate} from './core.mjs';
const SLUG='festival-de-danca-uftm-2026',API='https://selnsjtumkxjrtnqofqx.supabase.co/functions/v1/contratacao-publica',KEY='sb_publishable_a_yXSwHeOJNSw39UZsh4GQ_7SepV9i0';
const preview=location.hostname!=='galeria.grandfocus.com.br'||new URLSearchParams(location.search).get('preview')==='1';
const $=id=>document.getElementById(id),form=$('uftm-form');let submitting=false,token=null;
function get(){return {...Object.fromEntries(new FormData(form)),responsavel:$('responsibility').checked,aceite:$('accept').checked,company_website:$('website').value}}
function update(){const p=get(),other=p.para==='outro',pkg=Object.hasOwn(packages,p.pacote)?packages[p.pacote]:null;$('other').hidden=!other;$('bailarino').required=other;$('bailarino').disabled=!other;$('coreos').hidden=!pkg?.stage;$('coreografias').disabled=!pkg?.stage;$('sum-name').textContent=(other?p.bailarino:p.para==='mim'?p.nome:'')?.trim()||'—';$('sum-package').textContent=pkg?.name||'—';$('sum-total').textContent=pkg?money(pkg.cents):'—';$('sum-recap-total').textContent=$('sum-total').textContent;$('sum-payment').textContent=p.preferencia==='pix'?'Pix':p.preferencia==='credito'?'Cartão de crédito':'—';}
async function api(action,body={}){const res=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:JSON.stringify({action,campaign_slug:SLUG,...body}),signal:AbortSignal.timeout(17000)});const out=await res.json();if(!res.ok)throw new Error(out.error||'Não foi possível concluir. Tente novamente.');return out}
function open(){form.hidden=false;$('closed').hidden=true;update()}
async function init(){if(preview){$('preview').hidden=false;open();return}try{const out=await api('uftm_status');if(out.disponivel===true)open();else $('closed').textContent='As solicitações desta experiência ainda não estão disponíveis.'}catch{$('closed').textContent='Não foi possível consultar a disponibilidade. Entre em contato com a Grand Focus.'}}

function maskWhatsapp(value){
 let digits=String(value||'').replace(/\D/g,'')
 if(digits.startsWith('55')&&digits.length>11)digits=digits.slice(2)
 digits=digits.slice(0,11)
 if(!digits)return ''
 if(digits.length<=2)return '('+digits
 const area='('+digits.slice(0,2)+')',local=digits.slice(2)
 if(local.length<=4)return area+' '+local
 if(digits.length<=10)return area+' '+local.slice(0,4)+'-'+local.slice(4)
 if(local.length<=5)return area+' '+local
 return area+' '+local.slice(0,5)+'-'+local.slice(5)
}
form.addEventListener('input',update);$('whatsapp').addEventListener('input',()=>{$('whatsapp').value=maskWhatsapp($('whatsapp').value)});form.addEventListener('change',update);
$('whatsapp').addEventListener('blur',()=>{const s=normalizePhone($('whatsapp').value);if(s.length===10||s.length===11)$('whatsapp').value='('+s.slice(0,2)+') '+s.slice(2,-4)+'-'+s.slice(-4)});
form.addEventListener('submit',async e=>{e.preventDefault();if(submitting)return;$('error').hidden=true;let p;try{p=validate(get())}catch(err){$('error').textContent=err.message;$('error').hidden=false;return}submitting=true;$('submit').disabled=true;$('submit').textContent='Enviando…';try{if(!preview){token ||= crypto.randomUUID();const out=await api('uftm_inscrever',{...p,idempotencia:token});if(out.ok!==true)throw new Error('Não foi possível registrar a solicitação. Tente novamente.')}else{$('success-message').textContent='Simulação concluída. Na versão publicada, a equipe entrará em contato pelo WhatsApp para dar continuidade à contratação.';$('contact').hidden=true;$('reset').hidden=false}form.hidden=true;$('success').hidden=false;$('success').focus();$('success').scrollIntoView({block:'start'});token=null}catch(err){$('error').textContent=err.message||'Não foi possível enviar. Tente novamente.';$('error').hidden=false}finally{submitting=false;$('submit').disabled=false;$('submit').textContent='Enviar solicitação e continuar'}});
$('reset').addEventListener('click',()=>{form.reset();$('success').hidden=true;open();$('contratacao').scrollIntoView()});void init();
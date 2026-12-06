import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
const URL_BASE='https://selnsjtumkxjrtnqofqx.supabase.co';
const KEY='sb_publishable_a_yXSwHeOJNSw39UZsh4GQ_7SepV9i0';
const client=createClient(URL_BASE,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const count=n=>new Intl.NumberFormat('pt-BR').format(Number(n)||0);
const percent=(a,b)=>b?Math.round(1000*Number(a)/Number(b))/10:0;
const elapsed=n=>{const sec=Number(n)||0;return sec<60?Math.round(sec)+' s':(Math.round(sec/6)/10).toLocaleString('pt-BR')+' min'};
const message=txt=>$('feedback').textContent=txt;
let campaigns=[],allLinks=[];
function item(tag,txt){const e=document.createElement(tag);e.textContent=String(txt);return e}
function empty(root,colspan,msg){const tr=document.createElement('tr'),td=item('td',msg);td.className='empty';td.colSpan=colspan;tr.append(td);root.append(tr)}
function populateTable(id,items,cols){
 const root=$(id);root.replaceChildren();
 if(!items.length){empty(root,cols.length,'Ainda não há dados para este período.');return}
 for(const row of items){const tr=document.createElement('tr');for(const v of cols.map(fn=>fn(row)))tr.append(item('td',v));root.append(tr)}
}
function reportView(data){
 const t=data?.totais||{};
 for(const [id,key] of [['views','visitas'],['sessions','sessoes'],['starts','iniciaram'],['sent','enviaram'],['checkout','checkout'],['incomplete','incompletos']])$(id).textContent=count(t[key]);
 $('time').textContent=elapsed(t.tempo_medio_segundos);
 $('real-records').textContent=count(data?.registros_reais_sem_atribuicao);
 $('conversion').textContent='Conversão monitorada: '+percent((Number(t.enviaram)||0)+(Number(t.checkout)||0),t.sessoes).toLocaleString('pt-BR')+'%';
 populateTable('groups-table',data?.grupos||[],[
  r=>(r.grupo==='sem-grupo'?'Sem grupo':r.grupo)+' · '+r.origem,
  r=>count(r.visitas),r=>count(r.sessoes),r=>count(r.iniciaram),r=>count(r.enviaram),
  r=>count(r.checkout),r=>count(r.incompletos),r=>elapsed(r.tempo_medio_segundos),r=>percent((Number(r.enviaram)||0)+(Number(r.checkout)||0),r.sessoes).toLocaleString('pt-BR')+'%'
 ]);
 const labels={dia:'Dia selecionado',periodo:'Período escolhido',horario:'Horário selecionado',
  sem_vagas:'Sem horários livres',pacote:'Pacote escolhido',quantidade:'Quantidade de alunos',etapa:'Navegação'};
 populateTable('events-table',data?.acoes||[],[
  r=>labels[r.tipo]||r.tipo,r=>String(r.detalhe||'').replaceAll('_',' '),
  r=>(r.grupo==='sem-grupo'?'Sem grupo':r.grupo)+' · '+(r.origem||'direto'),
  r=>count(r.cliques),r=>count(r.sessoes)
 ]);
}
async function report(){
 const slug=$('campaign').value,dias=Number($('period').value);
 if(!slug)return;
 message('Consultando informações...');
 $('refresh').disabled=true;
 try{
  const {data}=await client.auth.getSession();
  const token=data?.session?.access_token;
  if(!token)throw Error('Entre novamente na administração.');
  const res=await fetch(URL_BASE+'/functions/v1/gf-form-metricas',{
   method:'POST',headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+token},
   body:JSON.stringify({action:'resumo',slug,dias}),signal:AbortSignal.timeout(20000)
  });
  const out=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(out.error||'Não foi possível carregar as métricas.');
  reportView(out.dados);
  message('Atualizado: '+new Date().toLocaleTimeString('pt-BR'));
 }catch(e){message(e.message||'Falha ao consultar as métricas.');}
 finally{$('refresh').disabled=false}
}
function slugify(t){
 return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)
}
function formUrl(slug){
 if(slug==='natal-fada-acucarada-2026')return '/contratar/jardim-encantado-fada-acucarada-2026/';
 if(slug==='gente-que-danca-2026')return '/contratar/gente-que-danca-2026/';
 return '/contratar/'+encodeURIComponent(slug)+'/';
}
async function copy(text){
 try{await navigator.clipboard.writeText(text);message('Link copiado.')}catch{
  const temp=document.createElement('textarea');temp.value=text;document.body.append(temp);temp.select();
  const ok=document.execCommand('copy');temp.remove();message(ok?'Link copiado.':'Não foi possível copiar. Selecione o link na tela.');
 }
}
function generate(){
 $('links').replaceChildren();allLinks=[];
 const slug=$('campaign').value;
 if(!slug){message('Selecione uma campanha.');return}
 const names=$('group-names').value.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
 const unique=[...new Set(names.map(slugify).filter(Boolean))].slice(0,30);
 if(!unique.length){message('Informe pelo menos um grupo.');$('copy-all').disabled=true;return}
 for(const name of unique){
  const url=new URL(formUrl(slug),window.location.origin);
  url.searchParams.set('gf_grupo',name);url.searchParams.set('utm_source','whatsapp');
  const str=url.toString();allLinks.push(name+': '+str);
  const row=document.createElement('div');row.className='link-row';
  const div=document.createElement('div');div.append(item('strong',name),item('code',str));
  const b=item('button','Copiar link');b.type='button';b.addEventListener('click',()=>copy(str));
  row.append(div,b);$('links').append(row);
 }
 $('copy-all').disabled=false;
 message(unique.length+' links prontos para copiar.');
}
async function init(){
 const {data}=await client.auth.getSession();
 if(!data?.session){$('auth').hidden=false;return}
 try{
  const jwt=data.session.access_token;
  const res=await fetch(URL_BASE+'/functions/v1/contratacao-admin',{
   method:'POST',headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+jwt},
   body:JSON.stringify({action:'listar_campanhas',incluir_ocultas:true})
  });
  const out=await res.json();
  if(!res.ok)throw Error(out.error||'Acesso não autorizado');
  campaigns=Array.isArray(out.campanhas)?out.campanhas:[];
  for(const c of campaigns){
   if(!c.slug)continue;
   const opt=new Option(c.nome_publico||c.slug,c.slug);
   $('campaign').append(opt);
  }
  if(!$('campaign').options.length)throw Error('Nenhuma campanha disponível.');
  const requested=new URLSearchParams(location.search).get('campanha');
  if(requested&&campaigns.some(c=>c.slug===requested))$('campaign').value=requested;
  $('auth').hidden=true;$('dashboard').hidden=false;
  await report();
 }catch(e){$('auth').hidden=false;$('auth').querySelector('p').textContent=e.message}
}
$('generate').addEventListener('click',generate);
$('copy-all').addEventListener('click',()=>copy(allLinks.join('\n')));
$('campaign').addEventListener('change',()=>{report();$('links').replaceChildren();$('copy-all').disabled=true});
$('period').addEventListener('change',report);
$('refresh').addEventListener('click',report);
void init();
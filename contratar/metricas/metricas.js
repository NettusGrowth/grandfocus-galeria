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

function reportSlotFunnel(actions,slug){
 const box=$('slot-funnel');
 const active=slug==='natal-fada-acucarada-2026';
 box.hidden=!active;
 if(!active)return;
 const pattern=/^horarios-(sugestoes|botao-visivel|abriu|fechou|fechou-sem-escolha|mudou-sem-escolha|saiu-sem-escolha|selecionou-lista|selecionou-sugestao)-(\d{8})-(morning|afternoon)$/;
 const stages=new Map(),rows=new Map();
 for(const action of actions){
  if(action.tipo!=='etapa')continue;
  const match=pattern.exec(String(action.detalhe||''));
  if(!match)continue;
  const [,stage,date,period]=match;
  stages.set(stage,(stages.get(stage)||0)+Number(action.sessoes||0));
  const key=[date,period,action.grupo||'sem-grupo',action.origem||'direto'].join('|');
  if(!rows.has(key))rows.set(key,{date,period,grupo:action.grupo||'sem-grupo',origem:action.origem||'direto',seen:0,open:0,selected:0,noChoice:0});
  const row=rows.get(key),n=Number(action.sessoes||0);
  if(stage==='botao-visivel')row.seen+=n;
  if(stage==='abriu')row.open+=n;
  if(stage==='selecionou-lista')row.selected+=n;
  if(['fechou-sem-escolha','mudou-sem-escolha','saiu-sem-escolha'].includes(stage))row.noChoice+=Number(action.cliques||0);
 }
 $('slot-suggestions').textContent=count(stages.get('sugestoes'));
 $('slot-visible').textContent=count(stages.get('botao-visivel'));
 $('slot-opened').textContent=count(stages.get('abriu'));
 $('slot-selected').textContent=count(stages.get('selecionou-lista'));
 $('slot-no-choice').textContent=count(
  (stages.get('fechou-sem-escolha')||0)+(stages.get('mudou-sem-escolha')||0)+(stages.get('saiu-sem-escolha')||0));
 const list=[...rows.values()].sort((a,b)=>a.date===b.date?a.grupo.localeCompare(b.grupo):a.date.localeCompare(b.date));
 populateTable('slot-table',list,[
  r=>r.date.slice(6,8)+'/'+r.date.slice(4,6)+(r.period==='morning'?' · Manhã':' · Tarde'),
  r=>(r.grupo==='sem-grupo'?'Sem grupo':r.grupo)+' · '+r.origem,
  r=>count(r.seen),r=>count(r.open),r=>count(r.selected),r=>count(r.noChoice)
 ]);
}


function reportGenteFunnel(actions,slug){
 const root=$('gente-funnel');
 if(!root)return;
 const active=slug==='gente-que-danca-2026';
 root.hidden=!active;
 if(!active)return;
 const stages=new Map(),rows=new Map();
 const keys={
  'precos-visiveis':'prices','form-visivel':'form',
  'grade-visivel':'grade','botao-visivel':'button',
  'abriu-lista':'opened','tentou-enviar':'attempted',
  'escolheu-horario':'selected',
  'selecionou-lista':'listSelected','selecionou-sugestao':'suggested',
  'falha-consulta':'errors','form-indisponivel':'errors'
 };
 for(const a of actions){
  if(a.tipo!=='etapa'||!String(a.detalhe||'').startsWith('gente-'))continue;
  const stage=String(a.detalhe).slice(6);
  if(!keys[stage])continue;
  const n=Number(a.sessoes)||0;
  stages.set(stage,(stages.get(stage)||0)+n);
  const label=(a.grupo||'sem-grupo')+'|'+(a.origem||'direto');
  if(!rows.has(label))rows.set(label,{grupo:a.grupo||'sem-grupo',origem:a.origem||'direto',prices:0,form:0,grade:0,button:0,opened:0,selected:0,suggested:0,listSelected:0,errors:0,attempted:0});
  rows.get(label)[keys[stage]]+=n;
 }
 // Uma mesma sessao pode explorar sugestoes e lista; contar escolha total uma unica vez.
 const stats={'gente-prices':'precos-visiveis','gente-form':'form-visivel','gente-grade':'grade-visivel','gente-button':'botao-visivel','gente-opened':'abriu-lista','gente-attempted':'tentou-enviar','gente-selected':'escolheu-horario','gente-suggested':'selecionou-sugestao','gente-list-selected':'selecionou-lista'};
 for(const [id,stage] of Object.entries(stats))$(id).textContent=count(stages.get(stage)||0);
 $('gente-error').textContent=count((stages.get('falha-consulta')||0)+(stages.get('form-indisponivel')||0));
 const all=[...rows.values()].sort((a,b)=>b.form-a.form||b.grade-a.grade);
 populateTable('gente-funnel-table',all,[
  a=>(a.grupo==='sem-grupo'?'Sem grupo':a.grupo)+' · '+a.origem,
  a=>count(a.prices),a=>count(a.form),a=>count(a.grade),a=>count(a.button),
  a=>count(a.opened),a=>count(a.selected),a=>count(a.suggested),a=>count(a.listSelected),a=>count(a.errors),a=>count(a.attempted)
 ]);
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
 reportSlotFunnel(data?.acoes||[],$('campaign').value);
 reportGenteFunnel(data?.acoes||[],$('campaign').value);
 const labels={dia:'Dia selecionado',periodo:'Período escolhido',horario:'Horário selecionado',
  sem_vagas:'Sem horários livres',pacote:'Pacote escolhido',quantidade:'Quantidade de alunos',etapa:'Navegação'};
 populateTable('events-table',(data?.acoes||[]).filter(r=>!(r.tipo==='etapa'&&(String(r.detalhe||'').startsWith('horarios-')||String(r.detalhe||'').startsWith('gente-')))),[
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
 const media=slugify($('message-tag').value).slice(0,20);
 for(const name of unique){
  const identified=media?name.slice(0,Math.max(1,48-media.length-1))+'-'+media:name;
  const url=new URL(formUrl(slug),window.location.origin);
  url.searchParams.set('gf_grupo',identified);url.searchParams.set('utm_source','whatsapp');
  const str=url.toString();allLinks.push(identified+': '+str);
  const row=document.createElement('div');row.className='link-row';
  const div=document.createElement('div');div.append(item('strong',identified),item('code',str));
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
   body:JSON.stringify({action:'listar_campanhas'})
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
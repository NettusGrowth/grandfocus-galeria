import {createClient} from 'https://esm.sh/@supabase/supabase-js@2'
const BASE='https://selnsjtumkxjrtnqofqx.supabase.co'
const KEY='sb_publishable_a_yXSwHeOJNSw39UZsh4GQ_7SepV9i0'
const client=createClient(BASE,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})
const slug=(new URLSearchParams(location.search).get('campanha')||'entre-estacoes').replace(/\/+$/,'')
const $=id=>document.getElementById(id)
const uftmWithoutSchedule=slug==='festival-de-danca-uftm-2026'
const showBaseColumn=i=>!uftmWithoutSchedule||i<4||i>6
if(uftmWithoutSchedule){
 $('schedule-guide').hidden=true
 $('schedule-guide').style.display='none'
 $('sheet-help').textContent='Clique em Editar para corrigir nomes, contatos, anotações e cores. Remover arquiva respostas sem pagamento, sem excluí-las definitivamente. Para ajustar Valor previsto, o Super Admin deve informar uma justificativa; para corrigir um pagamento, use Conferir / corrigir. As alterações ficam registradas no histórico.'
 $('edit-help').textContent='Você pode corrigir o cadastro e as anotações. Valores e pagamentos nunca são modificados por esta edição.'
}
$('finance-link').href='/contratar/admin/financeiro/'
const financeBroadcast=typeof BroadcastChannel==='function'?
 new BroadcastChannel('gf-contratacao-sync'):null
function notifyFinance(kind){
 // Nenhum dado pessoal é compartilhado pelo navegador; a central sempre
 // relê a base autenticada após esta notificação.
 try{financeBroadcast?.postMessage({slug,kind})}catch{}
}
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format((Number(n)||0)/100)
const date=n=>n?new Date(n).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'
const clean=str=>String(str||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const wa=tel=>{let n=String(tel||'').replace(/\D/g,'');if(n.length===10||n.length===11)n='55'+n;return /^55\d{10,11}$/.test(n)?'https://wa.me/'+n:null}
const data={all:[],visible:[],loading:false,ids:new Set(),initial:false,selected:null,editing:null,editSchedule:null,editValue:null,role:'admin',columns:[],draft:[],editIntentHandled:false}
const palette=['vinho','dourado','azul','verde','rosa','cinza']
const rowColors=['sem','verde','amarelo','rosa','azul','cinza']
const scheduleStatuses={solicitado:'Solicitado',confirmado:'Confirmado',cancelado:'Cancelado'}
const ptDay=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?
 value.slice(8,10)+'/'+value.slice(5,7)+'/'+value.slice(0,4):'—'
function scheduleFor(form,byId){
 const slot=byId.get(form.horario_id)
 if(!slot)return {day:'—',dayISO:'',start:'',time:form.horario_id?'Horário não localizado':'—'}
 const dayISO=String(slot.dia||'').slice(0,10)
 const start=String(slot.inicio||'').slice(0,5)
 const duration=Number(slot.duracao_minutos)||15
 const count=Array.isArray(form.alunos_inscritos)&&form.alunos_inscritos.length?
  form.alunos_inscritos.length:1
 if(!/^\d{2}:\d{2}$/.test(start))return {day:ptDay(dayISO),dayISO,start:'',time:'Horário não localizado'}
 const mins=Number(start.slice(0,2))*60+Number(start.slice(3,5))+duration*count
 const finish=mins<=1440?String(Math.floor(mins/60)).padStart(2,'0')+':'+
  String(mins%60).padStart(2,'0'):'—'
 return {day:ptDay(dayISO),dayISO,start,time:start+' – '+finish}
}
$('back').href='/contratar/'+encodeURIComponent(slug)+'/admin/#respostas'

async function request(action,body={}){
 const {data:s}=await client.auth.getSession()
 if(!s?.session?.access_token)throw new Error('Faça login como administrador para acessar esta planilha.')
 const response=await fetch(BASE+'/functions/v1/contratacao-admin',{
  method:'POST',headers:{apikey:KEY,'Content-Type':'application/json',Authorization:'Bearer '+s.session.access_token},
  body:JSON.stringify({action,slug,...body}),signal:AbortSignal.timeout(20000)
 })
 const output=await response.json().catch(()=>({}))
 if(!response.ok){const e=new Error(output.error||'Não foi possível concluir a ação.');e.status=response.status;throw e}
 return output
}
function el(tag,value,className=''){
 const node=document.createElement(tag)
 if(value!==undefined&&value!==null)node.textContent=String(value)
 if(className)node.className=className
 return node
}
function button(text,action,className=''){
 const node=el('button',text,className);node.type='button'
 node.addEventListener('click',action)
 return node
}
function showError(msg){$('error').textContent=msg;$('error').hidden=false}
function toast(msg){
 const node=$('toast');node.textContent=msg;node.hidden=false
 node.classList.remove('pulse');void node.offsetWidth;node.classList.add('pulse')
}
function setDialogError(prefix,msg){$(prefix+'-error').textContent=msg;$(prefix+'-error').hidden=false}
function closeDialog(id){$(id).close()}

function normalize(payload){
 const bySlot=new Map((payload.horarios||[]).map(slot=>[slot.id,slot]))
 const follow=new Map((payload.acompanhamentos||[]).map(f=>[
  (f.pedido_id?'online:':'formulario:')+(f.pedido_id||f.resposta_form_id),f]))
 const forms=(payload.respostas||[]).map(r=>{
  const fu=follow.get('formulario:'+r.id)
  const schedule=scheduleFor(r,bySlot)
  return {
   id:r.id,source:'formulario',name:r.responsavel_nome||'',
   whatsapp:r.responsavel_whatsapp||'',dancer:r.bailarina_nome||'',
   students:Array.isArray(r.alunos_inscritos)?r.alunos_inscritos:null,
   package:r.experiencia_original||'',value:Number(r.valor_informado_centavos)||0,
   originalValue:r.valor_informado_centavos==null?null:Number(r.valor_informado_centavos),
   paidAmount:Number(r.valor_recebido_centavos)||0,paymentStatus:r.pagamento_situacao,
   method:r.pagamento_metodo||'',reference:r.pagamento_referencia||'',
   paymentNote:r.pagamento_observacao||'',
   when:r.respondido_em||r.criado_em,
   paid:r.pagamento_situacao==='pago_manual',cancelled:r.pagamento_situacao==='cancelado',
   preferred:r.pagamento_preferido||'',archived:!!r.arquivado_em,
   contacted:!!fu?.ultimo_contato_em||['aguardando_resposta','concluido','nao_precisa'].includes(fu?.situacao||''),
   extras:r.planilha_campos&&typeof r.planilha_campos==='object'&&!Array.isArray(r.planilha_campos)?r.planilha_campos:{},
   color:rowColors.includes(r.planilha_cor)?r.planilha_cor:'sem',
   note:r.planilha_nota||'',slot:r.horario_id||null,scheduleStatus:r.agendamento_status||null,
   scheduleDay:schedule.day,scheduleDayISO:schedule.dayISO,
   scheduleStart:schedule.start,scheduleTime:schedule.time
  }
 })
 const online=(payload.pedidos||[]).map(r=>{
  const fu=follow.get('online:'+r.id)
  return {id:r.id,source:'online',name:r.responsavel_nome||'',
   whatsapp:r.responsavel_whatsapp||'',dancer:(r.participantes||[]).map(x=>x.nome).join(', '),
   package:(r.participantes||[]).map(x=>x.pacote).filter(Boolean).join(' / '),
   value:Number(r.valor_total_centavos)||0,paidAmount:Number(r.valor_pago_centavos)||0,
   when:r.criado_em,paymentStatus:r.status,paid:r.status==='pago',
   cancelled:['cancelado','reembolsado'].includes(r.status),preferred:r.metodo_pagamento||'',
   archived:!!r.arquivado_em,contacted:!!fu?.ultimo_contato_em||
    ['aguardando_resposta','concluido','nao_precisa'].includes(fu?.situacao||''),
   extras:{},note:'',color:'sem',students:null,slot:null,
   scheduleDay:'—',scheduleDayISO:'',scheduleStart:'',scheduleTime:'—',scheduleStatus:null
  }
 })
 return [...forms,...online]
}
function displayedStatus(r){
 return r.archived?'Removido':r.paid?'Pago':r.paymentStatus==='parcial'?'Parcial':
  r.cancelled?'Cancelado':'Pendente'
}
function current(){
 const q=clean($('query').value),status=$('status-filter').value
 const day=$('schedule-date-filter').value
 data.visible=data.all.filter(r=>{
  if(status==='arquivados'?!r.archived:r.archived)return false
  if(day&&r.scheduleDayISO!==day)return false
  if(q&&!clean([r.name,r.dancer,r.whatsapp,r.package,r.note,
   r.scheduleDay,r.scheduleTime,scheduleStatuses[r.scheduleStatus]||'',
   ...Object.values(r.extras||{})].join(' ')).includes(q))return false
  if(status==='novas'&&r.contacted)return false
  if(status==='pago'&&!r.paid)return false
  if(status==='pendente'&&(r.paid||r.cancelled))return false
  return true
 })
 if($('sort-order').value==='schedule'){
  data.visible.sort((a,b)=>{
   const keyA=a.scheduleDayISO?a.scheduleDayISO+'T'+a.scheduleStart:'9999'
   const keyB=b.scheduleDayISO?b.scheduleDayISO+'T'+b.scheduleStart:'9999'
   return keyA.localeCompare(keyB)||Date.parse(b.when||0)-Date.parse(a.when||0)
  })
 }else data.visible.sort((a,b)=>Date.parse(b.when||0)-Date.parse(a.when||0))
 $('count').textContent=data.visible.length+' registro(s)'
 renderHead()
 renderRows()
}
function renderHead(){
 const head=$('sheet-head');head.replaceChildren()
 const names=['Data da inscrição','Responsável','WhatsApp','Bailarina(s)',
  'Dia do ensaio','Horário do ensaio','Situação da reserva',
  'Experiência','Valor previsto','Recebido','Situação do pagamento',
  'Preferência','Contato','Anotações']
 for(const [i,name] of names.entries())if(showBaseColumn(i))head.append(el('th',name))
 for(const col of data.columns){
  const th=el('th',col.titulo,'column-'+col.cor)
  th.title='Coluna personalizada: '+col.titulo
  head.append(th)
 }
 head.append(el('th','Ações'))
}
function renderRows(){
 const root=$('rows');root.replaceChildren()
 if(!data.visible.length){
  const row=el('tr');const td=el('td','Nenhum registro corresponde aos filtros. Confira a aba “Removidos”.')
  td.colSpan=(uftmWithoutSchedule?12:15)+data.columns.length;row.append(td);root.append(row);return
 }
 const fragment=document.createDocumentFragment()
 for(const r of data.visible){
  const row=el('tr')
  if(r.isNew)row.classList.add('new')
  if(r.color!=='sem')row.classList.add('row-'+r.color)
  if(r.archived)row.classList.add('archived')
  const base=[
    date(r.when),r.name,r.whatsapp,r.dancer,r.scheduleDay,r.scheduleTime,
    scheduleStatuses[r.scheduleStatus]||(r.slot?'A conferir':'—'),
    r.package,money(r.value),money(r.paidAmount),displayedStatus(r),
    r.preferred,r.contacted?'Contatado':'Ainda não',null
  ]
  for(let i=0;i<base.length;i++){
   if(!showBaseColumn(i))continue
   const td=el('td')
   if(i===2&&wa(r.whatsapp)){
    const a=el('a',base[i]);a.href=wa(r.whatsapp);a.target='_blank';a.rel='noopener noreferrer';td.append(a)
   }else if(i===6){
    const state=r.scheduleStatus||'sem_horario'
    td.append(el('span',base[i],'badge schedule-'+state))
   }else if(i===8&&r.source==='formulario'&&!r.archived&&data.role==='super_admin'){
    const b=button(money(r.value),()=>openValueEdit(r),'cell-edit')
    b.title='Ajustar valor previsto desta inscrição (Super Admin)'
    b.setAttribute('aria-label','Ajustar valor previsto de '+r.name)
    td.append(b)
   }else if(i===10){
    td.append(el('span',base[i],'badge '+(r.paid?'paid':r.archived?'archive':'')))
   }else if(i===13){
    const b=button(r.note||'＋ Anotação',()=>r.source==='formulario'?openEdit(r):toast('Pedido online: ajuste dados pelo pedido original.'),'cell-edit')
    b.title='Editar anotações';td.append(b)
   }else{
    td.textContent=base[i]
    if(i===4||i===5)td.classList.add('sheet-schedule-value')
    if(i===1&&r.source==='formulario'&&!r.archived){
     td.classList.add('editable-cell')
     td.title='Duplo clique para editar'
     td.addEventListener('dblclick',()=>openEdit(r))
    }
   }
   row.append(td)
  }
  for(const col of data.columns){
   const td=el('td')
   if(r.source==='formulario'){
    const b=button(r.extras?.[col.id]||'＋ Adicionar',()=>openEdit(r),'cell-edit')
    b.title='Editar '+col.titulo
    td.append(b)
   }else td.textContent='—'
   row.append(td)
  }
  const actions=el('td');const controls=el('div',null,'buttons')
  if(r.source==='formulario'&&!r.archived)controls.append(button('✎ Editar',()=>openEdit(r),'action-secondary'))
  if(wa(r.whatsapp)){
   const a=el('a','WhatsApp');a.href=wa(r.whatsapp);a.target='_blank';a.rel='noopener noreferrer'
   controls.append(a)
  }
  if(!r.contacted&&!r.archived){
   controls.append(button('✓ Contatei',async()=>{try{
    await request('central_salvar_acompanhamento',{
     origem:r.source,referencia_id:r.id,situacao:'aguardando_resposta',
     proximo_contato_em:null,observacoes:'',registrar_contato:true
    });toast('Contato registrado.');await refresh()
   }catch(e){showError(e.message)}},'action-secondary'))
  }
  if(r.source==='formulario'&&!r.archived){
   controls.append(button(r.paidAmount>0?'R$ Corrigir':'R$ Conferir',()=>openPay(r),'action-payment'))
   if(r.slot&&r.scheduleStatus==='solicitado'&&
     ['gente-que-danca-2026','natal-fada-acucarada-2026'].includes(slug)){
    const paidInFull=r.paid&&r.value>0&&r.paidAmount>=r.value
    const confirmButton=button('✓ Confirmar horário',()=>confirmSchedule(r,confirmButton),
     'action-confirm-schedule')
    confirmButton.disabled=!paidInFull
    if(!paidInFull){
     confirmButton.title='É necessário conferir e registrar o pagamento integral antes de confirmar.'
     confirmButton.setAttribute('aria-label','Confirmar horário indisponível: pagamento integral ainda não conferido')
    }else{
     confirmButton.title='Confirmar agendamento desta família após conferir o pagamento integral'
    }
    controls.append(confirmButton)
   }
  }
  if(r.archived){
   controls.append(button('↶ Restaurar',()=>archive(r,false),'action-secondary'))
  }else if(!r.paid&&r.paidAmount===0){
   if(r.slot&&['solicitado','confirmado'].includes(r.scheduleStatus)){
    controls.append(button('Cancelar horário',()=>cancelSchedule(r),'action-danger'))
   }else controls.append(button('Remover',()=>archive(r,true),'action-danger'))
  }
  actions.append(controls);row.append(actions);fragment.append(row)
 }
 root.append(fragment)
}
async function refresh(){
 if(data.loading)return
 data.loading=true;$('refresh').disabled=true;$('error').hidden=true
 try{
  const payload=await request('central_listar')
  $('campaign-name').textContent=payload.campanha?.nome||slug
  data.columns=Array.isArray(payload.campanha?.planilha_colunas)?
   payload.campanha.planilha_colunas.filter(c=>c&&/^col_[a-f0-9]{8,32}$/.test(c.id)&&palette.includes(c.cor)&&
    !(uftmWithoutSchedule&&c.id==='col_2026120804')): []
  data.role=payload.perfil_role==='super_admin'?'super_admin':'admin'
  const rows=normalize(payload)
  const scheduleDays=[...new Set((payload.horarios||[]).map(slot=>String(slot.dia||'').slice(0,10))
   .filter(value=>/^\d{4}-\d{2}-\d{2}$/.test(value)))].sort()
  const dateFilter=$('schedule-date-filter')
  const chosenDay=dateFilter.value
  dateFilter.replaceChildren(new Option('Todos os dias',''))
  for(const day of scheduleDays)dateFilter.add(new Option(ptDay(day),day))
  dateFilter.value=scheduleDays.includes(chosenDay)?chosenDay:''
  const hasSchedule=!uftmWithoutSchedule&&(scheduleDays.length>0||rows.some(r=>r.slot))
  $('schedule-date-field').hidden=!hasSchedule
  $('sort-order-field').hidden=!hasSchedule
  let recent=0
  for(const r of rows){
   r.isNew=data.initial&&!data.ids.has(r.source+':'+r.id)
   if(r.isNew)recent++
  }
  data.all=rows;data.ids=new Set(rows.map(r=>r.source+':'+r.id))
  if(data.initial&&recent>0){
   $('new-count').textContent='● '+recent+' nova(s) inscrição(ões)!'
   document.title='('+recent+' nova(s)) Planilha | Grand Focus'
  }else $('new-count').textContent='Atualização automática a cada 15 segundos'
  data.initial=true
  if(payload.resultados_possivelmente_truncados)showError('Esta campanha pode ter mais de 1.000 registros. Consulte o histórico antes de conciliar.')
  current()
  if(!data.editIntentHandled){
   data.editIntentHandled=true
   const editId=new URLSearchParams(location.search).get('editar')
   const target=data.all.find(r=>r.source==='formulario'&&r.id===editId&&!r.archived)
   if(target)openEdit(target)
  }
  $('updated').textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR')
  $('connection').textContent='● Conectado'
 }catch(e){$('connection').textContent='● Sem atualização';showError(e.message)}
 finally{data.loading=false;$('refresh').disabled=false}
}
async function archive(r,remove){
 if(remove&&!window.confirm(
  'Remover esta resposta da lista? Você poderá restaurá-la em “Removidos”. Nenhum pagamento será apagado.'
 ))return
 try{
  await request('central_arquivar',{origem:r.source,referencia_id:r.id,arquivar:remove})
  toast(remove?'Resposta removida da lista. Pode ser restaurada.':'Resposta restaurada.')
  await refresh()
 }catch(e){showError(e.message)}
}
async function confirmSchedule(r,control){
 // Reutiliza a mesma API e a mesma RPC segura da administração da campanha.
 // A planilha nunca atualiza o status localmente antes do retorno do servidor.
 if(r.source!=='formulario'||r.archived||!r.slot||r.scheduleStatus!=='solicitado')return
 if(!r.paid||r.value<=0||r.paidAmount<r.value){
  showError('Confira e registre o pagamento integral antes de confirmar o horário.');return
 }
 const action=slug==='gente-que-danca-2026'?'gente_atualizar_agendamento':
  slug==='natal-fada-acucarada-2026'?'natal_atualizar_agendamento':null
 if(!action){showError('Confirme o agendamento pela administração desta campanha.');return}
 const details=r.scheduleDay!=='—'&&r.scheduleTime!=='—'?
  ' Ensaio: '+r.scheduleDay+' · '+r.scheduleTime:''
 if(!window.confirm('Confirmar definitivamente o horário de '+r.name+'?'+details+
  ' O pagamento integral deve estar conferido.'))return
 control.disabled=true;control.textContent='Confirmando...'
 $('error').hidden=true
 try{
  await request(action,{resposta_id:r.id,status:'confirmado'})
  toast('Horário confirmado e registrado no histórico administrativo.')
  notifyFinance('agendamento')
  await refresh()
 }catch(e){
  showError(e.message||'Não foi possível confirmar o horário. Atualize a planilha.')
  control.disabled=false;control.textContent='✓ Confirmar horário'
 }
}
async function cancelSchedule(r){
 if(r.paidAmount>0){showError('Esta reserva possui dinheiro registrado. Revise a conferência financeira antes de cancelar.');return}
 if(!window.confirm('Cancelar o horário desta família para liberar os intervalos? Não será possível desfazer automaticamente.'))return
 try{
  const action=slug==='gente-que-danca-2026'?'gente_atualizar_agendamento':
   slug==='natal-fada-acucarada-2026'?'natal_atualizar_agendamento':null
  if(!action)throw Error('Esta campanha exige cancelamento de horário na administração.')
  await request(action,{resposta_id:r.id,status:'cancelado'})
  toast('Horário liberado. A resposta agora pode ser removida se necessário.')
  notifyFinance('agendamento')
  await refresh()
 }catch(e){showError(e.message)}
}
function labelInput(label,id,value,area=false){
 const wrapper=el('label')
 wrapper.append(el('span',label))
 const input=el(area?'textarea':'input')
 input.id=id;input.value=value??''
 if(area)input.rows=2
 else input.maxLength=120
 wrapper.append(input);return wrapper
}
function editScheduleTimeOptions(preferredId=''){
 const state=data.editSchedule
 if(!state||!state.ready)return
 const day=$('edit-schedule-day').value
 const times=$('edit-schedule-time')
 const list=state.slots.filter(s=>s.dia===day)
 times.replaceChildren(new Option('Selecione um horário',''))
 for(const slot of list){
  const label=slot.inicio+' – '+slot.fim+
   (slot.atual?' (atual)':slot.disponivel?'':' (ocupado)')
  const opt=new Option(label,slot.id)
  opt.disabled=!slot.disponivel&&!slot.atual
  times.add(opt)
 }
 const choice=list.find(s=>s.id===preferredId&&(s.disponivel||s.atual))
 times.value=choice?choice.id:''
 times.disabled=!list.some(s=>s.disponivel||s.atual)
 $('edit-schedule-info').textContent='Horário atual: '+state.oldLabel+
  ' · '+state.count+' bailarino(a)(s), '+state.count*15+' minutos. '+ 
  'Escolha o horário de início; a duração da família será mantida.'
}
function editScheduleDateOptions(){
 const state=data.editSchedule
 if(!state||!state.ready)return
 const days=$('edit-schedule-day')
 days.replaceChildren()
 const dates=[...new Set(state.slots
   .filter(s=>s.disponivel||s.atual).map(s=>s.dia))].sort()
 if(!dates.length){
  days.add(new Option('Nenhum horário disponível',''))
  days.disabled=true
  $('edit-schedule-time').replaceChildren(new Option('Sem horários',''))
  $('edit-schedule-time').disabled=true
  $('edit-schedule-info').textContent='Não há horários livres para esta família.'
  return
 }
 for(const day of dates)days.add(new Option(ptDay(day),day))
 days.value=dates.includes(state.oldDay)?state.oldDay:dates[0]
 days.disabled=dates.length<=1
 editScheduleTimeOptions(state.oldSlot)
}
function loadEditSchedule(r){
 data.editSchedule=null
 const allowed=!uftmWithoutSchedule&&!!r.slot&&['solicitado','confirmado'].includes(r.scheduleStatus)&&
  ['gente-que-danca-2026','natal-fada-acucarada-2026'].includes(slug)
 const section=$('edit-schedule')
 section.hidden=!allowed
 if(!allowed)return
 const state={id:r.id,oldSlot:r.slot,oldDay:r.scheduleDayISO,
  oldLabel:r.scheduleDay+' · '+r.scheduleTime,slots:[],ready:false,count:r.students?.length||1}
 data.editSchedule=state
 $('edit-schedule-day').replaceChildren(new Option('Carregando...',''))
 $('edit-schedule-day').disabled=true
 $('edit-schedule-time').replaceChildren(new Option('Carregando...',''))
 $('edit-schedule-time').disabled=true
 $('edit-schedule-info').textContent='Consultando a agenda e os horários livres...'
 request('planilha_horarios_remarcacao',{resposta_id:r.id}).then(payload=>{
  if(data.editing?.id!==r.id||data.editSchedule!==state)return
  state.slots=Array.isArray(payload.horarios)?payload.horarios.filter(s=>
   /^[a-f0-9-]{36}$/i.test(String(s.id))&&/^\d{4}-\d{2}-\d{2}$/.test(s.dia)
   &&/^\d{2}:\d{2}$/.test(s.inicio)):[]
  state.ready=true
  state.count=Number(payload.quantidade)||state.count
  editScheduleDateOptions()
 }).catch(error=>{
  if(data.editing?.id!==r.id||data.editSchedule!==state)return
  $('edit-schedule-info').textContent='Não foi possível consultar a agenda: '+error.message+
   ' Você ainda pode salvar outros dados sem remarcar.'
  $('edit-schedule-day').replaceChildren(new Option('Horários indisponíveis',''))
  $('edit-schedule-time').replaceChildren(new Option('Horários indisponíveis',''))
 })
}
$('edit-schedule-day').onchange=()=>editScheduleTimeOptions()
function openEdit(r){
 if(r.source!=='formulario'||r.archived)return
 data.editing=r
 $('edit-caption').textContent='Pedido de '+date(r.when)+' · '+r.package
 $('edit-name').value=r.name
 $('edit-phone').value=r.whatsapp
 $('edit-color').value=r.color
 $('edit-note').value=r.note
 $('edit-error').hidden=true
 const students=$('edit-students');students.replaceChildren()
 if(r.students?.length){
  for(let i=0;i<r.students.length;i++){
   const x=labelInput('Bailarino(a) '+(i+1),'edit-student-'+i,r.students[i].nome||'')
   x.querySelector('input').dataset.student=String(i)
   students.append(x)
  }
 }else students.append(labelInput('Bailarina(s)','edit-dancer',r.dancer))
 const extras=$('edit-extras');extras.replaceChildren()
 for(const col of data.columns){
  const x=labelInput(col.titulo,'edit-extra-'+col.id,r.extras?.[col.id]||'',true)
  x.querySelector('textarea').dataset.extra=col.id
  x.querySelector('textarea').maxLength=700
  extras.append(x)
 }
 $('edit-dialog').showModal()
 loadEditSchedule(r)
 $('edit-name').focus()
}
$('edit-cancel').onclick=()=>$('edit-dialog').close()
$('edit-form').addEventListener('submit',async event=>{
 event.preventDefault()
 const r=data.editing;if(!r)return
 const alunos=r.students?.length?
  [...$('edit-students').querySelectorAll('[data-student]')].map((field,i)=>({
    ...r.students[i],nome:field.value.trim()})):null
 // As colunas ocultas mantêm seus valores no registro original.
 const campos={...r.extras}
 for(const input of $('edit-extras').querySelectorAll('[data-extra]'))
  campos[input.dataset.extra]=input.value.trim()
 const payload={
  resposta_id:r.id,nome:$('edit-name').value.trim(),whatsapp:$('edit-phone').value,
  bailarina:alunos?alunos.map(a=>a.nome).join(', '):$('edit-dancer')?.value.trim()||r.dancer,
  alunos,campos,cor:$('edit-color').value,nota:$('edit-note').value
 }
 const schedule=data.editSchedule
 let remarcar=false
 if(schedule&&schedule.id===r.id&&schedule.ready){
  const chosen=$('edit-schedule-time').value
  if(!chosen){
   setDialogError('edit','Escolha um horário válido ou mantenha o dia e horário atuais.');return
  }
  remarcar=chosen!==r.slot
  if(remarcar){
   const selected=schedule.slots.find(s=>s.id===chosen&&s.disponivel)
   if(!selected){
    setDialogError('edit','O horário escolhido não está disponível. Selecione outro.');return
   }
   const confirmText='Remarcar '+r.name+' de '+schedule.oldLabel+' para '+
    ptDay(selected.dia)+' · '+selected.inicio+'–'+selected.fim+
    '? O pagamento e a situação da reserva serão preservados.'
   if(!window.confirm(confirmText))return
   payload.horario_anterior_id=r.slot
   payload.novo_horario_id=chosen
  }
 }
 const b=$('edit-save');b.disabled=true;$('edit-error').hidden=true
 try{
  await request('planilha_editar_resposta',payload)
  $('edit-dialog').close()
  toast(remarcar?'Cadastro e horário atualizados com segurança.':'Alterações salvas no cadastro, sem alterar pagamentos.')
  if(remarcar)notifyFinance('agendamento')
  await refresh()
 }catch(e){setDialogError('edit',e.message)}
 finally{b.disabled=false}
})
function formatColorOptions(select,chosen){
 for(const color of palette){
  const opt=el('option',({vinho:'Vinho',dourado:'Dourado',azul:'Azul',verde:'Verde',rosa:'Rosa',cinza:'Cinza'})[color])
  opt.value=color;select.append(opt)
 }
 select.value=chosen
}
function drawColumns(){
 const list=$('columns-list');list.replaceChildren()
 if(!data.draft.length)list.append(el('p','Nenhuma coluna extra. Clique em “Criar coluna”.','muted'))
 for(const col of data.draft){
  const row=el('div',null,'column-setting')
  const name=el('input');name.value=col.titulo;name.placeholder='Nome da coluna';name.maxLength=60
  name.setAttribute('aria-label','Nome da coluna');name.addEventListener('input',()=>col.titulo=name.value)
  const color=el('select');color.setAttribute('aria-label','Cor da coluna')
  formatColorOptions(color,col.cor)
  color.addEventListener('change',()=>col.cor=color.value)
  const del=button('✕',()=>{
   if(!window.confirm('Ocultar esta coluna? Os textos já preenchidos não serão apagados dos registros.'))return
   data.draft=data.draft.filter(c=>c.id!==col.id);drawColumns()
  },'action-danger');del.setAttribute('aria-label','Remover coluna '+col.titulo)
  row.append(name,color,del);list.append(row)
 }
}
$('columns').onclick=()=>{
 data.draft=data.columns.map(c=>({...c}))
 $('columns-error').hidden=true;drawColumns();$('columns-dialog').showModal()
}
$('add-column').onclick=()=>{
 if(data.draft.length>=12){setDialogError('columns','Limite de 12 colunas.');return}
 const id='col_'+crypto.randomUUID().replace(/-/g,'').slice(0,16)
 data.draft.push({id,titulo:'Nova coluna',cor:'vinho'})
 drawColumns()
 $('columns-list').querySelector('.column-setting:last-child input')?.focus()
}
$('columns-cancel').onclick=()=>$('columns-dialog').close()
$('columns-form').addEventListener('submit',async event=>{
 event.preventDefault();$('columns-error').hidden=true
 if(data.draft.some(c=>c.titulo.trim().length<2)){setDialogError('columns','Informe o nome de cada coluna.');return}
 const b=$('columns-save');b.disabled=true
 try{
  await request('planilha_configurar_colunas',{
   colunas:data.draft.map(c=>({id:c.id,titulo:c.titulo.trim(),cor:c.cor}))
  })
  $('columns-dialog').close();toast('Colunas salvas para toda a equipe.')
  await refresh()
 }catch(e){setDialogError('columns',e.message)}
 finally{b.disabled=false}
})
// Alterações monetárias são estritamente em centavos e exigem justificativa.
function parseMoneyCentsBRL(raw){
 const input=String(raw??'').trim()
 if(!/^(?:\d{1,7}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(input))return null
 const normal=input.replace(/\./g,'').replace(',','.')
 const numero=Number(normal)
 const cents=Math.round(numero*100)
 return Number.isSafeInteger(cents)&&cents>=0&&cents<=100000000?cents:null
}
function openValueEdit(r){
 if(data.role!=='super_admin'||r.source!=='formulario'||r.archived)return
 data.editValue=r
 $('value-person').textContent=r.name+' · '+r.dancer
 $('value-before').textContent=money(r.value)
 $('value-received').textContent=money(r.paidAmount)
 $('value-amount').value=(r.value/100).toFixed(2).replace('.',',')
 $('value-reason').value=''
 $('value-warning').hidden=true
 $('value-error').hidden=true
 $('value-dialog').showModal()
 $('value-amount').focus()
}
$('value-cancel').onclick=()=>$('value-dialog').close()
$('value-form').addEventListener('submit',async e=>{
 e.preventDefault()
 const r=data.editValue
 if(!r||data.role!=='super_admin'||r.source!=='formulario'||r.archived)return
 const novo=parseMoneyCentsBRL($('value-amount').value)
 const motivo=$('value-reason').value.trim()
 if(novo===null){setDialogError('value','Informe o valor em reais, por exemplo 80,00.');return}
 if(motivo.length<5||motivo.length>400){setDialogError('value','Informe o motivo do ajuste (5 a 400 caracteres).');return}
 if(novo===r.originalValue){$('value-dialog').close();return}
 if(novo<r.paidAmount&&!window.confirm(
  'O novo valor previsto ('+money(novo)+') é menor que o valor já recebido ('+
  money(r.paidAmount)+'). O pagamento registrado não será modificado. Confirmar?'))return
 const b=$('value-save');b.disabled=true;$('value-error').hidden=true
 try{
  const result=await request('planilha_ajustar_valor_previsto',{
   resposta_id:r.id,valor_anterior_centavos:r.originalValue,
   valor_novo_centavos:novo,motivo
  })
  if(!result.ok)throw Error('O servidor não confirmou o ajuste do valor.')
  $('value-dialog').close()
  toast('Valor previsto atualizado e auditado. O financeiro será recalculado.')
  notifyFinance('valor_previsto')
  await refresh()
 }catch(error){setDialogError('value',error.message)}
 finally{b.disabled=false}
})
function openPay(r){
 if(r.source!=='formulario')return
 data.selected=r
 $('pay-person').textContent=r.name+' · '+r.dancer
 $('pay-status').value=['pago_manual','parcial','pendente','nao_conferido','cancelado'].includes(r.paymentStatus)?
  r.paymentStatus:'pendente'
 $('pay-amount').value=((r.paidAmount||r.value)/100).toFixed(2).replace('.',',')
 const raw=clean(r.method||r.preferred)
 $('pay-method').value=raw.includes('pix')?'pix':
  raw.includes('cartao')||raw.includes('credito')?'credito':
  raw.includes('dinheiro')?'dinheiro':raw.includes('outro')?'outro':''
 $('pay-reference').value=r.reference||''
 $('pay-note').value=r.paymentNote||''
 $('pay-verified').checked=false;$('pay-error').hidden=true
 $('pay-dialog').showModal()
}
$('pay-cancel').onclick=()=>$('pay-dialog').close()
$('pay-status').onchange=()=>{
 const status=$('pay-status').value
 if(!['parcial','pago_manual'].includes(status)){
  $('pay-amount').value='0,00';$('pay-verified').checked=false
 }else if(Number($('pay-amount').value.replace(',','.'))===0){
  $('pay-amount').value=((data.selected?.value||0)/100).toFixed(2).replace('.',',')
 }
}
$('pay-form').addEventListener('submit',async ev=>{
 ev.preventDefault();const r=data.selected
 if(!r||r.source!=='formulario')return
 const status=$('pay-status').value
 const monetary=['parcial','pago_manual'].includes(status)
 const val=Number($('pay-amount').value.replace(/\./g,'').replace(',','.'))
 const cents=Math.round(val*100)
 const note=$('pay-note').value.trim()
 if(!Number.isSafeInteger(cents)||cents<0||cents>100000000){
  setDialogError('pay','Informe o valor corretamente.');return
 }
 if(monetary&&(cents<=0||!$('pay-method').value||!$('pay-verified').checked)){
  setDialogError('pay','Para registrar dinheiro recebido, selecione o meio e confirme no extrato.');return
 }
 if(!monetary&&cents!==0){setDialogError('pay','Para situação sem recebimento, o valor deve ser R$ 0.');return}
 if(r.paidAmount>0&&!monetary){
  if(note.length<10){setDialogError('pay','Explique por que um recebimento anteriormente registrado está sendo corrigido.');return}
  if(r.scheduleStatus==='confirmado'){
   setDialogError('pay','Este agendamento já está confirmado. Resolva o cancelamento e eventual reembolso com a equipe antes de alterar o recebimento.');return
  }
  if(!window.confirm('Você está retirando um pagamento confirmado do sistema. Isso deve corresponder à conferência real do extrato. Continuar?'))return
 }
 const ref=$('pay-reference').value.trim()||
  'Conferência manual em '+new Date().toLocaleString('pt-BR')
 const b=$('pay-save');b.disabled=true;$('pay-error').hidden=true
 try{
  await request('central_registrar_pagamento',{
   resposta_id:r.id,situacao:status,valor_recebido_centavos:cents,
   metodo:monetary?$('pay-method').value:'',
   referencia:monetary?ref:'',
   observacao:note||'Conferido pela equipe no painel Grand Focus.',
   conferencia_confirmada:monetary?$('pay-verified').checked:false
  })
  $('pay-dialog').close()
  toast('Situação financeira atualizada com registro de auditoria.')
  notifyFinance('pagamento')
  await refresh()
 }catch(e){setDialogError('pay',e.message)}
 finally{b.disabled=false}
})
function escCSV(x){
 let t=String(x??'')
 if(/^\s*[=+@-]/.test(t))t="'"+t
 return '"'+t.replace(/"/g,'""')+'"'
}
$('export').onclick=()=>{
 const headers=['Data da inscrição','Responsável','WhatsApp','Bailarinas',
  'Dia do ensaio','Horário do ensaio','Situação da reserva',
  'Experiência','Valor (R$)','Recebido (R$)','Situação do pagamento',
  'Preferência','Contatado','Anotações',...data.columns.map(c=>c.titulo)]
 const rows=[headers.filter((_,i)=>showBaseColumn(i))]
 for(const r of data.visible){
  const csvRow=[
  date(r.when),r.name,r.whatsapp,r.dancer,r.scheduleDay,r.scheduleTime,
  scheduleStatuses[r.scheduleStatus]||(r.slot?'A conferir':'—'),
  r.package,(r.value/100).toFixed(2).replace('.',','),
  (r.paidAmount/100).toFixed(2).replace('.',','),displayedStatus(r),
  r.preferred,r.contacted?'Sim':'Não',r.note,...data.columns.map(c=>r.extras?.[c.id]||'')
  ]
  rows.push(csvRow.filter((_,i)=>showBaseColumn(i)))
 }
 const csv='\uFEFF'+rows.map(row=>row.map(escCSV).join(';')).join('\r\n')
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='Grand_Focus_'+slug+'_respostas.csv'
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),500)
}
$('refresh').onclick=refresh
$('query').oninput=current;$('status-filter').onchange=current
$('schedule-date-filter').onchange=current
$('sort-order').onchange=current
document.addEventListener('keydown',ev=>{
 if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){
  ev.preventDefault();$('query').focus()
 }
})
setInterval(()=>{
 if(!document.hidden&&![...document.querySelectorAll('dialog')].some(d=>d.open))
  void refresh()
},15000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()})
void refresh()

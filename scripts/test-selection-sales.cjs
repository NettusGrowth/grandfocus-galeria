'use strict'
const html=require('node:fs').readFileSync('dist/index.html','utf8')
function check(ok,msg) { if(!ok) throw new Error('Selection sales: '+msg) }
function between(a,b) {
  const i=html.indexOf(a), j=html.indexOf(b,i)
  check(i>=0 && j>i,a)
  return html.slice(i,j)
}
const ui={}
const doc={
  getElementById(id) {
    return ui[id] ||= {style:{},value:'',options:[{},{}],querySelector:()=>null,
      insertAdjacentHTML(pos,content){ this.innerHTML+=content }}
  },
  querySelectorAll:()=>[]
}
const node=key=>doc.getElementById(key)
const photos=Array.from({length:20},(_,i)=>({id:'f'+i}))
const selected=n=>new Set(photos.slice(0,n).map(f=>f.id))
const gallery={qtd_incluida:10,preco_extra:35,faixas_preco:[{ate:1,preco:35},{ate:null,preco:25}],
  desconto_por_volume:true, preco_pacote_completo:147,qtd_disponivel:20}
const d={galeria:gallery,fotos:photos,pagamento_automatico:true}
const pub={dados:d,selecionados:selected(10),token:'test'}
const calls=[]
let savedAmount=147, tab
const fakeApi=async(action,token,pass,params)=>{
  calls.push({action,params})
  return action==='enviar'?{data:{pedido:{qtd_selecionada:params.foto_ids.length,valor_total:savedAmount,pacote_completo:true}}}
    :{data:{checkout_url:'https://example.invalid/test'}}
}
const client=new Function('_selPub','document','_selecaoPublicaFetch','window',
  'const location={href:"https://example.invalid/"},toast=()=>{},esc=String,fmtBRL=v=>"R$ "+v,abrirModal=()=>{},fecharModal=()=>{},_renderSelPub=()=>{};\n'+
  between('function _selPubCalcularTotal(', 'function _selPubRenderRegua(')+
  between('function _gfsNormal(', 'let _selPubBastidoresLiberados = []')+
  'return {normal:_gfsNormal,total:_gfsTotal,offer:_gfsOffer,choice:_gfsChoice,open:_selPubAbrirConfirmar,choose:_gfsConfirm,pay:_selPubPagarAgora,quote:()=>_gfsQuote}'
)(pub,doc,fakeApi,{open(){return tab={location:{},close(){this.closed=true}}}})
async function run(){
  check(client.normal({...gallery,desconto_por_volume:false},12)===60,'legacy tiers')
  check(client.normal({...gallery,faixas_preco:null},12)===70,'flat')
  for(const [count,amount] of [[1,0],[10,0],[11,35],[12,50],[13,75],[19,225],[20,147]])
    check(client.total(d,count)===amount,'volume/bundle '+count)
  for(const price of [null,0,250,300]) check(!client.offer({...d,galeria:{...gallery,preco_pacote_completo:price}}),'disabled offer')
  check(!client.offer({...d,fotos:photos.slice(0,19)}),'incomplete photo set')
  check(client.choice(d,selected(19),false).ids.length===19,'no silent upgrade')
  client.open()
  check(client.quote().amount===0 && node('selpub-btn-enviar').style.display==='','included checkout')
  node('selpub-observacoes').value='edit'
  client.choose(true)
  check(client.quote().amount===147 && client.quote().ids.length===20 && node('selpub-btn-enviar').style.display==='none','switch to bundle')
  client.choose(false)
  check(client.quote().ids.length===10 && pub.selecionados.size===10 && node('selpub-observacoes').value==='edit','restore selection and notes')
  pub.selecionados=selected(19)
  d.pedido={status:'enviado',foto_ids:['f1'],valor_total:35}
  client.open()
  check(node('selpub-confirmar-resumo').innerHTML.includes('economize R$ 78'),'savings')
  client.choose(true)
  savedAmount=180
  await client.pay()
  check(calls.length===1 && tab.closed,'no checkout after price change')
  savedAmount=147
  calls.length=0
  await Promise.all([client.pay(),client.pay()])
  check(calls.length===2 && calls[0].action==='enviar' && calls[0].params.foto_ids.length===20 && calls[1].action==='criar_pagamento','persist once before payment')
  check(pub.selecionados.size===20 && d.pedido.valor_total===147 && tab.location.href==='https://example.invalid/test','checkout response')
  check(!html.includes("select('*, selecao_pedidos(status, valor_total"),'no eager gallery query')
  const pending=[], store={eventos:[],selecaoGalerias:[]}
  const api={rpc:(name,args)=>new Promise(resolve=>pending.push({name,args,resolve}))}
  const admin=new Function('document','store','db','clearTimeout',
    'let _selecaoDetalheAtual=null,_selOrdemModoAtivo=false,_selOrdemOriginalIds=[];\n'+
    between('const _gfs = { tab:', '// ── editor de faixas de desconto progressivo')+
    between('function _selecaoVoltarLista(', '// Indicadores da seleção')+
    'return {open:_gfsEnter,tab:_gfsTab,load:iniciarSelecaoAdmin,page:_gfsPage}')(doc,store,api,()=>{})
  admin.open()
  check(pending.length===1 && pending[0].args.p_aba==='abertas','first tab only')
  node('gfs-search').value='  test  '
  admin.tab('pagas')
  check(pending[1].args.p_aba==='pagas' && pending[1].args.p_busca==='test','search and tab')
  pending[1].resolve({data:{itens:[],total:32,pagina:1}})
  await Promise.resolve()
  pending[0].resolve({data:{itens:[],total:17,pagina:1}})
  await Promise.resolve()
  check(node('gfs-count').textContent==='32 galerias','old response ignored')
  node('gfs-filter').value='extras'
  node('gfs-event').value='event'
  admin.page(2)
  check(pending[2].args.p_pagina===2 && pending[2].args.p_filtro==='extras' && pending[2].args.p_evento==='event','paging preserves filters')
  admin.tab('expiradas')
  check(pending[3].args.p_aba==='expiradas' && pending[3].args.p_pagina===1,'expired tab')
  let update=null
  const current={...gallery,id:'g',titulo:'Família',cliente_nome:'Ana',cliente_whatsapp:'fixture',
    expira_em:'2026-12-31T02:59:59.000Z',destinatario_tipo:'pai',destinatario_id:'parent',evento_id:'event',slug:'original'}
  const mock={
    from:table=>({update:body=>({eq:(key,id)=>{update={body,id};return {}}})})
  }
  const editor=new Function('document','store','db','_selecaoDetalheAtual',
    'const esc=String,_gfsEl=k=>document.getElementById("gfs-"+k),abrirModal=()=>{},fecharModal=()=>{},toast=()=>{},registrarAuditoria=()=>{},abrirSelecaoDetalhe=()=>{},_slugify=s=>s;\n'+
    between('function _gfsDate(', 'function _gfsTab(')+
    between('let _selecaoFaixasEdit = []','function _selecaoPrecoBaseMudou()')+
    'function _renderSelecaoFaixas(){}\n'+
    between('async function abrirModalSelecaoGaleria(', 'async function abrirSelecaoDetalhe(')+
    'return {open:abrirModalSelecaoGaleria,save:salvarSelecaoGaleria}')(doc,{eventos:[],responsaveis:[{user_id:'parent',nome:'Ana',telefone:'alternate'}]},mock,current)
  await editor.open('g')
  check(node('sel-expira').value==='2026-12-30' && node('gfs-price').value==='147,00','local expiry and package')
  node('gfs-price').value='-1'
  await editor.save()
  check(!update,'invalid package rejected')
  node('gfs-price').value='149,90'
  await editor.save()
  check(update?.body?.preco_pacote_completo===149.9 && update.body.desconto_por_volume && update.id==='g','update price')
  for(const k of ['expira_em','slug','cliente_whatsapp','destinatario_id','cliente_nome','titulo','evento_id'])
    check(update.body[k]===current[k],'preserve '+k)
  node('gfs-price').value=''
  await editor.save()
  check(update.body.preco_pacote_completo===null,'disable package')
}
run().then(()=>console.log('Selection sales checks passed')).catch(e=>{console.error(e);process.exitCode=1})

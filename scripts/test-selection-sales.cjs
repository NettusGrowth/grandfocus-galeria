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
    return ui[id] ||= {style:{},focus(){},value:'',options:[{},{}],querySelector:()=>null,
      insertAdjacentHTML(pos,content){ this.innerHTML+=content }}
  },
  querySelectorAll:()=>[]
}
const node=key=>doc.getElementById(key)
const photos=Array.from({length:20},(_,i)=>({id:'f'+i,url:'https://example.invalid/'+i}))
const selected=n=>new Set(photos.slice(0,n).map(f=>f.id))
const gallery={qtd_incluida:10,preco_extra:35,faixas_preco:[{ate:1,preco:35},{ate:null,preco:25}],
  desconto_por_volume:true, preco_pacote_completo:147,qtd_disponivel:20}
const d={galeria:gallery,fotos:photos,pix:{chave:'never-show'},pagamento_automatico:true}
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
  'return {normal:_gfsNormal,total:_gfsTotal,offer:_gfsOffer,choice:_gfsChoice,open:_selPubAbrirConfirmar,choose:_gfsCheckout,quote:()=>_gfsQuote,close:_gfsClose}'
)(pub,doc,fakeApi,{open(){return tab={location:{},close(){this.closed=true}}}})
async function run(){
  check(client.normal({...gallery,desconto_por_volume:false},12)===60,'legacy tiers')
  check(client.normal({...gallery,faixas_preco:null},12)===70,'flat')
  for(const [count,amount] of [[1,0],[10,0],[11,35],[12,50],[13,75],[19,225],[20,147]])
    check(client.total(d,count)===amount,'volume/bundle '+count)
  for(const price of [null,0,250,300]) check(!client.offer({...d,galeria:{...gallery,preco_pacote_completo:price}}),'disabled offer')
  check(!client.offer({...d,fotos:photos.slice(0,19)}),'incomplete photo set')
  check(client.choice(d,selected(19),false).ids.length===19,'no silent upgrade')
  const checkout=between('<div class="modal-overlay" id="modal-selecao-confirmar"', '<!-- visualizador de foto ampliada -->')
  check(!/pix|type="radio"|qrcode/i.test(checkout) && !html.includes('pague via PIX manual') && !html.includes('Pague os extras via PIX') && !html.includes('selpub-confirmar-pix'),'no manual Pix in checkout')
  check(!/pix|qrcode|setInterval/i.test(between('function _gfsNormal(', 'let _selPubBastidoresLiberados = []')),'no payment fallback or false deadline')
  const full=node('gfs-full'), keep=node('gfs-keep'), msg=node('gfs-detail')
  client.open()
  check(!full.hidden && keep.textContent.includes('10 fotos sem custo extra') && full.textContent.includes('147'),'included and full')
  check(msg.textContent.includes('103') && node('gfs-photos').innerHTML.includes('invalid/10"'),'true savings and remaining pictures')
  check(calls.length===0 && !client.quote() && pub.selecionados.size===10,'no silent add-on')
  client.close()
  await client.choose(true)
  check(calls.length===0,'no checkout after close')
  pub.selecionados=selected(13)
  client.open()
  check(msg.textContent==='Inclua mais 7 fotos por R$ 72.' && keep.textContent.includes('75') && full.textContent.includes('147'),'increment and both totals')
  const originalPrice=gallery.preco_pacote_completo
  gallery.preco_pacote_completo=75
  client.open()
  check(msg.textContent.includes('mesmo preço'),'price parity')
  gallery.preco_pacote_completo=null
  client.open()
  check(full.hidden && keep.className==='gfs-main' && keep.textContent==='Pagar R$ 75','no bundle')
  d.pagamento_automatico=false
  client.open()
  check(keep.textContent==='Enviar 13 fotos · R$ 75','manual checkout')
  gallery.preco_pacote_completo=originalPrice
  client.open()
  check(full.textContent==='Enviar 20 fotos · R$ 147','manual checkout with bundle')
  d.pagamento_automatico=true
  pub.selecionados=selected(20)
  client.open()
  check(full.hidden && keep.textContent.includes('147') && msg.textContent.includes('103'),'already selected all')
  pub.selecionados=selected(19)
  d.pedido={status:'enviado',foto_ids:['f1'],valor_total:35,observacoes:'old'}
  client.open()
  check(node('gfs-notes').open && msg.textContent.includes('economize R$ 78'),'savings and notes')
  node('selpub-observacoes').value='edit'
  savedAmount=180
  await client.choose(true)
  check(calls.length===1 && tab.closed && pub.selecionados.size===19,'no checkout after price change')
  check(full.textContent.includes('147') && calls[0].params.observacoes==='edit','restore action after failure')
  savedAmount=147
  calls.length=0
  await Promise.all([client.choose(true),client.choose(true)])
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

'use strict'
const fs = require('node:fs')
const path = require('node:path')
const part = name => fs.readFileSync(path.join(__dirname,'selection',name),'utf8').trimEnd()

// Keep the original template intact. Fail the build on missing or ambiguous anchors.
function patchSelectionSales(html) {
  function one(key) {
    const i=html.indexOf(key)
    if(i<0 || i!==html.lastIndexOf(key)) throw Error('Selection template changed: '+key.slice(0,90))
    return i
  }
  function swap(key,value) {
    const i=one(key)
    html=html.slice(0,i)+value+html.slice(i+key.length)
  }
  function span(from,to,value) {
    const a=one(from), b=one(to)
    if(a>=b) throw Error('Invalid selection template range')
    html=html.slice(0,a)+value+'\n\n'+html.slice(b)
  }
  swap('</head>',part('sales-style.html')+part('delivery-style.html')+'\n</head>')
  swap('<div class="eventos-grid" id="selecao-lista"></div>',part('admin-list.html'))
  swap("setAdminTab('selecao');iniciarSelecaoAdmin()", "setAdminTab('selecao');_gfsEnter()")
  span('async function iniciarSelecaoAdmin() {','// ── editor de faixas de desconto progressivo',part('admin-list.js'))
  swap("  await iniciarSelecaoAdmin()\n  abrirSelecaoDetalhe(galeriaId)","  await abrirSelecaoDetalhe(galeriaId)")
  swap("  await iniciarSelecaoAdmin()\n  await abrirSelecaoDetalhe(g.id)","  await abrirSelecaoDetalhe(g.id)")
  swap("  _selecaoVoltarLista()\n  renderSelecaoLista()","  _selecaoVoltarLista()")
  swap('async function abrirSelecaoDetalhe(id) {','async function abrirSelecaoDetalhe(id) {\n  const request=++_gfs.detail')
  swap('  _selOrdemModoAtivo = false\n  _selOrdemOriginalIds = []\n  _selOrdemArrastando = null\n  _selecaoDetalheAtual = { ...g, fotos:', '  if(request!==_gfs.detail) return\n  clearTimeout(_gfs.timer)\n  ++_gfs.seq\n  _gfs.covers?.disconnect()\n  _selOrdemModoAtivo = false\n  _selOrdemOriginalIds = []\n  _selOrdemArrastando = null\n  _selecaoDetalheAtual = { ...g, fotos:')
  swap('function _selecaoVoltarLista() {','function _selecaoVoltarLista(reset=false) {\n  ++_gfs.detail\n  if(!reset) void iniciarSelecaoAdmin()')
  swap('  const g = id ? store.selecaoGalerias.find(x => x.id === id) : null',
    "  const g = id && _selecaoDetalheAtual?.id===id ? _selecaoDetalheAtual : null\n  if(id && !g){ toast('Reabra a galeria antes de editar.'); return }")
  swap('  if (preselectId) sel.value = preselectId\n  _selecaoPessoaMudou()', 
    "  if (preselectId) {\n    if(!opcoes.some(o=>o.id===preselectId)) sel.add(new Option(_selecaoDetalheAtual?.cliente_nome||'Cliente atual',preselectId))\n    sel.value=preselectId\n  } else _selecaoPessoaMudou()")
  swap('        <div id="sel-faixas-lista"></div>',`        <label for="gfs-mode">Aplicar desconto</label>
        <select id="gfs-mode" style="margin-bottom:10px"><option value="marginal">Só nas fotos de cada faixa</option><option value="volume">Em todas as extras pela quantidade total</option></select>
        <div id="sel-faixas-lista"></div>`)
  swap('    <div class="modal-secao">\n      <div class="modal-secao-titulo-row">\n        <div class="modal-secao-titulo" style="margin-bottom:0;">📈 Desconto Progressivo</div>',`    <div class="modal-secao">
      <div class="field" style="margin:0">
        <label for="gfs-price">Leve todas as fotos · preço total do pacote (R$)</label>
        <input id="gfs-price" type="text" inputmode="decimal" maxlength="11" placeholder="Ex.: 147,00" aria-describedby="gfs-price-help">
        <div class="meta" id="gfs-price-help">Deixe em branco para desativar. A oferta aparece ao confirmar, se custar menos que comprar todas as extras.</div>
      </div>
    </div>
    <div class="modal-secao">
      <div class="modal-secao-titulo-row">
        <div class="modal-secao-titulo" style="margin-bottom:0;">📈 Desconto Progressivo</div>`)
  swap("  document.getElementById('sel-expira').value = g?.expira_em ? g.expira_em.slice(0, 10) : ''",
    "  _gfsEl('price').value=g?.preco_pacote_completo==null?'':Number(g.preco_pacote_completo).toFixed(2).replace('.',',')\n  _gfsEl('mode').value=g?.desconto_por_volume?'volume':'marginal'\n  document.getElementById('sel-expira').value=_gfsDate(g?.expira_em)")
  swap("  const expira_em = expiraInput ? new Date(expiraInput + 'T23:59:59').toISOString() : null",`  const oldExpiry=id && id===_selecaoDetalheAtual?.id ? _selecaoDetalheAtual.expira_em : null
  const expira_em=expiraInput && expiraInput===_gfsDate(oldExpiry) ? oldExpiry :
    (expiraInput ? new Date(expiraInput+'T23:59:59-03:00').toISOString() : null)
  const raw=_gfsEl('price').value.trim()
  const preco_pacote_completo=raw ? Number(raw.replace(',','.')) : null
  if(raw && (!/^[0-9]{1,8}([.,][0-9]{1,2})?$/.test(raw) || !(preco_pacote_completo>0))) {
    toast('Informe um valor positivo, como 147,00, ou deixe em branco.'); return
  }
  const desconto_por_volume=!!faixas_preco && _gfsEl('mode').value==='volume'
  if(desconto_por_volume && faixas_preco.some((f,i)=>!Number.isFinite(f.preco) || f.preco<0 ||
    (i===faixas_preco.length-1 ? f.ate!==null : !(f.ate>(faixas_preco[i-1]?.ate||0))))) {
    toast('Confira os valores e a ordem das faixas.'); return
  }`)
  const columns='qtd_incluida, preco_extra, faixas_preco, expira_em, evento_id'
  if(html.split(columns).length!==3) throw Error('Expected insert and update')
  html=html.split(columns).join(columns+', preco_pacote_completo, desconto_por_volume')
  swap('>Pedido do cliente</h3>',">Pedido do cliente${pedido.pacote_completo?' · Pacote completo':''}</h3>")
  swap("${g.expira_em ? ' · expira ' + fmtData(g.expira_em) : ''}", "${g.desconto_por_volume?' · Desconto por quantidade':''}${g.expira_em?' · expira '+fmtData(_gfsDate(g.expira_em)):''}</div><div class=\"meta\" style=\"margin-bottom:12px;\">${g.preco_pacote_completo?'Pacote completo · '+fmtBRL(g.preco_pacote_completo):'Pacote completo desativado'}")
  span("  sticky.style.display = 'flex'\n  const banner = d.pedido", 'function _fotosFiltradasAtual()',
    "  sticky.style.display = d.fotos.length ? 'flex' : 'none'\n"+
    "  sticky.classList.add('gfs-selecting')\n"+
    "  conteudo.innerHTML = _gfsSelectionHeader(d)+'<div class=\"selpub-grid\" id=\"selpub-grid\"></div>'\n"+
    "  _selPubRenderGrid()\n  _selPubAtualizarContador()\n}")
  span('function _selPubRenderRegua(extras) {','function _selPubAbrirLightbox(idx) {',part('selection-guide.js'))
  span('function _renderSelPubLiberadoConteudo() {','// antes quebrava em lotes de 25',part('delivery.js'))
  swap("  const btnEl = document.getElementById('selpub-btn-finalizar')",
    "  const btnEl = document.getElementById('selpub-btn-finalizar')\n  sticky.classList.remove('gfs-selecting')\n  btnEl.disabled=false")
  swap('<div class="selpub-sticky-resumo" id="selpub-sticky-resumo">','<div class="selpub-sticky-resumo" id="selpub-sticky-resumo" role="status" aria-atomic="true">')
  swap("  if (!fotos.length) { grid.innerHTML = '<div class=\"empty\">Nada com esse filtro.</div>'; return }",
    "  if (!fotos.length) {\n    const message=_selPubFiltro==='selecionadas'?'Você ainda não escolheu fotos.':'Você já escolheu todas as fotos.'\n    grid.innerHTML='<div class=\"gfs-empty\">'+message+' <button type=\"button\" onclick=\"_selPubFiltrar(\\'todas\\')\">Ver todas</button></div>'\n    return\n  }")
  swap('function _selPubFiltrar(f) { _selPubFiltro = f; _renderSelPub() }',
    "function _selPubFiltrar(f) {\n  _selPubFiltro=f\n  _renderSelPub()\n  document.getElementById('gfs-n-'+f)?.parentElement?.focus({preventScroll:true})\n}")
  swap("function _selPubToggle(fotoId) {", "function _selPubToggle(fotoId) {\n  if(['pago','liberado'].includes(_selPub.dados?.pedido?.status)) return")
  span('<div class="modal-overlay" id="modal-selecao-confirmar">','<!-- visualizador de foto ampliada -->',part('confirm.html'))
  span('function _selPubAbrirConfirmar() {','let _selPubBastidoresLiberados = []',part('pricing.js')+'\n\n'+part('payment.js'))
  span('.selpub-pix-box{','.selpub-pix-box .chave{','')
  swap('.selpub-pix-box .chave{font-family:monospace;font-size:13.5px;color:#0d7a5f;word-break:break-all;}','')
  for(const name of ['nAtual','nDepois']) {
    swap('_selPubCalcularTotal(g.faixas_preco, g.preco_extra, Math.max(0, '+name+' - g.qtd_incluida))', '_gfsTotal(d,'+name+')')
  }
  span('function _selPubLightboxTapZoom() {',';(function _selPubLightboxGestosSetup()',`function _selPubLightboxTapZoom(event) {
  const img=document.getElementById('selpub-lightbox-img')
  const wrap=img.parentElement
  const enlarge=_selPubLightboxEscala<=1
  const rect=img.getBoundingClientRect()
  _selPubLightboxEscala=enlarge?2:1
  wrap.classList.toggle('zoomed',enlarge)
  img.style.transform=enlarge?'scale(2)':''
  wrap.scrollLeft=enlarge?(event.clientX-rect.left)*2-wrap.clientWidth/2:0
  wrap.scrollTop=enlarge?(event.clientY-rect.top)*2-wrap.clientHeight/2:0
}`)
  swap('event.stopPropagation();_selPubLightboxTapZoom()"','event.stopPropagation();_selPubLightboxTapZoom(event)"')
  swap('      img.style.transform = \`scale(\${_selPubLightboxEscala})\`',`      const before=img.getBoundingClientRect()
      const x=(e.touches[0].clientX+e.touches[1].clientX)/2
      const y=(e.touches[0].clientY+e.touches[1].clientY)/2
      const area=wrap.getBoundingClientRect()
      img.style.transform='scale('+_selPubLightboxEscala+')'
      wrap.scrollLeft=(x-before.left)*img.clientWidth*_selPubLightboxEscala/before.width-(x-area.left)
      wrap.scrollTop=(y-before.top)*img.clientHeight*_selPubLightboxEscala/before.height-(y-area.top)`)
  span('  const delta = totalDepois - totalAtual\n  if (marcada) {','  _selPubPrecarregarVizinhas(d, _selPubLightboxIdx)',`  const delta=Math.round((totalDepois-totalAtual)*100)/100
  const action=marcada?'Desmarcar':'Selecionar'
  const paid=d.pedido?.status==='pago'
  btn.disabled=paid
  btn.setAttribute('aria-pressed',String(marcada))
  const detail=delta===0?'':((marcada && delta>0)||(!marcada && delta<0))?
    ' · Total '+fmtBRL(totalDepois):' · '+(delta>0?'+':'−')+fmtBRL(Math.abs(delta))
  btn.textContent=paid?'Pedido pago':action+detail`)
  swap('function _selecaoSlugGerarDoTitulo() {', `function _gfFriendly(titulo) {
  const stem=(_slugify(titulo.trim().split(/\\s+/)[0])||'ensaio').slice(0,28)
  const chars='abcdefghijklmnopqrstuvwxyz234567'
  return stem+'-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>chars[n%32]).join('')
}
function _selecaoSlugGerarDoTitulo() {`)
  swap(".value = _slugify(document.getElementById('sel-titulo').value)",".value = _gfFriendly(document.getElementById('sel-titulo').value)")
  swap("const slug = _slugify(document.getElementById('sel-slug').value) || _slugify(titulo) || null","const slug = _slugify(document.getElementById('sel-slug').value) || _gfFriendly(titulo)")
  swap("Deixe em branco pra gerar automaticamente do título ao salvar. Vira o link /s/slug-do-ensaio — sem token feio na URL.","Em branco, usamos o primeiro nome do título e um sufixo aleatório. Evite links fáceis de adivinhar.")
  span('  // crash recovery: sem pedido enviado ainda', 'function _renderSelPubExpiradaCard(', `  _selPub.selecionados = _gfsDraft(data,token)
  _renderSelPub()
}

`+part('draft.js'))
  swap('id="selpub-card-${f.id}" onclick=', 'data-loading="true" id="selpub-card-${f.id}" onclick=')
  swap('      <img src="${f.url}" ${lazy} alt="" onload="this.classList.add(\'gf-loaded\')">\n      <button class="selpub-zoom" onclick="event.stopPropagation();_selPubAbrirLightbox', 
    '      <img src="${f.url}" ${lazy} alt="" onload="this.classList.add(\'gf-loaded\');this.parentElement.removeAttribute(\'data-loading\')" onerror="_gfsImageError(this)">\n      <button class="selpub-zoom" onclick="event.stopPropagation();_selPubAbrirLightbox')
  swap('  if (abrindo) iniciarSinoNotificacoes()', '  if (abrindo) { if (_gfNotifAdmin()) _gfNotifAtualizar(true); else iniciarSinoNotificacoes() }')
  swap('/assets/gf-priority-notifications.js"', '/assets/gf-priority-notifications.js?v=20261223-orders"')
  return html
}
module.exports={patchSelectionSales}

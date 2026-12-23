function _gfsBusy(busy) {
  _gfsSending=busy
  document.querySelectorAll('#modal-selecao-confirmar button,#modal-selecao-confirmar input,#modal-selecao-confirmar textarea')
    .forEach(el=>{el.disabled=busy})
}
async function _selPubPagarAgora(btn) {
  if(_gfsSending || !_gfsQuote || !(_gfsQuote.amount>1)) return
  const originalLabel=btn.textContent
  const tab=window.open('', '_blank')
  _gfsBusy(true)
  if(btn) btn.textContent='Gerando link de pagamento…'
  let opened=false
  try {
    if(!await _gfsSaveOrder()) return
    const {data,error}=await _selecaoPublicaFetch('criar_pagamento',_selPub.token,_selPub.senha,{redirect_url:location.href})
    if(error || !data?.checkout_url) { toast(error||'Falha ao abrir o pagamento. Tente novamente.'); return }
    if(tab) { tab.location.href=data.checkout_url; opened=true }
    else opened=!!window.open(data.checkout_url,'_blank')
    if(!opened){ toast('Permita abrir a janela de pagamento e tente novamente.'); return }
    _gfsOptions=null
    fecharModal('modal-selecao-confirmar')
    _renderSelPub()
  } finally {
    if(tab && !opened) tab.close()
    btn.textContent=originalLabel
    _gfsBusy(false)
  }
}
async function _selPubEnviarPedido() {
  if(_gfsSending) return
  _gfsBusy(true)
  try {
    if(!await _gfsSaveOrder()) return
    _gfsOptions=null
    fecharModal('modal-selecao-confirmar')
    const order=_selPub.dados.pedido
    _renderSelPub()
    const receipt=_gfsNode('receipt')
    const message='Recebemos sua seleção de '+_gfsCount(order.foto_ids.length)+'. '+
      (order.valor_total>0 ? 'O pagamento de '+fmtBRL(order.valor_total)+' ainda está pendente.' : 'Não há nada a pagar. Você já pode fechar esta página.')
    _gfsNode('receipt-text').textContent=message
    if(receipt?.showModal) receipt.showModal()
    else toast(message)
  } finally { _gfsBusy(false) }
}
async function _gfsSaveOrder() {
  const q=_gfsQuote, d=_selPub.dados
  if(!q || q.token!==_selPub.token || !q.ids.length || ['pago','liberado'].includes(d.pedido?.status)) {
    toast('Confira a situação do pedido antes de continuar.'); return false
  }
  const observacoes=document.getElementById('selpub-observacoes').value.trim()||null
  const {data,error}=await _selecaoPublicaFetch('enviar',q.token,_selPub.senha,{foto_ids:q.ids,observacoes})
  if(error) { toast(error); return false }
  const saved=data?.pedido
  if(!saved || saved.valor_total==null || Number(saved.valor_total)!==q.amount ||
     Number(saved.qtd_selecionada)!==q.ids.length || !!saved.pacote_completo!==q.bundle) {
    toast('A galeria mudou. Atualize a página e confira o pedido antes de pagar.'); return false
  }
  if(q.token!==_selPub.token || ['pago','liberado'].includes(_selPub.dados.pedido?.status)) return false
  _selPub.dados.pedido={...saved,foto_ids:q.ids,status:'enviado',observacoes}
  // A bundle expands the order only. Preserve the client's individual picks.
  _selPubSalvarLocal()
  _selPubAtualizarContador()
  return true
}

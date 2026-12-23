// Keep the legacy marginal calculation for existing galleries.
function _gfsNormal(g, count) {
  const extras=Math.max(0,count-g.qtd_incluida)
  const faixas=g.faixas_preco
  if(g.desconto_por_volume && extras && faixas?.length) {
    const faixa=faixas.find(f=>f.ate==null || extras<=Number(f.ate))
    if(faixa) return Math.round(100*Number(faixa.preco))*extras/100
  }
  return Math.round(100*_selPubCalcularTotal(faixas,g.preco_extra,extras))/100
}
function _gfsOffer(d) {
  const g=d.galeria
  const size=d.fotos.length
  const price=Number(g.preco_pacote_completo)
  if(!(price>0) || size<=Number(g.qtd_incluida) || size!==Number(g.qtd_disponivel)) return null
  const normal=_gfsNormal(g,size)
  return price<normal ? {price,size,normal} : null
}
function _gfsTotal(d,count) {
  const offer=_gfsOffer(d)
  return offer && count===offer.size ? offer.price : _gfsNormal(d.galeria,count)
}
function _gfsChoice(d,selected,all) {
  const offer=_gfsOffer(d)
  const count=selected.size
  const bundle=!!offer && (all || count===offer.size)
  const regular=_gfsNormal(d.galeria,count)
  return {
    offer, bundle, regular,
    ids:bundle?d.fotos.map(f=>f.id):Array.from(selected),
    amount:bundle?offer.price:regular
  }
}
let _gfsQuote=null, _gfsSending=false
function _selPubAbrirConfirmar() {
  if(_gfsSending) return
  const d=_selPub.dados
  if(!d || !_selPub.selecionados.size) { toast('Escolha pelo menos uma foto para avançar.'); return }
  if(['pago','liberado'].includes(d.pedido?.status)){ toast('Seu pedido já foi confirmado.'); return }
  const available=new Set(d.fotos.map(f=>f.id))
  if([..._selPub.selecionados].some(id=>!available.has(id))) {
    toast('Algumas fotos mudaram. Atualize a página antes de continuar.'); return
  }
  document.getElementById('selpub-observacoes').value=d.pedido?.observacoes||''
  _gfsConfirm(false,true)
  abrirModal('modal-selecao-confirmar')
}
function _gfsConfirm(all,initial=false) {
  if(_gfsSending) return
  const d=_selPub.dados, g=d.galeria, count=_selPub.selecionados.size
  const q=_gfsChoice(d,_selPub.selecionados,all)
  _gfsQuote={...q,token:_selPub.token}
  const {offer,bundle,regular,amount:total}=q
  const extras=Math.max(0,count-g.qtd_incluida)
  const summary=document.getElementById('selpub-confirmar-resumo')
  const detail=`${Math.min(count,g.qtd_incluida)} incluída(s)${extras?' + '+extras+' extra(s)':''}`
  if(offer && count<offer.size) {
    const diff=Math.round((offer.price-regular)*100)/100
    const more=offer.size-count
    const additional=more===1?'mais 1 foto':'mais '+more+' fotos'
    const reason=diff>0 ? `Adicione ${additional} por ${fmtBRL(diff)}.` :
      diff===0 ? `Receba ${additional} pelo mesmo valor.` : `Receba ${additional} e economize ${fmtBRL(-diff)} em relação à seleção.`
    summary.innerHTML=`<div role="radiogroup" aria-label="Escolha seu pedido">
      <label class="gfs-choice"><input type="radio" name="gfs-option" ${!bundle?'checked':''} onchange="_gfsConfirm(false)">
        <span><strong>Minha seleção · ${fmtBRL(regular)}</strong><small>${detail}</small></span></label>
      <label class="gfs-choice gfs-bundle"><input type="radio" name="gfs-option" ${bundle?'checked':''} onchange="_gfsConfirm(true)">
        <span><strong>Leve todas as ${offer.size} fotos por ${fmtBRL(offer.price)}</strong>
        <small>${reason} O pacote já inclui todas as extras.</small></span></label>
    </div>`
  } else {
    summary.innerHTML=bundle ? `<b>Pacote completo · ${count} fotos</b><br>Você economiza ${fmtBRL(offer.normal-total)} com o pacote.` : `<b>${count} foto(s) selecionada(s)</b><br>${detail}`
  }
  summary.insertAdjacentHTML('beforeend',`<div class="gfs-total" aria-live="polite"><span>Total a pagar</span><b>${fmtBRL(total)}</b></div>`)
  if(!initial) summary.querySelector('input:checked')?.focus({preventScroll:true})
  _gfsRenderPayment(total)
}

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
// Both actions use the same server-validated order flow. No prechecked add-on.
let _gfsQuote=null, _gfsSending=false, _gfsOptions=null
const _gfsNode=id=>document.getElementById('gfs-'+id)
const _gfsCount=n=>n+(n===1?' foto':' fotos')
function _gfsClose() {
  if(_gfsSending) return
  _gfsQuote=null
  _gfsOptions=null
  fecharModal('modal-selecao-confirmar')
  document.getElementById('selpub-btn-finalizar')?.focus({preventScroll:true})
}
function _gfsKeys(e) {
  if(e.key==='Escape') {
    e.preventDefault()
    e.stopPropagation()
    _gfsClose()
  } else if(e.key==='Tab') {
    const last=_gfsNode('keep')
    const first=e.currentTarget.querySelector('.gfs-close')
    if(_gfsSending){e.preventDefault();return}
    if(e.shiftKey && (e.target===first || e.target===_gfsNode('title'))){e.preventDefault();last.focus()}
    if(!e.shiftKey && e.target===last){e.preventDefault();first.focus()}
  }
}
function _gfsBenefit(offer,regular,count) {
  const extra=offer.size-count
  const delta=Math.round((offer.price-regular)*100)/100
  const more=_gfsCount(extra)
  if(delta<0) return `Leve mais ${more} e economize ${fmtBRL(-delta)}.`
  if(delta===0) return `Mais ${more} pelo mesmo preço.`
  if(regular===0) return `Economize ${fmtBRL(offer.normal-offer.price)} nas extras.`
  return `Inclua mais ${more} por ${fmtBRL(delta)}.`
}
function _gfsAction(q,automatic,secondary) {
  const n=_gfsCount(q.ids.length)
  if(!q.amount) return 'Confirmar '+n+' sem custo extra'
  const amount=fmtBRL(q.amount)
  if(!automatic || q.amount<=1) return 'Enviar '+n+' · '+amount
  if(secondary) return 'Pagar '+amount+' por '+n
  return q.bundle ? 'Comprar todas as '+n+' por '+amount : 'Pagar '+amount
}
function _selPubAbrirConfirmar() {
  if(_gfsSending) return
  const d=_selPub.dados, selected=_selPub.selecionados
  if(!d || !selected.size) { toast('Escolha pelo menos uma foto para avançar.'); return }
  if(['pago','liberado'].includes(d.pedido?.status)){ toast('Seu pedido já foi confirmado.'); return }
  const available=new Set(d.fotos.map(f=>f.id))
  if([...selected].some(id=>!available.has(id))) {
    toast('Algumas fotos mudaram. Atualize a página antes de continuar.'); return
  }
  const original=_gfsChoice(d,selected,false)
  const {offer,regular,bundle}=original
  const count=selected.size
  const upgrade=offer && count<offer.size ? _gfsChoice(d,selected,true) : null
  _gfsQuote=null
  _gfsOptions={token:_selPub.token,original,upgrade,automatic:!!d.pagamento_automatico}
  const notes=document.getElementById('selpub-observacoes')
  notes.value=d.pedido?.observacoes||''
  _gfsNode('notes').open=!!notes.value
  // Only preview already-authorized thumbnails from this gallery.
  const previews=d.fotos.filter(f=>f.url && (upgrade?!selected.has(f.id):selected.has(f.id))).slice(0,3)
  const strip=_gfsNode('photos')
  strip.hidden=!previews.length
  strip.innerHTML=previews.map(f=>`<img src="${esc(f.url)}" alt="" draggable="false" onerror="this.hidden=true">`).join('')
  const extras=Math.max(0,count-d.galeria.qtd_incluida)
  const caption=_gfsNode('tag'), title=_gfsNode('title'), detail=_gfsNode('detail')
  const full=_gfsNode('full'), keep=_gfsNode('keep')
  caption.textContent=upgrade?'Desconto desbloqueado':bundle?'Pacote completo':'Sua seleção'
  title.textContent=upgrade?`Leve todas as ${offer.size} fotos`:_gfsCount(count)+(count===1?' escolhida':' escolhidas')
  detail.textContent=upgrade ? _gfsBenefit(offer,regular,count) :
    bundle ? `Você economiza ${fmtBRL(offer.normal-offer.price)} nas extras.` :
    !regular ? 'Sem custo extra.' :
    (d.galeria.qtd_incluida>0 ? `${d.galeria.qtd_incluida} ${d.galeria.qtd_incluida===1?'incluída':'incluídas'} · ${extras} ${extras===1?'extra':'extras'}` : 'Confira sua seleção antes de confirmar.')
  full.hidden=!upgrade
  full.textContent=upgrade?_gfsAction(upgrade,d.pagamento_automatico,false):''
  _gfsNode('or').hidden=!upgrade
  keep.className=upgrade || !original.amount ? 'gfs-alt':'gfs-main'
  keep.textContent=_gfsAction(original,d.pagamento_automatico,!!upgrade)
  abrirModal('modal-selecao-confirmar')
  title.focus({preventScroll:true})
  const panel=title.closest?.('.modal')
  if(panel) panel.scrollTop=0
}
async function _gfsCheckout(all) {
  if(_gfsSending || !_gfsOptions || _gfsOptions.token!==_selPub.token) return
  const q=all?_gfsOptions.upgrade:_gfsOptions.original
  if(!q) return
  const fresh=_gfsChoice(_selPub.dados,_selPub.selecionados,all)
  if(fresh.amount!==q.amount || fresh.bundle!==q.bundle || fresh.ids.length!==q.ids.length ||
      fresh.ids.some((id,i)=>id!==q.ids[i]) || _gfsOptions.automatic!==!!_selPub.dados.pagamento_automatico) {
    toast('A seleção mudou. Volte às fotos e confira os valores.'); return
  }
  _gfsQuote={...q,token:_gfsOptions.token}
  if(q.amount>1 && _gfsOptions.automatic) return _selPubPagarAgora(_gfsNode(all?'full':'keep'))
  return _selPubEnviarPedido()
}

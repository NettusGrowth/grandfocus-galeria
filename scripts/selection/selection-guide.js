function _gfsGuide(g, size) {
  const included=Number(g.qtd_incluida)||0
  if(!size) return ''
  const max=Math.min(size,included)
  const fees=g.faixas_preco?.length ? g.faixas_preco : [{ate:null,preco:g.preco_extra}]
  const label=included ? 'extra' : 'foto'
  const price=v=>fmtBRL(v).replace(/,00$/,'')
  const title=max===size
    ? (size===1?'Esta foto está incluída':'Todas as fotos estão incluídas')
    : max ? 'Selecione todas as suas favoritas!' : 'Escolha suas fotos'
  const summary=max && max<size ? '<div>Seu pacote inclui '+_gfsCount(max)+'.</div>' : ''
  const details=[]
  if(max<size) {
    let from=1
    for(const f of fees) {
      if(from>size-max) break
      const end=f.ate==null ? Infinity : Number(f.ate)
      const amount=price(f.preco)
      let rule
      if(fees.length===1) rule=amount+' por foto'+(included?' extra':'')
      else if(g.desconto_por_volume) {
        const range=end===from ? from : end===Infinity ? from+' ou mais' : from+' a '+end
        if(from===1 && end===1 && included) rule='1 foto extra por '+amount
        else if(from>1 && end===Infinity) rule='A partir de '+from+', '+amount+' cada'
        else rule=range+(from===1?' '+label+(end===1?'':'s'):'')+' por '+amount+(end===1?'':' cada')
      } else {
        const range=end===from ? from+'ª' : end===Infinity ? 'Da '+from+'ª em diante' : from+'ª à '+end+'ª'
        rule=range+(end===Infinity?'':' '+label)+' por '+amount+(end===from?'':' cada')
      }
      details.push(rule)
      from=end+1
    }
  }
  return `<div class="gfs-guide"><strong>${title}</strong>${summary}${details.length?'<div>'+details.join(' <span>·</span> ')+'</div>':''}</div>`
}
function _gfsSelectionHeader(d) {
  const g=d.galeria
  const name=g.cliente_nome && g.cliente_nome!==g.titulo ? esc(g.cliente_nome) : ''
  return `<div class="gfs-heading">
    <div><h2>${esc(g.titulo)}</h2>${name?'<div class="gfs-client">'+name+'</div>':''}</div>
    ${_selPubBadgeExpiracao(g.expira_em)}
  </div>
  ${_gfsGuide(g,d.fotos.length)}
  <div class="gfs-controls">
    <div class="gfs-filters-public" role="group" aria-label="Mostrar fotos">
      ${[['todas','Todas'],['selecionadas','Escolhidas'],['pendentes','Não escolhidas']].map(([key,label])=>
        `<button type="button" aria-pressed="${_selPubFiltro===key}" onclick="_selPubFiltrar('${key}')">${label} <span id="gfs-n-${key}"></span></button>`
      ).join('')}
    </div>
    <div class="gfs-previous"><span id="gfs-order-state"></span>
      <button hidden type="button" id="gfs-restore" onclick="_gfsRestoreSent()">Usar seleção enviada</button></div>
  </div>`
}
function _gfsOrderState(d,selected) {
  const p=d.pedido
  if(!p || p.status==='cancelado' || p.status==='rascunho') return ''
  if(p.status==='pago') return 'Pagamento confirmado. Aguarde a liberação.'
  const ids=p.foto_ids||[]
  const unchanged=ids.length===selected.size && ids.every(id=>selected.has(id))
  if(!unchanged && p.pacote_completo) return 'Pedido anterior · Pacote completo'
  if(!unchanged && !selected.size) return 'Há uma seleção enviada.'
  return unchanged?'Seleção enviada. Você ainda pode editar.':'Alterações ainda não enviadas.'
}
// Display only. Read the existing quote in cents, including legacy pricing.
function _gfsDiscountNotice(d,n,extras,total,full) {
  if(!extras || full || ['pago','liberado'].includes(d.pedido?.status) ||
     !(total>0) || !(d.galeria.faixas_preco?.length>1)) return ''
  const cents=x=>Math.round(x*100)
  const money=x=>fmtBRL(x/100).replace(/,00$/,'')
  const first=cents(_gfsNormal(d.galeria,n-extras+1))
  const saved=first*extras-cents(total)
  if(saved>0) return 'Desconto aplicado · Você economizou '+money(saved)
  if(extras!==1 || n>=d.fotos.length || (n+1===d.fotos.length && _gfsOffer(d))) return ''
  const next=cents(_gfsTotal(d,n+1))
  const diff=next-cents(total)
  if(!(diff>0 && diff<first)) return ''
  return 'Mais 1 por '+money(diff)+' · 2 '+(d.galeria.qtd_incluida>0?'extras':'fotos')+' por '+money(next)
}
function _selPubAtualizarContador() {
  const d=_selPub.dados, selected=_selPub.selecionados
  const n=selected.size, size=d.fotos.length
  const included=Number(d.galeria.qtd_incluida)||0
  const extras=Math.max(0,n-included)
  const total=_gfsTotal(d,n)
  const full=n===size && !!_gfsOffer(d)
  const paid=d.pedido?.status==='pago'
  // Update the filters and footer together, without reloading the photo grid.
  for(const [key,value] of [['todas',size],['selecionadas',n],['pendentes',Math.max(0,size-n)]]) {
    document.getElementById('gfs-n-'+key).textContent=String(value)
  }
  document.getElementById('gfs-order-state').textContent=_gfsOrderState(d,selected)
  const recover=document.getElementById('gfs-restore')
  const sent=d.pedido?.foto_ids || []
  recover.hidden=d.pedido?.status!=='enviado'||!sent.length||(sent.length===n && sent.every(id=>selected.has(id)))
  if(!recover.hidden) recover.textContent='Usar seleção enviada ('+sent.length+')'
  const summary=document.getElementById('selpub-sticky-resumo')
  const hint=_gfsDiscountNotice(d,n,extras,total,full)
  let notice=document.getElementById('gfs-discount-notice')
  if(!notice && hint) {
    summary.insertAdjacentHTML('beforebegin','<div id="gfs-discount-notice" role="status" aria-atomic="true"></div>')
    notice=document.getElementById('gfs-discount-notice')
  }
  if(notice) {
    notice.className=extras>1?'saved':''
    if(notice.textContent!==hint) notice.textContent=hint
    summary.parentElement?.classList.toggle('gfs-with-discount',!!hint)
  }
  const heading=n ? _gfsCount(n)+(n===1?' escolhida':' escolhidas') : 'Nenhuma foto escolhida'
  let sub=n?'Sem custo extra':'Toque nas fotos para escolher'
  if(total>0) {
    const what=full?'Pacote completo':included ? extras+(extras===1?' extra':' extras') : 'Total'
    sub=what+' · '+fmtBRL(total)
  }
  if(paid) sub='Pagamento confirmado'
  summary.innerHTML=`<strong>${heading}</strong><span>${sub}</span>`
  const btn=document.getElementById('selpub-btn-finalizar')
  btn.disabled=!n || paid
  btn.textContent=paid?'Pago':'Avançar →'
}

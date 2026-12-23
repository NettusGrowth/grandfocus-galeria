const _gfs = { tab:'abertas', page:1, seq:0, timer:null, covers:null, detail:0 }
function _gfsEl(key) { return document.getElementById('gfs-'+key) }
function _gfsDate(iso) {
  return iso ? new Date(iso).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}) : ''
}
function _gfsTab(tab) {
  _gfs.tab=tab
  document.querySelectorAll('[data-gfs]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gfs===tab)))
  _gfsEl('filter').value=''
  _gfsFilter()
}
function _gfsClear() {
  for(const key of ['search','event','filter']) _gfsEl(key).value=''
  _gfsFilter()
}
function _gfsFilter(wait=false) {
  clearTimeout(_gfs.timer)
  ++_gfs.seq
  _gfs.page=1
  if(wait) _gfs.timer=setTimeout(()=>iniciarSelecaoAdmin(),300)
  else void iniciarSelecaoAdmin()
}
function _gfsPage(n) {
  _gfs.page=n
  void iniciarSelecaoAdmin()
}
function _gfsEvents() {
  _gfsEl('event').innerHTML='<option value="">Todos os eventos</option>'+store.eventos.slice()
    .sort((a,b)=>(b.data||'').localeCompare(a.data||''))
    .map(e=>`<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('')
}
function _gfsEnter() {
  _gfsEl('search').value=''
  _gfsEvents()
  _selecaoVoltarLista(true)
  _gfsTab('abertas')
}
async function iniciarSelecaoAdmin() {
  clearTimeout(_gfs.timer)
  _gfs.covers?.disconnect()
  const seq=++_gfs.seq
  if(_gfsEl('event').options.length===1 && store.eventos.length) _gfsEvents()
  const el=document.getElementById('selecao-lista')
  _gfsEl('count').textContent='Carregando galerias…'
  _gfsEl('page').innerHTML=''
  el.innerHTML=''
  store.selecaoGalerias=[]
  try {
    const {data,error}=await db.rpc('gf_selecao_listar',{
      p_aba:_gfs.tab, p_busca:_gfsEl('search').value.trim(),
      p_evento:_gfsEl('event').value||null, p_filtro:_gfsEl('filter').value, p_pagina:_gfs.page
    })
    if(seq!==_gfs.seq) return
    if(error || !Array.isArray(data?.itens)) throw error||new Error('Resposta inválida')
    _gfs.page=data.pagina
    store.selecaoGalerias=data.itens
    const pages=Math.ceil(data.total/12)
    _gfsEl('count').textContent=data.total+' '+(data.total===1?'galeria':'galerias')
    if(pages>1) _gfsEl('page').innerHTML=`
      <button class="btn btn-sm" ${data.pagina<=1?'disabled':''} onclick="_gfsPage(${data.pagina-1})">Anterior</button>
      <span class="meta">${data.pagina} de ${pages}</span>
      <button class="btn btn-sm" ${data.pagina>=pages?'disabled':''} onclick="_gfsPage(${data.pagina+1})">Próxima</button>`
    renderSelecaoLista()
  } catch(err) {
    if(seq!==_gfs.seq) return
    _gfsEl('count').textContent='Não foi possível carregar as galerias.'
    el.innerHTML='<button class="btn btn-sm" onclick="iniciarSelecaoAdmin()">Tentar novamente</button>'
  }
}
function renderSelecaoLista() {
  const el=document.getElementById('selecao-lista')
  const rows=store.selecaoGalerias
  if(!rows.length) { el.innerHTML='<div class="empty">Nenhuma galeria encontrada nesta aba.</div>'; return }
  el.innerHTML=rows.map(g=>{
    const info=_selecaoStatusInfo(g.aba==='pagas'?'concluida':g.aba==='expiradas'?'expirada':g.status)
    const pack=g.preco_pacote_completo ? 'Todas por '+fmtBRL(g.preco_pacote_completo) : 'Pacote desativado'
    return `<div class="card evento-card" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}" onclick="abrirSelecaoDetalhe('${g.id}')">
      <div class="capa" id="sel-cover-${g.id}"><span class="data-badge status-badge ${info.cls}">${info.label}</span></div>
      <div class="body">
        <div class="nome">${esc(g.titulo)}</div>
        <div class="meta">${esc(g.cliente_nome)}</div>
        <div class="meta">${g.fotos?g.fotos+' fotos':'<span class="gfs-pending">Sem fotos</span>'} · ${g.qtd_incluida} incluídas${g.expira_em && g.aba==='abertas'?' · Até '+fmtData(_gfsDate(g.expira_em)):''}</div>
        <div class="meta">${g.pedido_status ? (g.pacote_completo?'Pacote completo':g.qtd_extra+' extra(s)')+' · '+fmtBRL(g.valor_total) : fmtBRL(g.preco_extra)+'/extra · '+pack}</div>
      </div></div>`
  }).join('')
  const covers=new Map()
  async function loadCover(node) {
    try {
      const url=await _carregarImgCache(covers.get(node))
      if(url && node.isConnected) node.style.backgroundImage='url('+JSON.stringify(url)+')'
    } catch { /* A failed thumbnail never blocks a gallery. */ }
  }
  const io=_gfs.covers=typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
    for(const e of entries) if(e.isIntersecting){ io.unobserve(e.target); void loadCover(e.target) }
  },{rootMargin:'120px'}) : null
  for(const g of rows) {
    if(!g.capa_url) continue
    const node=document.getElementById('sel-cover-'+g.id)
    covers.set(node,g.capa_url)
    if(io) io.observe(node)
    else void loadCover(node)
  }
}

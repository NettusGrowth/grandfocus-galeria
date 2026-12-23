function _renderSelPubLiberadoConteudo() {
  const conteudo = document.getElementById('selecao-pub-conteudo')
  const card = (f,i,tipo) => `
    <button type="button" class="selpub-card gf-delivery-card" onclick="_selPubBaixarFotoIndividual('${tipo}',${i})" aria-label="Baixar foto ${i+1}${tipo==='bastidores'?' do presente':''}">
      <img src="${esc(f.url)}" loading="lazy" alt="" onload="this.classList.add('gf-loaded')" onerror="this.alt='Prévia indisponível';this.classList.add('gf-loaded')">
      <span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Baixar foto</span>
    </button>`
  const temBastidores = _selPubBastidoresLiberados.length > 0
  conteudo.innerHTML = `
    <h2>${esc(_selPub.dados.galeria.titulo)}</h2>
    <div class="gf-delivery-help">
      <strong>Suas fotos estão prontas!</strong>
      <p>Toque em uma foto para baixá-la ou use o botão no rodapé para baixar todas.</p>
      ${_precisaWebShare() ? '<p><b>No iPhone</b>, toque em “Salvar no Fotos” e depois em “Salvar Imagem” ou “Salvar Imagens”. Se aparecer “Preparar próxima parte”, repita até terminar.</p>' : ''}
    </div>
    <div class="selpub-grid" id="selpub-liberado-grid"></div>
    ${temBastidores ? `
      <div class="selpub-bastidores-bloco">
        <h3>🎁 Presente desbloqueado!</h3>
        <p style="font-size:13px;opacity:.82;line-height:1.6;margin:0 0 12px;">Preparamos uma surpresa especial para você. Aproveite seu presente!</p>
        <button class="btn" style="margin-bottom:8px;" onclick="_selPubBaixarTodas('bastidores')">Baixar presente (${_selPubBastidoresLiberados.length})</button>
        <div class="selpub-grid" id="selpub-bastidores-grid"></div>
      </div>` : ''}
  `
  // barra fixa no rodapé (mesmo elemento já usado na etapa de seleção)
  // reaproveitada aqui pro botão de baixar tudo — assim as fotos ficam
  // visíveis assim que a página carrega, em vez de ficarem empurradas
  // pra baixo por um bloco de ação no topo.
  const sticky = document.getElementById('selpub-sticky')
  const resumoEl = document.getElementById('selpub-sticky-resumo')
  const btnEl = document.getElementById('selpub-btn-finalizar')
  sticky.classList.add('gf-delivery-bar')
  if (_selPubFotosLiberadas.length) {
    const n = _selPubFotosLiberadas.length
    resumoEl.textContent = 'Alta resolução'
    btnEl.textContent = n === 1 ? 'Baixar foto' : `Baixar todas as ${n} fotos`
    btnEl.onclick = () => _selPubBaixarTodas('fotos')
    sticky.style.display = 'flex'
  } else {
    sticky.style.display = 'none'
  }
  const grid = document.getElementById('selpub-liberado-grid')
  grid.innerHTML = _selPubFotosLiberadas.length ? _selPubFotosLiberadas.map((f,i)=>card(f,i,'fotos')).join('') : '<div class="empty">Nenhuma foto por aqui.</div>'
  if (temBastidores) {
    const gridB = document.getElementById('selpub-bastidores-grid')
    gridB.innerHTML = _selPubBastidoresLiberados.map((f,i)=>card(f,i,'bastidores')).join('')
  }
}


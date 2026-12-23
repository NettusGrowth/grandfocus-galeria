function _gfsDraft(data,token) {
  const p=data.pedido
  if(['pago','liberado'].includes(p?.status)) return new Set(p.foto_ids||[])
  let saved=null
  try { saved=JSON.parse(localStorage.getItem('gf_sel_'+token)) } catch {}
  // An empty array is a deliberate choice. Never expand an upgrade into a draft.
  const valid=new Set(data.fotos.map(f=>f.id))
  const ids=Array.isArray(saved)?saved:[]
  return new Set(ids.filter(id=>valid.has(id)))
}
function _gfsRestoreSent() {
  const d=_selPub.dados
  if(d.pedido?.status!=='enviado')return
  const valid=new Set(d.fotos.map(f=>f.id))
  const sent=d.pedido.foto_ids||[]
  if(!sent.length||!sent.every(id=>valid.has(id)))return toast('O álbum mudou. Confira as fotos disponíveis.')
  if(_selPub.selecionados.size && !confirm('Substituir as marcações atuais pelas fotos enviadas ao estúdio?'))return
  _selPub.selecionados=new Set(sent)
  _selPubSalvarLocal()
  _selPubFiltrar('todas')
}
function _gfsImageError(img) {
  const card=img.parentElement
  if(!card)return
  card.removeAttribute('data-loading')
  card.classList.add('gfs-failed')
  const retry=document.createElement('button')
  retry.type='button'
  retry.textContent='Carregar foto novamente'
  retry.onclick=event=>{
    event.stopPropagation()
    retry.remove()
    card.classList.remove('gfs-failed')
    card.dataset.loading='true'
    img.src=img.src
  }
  card.appendChild(retry)
}

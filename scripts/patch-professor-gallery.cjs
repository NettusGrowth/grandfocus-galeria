// Teacher-only gallery, using explicitly tagged media and no legacy dashboard.
function patchProfessorGallery(html) {
  const replacements = [
  [
    "function setEscolaTab(tab) {\n",
    "function setEscolaTab(tab) {\n  if (meuPerfil?.role === 'professor') tab = 'eventos'\n",
    "route guard"
  ],
  [
    "async function _galAtualizarDados() {\n",
    "async function _galAtualizarDados() {\n  if (meuPerfil?.role === 'professor') return iniciarViewProfessor(true)\n",
    "realtime"
  ],
  [
    "async function iniciarViewEscola() {\n",
    "async function iniciarViewProfessor(preservar = false) {\n  const uid = currentUser?.id\n  if (!uid || meuPerfil?.role !== 'professor') return\n  const seq = ++_galCargaSeq\n  const wrap = document.getElementById('galeria-escola-wrap')\n  for (const t of document.querySelectorAll('#view-escola .tabs .tab')) t.style.display = t.dataset.tab === 'eventos' ? 'flex' : 'none'\n  document.getElementById('escola-eventos-wrap').style.display = 'none'\n  document.getElementById('escola-evento-detalhe').style.display = 'none'\n  _eventoEscolaAtual = null\n  _galRole = 'professor'; _galRaiz = 'professor'\n  _galEscolaId = undefined; _galAno = null; _galAlunoId = null; _galAvulsoId = null\n  _galSubpasta = null; _galFiltroPessoaAlbum = null\n  if (!preservar) {\n    _galAlbumId = null; _galSelecao = new Set(); _lightboxFotos = []\n    store.fotos = []; store.fotoAluno = []; store.fotoPessoa = []; store.eventos = []; store.alunos = []; store.turmas = []\n    setEscolaTab('eventos')\n    wrap.innerHTML = '<div class=\"empty\">Carregando suas fotografias…</div>'\n  }\n  try {\n    const marcacoes = await _galBuscarTodasAsLinhas(() => db.from('foto_pessoa').select('foto_id,user_id').eq('user_id', uid).order('foto_id', { ascending: true }))\n    const ids = new Set(marcacoes.map(m => m.foto_id))\n    const fotos = (await _galBuscarFotosPorIds([...ids])).filter(f => ids.has(f.id))\n    const idsEventos = [...new Set(fotos.map(f => f.evento_id).filter(Boolean))]\n    const eventos = []\n    for (let i = 0; i < idsEventos.length; i += 80) {\n      const r = await db.from('eventos').select('id,nome,data,tipo,categoria,escola_id').in('id', idsEventos.slice(i, i + 80))\n      if (r.error) throw r.error\n      eventos.push(...(r.data || []))\n    }\n    if (seq !== _galCargaSeq || currentUser?.id !== uid || meuPerfil?.role !== 'professor') return\n    eventos.sort((a,b) => String(b.data||'').localeCompare(String(a.data||'')) || String(a.nome||'').localeCompare(String(b.nome||'')))\n    store.eventos = eventos; store.fotos = fotos; store.fotoPessoa = marcacoes; store.fotoAluno = []; store.alunos = []; store.turmas = []\n    if (_galAlbumId && !eventos.some(e => e.id === _galAlbumId)) _galAlbumId = null\n    renderGaleriaAdmin()\n  } catch (error) {\n    if (seq !== _galCargaSeq || currentUser?.id !== uid || meuPerfil?.role !== 'professor') return\n    store.fotos = []; store.fotoAluno = []; store.fotoPessoa = []; store.eventos = []; _lightboxFotos = []\n    wrap.innerHTML = '<div class=\"empty\">Não foi possível carregar suas fotos. <button class=\"btn btn-sm\" onclick=\"iniciarViewProfessor()\">Tentar novamente</button></div>'\n    console.error('Falha ao carregar galeria do professor', error)\n  }\n}\n\nfunction renderGaleriaProfessor(wrap) {\n  const eventos = store.eventos.filter(ev => store.fotos.some(f => f.evento_id === ev.id))\n  if (!eventos.length) { wrap.innerHTML += '<div class=\"empty\">Nenhuma fotografia foi disponibilizada para você ainda.</div>'; return }\n  wrap.innerHTML += '<div class=\"section-h\"><h2>Suas fotografias</h2></div><div class=\"pasta-grid\">' + eventos.map(ev => {\n    const fotos = store.fotos.filter(f => f.evento_id === ev.id)\n    return '<div class=\"list-item pasta-item\" onclick=\"_galAbrirAlbum(\\'' + esc(ev.id) + '\\')\">' + _galMosaicoCardHTML(ev.nome || 'Álbum', fotos.length, fotos, fotos.length + ' foto(s)') + '</div>'\n  }).join('') + '</div>'\n  _hidratarImgCache(wrap)\n}\n\nasync function iniciarViewEscola() {\n  if (meuPerfil?.role === 'professor') return iniciarViewProfessor()\n",
    "teacher login"
  ],
  [
    "  if (meuPerfil.role === 'professor') {\n    document.getElementById('tab-dashboard-prof').style.display = 'flex'\n    document.getElementById('tab-turmas').style.display = 'flex'\n    _iniciarDashboardProfessor()\n    setEscolaTab('dashboard-prof')\n  }",
    "",
    "legacy redirect"
  ],
  [
    "  if (_galRaiz === 'filhos') {\n    if (_galVendoFotosPessoais) {\n",
    "  if (_galRaiz === 'professor') {\n    if (_galAlbumId) {\n      const ev = store.eventos.find(e => e.id === _galAlbumId)\n      partes.push({ label: esc(ev?.nome || 'Fotografias') })\n    }\n  } else if (_galRaiz === 'filhos') {\n    if (_galVendoFotosPessoais) {\n",
    "breadcrumbs"
  ],
  [
    "  if (_galRaiz === null) return true\n",
    "  if (_galRaiz === null) return true\n  if (_galRaiz === 'professor') return !_galAlbumId\n",
    "mobile root"
  ],
  [
    "  if (_galRaiz === null) { renderGaleriaRaiz(wrap); return }\n",
    "  if (_galRaiz === 'professor') {\n    if (_galAlbumId) { renderGaleriaFotosDoAlbum(wrap); return }\n    renderGaleriaProfessor(wrap); return\n  }\n  if (_galRaiz === null) { renderGaleriaRaiz(wrap); return }\n",
    "teacher gallery dispatch"
  ],
  [
    "function renderGaleriaFotosDoAlbum(wrap) {\n  const ev = store.eventos.find(e => e.id === _galAlbumId)\n  const subpastaAtiva = _galSubpasta && _galSubpasta !== '__soltas__' ? _galSubpasta : null\n  const todasFotos = store.fotos.filter(f => f.evento_id === _galAlbumId && (\n    _galSubpasta === '__soltas__' ? !f.subpasta : subpastaAtiva ? f.subpasta === subpastaAtiva : true\n  ))\n  // filtro por pessoa (aluno OU professor/diretor marcado nessas fotos) —\n  // sempre escopado ao álbum aberto: nunca junta fotos de outro álbum.\n  const idsDoAlbum = new Set(todasFotos.map(f => f.id))\n  const pessoasNoAlbum = [",
    "function renderGaleriaFotosDoAlbum(wrap) {\n  const ev = store.eventos.find(e => e.id === _galAlbumId)\n  const subpastaAtiva = _galSubpasta && _galSubpasta !== '__soltas__' ? _galSubpasta : null\n  const todasFotos = store.fotos.filter(f => f.evento_id === _galAlbumId && (\n    _galSubpasta === '__soltas__' ? !f.subpasta : subpastaAtiva ? f.subpasta === subpastaAtiva : true\n  ))\n  // filtro por pessoa (aluno OU professor/diretor marcado nessas fotos) —\n  // sempre escopado ao álbum aberto: nunca junta fotos de outro álbum.\n  const idsDoAlbum = new Set(todasFotos.map(f => f.id))\n  const pessoasNoAlbum = _galRole === 'professor' ? [] : [",
    "filter controls only ordinary school visitors"
  ]
];
  for (const [before, after, description] of replacements) {
    if (html.split(before).length !== 2) throw new Error('Professor gallery: unexpected anchor '+description);
    html=html.replace(before,()=>after);
  }
  return html;
}
module.exports = { patchProfessorGallery };

/* Grand Focus Studio - isolated client/admin module.
   No privileged keys are used by the browser. All data writes require
   the RLS policies in supabase/sql/113_central_conteudo.sql. */
(() => {
  'use strict';
  const SB_URL = 'https://selnsjtumkxjrtnqofqx.supabase.co';
  const PUBLIC_KEY = 'sb_publishable_a_yXSwHeOJNSw39UZsh4GQ_7SepV9i0';
  const BUCKET = 'fotos-grandfocus';
  const PAGE_SIZE = 48;
  const ADMIN_ROLES = ['admin', 'super_admin'];
  const STATES = ['rascunho', 'em_producao', 'disponivel', 'publicado', 'arquivado'];
  const STATE_NAMES = {
    rascunho: 'Rascunho', em_producao: 'Em produ\u00e7\u00e3o',
    disponivel: 'Dispon\u00edvel', publicado: 'Publicado', arquivado: 'Arquivado'
  };
  const TARGET_NAMES = {
    escola: 'Instagram da escola', pessoal: 'Instagram pessoal', ambos: 'Ambos os perfis'
  };
  const FORMAT_NAMES = {
    carrossel: 'Carrossel', fotografia: 'Fotografia individual',
    stories: 'Stories', reels: 'Reels', outro: 'Outro'
  };
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, x => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]
  ));
  const chunk = (values, size) => {
    const items = [];
    for (let i=0; i<values.length; i+=size) items.push(values.slice(i,i+size));
    return items;
  };
  const dateBR = value => {
    if (!value) return '';
    const d = new Date(value.length === 10 ? value+'T12:00:00' : value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('pt-BR');
  };
  const state = {
    db: null, session: null, user: null, profile: null, isAdmin: false,
    projects: [], schools: [], persons: [], pub: [], links: new Map(),
    covers: new Map(), signed: new Map(), projectId: null, preview: false,
    picker: null, filters: {target:'',status:'',search:''}, view:'home', bulk:new Set(), bulkMode:false, previewAccess:null, calendarDate:new Date(), lightbox:null, loadSeq:0
  };

  function notice(message, kind='') {
    const el=$('feedback');
    el.className='feedback'+(kind?' '+kind:'');
    el.textContent=message; el.hidden=false;
    clearTimeout(notice.timer);
    notice.timer=setTimeout(()=>{el.hidden=true;},8000);
  }
  function check({error}, detail='Falha ao consultar o banco') {
    if (error) throw new Error(`${detail}: ${error.message}`);
  }
  function modal(title, body, footer='') {
    $('dialog-title').textContent=title;
    $('dialog-body').innerHTML=body;
    $('dialog-footer').innerHTML=footer;
    $('dialog').hidden=false;
    $('dialog-body').scrollTop=0;
    $('dialog-close').onclick=closeModal;
  }
  function closeModal(){ closeLightbox(); $('dialog').hidden=true; $('dialog-body').innerHTML=''; $('dialog-footer').innerHTML=''; }
  function btn(label, css='subtle',id='') {
    return `<button type="button" class="btn ${css}"${id?' id="'+id+'"':''}>${label}</button>`;
  }
  async function run(work) {
    try { await work(); }
    catch(error) { console.error('[Central de Conteudo]',error); notice(error.message || 'Operacao nao concluida','error'); }
  }
  async function pages(build, limit=200, max=5000) {
    const all=[];
    for(let offset=0;offset<max;offset+=limit) {
      const response=await build().range(offset,offset+limit-1);
      check(response);
      const list=response.data||[];
      all.push(...list);
      if(list.length<limit) return all;
    }
    throw Error('Quantidade de resultados acima do limite de seguran\u00e7a. Refine a busca.');
  }
  function isAvailable(p){return ['disponivel','publicado'].includes(p.status);}
  function canClientRead(p){return isAvailable(p)||(p.status==='em_producao'&&p.mostrar_previa);}

  async function init() {
    try {
      if(!window.supabase) throw Error('Biblioteca de autentica\u00e7\u00e3o indispon\u00edvel.');
      state.db=window.supabase.createClient(SB_URL,PUBLIC_KEY);
      const sessionRes=await state.db.auth.getSession(); check(sessionRes,'Sess\u00e3o');
      state.session=sessionRes.data.session;
      if(!state.session?.user) {
        $('loading').innerHTML=`Entre no painel principal da Grand Focus para acessar a Central de Conte\u00fado.<p><a href="/">Abrir painel e entrar</a></p>`;
        return;
      }
      state.user=state.session.user;
      const profileRes=await state.db.from('perfis').select('user_id,nome,role,escola_id').eq('user_id',state.user.id).maybeSingle();
      check(profileRes,'Perfil');
      if(!profileRes.data) throw Error('Seu perfil da galeria n\u00e3o foi encontrado.');
      state.profile=profileRes.data;
      state.isAdmin=ADMIN_ROLES.includes(state.profile.role);
      $('header-user').textContent=state.profile.nome||state.user.email;
      state.db.auth.onAuthStateChange((event,session)=>{
        if(event==='SIGNED_OUT'||!session?.user){
          $('content').hidden=true;
          $('loading').hidden=false;
          $('loading').textContent='Sess\u00e3o encerrada. Acesse novamente o painel Grand Focus.';
          closeModal();
        } else state.session=session;
      });
      $('filter-project').onchange=()=>run(async()=>{
        state.projectId=$('filter-project').value;
        state.bulk.clear(); state.bulkMode=false;
        await loadPublications();
      });
      $('filter-destination').onchange=()=>{state.filters.target=$('filter-destination').value;renderCards();};
      $('filter-status').onchange=()=>{state.filters.status=$('filter-status').value;renderCards();};
      $('filter-search').oninput=()=>{state.filters.search=$('filter-search').value.trim().toLocaleLowerCase('pt-BR');renderCards();};
      $('studio-nav').querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>switchView(button.dataset.view));
      $('lightbox-close').onclick=closeLightbox; $('lightbox-prev').onclick=()=>moveLightbox(-1); $('lightbox-next').onclick=()=>moveLightbox(1);
      if(state.isAdmin) {
        $('admin-tools').hidden=false;
        $('admin-create').onclick=()=>openEditor(null);
        $('admin-project').onclick=()=>run(openProjectManager);
        $('admin-preview').onclick=()=>run(openPreviewChooser);
      }
      await loadProjects();
      $('loading').hidden=true;
      $('content').hidden=false;
    } catch(error) {
      console.error('[Central de Conteudo]',error);
      $('loading').textContent='N\u00e3o foi poss\u00edvel abrir a Central de Conte\u00fado: '+error.message;
      notice('A central ainda pode precisar ser ativada na base de dados.','error');
    }
  }
  async function loadProjects() {
    const pRes=await state.db.from('gf_conteudo_projetos')
      .select('id,escola_id,nome,descricao,ativo,criado_em').order('criado_em',{ascending:false});
    check(pRes,'Projetos');state.projects=pRes.data||[];
    if(state.isAdmin) {
      const [schools, people]=await Promise.all([
        state.db.from('escolas').select('id,nome').order('nome'),
        state.db.from('perfis').select('user_id,nome,role,escola_id').in('role',['escola','proprietario','diretor','professor','responsavel']).order('nome')
      ]);
      check(schools,'Escolas');check(people,'Pessoas');
      state.schools=schools.data||[];state.persons=people.data||[];
    }
    if(!state.projects.some(p=>p.id===state.projectId))state.projectId=state.projects[0]?.id||null;
    renderProjectsSelect();await loadPublications();
  }
  function renderProjectsSelect() {
    const sel=$('filter-project');
    sel.innerHTML=state.projects.length ? state.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('') : '<option value="">Nenhum projeto disponivel</option>';
    sel.value=state.projectId||'';
    if(effectiveAdmin()) {
      $('filter-status').innerHTML='<option value="">Todos os status</option>'+STATES.map(s=>`<option value="${s}">${STATE_NAMES[s]}</option>`).join('');
    } else {
      $('filter-status').innerHTML='<option value="">Todos os status</option>'+['em_producao','disponivel','publicado'].map(s=>`<option value="${s}">${STATE_NAMES[s]}</option>`).join('');
    }
    $('filter-status').value=state.filters.status||'';
  }
  async function loadPublications() {
    const seq=++state.loadSeq, project=state.projectId;
    state.pub=[];state.links.clear();state.covers.clear();
    if(!project) {renderOverview();renderCards();return;}
    const publications=await pages(()=>state.db.from('gf_conteudo_publicacoes')
      .select('*').eq('projeto_id',project).order('ordem',{ascending:true}).order('criado_em',{ascending:false}));
    if(seq!==state.loadSeq)return;
    const nextLinks=new Map();
    const ids=publications.map(p=>p.id);
    for(const batch of chunk(ids,20)){
      const rows=await pages(()=>state.db.from('gf_conteudo_fotos').select('publicacao_id,foto_id,ordem').in('publicacao_id',batch).order('publicacao_id').order('ordem').order('foto_id'),500,210000);
      if(seq!==state.loadSeq)return;
      for(const link of rows){const list=nextLinks.get(link.publicacao_id)||[];list.push(link);nextLinks.set(link.publicacao_id,list);}
    }
    const coverIds=[...new Set(publications.map(p=>p.capa_foto_id||(nextLinks.get(p.id)||[])[0]?.foto_id).filter(Boolean))];
    const photos=await visiblePhotos(coverIds);
    if(seq!==state.loadSeq)return;
    state.pub=publications;state.links=nextLinks;state.covers=new Map(photos.map(f=>[f.id,f]));
    state.bulk=new Set([...state.bulk].filter(id=>ids.includes(id)));
    renderOverview();renderCards();
  }
  async function visiblePhotos(ids) {
    const all=[];
    for(const batch of chunk([...new Set(ids)],60)) {
      const response=await state.db.from('fotos').select('id,evento_id,storage_path,thumb_path,subpasta,nome_original,ordem').in('id',batch);
      check(response,'Autoriza\u00e7\u00e3o das fotos');all.push(...(response.data||[]));
    }
    return all;
  }
  function effectiveAdmin(){return state.isAdmin&&!state.preview;}
  function previewVisible(p){return !state.preview||Boolean(state.previewAccess)&&(isAvailable(p)||(p.status==='em_producao'&&p.mostrar_previa&&state.previewAccess.permitir_previa));}
  function visiblePublications(){return state.pub.filter(p=>effectiveAdmin()||previewVisible(p)&&canClientRead(p));}
  function switchView(view){
  if(!['home','board','calendar','contents'].includes(view)||view==='board'&&!effectiveAdmin())view='home';
  state.view=view;state.bulkMode=false;state.bulk.clear();
  renderCards();window.scrollTo(0,0);
}
  async function openPreviewChooser(){
  if(!effectiveAdmin()||!state.projectId)throw Error('Selecione um projeto primeiro.');
  const project=state.projects.find(p=>p.id===state.projectId);
  const response=await state.db.from('gf_conteudo_acessos').select('user_id,permitir_previa').eq('projeto_id',state.projectId);
  check(response,'Acessos do projeto');
  const access=response.data||[];
  if(!project?.ativo||!access.length)throw Error('Habilite o projeto e autorize um cliente em Projetos e acessos.');
  modal('Prévia visual do cliente',`<div class="form-stack"><p>Escolha uma pessoa autorizada para simular quais publicações ela pode encontrar. A prévia não substitui um teste real das permissões de arquivos.</p><label class="field">Cliente<select id="preview-client">${access.map(a=>`<option value="${esc(a.user_id)}">${esc(state.persons.find(p=>p.user_id===a.user_id)?.nome||'Cliente autorizado')}</option>`).join('')}</select></label></div>`,btn('Cancelar','subtle','preview-cancel')+btn('Abrir prévia','primary','preview-open'));
  $('preview-cancel').onclick=closeModal;
  $('preview-open').onclick=()=>{
    state.previewAccess=access.find(a=>a.user_id===$('preview-client').value);state.preview=true;closeModal();
    state.filters={target:'',status:'',search:''};$('filter-search').value='';$('filter-destination').value='';$('filter-project').disabled=true;
    renderProjectsSelect();switchView('home');renderOverview();
  };
}
  function exitPreview(){
  state.preview=false;state.previewAccess=null;state.filters={target:'',status:'',search:''};
  $('filter-search').value='';$('filter-destination').value='';$('filter-project').disabled=false;
  renderProjectsSelect();switchView('home');renderOverview();
}
  function renderOverview(){
  const arr=visiblePublications(),available=arr.filter(isAvailable).length;
  const inProgress=arr.filter(x=>x.status==='em_producao').length;
  const third=effectiveAdmin()?arr.filter(x=>x.status==='rascunho').length:arr.filter(x=>x.disponibilizado_em&&Date.now()-new Date(x.disponibilizado_em).getTime()<7*86400000).length;
  $('overview').innerHTML=`<div class="metric"><strong>${available}</strong><span>Disponíveis</span></div><div class="metric"><strong>${inProgress}</strong><span>Em produção</span></div><div class="metric"><strong>${third}</strong><span>${effectiveAdmin()?'Rascunhos':'Novidades da semana'}</span></div>`;
}
  function cardsVisible(){
  let list=visiblePublications();
  if(state.filters.target)list=list.filter(p=>p.perfil_destino===state.filters.target);
  if(state.filters.status)list=list.filter(p=>p.status===state.filters.status);
  if(state.filters.search)list=list.filter(p=>[p.titulo,p.subtitulo,p.campanha,p.descricao,p.objetivo].some(x=>String(x||'').toLocaleLowerCase('pt-BR').includes(state.filters.search)));
  return list;
}
  function statusPill(p){
  return `<span class="pill ${isAvailable(p)?'available':p.status==='rascunho'?'draft':p.status==='arquivado'?'archived':'work'}">${esc(STATE_NAMES[p.status]||p.status)}</span>`;
}
  function cardHTML(p){
  const links=state.links.get(p.id)||[],cover=state.covers.get(p.capa_foto_id||links[0]?.foto_id),path=cover?.thumb_path||cover?.storage_path;
  const choose=effectiveAdmin()&&state.bulkMode?`<label class="bulk-choice"><input type="checkbox" data-bulk-id="${esc(p.id)}" ${state.bulk.has(p.id)?'checked':''}>Selecionar publicação</label>`:'';
  return `<div class="card-wrap"><article class="content-card" data-pub-id="${esc(p.id)}" tabindex="0" role="button" aria-label="Abrir ${esc(p.titulo)}">
    <div class="card-photo">${path?`<img data-photo-path="${esc(path)}" alt="Capa de ${esc(p.titulo)}" loading="lazy">`:`<span class="placeholder-photo">${effectiveAdmin()?'Sem capa':'Grand Focus'}</span>`}<span class="card-tag">${esc(FORMAT_NAMES[p.formato]||p.formato)}</span></div>
    <div class="card-body"><small style="color:var(--gold)">${esc(TARGET_NAMES[p.perfil_destino]||p.perfil_destino)}</small><h3>${esc(p.titulo)}</h3><p>${esc(p.objetivo||p.descricao||'Conteúdo especial preparado pela Grand Focus.')}</p>
    <div class="card-meta">${statusPill(p)}<span class="pill">${links.length} foto${links.length===1?'':'s'}</span>${p.data_sugerida?`<span class="pill">${dateBR(p.data_sugerida)}</span>`:''}</div></div></article>${choose}</div>`;
}
  function bindCards(root){
  root.querySelectorAll('[data-pub-id]').forEach(el=>{
    const open=()=>run(()=>openPublication(el.dataset.pubId));el.onclick=open;
    if(el.tagName!=='BUTTON')el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}};
  });
  root.querySelectorAll('[data-bulk-id]').forEach(el=>el.onchange=()=>{
    if(el.checked)state.bulk.add(el.dataset.bulkId);else state.bulk.delete(el.dataset.bulkId);
    renderBulk();
  });
  hydrateImages(root);
}
  function renderBulk(){
  const el=$('bulk-toolbar'),show=effectiveAdmin()&&['board','contents'].includes(state.view);
  el.hidden=!show;if(!show)return;
  if(!state.bulkMode){el.innerHTML=`<span class="hint">Gerencie vários conteúdos de uma vez.</span>${btn('Selecionar publicações','subtle','bulk-toggle')}`;$('bulk-toggle').onclick=()=>{state.bulkMode=true;renderCards();};return;}
  const items=cardsVisible(),all=items.length>0&&items.every(p=>state.bulk.has(p.id));
  el.innerHTML=`<label><input type="checkbox" id="bulk-all" ${all?'checked':''}>Selecionar todos os resultados</label><strong>${state.bulk.size} selecionada(s)</strong><div class="action-row">${btn('Liberar selecionadas','primary','bulk-release')}${btn('Arquivar selecionadas','subtle','bulk-archive')}${btn('Cancelar','subtle','bulk-cancel')}</div>`;
  $('bulk-all').onchange=()=>{for(const p of items){if($('bulk-all').checked)state.bulk.add(p.id);else state.bulk.delete(p.id);}renderCards();};
  $('bulk-release').disabled=!state.bulk.size;$('bulk-archive').disabled=!state.bulk.size;
  $('bulk-release').onclick=()=>run(()=>bulkChange('disponivel'));$('bulk-archive').onclick=()=>run(()=>bulkChange('arquivado'));
  $('bulk-cancel').onclick=()=>{state.bulkMode=false;state.bulk.clear();renderCards();};
}
  async function bulkChange(status){
  if(!effectiveAdmin())return;
  const ids=[...state.bulk],pubs=state.pub.filter(p=>ids.includes(p.id));if(!pubs.length)return;
  if(status==='disponivel'){
    const invalid=pubs.filter(p=>!String(p.legenda||'').trim()||!(state.links.get(p.id)||[]).length);
    if(invalid.length)throw Error('Complete a legenda e as fotos de: '+invalid.map(p=>p.titulo).join('; '));
  }
  if(!confirm(`${status==='disponivel'?'Liberar':'Arquivar'} ${pubs.length} publicação(ões)?`))return;
  $('bulk-release').disabled=true;$('bulk-archive').disabled=true;
  try{
    // Preserve previous availability timestamps and never downgrade published work on release.
    const targets=pubs.filter(p=>status!=='disponivel'||!isAvailable(p)),byDate=[targets.filter(p=>p.disponibilizado_em),targets.filter(p=>!p.disponibilizado_em)];
    for(const [i,group] of byDate.entries())for(const batch of chunk(group.map(p=>p.id),50)){
      const values={status,mostrar_previa:false};
      if(status==='disponivel'&&i===1)values.disponibilizado_em=new Date().toISOString();
      const r=await state.db.from('gf_conteudo_publicacoes').update(values).eq('projeto_id',state.projectId).in('id',batch);check(r,'Atualizar publicações');
    }
    state.bulk.clear();state.bulkMode=false;await loadPublications();notice('Publicações atualizadas.','success');
  } catch(error){await loadPublications();throw error;}
}
  function renderHome(){
  const project=state.projects.find(p=>p.id===state.projectId),admin=effectiveAdmin(),arr=visiblePublications();
  const recent=arr.filter(p=>isAvailable(p)||admin&&p.status!=='arquivado').slice().sort((a,b)=>String(b.atualizado_em||b.criado_em||'').localeCompare(String(a.atualizado_em||a.criado_em||''))).slice(0,4);
  const tiles=admin?[['board','▤','Produção','Acompanhe rascunhos, materiais em produção e conteúdos liberados.'],['calendar','▦','Calendário','Organize as datas sugeridas para publicar.'],['contents','▧','Conteúdos','Edite legendas, fotos, capas e orientações.']]:[['contents','▧','Conteúdos','Encontre publicações prontas e baixe as fotografias.'],['calendar','▦','Calendário','Consulte as datas indicadas para suas publicações.']];
  $('home-hero').innerHTML=`<section class="studio-hero"><div class="hero-copy"><small>${admin?'PLANEJAMENTO E PRODUÇÃO':'SEU ESPAÇO CRIATIVO'}</small><h2>${esc(project?.nome||'Sua central de conteúdo')}</h2><p>${admin?'Organize o material fotográfico da escola e entregue sugestões de publicações prontas para as redes sociais.':'Encontre as sugestões preparadas pela Grand Focus, com fotos, legendas e orientações para suas redes sociais.'}</p><div class="action-row">${btn(admin?'Começar pelo planejamento':'Ver conteúdos disponíveis','primary','home-start')}${admin?btn('Criar publicação','subtle','home-new')+btn('Projetos e acessos','subtle','home-project'):''}</div></div><div class="hero-emblem" aria-hidden="true"><img src="/assets/logo-icone.png" alt=""></div></section>`;
  $('home').innerHTML=`<div class="home-panels">${tiles.map(([view,icon,title,copy])=>`<button class="home-tile" data-home-view="${view}"><span class="tile-icon" aria-hidden="true">${icon}</span><strong>${title}</strong><p>${copy}</p></button>`).join('')}</div>
    <section class="home-section"><div class="section-head"><h2>${admin?'Como preparar uma publicação':'Como usar sua central'}</h2></div><div class="step-row">
    ${admin?'<div><strong>1. Planeje</strong><p>Abra um rascunho e escreva a legenda, o objetivo e o perfil de destino.</p></div><div><strong>2. Escolha as fotos</strong><p>Vincule imagens da galeria, defina a capa e a sequência.</p></div><div><strong>3. Libere</strong><p>Mude o status para Disponível quando o material estiver pronto.</p></div>':'<div><strong>1. Escolha</strong><p>Abra o conteúdo que você deseja publicar.</p></div><div><strong>2. Prepare</strong><p>Baixe as fotos autorizadas e copie a legenda.</p></div><div><strong>3. Compartilhe</strong><p>Publique no perfil indicado e convide os colaboradores sugeridos.</p></div>'}</div></section>
    <section class="home-section"><div class="section-head"><h2>${admin?'Conteúdos recentes':'Últimas novidades'}</h2>${btn('Ver todos','subtle','home-all')}</div>${recent.length?recent.map(p=>`<div class="recent-row"><button data-pub-id="${esc(p.id)}">${esc(p.titulo)}</button>${statusPill(p)}</div>`).join(''):'<p class="hint">Nenhuma publicação disponível ainda.</p>'}</section>`;
  $('home-start').onclick=()=>switchView(admin?'board':'contents');
  if($('home-new'))$('home-new').onclick=()=>openEditor(null);
  if($('home-project'))$('home-project').onclick=()=>run(openProjectManager);
  $('home-all').onclick=()=>switchView('contents');
  $('home').querySelectorAll('[data-home-view]').forEach(b=>b.onclick=()=>switchView(b.dataset.homeView));
  bindCards($('home'));
}
  function renderBoard(items){
  const columns=state.filters.status?[state.filters.status]:['rascunho','em_producao','disponivel','publicado'];
  if(state.filters.status==='arquivado'&&!columns.includes('arquivado'))columns.push('arquivado');
  $('board').innerHTML=columns.map(status=>{const list=items.filter(p=>p.status===status);return `<section class="board-column"><h3>${STATE_NAMES[status]} <span>${list.length}</span></h3>${list.length?list.map(cardHTML).join(''):'<div class="board-empty">Nenhum conteúdo</div>'}</section>`;}).join('');
  bindCards($('board'));
}
  function dayKey(y,m,d){return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;}
  function renderCalendar(items){
  const date=state.calendarDate,y=date.getFullYear(),m=date.getMonth(),start=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),now=new Date(),today=dayKey(now.getFullYear(),now.getMonth(),now.getDate());
  const sorted=items.filter(p=>p.data_sugerida&&p.status!=='arquivado'),month=dayKey(y,m,1).slice(0,7),byDay=new Map();
  sorted.filter(p=>p.data_sugerida.startsWith(month)).forEach(p=>{const a=byDay.get(p.data_sugerida)||[];a.push(p);byDay.set(p.data_sugerida,a);});
  const total=Math.ceil((start+days)/7)*7;
  const cells=Array.from({length:total},(_,i)=>{const d=i-start+1;if(d<1||d>days)return `<div class="calendar-day blank"></div>`;const key=dayKey(y,m,d);return `<div class="calendar-day ${key===today?'today':''}"><span class="day-number">${d}</span>${(byDay.get(key)||[]).map(p=>`<button class="calendar-entry ${isAvailable(p)?'live':''}" data-pub-id="${esc(p.id)}" title="${esc(p.titulo)}">${esc(p.titulo)}</button>`).join('')}</div>`;}).join('');
  const undated=items.filter(p=>!p.data_sugerida&&p.status!=='arquivado');
  $('calendar').innerHTML=`<div class="calendar-head"><h2>${date.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</h2><div class="action-row">${btn('‹ Anterior','subtle','cal-prev')}${btn('Hoje','subtle','cal-now')}${btn('Próximo ›','subtle','cal-next')}</div></div><div class="calendar-grid">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=>`<div class="calendar-weekday">${d}</div>`).join('')}${cells}</div><section class="month-agenda"><h3>Agenda do mês</h3>${[...byDay.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,posts])=>posts.map(p=>`<div class="recent-row"><button data-pub-id="${esc(p.id)}">${dateBR(day)} · ${esc(p.titulo)}</button>${statusPill(p)}</div>`).join('')).join('')||'<p class="hint">Nenhum conteúdo com data neste mês.</p>'}</section><div class="undated"><h3>Sem data sugerida (${undated.length})</h3>${undated.length?undated.map(p=>`<div class="recent-row"><button data-pub-id="${esc(p.id)}">${esc(p.titulo)}</button>${statusPill(p)}</div>`).join(''):'<p class="hint">Nenhum conteúdo sem data.</p>'}</div>`;
  $('cal-prev').onclick=()=>{state.calendarDate=new Date(y,m-1,1);renderCalendar(cardsVisible());};
  $('cal-next').onclick=()=>{state.calendarDate=new Date(y,m+1,1);renderCalendar(cardsVisible());};
  $('cal-now').onclick=()=>{state.calendarDate=new Date();renderCalendar(cardsVisible());};
  bindCards($('calendar'));
}
  function renderCards(){
  const admin=effectiveAdmin();if(state.view==='board'&&!admin)state.view='home';
  $('admin-tools').hidden=!admin||state.view==='home';
  $('work-filters').hidden=state.view==='home';$('nav-board').hidden=!admin;$('home-hero').hidden=state.view!=='home';
  $('preview-banner').hidden=!state.preview;
  if(state.preview){$('preview-banner').innerHTML=`<span><b>Prévia visual:</b> ${esc(state.persons.find(p=>p.user_id===state.previewAccess?.user_id)?.nome||'Cliente')} · permissões de fotos exigem teste real.</span>${btn('Sair da prévia','subtle','preview-exit')}`;$('preview-exit').onclick=exitPreview;}
  $('studio-nav').querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===state.view);b.setAttribute('aria-current',b.dataset.view===state.view?'page':'false');});
  for(const [view,id] of [['home','home'],['board','board'],['calendar','calendar'],['contents','cards']])$(id).hidden=state.view!==view;
  const items=cardsVisible();
  if(state.view==='home')renderHome();
  else if(state.view==='board')renderBoard(items);
  else if(state.view==='calendar')renderCalendar(items);
  else{
    $('cards').innerHTML=items.length?items.map(cardHTML).join(''):`<div class="view-empty" style="grid-column:1/-1"><h3>${admin?'Nenhuma publicação encontrada':'Novos conteúdos em preparação'}</h3><p>${admin?'Crie uma publicação ou altere os filtros.':'Quando a Grand Focus liberar materiais, eles aparecerão aqui.'}</p></div>`;
    bindCards($('cards'));
  }
  renderBulk();
}

    let pendingSign = new Map();
  let signTimer = null;
  function cacheSigned(path,asDownload,uri) {
    if(!uri)return;
    const key=path+'|'+asDownload;
    state.signed.set(key,{url:uri,exp:Date.now()+265000});
    if(state.signed.size>900)state.signed.delete(state.signed.keys().next().value);
  }
  async function signBatch(paths,asDownload='') {
    if(!paths.length)return new Map();
    const {data:{session},error:sessionError}=await state.db.auth.getSession();
    if(sessionError||!session?.access_token)throw Error('Sess\u00e3o expirada. Entre novamente.');
    const response=await fetch(SB_URL+'/functions/v1/r2-storage',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:PUBLIC_KEY,Authorization:'Bearer '+session.access_token},
      body:JSON.stringify({action:'sign',keys:paths,expires_in:300,...(asDownload?{download_name:asDownload}:{})})
    });
    if(response.status===401)throw Error('Sua sess\u00e3o expirou. Entre novamente.');
    const result=response.ok?await response.json():{};
    const resultMap=new Map((result.urls||[]).map(x=>[x.key,x.url||null]));
    for(const path of paths) {
      if(resultMap.get(path))continue;
      // Legacy files continue to honor Supabase Storage authorization.
      const legacy=await state.db.storage.from(BUCKET).createSignedUrl(path,300);
      resultMap.set(path,!legacy.error?legacy.data?.signedUrl||null:null);
    }
    return resultMap;
  }
  async function flushSignQueue() {
    const queue=pendingSign;pendingSign=new Map();signTimer=null;
    for(const batch of chunk([...queue.keys()],80)) {
      try{
        const result=await signBatch(batch);
        for(const path of batch){
          const url=result.get(path)||null;cacheSigned(path,'',url);
          for(const resolve of queue.get(path)||[])resolve(url);
        }
      }catch(error) {
        for(const path of batch)for(const resolve of queue.get(path)||[])resolve(null);
        console.error('[Central Studio] signing batch failed',error);
      }
    }
  }
  function signedUrl(path,asDownload='') {
    if(!path)return Promise.resolve(null);
    const hit=state.signed.get(path+'|'+asDownload);
    if(hit&&hit.exp>Date.now())return Promise.resolve(hit.url);
    if(asDownload)return signBatch([path],asDownload).then(map=>{
      const uri=map.get(path)||null;cacheSigned(path,asDownload,uri);return uri;
    });
    return new Promise(resolve=>{
      if(!pendingSign.has(path))pendingSign.set(path,[]);
      pendingSign.get(path).push(resolve);
      if(!signTimer)signTimer=setTimeout(flushSignQueue,25);
    });
  }
  function hydrateImages(container) {
    const images=[...container.querySelectorAll('img[data-photo-path]')];
    // Only load images currently needed, never full-size originals for grids.
    const start=img=>{
      if(img.dataset.started)return;img.dataset.started='1';
      run(async()=>{
        const uri=await signedUrl(img.dataset.photoPath);
        if(uri&&img.isConnected)img.src=uri;
        else if(img.isConnected)img.style.display='none';
      });
    };
    if(!('IntersectionObserver' in window)){images.forEach(start);return;}
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){if(entry.isIntersecting){observer.unobserve(entry.target);start(entry.target);}}
    },{rootMargin:'300px'});
    images.forEach(img=>observer.observe(img));
  }
function closeLightbox(){
  state.lightbox=null;if($('lightbox')){$('lightbox').hidden=true;$('lightbox-img').removeAttribute('src');}
}
  function showLightbox(photos,index=0,original=false,coverId=null){
  if(!photos.length)return;state.lightbox={photos,index,original,coverId,seq:0};$('lightbox').hidden=false;renderLightbox();
}
  function moveLightbox(delta){
  const l=state.lightbox;if(!l)return;l.index=Math.min(l.photos.length-1,Math.max(0,l.index+delta));renderLightbox();
}
  function renderLightbox(){
  const l=state.lightbox;if(!l)return;const seq=++l.seq,p=l.photos[l.index],img=$('lightbox-img');img.removeAttribute('src');img.alt='Carregando fotografia';
  $('lightbox-prev').disabled=l.index===0;$('lightbox-next').disabled=l.index===l.photos.length-1;
  $('lightbox-label').textContent=`${l.index+1} de ${l.photos.length}${p.id===l.coverId?' · Capa':''}${p.nome_original?' · '+p.nome_original:''}`;
  const options=l.original?[p.storage_path,p.thumb_path]:[p.thumb_path||p.storage_path];
  run(async()=>{let url=null;for(const path of [...new Set(options.filter(Boolean))]){url=await signedUrl(path);if(url)break;}if(state.lightbox!==l||l.seq!==seq)return;if(url){img.src=url;img.alt='Fotografia ampliada';}else img.alt='Fotografia indisponível para este acesso';});
}
  async function openPublication(id){
  const pub=visiblePublications().find(p=>p.id===id);if(!pub)throw Error('Conteúdo não encontrado para esta visualização.');
  const links=(state.links.get(id)||[]).slice().sort((a,b)=>a.ordem-b.ordem),photos=await visiblePhotos(links.map(x=>x.foto_id)),map=new Map(photos.map(p=>[p.id,p]));
  const ordered=links.map(l=>map.get(l.foto_id)).filter(Boolean),admin=effectiveAdmin(),available=isAvailable(pub),coverId=pub.capa_foto_id||ordered[0]?.id;
  const full=[pub.legenda,pub.hashtags,pub.creditos?'Fotos: '+pub.creditos:''].filter(Boolean).join('\n\n');
  const content=`<div class="detail-grid"><div>
  <div class="detail-block">${statusPill(pub)}${pub.subtitulo?`<h3>${esc(pub.subtitulo)}</h3>`:''}${pub.campanha?`<p class="hint">${esc(pub.campanha)}</p>`:''}${pub.objetivo?`<small>OBJETIVO ESTRATÉGICO</small><p class="prose">${esc(pub.objetivo)}</p>`:''}${pub.descricao?`<small>DESCRIÇÃO</small><p class="prose">${esc(pub.descricao)}</p>`:''}</div>
  <div class="detail-block"><small>COMO PUBLICAR</small><div class="detail-meta"><div><small>Perfil de destino</small><b>${esc(TARGET_NAMES[pub.perfil_destino]||pub.perfil_destino)}</b></div><div><small>Formato</small><b>${esc(FORMAT_NAMES[pub.formato]||pub.formato)}</b></div><div><small>Data sugerida</small><b>${pub.data_sugerida?dateBR(pub.data_sugerida):'A definir'}</b></div><div><small>Colaboração</small><b>${pub.colaboracao?'Sim, publicação em colaboração':'Não obrigatória'}</b></div></div>${pub.colaboradores?`<small>PERFIS PARA MARCAR OU CONVIDAR</small><p class="prose">${esc(pub.colaboradores)}</p>`:''}${pub.orientacao_imagens?`<small>SEQUÊNCIA E USO DAS FOTOS</small><p class="prose">${esc(pub.orientacao_imagens)}</p>`:''}${pub.orientacao_capa?`<small>ORIENTAÇÃO DE CAPA</small><p class="prose">${esc(pub.orientacao_capa)}</p>`:''}</div>
  <div class="detail-block"><small>LEGENDA PRONTA</small><div class="copy-box" id="caption-text">${esc(full||'Legenda em preparação.')}</div><div class="toolbar" style="margin-top:10px">${btn('Copiar legenda','primary','copy-caption')}</div></div>
  ${admin?`<div class="toolbar">${btn('Editar publicação','subtle','detail-edit')}${btn('Vincular fotos','primary','detail-pick')}</div><p class="hint">Criada: ${dateBR(pub.criado_em)} · Atualizada: ${dateBR(pub.atualizado_em)}${pub.disponibilizado_em?' · Disponibilizada: '+dateBR(pub.disponibilizado_em):''}</p>`:''}
  ${!available?'<p class="hint">Material em preparação. Os downloads são liberados quando a publicação estiver disponível.</p>':''}</div>
  <div><div class="detail-block"><small>SEQUÊNCIA DE PUBLICAÇÃO</small><h3>${ordered.length} imagem${ordered.length===1?'':'s'}</h3><p class="hint">A numeração indica a ordem sugerida. Toque numa fotografia para ampliar.</p></div><div id="detail-photo-viewer" class="photo-viewer"></div><div class="toolbar" id="detail-more" style="margin-top:15px"></div>${links.length>ordered.length?'<p class="hint">Algumas imagens não estão disponíveis para este acesso.</p>':''}</div></div>`;
  modal(pub.titulo,content,btn('Fechar','subtle','detail-close')+(available&&ordered.length?btn('Baixar fotos em ZIP (até 30)','primary','detail-zip'):''));
  $('detail-close').onclick=closeModal;
  $('copy-caption').disabled=!full.trim();$('copy-caption').onclick=()=>run(async()=>{if(!full.trim())throw Error('A legenda ainda não foi preenchida.');await navigator.clipboard.writeText(full);notice('Legenda copiada!','success');});
  if(admin){$('detail-edit').onclick=()=>openEditor(pub);$('detail-pick').onclick=()=>run(()=>openPicker(pub));}
  if($('detail-zip'))$('detail-zip').onclick=()=>run(()=>downloadZip(ordered,pub.titulo));
  let offset=0;
  const addMore=()=>{
    const part=ordered.slice(offset,offset+24),first=offset;offset+=part.length;
    const wrap=$('detail-photo-viewer');
    wrap.insertAdjacentHTML('beforeend',part.map((f,i)=>`<figure>${f.id===coverId?'<span class="cover-label">Capa sugerida</span>':''}<button class="photo-open" data-preview-index="${first+i}" aria-label="Ampliar fotografia ${first+i+1}"><img data-photo-path="${esc(f.thumb_path||f.storage_path)}" alt="Fotografia ${first+i+1}" loading="lazy"></button><figcaption><span>${first+i+1} / ${ordered.length}</span>${available?`<button type="button" class="btn tiny" data-download="${esc(f.id)}">Baixar</button>`:''}</figcaption></figure>`).join(''));
    hydrateImages(wrap);
    wrap.querySelectorAll('[data-preview-index]').forEach(button=>button.onclick=()=>showLightbox(ordered,Number(button.dataset.previewIndex),available,coverId));
    wrap.querySelectorAll('[data-download]').forEach(button=>button.onclick=()=>run(()=>downloadSingle(map.get(button.dataset.download))));
    const more=$('detail-more');more.innerHTML=offset<ordered.length?btn(`Mostrar mais ${Math.min(24,ordered.length-offset)} fotos`,'subtle','load-more'):'';
    if($('load-more'))$('load-more').onclick=addMore;
  };
  if(ordered.length)addMore();else $('detail-photo-viewer').innerHTML='<p class="hint">Nenhuma fotografia vinculada ou autorizada para este acesso.</p>';
}
    async function downloadSingle(photo) {
    if(!photo)throw Error('Imagem indispon\u00edvel para este acesso.');
    const target=await signedUrl(photo.storage_path,photo.nome_original||'grandfocus-foto.jpg');
    if(!target)throw Error('N\u00e3o foi poss\u00edvel autorizar o download.');
    const link=document.createElement('a');link.href=target;link.download=photo.nome_original||'grandfocus-foto.jpg';
    link.target='_blank';link.rel='noopener';document.body.append(link);link.click();link.remove();
  }
  async function downloadZip(photos,title) {
    if(!photos.length)throw Error('Nenhuma imagem dispon\u00edvel para baixar.');
    if(photos.length>30)throw Error('Para proteger o celular, o ZIP est\u00e1 limitado a 30 imagens. Use os downloads individuais.');
    if(!window.JSZip)throw Error('Biblioteca de ZIP indispon\u00edvel. Baixe as fotos individualmente.');
    notice('Preparando o arquivo ZIP das fotografias...');
    const zip=new window.JSZip();let i=0,totalBytes=0;
    // Sequential downloads avoid flooding the browser with full-size images.
    for(const photo of photos){
      const link=await signedUrl(photo.storage_path,photo.nome_original||'foto.jpg');
      if(!link)throw Error('Uma das fotografias n\u00e3o est\u00e1 autorizada.');
      const response=await fetch(link);
      if(!response.ok)throw Error('Falha ao transferir uma fotografia.');
      const blob=await response.blob();
      if(blob.size>50*1024*1024)throw Error('Arquivo individual muito grande para o ZIP no navegador.');
      totalBytes+=blob.size;
      if(totalBytes>200*1024*1024)throw Error('O conjunto ultrapassa 200 MB. Baixe individualmente para evitar travamentos no celular.');
      zip.file(String(++i).padStart(2,'0')+'-'+(photo.nome_original||'foto.jpg'),blob);
    }
    const zipped=await zip.generateAsync({type:'blob',compression:'STORE'});
    const a=document.createElement('a');a.href=URL.createObjectURL(zipped);a.download=title.replace(/[^a-z0-9_-]+/gi,'-')+'.zip';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);notice('ZIP preparado.','success');
  }

  async function openProjectManager() {
    if(!effectiveAdmin())return;
    const options=state.schools.map(e=>`<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('');
    const projects=state.projects.map(p=>`<div class="list-item"><span><b>${esc(p.nome)}</b><br><small>${esc(state.schools.find(e=>e.id===p.escola_id)?.nome)} \u00b7 ${p.ativo?'Habilitado':'Desabilitado'}</small></span>${btn('Gerenciar','tiny','')}<input type="hidden" value="${esc(p.id)}"></div>`).join('');
    modal('Projetos e acessos',`<div class="form-stack">
      <section class="mini-section"><h3>Novo projeto</h3><div class="two-cols">
        <label class="field">Nome<input id="new-project-name" maxlength="180" placeholder="Planejamento editorial"></label>
        <label class="field">Escola<select id="new-project-school">${options}</select></label></div>
        <label class="field">Descri\u00e7\u00e3o<textarea id="new-project-description"></textarea></label>
        <label class="field-check"><input id="new-project-active" type="checkbox"> Habilitar ap\u00f3s cadastrar clientes</label>
        <div class="action-row" style="margin-top:12px">${btn('Criar projeto','primary','create-project')}</div></section>
      <section class="mini-section"><h3>Projetos existentes</h3><div id="existing-projects">${projects||'<p class="hint">Nenhum projeto criado.</p>'}</div></section>
      </div>`,btn('Fechar','subtle','project-close'));
    $('project-close').onclick=closeModal;
    $('create-project').onclick=()=>run(async()=>{
      const nome=$('new-project-name').value.trim();if(nome.length<3)throw Error('Informe um nome de projeto.');
      const row={nome,descricao:$('new-project-description').value.trim()||null,escola_id:$('new-project-school').value,
        ativo:$('new-project-active').checked,criado_por:state.user.id};
      const resp=await state.db.from('gf_conteudo_projetos').insert(row).select('id').single();check(resp,'Criar projeto');
      state.projectId=resp.data.id;closeModal();await loadProjects();notice('Projeto criado. Configure os acessos dos clientes.','success');
    });
    const list=$('existing-projects');
    [...list.querySelectorAll('.list-item')].forEach(item=>{
      const id=item.querySelector('input').value;
      item.querySelector('button').onclick=()=>run(()=>manageProject(id));
    });
  }
  async function manageProject(id) {
    const project=state.projects.find(p=>p.id===id);if(!project)return;
    const res=await state.db.from('gf_conteudo_acessos').select('projeto_id,user_id,permitir_previa').eq('projeto_id',id);
    check(res,'Acessos');
    const accesses=res.data||[];
    const members=accesses.map(a=>{
      const person=state.persons.find(p=>p.user_id===a.user_id);
      return `<div class="list-item"><span><b>${esc(person?.nome||a.user_id)}</b><br><small>${person?.role||'usuario'} ${a.permitir_previa?'\u00b7 pr\u00e9via habilitada':''}</small></span>
        <span class="action-row">${btn(a.permitir_previa?'Retirar pr\u00e9via':'Permitir pr\u00e9via','tiny','')} ${btn('Revogar','danger tiny','')}</span>
        <input type="hidden" value="${esc(a.user_id)}"></div>`;
    }).join('')||'<p class="hint">Nenhum cliente vinculado.</p>';
    const eligible=state.persons.filter(p=>p.escola_id===project.escola_id && !accesses.some(a=>a.user_id===p.user_id));
    modal('Acessos: '+project.nome,`<div class="form-stack"><section class="mini-section">
        <h3>Configura\u00e7\u00f5es do projeto</h3>
        <label class="field">Nome<input id="manage-name" value="${esc(project.nome)}"></label>
        <label class="field">Descri\u00e7\u00e3o<textarea id="manage-desc">${esc(project.descricao||'')}</textarea></label>
        <label class="field-check"><input type="checkbox" id="manage-active" ${project.ativo?'checked':''}> Central habilitada para os clientes</label>
        <div class="action-row">${btn('Salvar configura\u00e7\u00f5es','primary','manage-save')}</div>
      </section><section class="mini-section"><h3>Clientes autorizados</h3><p class="hint">As permiss\u00f5es s\u00e3o individuais. Outros usu\u00e1rios da escola n\u00e3o ganham acesso automaticamente.</p><div id="members">${members}</div>
        <div class="two-cols" style="margin-top:15px"><label class="field">Adicionar pessoa
          <select id="manage-person">${eligible.map(p=>`<option value="${esc(p.user_id)}">${esc(p.nome)} (${p.role})</option>`).join('')}</select></label>
          <label class="field-check"><input id="manage-preview" type="checkbox"> Autorizar pr\u00e9via em produ\u00e7\u00e3o</label></div>
        <div class="action-row">${btn('Autorizar cliente','primary','manage-add')}</div>
      </section></div>`,btn('Voltar','subtle','manage-back'));
    $('manage-back').onclick=()=>run(openProjectManager);
    $('manage-save').onclick=()=>run(async()=>{
      const nome=$('manage-name').value.trim();if(nome.length<3)throw Error('Nome muito curto.');
      const r=await state.db.from('gf_conteudo_projetos').update({nome,descricao:$('manage-desc').value.trim()||null,ativo:$('manage-active').checked}).eq('id',id);
      check(r,'Atualizar projeto');await loadProjects();await manageProject(id);notice('Configura\u00e7\u00f5es salvas.','success');
    });
    $('manage-add').onclick=()=>run(async()=>{
      const user_id=$('manage-person')?.value;if(!user_id)throw Error('Escolha um cliente da escola.');
      const r=await state.db.from('gf_conteudo_acessos').insert({projeto_id:id,user_id,permitir_previa:$('manage-preview').checked});
      check(r,'Conceder acesso');await manageProject(id);notice('Acesso concedido.','success');
    });
    $('members').querySelectorAll('.list-item').forEach(item=>{
      const user_id=item.querySelector('input').value;
      const buttons=item.querySelectorAll('button');
      buttons[0].onclick=()=>run(async()=>{
        const old=accesses.find(a=>a.user_id===user_id);
        const r=await state.db.from('gf_conteudo_acessos').update({permitir_previa:!old.permitir_previa}).eq('projeto_id',id).eq('user_id',user_id);
        check(r);await manageProject(id);notice('Permiss\u00e3o atualizada.','success');
      });
      buttons[1].onclick=()=>run(async()=>{
        if(!confirm('Revogar o acesso deste cliente ao projeto? As publica\u00e7\u00f5es e fotografias n\u00e3o ser\u00e3o removidas.'))return;
        const r=await state.db.from('gf_conteudo_acessos').delete().eq('projeto_id',id).eq('user_id',user_id);
        check(r);await manageProject(id);notice('Acesso revogado.','success');
      });
    });
  }

  function field(name,value='',options={}) {
    const {type='text',label=name,choices=null,rows=3}=options;
    if(choices)return `<label class="field">${esc(label)}<select data-field="${esc(name)}">${choices.map(([v,l])=>`<option value="${esc(v)}"${String(value)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
    if(type==='textarea')return `<label class="field">${esc(label)}<textarea data-field="${esc(name)}" rows="${rows}">${esc(value)}</textarea></label>`;
    return `<label class="field">${esc(label)}<input data-field="${esc(name)}" type="${esc(type)}" value="${esc(value)}"></label>`;
  }
  function openEditor(pub) {
    if(!effectiveAdmin())return;
    if(!state.projects.length){notice('Crie um projeto em Projetos e acessos primeiro.','error');return;}
    const item=pub||{projeto_id:state.projectId,perfil_destino:'escola',formato:'carrossel',status:'rascunho',creditos:'Grand Focus Fotografia',colaboracao:false,mostrar_previa:false};
    const statusOptions=STATES.map(x=>[x,STATE_NAMES[x]]);
    const projectOptions=state.projects.map(x=>[x.id,x.nome]);
    const form=`<div class="form-stack">
      <div class="two-cols">${field('projeto_id',item.projeto_id,{label:'Projeto',choices:projectOptions})}${field('titulo',item.titulo,{label:'T\u00edtulo da publica\u00e7\u00e3o'})}</div>
      <div class="two-cols">${field('subtitulo',item.subtitulo,{label:'Subt\u00edtulo'})}${field('campanha',item.campanha,{label:'Projeto ou campanha'})}</div>
      ${field('descricao',item.descricao,{label:'Descri\u00e7\u00e3o',type:'textarea'})}
      ${field('objetivo',item.objetivo,{label:'Objetivo estrat\u00e9gico',type:'textarea'})}
      <div class="three-cols">${field('perfil_destino',item.perfil_destino,{label:'Perfil de destino',choices:Object.entries(TARGET_NAMES)})}
      ${field('formato',item.formato,{label:'Formato',choices:Object.entries(FORMAT_NAMES)})}
      ${field('status',item.status,{label:'Status',choices:statusOptions})}</div>
      ${field('legenda',item.legenda,{label:'Legenda sugerida',type:'textarea',rows:6})}
      ${field('hashtags',item.hashtags,{label:'Hashtags',type:'textarea',rows:2})}
      <div class="two-cols">${field('orientacao_imagens',item.orientacao_imagens,{label:'Sequ\u00eancia / uso das fotos',type:'textarea'})}
      ${field('orientacao_capa',item.orientacao_capa,{label:'Orienta\u00e7\u00e3o sobre a capa',type:'textarea'})}</div>
      <div class="two-cols">${field('colaboradores',item.colaboradores,{label:'Perfis colaboradores'})}${field('creditos',item.creditos,{label:'Cr\u00e9ditos fotogr\u00e1ficos'})}</div>
      <div class="three-cols">${field('data_sugerida',item.data_sugerida,{label:'Data sugerida',type:'date'})}
      ${field('ordem',item.ordem??100,{label:'Ordem de exibi\u00e7\u00e3o',type:'number'})}
      <div style="display:flex;flex-direction:column;gap:12px;justify-content:center"><label class="field-check"><input data-field="colaboracao" type="checkbox" ${item.colaboracao?'checked':''}> Colabora\u00e7\u00e3o</label>
      <label class="field-check"><input data-field="mostrar_previa" type="checkbox" ${item.mostrar_previa?'checked':''}> Liberar pr\u00e9via</label></div></div>
      <p class="hint">Um status Dispon\u00edvel requer legenda e fotografias vinculadas. Rascunhos e arquivos nunca s\u00e3o exibidos ao cliente.</p></div>`;
    modal(pub?'Editar publica\u00e7\u00e3o':'Criar publica\u00e7\u00e3o',form,
      btn('Cancelar','subtle','edit-cancel')+(pub?btn('Duplicar','subtle','edit-clone'):'')+btn('Salvar','primary','edit-save'));
    $('edit-cancel').onclick=closeModal;
    if(pub)$('edit-clone').onclick=()=>run(()=>clonePublication(pub));
    $('edit-save').onclick=()=>run(()=>savePublication(pub));
  }
  function editorValues() {
    const values={};
    $('dialog-body').querySelectorAll('[data-field]').forEach(input=>{
      const field=input.dataset.field;
      values[field]=input.type==='checkbox'?input.checked:input.value.trim()||null;
    });
    values.ordem=Number(values.ordem)||100;
    values.colaboracao=Boolean(values.colaboracao);
    values.mostrar_previa=Boolean(values.mostrar_previa);
    values.creditos=values.creditos||'Grand Focus Fotografia';
    return values;
  }
  async function savePublication(pub) {
    const values=editorValues();
    if(pub)values.projeto_id=pub.projeto_id; // avoid moving linked media across schools
    if(!values.projeto_id)throw Error('Escolha o projeto.');
    if(!values.titulo||values.titulo.length<2)throw Error('Informe um t\u00edtulo.');
    if(['disponivel','publicado'].includes(values.status)) {
      if(!values.legenda)throw Error('Preencha a legenda antes de disponibilizar.');
      if(pub && !(state.links.get(pub.id)||[]).length)throw Error('Vincule fotografias antes de disponibilizar.');
      if(!pub)throw Error('Primeiro salve o rascunho e vincule as fotografias.');
    }
    if(['disponivel','publicado'].includes(values.status)&&(!pub||!pub.disponibilizado_em))values.disponibilizado_em=new Date().toISOString();
    if(values.status!=='em_producao')values.mostrar_previa=false;
    let r;
    if(pub)r=await state.db.from('gf_conteudo_publicacoes').update(values).eq('id',pub.id).select('id').single();
    else r=await state.db.from('gf_conteudo_publicacoes').insert(values).select('id').single();
    check(r,'Salvar publica\u00e7\u00e3o');
    state.projectId=values.projeto_id;
    closeModal();renderProjectsSelect();await loadPublications();
    notice('Publica\u00e7\u00e3o salva.','success');
    if(!pub)await openPicker(state.pub.find(x=>x.id===r.data.id));else await openPublication(pub.id);
  }
  async function clonePublication(pub) {
    const src={...pub};
    for(const key of ['id','criado_em','atualizado_em','disponibilizado_em','capa_foto_id'])delete src[key];
    src.titulo=src.titulo+' (C\u00f3pia)';src.status='rascunho';src.mostrar_previa=false;
    const r=await state.db.from('gf_conteudo_publicacoes').insert(src).select('id').single();check(r,'Duplicar publica\u00e7\u00e3o');
    const links=state.links.get(pub.id)||[];
    if(links.length){
      const items=links.map(x=>({publicacao_id:r.data.id,foto_id:x.foto_id,ordem:x.ordem}));
      for(const batch of chunk(items,80)){const up=await state.db.from('gf_conteudo_fotos').insert(batch);check(up,'Duplicar refer\u00eancias de fotos');}
      if(pub.capa_foto_id){const up=await state.db.from('gf_conteudo_publicacoes').update({capa_foto_id:pub.capa_foto_id}).eq('id',r.data.id);check(up);}
    }
    closeModal();await loadPublications();notice('C\u00f3pia criada como rascunho.','success');
  }

async function openPicker(pub){
  if(!effectiveAdmin()||!pub)return;
  const project=state.projects.find(p=>p.id===pub.projeto_id);if(!project)throw Error('Projeto indisponível.');
  const events=await state.db.from('eventos').select('id,nome,escola_id').eq('escola_id',project.escola_id).order('nome');check(events,'Eventos da escola');
  const selected=new Set((state.links.get(pub.id)||[]).map(x=>x.foto_id));
  state.picker={pub,project,events:events.data||[],eventId:events.data?.[0]?.id||null,folder:'',query:'',page:0,total:0,selected,cover:pub.capa_foto_id,photos:[],cache:new Map(),selectedPage:0,seq:0,selectedSeq:0,busy:false};
  modal('Fotografias: '+pub.titulo,`<div class="form-stack">
  <section class="mini-section"><h3>Sequência selecionada</h3><p class="hint">Arraste as fotos para reorganizar ou use as setas. Definir a capa coloca a foto na primeira posição. Os arquivos originais não são alterados.</p>
  <p class="picker-notice"><b id="picker-count">${selected.size}</b> fotos selecionadas · <span id="picker-cover">${pub.capa_foto_id?'capa definida':'sem capa definida'}</span></p><div id="selected-strip" class="selected-strip"></div><div id="selected-pages" class="toolbar"></div></section>
  <section class="mini-section"><h3>Acervo da escola</h3><div class="picker-toolbar"><select id="picker-event" aria-label="Álbum">${state.picker.events.map(e=>`<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('')}</select><select id="picker-folder" aria-label="Pasta"><option value="">Todas as pastas</option></select>${btn('Selecionar pasta inteira','subtle','picker-all')}</div>
  <div class="picker-search"><input id="picker-search" type="search" placeholder="Buscar por nome do arquivo" aria-label="Buscar fotografia">${btn('Buscar','subtle','picker-find')}</div>
  <p class="hint">Clique nas miniaturas para selecionar. Use Ampliar para conferir ou Capa para definir a primeira imagem.</p><div class="photo-grid" id="picker-grid"></div><div class="toolbar" id="picker-page"></div></section></div>`,btn('Cancelar','subtle','picker-cancel')+btn('Salvar vínculos','primary','picker-save'));
  $('picker-event').onchange=()=>run(async()=>{state.picker.eventId=$('picker-event').value;state.picker.page=0;state.picker.query='';$('picker-search').value='';await loadPickerFolders();await loadPickerPage();});
  $('picker-folder').onchange=()=>run(async()=>{state.picker.folder=$('picker-folder').value;state.picker.page=0;await loadPickerPage();});
  const find=()=>run(async()=>{state.picker.query=$('picker-search').value.trim();state.picker.page=0;await loadPickerPage();});
  $('picker-find').onclick=find;$('picker-search').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find();}};
  $('picker-all').onclick=()=>run(selectEntireFolder);$('picker-cancel').onclick=()=>run(()=>openPublication(pub.id));$('picker-save').onclick=()=>run(savePhotoLinks);
  await loadPickerFolders();await loadPickerPage();
}
  async function loadPickerFolders(){
  const s=state.picker;if(!s?.eventId)return;
  const r=await state.db.from('evento_subpastas').select('nome').eq('evento_id',s.eventId).order('nome');
  if(state.picker!==s||!$('picker-folder'))return;
  const names=r.error?[]:[...new Set((r.data||[]).map(x=>x.nome).filter(Boolean))];$('picker-folder').innerHTML='<option value="">Todas as pastas</option>'+names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');s.folder='';
}
  function buildPhotoQuery(s){
  let q=state.db.from('fotos').select('id,storage_path,thumb_path,subpasta,nome_original',{count:'exact'}).eq('evento_id',s.eventId);
  if(s.folder)q=q.eq('subpasta',s.folder);
  if(s.query)q=q.ilike('nome_original','%'+s.query.replace(/[\\%_]/g,'\\$&')+'%');
  return q.order('id',{ascending:true});
}
  async function loadPickerPage(){
  const s=state.picker;if(!s||!$('picker-grid'))return;
  const seq=++s.seq;
  if(!s.eventId){$('picker-grid').innerHTML='<p class="hint">Nenhum álbum dessa escola.</p>';refreshPickerItems();return;}
  $('picker-grid').innerHTML='<p class="hint">Carregando fotografias...</p>';
  const response=await buildPhotoQuery(s).range(s.page*PAGE_SIZE,(s.page+1)*PAGE_SIZE-1);check(response,'Fotografias do álbum');
  if(state.picker!==s||seq!==s.seq||!$('picker-grid'))return;
  s.photos=response.data||[];s.total=response.count??s.photos.length;
  s.photos.forEach(f=>s.cache.set(f.id,f));
  $('picker-grid').innerHTML=s.photos.map(f=>`<div><button type="button" class="photo-option" data-pick="${esc(f.id)}"><img data-photo-path="${esc(f.thumb_path||f.storage_path)}" loading="lazy" alt="Miniatura ${esc(f.nome_original||f.id)}"><span></span></button><div class="picker-tools"><button type="button" class="btn tiny" data-enlarge="${esc(f.id)}">Ampliar</button><button type="button" class="btn tiny" data-cover="${esc(f.id)}">Capa</button></div></div>`).join('')||'<p class="hint">Nenhuma fotografia encontrada.</p>';
  $('picker-grid').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{const id=b.dataset.pick;if(s.selected.has(id)){s.selected.delete(id);if(s.cover===id)s.cover=null;}else{if(s.selected.size>=10000){notice('Limite de 10 mil imagens atingido.','error');return;}s.selected.add(id);}refreshPickerItems();});
  $('picker-grid').querySelectorAll('[data-cover]').forEach(b=>b.onclick=()=>setPickerCover(b.dataset.cover));
  $('picker-grid').querySelectorAll('[data-enlarge]').forEach(b=>b.onclick=()=>showLightbox(s.photos,s.photos.findIndex(f=>f.id===b.dataset.enlarge),true,s.cover));
  $('picker-page').innerHTML=`<span class="hint">${s.total?s.page*PAGE_SIZE+1:0}–${Math.min(s.total,(s.page+1)*PAGE_SIZE)} de ${s.total}</span>${btn('Anterior','subtle','picker-prev')}${btn('Próximas fotos','subtle','picker-next')}`;
  $('picker-prev').disabled=s.page===0;$('picker-next').disabled=(s.page+1)*PAGE_SIZE>=s.total;
  $('picker-prev').onclick=()=>run(async()=>{s.page--;await loadPickerPage();});$('picker-next').onclick=()=>run(async()=>{s.page++;await loadPickerPage();});
  refreshPickerItems();hydrateImages($('picker-grid'));
}
  function setPickerCover(id){
  const s=state.picker;if(!s)return;if(!s.selected.has(id)&&s.selected.size>=10000){notice('Limite de 10 mil imagens atingido.','error');return;}
  s.cover=id;s.selected=new Set([id,...[...s.selected].filter(x=>x!==id)]);s.selectedPage=0;refreshPickerItems();
}
  function shiftSelected(id,delta){
  const s=state.picker,ids=[...s.selected],index=ids.indexOf(id),next=index+delta;
  if(index<0||next<0||next>=ids.length)return;[ids[index],ids[next]]=[ids[next],ids[index]];s.selected=new Set(ids);refreshPickerItems();
}
  function reorderSelected(from,to){
  const s=state.picker,ids=[...s.selected],a=ids.indexOf(from),b=ids.indexOf(to);if(a<0||b<0||a===b)return;
  ids.splice(a,1);ids.splice(b,0,from);s.selected=new Set(ids);refreshPickerItems();
}
  function updatePickerCount(){
  const s=state.picker;if(!s||!$('picker-count'))return;$('picker-count').textContent=s.selected.size;$('picker-cover').textContent=s.cover?'capa definida':'sem capa definida';
}
  function refreshPickerItems(){
  const s=state.picker;if(!s||!$('picker-grid'))return;
  updatePickerCount();
  $('picker-grid').querySelectorAll('[data-pick]').forEach(b=>{const selected=s.selected.has(b.dataset.pick);b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected));b.querySelector('span').textContent=(selected?'Selecionada · ':'Selecionar · ')+(s.cache.get(b.dataset.pick)?.nome_original||'Foto');});
  $('picker-grid').querySelectorAll('[data-cover]').forEach(b=>b.textContent=b.dataset.cover===s.cover?'Capa atual':'Capa');
  void run(renderSelectedStrip);
}
  async function renderSelectedStrip(){
  const s=state.picker,root=$('selected-strip');if(!s||!root)return;
  const seq=++s.selectedSeq,all=[...s.selected],size=24;
  s.selectedPage=Math.min(s.selectedPage,Math.max(0,Math.ceil(all.length/size)-1));
  const start=s.selectedPage*size,ids=all.slice(start,start+size),missing=ids.filter(id=>!s.cache.has(id));
  if(missing.length){const photos=await visiblePhotos(missing);photos.forEach(p=>s.cache.set(p.id,p));}
  if(state.picker!==s||seq!==s.selectedSeq||!$('selected-strip'))return;
  root.innerHTML=ids.length?ids.map((id,i)=>{const p=s.cache.get(id);return `<div class="selected-thumb" draggable="true" data-selected="${esc(id)}"><button class="photo-open" data-selected-preview="${esc(id)}" aria-label="Ampliar foto ${start+i+1}">${p?`<img data-photo-path="${esc(p.thumb_path||p.storage_path)}" alt="Foto ${start+i+1}">`:'Foto indisponível'}</button><div class="thumb-caption"><strong>${start+i+1}${id===s.cover?' · Capa':''}</strong><button data-remove="${esc(id)}" aria-label="Remover vínculo">×</button></div><div class="thumb-tools"><button data-shift="-1" ${start+i===0?'disabled':''} aria-label="Mover antes">←</button><button data-shift="1" ${start+i===all.length-1?'disabled':''} aria-label="Mover depois">→</button><button data-set-cover="${esc(id)}" class="${id===s.cover?'thumb-cover':''}">Capa</button></div></div>`;}).join(''):'<p class="hint">Selecione fotografias no acervo abaixo para montar seu carrossel.</p>';
  root.querySelectorAll('[data-selected]').forEach(el=>{
    const id=el.dataset.selected;
    el.ondragstart=e=>{e.dataTransfer.setData('text/plain',id);el.classList.add('dragging');};el.ondragend=()=>el.classList.remove('dragging');
    el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();reorderSelected(e.dataTransfer.getData('text/plain'),id);};
    el.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>shiftSelected(id,Number(b.dataset.shift)));
    el.querySelector('[data-remove]').onclick=()=>{s.selected.delete(id);if(s.cover===id)s.cover=null;refreshPickerItems();};
    el.querySelector('[data-set-cover]').onclick=()=>setPickerCover(id);
    el.querySelector('[data-selected-preview]').onclick=()=>{const available=ids.map(id=>s.cache.get(id)).filter(Boolean);const i=available.findIndex(p=>p.id===id);if(i>=0)showLightbox(available,i,true,s.cover);};
  });
  $('selected-pages').innerHTML=all.length>size?`${btn('‹ Seleção anterior','subtle','sel-prev')}<span class="hint">${start+1}–${Math.min(start+size,all.length)} de ${all.length}</span>${btn('Próxima seleção ›','subtle','sel-next')}`:'';
  if($('sel-prev')){$('sel-prev').disabled=start===0;$('sel-next').disabled=start+size>=all.length;$('sel-prev').onclick=()=>{s.selectedPage--;void run(renderSelectedStrip);};$('sel-next').onclick=()=>{s.selectedPage++;void run(renderSelectedStrip);};}
  hydrateImages(root);
}
  async function selectEntireFolder(){
  const s=state.picker;if(!s?.eventId)throw Error('Escolha um álbum primeiro.');
  if(!confirm(s.folder?'Selecionar todas as fotos desta pasta, ignorando a busca?':'Selecionar todas as fotos deste álbum, ignorando a busca?'))return;
  $('picker-all').disabled=true;
  try{
    let ids=[];for(let page=0;page<100;page++){let q=state.db.from('fotos').select('id').eq('evento_id',s.eventId);if(s.folder)q=q.eq('subpasta',s.folder);const r=await q.order('id').range(page*200,(page+1)*200-1);check(r,'Selecionar pasta');const one=r.data||[];ids.push(...one.map(x=>x.id));if(one.length<200)break;if(page===99)throw Error('Esta pasta excede o limite de 20 mil fotos; divida a seleção.');}
    if(state.picker!==s||!$('picker-grid'))return;
    if(new Set([...s.selected,...ids]).size>10000)throw Error('Esta seleção excede o limite de 10 mil fotos por publicação.');
    ids.forEach(id=>s.selected.add(id));refreshPickerItems();notice(ids.length+' fotografias adicionadas à seleção.','success');
  }finally{if($('picker-all'))$('picker-all').disabled=false;}
}
  async function savePhotoLinks(){
  const s=state.picker;if(!effectiveAdmin()||!s||s.busy)return;
  if(isAvailable(s.pub)&&!s.selected.size)throw Error('Uma publicação disponível precisa ter pelo menos uma foto. Altere o status antes de remover todas.');
  s.busy=true;$('picker-save').disabled=true;
  try{
    const newIds=[...s.selected],cover=s.cover&&s.selected.has(s.cover)?s.cover:newIds[0]||null;
    const r=await state.db.rpc('gf_conteudo_salvar_fotos',{p_publicacao:s.pub.id,p_fotos:newIds,p_capa:cover});check(r,'Salvar fotografias e capa');
    closeModal();await loadPublications();notice('Vínculos e capa salvos. Nenhuma fotografia original foi modificada.','success');await openPublication(s.pub.id);
  }finally{s.busy=false;if($('picker-save'))$('picker-save').disabled=false;}
}
  document.addEventListener('keydown',e=>{if(state.lightbox){if(e.key==='Escape')closeLightbox();else if(e.key==='ArrowLeft')moveLightbox(-1);else if(e.key==='ArrowRight')moveLightbox(1);return;}if(e.key==='Escape'&&!$('dialog').hidden)closeModal();});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
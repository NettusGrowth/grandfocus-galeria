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
    picker: null, filters: {target:'',status:'',search:''}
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
  function closeModal(){ $('dialog').hidden=true; $('dialog-body').innerHTML=''; $('dialog-footer').innerHTML=''; }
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
        await loadPublications();
      });
      $('filter-destination').onchange=()=>{state.filters.target=$('filter-destination').value;renderCards();};
      $('filter-status').onchange=()=>{state.filters.status=$('filter-status').value;renderCards();};
      $('filter-search').oninput=()=>{state.filters.search=$('filter-search').value.trim().toLocaleLowerCase('pt-BR');renderCards();};
      if(state.isAdmin) {
        $('admin-tools').hidden=false;
        $('admin-create').onclick=()=>openEditor(null);
        $('admin-project').onclick=()=>run(openProjectManager);
        $('admin-preview').onclick=()=>{
          state.preview=!state.preview;state.filters.status='';$('filter-status').value='';
          $('admin-preview').textContent=state.preview?'Voltar à visão administrativa':'Prévia visual do cliente';
          renderOverview();renderCards();
        };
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
        state.db.from('perfis').select('user_id,nome,role,escola_id').in('role',['proprietario','diretor','professor','responsavel']).order('nome')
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
    if(state.isAdmin) {
      $('filter-status').innerHTML='<option value="">Todos os status</option>'+STATES.map(s=>`<option value="${s}">${STATE_NAMES[s]}</option>`).join('');
    } else {
      $('filter-status').innerHTML='<option value="">Todos os status</option>'+['em_producao','disponivel','publicado'].map(s=>`<option value="${s}">${STATE_NAMES[s]}</option>`).join('');
    }
    $('filter-status').value=state.filters.status||'';
  }
  async function loadPublications() {
    state.pub=[];state.links.clear();state.covers.clear();
    if(!state.projectId) {renderOverview();renderCards();return;}
    state.pub=await pages(()=>state.db.from('gf_conteudo_publicacoes')
      .select('*').eq('projeto_id',state.projectId).order('ordem',{ascending:true}).order('criado_em',{ascending:false}));
    const ids=state.pub.map(p=>p.id);
    for(const batch of chunk(ids,70)){
      const r=await state.db.from('gf_conteudo_fotos').select('publicacao_id,foto_id,ordem').in('publicacao_id',batch).order('ordem');
      check(r,'Fotografias vinculadas');
      for(const link of r.data||[]){
        const list=state.links.get(link.publicacao_id)||[];list.push(link);state.links.set(link.publicacao_id,list);
      }
    }
    const coverIds=[...new Set(state.pub.map(p=>p.capa_foto_id||(state.links.get(p.id)||[])[0]?.foto_id).filter(Boolean))];
    const photos=await visiblePhotos(coverIds);
    state.covers=new Map(photos.map(f=>[f.id,f]));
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
  function renderOverview() {
    const p=state.projects.find(p=>p.id===state.projectId);
    const arr=state.pub.filter(x=>state.isAdmin&&!state.preview?true:canClientRead(x));
    const available=arr.filter(isAvailable).length;
    const inProgress=arr.filter(x=>x.status==='em_producao').length;
    const recent=arr.filter(x=>x.disponibilizado_em&&Date.now()-new Date(x.disponibilizado_em).getTime()<7*86400000).length;
    $('overview').innerHTML=`
      <div class="welcome"><small>${state.isAdmin&&!state.preview?'PLANEJAMENTO EDITORIAL':'SEU ESPA\u00c7O CRIATIVO'}</small>
        <h2>${esc(p?.nome||'Conte\u00fado sob medida')}</h2>
        <p>${esc(p?.descricao||'Conteudos selecionados especialmente para voce e sua escola.')}</p></div>
      <div class="metric"><strong>${available}</strong><span>Dispon\u00edveis</span></div>
      <div class="metric"><strong>${inProgress}</strong><span>Em produ\u00e7\u00e3o</span></div>
      <div class="metric"><strong>${recent}</strong><span>Novidades da semana</span></div>`;
  }
  function cardsVisible() {
    let list=state.pub;
    if(state.isAdmin&&state.preview)list=list.filter(p=>isAvailable(p));
    if(state.filters.target)list=list.filter(p=>p.perfil_destino===state.filters.target);
    if(state.filters.status)list=list.filter(p=>p.status===state.filters.status);
    if(state.filters.search)list=list.filter(p=>[p.titulo,p.campanha,p.descricao,p.objetivo].some(x=>String(x||'').toLocaleLowerCase('pt-BR').includes(state.filters.search)));
    return list;
  }
  function renderCards() {
    const items=cardsVisible();
    if(!state.projects.length){
      $('cards').innerHTML='<div class="view-empty"><h3>Nenhum projeto dispon\u00edvel</h3><p>A central aparecer\u00e1 aqui assim que houver um projeto habilitado para sua conta.</p></div>';return;
    }
    if(!items.length){
      $('cards').innerHTML='<div class="view-empty"><h3>Novos conte\u00fados em prepara\u00e7\u00e3o</h3><p>Quando a Grand Focus liberar sugest\u00f5es de publica\u00e7\u00e3o, elas aparecer\u00e3o aqui.</p></div>';return;
    }
    $('cards').innerHTML=items.map(p=>{
      const links=state.links.get(p.id)||[];
      const cover=state.covers.get(p.capa_foto_id||links[0]?.foto_id);
      const path=cover?.thumb_path||cover?.storage_path;
      return `<article class="content-card" data-pub-id="${esc(p.id)}" tabindex="0" role="button" aria-label="Abrir ${esc(p.titulo)}">
          <div class="card-photo">${path?`<img data-photo-path="${esc(path)}" alt="Capa de ${esc(p.titulo)}" loading="lazy">`:'<span class="placeholder-photo">Grand Focus</span>'}
            <span class="card-tag">${esc(FORMAT_NAMES[p.formato]||p.formato)}</span></div>
          <div class="card-body"><small style="color:var(--gold)">${esc(p.campanha||TARGET_NAMES[p.perfil_destino])}</small>
            <h3>${esc(p.titulo)}</h3><p>${esc(p.objetivo||p.descricao||'Conteudo especial preparado pela Grand Focus.')}</p>
            <div class="card-meta"><span class="pill ${isAvailable(p)?'available':p.status==='rascunho'?'draft':'work'}">${esc(STATE_NAMES[p.status]||p.status)}</span>
            <span class="pill">${links.length} foto${links.length===1?'':'s'}</span>${p.data_sugerida?`<span class="pill">${dateBR(p.data_sugerida)}</span>`:''}</div>
          </div></article>`;
    }).join('');
    $('cards').querySelectorAll('[data-pub-id]').forEach(el=>{
      const open=()=>run(()=>openPublication(el.dataset.pubId));
      el.addEventListener('click',open);
      el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    });
    hydrateImages($('cards'));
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
  async function openPublication(id) {
    const pub=state.pub.find(p=>p.id===id);if(!pub)throw Error('Conte\u00fado n\u00e3o encontrado.');
    const links=(state.links.get(id)||[]).slice().sort((a,b)=>a.ordem-b.ordem);
    const photos=await visiblePhotos(links.map(x=>x.foto_id));
    const map=new Map(photos.map(p=>[p.id,p]));
    const ordered=links.map(l=>map.get(l.foto_id)).filter(Boolean);
    const isPreview=!isAvailable(pub);
    const content=`<div class="detail-grid"><div>
        <div class="detail-block"><small>OBJETIVO ESTRAT\u00c9GICO</small><h3>${esc(pub.titulo)}</h3><p class="prose">${esc(pub.objetivo||pub.descricao||'')}</p></div>
        <div class="detail-block"><small>ORIENTA\u00c7\u00d5ES</small><p class="prose">${esc('Perfil: '+(TARGET_NAMES[pub.perfil_destino]||pub.perfil_destino))}${pub.data_sugerida?'\nData sugerida: '+dateBR(pub.data_sugerida):''}${pub.colaboracao?'\nPublica\u00e7\u00e3o em colabora\u00e7\u00e3o':''}${pub.colaboradores?'\nColaboradores: '+esc(pub.colaboradores):''}</p>
        ${pub.orientacao_imagens?`<p class="prose">${esc(pub.orientacao_imagens)}</p>`:''}
        ${pub.orientacao_capa?`<p class="prose">${esc(pub.orientacao_capa)}</p>`:''}</div>
        <div class="detail-block"><small>LEGENDA PRONTA</small><div class="copy-box" id="caption-text">${esc([pub.legenda,pub.hashtags,pub.creditos?'Fotos: '+pub.creditos:''].filter(Boolean).join('\n\n'))}</div></div>
        <div class="toolbar">${btn('Copiar legenda','primary','copy-caption')}${state.isAdmin?btn('Editar publica\u00e7\u00e3o','subtle','detail-edit'):''}</div>
        ${isPreview?'<p class="hint">Pr\u00e9via de produ\u00e7\u00e3o. Downloads ficam dispon\u00edveis ap\u00f3s libera\u00e7\u00e3o.</p>':''}
        </div><div>
          <div class="detail-block"><small>FOTOGRAFIAS SELECIONADAS</small><h3>${ordered.length} imagem${ordered.length===1?'':'s'}</h3></div>
          <div id="detail-photo-viewer" class="photo-viewer"></div>
          <div class="toolbar" style="margin-top:18px" id="detail-more"></div>
        </div></div>`;
    modal(pub.titulo,content,btn('Fechar','subtle','detail-close')+(state.isAdmin?btn('Vincular fotos','primary','detail-pick'):isAvailable(pub)?btn('Baixar fotos em ZIP (at\u00e9 30)','primary','detail-zip'):''));
    $('detail-close').onclick=closeModal;
    $('copy-caption').onclick=()=>run(async()=>{
      const full=[pub.legenda,pub.hashtags,pub.creditos?'Fotos: '+pub.creditos:''].filter(Boolean).join('\n\n');
      if(!full.trim())throw Error('A legenda ainda n\u00e3o foi preenchida.');
      await navigator.clipboard.writeText(full);notice('Legenda copiada!','success');
    });
    if(state.isAdmin){
      $('detail-edit').onclick=()=>openEditor(pub);
      $('detail-pick').onclick=()=>run(()=>openPicker(pub));
    } else if(isAvailable(pub)) $('detail-zip').onclick=()=>run(()=>downloadZip(ordered,pub.titulo));
    let offset=0;
    const addMore=()=>{
      const part=ordered.slice(offset,offset+24);offset+=part.length;
      const wrap=$('detail-photo-viewer');
      wrap.insertAdjacentHTML('beforeend',part.map((f,i)=>`<figure><img data-photo-path="${esc(f.thumb_path||f.storage_path)}" alt="Fotografia ${offset-part.length+i+1}" loading="lazy">
        <figcaption><span>${offset-part.length+i+1} / ${ordered.length}</span>${isAvailable(pub)?`<button type="button" class="btn tiny" data-download="${esc(f.id)}">Baixar</button>`:''}</figcaption></figure>`).join(''));
      hydrateImages(wrap);
      wrap.querySelectorAll('[data-download]').forEach(button=>{if(button.dataset.bound)return;button.dataset.bound='1';
        button.onclick=()=>run(()=>downloadSingle(map.get(button.dataset.download)));
      });
      const more=$('detail-more');
      more.innerHTML=offset<ordered.length?btn(`Mostrar mais ${Math.min(24,ordered.length-offset)} fotos`,'subtle','load-more'):'';
      if($('load-more'))$('load-more').onclick=addMore;
    };
    if(ordered.length)addMore();
    else $('detail-photo-viewer').innerHTML='<p class="hint">Nenhuma fotografia vinculada ou autorizada para este acesso.</p>';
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
    if(!state.isAdmin)return;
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
    if(!state.isAdmin)return;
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
    if(values.status==='disponivel'&&(!pub||!pub.disponibilizado_em))values.disponibilizado_em=new Date().toISOString();
    if(values.status!=='em_producao')values.mostrar_previa=false;
    let r;
    if(pub)r=await state.db.from('gf_conteudo_publicacoes').update(values).eq('id',pub.id).select('id').single();
    else r=await state.db.from('gf_conteudo_publicacoes').insert(values).select('id').single();
    check(r,'Salvar publica\u00e7\u00e3o');
    state.projectId=values.projeto_id;
    closeModal();renderProjectsSelect();await loadPublications();
    notice('Publica\u00e7\u00e3o salva.','success');
    if(!pub)await openPicker(state.pub.find(x=>x.id===r.data.id));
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

  async function openPicker(pub) {
    if(!state.isAdmin||!pub)return;
    const project=state.projects.find(p=>p.id===pub.projeto_id);
    if(!project)throw Error('Projeto indispon\u00edvel.');
    const events=await state.db.from('eventos').select('id,nome,escola_id').eq('escola_id',project.escola_id).order('nome');
    check(events,'Eventos da escola');
    state.picker={pub,project,events:events.data||[],eventId:events.data?.[0]?.id||null,folder:'',page:0,total:0,selected:new Set((state.links.get(pub.id)||[]).map(x=>x.foto_id)),cover:pub.capa_foto_id,photos:[],busy:false};
    modal('Fotografias: '+pub.titulo,`<div class="form-stack"><p class="hint">Somente galerias da escola selecionada. Adicionar ou remover aqui modifica os v\u00ednculos da publica\u00e7\u00e3o, nunca os arquivos originais.</p>
      <div class="picker-toolbar"><select id="picker-event">${state.picker.events.map(e=>`<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('')}</select>
        <select id="picker-folder"><option value="">Todas as pastas</option></select>${btn('Selecionar pasta inteira','subtle','picker-all')}</div>
      <p class="picker-notice"><b id="picker-count">${state.picker.selected.size}</b> fotos selecionadas \u00b7 <span id="picker-cover">${state.picker.cover?'capa definida':'sem capa definida'}</span></p>
      <div class="photo-grid" id="picker-grid"></div><div class="toolbar" id="picker-page"></div>
      <p class="hint">Carregamento paginado em grupos de 48 miniaturas. Voc\u00ea pode selecionar uma pasta inteira sem baixar as fotos.</p></div>`,
      btn('Cancelar','subtle','picker-cancel')+btn('Salvar v\u00ednculos','primary','picker-save'));
    $('picker-event').onchange=()=>run(async()=>{state.picker.eventId=$('picker-event').value;state.picker.page=0;await loadPickerFolders();await loadPickerPage();});
    $('picker-folder').onchange=()=>run(async()=>{state.picker.folder=$('picker-folder').value;state.picker.page=0;await loadPickerPage();});
    $('picker-all').onclick=()=>run(selectEntireFolder);
    $('picker-cancel').onclick=()=>run(()=>openEditor(pub));
    $('picker-save').onclick=()=>run(savePhotoLinks);
    await loadPickerFolders();await loadPickerPage();
  }
  async function loadPickerFolders() {
    const s=state.picker;
    if(!s?.eventId)return;
    const r=await state.db.from('evento_subpastas').select('nome').eq('evento_id',s.eventId).order('nome');
    // Events without named folders are supported. A folderless event remains selectable.
    const names=r.error?[]:[...new Set((r.data||[]).map(x=>x.nome).filter(Boolean))];
    $('picker-folder').innerHTML='<option value="">Todas as pastas</option>'+names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
    s.folder='';
  }
  function buildPhotoQuery(s) {
    let q=state.db.from('fotos').select('id,storage_path,thumb_path,subpasta,nome_original',{count:'exact'}).eq('evento_id',s.eventId);
    if(s.folder)q=q.eq('subpasta',s.folder);
    return q.order('id',{ascending:true});
  }
  async function loadPickerPage() {
    const s=state.picker;if(!s||!$('picker-grid'))return;
    if(!s.eventId){$('picker-grid').innerHTML='<p class="hint">Nenhum \u00e1lbum dessa escola para selecionar.</p>';return;}
    const response=await buildPhotoQuery(s).range(s.page*PAGE_SIZE,(s.page+1)*PAGE_SIZE-1);
    check(response,'Fotografias do \u00e1lbum');
    s.photos=response.data||[];s.total=response.count??s.photos.length;
    $('picker-grid').innerHTML=s.photos.map(f=>`<div>
      <button type="button" class="photo-option${s.selected.has(f.id)?' on':''}" data-pick="${esc(f.id)}" aria-pressed="${s.selected.has(f.id)}">
        <img data-photo-path="${esc(f.thumb_path||f.storage_path)}" loading="lazy" alt="Miniatura ${esc(f.nome_original||f.id)}"><span>${s.selected.has(f.id)?'Selecionada':'Selecionar'} \u00b7 ${esc(f.nome_original||'Foto')}</span>
      </button><button type="button" class="btn tiny full" data-cover="${esc(f.id)}">${s.cover===f.id?'Capa atual':'Definir capa'}</button><div class="photo-shift" data-photo-order="${esc(f.id)}"></div></div>`).join('')||'<p class="hint">Nenhuma foto nessa pasta.</p>';
    $('picker-grid').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.pick;
      if(s.selected.has(id)) {s.selected.delete(id);if(s.cover===id)s.cover=null;}
      else s.selected.add(id);
      updatePickerCount();refreshPickerItems();
    });
    $('picker-grid').querySelectorAll('[data-cover]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.cover;s.selected.add(id);s.cover=id;
      updatePickerCount();refreshPickerItems();
    });
    $('picker-page').innerHTML=`<span class="hint">${s.total?s.page*PAGE_SIZE+1:0}-${Math.min(s.total,(s.page+1)*PAGE_SIZE)} de ${s.total}</span>
      ${btn('Anterior','subtle','picker-prev')}${btn('Pr\u00f3ximas fotos','subtle','picker-next')}`;
    $('picker-prev').disabled=s.page===0;
    $('picker-next').disabled=(s.page+1)*PAGE_SIZE>=s.total;
    $('picker-prev').onclick=()=>run(async()=>{s.page--;await loadPickerPage();});
    $('picker-next').onclick=()=>run(async()=>{s.page++;await loadPickerPage();});
    updatePickerCount();refreshPickerItems();hydrateImages($('picker-grid'));
  }
  function updatePickerCount() {
    if(!state.picker||!$('picker-count'))return;
    $('picker-count').textContent=state.picker.selected.size;
    $('picker-cover').textContent=state.picker.cover?'capa definida':'sem capa definida';
  }
  function refreshPickerItems(){
    if(!state.picker||!$('picker-grid'))return;
    $('picker-grid').querySelectorAll('[data-pick]').forEach(b=>{
      const selected=state.picker.selected.has(b.dataset.pick);
      b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected));
      b.querySelector('span').textContent=(selected?'Selecionada':'Selecionar')+' \u00b7 '+(state.picker.photos.find(f=>f.id===b.dataset.pick)?.nome_original||'Foto');
    });
    $('picker-grid').querySelectorAll('[data-cover]').forEach(b=>b.textContent=b.dataset.cover===state.picker.cover?'Capa atual':'Definir capa');
    const selected=[...state.picker.selected];
    $('picker-grid').querySelectorAll('[data-photo-order]').forEach(el=>{
      const photoId=el.dataset.photoOrder;
      const index=selected.indexOf(photoId);
      if(index<0) {el.replaceChildren();return;}
      el.innerHTML=`<span>Ordem ${index+1}/${selected.length}</span><button type="button" title="Mover antes" data-shift="-1" ${index===0?'disabled':''}>&uarr;</button><button type="button" title="Mover depois" data-shift="1" ${index===selected.length-1?'disabled':''}>&darr;</button>`;
      el.querySelectorAll('[data-shift]').forEach(button=>button.onclick=()=>{
        const delta=Number(button.dataset.shift), next=index+delta;
        if(next<0||next>=selected.length)return;
        [selected[index],selected[next]]=[selected[next],selected[index]];
        state.picker.selected=new Set(selected);
        refreshPickerItems();
      });
    });
  }
  async function selectEntireFolder() {
    const s=state.picker;
    if(!s?.eventId)throw Error('Escolha um \u00e1lbum primeiro.');
    if(!confirm(s.folder?'Selecionar todas as fotos desta pasta?':'Selecionar todas as fotos deste \u00e1lbum?'))return;
    $('picker-all').disabled=true;
    try{
      let ids=[];
      for(let page=0;page<100;page++){
        let q=state.db.from('fotos').select('id').eq('evento_id',s.eventId);
        if(s.folder)q=q.eq('subpasta',s.folder);
        const r=await q.order('id').range(page*200,(page+1)*200-1);
        check(r,'Selecionar pasta');const one=r.data||[];ids.push(...one.map(x=>x.id));
        if(one.length<200)break;
        if(page===99)throw Error('Esta pasta excede o limite de 20 mil fotos; divida a selecao.');
      }
      if(new Set([...s.selected,...ids]).size>10000)throw Error('Esta selecao excede o limite seguro de 10 mil fotografias por publicacao. Divida o material.');
      ids.forEach(id=>s.selected.add(id));
      updatePickerCount();refreshPickerItems();notice(ids.length+' fotografias adicionadas \u00e0 sele\u00e7\u00e3o.','success');
    }finally{$('picker-all').disabled=false;}
  }
  async function savePhotoLinks() {
    const s=state.picker;if(!s||s.busy)return;
    s.busy=true;$('picker-save').disabled=true;
    try{
      const newIds=[...s.selected];
      const cover=s.cover&&s.selected.has(s.cover)?s.cover:newIds[0]||null;
      const r=await state.db.rpc('gf_conteudo_salvar_fotos',{
        p_publicacao:s.pub.id,p_fotos:newIds,p_capa:cover
      });
      check(r,'Salvar fotografias e capa');
      closeModal();await loadPublications();notice('V\u00ednculos e capa salvos. Nenhuma fotografia original foi modificada.','success');
    }finally{s.busy=false;if($('picker-save'))$('picker-save').disabled=false;}
  }

  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').hidden)closeModal();});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
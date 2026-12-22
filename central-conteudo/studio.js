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
    covers: new Map(), signed: new Map(), projectId: null, picker:null, lightbox:null, loadSeq:0, showHidden:false, backAction:null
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
function scrollTop(){
  if(window.parent!==window)window.parent.postMessage({type:'gf-studio-scroll'},location.origin);
  else window.scrollTo(0,0);
}
  function modal(title,body,footer='',back=null){
  closeLightbox();state.backAction=back;
  $('dialog-title').textContent=title;
  $('dialog-body').innerHTML=body;$('dialog-footer').innerHTML=footer;
  $('page-header').hidden=true;$('content').hidden=true;$('dialog').hidden=false;
  $('dialog-close').onclick=()=>{if(state.backAction)void run(state.backAction);else closeModal();};
  scrollTop();
}
  function closeModal(){
  closeLightbox();state.backAction=null;$('dialog').hidden=true;$('dialog-body').innerHTML='';$('dialog-footer').innerHTML='';
  $('page-header').hidden=false;$('content').hidden=false;scrollTop();
}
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

function folderName(p){return String(p?.nome||'Pasta').replace(/\s*[—–-]\s*Planejamento de Conte[úu]do$/i,'');}
  function effectiveAdmin(){return state.isAdmin;}
  function visiblePublications(){return state.pub.filter(p=>state.isAdmin?(state.showHidden||p.status!=='arquivado'):canClientRead(p));}
  function folderIcon(){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>`;}
  function imageIcon(){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg>`;}
  async function init(){
  try{
    if(window.parent!==window){document.body.classList.add('embedded');const resize=()=>window.parent.postMessage({type:'gf-studio-height',height:Math.ceil(document.querySelector('.studio-layout').getBoundingClientRect().height)+12},location.origin);if('ResizeObserver' in window)new ResizeObserver(resize).observe(document.querySelector('.studio-layout'));window.addEventListener('load',resize);resize();}
    if(!window.supabase)throw Error('Biblioteca de autenticação indisponível.');
    state.db=window.supabase.createClient(SB_URL,PUBLIC_KEY);
    const sessionRes=await state.db.auth.getSession();check(sessionRes,'Sessão');state.session=sessionRes.data.session;
    if(!state.session?.user){$('loading').innerHTML='Entre com seu login habitual para acessar as sugestões de posts.<p><a href="/" target="_top">Entrar na galeria</a></p>';return;}
    state.user=state.session.user;
    const profileRes=await state.db.from('perfis').select('user_id,nome,role,escola_id').eq('user_id',state.user.id).maybeSingle();check(profileRes,'Perfil');
    if(!profileRes.data)throw Error('Seu perfil da galeria não foi encontrado.');
    state.profile=profileRes.data;state.isAdmin=ADMIN_ROLES.includes(state.profile.role);
    state.db.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT'||!session?.user){closeLightbox();$('dialog').hidden=true;$('page-header').hidden=false;$('content').hidden=true;$('loading').hidden=false;$('loading').textContent='Sessão encerrada. Entre novamente na galeria.';}
      else state.session=session;
    });
    $('back-folders').onclick=()=>{state.projectId=null;state.showHidden=false;state.loadSeq++;renderFolders();scrollTop();};
    $('lightbox-close').onclick=closeLightbox;$('lightbox-prev').onclick=()=>moveLightbox(-1);$('lightbox-next').onclick=()=>moveLightbox(1);
    await loadProjects();$('loading').hidden=true;$('content').hidden=false;
  }catch(error){console.error('[Sugestões de posts]',error);$('loading').textContent='Não foi possível abrir as sugestões: '+error.message;}
}
  async function loadProjects(){
  const r=await state.db.from('gf_conteudo_projetos').select('id,escola_id,nome,descricao,ativo,criado_em').order('criado_em',{ascending:false});check(r,'Pastas');state.projects=r.data||[];
  if(state.projectId&&state.projects.some(p=>p.id===state.projectId))await loadPublications();else{state.projectId=null;renderFolders();}
}
  function showList(){
  $('dialog').hidden=true;$('lightbox').hidden=true;$('content').hidden=false;$('page-header').hidden=false;
}
  function renderFolders(){
  showList();$('page-title').textContent='Sugestões de posts';$('page-description').textContent=state.isAdmin?'Organize as sugestões em pastas por escola, evento ou cliente.':'Escolha uma pasta para explorar as ideias de conteúdo preparadas para você.';
  $('back-folders').hidden=true;$('posts').hidden=true;$('folders').hidden=false;
  $('page-actions').innerHTML=state.isAdmin?btn('+ Nova pasta','primary','new-folder'):'';
  if($('new-folder'))$('new-folder').onclick=()=>run(openNewFolder);
  $('folders').innerHTML=state.projects.length?state.projects.map(p=>`<div class="folder-wrap"><button class="folder-card" data-folder="${esc(p.id)}"><span class="folder-icon" aria-hidden="true">${folderIcon()}</span><span class="folder-info"><strong>${esc(folderName(p))}</strong><small>${state.isAdmin&&!p.ativo?'Pasta desativada':'Sugestões de posts'}</small></span><span class="folder-arrow" aria-hidden="true">›</span></button></div>`).join(''):`<div class="empty"><h3>${state.isAdmin?'Nenhuma pasta criada':'Nenhuma pasta disponível'}</h3><p>${state.isAdmin?'Crie uma pasta para começar.':'As sugestões aparecerão aqui quando forem disponibilizadas.'}</p></div>`;
  $('folders').querySelectorAll('[data-folder]').forEach(b=>b.onclick=()=>run(async()=>{state.projectId=b.dataset.folder;state.showHidden=false;renderFolderHeader();$('posts').innerHTML='<p class="hint">Carregando posts…</p>';await loadPublications();scrollTop();}));
}
  function renderFolderHeader(){
  const project=state.projects.find(p=>p.id===state.projectId);if(!project)return;
  showList();$('back-folders').hidden=false;$('page-title').textContent=folderName(project);$('page-description').textContent=state.isAdmin?'Adicione os posts sugeridos e libere quando estiverem prontos.':'Toque em uma sugestão para conferir as fotos, a ideia de legenda e as possíveis marcações.';
  $('folders').hidden=true;$('posts').hidden=false;
  $('page-actions').innerHTML=state.isAdmin?btn('Acessos','subtle','folder-access')+btn('+ Novo post','primary','new-post'):'';
  if($('folder-access'))$('folder-access').onclick=()=>run(()=>manageProject(project.id));if($('new-post'))$('new-post').onclick=()=>run(()=>openEditor(null));
}
  function statusPill(p){return `<span class="status ${isAvailable(p)?'live':p.status==='arquivado'?'closed':p.status==='em_producao'?'preview':''}">${isAvailable(p)?'Disponível':p.status==='arquivado'?'Arquivado':'Em preparação'}</span>`;}
  function renderPosts(){
  if(!state.projectId){renderFolders();return;}renderFolderHeader();
  const list=visiblePublications(),archived=state.pub.filter(p=>p.status==='arquivado').length;
  $('posts').innerHTML=list.length?list.map(p=>{
    const links=state.links.get(p.id)||[],cover=state.covers.get(p.capa_foto_id||links[0]?.foto_id),path=cover?.thumb_path||cover?.storage_path;
    return `<button class="post-card" data-pub-id="${esc(p.id)}"><span class="post-cover">${path?`<img data-photo-path="${esc(path)}" alt="" loading="lazy">`:`<span class="post-placeholder">${imageIcon()}${state.isAdmin?'Sem foto ainda':'Sugestão de post'}</span>`}</span><span class="post-info"><strong class="post-title">${esc(p.titulo)}</strong><span class="post-meta">${esc(TARGET_NAMES[p.perfil_destino]||'Instagram')} · ${links.length} foto${links.length===1?'':'s'}</span>${state.isAdmin||!isAvailable(p)?statusPill(p):'<span class="post-meta">Ver sugestão →</span>'}</span></button>`;
  }).join(''):`<div class="empty"><h3>${state.isAdmin?'Nenhum post nesta pasta':'Sugestões em preparação'}</h3><p>${state.isAdmin?'Clique em Novo post para adicionar uma sugestão.':'Os posts aparecerão aqui assim que estiverem prontos.'}</p></div>`;
  if(state.isAdmin&&archived){$('posts').insertAdjacentHTML('beforeend',`<div style="grid-column:1/-1">${btn(state.showHidden?'Ocultar arquivados':`Ver arquivados (${archived})`,'subtle','hidden-toggle')}</div>`);$('hidden-toggle').onclick=()=>{state.showHidden=!state.showHidden;renderPosts();};}
  $('posts').querySelectorAll('[data-pub-id]').forEach(b=>b.onclick=()=>run(()=>state.isAdmin?openEditor(state.pub.find(p=>p.id===b.dataset.pubId)):openPublication(b.dataset.pubId)));
  hydrateImages($('posts'));
}
    async function loadPublications() {
    const seq=++state.loadSeq, project=state.projectId;
    state.pub=[];state.links.clear();state.covers.clear();
    if(!project) {renderFolders();return;}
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
    renderPosts();
  }
  async function visiblePhotos(ids) {
    const all=[];
    for(const batch of chunk([...new Set(ids)],60)) {
      const response=await state.db.from('fotos').select('id,evento_id,storage_path,thumb_path,subpasta,nome_original,ordem').in('id',batch);
      check(response,'Autoriza\u00e7\u00e3o das fotos');all.push(...(response.data||[]));
    }
    return all;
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
  if(!state.lightbox)return;const previous=state.lightbox.returnDialog;state.lightbox=null;
  $('lightbox').hidden=true;$('lightbox-img').removeAttribute('src');
  if(previous)$('dialog').hidden=false;else{$('content').hidden=false;$('page-header').hidden=false;}
}
  function showLightbox(photos,index=0,original=false,coverId=null){
  if(!photos.length||index<0)return;
  state.lightbox={photos,index,original,coverId,seq:0,returnDialog:!$('dialog').hidden};
  $('dialog').hidden=true;$('content').hidden=true;$('page-header').hidden=true;$('lightbox').hidden=false;renderLightbox();scrollTop();
}
  function moveLightbox(delta){
  const l=state.lightbox;if(!l)return;l.index=Math.min(l.photos.length-1,Math.max(0,l.index+delta));renderLightbox();
}
  function renderLightbox(){
  const l=state.lightbox;if(!l)return;const seq=++l.seq,p=l.photos[l.index],img=$('lightbox-img');img.removeAttribute('src');img.alt='Carregando fotografia';
  $('lightbox-prev').disabled=l.index===0;$('lightbox-next').disabled=l.index===l.photos.length-1;
  $('lightbox-label').textContent=`${l.index+1} de ${l.photos.length}${p.id===l.coverId?' · Capa sugerida':''}${p.nome_original?' · '+p.nome_original:''}`;
  const options=l.original?[p.storage_path,p.thumb_path]:[p.thumb_path||p.storage_path];
  run(async()=>{let url=null;for(const path of [...new Set(options.filter(Boolean))]){url=await signedUrl(path);if(url)break;}if(state.lightbox!==l||l.seq!==seq)return;if(url){img.src=url;img.alt='Fotografia ampliada';}else img.alt='Fotografia indisponível para este acesso';});
}
  async function openPublication(id) {
  const pub=(state.isAdmin?state.pub:visiblePublications()).find(p=>p.id===id);if(!pub)throw Error('Post não encontrado.');
  const links=(state.links.get(id)||[]).slice().sort((a,b)=>a.ordem-b.ordem),photos=await visiblePhotos(links.map(x=>x.foto_id)),map=new Map(photos.map(p=>[p.id,p]));
  const ordered=links.map(l=>map.get(l.foto_id)).filter(Boolean),available=isAvailable(pub),coverId=pub.capa_foto_id||ordered[0]?.id;
  const full=[pub.legenda,pub.hashtags,pub.creditos?'Fotos: '+pub.creditos:''].filter(Boolean).join('\n\n');
  const content=`<section class="detail-section"><div class="section-head"><h3>Sugestão de legenda</h3>${btn('Copiar legenda','primary','copy-caption')}</div><p class="hint" style="margin-bottom:10px">Fique à vontade para adaptar a legenda e as sugestões ao seu estilo.</p><div class="caption-text" id="caption-text">${esc(full||'Sugestão de legenda em preparação.')}</div></section>
    <section class="detail-section"><div class="detail-meta"><div class="meta-block"><small>Perfil sugerido</small><p>${esc(TARGET_NAMES[pub.perfil_destino]||'Instagram')}</p></div><div class="meta-block"><small>Colaborações sugeridas</small><p>${esc(pub.colaboradores||'Nenhuma colaboração sugerida.')}</p></div><div class="meta-block"><small>Marcações sugeridas</small><p>${esc(pub.orientacao_imagens||'Nenhuma marcação sugerida.')}</p></div>${pub.orientacao_capa?`<div class="meta-block"><small>Sugestão de capa</small><p>${esc(pub.orientacao_capa)}</p></div>`:''}</div></section>
    <section class="detail-section"><div class="section-head"><h3>Fotos sugeridas (${ordered.length})</h3>${available&&ordered.length&&ordered.length<=30?btn('Baixar todas','subtle','detail-zip'):''}</div>${ordered.length?'<p class="hint" style="margin-bottom:10px">Toque para ampliar. A ordem abaixo é a sugestão para o post.</p>':''}<div id="detail-photo-viewer" class="photo-viewer"></div><div class="toolbar" id="detail-more"></div>${links.length>ordered.length?'<p class="hint">Algumas fotos não estão disponíveis para este acesso.</p>':''}</section>`;
  modal(pub.titulo,content,state.isAdmin?btn('Editar post','subtle','detail-edit'):'',()=>state.isAdmin?openEditor(pub):closeModal());
  $('copy-caption').disabled=!String(pub.legenda||'').trim();$('copy-caption').onclick=()=>run(async()=>{if(!pub.legenda)throw Error('A legenda ainda não foi preenchida.');await navigator.clipboard.writeText(full);notice('Legenda copiada!','success');});
  if($('detail-edit'))$('detail-edit').onclick=()=>run(()=>openEditor(pub));
  if($('detail-zip'))$('detail-zip').onclick=()=>run(()=>downloadZip(ordered,pub.titulo));
  let offset=0;
  const add=()=>{const part=ordered.slice(offset,offset+24),start=offset;offset+=part.length;const wrap=$('detail-photo-viewer');wrap.insertAdjacentHTML('beforeend',part.map((f,i)=>`<figure>${f.id===coverId?'<span class="cover-label">Capa sugerida</span>':''}<button class="photo-open" data-preview-index="${start+i}" aria-label="Ampliar foto ${start+i+1}"><img data-photo-path="${esc(f.thumb_path||f.storage_path)}" alt="Foto ${start+i+1}" loading="lazy"></button><figcaption><span>${start+i+1} de ${ordered.length}</span>${available?`<button type="button" class="btn tiny" data-download="${esc(f.id)}">Baixar</button>`:''}</figcaption></figure>`).join(''));hydrateImages(wrap);
    wrap.querySelectorAll('[data-preview-index]').forEach(b=>b.onclick=()=>showLightbox(ordered,Number(b.dataset.previewIndex),available,coverId));wrap.querySelectorAll('[data-download]').forEach(b=>b.onclick=()=>run(()=>downloadSingle(map.get(b.dataset.download))));
    $('detail-more').innerHTML=offset<ordered.length?btn('Mostrar mais fotos','subtle','load-more'):'';if($('load-more'))$('load-more').onclick=add;
  };
  if(ordered.length)add();else $('detail-photo-viewer').innerHTML='<p class="hint">Ainda não há fotografias selecionadas.</p>';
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

  async function eligiblePeople(school){
  const r=await state.db.from('perfis').select('user_id,nome,role,escola_id').eq('escola_id',school).in('role',['escola','proprietario','diretor','professor','responsavel']).order('nome');check(r,'Pessoas da escola');return r.data||[];
}
  async function openNewFolder(){
  if(!state.isAdmin)return;
  const res=await state.db.from('escolas').select('id,nome').order('nome');check(res,'Escolas');state.schools=res.data||[];
  if(!state.schools.length)throw Error('Cadastre a escola na galeria primeiro.');
  modal('Nova pasta',`<div class="mini-section form-stack"><label class="field">Nome da pasta<input id="new-name" placeholder="Ex.: Jardim Encantado" maxlength="180"></label><label class="field">Escola<select id="new-school">${state.schools.map(e=>`<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('')}</select></label><label class="field">Quem pode visualizar?<select id="new-person"><option value="">Escolher depois</option></select></label><p class="hint">Somente as pessoas autorizadas poderão visualizar os posts liberados.</p></div>`,btn('Cancelar','subtle','new-cancel')+btn('Criar pasta','primary','new-save'));
  $('new-cancel').onclick=closeModal;
  const people=async()=>{const school=$('new-school').value,r=await eligiblePeople(school);if(!$('new-person')||$('new-school').value!==school)return;$('new-person').innerHTML='<option value="">Escolher depois</option>'+r.map(p=>`<option value="${esc(p.user_id)}">${esc(p.nome)}</option>`).join('');};
  $('new-school').onchange=()=>run(people);await people();
  $('new-save').onclick=()=>run(async()=>{
    const nome=$('new-name').value.trim(),escola_id=$('new-school').value,user_id=$('new-person').value;
    if(nome.length<3)throw Error('Informe um nome para a pasta.');
    $('new-save').disabled=true;
    try{
      const r=await state.db.from('gf_conteudo_projetos').insert({nome,escola_id,ativo:!!user_id,criado_por:state.user.id}).select('id').single();check(r,'Criar pasta');state.projectId=r.data.id;
      if(user_id){const access=await state.db.from('gf_conteudo_acessos').insert({projeto_id:state.projectId,user_id,permitir_previa:false});if(access.error){await loadProjects();throw Error('Pasta criada. Abra Acessos para autorizar o cliente: '+access.error.message);}}
      closeModal();await loadProjects();notice('Pasta criada.','success');
    }finally{if($('new-save'))$('new-save').disabled=false;}
  });
}
  async function manageProject(id){
  if(!state.isAdmin)return;
  const project=state.projects.find(p=>p.id===id);if(!project)return;
  const [r,people]=await Promise.all([state.db.from('gf_conteudo_acessos').select('user_id,permitir_previa').eq('projeto_id',id),eligiblePeople(project.escola_id)]);check(r,'Acessos');const access=r.data||[];
  const eligible=people.filter(p=>!access.some(a=>a.user_id===p.user_id));
  modal('Acessos à pasta',`<div class="mini-section form-stack"><label class="field">Nome da pasta<input id="folder-name" value="${esc(project.nome)}"></label><label class="field-check"><input type="checkbox" id="folder-active" ${project.ativo?'checked':''}> Pasta visível para clientes autorizados</label><h3>Pessoas autorizadas</h3><div>${access.length?access.map(a=>`<div class="list-item"><span>${esc(people.find(p=>p.user_id===a.user_id)?.nome||'Cliente autorizado')}</span><button class="btn danger tiny" data-revoke="${esc(a.user_id)}">Remover</button></div>`).join(''):'<p class="hint">Nenhum cliente autorizado ainda.</p>'}</div><label class="field">Adicionar pessoa<select id="add-person"><option value="">Selecione a pessoa</option>${eligible.map(p=>`<option value="${esc(p.user_id)}">${esc(p.nome)}</option>`).join('')}</select></label>${btn('Autorizar pessoa','subtle','add-access')}<p class="hint">As permissões são individuais. A pessoa acessa somente os posts liberados.</p></div>`,btn('Voltar','subtle','access-back')+btn('Salvar','primary','access-save'));
  $('access-back').onclick=closeModal;
  $('access-save').onclick=()=>run(async()=>{const nome=$('folder-name').value.trim();if(nome.length<3)throw Error('Informe um nome.');const result=await state.db.from('gf_conteudo_projetos').update({nome,ativo:$('folder-active').checked}).eq('id',id);check(result,'Salvar pasta');closeModal();await loadProjects();notice('Pasta atualizada.','success');});
  $('add-access').onclick=()=>run(async()=>{const user_id=$('add-person').value;if(!user_id)throw Error('Selecione a pessoa.');const result=await state.db.from('gf_conteudo_acessos').insert({projeto_id:id,user_id,permitir_previa:false});check(result,'Autorizar acesso');await manageProject(id);notice('Pessoa autorizada.','success');});
  $('dialog-body').querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>run(async()=>{if(!confirm('Remover o acesso desta pessoa? Os posts e as fotos serão mantidos.'))return;const result=await state.db.from('gf_conteudo_acessos').delete().eq('projeto_id',id).eq('user_id',b.dataset.revoke);check(result,'Remover acesso');await manageProject(id);}));
}
  function field(name,value='',options={}) {
    const {type='text',label=name,choices=null,rows=3}=options;
    if(choices)return `<label class="field">${esc(label)}<select data-field="${esc(name)}">${choices.map(([v,l])=>`<option value="${esc(v)}"${String(value)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
    if(type==='textarea')return `<label class="field">${esc(label)}<textarea data-field="${esc(name)}" rows="${rows}">${esc(value)}</textarea></label>`;
    return `<label class="field">${esc(label)}<input data-field="${esc(name)}" type="${esc(type)}" value="${esc(value)}"></label>`;
  }
  async function openEditor(pub){
  if(!state.isAdmin||!state.projectId)return;
  const item=pub||{perfil_destino:'escola',status:'rascunho'},links=pub?(state.links.get(pub.id)||[]):[],photos=links.length?await visiblePhotos(links.slice(0,6).map(l=>l.foto_id)):[];
  const map=new Map(photos.map(p=>[p.id,p])),ordered=links.slice(0,6).map(l=>map.get(l.foto_id)).filter(Boolean);
  modal(pub?'Editar post':'Novo post',`<section class="mini-section form-stack">
  ${field('titulo',item.titulo,{label:'Título do post'})}
  ${field('perfil_destino',item.perfil_destino,{label:'Perfil sugerido',choices:Object.entries(TARGET_NAMES)})}
  ${field('legenda',item.legenda,{label:'Sugestão de legenda',type:'textarea',rows:6})}
  ${field('colaboradores',item.colaboradores,{label:'Colaborações sugeridas'})}
  ${field('orientacao_imagens',item.orientacao_imagens,{label:'Marcações sugeridas',type:'textarea',rows:2})}
  <div class="editor-photo-bar"><h3>Fotos sugeridas (${links.length})</h3>${btn('Escolher fotos','subtle','choose-photos')}</div>
  ${ordered.length?`<div class="simple-photos">${ordered.map(f=>`<img data-photo-path="${esc(f.thumb_path||f.storage_path)}" alt="Foto selecionada">`).join('')}</div>`:'<p class="hint">Selecione as fotografias da galeria para este post.</p>'}
  ${pub?`<p class="hint">${isAvailable(pub)?'Este post está visível para a cliente.':pub.status==='arquivado'?'Este post está arquivado.':'Este post ainda não está visível para a cliente.'}</p>`:''}
  </section>`,(pub&&isAvailable(pub)?btn('Ver post','subtle','editor-preview'):'')+(pub&&pub.status!=='arquivado'?btn(isAvailable(pub)?'Ocultar post':'Arquivar','danger','editor-hide'):'')+btn(isAvailable(item)?'Salvar alterações':'Salvar rascunho',isAvailable(item)?'primary':'subtle','editor-save')+(!isAvailable(item)?btn('Salvar e liberar','primary','editor-release'):''));
  hydrateImages($('dialog-body'));
  $('choose-photos').onclick=()=>run(()=>savePublication(pub,'save',true));
  $('editor-save').onclick=()=>run(()=>savePublication(pub,'save',false));
  if($('editor-release'))$('editor-release').onclick=()=>run(()=>savePublication(pub,'release',false));
  if($('editor-preview'))$('editor-preview').onclick=()=>run(async()=>{if(!confirm('Salvar as alterações e visualizar a sugestão?'))return;const saved=await savePublication(pub,'save',false,true);if(saved)await openPublication(saved.id);});
  if($('editor-hide'))$('editor-hide').onclick=()=>run(async()=>{if(!confirm(isAvailable(pub)?'Ocultar este post da cliente? O conteúdo será preservado.':'Arquivar este post? Ele continuará guardado.'))return;const r=await state.db.from('gf_conteudo_publicacoes').update({status:'arquivado',mostrar_previa:false}).eq('id',pub.id).eq('projeto_id',state.projectId);check(r,'Ocultar post');closeModal();await loadPublications();notice('Post arquivado.','success');});
}
  function editorValues(){
  const values={};$('dialog-body').querySelectorAll('[data-field]').forEach(el=>{values[el.dataset.field]=el.value.trim()||null;});
  values.colaboracao=Boolean(values.colaboradores);return values;
}
  async function savePublication(pub,mode='save',choose=false,returnOnly=false){
  if(!state.isAdmin||!state.projectId)return;
  const values=editorValues();if(!values.titulo||values.titulo.length<2)throw Error('Escreva o título do post.');
  values.status=mode==='release'?'disponivel':pub?.status||'rascunho';
  if(['disponivel','publicado'].includes(values.status)){
    if(!values.legenda)throw Error('Preencha a sugestão de legenda antes de liberar.');
    if(!pub||!(state.links.get(pub.id)||[]).length)throw Error('Escolha as fotos antes de liberar o post.');
    if(!pub.disponibilizado_em)values.disponibilizado_em=new Date().toISOString();
  }
  if(mode==='release')values.mostrar_previa=false;
  ['editor-save','editor-release','choose-photos','editor-preview','editor-hide'].forEach(id=>{if($(id))$(id).disabled=true;});
  try{
    let result;
    if(pub)result=await state.db.from('gf_conteudo_publicacoes').update(values).eq('id',pub.id).eq('projeto_id',state.projectId).select('id').single();
    else result=await state.db.from('gf_conteudo_publicacoes').insert({...values,projeto_id:state.projectId,formato:'carrossel'}).select('id').single();
    check(result,'Salvar post');await loadPublications();const saved=state.pub.find(p=>p.id===result.data.id);
    notice(mode==='release'?'Post liberado para a cliente!':'Post salvo.','success');
    if(choose&&saved)await openPicker(saved);else if(!returnOnly)closeModal();
    return saved;
  }finally{['editor-save','editor-release','choose-photos','editor-preview','editor-hide'].forEach(id=>{if($(id))$(id).disabled=false;});}
}
  async function openPicker(pub){
  if(!effectiveAdmin()||!pub)return;
  const project=state.projects.find(p=>p.id===pub.projeto_id);if(!project)throw Error('Projeto indisponível.');
  const events=await state.db.from('eventos').select('id,nome,escola_id').eq('escola_id',project.escola_id).order('nome');check(events,'Eventos da escola');
  const selected=new Set((state.links.get(pub.id)||[]).map(x=>x.foto_id));
  state.picker={pub,project,events:events.data||[],eventId:events.data?.[0]?.id||null,folder:'',query:'',page:0,total:0,selected,cover:pub.capa_foto_id,photos:[],cache:new Map(),selectedPage:0,seq:0,selectedSeq:0,busy:false};
  modal('Escolher fotos: '+pub.titulo,`<div class="form-stack">
  <section class="mini-section"><h3>Fotos escolhidas</h3><p class="hint">Escolha as fotos na galeria abaixo. Use as setas se quiser mudar a ordem.</p>
  <p class="picker-notice"><b id="picker-count">${selected.size}</b> fotos selecionadas<span id="picker-cover" hidden></span></p><div id="selected-strip" class="selected-strip"></div><div id="selected-pages" class="toolbar"></div></section>
  <section class="mini-section"><h3>Acervo da escola</h3><div class="picker-toolbar"><select id="picker-event" aria-label="Álbum">${state.picker.events.map(e=>`<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join('')}</select><select id="picker-folder" aria-label="Pasta"><option value="">Todas as pastas</option></select>${btn('Selecionar todas','subtle','picker-all')}</div>
  <div class="picker-search"><input id="picker-search" type="search" placeholder="Buscar por nome do arquivo" aria-label="Buscar fotografia">${btn('Buscar','subtle','picker-find')}</div>
  <p class="hint">Clique nas fotos para selecionar ou desmarcar.</p><div class="photo-grid" id="picker-grid"></div><div class="toolbar" id="picker-page"></div></section></div>`,btn('Cancelar','subtle','picker-cancel')+btn('Confirmar fotos','primary','picker-save'),()=>openEditor(pub));
  $('picker-event').onchange=()=>run(async()=>{state.picker.eventId=$('picker-event').value;state.picker.page=0;state.picker.query='';$('picker-search').value='';await loadPickerFolders();await loadPickerPage();});
  $('picker-folder').onchange=()=>run(async()=>{state.picker.folder=$('picker-folder').value;state.picker.page=0;await loadPickerPage();});
  const find=()=>run(async()=>{state.picker.query=$('picker-search').value.trim();state.picker.page=0;await loadPickerPage();});
  $('picker-find').onclick=find;$('picker-search').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find();}};
  $('picker-all').onclick=()=>run(selectEntireFolder);$('picker-cancel').onclick=()=>run(()=>openEditor(pub));$('picker-save').onclick=()=>run(savePhotoLinks);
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
  $('picker-grid').innerHTML=s.photos.map(f=>`<div><button type="button" class="photo-option" data-pick="${esc(f.id)}"><img data-photo-path="${esc(f.thumb_path||f.storage_path)}" loading="lazy" alt="Miniatura ${esc(f.nome_original||f.id)}"><span></span></button><div class="picker-tools"><button type="button" class="btn tiny" data-enlarge="${esc(f.id)}">Ampliar</button></div></div>`).join('')||'<p class="hint">Nenhuma fotografia encontrada.</p>';
  $('picker-grid').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{const id=b.dataset.pick;if(s.selected.has(id)){s.selected.delete(id);if(s.cover===id)s.cover=null;}else{if(s.selected.size>=10000){notice('Limite de 10 mil imagens atingido.','error');return;}s.selected.add(id);}refreshPickerItems();});
  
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
  root.innerHTML=ids.length?ids.map((id,i)=>{const p=s.cache.get(id);return `<div class="selected-thumb" draggable="true" data-selected="${esc(id)}"><button class="photo-open" data-selected-preview="${esc(id)}" aria-label="Ampliar foto ${start+i+1}">${p?`<img data-photo-path="${esc(p.thumb_path||p.storage_path)}" alt="Foto ${start+i+1}">`:'Foto indisponível'}</button><div class="thumb-caption"><strong>${start+i+1}${id===s.cover?' · Capa':''}</strong><button data-remove="${esc(id)}" aria-label="Remover vínculo">×</button></div><div class="thumb-tools"><button data-shift="-1" ${start+i===0?'disabled':''} aria-label="Mover antes">←</button><button data-shift="1" ${start+i===all.length-1?'disabled':''} aria-label="Mover depois">→</button></div></div>`;}).join(''):'<p class="hint">Selecione fotografias no acervo abaixo para montar seu carrossel.</p>';
  root.querySelectorAll('[data-selected]').forEach(el=>{
    const id=el.dataset.selected;
    el.ondragstart=e=>{e.dataTransfer.setData('text/plain',id);el.classList.add('dragging');};el.ondragend=()=>el.classList.remove('dragging');
    el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();reorderSelected(e.dataTransfer.getData('text/plain'),id);};
    el.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>shiftSelected(id,Number(b.dataset.shift)));
    el.querySelector('[data-remove]').onclick=()=>{s.selected.delete(id);if(s.cover===id)s.cover=null;refreshPickerItems();};
    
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
    closeModal();await loadPublications();notice('Fotos confirmadas.','success');await openEditor(state.pub.find(p=>p.id===s.pub.id)||s.pub);
  }finally{s.busy=false;if($('picker-save'))$('picker-save').disabled=false;}
}
  document.addEventListener('keydown',e=>{if(state.lightbox){if(e.key==='Escape')closeLightbox();else if(e.key==='ArrowLeft')moveLightbox(-1);else if(e.key==='ArrowRight')moveLightbox(1);return;}if(e.key==='Escape'&&!$('dialog').hidden){if(state.backAction)void run(state.backAction);else closeModal();}});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
/* Optional Grand Focus Studio navigation. Does not change existing gallery routing. */
(() => {
  'use strict';
  const TAB='central-conteudo';
  const label='Sugestões de posts';
  const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/><path d="M16 2v4"/></svg>';
  function create(view,prefix) {
    const root=document.getElementById(view);
    if(!root||root.querySelector(`.tab[data-tab="${TAB}"]`))return;
    const menu=root.querySelector('.tabs');
    const body=root.querySelector('.view-content');
    if(!menu||!body)return;
    const tab=document.createElement('div');
    tab.className='tab';tab.dataset.tab=TAB;tab.dataset.tip=label;tab.style.display='none';
    tab.innerHTML=icon+'<span>'+label+'</span>';
    tab.addEventListener('click',()=>{
      if(prefix==='admin')setAdminTab(TAB);
      else if(prefix==='resp')setRespTab(TAB);
      else setEscolaTab(TAB);
      const iframe=document.getElementById(prefix+'-central-conteudo-iframe');
      if(iframe&&!iframe.src)iframe.src='/central-conteudo/';
    });
    const before=menu.querySelector('.tab[data-tab="comunidade"]')||null;
    menu.insertBefore(tab,before);
    const panel=document.createElement('div');
    panel.className=prefix==='admin'?'admin-tab':prefix==='resp'?'resp-tab':'escola-tab';
    panel.id=prefix==='admin'?'admintab-'+TAB:prefix==='resp'?'resptab-'+TAB:'escolatab-'+TAB;
    panel.style.display='none';
    const iframe=document.createElement('iframe');
    iframe.id=prefix+'-central-conteudo-iframe';
    iframe.title=label;
    iframe.loading='lazy';
    iframe.style.cssText='width:100%;border:0;display:block;min-height:0;height:440px;background:transparent;';
    iframe.referrerPolicy='same-origin';
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin||event.source!==iframe.contentWindow||!event.data)return;
      if(event.data.type==='gf-studio-height'&&typeof event.data.height==='number'&&Number.isFinite(event.data.height)){
        iframe.style.height=Math.max(160,Math.min(30000,event.data.height))+'px';
      }
      if(event.data.type==='gf-studio-scroll'&&iframe.offsetParent)iframe.scrollIntoView({block:'start',behavior:'auto'});
    });
    panel.appendChild(iframe);
    body.appendChild(panel);
  }
  async function updateMenu() {
    const adminTab=document.querySelector('#view-admin .tab[data-tab="'+TAB+'"]');
    const schoolTab=document.querySelector('#view-escola .tab[data-tab="'+TAB+'"]');
    const respTab=document.querySelector('#view-responsavel .tab[data-tab="'+TAB+'"]');
    if(respTab)respTab.style.display='none';
    if(adminTab)adminTab.style.display='none';
    if(schoolTab)schoolTab.style.display='none';
    if(typeof meuPerfil==='undefined'||!meuPerfil||typeof db==='undefined'||!db)return;
    if(['admin','super_admin'].includes(meuPerfil.role)){
      if(adminTab)adminTab.style.display='flex';return;
    }
    if(!['escola','proprietario','diretor','professor','responsavel'].includes(meuPerfil.role))return;
    try{
      // RLS determines whether this exact user has an active assigned project.
      const {data,error}=await db.from('gf_conteudo_projetos').select('id').eq('ativo',true).limit(1);
      const target=meuPerfil.role==='responsavel'?respTab:schoolTab;
      if(!error&&data?.length&&target)target.style.display='flex';
    }catch(error){console.warn('Central de Conteudo not ready:',error);}
  }
  function mount() {
    create('view-admin','admin');create('view-escola','escola');create('view-responsavel','resp');
    window._gfCentralCheckMenu=()=>{void updateMenu();};
    if(typeof meuPerfil!=='undefined'&&meuPerfil)void updateMenu();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);
  else mount();
})();
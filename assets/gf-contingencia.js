/* Contingencia gratuita: nao coleta dados e nao usa Supabase. */
(()=>{
  'use strict';
  const whatsapp='5534992632922';
  const path=location.pathname;
  const fada=path.includes('fada-acucarada')||path.includes('/fada-natal/');
  const gente=path.includes('gente-que-danca');
  const assunto=fada
    ? 'Olá, Grand Focus! Preciso de atendimento para o Jardim Encantado (Fada Açucarada, 12 ou 13/12). Quero confirmar disponibilidade de horário. Responsável: ; Bailarino(a): ; Dia e período desejado: '
    : gente
      ? 'Olá, Grand Focus! Preciso de atendimento para o Gente que Dança (15/12). Responsável: ; Bailarino(a): ; Horário de preferência: '
      : 'Olá, Grand Focus! Estou com dificuldade para acessar a galeria e preciso de atendimento. Meu nome: ; Evento: ';
  const wa='https://wa.me/'+whatsapp+'?text='+encodeURIComponent(assunto);
  function show(){
    if(document.getElementById('gf-contingencia-banner'))return;
    const banner=document.createElement('aside');
    banner.id='gf-contingencia-banner';
    banner.setAttribute('aria-label','Atendimento alternativo da Grand Focus');
    banner.style.cssText='box-sizing:border-box;padding:12px 16px;background:#fff8ed;border:1px solid #c9a574;border-radius:12px;box-shadow:0 4px 16px #35081b18;color:#45162c;font:500 14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;z-index:2147483000;max-width:100%;';
    const booking=fada||gente;
    const msg=document.createElement('span');
    msg.textContent=booking?'Dificuldade para consultar ou reservar horários? Estamos atendendo também pelo WhatsApp. As reservas são confirmadas pela equipe.':'Galeria com instabilidade? Fale diretamente com a equipe da Grand Focus pelo WhatsApp.';
    banner.append(msg);
    const link=document.createElement('a');
    link.href=wa;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='Falar no WhatsApp ↗';
    link.style.cssText='display:inline-block;margin:6px 8px 0 0;padding:8px 12px;border-radius:8px;background:#4b0416;color:white;text-decoration:none;font:700 13px/1.3 system-ui,sans-serif;';
    banner.append(link);
    const help=document.createElement('a');
    help.href='/emergencia.html';help.textContent='Outras opções';
    help.style.cssText='display:inline-block;margin-top:6px;padding:7px 3px;color:#631b37;text-decoration:underline;font:600 13px/1.3 system-ui,sans-serif;';
    banner.append(help);
    if(booking){
      banner.style.maxWidth='860px';
      banner.style.margin='16px auto';
      const main=document.querySelector('main');
      if(main)main.parentNode.insertBefore(banner,main);else document.body.prepend(banner);
    }else{
      banner.style.position='fixed';
      banner.style.bottom='12px';
      banner.style.left='12px';
      banner.style.right='12px';
      banner.style.maxWidth='550px';
      banner.style.margin='0 auto';
      const close=document.createElement('button');
      close.type='button';close.textContent='×';close.setAttribute('aria-label','Fechar aviso');
      close.style.cssText='background:transparent;border:0;color:#45162c;font-size:24px;cursor:pointer;float:right;padding:0 0 0 12px;';
      close.addEventListener('click',()=>banner.remove());
      banner.prepend(close);
      document.body.append(banner);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});
  else show();
})();
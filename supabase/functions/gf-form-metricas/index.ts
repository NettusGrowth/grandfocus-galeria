import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const ORIGIN='https://galeria.grandfocus.com.br';
const events=new Set(['visita','inicio','envio','checkout','tempo','dia','periodo','horario','sem_vagas','pacote','quantidade','etapa']);
const slugPattern=/^[a-z0-9-]{1,60}$/;
const tinyPattern=/^[a-z0-9_-]{0,48}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
function serviceClient(){
  const url=Deno.env.get('SUPABASE_URL');
  let key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  try {const o=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');key=typeof o?.default==='string'&&o.default.trim()?o.default.trim():Object.values(o).find(x=>typeof x==='string'&&x.trim())||key;}catch{}
  if(!url||!key)throw Error('Supabase indisponivel');
  const safeFetch=(input,init)=>{
    const h=new Headers(input instanceof Request?input.headers:undefined);
    new Headers(init?.headers).forEach((v,k)=>h.set(k,v));
    if(h.get('authorization')==='Bearer '+key && key.startsWith('sb_secret_'))h.delete('authorization');
    return fetch(input,{...init,headers:h});
  };
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:safeFetch}});
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return reply({error:'Metodo nao permitido'},405);
  if(req.headers.get('origin')!==ORIGIN)return reply({error:'Origem nao autorizada'},403);
  try {
    const raw=await req.text();
    if(raw.length>2200)return reply({error:'Requisicao invalida'},413);
    const body=JSON.parse(raw);
    const action=body?.action;
    if(action!=='evento'&&action!=='resumo')return reply({error:'Acao invalida'},400);
    const db=serviceClient();
    if(action==='evento'){
      const slug=String(body.slug||'');
      const sessao=String(body.sessao||'');
      const grupo=String(body.grupo||'sem-grupo');
      const origem=String(body.origem||'direto');
      const tipo=String(body.tipo||'');
      const detalhe=String(body.detalhe||'');
      const segundos=Number(body.segundos||0);
      if(!slugPattern.test(slug)||!uuidPattern.test(sessao)||!/^[a-z0-9-]{1,48}$/.test(grupo)
        ||!/^[a-z0-9-]{1,24}$/.test(origem)||!events.has(tipo)||!tinyPattern.test(detalhe)
        ||!Number.isInteger(segundos)||segundos<0||segundos>30)return reply({error:'Evento invalido'},400);
      const {error}=await db.rpc('gf_form_metricas_registrar',{
        p_slug:slug,p_sessao:sessao,p_grupo:grupo,p_origem:origem,p_tipo:tipo,p_detalhe:detalhe,p_segundos:segundos
      });
      if(error)return reply({error:'Nao foi possivel registrar metrica'},503);
      return new Response(null,{status:204,headers:cors});
    }
    const header=req.headers.get('authorization')||'';
    const token=header.startsWith('Bearer ')?header.slice(7):'';
    if(!token)return reply({error:'Entre como administrador'},401);
    const {data:auth,error:authError}=await db.auth.getUser(token);
    if(authError||!auth?.user?.id)return reply({error:'Sessao invalida'},401);
    const {data:perfil,error:roleError}=await db.from('perfis').select('role').eq('user_id',auth.user.id).maybeSingle();
    if(roleError||!['admin','super_admin'].includes(perfil?.role||''))return reply({error:'Acesso restrito a administracao'},403);
    const slug=String(body.slug||'');
    const dias=Number(body.dias||7);
    if(!slugPattern.test(slug)||![1,7,30,90].includes(dias))return reply({error:'Filtro invalido'},400);
    const {data,error}=await db.rpc('gf_form_metricas_resumo',{p_slug:slug,p_dias:dias});
    if(error)return reply({error:'Nao foi possivel consultar as metricas'},503);
    return reply({ok:true,dados:data});
  }catch{return reply({error:'Solicitacao invalida'},400)}
});

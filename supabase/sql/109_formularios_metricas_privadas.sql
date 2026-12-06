-- Metricas operacionais de formularios (anonimas por aba, sem dados digitados).
-- Exclusivo ao backend service_role. RLS nega acesso direto anon/authenticated.
create table if not exists public.gf_form_metricas_sessoes (
  evento_contratacao_id uuid not null references public.gf_contratacao_eventos(id) on delete cascade,
  sessao uuid not null,
  grupo text not null default 'sem-grupo' check (grupo ~ '^[a-z0-9-]{1,48}$'),
  origem text not null default 'direto' check (origem ~ '^[a-z0-9-]{1,24}$'),
  primeira_visita timestamptz not null default now(),
  ultima_interacao timestamptz not null default now(),
  visualizacoes integer not null default 0,
  iniciou_em timestamptz,
  enviou_em timestamptz,
  checkout_em timestamptz,
  tempo_ativo_segundos integer not null default 0,
  primary key (evento_contratacao_id, sessao)
);
create index if not exists gf_metricas_sessoes_periodo on public.gf_form_metricas_sessoes(evento_contratacao_id, primeira_visita desc);
create index if not exists gf_metricas_sessoes_retencao on public.gf_form_metricas_sessoes(primeira_visita);
create table if not exists public.gf_form_metricas_eventos (
  evento_contratacao_id uuid not null,
  sessao uuid not null,
  tipo text not null check (tipo in ('dia','periodo','horario','sem_vagas','pacote','quantidade','etapa')),
  detalhe text not null check (detalhe ~ '^[a-z0-9_-]{0,48}$'),
  quantidade integer not null default 1,
  primeira_vez timestamptz not null default now(),
  ultima_vez timestamptz not null default now(),
  primary key(evento_contratacao_id,sessao,tipo,detalhe),
  foreign key(evento_contratacao_id,sessao)
    references public.gf_form_metricas_sessoes(evento_contratacao_id,sessao) on delete cascade
);
create index if not exists gf_metricas_eventos_campanha on public.gf_form_metricas_eventos(evento_contratacao_id,tipo);
alter table public.gf_form_metricas_sessoes enable row level security;
alter table public.gf_form_metricas_eventos enable row level security;
revoke all on public.gf_form_metricas_sessoes, public.gf_form_metricas_eventos from public,anon,authenticated;
grant select,insert,update,delete on public.gf_form_metricas_sessoes,public.gf_form_metricas_eventos to service_role;

create or replace function public.gf_form_metricas_registrar(
 p_slug text,p_sessao uuid,p_grupo text,p_origem text,p_tipo text,p_detalhe text default '',p_segundos integer default 0)
returns boolean language plpgsql security invoker set search_path='' as $fn$
declare v_evento uuid;
begin
 if p_sessao is null or p_slug !~ '^[a-z0-9-]{1,60}$'
    or p_grupo !~ '^[a-z0-9-]{1,48}$'
    or p_origem !~ '^[a-z0-9-]{1,24}$'
    or p_tipo not in ('visita','inicio','envio','checkout','tempo','dia','periodo','horario','sem_vagas','pacote','quantidade','etapa')
    or coalesce(p_detalhe,'') !~ '^[a-z0-9_-]{0,48}$'
    or p_segundos not between 0 and 30 then return false;end if;
 select id into v_evento from public.gf_contratacao_eventos
  where slug=p_slug and status='publicado' and oculto_em is null;
 if v_evento is null then return false;end if;
 insert into public.gf_form_metricas_sessoes
   (evento_contratacao_id,sessao,grupo,origem,visualizacoes,iniciou_em,enviou_em,checkout_em,tempo_ativo_segundos)
 values(v_evento,p_sessao,p_grupo,p_origem,
   case when p_tipo='visita' then 1 else 0 end,
   case when p_tipo='inicio' then now() else null end,
   case when p_tipo='envio' then now() else null end,
   case when p_tipo='checkout' then now() else null end,
   case when p_tipo='tempo' then p_segundos else 0 end)
 on conflict (evento_contratacao_id,sessao) do update set
   ultima_interacao=now(),
   visualizacoes=least(200,public.gf_form_metricas_sessoes.visualizacoes + case when p_tipo='visita' then 1 else 0 end),
   iniciou_em=coalesce(public.gf_form_metricas_sessoes.iniciou_em,excluded.iniciou_em),
   enviou_em=coalesce(public.gf_form_metricas_sessoes.enviou_em,excluded.enviou_em),
   checkout_em=coalesce(public.gf_form_metricas_sessoes.checkout_em,excluded.checkout_em),
   tempo_ativo_segundos=least(7200,public.gf_form_metricas_sessoes.tempo_ativo_segundos + case when p_tipo='tempo' then p_segundos else 0 end);
 if p_tipo in ('dia','periodo','horario','sem_vagas','pacote','quantidade','etapa') then
  insert into public.gf_form_metricas_eventos(evento_contratacao_id,sessao,tipo,detalhe)
  values(v_evento,p_sessao,p_tipo,p_detalhe)
  on conflict (evento_contratacao_id,sessao,tipo,detalhe) do update set
    quantidade=least(100,public.gf_form_metricas_eventos.quantidade+1),
    ultima_vez=now();
 end if;
 -- Limpeza proporcional e automatica dos dados anonimos apos 90 dias.
 if random()<0.01 then
   delete from public.gf_form_metricas_sessoes where primeira_visita<now()-interval '90 days';
 end if;
 return true;
end;$fn$;
revoke all on function public.gf_form_metricas_registrar(text,uuid,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.gf_form_metricas_registrar(text,uuid,text,text,text,text,integer) to service_role;

create or replace function public.gf_form_metricas_resumo(p_slug text,p_dias integer default 7)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare v_evento uuid;v_inicio timestamptz;v_totais jsonb;v_grupos jsonb;v_acoes jsonb;v_registros integer;
begin
 if p_dias not in (1,7,30,90) then raise exception 'Periodo invalido';end if;
 select id into v_evento from public.gf_contratacao_eventos where slug=p_slug;
 if v_evento is null then raise exception 'Campanha nao encontrada';end if;
 v_inicio:=now()-make_interval(days=>p_dias);
 select jsonb_build_object(
   'visitas',coalesce(sum(visualizacoes),0),
   'sessoes',count(*),
   'iniciaram',count(*) filter(where iniciou_em is not null),
   'enviaram',count(*) filter(where enviou_em is not null),
   'checkout',count(*) filter(where checkout_em is not null),
   'incompletos',count(*) filter(where iniciou_em is not null and enviou_em is null and checkout_em is null and ultima_interacao<now()-interval '30 minutes'),
   'tempo_medio_segundos',coalesce(round(avg(tempo_ativo_segundos)),0),
   'ultima_visita',max(primeira_visita)
 ) into v_totais from public.gf_form_metricas_sessoes
 where evento_contratacao_id=v_evento and primeira_visita>=v_inicio;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.sessoes desc),'[]'::jsonb) into v_grupos
 from (
  select grupo,origem,coalesce(sum(visualizacoes),0) visitas,count(*) sessoes,
   count(*) filter(where iniciou_em is not null) iniciaram,
   count(*) filter(where enviou_em is not null) enviaram,
   count(*) filter(where checkout_em is not null) checkout,
   count(*) filter(where iniciou_em is not null and enviou_em is null and checkout_em is null and ultima_interacao<now()-interval '30 minutes') incompletos,
   coalesce(round(avg(tempo_ativo_segundos)),0) tempo_medio_segundos
  from public.gf_form_metricas_sessoes
  where evento_contratacao_id=v_evento and primeira_visita>=v_inicio
  group by grupo,origem order by sessoes desc limit 60
 ) x;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.cliques desc),'[]'::jsonb) into v_acoes
 from (
  select e.tipo,e.detalhe,coalesce(sum(e.quantidade),0) cliques,count(distinct e.sessao) sessoes
  from public.gf_form_metricas_eventos e
  join public.gf_form_metricas_sessoes s on s.evento_contratacao_id=e.evento_contratacao_id and s.sessao=e.sessao
  where e.evento_contratacao_id=v_evento and s.primeira_visita>=v_inicio
  group by e.tipo,e.detalhe order by cliques desc limit 80
 ) x;
 select count(*)::integer into v_registros from public.gf_contratacao_form_respostas
  where evento_contratacao_id=v_evento and respondido_em>=v_inicio and arquivado_em is null;
 return jsonb_build_object('campanha',p_slug,'dias',p_dias,'desde',v_inicio,'totais',v_totais,
   'grupos',v_grupos,'acoes',v_acoes,'registros_reais_sem_atribuicao',v_registros);
end;$fn$;
revoke all on function public.gf_form_metricas_resumo(text,integer) from public,anon,authenticated;
grant execute on function public.gf_form_metricas_resumo(text,integer) to service_role;

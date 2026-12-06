-- Acrescenta grupo e origem aos eventos de navegacao do painel; sem ampliar coleta de dados.
CREATE OR REPLACE FUNCTION public.gf_form_metricas_resumo(p_slug text, p_dias integer DEFAULT 7)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  select e.tipo,e.detalhe,s.grupo,s.origem,coalesce(sum(e.quantidade),0) cliques,count(distinct e.sessao) sessoes
  from public.gf_form_metricas_eventos e
  join public.gf_form_metricas_sessoes s on s.evento_contratacao_id=e.evento_contratacao_id and s.sessao=e.sessao
  where e.evento_contratacao_id=v_evento and s.primeira_visita>=v_inicio
  group by e.tipo,e.detalhe,s.grupo,s.origem order by cliques desc limit 120
 ) x;
 select count(*)::integer into v_registros from public.gf_contratacao_form_respostas
  where evento_contratacao_id=v_evento and respondido_em>=v_inicio and arquivado_em is null;
 return jsonb_build_object('campanha',p_slug,'dias',p_dias,'desde',v_inicio,'totais',v_totais,
   'grupos',v_grupos,'acoes',v_acoes,'registros_reais_sem_atribuicao',v_registros);
end;$function$
;

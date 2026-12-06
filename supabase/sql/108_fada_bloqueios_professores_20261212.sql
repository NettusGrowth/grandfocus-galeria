-- Reservas combinadas com professores para o Jardim Encantado, sabado 12/12/2026.
-- Sem formulario ficticio e sem linhas de inscricao/planilha.
-- Mantem inicios bloqueados visiveis na grade publica como indisponiveis.
CREATE OR REPLACE FUNCTION public.gf_natal_listar_inicios(p_slug text, p_quantidade integer, p_token uuid DEFAULT NULL::uuid, p_preview boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_evento public.gf_contratacao_eventos%rowtype;
begin
 if p_slug<>'natal-fada-acucarada-2026' or p_quantidade not between 1 and 4 then
   raise exception 'Agenda ou quantidade inválida.';end if;
 select * into v_evento from public.gf_contratacao_eventos where slug=p_slug;
 if not found then raise exception 'Campanha indisponível.';end if;
 if (v_evento.status<>'publicado' or v_evento.vendas_encerram_em is null or v_evento.vendas_encerram_em<=now()) and not p_preview then
  return jsonb_build_object('disponivel',false,'horarios','[]'::jsonb);
 end if;
 return jsonb_build_object('disponivel',v_evento.status='publicado',
  'campanha',v_evento.nome_publico,'duracao_minutos',p_quantidade*15,
  'horarios',coalesce((
   select jsonb_agg(jsonb_build_object(
    'id',h.id,'dia',h.dia,'inicio',to_char(h.inicio,'HH24:MI'),
    'duracao_minutos',p_quantidade*15,'capacidade',1,'ativo',h.ativo,
    'ocupados',case when h.ativo and public.gf_natal_intervalo_livre(v_evento.id,h.id,p_quantidade,p_token,null) then 0 else 1 end,
    'disponiveis',case when h.ativo and public.gf_natal_intervalo_livre(v_evento.id,h.id,p_quantidade,p_token,null) then 1 else 0 end
   ) order by h.dia,h.inicio)
   from public.gf_contratacao_horarios h
   where h.evento_contratacao_id=v_evento.id and (p_preview or h.ativo or (h.dia=date '2026-12-12' and h.inicio in (time '08:45', time '09:00', time '09:15', time '09:30', time '09:45', time '13:00', time '13:15', time '13:30', time '13:45')))
  ),'[]'::jsonb));
end;$function$;


do $block$
declare
 v_evento uuid;
 v_total integer;
 v_modificados integer;
 v_slot record;
begin
 select id into v_evento
 from public.gf_contratacao_eventos
 where slug='natal-fada-acucarada-2026'
 for update;
 if v_evento is null then raise exception 'Campanha Fada Acucarada nao encontrada';end if;

 perform 1
 from public.gf_contratacao_horarios h
 where h.evento_contratacao_id=v_evento and h.dia=date '2026-12-12'
   and h.inicio in (time '08:45', time '09:00', time '09:15', time '09:30', time '09:45', time '13:00', time '13:15', time '13:30', time '13:45')
 order by h.inicio
 for update;

 select count(*) into v_total
 from public.gf_contratacao_horarios h
 where h.evento_contratacao_id=v_evento and h.dia=date '2026-12-12'
   and h.inicio in (time '08:45', time '09:00', time '09:15', time '09:30', time '09:45', time '13:00', time '13:15', time '13:30', time '13:45');
 if v_total<>9 then raise exception 'Esperados 9 horarios distintos, encontrados %',v_total;end if;

 for v_slot in
  select h.id,h.inicio,h.ativo from public.gf_contratacao_horarios h
  where h.evento_contratacao_id=v_evento and h.dia=date '2026-12-12'
    and h.inicio in (time '08:45', time '09:00', time '09:15', time '09:30', time '09:45', time '13:00', time '13:15', time '13:30', time '13:45')
  order by h.inicio
 loop
  if not v_slot.ativo or not public.gf_natal_intervalo_livre(v_evento,v_slot.id,1,null,null) then
   raise exception 'Horario nao pode ser bloqueado porque nao esta livre: %',v_slot.inicio;
  end if;
 end loop;

 update public.gf_contratacao_horarios h
 set ativo=false
 where h.evento_contratacao_id=v_evento and h.dia=date '2026-12-12'
   and h.inicio in (time '08:45', time '09:00', time '09:15', time '09:30', time '09:45', time '13:00', time '13:15', time '13:30', time '13:45') and h.ativo=true;
 get diagnostics v_modificados=row_count;
 if v_modificados<>9 then raise exception 'Bloqueio incompleto: % de 9',v_modificados;end if;

 insert into public.gf_contratacao_auditoria(evento_contratacao_id,acao,detalhes)
 values(v_evento,'bloqueio_professores_sem_inscricao',
   jsonb_build_object('dia','2026-12-12','horarios',to_jsonb(array['08:45','09:00','09:15','09:30','09:45','13:00','13:15','13:30','13:45']),
      'origem','atendimento a professores combinado fora do site',
      'gerou_inscricao',false,'alterou_planilha',false));
end;
$block$;

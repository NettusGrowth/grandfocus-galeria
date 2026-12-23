CREATE OR REPLACE FUNCTION public.gf_notificar_selecao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare v_cliente text;v_galeria uuid; v_reenvio boolean; v_valor numeric; v_opcao text;
begin
  select coalesce(nullif(cliente_nome,''),nullif(titulo,''),'Cliente'),id into v_cliente,v_galeria
  from public.selecao_galerias where id=new.galeria_id;
  if v_galeria is null then return new;end if;
  -- Ignore retries and reorderings. Keep payment events independent.
  if new.status = 'enviado' and new.enviado_em is not null
     and (tg_op='INSERT' or new.enviado_em is distinct from old.enviado_em)
     and (tg_op='INSERT' or old.enviado_em is null
          or array(select x from unnest(new.foto_ids) x order by x)
             is distinct from array(select x from unnest(old.foto_ids) x order by x)
          or btrim(coalesce(new.observacoes,'')) <> btrim(coalesce(old.observacoes,''))
          or new.pacote_completo is distinct from old.pacote_completo
          or new.valor_total is distinct from old.valor_total) then
    v_reenvio := tg_op='UPDATE' and old.enviado_em is not null;
    v_valor := coalesce(new.valor_total,0);
    v_opcao := case when new.pacote_completo then 'Pacote completo · ' else '' end
      || new.qtd_selecionada::text || case when new.qtd_selecionada=1 then ' foto' else ' fotos' end
      || case when v_valor>0 then ' · R$ '||replace(to_char(v_valor,'FM999999999990.00'),'.',',')||' a pagar'
              else ' · Sem custo extra' end;
    insert into public.gf_notificacoes_prioritarias(tipo,origem_id,titulo,mensagem,referencia_id,referencia_tipo,prioridade,criado_em)
    values('selecao_enviada',case when v_reenvio then gen_random_uuid() else new.id end,
      case when v_reenvio then 'Seleção reenviada' else 'Seleção recebida' end,
      left(v_cliente,130)||' · '||v_opcao,v_galeria,'selecao',3,new.enviado_em)
    on conflict(tipo,origem_id) do nothing;
  end if;
  if (coalesce(new.valor_pago,0)>0 or (new.pago_automaticamente and coalesce(new.valor_total,0)>0))
     and (tg_op='INSERT' or (coalesce(old.valor_pago,0)<=0 and not coalesce(old.pago_automaticamente,false))) then
    insert into public.gf_notificacoes_prioritarias(tipo,origem_id,titulo,mensagem,referencia_id,referencia_tipo,prioridade,valor_centavos,criado_em)
    values('selecao_pagamento',new.id,'Pagamento confirmado',left(v_cliente,130)||' teve pagamento confirmado na seleção de fotos.',v_galeria,'selecao',3,
      round(coalesce(new.valor_pago,new.valor_total,0)*100)::integer,now())
    on conflict(tipo,origem_id) do nothing;
  end if;
  return new;
end $function$;

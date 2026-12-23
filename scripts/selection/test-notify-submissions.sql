do $test$
declare
  gid uuid:=gen_random_uuid(); token_test text:=gen_random_uuid()::text;
  ids uuid[]; result json; qty integer; vals numeric[]:=array[0,75,147,147]; step int:=0;
begin
  begin
    insert into public.selecao_galerias (id,titulo,cliente_nome,destinatario_tipo,token,qtd_incluida,preco_extra,faixas_preco,desconto_por_volume,preco_pacote_completo,status)
    values(gid,'Controle temporário','Teste interno','avulso',token_test,10,35,'[{"ate":1,"preco":35},{"ate":null,"preco":25}]',true,147,'ativa');
    insert into public.selecao_fotos(galeria_id,storage_path,storage_path_alta,ordem)
      select gid,gid::text||'/teste-'||i,gid::text||'/original-'||i,i from generate_series(1,20) i;
    select array_agg(id order by ordem) into ids from public.selecao_fotos where galeria_id=gid;
    foreach qty in array array[10,13,20,20] loop
      step:=step+1;
      -- now() is constant within one test transaction. Simulate elapsed time
      -- without issuing a second submission alert on the fixture setup.
      if step>1 then
        update public.selecao_pedidos set status='rascunho', enviado_em=now()-interval '1 minute' where galeria_id=gid;
      end if;
      result:=public.selecao_registrar_pedido(token_test,null,ids[1:qty],null);
      if (result->>'valor_total')::numeric is distinct from vals[step] then raise exception 'wrong amount %',step; end if;
      if (select count(*) from public.gf_notificacoes_prioritarias where referencia_id=gid and tipo='selecao_enviada')<>least(step,3) then raise exception 'wrong count %',step; end if;
      if not exists (select 1 from public.gf_notificacoes_prioritarias where referencia_id=gid and tipo='selecao_enviada' and mensagem like (case qty when 10 then '%10 fotos · Sem custo extra' when 13 then '%13 fotos · R$ 75,00 a pagar' else '%Pacote completo · 20 fotos · R$ 147,00 a pagar' end)) then raise exception 'wrong label %',step; end if;
    end loop;
    update public.selecao_pedidos set enviado_em=clock_timestamp(),foto_ids=array(select x from unnest(ids) x order by x desc) where galeria_id=gid;
    if (select count(*) from public.gf_notificacoes_prioritarias where referencia_id=gid)<>3 then raise exception 'reordered';end if;
    update public.selecao_pedidos set enviado_em=clock_timestamp(),observacoes='Nota' where galeria_id=gid;
    if (select count(*) from public.gf_notificacoes_prioritarias where referencia_id=gid)<>4 then raise exception 'note';end if;
    update public.selecao_pedidos set enviado_em=clock_timestamp(),foto_ids=ids[1:10],pacote_completo=false,valor_total=0 where galeria_id=gid;
    update public.selecao_pedidos set enviado_em=clock_timestamp(),foto_ids=ids[2:11] where galeria_id=gid;
    update public.selecao_pedidos set enviado_em=clock_timestamp(),foto_ids=ids,pacote_completo=true,valor_total=147 where galeria_id=gid;
    if (select count(*) from public.gf_notificacoes_prioritarias where referencia_id=gid)<>7 then raise exception 'unexpected event';end if;
    update public.selecao_pedidos set status='pago',valor_pago=147,pago_automaticamente=true where galeria_id=gid;
    if (select count(*) from public.gf_notificacoes_prioritarias where referencia_id=gid and tipo='selecao_pagamento' and valor_centavos=14700)<>1 then raise exception 'payment event';end if;
    raise exception using errcode='ZQ001', message='rollback test fixtures';
  exception when sqlstate 'ZQ001' then null;
  end;
  if exists(select 1 from public.selecao_galerias where id=gid) or exists(select 1 from public.gf_notificacoes_prioritarias where referencia_id=gid) then raise exception 'fixture persisted'; end if;
end $test$;

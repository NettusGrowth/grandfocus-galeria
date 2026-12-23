-- Existing galleries keep the marginal calculation; a null price disables the bundle.
set local lock_timeout = '3s';
alter table public.selecao_galerias
  add column preco_pacote_completo numeric(10,2) check (preco_pacote_completo > 0 and preco_pacote_completo < 100000000),
  add column desconto_por_volume boolean not null default false;
alter table public.selecao_pedidos add column pacote_completo boolean not null default false;

create or replace function public.gf_selecao_listar(
  p_aba text, p_busca text default '', p_evento uuid default null,
  p_filtro text default '', p_pagina integer default 1
) returns jsonb language sql stable security invoker set search_path = '' as $list$
  with busca as (
    select translate(lower(trim(left(coalesce(p_busca,''),120))), 'áàãâäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') as termo,
           regexp_replace(left(p_busca,120),'[^0-9]','','g') as tel
  ), base as (
    select g.id,g.titulo,g.cliente_nome,g.capa_url,g.criado_em,g.expira_em,g.qtd_incluida,g.preco_extra,
           g.preco_pacote_completo, g.status, p.status as pedido_status,p.valor_total,p.qtd_extra,p.pacote_completo,
           case when g.status='concluida' or p.status in ('pago','liberado') then 'pagas'
                when g.status='expirada' or g.expira_em <= now() then 'expiradas'
                else 'abertas' end as aba
    from public.selecao_galerias g
    left join public.selecao_pedidos p on p.galeria_id=g.id
    cross join busca b
    where (select role from public.meu_perfil()) in ('admin','super_admin')
      and (p_evento is null or g.evento_id=p_evento)
      and (b.termo='' or strpos(translate(lower(concat_ws(' ',g.titulo,g.cliente_nome,g.slug)),
              'áàãâäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'), b.termo)>0
           or (length(b.tel)>=3 and b.termo !~ '[[:alpha:]]' and strpos(regexp_replace(g.cliente_whatsapp,'[^0-9]','','g'),b.tel)>0))
      and case p_filtro
        when 'sem_fotos' then not exists (select 1 from public.selecao_fotos f where f.galeria_id=g.id and not f.bonus)
        when 'com_fotos' then exists (select 1 from public.selecao_fotos f where f.galeria_id=g.id and not f.bonus)
        when 'enviada' then p.status='enviado'
        when 'pendente' then g.status='ativa' and coalesce(p.status,'') not in ('enviado','pago','liberado')
        when 'extras' then p.qtd_extra>0
        when 'sem_pacote' then g.preco_pacote_completo is null
        when 'pacote' then p.pacote_completo
        else true end
  ), filtradas as materialized (
    select * from base where aba=p_aba
  ), limites as (
    select count(*) as total, least(greatest(1,p_pagina),greatest(1,(count(*)+11)/12)) as pagina from filtradas
  ), lote as (
    select * from filtradas order by criado_em desc, id limit 12 offset (select (pagina-1)*12 from limites)
  )
  select jsonb_build_object('total',total,'pagina',pagina,'itens',coalesce((
    select jsonb_agg(to_jsonb(l) || jsonb_build_object('fotos',(
      select count(*) from public.selecao_fotos f where f.galeria_id=l.id and not f.bonus
    )) order by l.criado_em desc,l.id) from lote l
  ),'[]'::jsonb)) from limites;
$list$;
revoke all on function public.gf_selecao_listar(text,text,uuid,text,integer) from public, anon;
grant execute on function public.gf_selecao_listar(text,text,uuid,text,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.selecao_publica_dados(p_token text, p_senha text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_catalog'
AS $function$
declare
  v_gal record;
  v_pedido record;
  v_fotos json;
  v_pix record;
begin
  select * into v_gal from selecao_galerias where token = p_token;
  if v_gal.id is null then raise exception 'Link inválido ou expirado.'; end if;
  if v_gal.senha_hash is not null and (p_senha is null or crypt(p_senha, v_gal.senha_hash) <> v_gal.senha_hash) then
    raise exception 'Senha incorreta.';
  end if;
  if v_gal.status = 'expirada' or (v_gal.expira_em is not null and v_gal.expira_em < now()) then
    raise exception 'Esta galeria de seleção expirou em %. Entre em contato com o estúdio para reativar o acesso.', to_char(v_gal.expira_em, 'DD/MM/YYYY');
  end if;

  select json_agg(json_build_object('id', id, 'storage_path', storage_path, 'ordem', ordem) order by ordem)
  into v_fotos from selecao_fotos where galeria_id = v_gal.id and not bonus;

  select * into v_pedido from selecao_pedidos where galeria_id = v_gal.id;
  select * into v_pix from selecao_config where id = true;

  return json_build_object(
    'galeria', json_build_object(
      'id', v_gal.id, 'titulo', v_gal.titulo, 'cliente_nome', v_gal.cliente_nome,
      'qtd_incluida', v_gal.qtd_incluida, 'preco_extra', v_gal.preco_extra,
      'preco_pacote_completo', v_gal.preco_pacote_completo, 'desconto_por_volume', v_gal.desconto_por_volume,
      'qtd_disponivel', coalesce(json_array_length(v_fotos),0),
      'faixas_preco', v_gal.faixas_preco, 'status', v_gal.status, 'expira_em', v_gal.expira_em
    ),
    'fotos', coalesce(v_fotos, '[]'::json),
    'pedido', case when v_pedido.id is null then null else json_build_object(
      'id', v_pedido.id, 'foto_ids', v_pedido.foto_ids, 'status', v_pedido.status, 'valor_total', v_pedido.valor_total,
      'pacote_completo', v_pedido.pacote_completo, 'qtd_extra', v_pedido.qtd_extra, 'observacoes', v_pedido.observacoes
    ) end,
    'pix', json_build_object('chave', v_pix.pix_chave, 'nome', v_pix.pix_nome, 'qrcode_url', v_pix.pix_qrcode_url),
    'pagamento_automatico', (v_pix.infinitepay_handle is not null and v_pix.infinitepay_handle <> ''),
    -- uso interno da Edge Function (service role) só em criar_pagamento
    -- — acaoDados nunca encaminha esse campo pro cliente.
    'infinitepay_handle', v_pix.infinitepay_handle
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.selecao_registrar_pedido(p_token text, p_senha text, p_foto_ids uuid[], p_observacoes text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_catalog'
AS $function$
declare
  v_gal record;
  v_unit numeric(10,2);
  v_pacote boolean := false;
  v_qtd_valida int;
  v_qtd_sel int;
  v_qtd_extra int;
  v_total numeric(10,2);
begin
  select * into v_gal from selecao_galerias where token = p_token for update;
  if v_gal.id is null then raise exception 'Link inválido ou expirado.'; end if;
  if v_gal.senha_hash is not null and (p_senha is null or crypt(p_senha, v_gal.senha_hash) <> v_gal.senha_hash) then
    raise exception 'Senha incorreta.';
  end if;
  if v_gal.status = 'expirada' or (v_gal.expira_em is not null and v_gal.expira_em < now()) then
    raise exception 'Esta galeria de seleção expirou em %. Entre em contato com o estúdio para reativar o acesso.', to_char(v_gal.expira_em, 'DD/MM/YYYY');
  end if;

  if v_gal.status='concluida' then raise exception 'Este pedido já foi concluído.'; end if;
  if coalesce(cardinality(p_foto_ids),0)=0 or array_ndims(p_foto_ids)<>1 then
    raise exception 'Selecione pelo menos uma foto.';
  end if;
  -- "and not bonus" — mesmo que alguém tente mandar o id de uma foto de
  -- bastidores no corpo da requisição, ela não conta como válida aqui
  -- (bastidor nunca é "selecionável", é liberado à parte, de graça).
  select count(*) into v_qtd_valida from selecao_fotos where galeria_id = v_gal.id and id = any(p_foto_ids) and not bonus;
  if v_qtd_valida <> coalesce(array_length(p_foto_ids, 1), 0) then
    raise exception 'Seleção inválida — alguma foto não pertence a essa galeria.';
  end if;

  v_qtd_sel := coalesce(array_length(p_foto_ids, 1), 0);
  v_qtd_extra := greatest(0, v_qtd_sel - v_gal.qtd_incluida);
  v_unit := v_gal.preco_extra;
  if v_gal.desconto_por_volume and v_qtd_extra>0 and jsonb_array_length(v_gal.faixas_preco)>0 then
    select (value->>'preco')::numeric into v_unit from jsonb_array_elements(v_gal.faixas_preco)
    where (value->>'ate') is null or (value->>'ate')::int>=v_qtd_extra
    order by (value->>'ate')::int nulls last limit 1;
    if v_unit is null or v_unit < 0 then raise exception 'Faixa de preço inválida.'; end if;
    v_total := v_unit * v_qtd_extra;
  else
    v_total := _selecao_calcular_total(v_gal.faixas_preco, v_gal.preco_extra, v_qtd_extra);
  end if;

  -- IDs were checked for ownership, duplicates and bonuses. Only a complete
  -- set may qualify, and the bundle never increases the regular total.
  if v_gal.preco_pacote_completo > 0 and v_gal.preco_pacote_completo < v_total
    and v_qtd_sel = (select count(*) from selecao_fotos where galeria_id=v_gal.id and not bonus) then
    v_pacote := true;
    v_total := v_gal.preco_pacote_completo;
  end if;

  insert into selecao_pedidos (galeria_id, foto_ids, qtd_selecionada, qtd_incluida, qtd_extra, preco_unit_extra, valor_total, status, observacoes, enviado_em, pacote_completo)
  values (v_gal.id, p_foto_ids, v_qtd_sel, v_gal.qtd_incluida, v_qtd_extra, v_unit, v_total, 'enviado', p_observacoes, now(), v_pacote)
  on conflict (galeria_id) do update set
    foto_ids = excluded.foto_ids, qtd_selecionada = excluded.qtd_selecionada,
    qtd_incluida = excluded.qtd_incluida, qtd_extra = excluded.qtd_extra,
    preco_unit_extra = excluded.preco_unit_extra, valor_total = excluded.valor_total,
    status = 'enviado', pacote_completo=excluded.pacote_completo,
    observacoes = excluded.observacoes, enviado_em = now()
  where selecao_pedidos.status not in ('pago','liberado') and coalesce(selecao_pedidos.valor_pago,0)=0;
  if not found then raise exception 'Este pedido já foi pago ou liberado.'; end if;

  update selecao_galerias set status = 'enviada' where id = v_gal.id and status = 'ativa';

  insert into auditoria (user_id, user_nome, acao, tabela, registro_id, detalhe)
  values (null, v_gal.cliente_nome, 'enviou pedido de fotos extras — R$ ' || to_char(v_total, 'FM999999990.00'), 'selecao_galerias', v_gal.id, v_gal.titulo);

  return json_build_object('qtd_selecionada', v_qtd_sel, 'qtd_incluida', v_gal.qtd_incluida, 'qtd_extra', v_qtd_extra, 'valor_total', v_total, 'pacote_completo', v_pacote);
end;
$function$;

notify pgrst, 'reload schema';

-- The nested transaction is discarded even on success. No payment API is called.
do $tests$
declare
  t text := gen_random_uuid()::text;
  g uuid;
  pics uuid[];
  bonus_id uuid;
  r json;
  n int;
begin
  begin
    insert into public.selecao_galerias(titulo,cliente_nome,destinatario_tipo,token,qtd_incluida,preco_extra,faixas_preco)
      values('Teste temporário','Teste','avulso',t,10,35,'[{"ate":1,"preco":35},{"ate":null,"preco":25}]') returning id into g;
    insert into public.selecao_fotos(galeria_id,ordem,storage_path,storage_path_alta,nome_original,bonus)
      select g,i,t||i,t||i||'alta',i||'.jpg',i=21 from generate_series(1,21) i;
    select array_agg(id order by ordem) into pics from public.selecao_fotos where galeria_id=g and not bonus;
    select id into bonus_id from public.selecao_fotos where galeria_id=g and bonus;
    r:=public.selecao_registrar_pedido(t,null,pics[1:12]);
    if (r->>'valor_total')::numeric is distinct from 60 then raise exception 'legacy regression'; end if;
    update public.selecao_galerias set desconto_por_volume=true,preco_pacote_completo=147 where id=g;
    r:=public.selecao_publica_dados(t,null);
    if (r#>>'{galeria,qtd_disponivel}')::int is distinct from 20 or (r#>>'{galeria,preco_pacote_completo}')::numeric is distinct from 147 then raise exception 'public data'; end if;
    foreach n in array array[10,11,12,13,19,20] loop
      r:=public.selecao_registrar_pedido(t,null,pics[1:n]);
      if (r->>'valor_total')::numeric is distinct from (case n when 10 then 0 when 11 then 35 when 12 then 50 when 13 then 75 when 19 then 225 when 20 then 147 end)
        or (r->>'pacote_completo')::boolean is distinct from (n=20) then raise exception 'pricing test: %',n; end if;
    end loop;
    if not exists(select 1 from public.selecao_pedidos where galeria_id=g and pacote_completo and foto_ids=pics and valor_total=147 and status='enviado') then raise exception 'bundle not persisted'; end if;
    begin
      perform public.selecao_registrar_pedido(t,null,pics||bonus_id);
      raise exception using errcode='GF002',message='bonus not rejected';
    exception when raise_exception then if sqlerrm not like 'Seleção inválida%' then raise; end if; end;
    begin
      perform public.selecao_registrar_pedido(t,null,pics||pics[1]);
      raise exception using errcode='GF003',message='duplicate not rejected';
    exception when raise_exception then if sqlerrm not like 'Seleção inválida%' then raise; end if; end;
    update public.selecao_galerias set preco_pacote_completo=400 where id=g;
    r:=public.selecao_registrar_pedido(t,null,pics);
    if (r->>'valor_total')::numeric is distinct from 250 or (r->>'pacote_completo')::boolean then raise exception 'overpriced package'; end if;
    update public.selecao_pedidos set status='pago' where galeria_id=g;
    begin
      perform public.selecao_registrar_pedido(t,null,pics[1:10]);
      raise exception using errcode='GF004',message='paid order changed';
    exception when raise_exception then if sqlerrm not like 'Este pedido já foi pago%' then raise; end if; end;
    raise exception using errcode='GF001',message='rollback fixtures';
  exception when sqlstate 'GF001' then null; end;
  if exists(select 1 from public.selecao_galerias where id=g) then raise exception 'fixture persisted'; end if;
end;
$tests$;

-- UFTM 2026: integração manual, em rascunho. Não executar antes da aprovação.
-- Nenhum checkout, prazo, agenda ou alteração de campanhas anteriores.
do $setup$
declare s uuid; ev uuid; c uuid; provider public.gf_contratacao_eventos%rowtype;
begin
 perform pg_advisory_xact_lock(hashtext('gf_uftm_2026_setup'));
 if exists(select 1 from public.gf_contratacao_eventos where slug='festival-de-danca-uftm-2026') then return; end if;
 select * into provider from public.gf_contratacao_eventos where slug='natal-fada-acucarada-2026';
 if provider.id is null or nullif(btrim(provider.fornecedor_documento),'') is null then raise exception 'Fornecedor não configurado';end if;
 select id into s from public.escolas where lower(btrim(nome))=lower('Universidade Federal do Triângulo Mineiro (UFTM)') order by id limit 1;
 if s is null then insert into public.escolas(nome,cidade) values('Universidade Federal do Triângulo Mineiro (UFTM)','Uberaba/MG') returning id into s;end if;
 select id into ev from public.eventos where escola_id=s and data=date '2026-12-08' and nome='VIII Festival de Dança da UFTM' limit 1;
 if ev is null then insert into public.eventos(nome,data,escola_id) values('VIII Festival de Dança da UFTM',date '2026-12-08',s) returning id into ev;end if;
 insert into public.gf_contratacao_eventos(evento_id,escola_id,slug,nome_publico,status,local,data_evento,whatsapp_atendimento,termos_versao,termos_conteudo,privacidade_url,privacidade_versao,privacidade_conteudo,fornecedor_nome,fornecedor_documento,fornecedor_endereco,fornecedor_email,planilha_colunas)
 values(ev,s,'festival-de-danca-uftm-2026','VIII Festival de Dança da UFTM','rascunho','Auditório Turmalina · Uberaba/MG',date '2026-12-08',provider.whatsapp_atendimento,'uftm-2026-v1',$terms$Grand Focus Fotografia — VIII Festival de Dança da UFTM
Responsável: Grand Focus Fotografia, CNPJ 69.691.249/0001-97. Atendimento: grandfocusfotografia@gmail.com e WhatsApp (34) 99263-2922.
Evento: 08/12/2026, Auditório Turmalina, Uberaba/MG. A contratação é opcional, não é ingresso nem condição de participação no festival. A Grand Focus é responsável pela contratação, atendimento, pagamento, produção, edição e entrega.
Experiências individuais: Palco, R$ 49,00, cobertura das apresentações e grupos, sem quantidade mínima ou garantia de registro individual em todas as coreografias; Miniensaio, R$ 79,00, individual com figurino e possibilidade de participação de familiares, com 5 fotos digitais editadas; Completa, R$ 99,00, reúne a cobertura de palco e o miniensaio com 5 fotos digitais editadas. A entrega é digital, com acesso individual vitalício pela Galeria Grand Focus.
O envio do formulário é uma solicitação, não confirmação de pagamento. A equipe orientará a continuidade da contratação pelo WhatsApp. As opções são Pix e cartão de crédito. Nenhum dado de cartão é solicitado e não há cobrança automática.
A contratação observa o Código de Defesa do Consumidor, inclusive o direito de arrependimento nas hipóteses legais. Pedidos de cancelamento, correção ou reembolso devem ser encaminhados à Grand Focus.
A contratação para menores exige responsável legal ou pessoa autorizada. O aceite não autoriza automaticamente uso publicitário de imagens. Consulte a Política de Privacidade.$terms$,'https://galeria.grandfocus.com.br/contratar/festival-de-danca-uftm-2026/privacidade.html','uftm-2026-v1',$privacy$Grand Focus Fotografia — Política de Privacidade
A Grand Focus Fotografia, CNPJ 69.691.249/0001-97, é responsável pelo tratamento de dados da contratação. Contato: grandfocusfotografia@gmail.com e WhatsApp (34) 99263-2922.
Coletamos nome do contratante, WhatsApp, nome do(a) bailarino(a), grupo, escola, academia ou projeto, experiência escolhida, coreografias quando informadas, preferência e declaração de pagamento e aceites. Os dados são utilizados para organizar a experiência, atender, conferir pagamento, produzir e entregar fotografias. Logs técnicos proporcionais podem prevenir abusos e duplicidades.
Dados de menores são tratados respeitando seu melhor interesse. A disponibilização das fotografias deve seguir controles de acesso e comprovação da relação com o participante. O formulário não autoriza divulgação publicitária de imagens.
Os dados são acessados pela equipe Grand Focus e fornecedores de infraestrutura quando necessários à prestação do serviço. Não vendemos cadastros nem fotografias. Mantemos registros pelo período necessário à prestação, obrigações legais e defesa de direitos, com eliminação ou anonimização quando cabível, preservando o acesso individual contratado às fotografias.
Titulares e responsáveis podem solicitar acesso, correção, informações sobre compartilhamento e demais direitos legais pelo atendimento, mediante identificação apropriada. Não solicitamos cartão ou senha neste formulário.$privacy$,provider.fornecedor_nome,provider.fornecedor_documento,provider.fornecedor_endereco,provider.fornecedor_email,
 '[{"id":"col_2026120801","titulo":"Grupo / escola / projeto","cor":"azul"},{"id":"col_2026120802","titulo":"Coreografias","cor":"vinho"},{"id":"col_2026120803","titulo":"Pagamento declarado","cor":"dourado"},{"id":"col_2026120804","titulo":"Organização interna do miniensaio","cor":"verde"},{"id":"col_2026120805","titulo":"Situação da contratação","cor":"cinza"}]'::jsonb) returning id into c;
 insert into public.gf_contratacao_pacotes(evento_contratacao_id,codigo,nome,descricao,preco_centavos,inclui_miniensaio,inclui_palco,minimo_fotos_por_coreografia,ativo,ordem) values
 (c,'palco','Palco','["Cobertura de apresentações e grupos; sem garantia individual em todas as coreografias"]',4900,false,true,0,true,1),
 (c,'miniensaio','Miniensaio','["Individual com figurino, possibilidade de familiares e 5 fotos digitais editadas"]',7900,true,false,0,true,2),
 (c,'completa','Completa','["Cobertura de palco e miniensaio com 5 fotos digitais editadas"]',9900,true,true,0,true,3);
 insert into public.gf_contratacao_auditoria(evento_contratacao_id,acao,detalhes) values(c,'uftm_rascunho_criado',jsonb_build_object('checkout_automatico',false,'agendamento_publico',false));
end $setup$;

create or replace function public.gf_uftm_solicitar(p_slug text,p_dados jsonb,p_idempotencia uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare e public.gf_contratacao_eventos%rowtype; r public.gf_contratacao_form_respostas%rowtype; pacote public.gf_contratacao_pacotes%rowtype;
 nome text; bailarino text; tel text; grupo text; coreos text; preferencia text; pago text; para text; v_codigo text; valor integer; extras jsonb;
begin
 if p_slug is distinct from 'festival-de-danca-uftm-2026' or p_idempotencia is null or jsonb_typeof(p_dados) is distinct from 'object' or length(p_dados::text)>12000 or p_dados->'aceite' is distinct from 'true'::jsonb or p_dados->'responsavel' is distinct from 'true'::jsonb then raise exception 'Confira os dados obrigatórios.';end if;
 nome:=btrim(coalesce(p_dados->>'nome',''));para:=coalesce(p_dados->>'para','');bailarino:=case when para='mim' then nome else btrim(coalesce(p_dados->>'bailarino','')) end;
 tel:=regexp_replace(coalesce(p_dados->>'whatsapp',''),'[^0-9]','','g');if left(tel,2)='55' and length(tel)>11 then tel:=substring(tel from 3);end if;
 grupo:=btrim(coalesce(p_dados->>'grupo',''));v_codigo:=coalesce(p_dados->>'pacote','');preferencia:=coalesce(p_dados->>'preferencia','');pago:=coalesce(p_dados->>'pagamento','');
 coreos:=case when v_codigo in ('palco','completa') then btrim(coalesce(p_dados->>'coreografias','')) else '' end;
 if para not in ('mim','outro') or length(nome) not between 2 and 120 or length(bailarino) not between 2 and 120 or tel !~ '^[1-9]{2}[0-9]{8,9}$' or length(grupo) not between 2 and 180 or length(coreos)>1200 or v_codigo not in ('palco','miniensaio','completa') or preferencia not in ('pix','credito') or pago not in ('ja_paguei','a_pagar') then raise exception 'Confira os dados obrigatórios.';end if;
 valor:=case v_codigo when 'palco' then 4900 when 'miniensaio' then 7900 else 9900 end;
 select * into e from public.gf_contratacao_eventos where slug=p_slug for update;
 if not found or e.status<>'publicado' or e.oculto_em is not null then raise exception 'As solicitações não estão disponíveis.';end if;
 select * into pacote from public.gf_contratacao_pacotes where evento_contratacao_id=e.id and codigo=v_codigo and ativo and preco_centavos=valor;
 if not found then raise exception 'Experiência indisponível.';end if;
 extras:=jsonb_build_object('col_2026120801',grupo,'col_2026120802',coreos,'col_2026120803',case pago when 'ja_paguei' then 'Já paguei (a conferir)' else 'Ainda não' end,'col_2026120804',case when v_codigo='palco' then 'Não se aplica' else 'A organizar após pagamento' end,'col_2026120805','Solicitação recebida');
 select * into r from public.gf_contratacao_form_respostas where evento_contratacao_id=e.id and origem_chave='uftm-2026:'||p_idempotencia::text;
 if found then
  if r.responsavel_whatsapp<>tel or r.responsavel_nome<>nome or r.bailarina_nome<>bailarino or r.experiencia_original<>pacote.nome or r.modalidade_original is distinct from grupo or r.pagamento_declarado is distinct from pago or r.pagamento_preferido is distinct from (case preferencia when 'pix' then 'Pix' else 'Cartão de crédito' end) or coalesce(r.planilha_campos->>'col_2026120802','') is distinct from coreos then raise exception 'Solicitação já enviada com outros dados.';end if;
  return jsonb_build_object('ok',true,'reutilizado',true);
 end if;
 if exists(select 1 from public.gf_contratacao_form_respostas where evento_contratacao_id=e.id and responsavel_whatsapp=tel and lower(btrim(bailarina_nome))=lower(bailarino) and experiencia_original=pacote.nome and arquivado_em is null and pagamento_situacao<>'cancelado') then raise exception 'Já existe uma solicitação para esta experiência. Fale com a Grand Focus para alterar.';end if;
 insert into public.gf_contratacao_form_respostas(evento_contratacao_id,origem_chave,origem,origem_linha,respondido_em,responsavel_nome,responsavel_whatsapp,bailarina_nome,modalidade_original,experiencia_original,valor_informado_centavos,pagamento_preferido,pagamento_situacao,pagamento_declarado,responsavel_confirmou,condicoes_confirmadas,observacao_origem,planilha_campos)
 values(e.id,'uftm-2026:'||p_idempotencia::text,'formulario_site',(select coalesce(max(origem_linha),0)+1 from public.gf_contratacao_form_respostas where evento_contratacao_id=e.id),now(),nome,tel,bailarino,grupo,pacote.nome,valor,case preferencia when 'pix' then 'Pix' else 'Cartão de crédito' end,'pendente',pago,true,true,'Contratação manual. Coreografias: '||coreos,extras) returning * into r;
 insert into public.gf_contratacao_auditoria(evento_contratacao_id,acao,detalhes) values(e.id,'uftm_solicitacao_recebida',jsonb_build_object('resposta_id',r.id,'termos_versao',e.termos_versao,'termos_conteudo',e.termos_conteudo,'privacidade_versao',e.privacidade_versao,'privacidade_conteudo',e.privacidade_conteudo,'para',para,'aceite',true,'autorizacao_imagem',false));
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function public.gf_uftm_solicitar(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.gf_uftm_solicitar(text,jsonb,uuid) to service_role;

create or replace function public.gf_uftm_admin_publicar(p_slug text,p_usuario uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare e public.gf_contratacao_eventos%rowtype;
begin
 if p_slug is distinct from 'festival-de-danca-uftm-2026' or p_usuario is null or not exists(select 1 from public.perfis where user_id=p_usuario and role in ('admin','super_admin')) then raise exception 'Ação não autorizada.';end if;
 select * into e from public.gf_contratacao_eventos where slug=p_slug for update;
 if not found or e.status='encerrado' or e.oculto_em is not null then raise exception 'Campanha indisponível.';end if;
 if e.data_evento is distinct from date '2026-12-08' or nullif(btrim(e.local),'') is null or length(coalesce(e.termos_conteudo,''))<100 or length(coalesce(e.privacidade_conteudo,''))<100 or nullif(btrim(e.fornecedor_documento),'') is null then raise exception 'Revise dados e termos da campanha.';end if;
 if (select count(*) from public.gf_contratacao_pacotes p where p.evento_contratacao_id=e.id and p.ativo and (p.codigo,p.preco_centavos) in (('palco',4900),('miniensaio',7900),('completa',9900)))<>3 or (select count(*) from public.gf_contratacao_pacotes p where p.evento_contratacao_id=e.id and p.ativo)<>3 then raise exception 'Confira os três pacotes.';end if;
 update public.gf_contratacao_eventos set status='publicado',publicado_em=coalesce(publicado_em,now()),atualizado_em=now() where id=e.id;
 insert into public.gf_contratacao_auditoria(evento_contratacao_id,usuario_id,acao,detalhes) values(e.id,p_usuario,'uftm_publicado_sem_checkout',jsonb_build_object('checkout_automatico',false,'agendamento_publico',false));
 return jsonb_build_object('ok',true,'status','publicado');
end;$$;
revoke all on function public.gf_uftm_admin_publicar(text,uuid) from public,anon,authenticated;
grant execute on function public.gf_uftm_admin_publicar(text,uuid) to service_role;

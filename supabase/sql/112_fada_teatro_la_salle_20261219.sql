-- Fada Acucarada: Teatro La Salle, 19 December 2026. Reuses historical campaign, preserves all old bookings.
-- Update gf_natal_listar_inicios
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
   where h.evento_contratacao_id=v_evento.id and h.dia=date '2026-12-19'
     and (h.dia+h.inicio)>(now() at time zone 'America/Sao_Paulo')
     and (p_preview or h.ativo)
  ),'[]'::jsonb));
end;$function$;

-- Update gf_natal_reservar_temporariamente
CREATE OR REPLACE FUNCTION public.gf_natal_reservar_temporariamente(p_slug text, p_horario uuid, p_quantidade integer, p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_evento public.gf_contratacao_eventos%rowtype;
 v_hold public.gf_natal_holds%rowtype;v_expira timestamptz;v_inicio public.gf_contratacao_horarios%rowtype;
begin
 if p_slug<>'natal-fada-acucarada-2026' or p_token is null or p_horario is null
    or p_quantidade not between 1 and 4 then raise exception 'Reserva inválida.';end if;
 select * into v_evento from public.gf_contratacao_eventos where slug=p_slug for update;
 if not found or v_evento.status<>'publicado' or v_evento.vendas_encerram_em is null or v_evento.vendas_encerram_em<=now() then raise exception 'A agenda ainda não foi aberta ou foi encerrada.';end if;
 if not exists(select 1 from public.gf_contratacao_horarios h where h.id=p_horario
   and h.evento_contratacao_id=v_evento.id and h.dia=date '2026-12-19'
   and (h.dia+h.inicio)>(now() at time zone 'America/Sao_Paulo') and h.ativo)
 then raise exception 'Horário indisponível para o ensaio de 19/12.';end if;
 select * into v_hold from public.gf_natal_holds where token=p_token for update;
 if found and (v_hold.evento_contratacao_id<>v_evento.id or v_hold.status='convertido') then
  raise exception 'Essa reserva já foi concluída. Inicie um novo agendamento.';end if;
 if not public.gf_natal_intervalo_livre(v_evento.id,p_horario,p_quantidade,p_token,null) then
  raise exception 'Esse horário não comporta mais a sessão da sua família. Escolha outra opção.';end if;
 v_expira:=case
   when found and v_hold.status='ativo' and v_hold.expira_em>now() then v_hold.expira_em
   else now()+interval '10 minutes' end;
 if found then
   update public.gf_natal_holds set horario_id=p_horario,quantidade_alunos=p_quantidade,
     expira_em=v_expira,status='ativo',resposta_id=null where token=p_token;
 else
   insert into public.gf_natal_holds(token,evento_contratacao_id,horario_id,quantidade_alunos,expira_em)
   values(p_token,v_evento.id,p_horario,p_quantidade,v_expira);
 end if;
 select * into v_inicio from public.gf_contratacao_horarios where id=p_horario;
 return jsonb_build_object('ok',true,'horario_id',p_horario,
  'dia',v_inicio.dia,'inicio',to_char(v_inicio.inicio,'HH24:MI'),
  'duracao_minutos',p_quantidade*15,'expira_em',v_expira,'server_now',now());
end;$function$;

-- Update gf_natal_solicitar_horario
CREATE OR REPLACE FUNCTION public.gf_natal_solicitar_horario(p_slug text, p_horario uuid, p_nome text, p_whatsapp text, p_email text, p_alunos jsonb, p_pagamento text, p_meio text, p_data_pagamento date, p_familia text, p_observacao text, p_idempotencia uuid, p_aceite boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_evento public.gf_contratacao_eventos%rowtype;
 v_slot public.gf_contratacao_horarios%rowtype;
 v_item jsonb;v_nome text;v_turma text;v_nomes text[]:=array[]::text[];
 v_count integer;v_ocupados integer;v_preco integer;v_tel text;v_key text;
 v_existing public.gf_contratacao_form_respostas%rowtype;
 v_hold public.gf_natal_holds%rowtype;
 v_id uuid;
begin
 if p_slug<>'natal-fada-acucarada-2026' or p_aceite is distinct from true
 then raise exception 'O cadastro de Natal não está disponível.';end if;
 if p_idempotencia is null or p_horario is null or p_pagamento not in ('ja_paguei','a_pagar')
  or nullif(btrim(p_nome),'') is null or length(btrim(p_nome)) not between 5 and 120
  or p_alunos is null or jsonb_typeof(p_alunos)<>'array'
  or jsonb_array_length(p_alunos) not between 1 and 4
  or length(coalesce(p_email,''))>180
  or length(coalesce(p_observacao,''))>1000 or length(coalesce(p_familia,''))>250 then
    raise exception 'Revise os dados de identificação da família.';end if;
 if p_email<>'' and p_email is not null and p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 then raise exception 'E-mail inválido.';end if;
 v_tel:=regexp_replace(coalesce(p_whatsapp,''),'[^0-9]','','g');
 if length(v_tel) not between 10 and 13 then raise exception 'Informe WhatsApp com DDD.';end if;
 if p_pagamento='ja_paguei' and p_meio not in ('pix','credito','outro','nao_sei','')
 then raise exception 'Meio de pagamento inválido.';end if;
 for v_item in select value from jsonb_array_elements(p_alunos) loop
  v_nome:=btrim(coalesce(v_item->>'nome',''));
  v_turma:=btrim(coalesce(v_item->>'turma',''));
  if length(v_nome) not between 3 and 120 or length(v_turma)>80 then
   raise exception 'Informe nome completo e turma válida para cada aluno.';end if;
  v_nomes:=array_append(v_nomes,v_nome);
 end loop;
 v_count:=jsonb_array_length(p_alunos);
 v_preco:=case v_count when 1 then 8000 when 2 then 14500 when 3 then 21500 else 28500 end;
 select * into v_evento from public.gf_contratacao_eventos where slug=p_slug for update;
 if not found or v_evento.status<>'publicado' then
  raise exception 'O agendamento ainda não foi liberado.';end if;
 v_key:='fada-natal-2026:'||p_idempotencia::text;
 select * into v_existing from public.gf_contratacao_form_respostas
 where evento_contratacao_id=v_evento.id and origem_chave=v_key;
 if found then
  if regexp_replace(v_existing.responsavel_whatsapp,'[^0-9]','','g')<>v_tel then
   raise exception 'Identificador de solicitação já utilizado.';end if;
  return jsonb_build_object('ok',true,'codigo',left(v_existing.id::text,8),
   'valor_centavos',v_existing.valor_informado_centavos,
   'ja_pago_declarado',v_existing.pagamento_declarado='ja_paguei',
   'reutilizado',true);
 end if;
 select * into v_slot from public.gf_contratacao_horarios
 where id=p_horario and evento_contratacao_id=v_evento.id and ativo=true for update;
 if not found then raise exception 'Horário indisponível. Escolha outro.';end if;
 if v_slot.dia<>date '2026-12-19' or
    (v_slot.dia+v_slot.inicio)<=(now() at time zone 'America/Sao_Paulo')
 then raise exception 'Data ou horário indisponível para o ensaio de 19/12.';end if;
 -- A trava do evento serializa a conversão e novas pré-reservas.
 select * into v_hold from public.gf_natal_holds
  where token=p_idempotencia and evento_contratacao_id=v_evento.id for update;
 if not found or v_hold.status<>'ativo' or v_hold.expira_em<=now()
   or v_hold.horario_id<>p_horario or v_hold.quantidade_alunos<>v_count then
  raise exception 'A reserva de 10 minutos expirou ou foi alterada. Escolha um horário novamente.';
 end if;
 if not public.gf_natal_intervalo_livre(v_evento.id,p_horario,v_count,p_idempotencia,null) then
  raise exception 'Esse horário não está mais disponível para todos os alunos. Escolha outro.';
 end if;
 insert into public.gf_contratacao_form_respostas (
  evento_contratacao_id,origem_chave,origem,origem_linha,respondido_em,
  responsavel_nome,responsavel_whatsapp,email_responsavel,bailarina_nome,
  modalidade_original,experiencia_original,valor_informado_centavos,
  pagamento_preferido,pagamento_declarado,pagamento_situacao,
  observacao_origem,horario_id,agendamento_status,agendamento_expira_em,alunos_inscritos,
  responsavel_confirmou,condicoes_confirmadas
 ) values (
  v_evento.id,v_key,'formulario_site',nextval('public.gf_natal_registros_seq'),now(),
  btrim(p_nome),v_tel,nullif(btrim(coalesce(p_email,'')),''),
  left(array_to_string(v_nomes,', '),180),nullif(btrim(coalesce(p_familia,'')),''),
  'Especial Fotográfico de Natal · '||v_count||' aluno(s)',
  v_preco,
  case when p_pagamento='ja_paguei' then 'Pagamento anterior declarado: '||coalesce(p_meio,'não informado')
       else 'Ainda não pagou' end,
  p_pagamento,
  case when p_pagamento='ja_paguei' then 'nao_conferido' else 'pendente' end,
  'Horário solicitado: '||to_char(v_slot.dia,'DD/MM/YYYY')||' '||to_char(v_slot.inicio,'HH24:MI')||
  ' • Aguardando confirmação da equipe. '||
  'Alunos: '||array_to_string(v_nomes,', ')||
  case when p_data_pagamento is not null then ' • Pagou em '||to_char(p_data_pagamento,'DD/MM/YYYY') else '' end||
  case when nullif(btrim(coalesce(p_observacao,'')),'') is not null then ' • Observações: '||btrim(p_observacao) else '' end,
  v_slot.id,'solicitado',now()+interval '48 hours',p_alunos,true,true
 ) returning id into v_id;
 update public.gf_natal_holds set status='convertido',resposta_id=v_id
  where token=p_idempotencia and status='ativo';
 return jsonb_build_object('ok',true,'codigo',left(v_id::text,8),'valor_centavos',v_preco,
   'ja_pago_declarado',p_pagamento='ja_paguei',
   'mensagem','Solicitação recebida. O horário depende de confirmação pela Grand Focus.');
end;$function$;

-- Update gf_natal_gerar_horarios
CREATE OR REPLACE FUNCTION public.gf_natal_gerar_horarios(p_slug text, p_dia date, p_inicio time without time zone, p_fim time without time zone, p_duracao integer, p_usuario uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_evento public.gf_contratacao_eventos%rowtype;v_hora time;v_gerados integer:=0;
begin
 if p_usuario is null or not exists(select 1 from public.perfis where user_id=p_usuario and role in ('admin','super_admin'))
 then raise exception 'Acesso administrativo necessário.';end if;
 select * into v_evento from public.gf_contratacao_eventos where slug=p_slug for update;
 if not found or p_slug <> 'natal-fada-acucarada-2026' then raise exception 'Campanha de Natal não encontrada.';end if;
 if v_evento.status='encerrado' then raise exception 'Campanha encerrada.';end if;
 if p_dia<>date '2026-12-19' or p_inicio is null or p_fim is null or p_fim<=p_inicio
    or p_duracao<>15
    or not ((p_inicio>=time '08:30' and p_fim<=time '11:00')
         or (p_inicio>=time '17:30' and p_fim<=time '18:30')) then
   raise exception 'Escolha 19/12, 15 minutos e horários dentro de 8h30–11h ou 17h30–18h30.';
 end if;
 if extract(epoch from (p_fim-p_inicio)) /60 > 720 then
  raise exception 'Um intervalo de agendamento não pode ultrapassar 12 horas.';
 end if;
 v_hora:=p_inicio;
 while v_hora + make_interval(mins=>p_duracao) <= p_fim loop
  -- A linha de evento já está travada com FOR UPDATE: duas edições da agenda
  -- da mesma campanha são serializadas inclusive quando criam horários novos.
  if exists (
   select 1 from public.gf_contratacao_horarios h
   where h.evento_contratacao_id=v_evento.id and h.dia=p_dia
     and h.ativo
     and h.inicio < (v_hora + make_interval(mins=>p_duracao))
     and (h.inicio + make_interval(mins=>h.duracao_minutos)) > v_hora
     and not (h.inicio=v_hora and h.duracao_minutos=p_duracao)
  ) then
   raise exception 'Existe uma sessão que se sobrepõe ao horário %. Revise as faixas de atendimento.',to_char(v_hora,'HH24:MI');
  end if;
  insert into public.gf_contratacao_horarios(evento_contratacao_id,dia,inicio,duracao_minutos,capacidade,ativo)
  values(v_evento.id,p_dia,v_hora,p_duracao,1,true)
  on conflict(evento_contratacao_id,dia,inicio) do nothing;
  if found then v_gerados:=v_gerados+1;end if;
  v_hora:=v_hora+make_interval(mins=>p_duracao);
 end loop;
 if v_gerados=0 then raise exception 'Nenhum horário novo foi criado. Revise os intervalos.';end if;
 insert into public.gf_contratacao_auditoria(evento_contratacao_id,usuario_id,acao,detalhes)
 values(v_evento.id,p_usuario,'horarios_natal_criados',
   jsonb_build_object('dia',p_dia,'inicio',p_inicio,'fim',p_fim,'duracao_minutos',p_duracao,'novos',v_gerados));
 return jsonb_build_object('ok',true,'novos',v_gerados);
end;$function$;

-- Update gf_natal_admin_publicar
CREATE OR REPLACE FUNCTION public.gf_natal_admin_publicar(p_slug text, p_usuario uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 e public.gf_contratacao_eventos%rowtype;
 d text;
 n int;
 invalidos int;
begin
 if p_slug <> 'natal-fada-acucarada-2026' or p_usuario is null
    or not exists(select 1 from public.perfis
     where user_id=p_usuario and role in ('admin','super_admin')) then
   raise exception 'Apenas a equipe administrativa pode publicar o Natal.';
 end if;
 select * into e from public.gf_contratacao_eventos
  where slug=p_slug for update;
 if not found then raise exception 'Campanha não encontrada.';end if;
 if e.status='encerrado' then raise exception 'A campanha encerrada não pode ser reaberta.';end if;
 if e.escola_id is null or e.evento_id is null or
  e.data_evento<>date '2026-12-19' or
  nullif(btrim(e.local),'') is null
 then raise exception 'Confira escola, evento, data e local antes de publicar.';end if;
 if e.vendas_encerram_em is null or e.vendas_encerram_em<=now()
    or e.vendas_encerram_em>make_timestamptz(2026,12,19,18,30,0,'America/Sao_Paulo')
 then raise exception 'Configure um prazo futuro, até 19/12 às 18h30.';end if;
 if e.whatsapp_atendimento is null or
  length(regexp_replace(e.whatsapp_atendimento,'[^0-9]','','g')) not between 10 and 13
 then raise exception 'Informe WhatsApp de atendimento válido.';end if;
 d:=regexp_replace(coalesce(e.fornecedor_documento,''),'[^0-9]','','g');
 if nullif(btrim(e.fornecedor_nome),'') is null or length(d) not between 11 and 14
   or coalesce(e.fornecedor_email,'') !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
 then raise exception 'Complete os dados válidos do fornecedor (nome, CPF/CNPJ e e-mail).';end if;
 if nullif(btrim(e.termos_versao),'') is null or length(coalesce(e.termos_conteudo,''))<100
   or nullif(btrim(e.privacidade_versao),'') is null
   or length(coalesce(e.privacidade_conteudo,''))<100
   or coalesce(e.privacidade_url,'')!~'^https://[^[:space:]]+$'
 then raise exception 'Preencha os termos da experiência e a política de privacidade antes de publicar.';end if;
 if e.autorizacao_imagem_conteudo is not null and e.autorizacao_imagem_versao is null
 then raise exception 'Identifique a versão do documento de autorização de imagem.';end if;
 select count(*),count(*) filter(where duracao_minutos<>15 or capacidade<>1
  or not ((inicio>=time '08:30' and inicio<=time '10:45')
  or (inicio>=time '17:30' and inicio<=time '18:15')))
 into n,invalidos from public.gf_contratacao_horarios
 where evento_contratacao_id=e.id and ativo and dia=date '2026-12-19';
 if n<2 or invalidos>0 then raise exception 'Revise os horários do dia 19/12.';end if;
 update public.gf_contratacao_eventos set status='publicado',
  publicado_em=coalesce(publicado_em,now()),atualizado_em=now()
 where id=e.id;
 insert into public.gf_contratacao_auditoria(evento_contratacao_id,usuario_id,acao,detalhes)
 values(e.id,p_usuario,'natal_publicado_sem_checkout',jsonb_build_object('horarios_ativos',n));
 return jsonb_build_object('ok',true,'status','publicado','modo','agendamento_com_pagamento_manual');
end;$function$;

-- New slots are additional records, leaving all 12/13 slots and responses unchanged.
insert into public.gf_contratacao_horarios(evento_contratacao_id,dia,inicio,duracao_minutos,capacidade,ativo)
select e.id,date '2026-12-19',h.hora,15,1,true
from public.gf_contratacao_eventos e
cross join lateral (
select gs::time as hora from generate_series(timestamp '2026-12-19 08:30',timestamp '2026-12-19 10:45',interval '15 minutes') gs
union all
select gs::time from generate_series(timestamp '2026-12-19 17:30',timestamp '2026-12-19 18:15',interval '15 minutes') gs
) h
where e.slug='natal-fada-acucarada-2026'
on conflict(evento_contratacao_id,dia,inicio) do nothing;

do $verify19$
declare v_id uuid;v_new int;v_old int;
begin
select id into v_id from public.gf_contratacao_eventos where slug='natal-fada-acucarada-2026' for update;
if v_id is null then raise exception 'Fada não encontrada';end if;
select count(*) into v_new from public.gf_contratacao_horarios where evento_contratacao_id=v_id and dia=date '2026-12-19' and ativo;
select count(*) into v_old from public.gf_contratacao_horarios where evento_contratacao_id=v_id and dia in(date '2026-12-12',date '2026-12-13');
if v_new<>14 or v_old<>76 then raise exception 'Unexpected slots: new %, old %',v_new,v_old;end if;
end;$verify19$;

update public.gf_contratacao_eventos
set nome_publico='Fada Açucarada · Ensaio no Teatro La Salle · 19/12',
 data_evento=date '2026-12-19',
 local='Teatro La Salle — Av. José Pereira Lopes, 252, Vila Prado, São Carlos/SP. Ensaio em 19/12/2026.',
 vendas_encerram_em=make_timestamptz(2026,12,19,18,30,0,'America/Sao_Paulo'),
 termos_versao='2026-12-18-la-salle-v1',
 termos_conteudo=$gf_teatro_20261219$Termos de Contratação — Fada Açucarada no Teatro La Salle — 19/12/2026
Versão 2026-12-18-la-salle-v1

Estes termos se aplicam às sessões fotográficas da Grand Focus Fotografia para a Fada Açucarada, realizadas no Teatro La Salle, em São Carlos/SP, no dia 19 de dezembro de 2026. Leia antes de enviar sua solicitação.

1. Fornecedor e local
69.691.249 ANA PAULA DE OLIVEIRA COSTA (Grand Focus Fotografia), CNPJ 69.691.249/0001-97, e-mail grandfocusfotografia@gmail.com e WhatsApp (34) 99263-2922. O ensaio acontecerá no Teatro La Salle, Av. José Pereira Lopes, 252, Vila Prado, São Carlos/SP. A Escola Fada Açucarada é parceira do evento; o serviço fotográfico e a contratação são realizados pela Grand Focus.

2. Datas e horários
Sábado, 19 de dezembro de 2026: das 8h30 às 11h e das 17h30 às 18h30. Cada bailarina ou aluno participante corresponde a 15 minutos de sessão, reservados consecutivamente para a mesma família (1 aluno: 15 minutos; 2: 30; 3: 45; 4: 60), desde que haja períodos consecutivos disponíveis. A escolha fica sujeita à disponibilidade real e à confirmação da equipe. Agendamentos e contratos anteriores de 12 e 13 de dezembro seguem preservados, sem mudança de data ou cobrança adicional automática.

3. Fotografias e valores
A oferta inclui 10 fotografias digitais tratadas por aluno participante, selecionadas e editadas pela equipe, incluindo retratos com figurino e, quando possível, registros em família, conforme o espaço e a composição disponíveis no teatro. Valores por família: 1 aluno — R$ 80,00; 2 alunos — R$ 145,00; 3 alunos — R$ 215,00; 4 alunos — R$ 285,00. O valor inclui 10 fotografias por aluno; impressões, álbuns e arquivos brutos não estão incluídos. Serão utilizados os figurinos do espetáculo da Escola Fada Açucarada. Serviços de maquiagem e penteados não estão incluídos. Não há promessa de montagem do antigo cenário Jardim Encantado no teatro. As fotos em família, quando realizadas, fazem parte do conjunto contratado e não representam pacote adicional separado.

4. Seleção de horário e confirmação
Ao enviar a solicitação, o sistema confere a disponibilidade e registra os blocos consecutivos necessários para todos os alunos. Se outra família enviar primeiro e ocupar o horário, será necessário escolher outra opção. Após o envio, a inscrição recebe um número de referência e fica pendente de confirmação pela equipe Grand Focus. Não é necessário pagar durante o preenchimento do formulário. A confirmação definitiva do horário será enviada por WhatsApp. Pedidos sem confirmação ou pagamento poderão ser liberados conforme a disponibilidade e os direitos do consumidor.

5. Pagamento e conferência
Nenhuma cobrança é realizada dentro deste formulário. A Grand Focus informará as instruções de pagamento pelo WhatsApp, via Pix ou link de cartão de crédito InfinitePay, sem débito. Pagamento à vista no crédito ou Pix segue o valor informado; eventuais taxas de parcelamento são apresentadas previamente no meio de pagamento. Caso a família já tenha pago, deve selecionar a opção “Já paguei”, para que a equipe confira o pagamento e evite duplicidade. Esta declaração não equivale à confirmação automática do recebimento.

6. Comparecimento e sessão
A família deve comparecer ao Teatro La Salle no horário confirmado, com os figurinos do espetáculo, preparada para a sessão. Recomenda-se chegar com alguns minutos de antecedência. Situações de atraso, remarcação, ausência ou impossibilidade de realização serão tratadas pela equipe conforme a disponibilidade e a legislação aplicável, sem perda de direitos legalmente assegurados. A composição de imagens com familiares respeitará o tempo total reservado.

7. Seleção, edição e entrega
A Grand Focus selecionará e tratará as 10 fotografias digitais por aluno e as disponibilizará pela Galeria Grand Focus, com acesso vitalício para visualizar e baixar as fotografias da sessão. A entrega ocorrerá em até 10 dias corridos após a realização da sessão de 19 de dezembro de 2026, isto é, até 29 de dezembro de 2026. Em caso de impedimento extraordinário, a equipe entrará em contato com solução adequada, preservados os direitos do consumidor.

8. Cancelamento e arrependimento
Contratações feitas fora do estabelecimento comercial, inclusive pela internet, estão sujeitas ao direito de arrependimento de 7 dias do art. 49 do Código de Defesa do Consumidor, conforme as circunstâncias legalmente aplicáveis. Pedidos de cancelamento, mudança de horário ou reembolso devem ser feitos pelo atendimento. Não há renúncia automática aos direitos legais pelo simples envio deste formulário. Em caso de cancelamento pela Grand Focus, a equipe informará as alternativas ou restituição cabível.

9. Privacidade e imagem de menores
Os dados de responsáveis e alunos são utilizados para identificação, agendamento, atendimento, conferência de pagamento e entrega das fotografias, conforme a Política de Privacidade em https://galeria.grandfocus.com.br/contratar/fada-natal/privacidade-jardim-encantado.html. Inscrições de crianças e adolescentes devem ser realizadas por responsável legal ou pessoa autorizada, preservado o melhor interesse do menor. O contrato não concede autorização automática de divulgação de imagem em publicidade, redes sociais ou portfólio; essa autorização, se solicitada, será independente e opcional.

10. Atendimento
Dúvidas, pedidos de correção, cancelamento ou questões de entrega: grandfocusfotografia@gmail.com ou WhatsApp (34) 99263-2922. A família deve conferir dados, preços, duração e políticas antes de finalizar a solicitação.
$gf_teatro_20261219$,
 status='publicado', oculto_em=null, oculto_por=null,
 atualizado_em=now()
where slug='natal-fada-acucarada-2026';

insert into public.gf_contratacao_auditoria(evento_contratacao_id,acao,detalhes)
select id,'fada_teatro_la_salle_19dez_reabertura',
 jsonb_build_object('dia','2026-12-19','local','Teatro La Salle — São Carlos',
 'manha','08:30-11:00','fim_tarde','17:30-18:30','duracao_minutos',15,'novas_vagas',14,
 'preco_um_aluno_centavos',8000,'historico_preservado',true)
from public.gf_contratacao_eventos where slug='natal-fada-acucarada-2026';

do $check19$
declare v_e public.gf_contratacao_eventos%rowtype;v_res jsonb;
begin
select * into v_e from public.gf_contratacao_eventos where slug='natal-fada-acucarada-2026';
if v_e.status<>'publicado' or v_e.data_evento<>date '2026-12-19' or v_e.termos_versao<>'2026-12-18-la-salle-v1' then raise exception 'Fada reactivation mismatch';end if;
v_res:=public.gf_natal_listar_inicios('natal-fada-acucarada-2026',1,null,false);
if (v_res->>'disponivel')<>'true' or jsonb_array_length(v_res->'horarios')<>14 then raise exception 'Expected 14 new slots, got %',v_res;end if;
end;$check19$;

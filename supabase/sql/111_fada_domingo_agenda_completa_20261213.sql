-- Ampliar domingo 13/12/2026 para as mesmas faixas de sabado, preservando reservas existentes.
-- O campo ativo de sabado NAO e copiado: bloqueios dos professores sao exclusivos de sabado.
do $expand$
declare
  v_id uuid;
  v_status text;
  v_new integer;
  v_old integer;
  v_total integer;
  v_original_deadline timestamptz;
begin
  select id,status,vendas_encerram_em into v_id,v_status,v_original_deadline
  from public.gf_contratacao_eventos where slug='natal-fada-acucarada-2026' for update;
  if v_id is null or v_status<>'publicado' then
    raise exception 'Campanha Fada Acucarada nao publicada';
  end if;
  select count(*) into v_total from public.gf_contratacao_horarios
    where evento_contratacao_id=v_id and dia='2026-12-12'::date;
  if v_total<>38 then raise exception 'Grade de sabado inesperada (% horarios); nao alterar',v_total;end if;
  select count(*) into v_old from public.gf_contratacao_horarios
    where evento_contratacao_id=v_id and dia='2026-12-13'::date;
  if v_old<>15 then raise exception 'Grade de domingo mudou (% horarios); revisar antes',v_old;end if;
  insert into public.gf_contratacao_horarios(evento_contratacao_id,dia,inicio,duracao_minutos,capacidade,ativo)
    select v_id,'2026-12-13'::date,s.inicio,s.duracao_minutos,s.capacidade,true
    from public.gf_contratacao_horarios s
    where s.evento_contratacao_id=v_id and s.dia='2026-12-12'::date
      and s.duracao_minutos=15 and s.capacidade=1
    on conflict(evento_contratacao_id,dia,inicio) do nothing;
  get diagnostics v_new=row_count;
  if v_new<>23 then raise exception 'Esperados 23 novos horarios domingo, criados %',v_new;end if;
  select count(*) into v_total from public.gf_contratacao_horarios
    where evento_contratacao_id=v_id and dia='2026-12-13'::date and ativo and duracao_minutos=15;
  if v_total<>38 then raise exception 'Grade domingo incompleta, % de 38',v_total;end if;
  update public.gf_contratacao_eventos set
    vendas_encerram_em=make_timestamptz(2026,12,13,17,30,0,'America/Sao_Paulo'),
    termos_versao='2026-12-07-jardim-v3',
    termos_conteudo=$gf_terms$Termos de Contratação — Jardim Encantado 2026 — Especial Fotográfico de Dança
Versão 2026-12-07-jardim-v3

Estes termos se aplicam às sessões fotográficas Jardim Encantado realizadas pela Grand Focus Fotografia em parceria com o Estúdio Fada Açucarada. Leia antes de enviar sua solicitação.

1. Fornecedor e local
69.691.249 ANA PAULA DE OLIVEIRA COSTA (Grand Focus Fotografia), CNPJ 69.691.249/0001-97, e-mail grandfocusfotografia@gmail.com e WhatsApp (34) 99263-2922. O ensaio acontecerá no Estúdio Fada Açucarada, Rua Santa Iria, 736, Centro, Ibaté/SP. O estúdio é o local parceiro da sessão; o atendimento fotográfico e a contratação descrita nesta página são realizados pela Grand Focus.

2. Datas e horários
Sábado, 12 de dezembro de 2026: 8h às 12h45 e 13h às 17h45. Domingo, 13 de dezembro de 2026: 8h às 12h45 e 13h às 17h45. A família escolhe um único horário inicial. Cada bailarina ou aluno participante corresponde a 15 minutos de sessão, reservados consecutivamente para a mesma família (1 aluno: 15 minutos; 2: 30; 3: 45; 4: 60). A disponibilidade efetiva depende dos horários restantes na agenda. Contratações feitas antes da atualização da proposta mantêm seus dados, valores e horários. A eventual alteração de ambientação para essas famílias será tratada individualmente, sem exigência de novo cadastro ou novo pagamento.

3. Fotografias e valores
A oferta inclui 10 fotografias digitais tratadas por aluno participante, selecionadas e tratadas pela equipe, contemplando retratos individuais com figurino, registros em família e registros no cenário inspirado em um Jardim Encantado, conforme a composição realizada. Valores por família: 1 aluno — R$ 80,00; 2 alunos — R$ 145,00; 3 alunos — R$ 215,00; 4 alunos — R$ 285,00. O valor inclui as 10 fotografias por aluno; impressões, álbuns e arquivos brutos não estão incluídos. Para as fotografias, serão utilizados os figurinos do espetáculo, que os bailarinos receberão da Escola Fada Açucarada. Serviços de maquiagem e penteados não estão incluídos. O cenário é inspirado em um Jardim Encantado; os detalhes da ambientação física não são garantidos antes da preparação. Fotografias em família fazem parte do conjunto contratado e não representam um pacote adicional separado.

4. Seleção de horário e confirmação
A escolha do horário no formulário é apenas uma preferência e não inicia cronômetro. Quando a família envia a solicitação, o sistema confere a disponibilidade e registra juntos os blocos necessários para todos os alunos. Se outra família enviar primeiro e ocupar o horário, será necessário escolher outro. Após o envio, o pedido recebe um número de referência e o período fica solicitado por até 48 horas, aguardando pagamento ou conferência pela equipe da Grand Focus. Não é necessário pagar durante o preenchimento do formulário. O agendamento definitivo depende da confirmação da equipe, enviada pelo WhatsApp. Solicitações não regularizadas poderão ser liberadas após o prazo operacional, sempre respeitando pagamentos já comprovados e os direitos do consumidor.

5. Pagamento e conferência
Nenhuma cobrança é realizada dentro deste formulário. A Grand Focus comunicará as instruções pelos canais de atendimento, podendo receber por Pix ou por link de cartão de crédito InfinitePay. O link não aceita cartão de débito. Pagamento à vista no crédito ou Pix segue o valor informado; eventuais taxas de parcelamento são apresentadas previamente no meio de pagamento. Caso a família já tenha pago, deverá selecionar a opção “Já paguei” para que a equipe confira o pagamento anterior antes de solicitar qualquer valor. Essa declaração não equivale a comprovante ou pagamento confirmado.

6. Comparecimento e sessão
A família deve comparecer no horário agendado, com os figurinos do espetáculo recebidos da Escola Fada Açucarada, e estar preparada para a sessão. Recomenda-se chegar com alguns minutos de antecedência. Situações de atraso, remarcação, ausência ou impossibilidade de realização serão tratadas pela equipe conforme a disponibilidade e a legislação aplicável, sem perda dos direitos legalmente assegurados. A participação de familiares e a composição das imagens devem respeitar o tempo total do horário reservado.

7. Seleção, edição e entrega
A Grand Focus fará a seleção e o tratamento das fotografias e disponibilizará os 10 fotografias digitais tratadas por aluno pela Galeria Grand Focus, com acesso vitalício para visualizar e baixar as fotografias, com instruções enviadas ao contato cadastrado. A entrega ocorrerá em até 10 dias corridos após a realização da sessão, ou seja, até 22 de dezembro para os ensaios do dia 12 e até 23 de dezembro para os do dia 13. Se ocorrer algum impedimento extraordinário, a equipe entrará em contato para oferecer solução adequada, preservados os direitos do consumidor.

8. Cancelamento e arrependimento
Contratações feitas fora do estabelecimento comercial, inclusive pela internet, estão sujeitas ao direito legal de arrependimento de 7 dias previsto no art. 49 do Código de Defesa do Consumidor, observada a legislação aplicável às circunstâncias de cada caso. Pedidos de cancelamento, mudança de horário ou reembolso devem ser feitos pelo atendimento. Não há renúncia automática a direitos legais pelo simples envio do formulário ou realização do ensaio. Em caso de cancelamento do serviço pela Grand Focus, a equipe informará as alternativas ou a restituição cabível.

9. Privacidade e imagem de menores
Os dados de responsáveis e alunos são utilizados para identificação, agendamento, atendimento, eventual conferência de pagamento e entrega das fotografias, conforme a Política de Privacidade disponível em https://galeria.grandfocus.com.br/contratar/fada-natal/privacidade-jardim-encantado.html. Quando houver criança ou adolescente, a inscrição deverá ser realizada por pai, mãe, responsável legal ou pessoa devidamente autorizada, preservado o melhor interesse do menor. A contratação não concede à Grand Focus autorização automática para divulgar a imagem do aluno em publicidade, redes sociais ou portfólio; eventual autorização de divulgação será independente e opcional.

10. Atendimento
Dúvidas, pedidos de correção, cancelamento ou questões sobre a entrega: grandfocusfotografia@gmail.com ou WhatsApp (34) 99263-2922. A família deve conferir os dados, preços, duração e políticas antes de finalizar a solicitação.$gf_terms$,
    atualizado_em=now()
    where id=v_id;
  insert into public.gf_contratacao_auditoria(evento_contratacao_id,acao,detalhes)
   values(v_id,'fada_domingo_horarios_ampliados',
     jsonb_build_object('dia','2026-12-13','inicio_manha','08:00','fim_manha','12:45',
       'inicio_tarde','13:00','fim_tarde','17:45','novos',v_new,'anteriores',v_old,
       'prazo_anterior',v_original_deadline,'prazo_novo','2026-12-13 17:30 America/Sao_Paulo',
       'reservas_existentes_preservadas',true,'bloqueios_sabado_inalterados',true));
end;$expand$;
-- Alinhar a validacao de publicacao da campanha aos novos horarios de domingo.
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
  e.data_evento<>date '2026-12-12' or
  nullif(btrim(e.local),'') is null
 then raise exception 'Confira escola, evento, data e local antes de publicar.';end if;
 if e.vendas_encerram_em is null or e.vendas_encerram_em<=now()
    or e.vendas_encerram_em>make_timestamptz(2026,12,13,17,45,0,'America/Sao_Paulo')
 then raise exception 'Configure um prazo de inscrições futuro, até 13/12 às 17h45.';end if;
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
 select count(*),count(*) filter(where not ativo or duracao_minutos<>15 or capacidade<>1
   or (dia=date '2026-12-12' and not (
     (inicio>=time '08:00' and inicio<=time '12:30')
     or (inicio>=time '13:00' and inicio<=time '17:30')))
   or (dia=date '2026-12-13' and not ((inicio>=time '08:00' and inicio<=time '12:30') or (inicio>=time '13:00' and inicio<=time '17:30')))
   or dia not in (date '2026-12-12',date '2026-12-13'))
 into n,invalidos from public.gf_contratacao_horarios where evento_contratacao_id=e.id and ativo;
 if n<2 or invalidos>0
    or not exists(select 1 from public.gf_contratacao_horarios where evento_contratacao_id=e.id and ativo and dia=date '2026-12-12')
    or not exists(select 1 from public.gf_contratacao_horarios where evento_contratacao_id=e.id and ativo and dia=date '2026-12-13')
 then raise exception 'Revise os horários de 15 minutos de sábado e domingo antes de publicar.';end if;
 update public.gf_contratacao_eventos set status='publicado',
  publicado_em=coalesce(publicado_em,now()),atualizado_em=now()
 where id=e.id;
 insert into public.gf_contratacao_auditoria(evento_contratacao_id,usuario_id,acao,detalhes)
 values(e.id,p_usuario,'natal_publicado_sem_checkout',jsonb_build_object('horarios_ativos',n));
 return jsonb_build_object('ok',true,'status','publicado','modo','agendamento_com_pagamento_manual');
end;$function$
;

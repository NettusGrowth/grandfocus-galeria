-- Grand Focus Studio / Central de Conteudo
-- Additive migration only. Existing gallery/auth/storage tables remain untouched.
-- Intended rollout: preview frontend first, then apply this migration, then enable the frontend.

create table if not exists public.gf_conteudo_projetos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas(id) on delete restrict,
  nome text not null check (length(btrim(nome)) between 3 and 180),
  descricao text,
  ativo boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid references public.perfis(user_id) on delete set null,
  unique (escola_id, nome)
);

create table if not exists public.gf_conteudo_acessos (
  projeto_id uuid not null references public.gf_conteudo_projetos(id) on delete cascade,
  user_id uuid not null references public.perfis(user_id) on delete cascade,
  permitir_previa boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (projeto_id, user_id)
);

create table if not exists public.gf_conteudo_publicacoes (
  id uuid primary key default gen_random_uuid(),
  projeto_id uuid not null references public.gf_conteudo_projetos(id) on delete cascade,
  titulo text not null check (length(btrim(titulo)) between 2 and 220),
  subtitulo text,
  campanha text,
  descricao text,
  objetivo text,
  perfil_destino text not null default 'escola'
    check (perfil_destino in ('escola', 'pessoal', 'ambos')),
  formato text not null default 'carrossel'
    check (formato in ('carrossel', 'fotografia', 'stories', 'reels', 'outro')),
  legenda text,
  hashtags text,
  orientacao_imagens text,
  orientacao_capa text,
  data_sugerida date,
  creditos text not null default 'Grand Focus Fotografia',
  colaboracao boolean not null default false,
  colaboradores text,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'em_producao', 'disponivel', 'publicado', 'arquivado')),
  mostrar_previa boolean not null default false,
  capa_foto_id uuid references public.fotos(id) on delete set null,
  ordem integer not null default 100,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  disponibilizado_em timestamptz
);

create table if not exists public.gf_conteudo_fotos (
  publicacao_id uuid not null references public.gf_conteudo_publicacoes(id) on delete cascade,
  foto_id uuid not null references public.fotos(id) on delete cascade,
  ordem integer not null default 100,
  criado_em timestamptz not null default now(),
  primary key (publicacao_id, foto_id)
);

create index if not exists idx_gf_conteudo_projetos_escola on public.gf_conteudo_projetos(escola_id);
create index if not exists idx_gf_conteudo_acessos_usuario on public.gf_conteudo_acessos(user_id, projeto_id);
create index if not exists idx_gf_conteudo_publicacoes_projeto on public.gf_conteudo_publicacoes(projeto_id, status, ordem);
create index if not exists idx_gf_conteudo_publicacoes_data on public.gf_conteudo_publicacoes(data_sugerida);
create index if not exists idx_gf_conteudo_fotos_ordem on public.gf_conteudo_fotos(publicacao_id, ordem);
create index if not exists idx_gf_conteudo_fotos_id on public.gf_conteudo_fotos(foto_id);

create or replace function public.gf_conteudo_admin()
returns boolean
language sql stable security invoker
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.perfis
    where user_id = (select auth.uid()) and role in ('admin', 'super_admin')
  );
$$;

create or replace function public.gf_conteudo_touch()
returns trigger
language plpgsql security invoker
set search_path = public, pg_temp
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists gf_conteudo_projetos_touch on public.gf_conteudo_projetos;
create trigger gf_conteudo_projetos_touch before update on public.gf_conteudo_projetos
for each row execute function public.gf_conteudo_touch();
drop trigger if exists gf_conteudo_publicacoes_touch on public.gf_conteudo_publicacoes;
create trigger gf_conteudo_publicacoes_touch before update on public.gf_conteudo_publicacoes
for each row execute function public.gf_conteudo_touch();

alter table public.gf_conteudo_projetos enable row level security;
alter table public.gf_conteudo_acessos enable row level security;
alter table public.gf_conteudo_publicacoes enable row level security;
alter table public.gf_conteudo_fotos enable row level security;

-- Only the verified admin/super-admin may write anything. Normal clients
-- receive SELECT-only permissions based on explicit project grants.
drop policy if exists gf_conteudo_projetos_admin on public.gf_conteudo_projetos;
create policy gf_conteudo_projetos_admin on public.gf_conteudo_projetos
for all to authenticated using ((select public.gf_conteudo_admin()))
with check ((select public.gf_conteudo_admin()));

drop policy if exists gf_conteudo_projetos_cliente on public.gf_conteudo_projetos;
create policy gf_conteudo_projetos_cliente on public.gf_conteudo_projetos
for select to authenticated using (
  ativo = true and exists (
    select 1 from public.gf_conteudo_acessos a
    where a.projeto_id = gf_conteudo_projetos.id and a.user_id = (select auth.uid())
  )
);

drop policy if exists gf_conteudo_acessos_admin on public.gf_conteudo_acessos;
create policy gf_conteudo_acessos_admin on public.gf_conteudo_acessos
for all to authenticated using ((select public.gf_conteudo_admin()))
with check ((select public.gf_conteudo_admin()));

drop policy if exists gf_conteudo_acessos_cliente on public.gf_conteudo_acessos;
create policy gf_conteudo_acessos_cliente on public.gf_conteudo_acessos
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists gf_conteudo_publicacoes_admin on public.gf_conteudo_publicacoes;
create policy gf_conteudo_publicacoes_admin on public.gf_conteudo_publicacoes
for all to authenticated using ((select public.gf_conteudo_admin()))
with check ((select public.gf_conteudo_admin()));

drop policy if exists gf_conteudo_publicacoes_cliente on public.gf_conteudo_publicacoes;
create policy gf_conteudo_publicacoes_cliente on public.gf_conteudo_publicacoes
for select to authenticated using (
  (
    status in ('disponivel', 'publicado')
    or (status = 'em_producao' and mostrar_previa = true)
  )
  and exists (
    select 1 from public.gf_conteudo_projetos projeto
    join public.gf_conteudo_acessos acesso on acesso.projeto_id = projeto.id
    where projeto.id = gf_conteudo_publicacoes.projeto_id
      and projeto.ativo = true
      and acesso.user_id = (select auth.uid())
      and (status <> 'em_producao' or acesso.permitir_previa = true)
  )
);

drop policy if exists gf_conteudo_fotos_admin on public.gf_conteudo_fotos;
create policy gf_conteudo_fotos_admin on public.gf_conteudo_fotos
for all to authenticated using ((select public.gf_conteudo_admin()))
with check ((select public.gf_conteudo_admin()));

drop policy if exists gf_conteudo_fotos_cliente on public.gf_conteudo_fotos;
create policy gf_conteudo_fotos_cliente on public.gf_conteudo_fotos
for select to authenticated using (
  exists (
    select 1 from public.gf_conteudo_publicacoes pub
    where pub.id = gf_conteudo_fotos.publicacao_id
  )
  and exists (
    select 1 from public.fotos f
    where f.id = gf_conteudo_fotos.foto_id -- existing photos RLS must also allow this image
  )
);

revoke all on public.gf_conteudo_projetos,public.gf_conteudo_acessos,
  public.gf_conteudo_publicacoes,public.gf_conteudo_fotos from public, anon;
grant select, insert, update, delete on public.gf_conteudo_projetos,
  public.gf_conteudo_acessos,public.gf_conteudo_publicacoes,
  public.gf_conteudo_fotos to authenticated;
revoke all on function public.gf_conteudo_admin() from public, anon;
grant execute on function public.gf_conteudo_admin() to authenticated;

-- Seed the initial client and six private drafts. No photographs are
-- fabricated or linked by this migration. Only matching real IDs are used.
insert into public.gf_conteudo_projetos (escola_id,nome,descricao,ativo,criado_por)
select e.id,
  U&'Jardim Encantado \2014 Planejamento de Conte\00FAdo',
  'Planejamento editorial de fotos e publicacoes para a escola e o perfil pessoal da Daia.',
  true,
  (select user_id from public.perfis where role='super_admin' order by criado_em limit 1)
from public.escolas e
where e.id='df67b29b-8b75-4967-b7dd-3ed9e0613395'::uuid
on conflict (escola_id,nome) do nothing;

insert into public.gf_conteudo_acessos (projeto_id,user_id,permitir_previa)
select projeto.id,perfil.user_id,false
from public.gf_conteudo_projetos projeto
join public.perfis perfil on
  perfil.user_id='af80575a-efd9-481f-9e21-75471fa5d50e'::uuid
  and perfil.escola_id=projeto.escola_id
  and perfil.role='proprietario'
where projeto.escola_id='df67b29b-8b75-4967-b7dd-3ed9e0613395'::uuid
  and projeto.nome=U&'Jardim Encantado \2014 Planejamento de Conte\00FAdo'
on conflict (projeto_id,user_id) do nothing;

-- Seed text uses Unicode escapes so the SQL file remains portable ASCII.
with base(ordem, titulo,perfil,descricao,objetivo,colaboradores) as (
  values
  (1,U&'A mulher por tr\00E1s da Fada A\00E7ucarada','pessoal',
   'Retratos individuais da Daia usando o uniforme da escola.',
   'Posicionamento profissional como professora, diretora e empreendedora.',
   'Fada Acucarada; Grand Focus Fotografia'),
  (2,U&'A magia come\00E7a nos detalhes','escola',
   'Cenario tematico, figurinos, decoracao e aderecos feitos pela mae da Daia.',
   'Valorizar a identidade artistica, o trabalho artesanal e o cuidado com os detalhes.',
   'Daia; Grand Focus Fotografia'),
  (3,'Quem faz a magia acontecer','escola',
   'Daia com a equipe e professoras da Fada Acucarada.',
   'Reconhecimento da equipe, uniao e profissionalismo.',
   'Grand Focus Fotografia'),
  (4,'O verdadeiro significado de ensinar','pessoal',
   'Daia com as alunas durante os ensaios individuais.',
   'Demonstrar vinculo afetivo, confianca e acolhimento da escola.',
   'Fada Acucarada; Grand Focus Fotografia'),
  (5,U&'Minhas ra\00EDzes, minha inspira\00E7\00E3o','pessoal',
   'Daia com sua mae.',
   'Homenagem pessoal e reconhecimento do apoio da mae na trajetoria da escola.',
   ''),
  (6,'Com quem compartilho minhas conquistas','pessoal',
   'Daia com seu marido.',
   'Conteudo pessoal e afetivo de celebracao e parceria.',
   'Marido (opcional)')
)
insert into public.gf_conteudo_publicacoes
  (projeto_id,ordem,titulo,perfil_destino,descricao,objetivo,colaboradores,
   formato,status,creditos,colaboracao)
select p.id,b.ordem,b.titulo,b.perfil,b.descricao,b.objetivo,b.colaboradores,
  case when b.ordem in (2,3,4) then 'carrossel' else 'fotografia' end,
  'rascunho','Grand Focus Fotografia',b.ordem in (1,2,3,4)
from base b
join public.gf_conteudo_projetos p on
  p.escola_id='df67b29b-8b75-4967-b7dd-3ed9e0613395'::uuid
  and p.nome=U&'Jardim Encantado \2014 Planejamento de Conte\00FAdo'
where not exists (
  select 1 from public.gf_conteudo_publicacoes antiga
  where antiga.projeto_id=p.id and antiga.ordem=b.ordem
);


-- Replace media links atomically, without touching original photos.
-- The caller must be an authenticated Grand Focus administrator; invoker
-- security ensures existing RLS rules continue to apply inside this RPC.
create or replace function public.gf_conteudo_salvar_fotos(
  p_publicacao uuid, p_fotos uuid[], p_capa uuid default null
) returns integer
language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  if not public.gf_conteudo_admin() then
    raise exception 'Apenas administradores podem alterar fotografias de conteudo.' using errcode = '42501';
  end if;
  if p_publicacao is null or p_fotos is null or cardinality(p_fotos) > 10000 then
    raise exception 'Selecao de fotografias invalida.' using errcode = '22023';
  end if;
  if not exists(select 1 from public.gf_conteudo_publicacoes where id=p_publicacao) then
    raise exception 'Publicacao nao encontrada.' using errcode = '22023';
  end if;
  if p_capa is not null and not p_capa = any(p_fotos) then
    raise exception 'A capa deve pertencer a selecao de fotografias.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(p_fotos) id
    where id is null or not exists(select 1 from public.fotos f where f.id=id)
  ) then
    raise exception 'Uma ou mais fotografias nao existem.' using errcode = '22023';
  end if;

  delete from public.gf_conteudo_fotos
  where publicacao_id=p_publicacao and not (foto_id=any(p_fotos));

  insert into public.gf_conteudo_fotos(publicacao_id,foto_id,ordem)
  select p_publicacao,src.foto_id,src.ordem::integer
  from (
    select distinct on (id) id as foto_id,ordem
    from unnest(p_fotos) with ordinality as t(id,ordem)
    order by id,ordem
  ) src
  on conflict (publicacao_id,foto_id) do update set ordem=excluded.ordem;

  update public.gf_conteudo_publicacoes
  set capa_foto_id=p_capa
  where id=p_publicacao;

  select count(*) into n from public.gf_conteudo_fotos where publicacao_id=p_publicacao;
  return n;
end;
$$;
revoke all on function public.gf_conteudo_salvar_fotos(uuid,uuid[],uuid) from public, anon;
grant execute on function public.gf_conteudo_salvar_fotos(uuid,uuid[],uuid) to authenticated;

create extension if not exists pgcrypto;

create table if not exists public.rachas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 80),
  status text not null default 'fechado' check (status in ('aberto', 'fechado')),
  atual boolean not null default false,
  created_at timestamptz(6) not null default clock_timestamp(),
  created_by uuid references auth.users(id)
);
alter table public.rachas add column if not exists numero_times integer not null default 4;
alter table public.rachas drop constraint if exists rachas_numero_times_check;
alter table public.rachas add constraint rachas_numero_times_check check (numero_times between 2 and 20);
create unique index if not exists somente_um_racha_atual on public.rachas (atual) where atual;

create table if not exists public.inscricoes (
  id uuid primary key default gen_random_uuid(),
  racha_id uuid not null references public.rachas(id),
  nome text not null check (char_length(nome) between 2 and 80 and nome !~ '[[:cntrl:]]'),
  ordem bigint generated always as identity unique,
  created_at timestamptz(6) not null default clock_timestamp(),
  active boolean not null default true,
  removed_at timestamptz(6),
  removed_by uuid references auth.users(id),
  check ((active and removed_at is null and removed_by is null) or (not active and removed_at is not null and removed_by is not null))
);
alter table public.inscricoes add column if not exists pagamento text not null default 'pendente';
alter table public.inscricoes drop constraint if exists inscricoes_pagamento_check;
alter table public.inscricoes add constraint inscricoes_pagamento_check check (pagamento in ('pendente', 'pago'));
create index if not exists inscricoes_fila_ativa on public.inscricoes (racha_id, ordem) where active;

create table if not exists public.goleiros (
  id uuid primary key default gen_random_uuid(),
  racha_id uuid not null references public.rachas(id),
  nome text not null check (char_length(nome) between 2 and 80 and nome !~ '[[:cntrl:]]'),
  ordem bigint generated always as identity unique,
  created_at timestamptz(6) not null default clock_timestamp(),
  active boolean not null default true,
  removed_at timestamptz(6),
  removed_by uuid references auth.users(id),
  check ((active and removed_at is null and removed_by is null) or (not active and removed_at is not null and removed_by is not null))
);
drop function if exists public.admin_alterar_pagamento_goleiro(uuid,text);
alter table public.goleiros drop column if exists pagamento;
create index if not exists goleiros_ativos on public.goleiros (racha_id, ordem) where active;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz(6) not null default clock_timestamp()
);

create table if not exists public.lista_eventos (
  id bigint generated always as identity primary key,
  created_at timestamptz(6) not null default clock_timestamp()
);
alter table public.lista_eventos drop column if exists racha_id;

alter table public.rachas enable row level security;
alter table public.inscricoes enable row level security;
alter table public.goleiros enable row level security;
alter table public.admin_users enable row level security;
alter table public.lista_eventos enable row level security;
alter table public.rachas force row level security;
alter table public.inscricoes force row level security;
alter table public.goleiros force row level security;
alter table public.admin_users force row level security;
alter table public.lista_eventos force row level security;

revoke all on table public.rachas, public.inscricoes, public.goleiros, public.admin_users, public.lista_eventos from anon, authenticated;
revoke all on sequence public.inscricoes_ordem_seq, public.goleiros_ordem_seq, public.lista_eventos_id_seq from anon, authenticated;
grant select on table public.lista_eventos to anon, authenticated;

drop policy if exists "Eventos publicos podem ser observados" on public.lista_eventos;
create policy "Eventos publicos podem ser observados" on public.lista_eventos for select to anon, authenticated using (true);

create or replace function public.usuario_e_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.admin_users where user_id = auth.uid()) $$;
revoke all on function public.usuario_e_admin() from public, anon, authenticated;

create or replace function public.registrar_evento_lista()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  insert into public.lista_eventos default values;
  return coalesce(new, old);
end $$;

create or replace function public.registrar_evento_racha()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  insert into public.lista_eventos default values;
  return coalesce(new, old);
end $$;

drop trigger if exists rachas_notificam_lista on public.rachas;
create trigger rachas_notificam_lista after insert or update or delete on public.rachas for each row execute function public.registrar_evento_racha();
drop trigger if exists inscricoes_notificam_lista on public.inscricoes;
create trigger inscricoes_notificam_lista after insert or update or delete on public.inscricoes for each row execute function public.registrar_evento_lista();
drop trigger if exists goleiros_notificam_lista on public.goleiros;
create trigger goleiros_notificam_lista after insert or update or delete on public.goleiros for each row execute function public.registrar_evento_lista();
revoke all on function public.registrar_evento_lista() from public, anon, authenticated;
revoke all on function public.registrar_evento_racha() from public, anon, authenticated;

create or replace function public.obter_lista_publica()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare v_racha public.rachas%rowtype; v_result jsonb;
begin
  select * into v_racha from public.rachas where atual limit 1;
  if v_racha.id is null then
    return jsonb_build_object('racha', null, 'listas', jsonb_build_object('goleiros','[]'::jsonb,'titulares','[]'::jsonb,'reservas','[]'::jsonb,'espera','[]'::jsonb), 'consultado_em', clock_timestamp());
  end if;
  with fila as (
    select nome, pagamento, row_number() over (order by ordem)::int as posicao_geral
    from public.inscricoes where racha_id = v_racha.id and active
  ), keeper_list as (
    select nome, row_number() over (order by ordem)::int as posicao
    from public.goleiros where racha_id = v_racha.id and active
  )
  select jsonb_build_object(
    'racha', jsonb_build_object('id', v_racha.id, 'nome', v_racha.nome, 'status', v_racha.status, 'numero_times', v_racha.numero_times),
    'listas', jsonb_build_object(
      'goleiros', coalesce((select jsonb_agg(jsonb_build_object('nome', nome, 'posicao', posicao) order by posicao) from keeper_list), '[]'::jsonb),
      'titulares', coalesce((select jsonb_agg(jsonb_build_object('nome', nome, 'pagamento', pagamento, 'posicao', posicao_geral) order by posicao_geral) from fila where posicao_geral <= v_racha.numero_times * 5), '[]'::jsonb),
      'reservas', coalesce((select jsonb_agg(jsonb_build_object('nome', nome, 'pagamento', pagamento, 'posicao', posicao_geral - (v_racha.numero_times * 5)) order by posicao_geral) from fila where posicao_geral between (v_racha.numero_times * 5) + 1 and (v_racha.numero_times * 6)), '[]'::jsonb),
      'espera', coalesce((select jsonb_agg(jsonb_build_object('nome', nome, 'pagamento', pagamento, 'posicao', posicao_geral - (v_racha.numero_times * 6)) order by posicao_geral) from fila where posicao_geral > v_racha.numero_times * 6), '[]'::jsonb)
    ), 'consultado_em', clock_timestamp()) into v_result;
  return v_result;
end $$;

create or replace function public.realizar_inscricao(p_nome text)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp
as $$
declare v_racha public.rachas%rowtype; v_nome text; v_inscricao public.inscricoes%rowtype; v_posicao int; v_categoria text; v_posicao_categoria int;
begin
  v_nome := regexp_replace(btrim(coalesce(p_nome, '')), '[[:space:]]+', ' ', 'g');
  if char_length(v_nome) < 2 or char_length(v_nome) > 80 or v_nome ~ '[[:cntrl:]]' then raise exception 'NOME_INVALIDO'; end if;
  select * into v_racha from public.rachas where atual limit 1;
  if v_racha.id is null then raise exception 'RACHA_INDISPONIVEL'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_racha.id::text, 0));
  select * into v_racha from public.rachas where id = v_racha.id for update;
  if v_racha.status <> 'aberto' then raise exception 'INSCRICOES_ENCERRADAS'; end if;
  insert into public.inscricoes (racha_id, nome) values (v_racha.id, v_nome) returning * into v_inscricao;
  select count(*)::int into v_posicao from public.inscricoes where racha_id = v_racha.id and active and ordem <= v_inscricao.ordem;
  if v_posicao <= v_racha.numero_times * 5 then v_categoria := 'titular'; v_posicao_categoria := v_posicao;
  elsif v_posicao <= v_racha.numero_times * 6 then v_categoria := 'reserva'; v_posicao_categoria := v_posicao - (v_racha.numero_times * 5);
  else v_categoria := 'espera'; v_posicao_categoria := v_posicao - (v_racha.numero_times * 6); end if;
  return jsonb_build_object('racha_id', v_racha.id, 'nome', v_inscricao.nome, 'categoria', v_categoria, 'posicao', v_posicao_categoria, 'created_at', v_inscricao.created_at);
end $$;

create or replace function public.obter_painel_admin()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare v_racha public.rachas%rowtype; v_result jsonb;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  select * into v_racha from public.rachas where atual limit 1;
  if v_racha.id is null then raise exception 'RACHA_INDISPONIVEL'; end if;
  with fila as (
    select id, nome, ordem, created_at, pagamento, row_number() over (order by ordem)::int as posicao_geral
    from public.inscricoes where racha_id = v_racha.id and active
  ), keeper_list as (
    select id, nome, ordem, created_at, row_number() over (order by ordem)::int as posicao
    from public.goleiros where racha_id = v_racha.id and active
  )
  select jsonb_build_object(
    'racha', jsonb_build_object('id', v_racha.id, 'nome', v_racha.nome, 'status', v_racha.status, 'numero_times', v_racha.numero_times),
    'goleiros', coalesce((select jsonb_agg(to_jsonb(keeper_list) order by posicao) from keeper_list), '[]'::jsonb),
    'listas', jsonb_build_object(
      'titulares', coalesce((select jsonb_agg(to_jsonb(fila) || jsonb_build_object('posicao', posicao_geral) order by posicao_geral) from fila where posicao_geral <= v_racha.numero_times * 5), '[]'::jsonb),
      'reservas', coalesce((select jsonb_agg(to_jsonb(fila) || jsonb_build_object('posicao', posicao_geral - (v_racha.numero_times * 5)) order by posicao_geral) from fila where posicao_geral between (v_racha.numero_times * 5) + 1 and (v_racha.numero_times * 6)), '[]'::jsonb),
      'espera', coalesce((select jsonb_agg(to_jsonb(fila) || jsonb_build_object('posicao', posicao_geral - (v_racha.numero_times * 6)) order by posicao_geral) from fila where posicao_geral > v_racha.numero_times * 6), '[]'::jsonb)
    )) into v_result;
  return v_result;
end $$;

create or replace function public.admin_alterar_status_racha(p_racha_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  if p_status not in ('aberto','fechado') then raise exception 'STATUS_INVALIDO'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_racha_id::text, 0));
  update public.rachas set status = p_status where id = p_racha_id and atual;
  if not found then raise exception 'RACHA_INDISPONIVEL'; end if;
end $$;

drop function if exists public.admin_criar_racha(text);
create or replace function public.admin_criar_racha(p_nome text, p_numero_times integer)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_nome text; v_id uuid;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  v_nome := regexp_replace(btrim(coalesce(p_nome,'')), '[[:space:]]+', ' ', 'g');
  if char_length(v_nome) < 2 or char_length(v_nome) > 80 then raise exception 'NOME_INVALIDO'; end if;
  if p_numero_times is null or p_numero_times not between 2 and 20 then raise exception 'NUMERO_TIMES_INVALIDO'; end if;
  lock table public.rachas in exclusive mode;
  update public.rachas set atual = false, status = 'fechado' where atual;
  insert into public.rachas (nome, numero_times, status, atual, created_by) values (v_nome, p_numero_times, 'fechado', true, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_alterar_numero_times(p_racha_id uuid, p_numero_times integer)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_goleiros_ativos integer;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  if p_numero_times is null or p_numero_times not between 2 and 20 then raise exception 'NUMERO_TIMES_INVALIDO'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_racha_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_racha_id::text, 1));
  if not exists (select 1 from public.rachas where id = p_racha_id and atual) then raise exception 'RACHA_INDISPONIVEL'; end if;
  select count(*)::integer into v_goleiros_ativos from public.goleiros where racha_id = p_racha_id and active;
  if v_goleiros_ativos > p_numero_times then raise exception 'REMOVA_GOLEIROS_EXCEDENTES'; end if;
  update public.rachas set numero_times = p_numero_times where id = p_racha_id and atual;
end $$;

create or replace function public.admin_adicionar_goleiro(p_nome text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_racha_id uuid; v_nome text; v_id uuid; v_limite integer;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  v_nome := regexp_replace(btrim(coalesce(p_nome,'')), '[[:space:]]+', ' ', 'g');
  if char_length(v_nome) < 2 or char_length(v_nome) > 80 then raise exception 'NOME_INVALIDO'; end if;
  select id, numero_times into v_racha_id, v_limite from public.rachas where atual limit 1;
  if v_racha_id is null then raise exception 'RACHA_INDISPONIVEL'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_racha_id::text, 1));
  select numero_times into v_limite from public.rachas where id = v_racha_id and atual;
  if v_limite is null then raise exception 'RACHA_INDISPONIVEL'; end if;
  if (select count(*) from public.goleiros where racha_id = v_racha_id and active) >= v_limite then raise exception 'LIMITE_GOLEIROS'; end if;
  insert into public.goleiros (racha_id, nome) values (v_racha_id, v_nome) returning id into v_id; return v_id;
end $$;

create or replace function public.admin_adicionar_inscricao(p_nome text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_racha_id uuid; v_nome text; v_id uuid;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  v_nome := regexp_replace(btrim(coalesce(p_nome,'')), '[[:space:]]+', ' ', 'g');
  if char_length(v_nome) < 2 or char_length(v_nome) > 80 or v_nome ~ '[[:cntrl:]]' then raise exception 'NOME_INVALIDO'; end if;
  select id into v_racha_id from public.rachas where atual limit 1;
  if v_racha_id is null then raise exception 'RACHA_INDISPONIVEL'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_racha_id::text, 0));
  insert into public.inscricoes (racha_id, nome) values (v_racha_id, v_nome) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_editar_goleiro(p_goleiro_id uuid, p_nome text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_nome text;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  v_nome := regexp_replace(btrim(coalesce(p_nome,'')), '[[:space:]]+', ' ', 'g');
  if char_length(v_nome) < 2 or char_length(v_nome) > 80 then raise exception 'NOME_INVALIDO'; end if;
  update public.goleiros g set nome = v_nome where g.id = p_goleiro_id and g.active and exists (select 1 from public.rachas r where r.id = g.racha_id and r.atual);
  if not found then raise exception 'GOLEIRO_INDISPONIVEL'; end if;
end $$;

create or replace function public.admin_remover_goleiro(p_goleiro_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  update public.goleiros g set active = false, removed_at = clock_timestamp(), removed_by = auth.uid() where g.id = p_goleiro_id and g.active and exists (select 1 from public.rachas r where r.id = g.racha_id and r.atual);
  if not found then raise exception 'GOLEIRO_INDISPONIVEL'; end if;
end $$;

create or replace function public.admin_remover_inscricao(p_inscricao_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_racha_id uuid;
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  select i.racha_id into v_racha_id from public.inscricoes i join public.rachas r on r.id=i.racha_id where i.id=p_inscricao_id and i.active and r.atual;
  if v_racha_id is null then raise exception 'INSCRICAO_INDISPONIVEL'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_racha_id::text, 0));
  update public.inscricoes set active=false, removed_at=clock_timestamp(), removed_by=auth.uid() where id=p_inscricao_id and active;
  if not found then raise exception 'INSCRICAO_INDISPONIVEL'; end if;
end $$;

create or replace function public.admin_alterar_pagamento(p_inscricao_id uuid, p_pagamento text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.usuario_e_admin() then raise exception 'ACESSO_NEGADO'; end if;
  if p_pagamento not in ('pendente', 'pago') then raise exception 'PAGAMENTO_INVALIDO'; end if;
  update public.inscricoes i
  set pagamento = p_pagamento
  where i.id = p_inscricao_id and i.active
    and exists (select 1 from public.rachas r where r.id = i.racha_id and r.atual);
  if not found then raise exception 'INSCRICAO_INDISPONIVEL'; end if;
end $$;

revoke all on function public.obter_lista_publica() from public;
revoke all on function public.realizar_inscricao(text) from public;
revoke all on function public.obter_painel_admin() from public;
revoke all on function public.admin_alterar_status_racha(uuid,text) from public;
revoke all on function public.admin_criar_racha(text,integer) from public;
revoke all on function public.admin_alterar_numero_times(uuid,integer) from public;
revoke all on function public.admin_adicionar_goleiro(text) from public;
revoke all on function public.admin_adicionar_inscricao(text) from public;
revoke all on function public.admin_editar_goleiro(uuid,text) from public;
revoke all on function public.admin_remover_goleiro(uuid) from public;
revoke all on function public.admin_remover_inscricao(uuid) from public;
revoke all on function public.admin_alterar_pagamento(uuid,text) from public;
grant execute on function public.obter_lista_publica() to anon, authenticated;
grant execute on function public.realizar_inscricao(text) to anon, authenticated;
grant execute on function public.obter_painel_admin() to authenticated;
grant execute on function public.admin_alterar_status_racha(uuid,text) to authenticated;
grant execute on function public.admin_criar_racha(text,integer) to authenticated;
grant execute on function public.admin_alterar_numero_times(uuid,integer) to authenticated;
grant execute on function public.admin_adicionar_goleiro(text) to authenticated;
grant execute on function public.admin_adicionar_inscricao(text) to authenticated;
grant execute on function public.admin_editar_goleiro(uuid,text) to authenticated;
grant execute on function public.admin_remover_goleiro(uuid) to authenticated;
grant execute on function public.admin_remover_inscricao(uuid) to authenticated;
grant execute on function public.admin_alterar_pagamento(uuid,text) to authenticated;

insert into public.rachas (nome, status, atual)
select 'Racha 01', 'fechado', true where not exists (select 1 from public.rachas);

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='lista_eventos') then
    alter publication supabase_realtime add table public.lista_eventos;
  end if;
end $$;

do $$ declare v_policy record; begin
  if to_regclass('public.respostas_pesquisa') is not null then
    execute 'revoke all on table public.respostas_pesquisa from anon, authenticated';
    execute 'alter table public.respostas_pesquisa enable row level security';
    execute 'alter table public.respostas_pesquisa force row level security';
    for v_policy in select policyname from pg_policies where schemaname='public' and tablename='respostas_pesquisa' loop
      execute format('drop policy %I on public.respostas_pesquisa', v_policy.policyname);
    end loop;
    if to_regclass('public.respostas_pesquisa_id_seq') is not null then
      execute 'revoke all on sequence public.respostas_pesquisa_id_seq from anon, authenticated';
    end if;
  end if;
end $$;

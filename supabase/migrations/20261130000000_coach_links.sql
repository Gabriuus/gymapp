-- @usuário único, usado para convidar alunos (spec §13, Plano 7). Gravado online por set_username.
alter table public.profiles add column username text unique check (username ~ '^[a-z0-9_]{3,20}$');

create or replace function public.set_username(p_username text) returns void
language plpgsql set search_path = '' as $$
begin
  update public.profiles set username = lower(trim(p_username)) where id = (select auth.uid());
end $$;
revoke execute on function public.set_username(text) from public, anon;
grant execute on function public.set_username(text) to authenticated;

-- Vínculo treinador ↔ aluno. Online (não sincroniza). Recusar ou encerrar apaga a linha.
create table public.coach_links (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references auth.users (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (coach_id, student_id),
  check (coach_id <> student_id)
);
create index coach_links_student_idx on public.coach_links (student_id);

alter table public.coach_links enable row level security;
create policy coach_links_select on public.coach_links for select to authenticated
  using (coach_id = (select auth.uid()) or student_id = (select auth.uid()));
-- Escrita só pelas funções abaixo.
grant select on public.coach_links to authenticated;
revoke all on public.coach_links from anon;

create or replace function public.is_coach_of(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.coach_links
    where coach_id = (select auth.uid()) and student_id = p_student and status = 'active');
$$;

create or replace function public.coach_invite(p_username text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid;
  v_id uuid;
begin
  select id into v_student from public.profiles where username = lower(trim(both '@ ' from p_username));
  if v_student is null then
    raise exception 'Usuário não encontrado' using errcode = 'P0002';
  end if;
  if v_student = (select auth.uid()) then
    raise exception 'Você não pode ser seu próprio aluno' using errcode = '22023';
  end if;
  insert into public.coach_links (coach_id, student_id) values ((select auth.uid()), v_student) returning id into v_id;
  return v_id;
end $$;

create or replace function public.coach_respond(p_link uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.coach_links set status = 'active', accepted_at = now()
     where id = p_link and student_id = (select auth.uid()) and status = 'pending';
  else
    delete from public.coach_links
     where id = p_link and student_id = (select auth.uid()) and status = 'pending';
  end if;
  if not found then
    raise exception 'Convite não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.coach_end(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.coach_links
   where id = p_link and (coach_id = (select auth.uid()) or student_id = (select auth.uid()));
  if not found then
    raise exception 'Vínculo não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.my_coach_links()
returns table (id uuid, coach_id uuid, student_id uuid, status text, created_at timestamptz,
               other_username text, other_display_name text, i_am_coach boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.coach_id, l.student_id, l.status, l.created_at, p.username, p.display_name,
         l.coach_id = (select auth.uid())
    from public.coach_links l
    join public.profiles p on p.id = case when l.coach_id = (select auth.uid()) then l.student_id else l.coach_id end
   where l.coach_id = (select auth.uid()) or l.student_id = (select auth.uid())
   order by l.created_at;
$$;

do $$
declare f text;
begin
  foreach f in array array['is_coach_of(uuid)', 'coach_invite(text)', 'coach_respond(uuid, boolean)', 'coach_end(uuid)', 'my_coach_links()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

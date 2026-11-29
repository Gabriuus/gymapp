-- Social (spec §13, Plano 8): perfil público/privado e seguidores. Online (não sincroniza),
-- exceto profiles.is_private, que o app lê do perfil sincronizado.
alter table public.profiles add column is_private boolean not null default false;

create table public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  unique (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

-- Acesso só pelas funções abaixo.
alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;

create or replace function public.is_following(p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.follows
    where follower_id = (select auth.uid()) and followee_id = p_target and status = 'active');
$$;

create or replace function public.set_profile_private(p_private boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set is_private = p_private where id = (select auth.uid());
  if not p_private then
    update public.follows set status = 'active' where followee_id = (select auth.uid()) and status = 'pending';
  end if;
end $$;

create or replace function public.follow_user(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_target uuid;
  v_private boolean;
  v_status text;
begin
  select id, is_private into v_target, v_private from public.profiles where username = lower(trim(both '@ ' from p_username));
  if v_target is null then
    raise exception 'Usuário não encontrado' using errcode = 'P0002';
  end if;
  if v_target = (select auth.uid()) then
    raise exception 'Você não pode seguir a si mesmo' using errcode = '22023';
  end if;
  v_status := case when v_private then 'pending' else 'active' end;
  insert into public.follows (follower_id, followee_id, status) values ((select auth.uid()), v_target, v_status);
  return v_status;
end $$;

create or replace function public.respond_follow(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.follows set status = 'active'
     where id = p_id and followee_id = (select auth.uid()) and status = 'pending';
  else
    delete from public.follows
     where id = p_id and followee_id = (select auth.uid()) and status = 'pending';
  end if;
  if not found then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.remove_follow(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
   where id = p_id and (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));
  if not found then
    raise exception 'Vínculo não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.my_follows()
returns table (id uuid, follower_id uuid, followee_id uuid, status text, created_at timestamptz,
               other_username text, other_display_name text, i_follow boolean)
language sql stable security definer set search_path = '' as $$
  select f.id, f.follower_id, f.followee_id, f.status, f.created_at, p.username, p.display_name,
         f.follower_id = (select auth.uid())
    from public.follows f
    join public.profiles p on p.id = case when f.follower_id = (select auth.uid()) then f.followee_id else f.follower_id end
   where f.follower_id = (select auth.uid()) or f.followee_id = (select auth.uid())
   order by f.created_at;
$$;

-- Quem segue (aceito) lê os treinos e os exercícios personalizados de quem é seguido.
do $$
declare t text;
begin
  foreach t in array array['workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_following(user_id))', t || '_follower_select', t);
  end loop;
end $$;
create policy exercises_follower_select on public.exercises for select to authenticated
  using (user_id is not null and public.is_following(user_id));

do $$
declare f text;
begin
  foreach f in array array['is_following(uuid)', 'set_profile_private(boolean)', 'follow_user(text)', 'respond_follow(uuid, boolean)', 'remove_follow(uuid)', 'my_follows()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

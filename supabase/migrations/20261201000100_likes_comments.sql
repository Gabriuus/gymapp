-- Curtidas e comentários (spec §13, Plano 8). Acesso só pelas funções abaixo.
create table public.workout_likes (
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workout_id, user_id)
);

create table public.workout_comments (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index workout_comments_workout_idx on public.workout_comments (workout_id, created_at);

alter table public.workout_likes enable row level security;
alter table public.workout_comments enable row level security;
revoke all on public.workout_likes, public.workout_comments from anon, authenticated;

-- Treino finalizado do próprio usuário ou de quem ele segue (aceito).
create or replace function public.can_view_workout(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    where w.id = p_workout and w.finished_at is not null
      and (w.user_id = (select auth.uid()) or public.is_following(w.user_id)));
$$;

create or replace function public.feed(p_before_finished timestamptz, p_before_id uuid, p_limit int)
returns table (id uuid, user_id uuid, username text, display_name text, name text, notes text,
               started_at timestamptz, finished_at timestamptz, exercise_names text[], completed_sets int,
               volume_kg numeric, like_count int, comment_count int, liked_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select w.id, w.user_id, p.username, p.display_name, w.name, w.notes, w.started_at, w.finished_at,
         coalesce((select array_agg(e.name order by we.position)
                     from public.workout_exercises we join public.exercises e on e.id = we.exercise_id
                    where we.workout_id = w.id), '{}'),
         (select count(*)::int from public.workout_sets s join public.workout_exercises we on we.id = s.workout_exercise_id
           where we.workout_id = w.id and s.completed_at is not null),
         coalesce((select sum(s.weight_kg * s.reps) from public.workout_sets s join public.workout_exercises we on we.id = s.workout_exercise_id
                    where we.workout_id = w.id and s.completed_at is not null and s.set_type <> 'warmup'
                      and s.weight_kg is not null and s.reps is not null), 0),
         (select count(*)::int from public.workout_likes l where l.workout_id = w.id),
         (select count(*)::int from public.workout_comments c where c.workout_id = w.id),
         exists (select 1 from public.workout_likes l where l.workout_id = w.id and l.user_id = (select auth.uid()))
    from public.workouts w
    join public.profiles p on p.id = w.user_id
   where w.finished_at is not null
     and (w.user_id = (select auth.uid()) or public.is_following(w.user_id))
     and (p_before_finished is null or (w.finished_at, w.id) < (p_before_finished, p_before_id))
   order by w.finished_at desc, w.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

create or replace function public.set_like(p_workout uuid, p_liked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_view_workout(p_workout) then
    raise exception 'Treino indisponível' using errcode = '42501';
  end if;
  if p_liked then
    insert into public.workout_likes (workout_id, user_id) values (p_workout, (select auth.uid())) on conflict do nothing;
  else
    delete from public.workout_likes where workout_id = p_workout and user_id = (select auth.uid());
  end if;
end $$;

create or replace function public.workout_social(p_workout uuid)
returns table (like_count int, liked_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.workout_likes where workout_id = p_workout),
         exists (select 1 from public.workout_likes where workout_id = p_workout and user_id = (select auth.uid()))
   where public.can_view_workout(p_workout);
$$;

create or replace function public.add_comment(p_workout uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.can_view_workout(p_workout) then
    raise exception 'Treino indisponível' using errcode = '42501';
  end if;
  insert into public.workout_comments (workout_id, user_id, body)
  values (p_workout, (select auth.uid()), trim(p_body)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.list_comments(p_workout uuid)
returns table (id uuid, user_id uuid, username text, display_name text, body text, created_at timestamptz, can_delete boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.user_id, p.username, p.display_name, c.body, c.created_at,
         c.user_id = (select auth.uid()) or w.user_id = (select auth.uid())
    from public.workout_comments c
    join public.workouts w on w.id = c.workout_id
    join public.profiles p on p.id = c.user_id
   where c.workout_id = p_workout and public.can_view_workout(p_workout)
   order by c.created_at, c.id;
$$;

create or replace function public.delete_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_comments c
   where c.id = p_id
     and (c.user_id = (select auth.uid())
          or exists (select 1 from public.workouts w where w.id = c.workout_id and w.user_id = (select auth.uid())));
  if not found then
    raise exception 'Comentário não encontrado' using errcode = 'P0002';
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['can_view_workout(uuid)', 'feed(timestamptz, uuid, int)', 'set_like(uuid, boolean)', 'workout_social(uuid)',
                           'add_comment(uuid, text)', 'list_comments(uuid)', 'delete_comment(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

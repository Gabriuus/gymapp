-- Perfil de quem você segue (spec §16.2).

-- Seguidor aceito lê as rotinas de quem segue (para ver e copiar), como já lê os treinos.
do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_exercises', 'routine_sets'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_following(user_id))', t || '_follower_select', t);
  end loop;
end $$;

-- Dados básicos e números de uma pessoa. Histórico e contagem de treinos só para quem pode ver
-- (a própria pessoa ou seguidor aceito); o resto aparece para mostrar o botão Seguir.
create or replace function public.person_profile(p_user uuid)
returns table (user_id uuid, username text, display_name text, is_private boolean, can_view boolean,
               follow_status text, workout_count int, follower_count int, following_count int)
language sql stable security definer set search_path = '' as $$
  with target as (
    select p.id, p.username, p.display_name, p.is_private,
           (p.id = (select auth.uid()) or public.is_following(p.id)) as visible
      from public.profiles p where p.id = p_user
  )
  select t.id, t.username, t.display_name, t.is_private, t.visible,
         (select f.status from public.follows f where f.follower_id = (select auth.uid()) and f.followee_id = t.id),
         case when t.visible then (select count(*)::int from public.workouts w where w.user_id = t.id and w.finished_at is not null) end,
         (select count(*)::int from public.follows f where f.followee_id = t.id and f.status = 'active'),
         (select count(*)::int from public.follows f where f.follower_id = t.id and f.status = 'active')
    from target t;
$$;

-- Histórico de uma pessoa, no mesmo formato e ordem do feed.
create or replace function public.person_feed(p_user uuid, p_before_finished timestamptz, p_before_id uuid, p_limit int)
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
     and w.user_id = p_user
     and (p_user = (select auth.uid()) or public.is_following(p_user))
     and (p_before_finished is null or (w.finished_at, w.id) < (p_before_finished, p_before_id))
   order by w.finished_at desc, w.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke execute on function public.person_profile(uuid) from public, anon;
grant execute on function public.person_profile(uuid) to authenticated;
revoke execute on function public.person_feed(uuid, timestamptz, uuid, int) from public, anon;
grant execute on function public.person_feed(uuid, timestamptz, uuid, int) to authenticated;

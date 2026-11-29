-- Rotina vinculada: criada pelo treinador na conta do aluno (spec §13, Plano 7).
alter table public.routines add column coach_id uuid references auth.users (id) on delete set null;
create index routines_coach_id_idx on public.routines (coach_id);

create or replace function public.routine_is_coached(p_routine uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.routines where id = p_routine and coach_id is not null);
$$;

create or replace function public.routine_exercise_is_coached(p_routine_exercise uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.routine_exercises re join public.routines r on r.id = re.routine_id
    where re.id = p_routine_exercise and r.coach_id is not null);
$$;

-- Aluno: lê tudo o que é seu, mas só altera rotinas próprias (coach_id nulo).
drop policy routines_owner on public.routines;
create policy routines_owner_select on public.routines for select to authenticated
  using (user_id = (select auth.uid()));
create policy routines_owner_insert on public.routines for insert to authenticated
  with check (user_id = (select auth.uid()) and coach_id is null);
create policy routines_owner_update on public.routines for update to authenticated
  using (user_id = (select auth.uid()) and coach_id is null)
  with check (user_id = (select auth.uid()) and coach_id is null);
create policy routines_owner_delete on public.routines for delete to authenticated
  using (user_id = (select auth.uid()) and coach_id is null);

drop policy routine_exercises_owner on public.routine_exercises;
create policy routine_exercises_owner_select on public.routine_exercises for select to authenticated
  using (user_id = (select auth.uid()));
create policy routine_exercises_owner_insert on public.routine_exercises for insert to authenticated
  with check (
    user_id = (select auth.uid()) and not public.routine_is_coached(routine_id)
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy routine_exercises_owner_update on public.routine_exercises for update to authenticated
  using (user_id = (select auth.uid()) and not public.routine_is_coached(routine_id))
  with check (
    user_id = (select auth.uid()) and not public.routine_is_coached(routine_id)
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy routine_exercises_owner_delete on public.routine_exercises for delete to authenticated
  using (user_id = (select auth.uid()) and not public.routine_is_coached(routine_id));

drop policy routine_sets_owner on public.routine_sets;
create policy routine_sets_owner_select on public.routine_sets for select to authenticated
  using (user_id = (select auth.uid()));
create policy routine_sets_owner_insert on public.routine_sets for insert to authenticated
  with check (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id));
create policy routine_sets_owner_update on public.routine_sets for update to authenticated
  using (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id))
  with check (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id));
create policy routine_sets_owner_delete on public.routine_sets for delete to authenticated
  using (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id));

-- Treinador com vínculo ativo: só leitura dos dados do aluno (escrita de rotina pelas RPCs abaixo).
do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_exercises', 'routine_sets', 'workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_coach_of(user_id))', t || '_coach_select', t);
  end loop;
end $$;
create policy exercises_coach_select on public.exercises for select to authenticated
  using (user_id is not null and public.is_coach_of(user_id));

-- Cria ou substitui a rotina inteira do aluno. `p_routine` tem o formato de RoutineDetail (camelCase).
create or replace function public.coach_save_routine(p_student uuid, p_routine jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p_routine ->> 'id')::uuid;
  v_exercises jsonb := coalesce(p_routine -> 'exercises', '[]'::jsonb);
  v_owner uuid;
  v_coach uuid;
begin
  if not public.is_coach_of(p_student) then
    raise exception 'Você não é treinador deste aluno' using errcode = '42501';
  end if;
  select user_id, coach_id into v_owner, v_coach from public.routines where id = v_id;
  if found and (v_owner <> p_student or v_coach is distinct from (select auth.uid())) then
    raise exception 'Só rotinas criadas por você podem ser editadas' using errcode = '42501';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_exercises) x
    left join public.exercises e on e.id = (x ->> 'exerciseId')::uuid
    where e.id is null or (e.user_id is not null and e.user_id <> p_student)
  ) then
    raise exception 'Exercício indisponível para o aluno' using errcode = '42501';
  end if;

  insert into public.routines (id, user_id, coach_id, name, notes, position)
  values (v_id, p_student, (select auth.uid()), p_routine ->> 'name', coalesce(p_routine ->> 'notes', ''), coalesce((p_routine ->> 'position')::int, 0))
  on conflict (id) do update set name = excluded.name, notes = excluded.notes, position = excluded.position;

  delete from public.routine_exercises where routine_id = v_id;
  insert into public.routine_exercises (id, user_id, routine_id, exercise_id, position, superset_group, rest_seconds, notes)
  select (x ->> 'id')::uuid, p_student, v_id, (x ->> 'exerciseId')::uuid, coalesce((x ->> 'position')::int, 0),
         (x ->> 'supersetGroup')::int, (x ->> 'restSeconds')::int, coalesce(x ->> 'notes', '')
    from jsonb_array_elements(v_exercises) x;
  insert into public.routine_sets (id, user_id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_duration_s, target_distance_m)
  select (s ->> 'id')::uuid, p_student, (x ->> 'id')::uuid, coalesce((s ->> 'position')::int, 0), coalesce(s ->> 'setType', 'normal'),
         (s ->> 'targetWeightKg')::numeric, (s ->> 'targetReps')::int, (s ->> 'targetDurationS')::int, (s ->> 'targetDistanceM')::numeric
    from jsonb_array_elements(v_exercises) x, jsonb_array_elements(coalesce(x -> 'sets', '[]'::jsonb)) s;
end $$;

create or replace function public.coach_delete_routine(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.routines where id = p_id and coach_id = (select auth.uid());
  if not found then
    return; -- idempotente
  end if;
  if not public.is_coach_of(v_owner) then
    raise exception 'Você não é treinador deste aluno' using errcode = '42501';
  end if;
  delete from public.routines where id = p_id;
end $$;

-- Encerrar o vínculo: as rotinas do treinador passam a ser do aluno.
create or replace function public.coach_end(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_coach uuid;
  v_student uuid;
begin
  delete from public.coach_links
   where id = p_link and (coach_id = (select auth.uid()) or student_id = (select auth.uid()))
  returning coach_id, student_id into v_coach, v_student;
  if v_coach is null then
    raise exception 'Vínculo não encontrado' using errcode = 'P0002';
  end if;
  update public.routines set coach_id = null where user_id = v_student and coach_id = v_coach;
end $$;

do $$
declare f text;
begin
  foreach f in array array['routine_is_coached(uuid)', 'routine_exercise_is_coached(uuid)', 'coach_save_routine(uuid, jsonb)', 'coach_delete_routine(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

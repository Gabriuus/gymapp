-- Faixa de repetições nas séries da rotina (spec §16.1): target_reps é o mínimo.
alter table public.routine_sets add column target_reps_max integer
  check (target_reps_max is null or (target_reps is not null and target_reps_max > target_reps));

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
  insert into public.routine_sets (id, user_id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_reps_max, target_duration_s, target_distance_m)
  select (s ->> 'id')::uuid, p_student, (x ->> 'id')::uuid, coalesce((s ->> 'position')::int, 0), coalesce(s ->> 'setType', 'normal'),
         (s ->> 'targetWeightKg')::numeric, (s ->> 'targetReps')::int, (s ->> 'targetRepsMax')::int, (s ->> 'targetDurationS')::int, (s ->> 'targetDistanceM')::numeric
    from jsonb_array_elements(v_exercises) x, jsonb_array_elements(coalesce(x -> 'sets', '[]'::jsonb)) s;
end $$;

-- create or replace mantém os grants; repetidos aqui para deixar a migration autocontida.
revoke execute on function public.coach_save_routine(uuid, jsonb) from public, anon;
grant execute on function public.coach_save_routine(uuid, jsonb) to authenticated;

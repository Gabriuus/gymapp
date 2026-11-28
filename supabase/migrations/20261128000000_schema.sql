-- Funções utilitárias -------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Perfis ----------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  default_rest_seconds integer not null default 90 check (default_rest_seconds between 0 and 3600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

-- Só o trigger chama esta função (security definer); ninguém deve executá-la direto.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Exercícios ------------------------------------------------------------------
-- Exercícios nunca são apagados pelo usuário (só arquivados; não há política de
-- delete). As FKs que apontam para cá usam "on delete cascade": a exclusão da
-- conta apaga exercises e workout_exercises/routine_exercises em cascatas
-- independentes a partir de auth.users, e com restrict a ordem de execução das
-- cascatas poderia fazer a exclusão da conta falhar.
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null = catálogo global
  name text not null check (length(trim(name)) > 0),
  tracking_type text not null check (tracking_type in ('weight_reps', 'bodyweight_reps', 'duration', 'distance_duration')),
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exercises_user_id_idx on public.exercises (user_id);
create unique index exercises_global_name_uq on public.exercises (name) where user_id is null;

-- Rotinas ---------------------------------------------------------------------
-- unique (id, user_id) é alvo das FKs compostas: um filho só aponta para um pai
-- do mesmo usuário.
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  notes text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index routines_user_id_idx on public.routines (user_id);

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_id uuid not null,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  position integer not null default 0,
  superset_group integer,
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (routine_id, user_id) references public.routines (id, user_id) on delete cascade
);
create index routine_exercises_user_id_idx on public.routine_exercises (user_id);
create index routine_exercises_routine_id_idx on public.routine_exercises (routine_id);
create index routine_exercises_exercise_id_idx on public.routine_exercises (exercise_id);

create table public.routine_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_exercise_id uuid not null,
  position integer not null default 0,
  set_type text not null default 'normal' check (set_type in ('normal', 'warmup', 'drop', 'failure')),
  target_weight_kg numeric(7, 2),
  target_reps integer check (target_reps is null or target_reps >= 0),
  target_duration_s integer check (target_duration_s is null or target_duration_s >= 0),
  target_distance_m numeric(9, 2) check (target_distance_m is null or target_distance_m >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (routine_exercise_id, user_id) references public.routine_exercises (id, user_id) on delete cascade
);
create index routine_sets_user_id_idx on public.routine_sets (user_id);
create index routine_sets_routine_exercise_id_idx on public.routine_sets (routine_exercise_id);

-- Treinos ---------------------------------------------------------------------
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_id uuid,
  name text not null default '',
  notes text not null default '',
  started_at timestamptz not null,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at),
  unique (id, user_id)
  -- routine_id é uma referência solta, sem FK: um dispositivo offline pode enviar um treino
  -- iniciado a partir de uma rotina que outro dispositivo já apagou, e o treino já copia a
  -- estrutura da rotina. Uma FK faria esse upload falhar (ou exigiria apagar o vínculo).
  -- O app trata routine_id como informativo: pode apontar para uma rotina inexistente.
);
create index workouts_user_id_idx on public.workouts (user_id);
create index workouts_routine_id_idx on public.workouts (routine_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_id uuid not null,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  position integer not null default 0,
  superset_group integer,
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);
create index workout_exercises_user_id_idx on public.workout_exercises (user_id);
create index workout_exercises_workout_id_idx on public.workout_exercises (workout_id);
create index workout_exercises_exercise_id_idx on public.workout_exercises (exercise_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_exercise_id uuid not null,
  position integer not null default 0,
  set_type text not null default 'normal' check (set_type in ('normal', 'warmup', 'drop', 'failure')),
  weight_kg numeric(7, 2),
  reps integer check (reps is null or reps >= 0),
  duration_s integer check (duration_s is null or duration_s >= 0),
  distance_m numeric(9, 2) check (distance_m is null or distance_m >= 0),
  rpe numeric(3, 1) check (rpe is null or (rpe between 6 and 10 and rpe * 2 = floor(rpe * 2))),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workout_exercise_id, user_id) references public.workout_exercises (id, user_id) on delete cascade
);
create index workout_sets_user_id_idx on public.workout_sets (user_id);
create index workout_sets_workout_exercise_id_idx on public.workout_sets (workout_exercise_id);

-- Privilégios -----------------------------------------------------------------
-- Explícitos para não depender dos default privileges do projeto. O RLS abaixo
-- filtra as linhas; sem estes grants o erro seria "permission denied" (42501).
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.exercises,
  public.routines, public.routine_exercises, public.routine_sets,
  public.workouts, public.workout_exercises, public.workout_sets
  to authenticated;
revoke truncate, references, trigger on
  public.profiles, public.exercises,
  public.routines, public.routine_exercises, public.routine_sets,
  public.workouts, public.workout_exercises, public.workout_sets
  from authenticated;
revoke all on
  public.profiles, public.exercises,
  public.routines, public.routine_exercises, public.routine_sets,
  public.workouts, public.workout_exercises, public.workout_sets
  from anon;

-- RLS -------------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
-- O conector faz upsert (insert ... on conflict do update), que exige política de insert.
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Sem política de delete: exercícios nunca são apagados, apenas arquivados.
alter table public.exercises enable row level security;
create policy exercises_select on public.exercises for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy exercises_insert on public.exercises for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy exercises_update on public.exercises for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_sets', 'workouts', 'workout_sets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t);
  end loop;
end $$;

-- Tabelas que apontam para exercises: o exercício precisa ser do catálogo global
-- ou do próprio usuário (a FK sozinha aceitaria o exercício privado de outro).
alter table public.routine_exercises enable row level security;
create policy routine_exercises_owner on public.routine_exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = routine_exercises.exercise_id
        and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

alter table public.workout_exercises enable row level security;
create policy workout_exercises_owner on public.workout_exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = workout_exercises.exercise_id
        and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

-- Catálogo global nunca é apagado ------------------------------------------------
-- RLS já bloqueia usuários; isto protege contra delete direto (superusuário, migrações).
-- Linhas de usuário (user_id não nulo) seguem apagáveis, inclusive na exclusão da conta.
create or replace function public.prevent_global_exercise_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.user_id is null then
    raise exception 'exercícios do catálogo global devem ser arquivados, não apagados';
  end if;
  return old;
end $$;
create trigger exercises_no_global_delete before delete on public.exercises
  for each row execute function public.prevent_global_exercise_delete();

-- updated_at automático ---------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'exercises', 'routines', 'routine_exercises', 'routine_sets', 'workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Replicação para o PowerSync ---------------------------------------------------
create publication powersync for table
  public.profiles, public.exercises,
  public.routines, public.routine_exercises, public.routine_sets,
  public.workouts, public.workout_exercises, public.workout_sets;

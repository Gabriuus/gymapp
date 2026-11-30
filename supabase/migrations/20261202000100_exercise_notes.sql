-- Nota pessoal fixa por exercício (spec §16.1). O id é determinístico no app (usuário + exercício),
-- então dois aparelhos gravam a mesma linha; o unique abaixo é só a garantia do servidor.
create table public.exercise_notes (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  note text not null check (length(trim(note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, exercise_id)
);
create index exercise_notes_user_id_idx on public.exercise_notes (user_id);
create index exercise_notes_exercise_id_idx on public.exercise_notes (exercise_id);

grant select, insert, update, delete on public.exercise_notes to authenticated;
revoke truncate, references, trigger on public.exercise_notes from authenticated;
revoke all on public.exercise_notes from anon;

-- Só o dono, e só em exercício que ele pode usar (catálogo ou personalizado dele).
alter table public.exercise_notes enable row level security;
create policy exercise_notes_owner on public.exercise_notes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );

create trigger exercise_notes_updated_at before update on public.exercise_notes
  for each row execute function public.set_updated_at();

alter publication powersync add table public.exercise_notes;

-- Sugestões de exercícios para o catálogo. Online (não sincroniza): spec §13.
create table public.exercise_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 80),
  tracking_type text not null check (tracking_type in ('weight_reps', 'bodyweight_reps', 'duration', 'distance_duration')),
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  comment text not null default '' check (length(comment) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text not null default '' check (length(review_note) <= 500),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_exercise_id uuid references public.exercises (id) on delete set null,
  created_at timestamptz not null default now()
);
create index exercise_suggestions_status_idx on public.exercise_suggestions (status, created_at);
create index exercise_suggestions_user_idx on public.exercise_suggestions (user_id);
create unique index exercise_suggestions_one_pending on public.exercise_suggestions (exercise_id) where status = 'pending';

alter table public.exercise_suggestions enable row level security;
create policy suggestions_select on public.exercise_suggestions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy suggestions_insert on public.exercise_suggestions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending' and review_note = '' and reviewed_by is null and reviewed_at is null and created_exercise_id is null
    and (exercise_id is null or exists (
      select 1 from public.exercises e where e.id = exercise_id and e.user_id = (select auth.uid())))
  );
-- Sem update/delete pelo app: revisão só pelas funções abaixo.
grant select, insert on public.exercise_suggestions to authenticated;
revoke all on public.exercise_suggestions from anon;

create or replace function public.approve_suggestion(p_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.exercise_suggestions;
  new_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Apenas o admin pode aprovar sugestões' using errcode = '42501';
  end if;
  select * into s from public.exercise_suggestions where id = p_id for update;
  if not found then
    raise exception 'Sugestão não encontrada' using errcode = 'P0002';
  end if;
  if s.status <> 'pending' then
    raise exception 'Sugestão já revisada' using errcode = 'P0001';
  end if;
  insert into public.exercises (user_id, name, tracking_type, primary_muscle, secondary_muscles, equipment)
  values (null, coalesce(nullif(trim(p_name), ''), trim(s.name)), s.tracking_type, s.primary_muscle, s.secondary_muscles, s.equipment)
  returning id into new_id;
  update public.exercise_suggestions
     set status = 'approved', reviewed_by = (select auth.uid()), reviewed_at = now(), created_exercise_id = new_id
   where id = p_id;
  return new_id;
end $$;

create or replace function public.reject_suggestion(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas o admin pode recusar sugestões' using errcode = '42501';
  end if;
  update public.exercise_suggestions
     set status = 'rejected', review_note = left(coalesce(trim(p_note), ''), 500), reviewed_by = (select auth.uid()), reviewed_at = now()
   where id = p_id and status = 'pending';
  if not found then
    raise exception 'Sugestão não encontrada ou já revisada' using errcode = 'P0001';
  end if;
end $$;

revoke execute on function public.approve_suggestion(uuid, text) from public, anon;
revoke execute on function public.reject_suggestion(uuid, text) from public, anon;
grant execute on function public.approve_suggestion(uuid, text) to authenticated;
grant execute on function public.reject_suggestion(uuid, text) to authenticated;

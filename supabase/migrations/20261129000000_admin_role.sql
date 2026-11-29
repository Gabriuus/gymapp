-- Papel do usuário. Só o servidor (SQL editor / service role, sem JWT de usuário) o altera.
alter table public.profiles add column role text not null default 'user' check (role in ('user', 'admin'));

create or replace function public.guard_profile_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    if tg_op = 'INSERT' then
      new.role := 'user';
    elsif new.role is distinct from old.role then
      raise exception 'O papel do usuário não pode ser alterado pelo app' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_role_guard before insert or update on public.profiles
for each row execute function public.guard_profile_role();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Catálogo global: só o admin cria e edita (apagar segue proibido pelo trigger existente).
create policy exercises_admin_insert on public.exercises for insert to authenticated
  with check (user_id is null and (select public.is_admin()));
create policy exercises_admin_update on public.exercises for update to authenticated
  using (user_id is null and (select public.is_admin()))
  with check (user_id is null and (select public.is_admin()));

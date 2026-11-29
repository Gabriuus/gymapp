-- Convites do beta fechado. Online (não sincroniza): spec §13.
create table public.invites (
  code text primary key check (code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- Sem FK: o hook marca o convite antes de o usuário existir em auth.users.
  used_by uuid,
  used_at timestamptz,
  revoked_at timestamptz
);
create index invites_created_at_idx on public.invites (created_at desc);

alter table public.invites enable row level security;
create policy invites_admin_select on public.invites for select to authenticated using ((select public.is_admin()));
create policy invites_admin_insert on public.invites for insert to authenticated
  with check ((select public.is_admin()) and used_by is null and used_at is null and revoked_at is null);
create policy invites_admin_update on public.invites for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert, update on public.invites to authenticated;
revoke all on public.invites from anon;

-- Hook do Supabase Auth (before_user_created): recusa cadastro sem convite válido e o consome.
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(coalesce(event -> 'user' -> 'user_metadata' ->> 'invite_code', '')));
  v_user uuid := nullif(event -> 'user' ->> 'id', '')::uuid;
  v_claimed text;
begin
  update public.invites
     set used_by = v_user, used_at = now()
   where code = v_code and used_at is null and revoked_at is null and expires_at > now()
  returning code into v_claimed;
  if v_claimed is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Convite inválido ou expirado'));
  end if;
  return '{}'::jsonb;
end $$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

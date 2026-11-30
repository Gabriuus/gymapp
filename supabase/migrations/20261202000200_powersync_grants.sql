-- O PowerSync lê o banco com um usuário próprio de replicação (criado na integração, em geral
-- `powersync_role`), que só recebeu SELECT nas tabelas que existiam naquela hora. Este bloco dá
-- SELECT nas tabelas atuais e, por default privileges, nas futuras criadas pelas migrations.
-- Não cita o nome: vale para qualquer usuário de replicação que não seja do próprio Supabase.
-- No Supabase local não existe esse usuário, e o bloco não faz nada.
do $$
declare r text;
begin
  for r in
    select rolname from pg_roles
    where rolreplication and not rolsuper
      and rolname not like 'supabase%' and rolname not in ('postgres', 'authenticator', 'pgbouncer')
  loop
    execute format('grant usage on schema public to %I', r);
    execute format('grant select on all tables in schema public to %I', r);
    execute format('alter default privileges in schema public grant select on tables to %I', r);
  end loop;
end $$;

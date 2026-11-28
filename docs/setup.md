> Pendente: validar sync rules no dashboard

> Pendente: `npx supabase start` e `npx supabase test db` ainda não foram executados (sem Docker na máquina de desenvolvimento). Rodar uma vez após instalar o Docker Desktop.

# Setup do backend

## Local (desenvolvimento e testes)

1. Docker Desktop rodando.
2. `npx supabase start`. Anote API URL, anon key e DB URL.
3. `npx supabase db reset` aplica `supabase/migrations/` (schema + catálogo).
4. `npx supabase test db` roda os testes de RLS.

## Nuvem

### Supabase
1. Crie um projeto em https://supabase.com (região mais próxima, ex.: São Paulo).
2. `npx supabase link --project-ref <ref>` e `npx supabase db push` aplicam as migrations.
3. Em Authentication → Providers, mantenha **Email** habilitado. Para uso pessoal, desative "Confirm email" se quiser entrar sem confirmar.

### PowerSync
1. Crie uma conta em https://powersync.com e uma instância conectada ao Postgres do Supabase (use a connection string *direct*, não o pooler). A publicação `powersync` já é criada pela migration.
2. Em Client Auth, habilite **Supabase Auth** (o PowerSync valida o JWT do Supabase).
3. Cole `powersync/sync-rules.yaml` em Sync Rules → Validate → Deploy.

### Variáveis do app (`.env`, fora do git)
```
EXPO_PUBLIC_SUPABASE_URL=<url do projeto>
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
EXPO_PUBLIC_POWERSYNC_URL=<url da instância PowerSync>
```
A anon key é pública por design (protegida por RLS). Nunca coloque a service role key no app.

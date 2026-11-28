> Verificado em 2026-11-28: Sync Streams publicadas e sync funcionando na web (login, catálogo de 111 exercícios).

> Verificado em 2026-11-28: `npx supabase start` aplicou as migrations e `npx supabase test db` passou (32 testes).

# Setup do backend

## Local (desenvolvimento e testes)

1. Docker Desktop rodando.
2. `npx supabase start`. Anote API URL, publishable key (ou anon key) e DB URL.
3. `npx supabase db reset` aplica `supabase/migrations/` (schema + catálogo).
4. `npx supabase test db` roda os testes de RLS.

## Nuvem

### Supabase
1. Crie um projeto em https://supabase.com (região mais próxima, ex.: São Paulo).
2. `npx supabase link --project-ref <ref>` e `npx supabase db push` aplicam as migrations.
3. Em Authentication → Providers, mantenha **Email** habilitado. Para uso pessoal, desative "Confirm email" se quiser entrar sem confirmar.

### PowerSync
1. Crie uma conta em https://powersync.com e uma instância conectada ao Postgres do Supabase (use a connection string *direct*, não o pooler). A conexão direta do Supabase pode ser só IPv6; se a conexão falhar, siga o guia de integração Supabase do PowerSync em docs.powersync.com.
   **Não crie a publicação `powersync` à mão** (nem pelo SQL sugerido no guia do PowerSync): a migration já a cria, e se ela existir antes o `db push` falha em `create publication`.
2. Em Client Auth, habilite **Use Supabase Auth**, confira o **JWKS URI** (`https://<ref>.supabase.co/auth/v1/.well-known/jwks.json`) e, em **JWT Audience**, adicione `authenticated`. Sem a audiência, o PowerSync recusa o token (`PSYNC_S2105`) e o app fica "Offline" com "Connection aborted".
3. Cole `powersync/sync-config.yaml` no editor de Sync Config (Sync Streams) → Validate → Deploy.

### Variáveis do app (`.env`, fora do git)
```
EXPO_PUBLIC_SUPABASE_URL=<url do projeto>
EXPO_PUBLIC_SUPABASE_KEY=<publishable key (sb_publishable_…) ou anon key legada>
EXPO_PUBLIC_POWERSYNC_URL=<url da instância PowerSync>
```
Projetos novos do Supabase mostram a **publishable key** (`sb_publishable_…`) nas configurações de API keys do projeto; ela substitui a anon key legada (JWT) e qualquer uma das duas funciona aqui. Ambas são públicas por design (protegidas por RLS). Nunca coloque a service role key nem a secret key (`sb_secret_…`) no app.

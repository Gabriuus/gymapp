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
3. Em Authentication → Providers, mantenha **Email** habilitado. Para a confirmação de conta funcionar com pessoas de verdade, configure os emails (seção "Emails" abaixo).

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

## Admin e beta fechado (Plano 6)

### Virar admin
No Supabase → SQL Editor, rode com o **seu** email (o app nunca altera o papel):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'seu-email@exemplo.com');
```

### Ligar o hook de convites na nuvem
1. `npx supabase db push --remote` (aplica as migrations do Plano 6).
2. Supabase → **Authentication → Hooks** → **Before User Created** → tipo **Postgres** → schema `public`, função `hook_before_user_created` → **Enable**.
3. A partir daí, cadastro sem convite válido é recusado. Contas existentes continuam entrando normalmente.
4. Gere convites no app (Perfil → Admin → Convites).

### Supabase local não sobe (imagem do PostgREST não encontrada)
Depois de `supabase link`, o arquivo `supabase/.temp/rest-version` fixa a versão do PostgREST da nuvem, que pode não existir como imagem local. Apague esse arquivo e rode `npx supabase start` de novo.

## Emails: recuperação de senha e confirmação de conta (Brevo)

O app manda um **código** por email (spec §15), que a pessoa digita no app: tanto em "Esqueci minha senha" quanto na confirmação de uma conta nova.

O servidor de email que vem com o Supabase é só para testes. Ele entrega apenas para membros da organização do projeto e manda cerca de 2 emails por hora. Para pessoas de verdade é preciso um SMTP próprio; aqui usamos o **Brevo** (gratuito até 300 emails por dia), com o seu email como remetente.

**No local** não precisa de nada disso: os emails aparecem no Mailpit, em http://127.0.0.1:54324. O `supabase/config.jsonc` já liga a confirmação e usa os templates de `supabase/templates/`.

### Configurar na nuvem (uma vez)
1. **Brevo**
   - Crie uma conta em https://www.brevo.com.
   - Em **Senders, Domains & Dedicated IPs → Senders**, adicione o email que vai aparecer como remetente e confirme pelo link que chega nele.
2. **Chave SMTP**
   - Em **SMTP & API → SMTP**, gere uma **SMTP key**.
   - Anote o **login** mostrado nessa tela; ele é diferente do seu email.
   - Essa chave é secreta: ela fica só no painel do Supabase, **nunca** no repositório nem no `.env`.
3. **Supabase → Authentication → Emails → SMTP Settings** → Enable custom SMTP:
   - Sender email: o remetente validado no Brevo;
   - Sender name: `Treinos`;
   - Host: `smtp-relay.brevo.com`;
   - Port: `587`;
   - Username: o login SMTP do Brevo;
   - Password: a SMTP key.
4. **Supabase → Authentication → Rate Limits**: suba "emails sent per hour" (ex.: 30). Com o SMTP próprio, o limite padrão é baixo.
5. **Supabase → Authentication → Emails → Templates**
   - **Confirm signup**: assunto `Seu código de confirmação`, corpo igual a `supabase/templates/confirmation.html`.
   - **Reset password**: assunto `Seu código para criar uma senha nova`, corpo igual a `supabase/templates/recovery.html`.
   - Os templates usam `{{ .Token }}` (o código), não links.
6. **Supabase → Authentication → Sign In / Providers → Email**: ligue **Confirm email**.
7. **Teste:** use "Esqueci minha senha" no app com a sua conta. O código deve chegar em alguns segundos; se não chegar, confira a pasta de spam e o log em Brevo → Transactional → Logs.

## Publicar a versão web (GitHub Pages)
O workflow `.github/workflows/deploy-web.yml` publica a web em `https://<usuario>.github.io/<repo>/` a cada push na `main` (roda os testes antes).

Configuração, uma vez:
1. Repositório **público** (o Pages grátis exige) e Settings → Pages → Source: **GitHub Actions**.
2. Settings → Secrets and variables → Actions → **Variables**: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` e `EXPO_PUBLIC_POWERSYNC_URL`, com os mesmos valores do `.env` (públicos por natureza; nunca a secret/service role).
3. Supabase → Authentication → URL Configuration: **Site URL** = o endereço publicado.

O subcaminho (`/gymapp`) vem de `EXPO_BASE_URL`, lido em `app.config.js`. Em desenvolvimento a variável não existe e o app fica na raiz. Para testar o build localmente no Git Bash, use `MSYS_NO_PATHCONV=1 EXPO_BASE_URL=/gymapp npx expo export --platform web` (sem `MSYS_NO_PATHCONV`, o Git Bash converte `/gymapp` num caminho do Windows).

### App instalável (PWA)
- Celular: abra o site e use "Instalar app" (Android/Chrome) ou "Compartilhar → Adicionar à Tela de Início" (iPhone/Safari).
- O app abre sem internet; a cada deploy o service worker muda de versão e o app se atualiza na próxima abertura com internet.
- Ícone: `python scripts/make-icons.py` (Pillow) gera todos os tamanhos a partir do desenho em `draw()`.
- Se algo parecer preso numa versão antiga: no navegador, Configurações do site → Limpar dados, e abra de novo.

### Imagens dos exercícios
- Catálogo: imagens do [free-exercise-db](https://github.com/yuhonas/free-exercise-db), domínio público (Unlicense), em `public/exercise-images/` (fora do pré-cache: cada uma é guardada para uso offline na primeira vez que aparece).
- O mapa nome do catálogo → id do free-exercise-db fica em `scripts/exercise-images-map.json` (`"id#1"` usa a segunda imagem). Para regenerar: baixe `dist/exercises.json` do repositório numa pasta nova e rode `python -I scripts/fetch-exercise-images.py <pasta>`; o script grava as imagens e a migration `20261204000100_catalog_images.sql`.
- Fotos enviadas pelo app vão para o bucket público `exercise-images` do Supabase Storage (cada pessoa na pasta do próprio id; o admin em `catalog/`).

# App de Treinos — Design v1

**Data:** 2026-11-28
**Status:** aprovado no brainstorming, aguardando revisão final

## 1. Objetivo

Aplicativo para registrar treinos de musculação, inspirado no Hevy. Na v1 o uso é pessoal, mas a arquitetura já fica pronta para virar um produto público: todo dado pertence a um usuário, os IDs são sincronizáveis e nada fica preso a um único dispositivo.

**Critério de sucesso da v1:** registrar um treino completo na academia sem internet, no Android ou no iOS, e vê-lo sincronizado na web e no histórico com gráficos e recordes corretos.

## 2. Escopo

### Dentro da v1
- Treino ao vivo: exercícios, séries, carga, reps, tempo e distância
- Rotinas (templates) e início de treino a partir delas, com pré-preenchimento pelo último desempenho
- Timer de descanso com notificação e vibração em segundo plano (mobile)
- Histórico de treinos, gráficos por exercício e recordes pessoais
- Biblioteca de exercícios: catálogo global em PT-BR (~120 exercícios) e exercícios personalizados
- Tipos de exercício: peso + reps, peso corporal ± carga, duração, distância + tempo
- Tipos de série: normal, aquecimento, drop, falha; RPE opcional
- Superséries
- Offline-first com sincronização entre dispositivos
- Plataformas: Android, iOS e web, com um único código

### Fora da v1
Feed social e seguidores; login social e magic link; modo claro; imagens e animações de exercícios; medidas corporais; calculadora de anilhas; Apple Health e Google Fit; importação de CSV do Hevy; publicação nas lojas; monetização; E2E automatizado.

## 3. Stack

| Camada | Escolha |
|---|---|
| App | Expo (React Native + React Native Web), TypeScript, Expo Router |
| Banco local | SQLite via PowerSync (nativo no mobile; WASM na web) |
| Sync | PowerSync Service (Cloud no plano gratuito; self-host possível) |
| Backend | Supabase: Postgres, Auth (email + senha) e RLS |
| Notificações | expo-notifications (notificações locais) |
| Testes | Jest (jest-expo), React Native Testing Library, pgTAP via Supabase CLI |

## 4. Arquitetura

```
Telas (Expo Router)
   │ usa
   ├── Domínio (TS puro: tipos, regras, cálculos)
   ├── Serviços (timer de descanso, notificações, auth)
   │
   ▼ interfaces
Repositórios: ExerciseRepo · RoutineRepo · WorkoutRepo · StatsRepo
   │ implementado por
   ├── Adaptador PowerSync   (produção — ÚNICO módulo que importa PowerSync)
   └── Repositório em memória (testes)
   ⇅ sync
PowerSync Service ⇄ Supabase Postgres
```

**Regras de fronteira**
- Telas e domínio nunca importam PowerSync nem o cliente Supabase de dados. Eles só usam as interfaces de repositório.
- O domínio não tem dependências de I/O.
- O servidor usa apenas SQL padrão do Postgres, para que o banco possa ser migrado com `pg_dump`.
- As tabelas referenciam `user_id` como UUID simples, sem nada específico do provedor de auth.

Com isso, trocar o mecanismo de sync significa reescrever apenas `src/data/powersync/`.

### Estrutura de pastas

```
app/                    rotas Expo Router
src/domain/             tipos e regras puras
src/data/repositories/  interfaces dos repositórios
src/data/powersync/     schema local, adaptador, conector de upload
src/data/memory/        repositórios em memória
src/services/           timer, notificações, auth
src/ui/                 componentes e tema
supabase/migrations/    schema, RLS e seed do catálogo
supabase/tests/         testes pgTAP
powersync/              sync rules
```

## 5. Modelo de dados

Colunas comuns a todas as tabelas: `id` UUID gerado no cliente, `user_id`, `created_at` e `updated_at`. Exceção: `profiles` usa `id` (o id do usuário no Auth) no lugar de `user_id`.
Unidades armazenadas: **kg, metros e segundos**. A conversão para lb acontece apenas na exibição.

### Perfil e catálogo
- **profiles**: `id` (= id do usuário no Auth), `display_name`, `unit_system` (`metric` | `imperial`), `default_rest_seconds` (padrão 90).
- **exercises**: `user_id` (NULL = catálogo global, somente leitura), `name`, `tracking_type` (`weight_reps` | `bodyweight_reps` | `duration` | `distance_duration`), `primary_muscle`, `secondary_muscles` (lista), `equipment`, `archived_at`. Exercícios nunca são apagados, apenas arquivados.

### Rotinas
- **routines**: `name`, `notes`, `position`.
- **routine_exercises**: `routine_id`, `exercise_id`, `position`, `superset_group` (NULL ou inteiro), `rest_seconds` (NULL = padrão do perfil), `notes`.
- **routine_sets**: `routine_exercise_id`, `position`, `set_type`, `target_weight_kg`, `target_reps`, `target_duration_s` e `target_distance_m` (todos os alvos são opcionais).

### Treinos realizados
- **workouts**: `routine_id` (opcional; referência informativa, sem FK: pode apontar para uma rotina já apagada, e a UI trata assim), `name`, `notes`, `started_at`, `finished_at` (NULL = em andamento).
- **workout_exercises**: `workout_id`, `exercise_id`, `position`, `superset_group`, `rest_seconds`, `notes`.
- **workout_sets**: `workout_exercise_id`, `position`, `set_type` (`normal` | `warmup` | `drop` | `failure`), `weight_kg`, `reps`, `duration_s`, `distance_m`, `rpe`, `completed_at` (NULL = não concluída).

### Regras
- Iniciar um treino a partir de uma rotina **copia** a estrutura da rotina. Editar a rotina depois não altera treinos já registrados.
- Os campos usados por uma série dependem do `tracking_type`:
  - `weight_reps`: `weight_kg` ≥ 0 e `reps` obrigatórios.
  - `bodyweight_reps`: `reps` obrigatório. `weight_kg` é opcional e representa a carga extra; um valor negativo significa assistência.
  - `duration`: `duration_s` obrigatório. `weight_kg` é opcional.
  - `distance_duration`: `distance_m` > 0 e `duration_s` > 0 obrigatórios; `duration_s` é um número inteiro de segundos.
- `rpe` é opcional e vai de 6 a 10, em passos de 0,5. `reps`, `duration_s` e `distance_m` não podem ser negativos.
- Só pode existir um treino em andamento por vez na UI. Se houver mais de um (vindos de dispositivos diferentes), o app mostra o mais recente no banner e lista os outros no histórico como "não finalizados". Até o Plano 4 (Histórico), esses treinos não finalizados de outros aparelhos ficam listados na aba Treino.
- **Pré-preenchimento "Anterior":** para cada exercício, usa o treino finalizado mais recente em que o exercício tem ao menos uma série concluída, considerando só a primeira ocorrência do exercício nesse treino e casando pela posição da série entre todas as séries dele. Uma série do treino anterior que não foi concluída não gera valor "Anterior" e cai para o alvo da rotina.
- **Recordes e gráficos não são armazenados.** São calculados por consultas no SQLite local, considerando apenas séries com `completed_at` preenchido e `set_type ≠ warmup`.

### Métricas
- **1RM estimado** (Epley): `peso × (1 + reps / 30)`. Para `reps = 1`, é o próprio peso. Calculado apenas para `weight_reps`.
- **Volume da série:** `peso × reps` (`weight_reps`). Volume do treino é a soma das séries.
- Recordes consideram só séries concluídas, que não sejam aquecimento, com valores > 0.
- **Recordes por `tracking_type`:** série com 0 reps não conta para recordes. Em `bodyweight_reps`, sem carga extra vale 0.
  - `weight_reps`: maior carga, maior 1RM estimado e maior volume em uma série.
  - `bodyweight_reps`: mais reps e maior carga extra.
  - `duration`: maior duração.
  - `distance_duration`: maior distância e melhor ritmo (s/km).

## 6. Telas e fluxo

Navegação por abas: **Treino · Histórico · Exercícios · Perfil**. Na web, as mesmas telas ficam centralizadas (máx. ~720px), e em telas largas as abas viram barra lateral.

1. **Treino**: "Iniciar treino vazio", lista de rotinas (iniciar, criar, editar, excluir) e banner de treino em andamento.
2. **Treino Ativo**: cabeçalho com duração, volume, nº de séries e Finalizar.
   - Cada exercício tem uma tabela com as colunas Série | Anterior | campos do `tracking_type` | RPE | ✓.
   - Tocar no número da série alterna o tipo (A aquecimento, D drop, F falha).
   - Os valores do "Anterior" (ou os alvos da rotina, se não houver histórico) aparecem como placeholder. Marcar ✓ com campos vazios aceita esses valores. Se não houver valor algum, a série não é marcada e o campo obrigatório é destacado.
   - É possível adicionar, remover e reordenar séries e exercícios, além de agrupá-los em superséries.
   - O estado é salvo a cada alteração.
3. **Finalizar**: tela de resumo com duração, volume e recordes batidos. Sem nenhuma série concluída, o app pergunta se quer descartar.
4. **Histórico**: lista com data, duração, volume e nº de recordes. O detalhe permite editar, excluir e salvar como rotina.
5. **Exercícios**: busca com filtros por músculo e equipamento, criação e arquivamento de exercício personalizado. O detalhe mostra um gráfico (1RM estimado, maior carga, volume ou reps máx.), os recordes e o histórico do exercício.
6. **Perfil**: kg ou lb, descanso padrão, estado da sincronização e sair.

Exclusões de treino e rotina pedem confirmação.

## 7. Direção visual: Dark atlético

Tokens iniciais (podem ser refinados na implementação):

| Token | Valor |
|---|---|
| `bg` | `#0F1115` |
| `surface` | `#191C22` |
| `surfaceAlt` | `#22262E` |
| `text` | `#E9ECF1` |
| `textMuted` | `#8A93A3` |
| `textFaint` | `#5D6574` |
| `primary` | `#3478F6` (ações, série concluída, timer) |
| `primarySoft` | `rgba(52,120,246,0.16)` (fundo da linha concluída) |
| `warmup` | `#F5A524` |
| `danger` | `#E5484D` |
| `success` | `#30A46C` |

Fonte: Inter (fallback do sistema), com números tabulares no timer e nas tabelas. Cantos arredondados de 16px nos cards e 8px nos controles. A v1 só tem modo escuro.

## 8. Timer de descanso

- Ao marcar ✓ numa série, o descanso começa com o `rest_seconds` do exercício ou o padrão do perfil. Numa supersérie, a rodada N termina na série N do último exercício do grupo (por `position`) que tenha uma série N. O descanso só começa aí, usando o `rest_seconds` desse exercício. Em grupos irregulares (ex.: A com 4 séries, B com 3), a 4ª série de A encerra a rodada 4.
- O estado salvo é o horário de término (`rest_ends_at`), numa tabela **local-only** do PowerSync (`active_session`, não sincronizada), porque o timer é específico do aparelho. O tempo exibido é `rest_ends_at − agora`, então o timer sobrevive ao app ser fechado ou reiniciado.
- No mobile, o app agenda uma notificação local com som e vibração para `rest_ends_at`. Os botões −15s e +15s reagendam a notificação, e Pular a cancela.
- Na web, o aviso é um som e, se houver permissão, uma notificação do navegador. Com a aba em segundo plano, o aviso pode atrasar (limitação aceita).

## 9. Autenticação e sincronização

- **Auth:** Supabase com email e senha. O primeiro login exige internet. Depois disso, a sessão persiste e o app funciona offline.
- **Sync rules:** um bucket por usuário (`user_id = token.sub`) e um bucket global para `exercises` com `user_id IS NULL`.
- **Escrita:** o app grava sempre no SQLite local. O conector envia a fila de operações ao Supabase (upsert e delete por linha) quando há conexão.
- **RLS:** cada tabela permite ler e escrever somente onde `user_id = auth.uid()`. O catálogo global é somente leitura para usuários.
- **Conflitos:** a última escrita vence, linha a linha.
- **Indicador de sync** com três estados: sincronizado, pendente ou offline.

## 10. Tratamento de erros

- **Falha transitória** (rede, timeout, 5xx): a operação permanece na fila e é reenviada.
- **Rejeição permanente** (violação de RLS ou de constraint, erros Postgres classes 22, 23 e 42501): a operação é descartada e registrada em log, para não bloquear a fila.
- **Validação** no domínio antes de gravar (regras da seção 5). Erros aparecem inline no campo.
- **Recuperação de crash:** ao abrir, o app procura um treino com `finished_at` nulo e mostra o banner para continuar.

## 11. Testes

1. **Domínio** (Jest, TDD): 1RM, volume, recordes, validação por `tracking_type`, pré-preenchimento, gatilho do timer em supersérie, tempo restante e conversão de unidades.
2. **Contrato dos repositórios:** uma suíte compartilhada roda contra o repositório em memória e contra o adaptador PowerSync, este com SQLite local em Node e sem servidor.
3. **Componentes** (RNTL): tela de Treino Ativo.
4. **Backend** (pgTAP no Supabase local): isolamento por usuário via RLS e catálogo global somente leitura.
5. **E2E manual:** checklist nos 3 alvos, cobrindo um treino completo offline, a reconexão e o treino conferido na web.

## 12. Riscos conhecidos

- **SQLite via WASM na web:** depende do suporte do navegador e de configuração de bundler (Metro). Validar no início da implementação com um spike.
- **Plano gratuito do PowerSync Cloud:** suficiente para uso pessoal. Reavaliar (ou partir para self-host) ao abrir ao público.
- **Timer na web em segundo plano:** limitação aceita para a v1.

## 13. v1.1 — ajustes, admin, trainer e social (2026-11-29)

Aprovado no brainstorming de 2026-11-29. Dividido nos Planos 5 a 8, executados nesta ordem.

### Princípio
Os dados do próprio usuário continuam offline-first (§4, §9). Dados de **outras pessoas** (feed, progresso de alunos) são lidos **online** direto do Supabase, sem ir para o SQLite do aparelho. Exceção: rotinas vinculadas pelo treinador sincronizam para o aluno, porque ele precisa treinar sem sinal.

### Plano 5 — Ajustes no treino
- **Legenda dos tipos de série:** número = normal; **A** = aquecimento (não conta para volume nem recordes); **D** = drop set (reduz a carga e segue sem descanso); **F** = até a falha. A legenda abre por um botão "?" no Treino Ativo e no editor de rotina.
- **Nota por exercício** no Treino Ativo (`workout_exercises.notes`), com a nota da última sessão do exercício exibida como dica.
- **Nota geral do treino** (`workouts.notes`) editável no Treino Ativo e no resumo.
- **Instrução da rotina** (`routine_exercises.notes`) aparece no Treino Ativo como texto somente leitura e não é mais copiada para a nota do exercício do treino.
- **Editar exercício personalizado:** nome, músculos e equipamento. O tipo só pode mudar se o exercício não tiver nenhuma série registrada.

### Plano 6 — Admin, catálogo e beta fechado
- `profiles.role` ∈ {`user`, `admin`}. O admin é definido por um comando SQL documentado em `docs/setup.md`; nenhum email fica no repositório. O usuário não consegue mudar o próprio papel (trigger no servidor).
- O admin cria e edita exercícios do catálogo global (`user_id IS NULL`) e promove um personalizado seu a global (cópia; o original e o histórico ficam). Apagar continua proibido (arquivar).
- **Sugestões:** no detalhe de um exercício personalizado, o usuário sugere incluí-lo no catálogo (com comentário). O admin aprova (podendo ajustar o nome) ou recusa (com motivo) numa tela online; aprovar cria o exercício global. Quem sugeriu vê o status no exercício. Aprovar **não** converte o histórico de quem sugeriu.
- Convites de uso único (código ou link) com validade, gerados e revogados pelo admin. O cadastro sem convite válido é recusado no servidor por um hook `before_user_created` do Supabase. Contas existentes não são afetadas.
- Convites e sugestões são lidos e gravados online (não sincronizam).

### Plano 7 — Trainer
- A aba **Trainer** fica disponível para todos (não há interruptor de "modo treinador"): nela qualquer usuário convida alunos pelo `@usuário` e responde aos convites que recebe. O `@usuário` é único (3–20 de `a-z`, `0-9`, `_`), definido no Perfil e gravado online. O aluno aceita ou recusa; qualquer um dos dois encerra o vínculo. Um treinador tem vários alunos e um aluno pode ter vários treinadores.
- **Rotina vinculada:** o treinador cria e edita rotinas na conta do aluno (`routines.coach_id`) por uma função do servidor que confere o vínculo. Ele usa exercícios do catálogo ou personalizados do aluno. O aluno vê e usa a rotina (ela sincroniza para treinar sem sinal), mas não edita nem apaga; o RLS garante isso. Ao encerrar o vínculo, as rotinas ficam com o aluno e passam a ser dele (editáveis).
- **Progresso:** na aba Trainer, cada aluno abre uma área com as rotinas, o histórico e os exercícios treinados. Os dados são lidos online ao abrir (uma cópia em memória) e mostrados pelas telas existentes em modo somente leitura, nas unidades do treinador.

### Plano 8 — Social
- Perfil público ou privado (padrão: público), alterado online na tela **Pessoas**. Seguir pelo `@usuário`: perfil público aceita na hora; privado gera um pedido que o dono aceita ou recusa. Tornar o perfil público aceita os pedidos pendentes. Quem segue pode deixar de seguir, e o dono pode remover um seguidor.
- Só quem segue (vínculo aceito) vê os treinos finalizados de alguém; "público" apenas dispensa a aprovação.
- Aba **Feed** com os treinos finalizados de quem se segue e os próprios, do mais recente ao mais antigo, carregada online em páginas. Cada cartão mostra autor, data, duração, volume, séries, exercícios, curtidas e comentários; tocar abre o treino.
- Curtidas e comentários em treinos (até 500 caracteres), feitos e lidos por funções do servidor que conferem se o usuário pode ver o treino. O autor do comentário e o dono do treino podem apagar um comentário.
- Fora do escopo: notificações push.

## 14. App web instalável (PWA) (2026-12-01)

Aprovado em 2026-12-01. Objetivo: usar o app no celular a partir do site publicado (GitHub Pages), sem lojas.

- **Instalável:** manifest com nome "Treinos", `display: standalone`, tema e fundo `#0F1115`, início na tela de treino, mais as tags da Apple. No Android/Chrome aparece "Instalar app"; no iPhone, "Compartilhar → Adicionar à Tela de Início".
- **Ícone próprio:** um halter azul (`#3478F6`) sobre fundo escuro, gerado por script em todos os tamanhos (192, 512, maskable, Apple 180, favicon) e também usado como ícone do app nativo. Trocar o logo depois é trocar o arquivo de origem.
- **Abre sem internet:** um service worker guarda o app. A página principal busca a rede primeiro e usa a cópia guardada sem sinal. Na instalação, ele já baixa os scripts, os ícones e os arquivos do PowerSync listados no build; o resto é guardado no primeiro uso. Dados de terceiros e APIs (Supabase, PowerSync) nunca passam pelo cache.
- **Atualização sem atrito:** cada deploy muda a versão do service worker. Ao abrir o app com internet, ele baixa a versão nova e apaga o cache antigo, sem aviso.
- O service worker só é registrado no build de produção; em desenvolvimento nada é guardado.

## 15. Recuperação de senha e confirmação de conta por código (2026-11-29)

Aprovado em 2026-11-29. Objetivo: a pessoa recupera a senha sozinha e o cadastro volta a exigir confirmação de email, sem depender do servidor de email de teste do Supabase.

- **Código, não link.** Todos os emails de autenticação trazem um código numérico (`{{ .Token }}`) que a pessoa digita no app. Um link abriria no navegador, fora do app instalado (PWA), e no app nativo exigiria deep link. O código funciona igual na web, no PWA e no nativo e não depende da Site URL. O app aceita de 6 a 10 dígitos (o tamanho é configurável no Supabase).
- **Esqueci minha senha.** O login ganha o link "Esqueci minha senha", que abre `/reset-password` (fora da área logada):
  1. A pessoa informa o email e toca em "Enviar código" (`resetPasswordForEmail`). A tela não revela se o email tem conta.
  2. Ela informa o código, a nova senha e a confirmação. O app valida o código (`verifyOtp`, tipo `recovery`), grava a senha (`updateUser`) e entra no app.
  - Validar o código já cria a sessão. Para a navegação não trocar de tela no meio do processo, o `SessionProvider` pode "segurar" a sessão: enquanto segura, continua informando o usuário anterior (nenhum). Se gravar a senha falhar depois do código validado, o app encerra a sessão local e mostra o erro.
  - "Reenviar código" pede um código novo para o mesmo email.
- **Confirmação de conta.** Com "Confirm email" ligado, "Criar conta" leva ao passo "Digite o código enviado para seu email" (`verifyOtp`, tipo `email`), que entra no app. Tem "Reenviar código" (`resend`, tipo `signup`). Entrar com uma conta ainda não confirmada leva ao mesmo passo.
- **Alterar senha no Perfil.** Já logada, a pessoa define nova senha e confirmação (`updateUser`). Exige internet.
- **Regras.** Senha com ao menos 6 caracteres, confirmação igual à senha e código só com dígitos. Os erros do Supabase usam as mensagens que já existem (limite de envios, por exemplo), mais "Código inválido ou expirado".
- **Envio de email.** O Supabase só envia de verdade com um SMTP próprio; o servidor padrão entrega apenas para membros da organização, cerca de 2 por hora. O SMTP é o Brevo (gratuito, até 300 por dia), com o email do dono validado como remetente. A configuração é feita no painel do Supabase e a chave SMTP nunca entra no repositório.
- **Templates.** Os textos em português dos emails "Confirm signup" e "Reset password" ficam versionados em `supabase/templates/`. O `config.jsonc` os usa no Supabase local (onde os emails aparecem no Mailpit) e o `docs/setup.md` explica como colá-los no painel.
- **Fora do escopo:** login com Google, magic link e troca de email.

## 16. v1.2 — rotinas, perfil de quem você segue, imagens e ajuda (2026-11-30)

Aprovado em 2026-11-30, a partir de pedidos de quem usa o beta. Dividido em três planos.

### 16.1 Rotinas e anotações (Plano 9)
- **Faixa de repetições.** Cada série da rotina aceita um número ("10") ou uma faixa ("8-12"). O banco guarda `target_reps` (mínimo) e `target_reps_max` (máximo, nulo quando não é faixa). Faixa digitada ao contrário ("12-8") é reordenada; com os dois números iguais vira um número só. No editor o campo mostra "8-12". No treino iniciado pela rotina, o campo de reps fica vazio e mostra a faixa como dica ("8–12"); com alvo único o comportamento atual não muda. Vale para a rotina própria e para a que o treinador cria para o aluno.
- **Nota geral da rotina.** O campo `routines.notes` (já existente no banco) aparece no editor como "Anotações" e no topo do treino iniciado pela rotina. O treinador também a edita nas rotinas do aluno.
- **Nota fixa do exercício.** Tabela `exercise_notes` (uma nota por pessoa e por exercício, inclusive do catálogo), sincronizada offline como os demais dados do usuário. É editada no detalhe do exercício e aparece em destaque no cartão do exercício durante o treino. Nota vazia apaga o registro. É pessoal: o treinador não a vê.

### 16.2 Perfil de quem você segue (Plano 10)
- Tocar numa pessoa (Feed, Pessoas) abre o perfil dela: nome, @, total de treinos, seguidores e histórico paginado; tocar num treino abre o detalhe social existente. A privacidade segue as regras do §13 (perfil privado só para seguidores aceitos).
- Lista das rotinas da pessoa, com "Copiar para minhas rotinas": a cópia é independente. Exercícios personalizados dela usados na rotina viram personalizados seus (reaproveita um seu com o mesmo nome e tipo, se existir). Quem segue (aceito) passa a ler as rotinas de quem é seguido.

### 16.3 Imagens e Ajuda (Plano 11)
- **Imagens.** `exercises.image_url` (opcional). O catálogo recebe imagens do *free-exercise-db* (domínio público, Unlicense), servidas pelo próprio site (abrem offline depois da primeira vez), só onde houver correspondência. O admin pode trocar a imagem de exercícios do catálogo e cada pessoa pode pôr foto nos seus personalizados: a imagem é reduzida no aparelho e enviada ao Supabase Storage. Aparece no detalhe do exercício e em miniatura no seletor e no treino.
- **Ajuda.** Tela no Perfil com guias curtos (treinar, rotinas, histórico, treinador, social, instalar no celular), embutida no app e disponível offline.

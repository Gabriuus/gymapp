# Notas para o Plano 2 (dados e sync)

Pontos levantados nas revisões do Plano 1 que o adaptador PowerSync, o conector e a auth precisam respeitar.

## Pendências de ambiente (Plano 1)
- **Supabase local:** OK em 2026-11-28 (Docker Desktop + WSL 2). As duas migrations aplicaram sem erro e `npx supabase test db` passou: 32 testes (rls 24 + catalog 8).
- **Spike Android:** a parte web está OK. A Android ainda não foi feita (falta Android Studio + `npx expo run:android`). Veja `docs/spike-powersync.md`.
- **Sync rules:** validar no dashboard do PowerSync (`docs/setup.md`).
- **Versões do PowerSync:** fixadas na linha 1.x porque `@powersync/op-sqlite` ainda não suporta op-sqlite 17. Reavaliar.

## Adaptador (implementa `src/data/repositories/types.ts`)
- **Contrato:** tem que passar em todas as suítes de `src/data/repositories/contract/` (catalog, workout, stats, changes), usando `@powersync/node` com SQLite local e sem servidor.
- **Timestamps:** o PowerSync entrega `timestamptz` como texto em formato Postgres (`2026-11-26 10:00:00Z`). Normalize para `toISOString()` na leitura e ordene e compare pelo instante (`julianday()` ou coluna normalizada), nunca pela string crua. Inclua um teste com uma linha sincronizada nesse formato.
- **Números:** `numeric` (peso, distância, RPE, alvos) chega como texto. Declare essas colunas como `column.real` no schema local. Sem isso, `MAX(weight_kg)` compara strings.
- **Arrays:** `secondary_muscles` (`text[]`) chega como JSON em texto. Faça `JSON.parse` na leitura e envie um array de verdade no upload. Mandar a string JSON gera erro 22P02, que é permanente, e a linha é descartada.
- **Sem FK nem cascata no SQLite do PowerSync:** o adaptador apaga os filhos explicitamente. O contrato cobre isso.
- **`subscribe`:** implemente com `db.onChange`.
- **`user_id`:** carimbe com o `userId` da factory em todo insert.
- **Patches:** aplique só as chaves da whitelist. `undefined` mantém o valor, `null` limpa.
- **Índices locais:** `workouts(finished_at)`, `workouts(started_at)`, `workout_exercises(workout_id)`, `workout_exercises(exercise_id)`, `workout_sets(workout_exercise_id)`.
- **IDs:** troque `Math.random` por `expo-crypto` `randomUUID` no app. O `newId` do domínio serve só como fallback e para testes.

## Conector de upload
- O upsert precisa das policies de INSERT e de UPDATE, e as duas existem.
- **Erros permanentes** (classes 22 e 23, mais 42501): descarte e registre em log. **Erros transitórios:** tente de novo.
- `workouts.routine_id` é uma referência solta, sem FK. Treinos de rotinas apagadas sobem normalmente.

## Domínio e UI
- Placeholders do treino ativo: `previousValues(await stats.lastWorkoutSets(exId))` e depois `placeholderFor(i, prev, target)`.
- Alvos da rotina: guarde-os em memória no início do treino, assim editar a rotina no meio do treino não muda os placeholders.
- Perfil (unidade e descanso padrão): ainda não tem repositório. Crie um `ProfileRepo` no Plano 2.

## Banco local por usuário (revisão final do Plano 2)
- Cada usuário tem o próprio arquivo: `treinos-<userId>.db` (o id é UUID, seguro para nome de arquivo). O `DataProvider` é montado com `key={user.id}`, então trocar de conta remonta e abre outro arquivo.
- **Pendência aceita:** os arquivos de outros usuários ficam no aparelho até que cada um saia pela própria conta (o `signOutAndClear` só apaga o banco do usuário atual). Limpar arquivos órfãos fica para depois.

## Resultado da verificação (Task 8, 2026-11-28)
- Supabase local: migrations e 32 testes pgTAP OK.
- Nuvem: `supabase db push --remote` aplicou as 2 migrations; a publicação `powersync` com as 8 tabelas apareceu no PowerSync.
- Sync Rules migradas para Sync Streams (`powersync/sync-config.yaml`, edition 3, `auto_subscribe`).
- Web (Opera/Chromium): criar conta, entrar, sincronizar e ver "Catálogo: 111 exercícios" funcionou.
- Ida e volta: nome editado no Perfil subiu ao servidor e voltou depois de sair (que apaga o banco local) e entrar de novo.
- Problemas encontrados e resolvidos:
  - PowerSync recusava o token: faltava `authenticated` em JWT Audience (`PSYNC_S2105`).
  - O navegador embutido do app de desenvolvimento não carrega scripts em SharedWorker; use Chrome/Opera para testar a web.
  - PowerShell com scripts bloqueados: use `npx.cmd`/`npm.cmd`.
- Timestamps: com edition 3 o PowerSync entrega ISO 8601 em UTC, aceito por `toCanonicalIso`. Ainda não observado com um treino real (não há tela de treino); conferir no Plano 3.

## Resultado da verificação do Plano 3 (Task 14, 2026-11-29)
- Web (Opera): rotina com supersérie, treino com ✓ e placeholders, descanso (bipe, notificação, ±15s, Pular), recarregar no meio do treino, resumo e recorde no segundo treino, e os dados no Supabase: tudo confirmado pelo usuário.
- Formato de `finished_at` visto no Supabase: não registrado. Conferir quando o Histórico (Plano 4) ler treinos sincronizados de outro aparelho.
- Pendente: Android e iOS (sem Android Studio nesta máquina; iOS via EAS Build).

## Resultado da verificação do Plano 4 (Task 9, 2026-11-29)
- Web (Opera): histórico agrupado por mês, detalhe com edição persistida, salvar como rotina, excluir; exercícios com busca, filtro e personalizado (aparece no seletor); detalhe com gráfico, troca de métrica, recordes e sessões; Perfil kg/lb e descanso padrão aplicados nas telas: tudo confirmado pelo usuário.
- Formato de `finished_at` no Supabase: ainda não registrado (o adaptador aceita ISO e o formato texto do Postgres em UTC).
- v1 completa na web. Pendente: Android e iOS.

## Resultado da verificação do Plano 5 (Task 6, 2026-11-29)
- Web (Opera): legenda A/D/F, instrução da rotina no treino, "Última vez" da nota do exercício, nota do treino no treino/resumo/histórico e edição de exercício personalizado com tipo travado: tudo confirmado pelo usuário.

## Resultado da verificação do Plano 6 (Task 9, 2026-11-29)
- Nuvem: as 3 migrations do Plano 6 foram aplicadas com `db push --remote`. O admin foi definido pelo SQL Editor e o hook Before User Created foi ligado no painel.
- Web (Opera): seção Admin no Perfil, convite gerado e usado num cadastro novo, cadastro sem convite recusado, exercício criado no catálogo, edição de global, promoção, sugestão aprovada e recusada entre duas contas: tudo confirmado pelo usuário.
- Supabase local: depois de `supabase link`, apagar `supabase/.temp/rest-version` se a imagem do PostgREST não existir (anotado em `docs/setup.md`).

## Resultado da verificação do Plano 7 (Task 8, 2026-11-30)
- Nuvem: as 2 migrations do Plano 7 foram aplicadas com `db push --remote`.
- Cadastro do beta: o servidor de email padrão do Supabase limita os envios (cerca de 2 por hora) e só entrega para emails da equipe, então cadastros com "Confirm email" ligado falhavam por limite. "Confirm email" foi desligado no painel (o beta já é fechado por convite). A tela de login passou a mostrar o motivo real das falhas.
- Web (Opera), com duas contas: @usuário no Perfil, convite pela aba Trainer, aceite pelo aluno, área do aluno (histórico, exercícios e detalhe sem edição), rotina criada pelo treinador no aluno, rotina "Do treinador" no aluno: tudo confirmado pelo usuário.

## Resultado da verificação do Plano 8 (Task 7, 2026-12-01)
- Nuvem: as 2 migrations do Plano 8 foram aplicadas com `db push --remote`. Antes disso o Feed mostrava o erro genérico, porque a RPC `feed` ainda não existia na nuvem.
- Web (Opera), com duas contas: seguir pela tela Pessoas, treino no Feed, curtir e comentar, o dono do treino vê e apaga o comentário, perfil privado exigindo aprovação e deixar de seguir tirando os treinos do Feed: tudo confirmado pelo usuário.
- v1.1 completa (Planos 5 a 8) na web. Pendente: Android e iOS.

## Resultado da verificação do PWA (Task 4, 2026-11-29)
- Android (Galaxy S8, Chrome 138): na primeira versão o ícone abria numa aba comum, porque o manifest só entrava no `<head>` depois que o JavaScript rodava. Agora o build grava as tags no `index.html` (`scripts/inject-head.js`), o menu oferece "Instalar app" e o app abre em tela cheia.
- Offline: com o app aberto uma vez online, o treino foi iniciado e finalizado no modo avião e sincronizou ao voltar a rede. Confirmado pelo usuário.
- Não testados: iPhone/Safari e a atualização automática depois de um novo deploy (o S8 foi reinstalado depois da correção).
- Também entrou: Enter no login (email → senha → entrar).

## Senha por código: verificação pausada (2026-11-30)
- Publicado (spec §15). No painel: SMTP do Brevo configurado e IP do Supabase autorizado no Brevo (bloqueio de IP para SMTP desativado).
- Último teste: o Brevo registrou "Error" com remetente `…@smtp-brevo.com` e assunto "Reset your password". Faltava salvar no Supabase o "Sender email address" com o email validado no Brevo e os templates (assunto e corpo com `{{ .Token }}`).
- A Site URL do Supabase ainda estava em `http://localhost:3000`.
- Retomar: salvar remetente e templates, testar "Esqueci minha senha", conta nova com confirmação e "Alterar senha".

## Resultado da verificação do Plano 9 (Task 6, 2026-11-30)
- Nuvem: migrations `rep_range` e `exercise_notes` aplicadas com `db push --remote`.
- PowerSync: o deploy do sync-config falhou com "permission denied for table exercise_notes": o usuário de replicação só tinha SELECT nas tabelas antigas. A migration `20261202000200_powersync_grants.sql` dá SELECT nas atuais e nas futuras (default privileges). Ela foi rodada à mão no SQL Editor, então entra no histórico de migrations no próximo `db push --remote` (repetir não muda nada).
- Web: faixa "8-12" no editor e como dica no treino, anotações da rotina no treino, nota fixa no detalhe e no treino, faixa e anotações na rotina do aluno pelo treinador: tudo confirmado pelo usuário.

## Resultado da verificação do Plano 10 (Task 5, 2026-11-30)
- Nuvem: migrations `powersync_grants` (agora no histórico; já tinha sido rodada à mão) e `person_profile` aplicadas com `db push --remote`.
- Web, com duas contas: nome do autor no Feed e nomes em Pessoas abrem o perfil; números, histórico (abre o detalhe) e rotinas; "Copiar para minhas rotinas" cria a rotina; perfil privado não seguido mostra o aviso e "Seguir": tudo confirmado pelo usuário.

## Resultado da verificação do Plano 11 (Task 5, 2026-11-30)
- Nuvem: migrations `exercise_images` (coluna, bucket e políticas do Storage) e `catalog_images` (105 dos 110 exercícios) aplicadas com `db push --remote`.
- Web: imagens do catálogo, envio de foto e Ajuda funcionando, confirmado pelo usuário.
- Estilo das imagens: o usuário preferia ilustrações 3D com músculos destacados, mas esse estilo costuma vir de bancos comerciais (Gymvisual, ExerciseDB). Decisão: manter as fotos do free-exercise-db, que são de domínio público. Alternativa livre para o futuro: desenhos com músculos destacados (ex.: Everkinetic, Creative Commons, conferir licença e cobertura).

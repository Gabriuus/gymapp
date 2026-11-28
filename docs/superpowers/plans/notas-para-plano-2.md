# Notas para o Plano 2 (dados e sync)

Pontos levantados nas revisões do Plano 1 que o adaptador PowerSync, o conector e a auth precisam respeitar.

## Pendências de ambiente (Plano 1)
- **Supabase local:** `npx supabase start && npx supabase db reset && npx supabase test db` ainda não rodou, porque a máquina de dev não tem Docker. As migrations e os testes pgTAP só foram validados por parse (pglast). Rode esses comandos antes de começar o Plano 2 e corrija o que falhar.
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

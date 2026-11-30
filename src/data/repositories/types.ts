/**
 * Interfaces dos repositórios. Implementadas pelo adaptador PowerSync (produção) e pelo
 * repositório em memória (testes). As suítes em `./contract` fixam cada comportamento
 * descrito aqui e rodam, sem alteração, contra as duas implementações.
 *
 * Convenções gerais
 *
 * - **Timestamps.** Todo timestamp aceito ou devolvido é ISO 8601 canônico, exatamente como
 *   `Date.prototype.toISOString()` produz: UTC, `YYYY-MM-DDTHH:mm:ss.sssZ`. Adaptadores devem
 *   normalizar na leitura (ex.: linhas sincronizadas do Postgres chegam como texto no formato
 *   `2026-11-28 10:00:00+00`) e devem ordenar e comparar pelo instante, não pela string crua.
 *   O teste do adaptador PowerSync (Plano 2) precisa cobrir linhas sincronizadas nesse formato
 *   textual do Postgres. Na forma canônica, comparar strings equivale a comparar instantes, e é
 *   isso que o repositório em memória faz (`<` / `>`).
 * - **Ids.** UUIDs gerados no cliente. Desempates por id usam ordem binária (código de unidade),
 *   como `ORDER BY id` com collation binária.
 * - **Patches.** Numa chave de patch, `undefined` (ou ausente) = manter o valor atual;
 *   `null` = limpar (só para campos anuláveis). Chaves fora do tipo do patch (ex.: `id`, ids de
 *   pais, listas de filhos) são ignoradas, mesmo que cheguem em runtime por um objeto não literal.
 * - **Ids desconhecidos.** `get*` devolve `null`. `delete` de treino e de rotina é idempotente
 *   (não lança). As demais mutações que miram um registro rejeitam se ele não existir ou não
 *   for visível ao usuário.
 * - **Isolamento.** O usuário enxerga só os próprios dados e o catálogo global
 *   (`exercises.user_id IS NULL`). Adaptadores carimbam `user_id` com o `userId` passado à
 *   factory em todo insert; nada recebido pelo repositório define o dono de um registro.
 */
import type {
  CompletedSetRecord,
  Exercise,
  NewWorkoutExercise,
  NewWorkoutSet,
  Routine,
  RoutineDetail,
  TrackingType,
  UnitSystem,
  Workout,
  WorkoutDetail,
  WorkoutExercise,
  WorkoutSet,
} from '@/domain/types';

export interface ExerciseFilter {
  query?: string;
  primaryMuscle?: string;
  equipment?: string;
  includeArchived?: boolean;
}

export interface NewExercise {
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
}

/** Ver "Patches" no topo: `undefined` mantém. Chaves fora deste tipo são ignoradas. */
export type ExercisePatch = Partial<Pick<Exercise, 'name' | 'trackingType' | 'primaryMuscle' | 'secondaryMuscles' | 'equipment' | 'imageUrl'>>;

export interface ExerciseRepo {
  /**
   * Catálogo global + exercícios do usuário (nunca os de outro usuário), ordenados por nome com
   * collation pt-BR (`Intl.Collator('pt-BR')`: ignora caixa e acentos no nível primário).
   * Arquivados só com `includeArchived`. `query` casa substring ignorando acentos e caixa.
   */
  list(filter?: ExerciseFilter): Promise<Exercise[]>;
  /** `null` se não existe ou pertence a outro usuário. */
  get(id: string): Promise<Exercise | null>;
  /**
   * Cria um exercício do usuário. Só os cinco campos de `NewExercise` são lidos; propriedades
   * extras (ex.: `id`, `userId`) são ignoradas. `id` é gerado, `userId` vem da factory,
   * `archivedAt` = null. `catalog: true` cria no catálogo global (`userId: null`) e exige papel
   * admin; caso contrário, rejeita.
   */
  create(input: NewExercise, opts?: { catalog?: boolean }): Promise<Exercise>;
  /**
   * Edita um exercício do usuário (o admin também edita exercícios do catálogo global). Nome é aparado e não pode
   * ficar vazio. Rejeita catálogo global (exceto admin), outro usuário ou id desconhecido.
   */
  update(id: string, patch: ExercisePatch): Promise<void>;
  /** Só exercícios do usuário. Rejeita para o catálogo global, outro usuário ou id desconhecido. */
  archive(id: string): Promise<void>;
}

export interface RoutineRepo {
  /** Ordenadas por position. */
  list(): Promise<Routine[]>;
  get(id: string): Promise<RoutineDetail | null>;
  /**
   * Cria ou substitui a rotina inteira. Exercícios e séries ausentes de `detail` são apagados:
   * depois do save, `get` devolve exatamente `detail`.
   */
  save(detail: RoutineDetail): Promise<void>;
  /** Apaga a rotina com exercícios e séries. Idempotente. */
  delete(id: string): Promise<void>;
  /** Id do treinador se a rotina é vinculada (criada por ele); `null` se é própria ou desconhecida. */
  coachOf(id: string): Promise<string | null>;
}

export interface StartWorkoutInput {
  name: string;
  routineId: string | null;
  exercises: NewWorkoutExercise[];
}

/** Ver "Patches" no topo: `undefined` mantém, `null` limpa. */
export type WorkoutExercisePatch = Partial<Pick<WorkoutExercise, 'position' | 'supersetGroup' | 'restSeconds' | 'notes'>>;
/** Ver "Patches" no topo: `undefined` mantém, `null` limpa. */
export type WorkoutSetPatch = Partial<Omit<WorkoutSet, 'id' | 'workoutExerciseId'>>;
/** Ver "Patches" no topo: `undefined` mantém, `null` limpa. */
export type WorkoutPatch = Partial<Pick<Workout, 'name' | 'notes' | 'startedAt' | 'finishedAt'>>;

/** Cursor de `listFinished`: o último treino da página anterior. */
export interface FinishedCursor {
  finishedAt: string;
  id: string;
}

export interface WorkoutRepo {
  /** Treino não finalizado mais recente (`startedAt DESC, id DESC`), ou null. */
  getActive(): Promise<WorkoutDetail | null>;
  /** Todos os não finalizados, `startedAt DESC, id DESC`. */
  listUnfinished(): Promise<Workout[]>;
  start(input: StartWorkoutInput): Promise<WorkoutDetail>;
  get(id: string): Promise<WorkoutDetail | null>;
  /** Rejeita id desconhecido. */
  update(id: string, patch: WorkoutPatch): Promise<void>;
  /** Apaga o treino com exercícios e séries (em cascata). Idempotente. */
  delete(id: string): Promise<void>;
  /** Acrescenta ao fim (maior position + 1). Rejeita treino desconhecido. */
  addExercise(workoutId: string, input: NewWorkoutExercise): Promise<WorkoutExercise>;
  /** Rejeita id desconhecido. */
  updateExercise(id: string, patch: WorkoutExercisePatch): Promise<void>;
  /** Apaga o exercício com suas séries (em cascata). Rejeita id desconhecido. */
  removeExercise(id: string): Promise<void>;
  /** Acrescenta ao fim (maior position + 1). Rejeita exercício de treino desconhecido. */
  addSet(workoutExerciseId: string, input: NewWorkoutSet): Promise<WorkoutSet>;
  /** Rejeita id desconhecido. */
  updateSet(id: string, patch: WorkoutSetPatch): Promise<void>;
  /** Rejeita id desconhecido. */
  removeSet(id: string): Promise<void>;
  /**
   * Finalizados, `finishedAt DESC, id DESC`, no máximo `limit`. `before` (o último item da página
   * anterior) exclui as linhas que, nessa ordem, vêm nele ou antes dele, ou seja, mantém só
   * `finishedAt < before.finishedAt OR (finishedAt = before.finishedAt AND id < before.id)`.
   * Treinos com o mesmo `finishedAt` nunca se perdem nem se repetem entre páginas.
   */
  listFinished(opts: { limit: number; before?: FinishedCursor }): Promise<Workout[]>;
}

export interface StatsRepo {
  /**
   * Séries concluídas do exercício em treinos finalizados (todas as ocorrências do exercício),
   * ordenadas por `finishedAt ASC, workoutId ASC`, depois position do exercício, depois
   * position da série.
   */
  completedSets(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<CompletedSetRecord[]>;
  /**
   * Todas as séries, concluídas ou não, da PRIMEIRA ocorrência (menor position) do exercício no
   * treino finalizado mais recente (`finishedAt DESC, id DESC`) em que o exercício tem ao menos
   * uma série concluída. Ordenadas por position. `[]` se não houver tal treino.
   * Alimenta `previousValues`, que casa por posição.
   */
  lastWorkoutSets(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<WorkoutSet[]>;
  /**
   * Nota não vazia (aparada) mais recente do usuário para o exercício: percorre os treinos finalizados
   * por `finishedAt DESC, id DESC` e, em cada um, as ocorrências por position. `null` se não houver.
   */
  lastExerciseNote(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<string | null>;
}

export type UserRole = 'user' | 'admin';

export interface Profile {
  displayName: string;
  unitSystem: UnitSystem;
  defaultRestSeconds: number;
}

/** Usado enquanto a linha do perfil ainda não chegou do servidor. */
export const DEFAULT_PROFILE: Profile = { displayName: '', unitSystem: 'metric', defaultRestSeconds: 90 };

export interface ProfileRepo {
  /** Perfil do usuário, ou `DEFAULT_PROFILE` se ainda não existe. */
  get(): Promise<Profile>;
  /**
   * Cria (com os padrões + patch) ou atualiza o perfil. `undefined` mantém.
   * Rejeita `defaultRestSeconds` fora de 0–3600 ou não inteiro, e `unitSystem` desconhecido.
   */
  update(patch: Partial<Profile>): Promise<void>;
  /** Papel do usuário, vindo do perfil sincronizado (`'user'` sem linha). Só o servidor o altera. */
  role(): Promise<UserRole>;
  /** `@usuário` sincronizado (sem o `@`), ou `null`. Gravado online por `OnlineApi.setUsername`. */
  username(): Promise<string | null>;
  /** Perfil privado (seguir exige aprovação). Gravado online por `OnlineApi.setPrivate`. */
  isPrivate(): Promise<boolean>;
}

/** Descanso em andamento NESTE aparelho (tabela local-only, nunca sincronizada; spec §8). */
export interface RestTimerState {
  workoutId: string;
  /** Fim do descanso, ISO canônico. O tempo exibido é `restEndsAt − agora`. */
  restEndsAt: string;
}

export interface RestTimerRepo {
  /** Descanso atual, ou null. */
  get(): Promise<RestTimerState | null>;
  /** Substitui o descanso atual (há no máximo um por aparelho). Rejeita `restEndsAt` inválido sem alterar nada. */
  set(state: RestTimerState): Promise<void>;
  /** Remove o descanso. Idempotente. */
  clear(): Promise<void>;
}

/** Nota pessoal fixa por exercício (spec §16.1). Texto vazio apaga. */
export interface ExerciseNoteRepo {
  get(exerciseId: string): Promise<string>;
  set(exerciseId: string, note: string): Promise<void>;
  /** exerciseId → nota. */
  all(): Promise<Record<string, string>>;
}

export interface Repos {
  exerciseNotes: ExerciseNoteRepo;
  exercises: ExerciseRepo;
  routines: RoutineRepo;
  workouts: WorkoutRepo;
  stats: StatsRepo;
  profile: ProfileRepo;
  restTimer: RestTimerRepo;
  /**
   * Registra `listener`, chamado depois de toda mutação bem-sucedida em qualquer repositório.
   * Pode haver notificações extras (ex.: delete idempotente sem efeito) e um adaptador pode
   * agrupá-las e entregá-las de forma assíncrona; nenhuma mutação fica sem notificação.
   * A função devolvida cancela a assinatura; depois dela o listener nunca mais é chamado.
   * Em memória: síncrono, após cada mutação. Adaptador (Plano 2): `db.onChange` do PowerSync.
   */
  subscribe(listener: () => void): () => void;
}

export type ReposFactory = (opts: {
  userId: string;
  seedExercises: Exercise[];
  role?: UserRole;
  username?: string;
  isPrivate?: boolean;
  /** Rotinas vinculadas que chegam pelo sync (o app nunca escreve `coach_id`). */
  coachedRoutines?: { detail: RoutineDetail; coachId: string }[];
}) => Promise<Repos>;

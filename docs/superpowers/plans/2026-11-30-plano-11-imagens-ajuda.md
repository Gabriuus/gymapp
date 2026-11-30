# App de Treinos — Plano 11: imagens nos exercícios e Ajuda

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exercícios com imagem: as do catálogo vêm de um banco de domínio público, e você pode enviar foto para os seus. Também uma tela de Ajuda embutida no app (spec §16.3).

**Architecture:**
- **Dados:** a coluna `exercises.image_url` (texto, opcional) sincroniza como as demais. O valor tem dois formatos:
  - **caminho relativo** (`exercise-images/supino-reto-barra.jpg`): imagem que vai junto com o site;
  - **URL completa**: foto enviada ao Supabase Storage.
- **Exibição:** `resolveExerciseImage()` resolve os dois formatos. O componente `ExerciseImage` (com `expo-image`) mostra a imagem ou um ícone neutro.
- **Catálogo:**
  - Um script Python baixa só as imagens mapeadas do *free-exercise-db* (Unlicense), reduz para 480 px e grava em `public/exercise-images/`. O mapeamento nome do catálogo → id do banco é escrito à mão.
  - Uma migration gerada preenche o `image_url` do catálogo.
  - As imagens ficam fora do pré-cache do PWA: o service worker as guarda no primeiro uso.
- **Upload:**
  - Bucket público `exercise-images` no Storage, com políticas de escrita: cada pessoa na pasta `<user_id>/`; o admin na pasta `catalog/`.
  - Nesta versão o upload é só na web: um `<input type=file>`, reduzido num `canvas` para JPEG de 600 px. No app nativo o botão não aparece, e a imagem continua aparecendo.
- **Ajuda:** o conteúdo fica num arquivo TS. A tela `HelpView` mostra seções que abrem e fecham, e o Perfil tem o botão "Ajuda".

**Tech Stack:** expo-image, Supabase Storage + RLS em `storage.objects`, Pillow, Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §16.3.

---

## Contexto para quem executa

- **Onde:** branch `feat/plano-11` (a partir da `main`), em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Verificação:**
  - `npx tsc --noEmit` e `npx jest` (591 testes passando no início);
  - banco: `npx supabase db reset && npx supabase test db`, com o Docker aberto e `npx supabase start`.
- **RNTL v14:** `await render(...)` e `await fireEvent...`. Escrever arquivos com a ferramenta Write; heredoc com aspas e crases quebra no Git Bash. Python com `-I` ao ler arquivos baixados.
- **Download aprovado pelo dono:** do repositório `yuhonas/free-exercise-db`, só o `dist/exercises.json` e as imagens mapeadas. Tudo baixado vai para uma pasta nova no scratchpad; os scripts ficam fora dela.
- **Referências:**
  - **Dados:**
    - `Exercise` em `src/domain/types.ts` L5-14;
    - `ExercisePatch` e `NewExercise` em `src/data/repositories/types.ts` L49-80;
    - `toExercise` e `ExerciseRow` em `src/data/sql/rows.ts`;
    - `update` e `create` em `src/data/sql/exercises.ts` e `src/data/memory/exercises.ts`;
    - `TABLES.exercises` em `src/data/sql/schema-def.ts`;
    - mapeamento dos exercícios em `src/services/student-data.ts`.
  - **Catálogo:** `supabase/migrations/20261128000100_exercise_catalog.sql`, com 111 exercícios em português e ids `uuid_generate_v5(..., 'treinos:catalog:' || name)`.
  - **Admin:** `is_admin()` em `20261129000000_admin_role.sql`. O admin já edita o catálogo por `repos.exercises.update`, com as políticas de admin em exercises.
  - **Caminho-base e PWA:**
    - `withBase` e `baseUrl` em `src/services/base-url.ts`;
    - pré-cache em `scripts/precache.js` (`SKIP` e `UNUSED_FONT`), com teste em `src/services/__tests__/sw.test.ts`.
  - **Telas:**
    - `ExerciseDetailView.tsx` (bloco do título e flags `own`/`isAdmin` L66-70);
    - `ExercisePicker.tsx` (linha do exercício L88-105);
    - `src/features/workout/components/ExerciseCard.tsx` (cabeçalho L38-44);
    - Perfil em `app/(app)/(tabs)/profile.tsx`.
  - **OnlineApi:** `src/services/online-api.ts` e a falsa em `src/testing/fake-online-api.ts`.

---

### Task 0: Coluna `image_url` e bucket do Storage

**Goal:** `Exercise.imageUrl` do banco ao app e bucket `exercise-images` com as políticas de escrita.

**Files:**
- Create: `supabase/migrations/20261204000000_exercise_images.sql`, `supabase/tests/exercise_images.test.sql`
- Modify:
  - `src/domain/types.ts`, `src/data/repositories/types.ts`;
  - `src/data/sql/schema-def.ts`, `src/data/sql/rows.ts`, `src/data/sql/exercises.ts`;
  - `src/data/memory/exercises.ts`, `src/services/student-data.ts`;
  - a suíte de contrato de exercícios que testa `update` (`src/data/repositories/contract/exercise-edit-contract.ts`);
  - fixtures que criam `Exercise` (com `imageUrl: null`).

**Acceptance Criteria:**
- [ ] `Exercise.imageUrl: string | null` e `ExercisePatch` aceita `imageUrl`. `create` grava `null`. O contrato faz ida e volta de `update(id, { imageUrl })` na memória e no SQL.
- [ ] Migration:
  - `alter table public.exercises add column image_url text check (image_url is null or length(image_url) <= 500)`;
  - bucket público `exercise-images` (limite de 1 MB, só `image/jpeg`);
  - em `storage.objects`, políticas de insert, update e delete para `authenticated`: na pasta `(storage.foldername(name))[1] = auth.uid()::text`, ou na pasta `catalog` para o admin.
- [ ] O pgTAP confere:
  - a pessoa grava objeto na própria pasta e não na de outra;
  - não-admin não grava em `catalog/`;
  - admin grava em `catalog/`.
- [ ] O teste de paridade e o resto da suíte passam.

**Verify:** `npx jest && npx tsc --noEmit` → PASS; `npx supabase db reset && npx supabase test db` → PASS.

**Steps:**

- [ ] **Step 1: Contrato (falha).** No contrato de edição de exercício, um caso:
  - criar um exercício próprio;
  - `update(id, { imageUrl: 'https://x/y.jpg' })`;
  - `get(id)` traz `imageUrl` igual a esse valor;
  - `update(id, { imageUrl: null })` volta a `null`.

- [ ] **Step 2: Tipos e repositórios.**
  - `Exercise`: `imageUrl: string | null;` depois de `equipment`.
  - `ExercisePatch`: incluir `'imageUrl'` no `Pick`.
  - Corrigir com `imageUrl: null` todo lugar que cria `Exercise`. Usar `npx tsc --noEmit` para achar: `create` na memória e no SQL, fixtures, `student-data.ts` (`imageUrl: typeof r.image_url === 'string' ? r.image_url : null`) e `copy-routine`.
  - SQL:
    - `image_url: 'text'` em `TABLES.exercises`;
    - `image_url: string | null` em `ExerciseRow`;
    - `imageUrl: r.image_url ?? null` em `toExercise`;
    - em `update`, mapear `imageUrl → image_url` como os outros campos do patch.
  - Memória: `update` já faz merge do patch; conferir.

- [ ] **Step 3: Migration** — `supabase/migrations/20261204000000_exercise_images.sql`:
  ```sql
  -- Imagens dos exercícios (spec §16.3): caminho relativo (imagem do site) ou URL do Storage.
  alter table public.exercises add column image_url text check (image_url is null or length(image_url) <= 500);

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('exercise-images', 'exercise-images', true, 1048576, array['image/jpeg'])
  on conflict (id) do nothing;

  -- Leitura é pública (bucket público). Escrita: cada pessoa na própria pasta; admin na pasta catalog/.
  create policy exercise_images_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'exercise-images' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or ((storage.foldername(name))[1] = 'catalog' and public.is_admin())));
  create policy exercise_images_update on storage.objects for update to authenticated
    using (bucket_id = 'exercise-images' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or ((storage.foldername(name))[1] = 'catalog' and public.is_admin())));
  create policy exercise_images_delete on storage.objects for delete to authenticated
    using (bucket_id = 'exercise-images' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or ((storage.foldername(name))[1] = 'catalog' and public.is_admin())));
  ```
  O upload com `upsert` faz select e update. Se o pgTAP ou o teste manual mostrarem que falta, acrescentar uma política de `select` em `storage.objects` com a mesma condição.

- [ ] **Step 4: pgTAP** — `supabase/tests/exercise_images.test.sql`: dois usuários, um deles admin (`update public.profiles set role = 'admin'`; para burlar o trigger de papel, usar o mesmo recurso de `supabase/tests/admin.test.sql`). Como o usuário comum:
  - `lives_ok` ao inserir em `storage.objects (bucket_id, name, owner)` o nome `<uid>/e1.jpg`;
  - `throws_ok` ao inserir `<outro uid>/e1.jpg` (42501);
  - `throws_ok` ao inserir `catalog/e1.jpg` (42501).

  Como o admin: `lives_ok` ao inserir `catalog/e1.jpg`.

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest && npx tsc --noEmit`, depois `npx supabase db reset && npx supabase test db`. Esperado: PASS. Depois:
  ```bash
  git add src supabase && git commit -m "feat(exercícios): coluna image_url e bucket de imagens"
  ```

---

### Task 1: Exibição das imagens

**Goal:** `resolveExerciseImage` e `ExerciseImage`, usados no detalhe do exercício (grande), no seletor e no treino (miniatura).

**Files:**
- Create: `src/features/exercises/exercise-image.ts`, `src/features/exercises/ExerciseImage.tsx`
- Modify: `src/features/exercises/ExerciseDetailView.tsx`, `src/features/exercises/ExercisePicker.tsx`, `src/features/workout/components/ExerciseCard.tsx`, `src/features/workout/active-logic.ts` (VM com `imageUrl`)
- Test: `src/features/exercises/__tests__/exercise-image.test.ts`, `src/features/exercises/__tests__/ExerciseImage.test.tsx`

**Acceptance Criteria:**
- [ ] `resolveExerciseImage(null)` devolve `null`. `('https://x/y.jpg')` devolve a URL como está. `('exercise-images/a.jpg', '/gymapp')` devolve `'/gymapp/exercise-images/a.jpg'`.
- [ ] `ExerciseImage({ url, size, accessibilityLabel })`:
  - mostra a imagem (`expo-image`, `contentFit="cover"`) quando há URL;
  - senão mostra um quadro com o ícone `barbell-outline`;
  - tem o tamanho pedido e cantos arredondados;
  - se a imagem falhar ao carregar, mostra o ícone.
- [ ] O detalhe mostra a imagem com 200 de altura e largura total, abaixo do título, só quando houver imagem.
- [ ] O seletor e o cartão do treino mostram a miniatura (40 e 32) à esquerda do nome, inclusive o ícone quando não há imagem, para manter o alinhamento.

**Verify:** `npx jest src/features && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/features/exercises/__tests__/exercise-image.test.ts`:
  ```ts
  import { resolveExerciseImage } from '@/features/exercises/exercise-image';

  describe('resolveExerciseImage', () => {
    it('resolve URL completa, caminho do site e vazio', () => {
      expect(resolveExerciseImage(null)).toBeNull();
      expect(resolveExerciseImage('')).toBeNull();
      expect(resolveExerciseImage('https://x.supabase.co/a.jpg?v=1', '/gymapp')).toBe('https://x.supabase.co/a.jpg?v=1');
      expect(resolveExerciseImage('exercise-images/a.jpg', '/gymapp')).toBe('/gymapp/exercise-images/a.jpg');
      expect(resolveExerciseImage('exercise-images/a.jpg', '')).toBe('/exercise-images/a.jpg');
    });
  });
  ```

- [ ] **Step 2: Resolução** — `src/features/exercises/exercise-image.ts`:
  ```ts
  import { baseUrl } from '@/services/base-url';

  /**
   * `image_url` do exercício (spec §16.3): URL completa (Storage) ou caminho relativo de uma
   * imagem publicada junto com o site (catálogo). No app nativo ainda não há site embutido:
   * o caminho relativo só resolve na web.
   */
  export function resolveExerciseImage(url: string | null, base: string = baseUrl()): string | null {
    if (!url) return null;
    if (/^https?:\/\//.test(url)) return url;
    return `${base}/${url.replace(/^\/+/, '')}`;
  }
  ```

- [ ] **Step 3: Componente** — `src/features/exercises/ExerciseImage.tsx`:
  ```tsx
  import Ionicons from '@expo/vector-icons/Ionicons';
  import { Image } from 'expo-image';
  import { useState } from 'react';
  import { StyleSheet, View, type DimensionValue } from 'react-native';
  import { colors, radii } from '@/ui/theme';
  import { resolveExerciseImage } from './exercise-image';

  export interface ExerciseImageProps {
    url: string | null;
    width: DimensionValue;
    height: number;
    accessibilityLabel: string;
  }

  /** Imagem do exercício ou, sem imagem (ou se falhar), um ícone neutro do mesmo tamanho. */
  export function ExerciseImage({ url, width, height, accessibilityLabel }: ExerciseImageProps) {
    const [failed, setFailed] = useState(false);
    const source = failed ? null : resolveExerciseImage(url);
    return (
      <View style={[styles.box, { width, height }]} accessibilityLabel={accessibilityLabel} accessible>
        {source ? (
          <Image source={{ uri: source }} style={StyleSheet.absoluteFill} contentFit="cover" onError={() => setFailed(true)} transition={150} />
        ) : (
          <Ionicons name="barbell-outline" size={Math.min(height * 0.5, 48)} color={colors.textFaint} />
        )}
      </View>
    );
  }

  const styles = StyleSheet.create({
    box: { borderRadius: radii.control, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  });
  ```
  Teste `ExerciseImage.test.tsx`:
  - com `url={null}`, `getByLabelText('Imagem de Supino')` existe;
  - com URL, o elemento de imagem existe (`UNSAFE_getByType(Image)` de `expo-image`).

  Se o `expo-image` não renderizar no Jest, criar o mock em `__mocks__/expo-image.tsx` (um `View`) e registrar no `jest.config`, como os outros mocks do projeto.

- [ ] **Step 4: Usar nas telas.**
  - **Detalhe** (`ExerciseDetailView.tsx`), depois do bloco do título:
    ```tsx
    {exercise.imageUrl ? <ExerciseImage url={exercise.imageUrl} width="100%" height={200} accessibilityLabel={`Imagem de ${exercise.name}`} /> : null}
    ```
  - **Seletor** (`ExercisePicker.tsx`): na linha do exercício, um `ExerciseImage` de 40×40 antes do bloco de nome (layout em linha com `gap`).
  - **Treino:** em `active-logic.ts`, acrescentar `imageUrl: string | null` ao `ExerciseVM` (`exercise?.imageUrl ?? null`). Em `ExerciseCard.tsx`, um `ExerciseImage` de 32×32 antes do nome no cabeçalho.
  - Conferir que os testes existentes de seletor e treino seguem passando. O rótulo `Imagem de X` não deve colidir com outras buscas por texto, porque os testes buscam por `getByText` e rótulos específicos.

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest src/features && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src __mocks__ jest.config.js && git commit -m "feat(exercícios): imagem no detalhe, no seletor e no treino"
  ```
  (incluir `__mocks__` e o `jest.config` só se tiverem mudado)

---

### Task 2: Imagens do catálogo (free-exercise-db)

**Goal:** Imagens de domínio público para os exercícios do catálogo que tiverem correspondência, publicadas com o site e gravadas no `image_url` por migration.

**Files:**
- Create:
  - `scripts/exercise-images-map.json` (nome do catálogo → id do free-exercise-db);
  - `scripts/fetch-exercise-images.py`;
  - `public/exercise-images/*.jpg`;
  - `supabase/migrations/20261204000100_catalog_images.sql` (gerada pelo script).
- Modify:
  - `scripts/precache.js` e `src/services/__tests__/sw.test.ts` (as imagens ficam fora do pré-cache);
  - `docs/setup.md` (créditos e como regenerar).

**Acceptance Criteria:**
- [ ] O mapa cobre os exercícios do catálogo com correspondência clara. Os sem correspondência ficam fora; não se força uma imagem errada.
- [ ] O script:
  - lê o mapa e o `exercises.json` baixado;
  - baixa só a primeira imagem de cada id mapeado;
  - reduz para 480 px de largura (JPEG, qualidade 80);
  - grava em `public/exercise-images/<slug>.jpg`, com slug ASCII a partir do nome em português (ex.: `supino-reto-barra.jpg`);
  - gera a migration com um `update public.exercises set image_url = 'exercise-images/<slug>.jpg' where user_id is null and name = '<nome>';` por imagem.
- [ ] Rodar de novo não baixa o que já existe.
- [ ] `precacheList` ignora `exercise-images/` (teste em `sw.test.ts`).
- [ ] O `docs/setup.md` credita o free-exercise-db (Unlicense) e explica como regenerar.

**Verify:** `python -I scripts/fetch-exercise-images.py <pasta-do-download>` → lista N imagens; `npx jest src/services && npx supabase db reset && npx supabase test db` → PASS.

**Steps:**

- [ ] **Step 1: Baixar o índice.** Criar uma pasta nova no scratchpad (ex.: `<scratchpad>/free-exercise-db/`) e baixar `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json`. Cada item tem `id`, `name`, `equipment` e `images` (ex.: `["Barbell_Bench_Press_-_Medium_Grip/0.jpg", ...]`).

- [ ] **Step 2: Mapa.**
  - Listar os 111 nomes do catálogo, lidos de `20261128000100_exercise_catalog.sql`.
  - Para cada um, escolher o `id` do free-exercise-db que corresponde ao mesmo movimento e equipamento. Ex.: "Supino reto (barra)" → `Barbell_Bench_Press_-_Medium_Grip`; "Supino reto (halteres)" → `Dumbbell_Bench_Press`.
  - Na dúvida, deixar de fora.
  - Gravar em `scripts/exercise-images-map.json` como `{ "Supino reto (barra)": "Barbell_Bench_Press_-_Medium_Grip", ... }`.
  - Conferir com um script rápido que todo id existe no índice.

- [ ] **Step 3: Script** — `scripts/fetch-exercise-images.py`:
  ```python
  """Baixa e reduz as imagens do catálogo (spec §16.3) a partir do free-exercise-db (Unlicense).
  Uso: python -I scripts/fetch-exercise-images.py <pasta com exercises.json baixado>
  Grava public/exercise-images/<slug>.jpg e supabase/migrations/20261204000100_catalog_images.sql."""
  import io, json, sys, unicodedata, re, urllib.request
  from pathlib import Path
  from PIL import Image

  ROOT = Path(__file__).resolve().parent.parent
  RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

  def slug(name):
      ascii_name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
      return re.sub(r'[^a-z0-9]+', '-', ascii_name.lower()).strip('-')

  def main(download_dir):
      index = {e['id']: e for e in json.loads((Path(download_dir) / 'exercises.json').read_text(encoding='utf8'))}
      mapping = json.loads((ROOT / 'scripts' / 'exercise-images-map.json').read_text(encoding='utf8'))
      out_dir = ROOT / 'public' / 'exercise-images'
      out_dir.mkdir(parents=True, exist_ok=True)
      lines = ['-- Gerado por scripts/fetch-exercise-images.py: imagens do catálogo (free-exercise-db, Unlicense).']
      for name, ex_id in sorted(mapping.items()):
          images = index[ex_id]['images']
          target = out_dir / f'{slug(name)}.jpg'
          if not target.exists():
              with urllib.request.urlopen(RAW + images[0]) as resp:
                  img = Image.open(io.BytesIO(resp.read())).convert('RGB')
              if img.width > 480:
                  img = img.resize((480, round(img.height * 480 / img.width)))
              img.save(target, 'JPEG', quality=80, optimize=True)
          sql_name = name.replace("'", "''")
          lines.append(f"update public.exercises set image_url = 'exercise-images/{target.name}' where user_id is null and name = '{sql_name}';")
      (ROOT / 'supabase' / 'migrations' / '20261204000100_catalog_images.sql').write_text('\n'.join(lines) + '\n', encoding='utf8')
      print(f'{len(mapping)} imagens')

  if __name__ == '__main__':
      main(sys.argv[1])
  ```
  Rodar `python -I scripts/fetch-exercise-images.py "<scratchpad>/free-exercise-db"`. Abrir 3 ou 4 imagens geradas para conferir que batem com o exercício.

- [ ] **Step 4: Fora do pré-cache.**
  - Em `scripts/precache.js`, ignorar o prefixo `exercise-images/` em `precacheList`: `!f.startsWith('exercise-images/')`.
  - Em `sw.test.ts`, um caso: `precacheList(['exercise-images/a.jpg', 'icons/x.png'])` devolve `['icons/x.png']`.
  - O service worker já guarda os arquivos do site no primeiro uso (`asset` cache-first).

- [ ] **Step 5: Docs.** Em `docs/setup.md`, na seção do PWA, explicar:
  - "Imagens do catálogo: free-exercise-db (github.com/yuhonas/free-exercise-db), domínio público (Unlicense)";
  - como regenerar: baixar o `dist/exercises.json`, editar o mapa e rodar o script.

- [ ] **Step 6: Verificar e commitar.** Rodar `npx jest src/services && npx supabase db reset && npx supabase test db`. Esperado: PASS. No local, conferir:
  ```sql
  select count(*) from exercises where image_url is not null
  ```
  O resultado deve ser igual ao número do mapa. Depois:
  ```bash
  git add scripts public/exercise-images supabase/migrations docs/setup.md src/services && git commit -m "feat(catálogo): imagens de domínio público nos exercícios"
  ```

---

### Task 3: Enviar foto do exercício (web)

**Goal:** No detalhe do exercício, "Adicionar imagem" ou "Trocar imagem" para o dono (personalizado) e para o admin (catálogo). Também "Remover imagem". Só na web.

**Files:**
- Create: `src/features/exercises/pick-image.web.ts`, `src/features/exercises/pick-image.ts` (nativo: devolve `null`), `src/features/exercises/ExerciseImageActions.tsx`
- Modify: `src/services/online-api.ts`, `src/testing/fake-online-api.ts`, `src/features/exercises/ExerciseDetailView.tsx`
- Test: `src/features/exercises/__tests__/ExerciseImageActions.test.tsx`

**Acceptance Criteria:**
- [ ] `OnlineApi.uploadExerciseImage(path, blob)` sobe com `upsert` e `contentType: 'image/jpeg'` e devolve a URL pública com `?v=<timestamp>`, para não usar a versão antiga do cache.
- [ ] `pickExerciseImage()`:
  - na web, abre o seletor de arquivo (`accept="image/*"`) e reduz no `canvas` para no máximo 600 px no maior lado, em JPEG com qualidade 0,82;
  - devolve um `Blob`, ou `null` se cancelar;
  - no nativo, o arquivo `pick-image.ts` devolve sempre `null` e expõe `canPickImage = false`.
- [ ] `ExerciseImageActions({ exercise, isAdmin })`:
  - aparece só quando `canPickImage` e o exercício é próprio, ou do catálogo com `isAdmin`;
  - o caminho é `catalog/<id>.jpg` no catálogo e `<userId>/<id>.jpg` no próprio;
  - depois do upload, chama `repos.exercises.update(id, { imageUrl })` e mostra "Imagem atualizada.";
  - "Remover imagem" grava `imageUrl: null`;
  - erros mostram `onlineErrorMessage`.
- [ ] Na área do aluno (`readOnly`), nada aparece.

**Verify:** `npx jest src/features/exercises && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: API.**
  - Interface:
    ```ts
      /** Sobe a imagem (JPEG) no bucket exercise-images e devolve a URL pública. */
      uploadExerciseImage(path: string, image: Blob): Promise<string>;
    ```
  - Supabase:
    ```ts
        async uploadExerciseImage(path, image) {
          const bucket = client.storage.from('exercise-images');
          const { error } = await bucket.upload(path, image, { upsert: true, contentType: 'image/jpeg' });
          check(error);
          return `${bucket.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
        },
    ```
  - Falsa: guarda `uploads: Record<string, Blob>` e devolve `https://fake.storage/${path}?v=1` (respeita `failWith`).

- [ ] **Step 2: Seletor de imagem.**
  - `src/features/exercises/pick-image.ts`:
    ```ts
    /** No app nativo o envio de imagem ainda não existe (spec §16.3): só na web. */
    export const canPickImage = false;
    export async function pickExerciseImage(): Promise<Blob | null> {
      return null;
    }
    ```
  - `src/features/exercises/pick-image.web.ts`:
    ```ts
    export const canPickImage = true;

    /** Abre o seletor de arquivo e reduz a imagem para JPEG de até 600 px no maior lado. */
    export function pickExerciseImage(): Promise<Blob | null> {
      return new Promise((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = () => {
          const file = input.files?.[0];
          if (!file) return resolve(null);
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            const scale = Math.min(1, 600 / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Falha ao converter a imagem'))), 'image/jpeg', 0.82);
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Imagem inválida'));
          };
          img.src = url;
        };
        input.click();
      });
    }
    ```
  - No Jest, que usa a resolução nativa, `pick-image.ts` é o carregado. O teste do componente mocka o módulo com `jest.mock('@/features/exercises/pick-image', () => ({ canPickImage: true, pickExerciseImage: jest.fn() }))`.

- [ ] **Step 3: Teste do componente (falha)** — `ExerciseImageActions.test.tsx`:
  - com o mock acima, `pickExerciseImage` devolvendo `new Blob(['x'], { type: 'image/jpeg' })`;
  - um exercício próprio criado em `testRepos()` (`repos.exercises.create(...)`);
  - render com `online` falso:
    - pressionar "Adicionar imagem" leva a `online.uploads` ter a chave `${USER_ID}/${id}.jpg`;
    - aparece "Imagem atualizada.";
    - `(await repos.exercises.get(id))?.imageUrl` começa com `https://fake.storage/`;
    - depois "Remover imagem" volta a `null`.
  - Outro caso: um exercício do catálogo com `isAdmin={false}` não mostra o botão.

- [ ] **Step 4: Componente** — `src/features/exercises/ExerciseImageActions.tsx`:
  - `useData()` (repos), `useOnlineApi()` e o estado `busy`/`message`;
  - se `!canPickImage || !(exercise.userId !== null || isAdmin)`, devolve `null`;
  - `path = exercise.userId === null ? `catalog/${exercise.id}.jpg` : `${exercise.userId}/${exercise.id}.jpg``;
  - fluxo: `const blob = await pickExerciseImage(); if (!blob) return; const url = await api.uploadExerciseImage(path, blob); await repos.exercises.update(exercise.id, { imageUrl: url });`;
  - botões: `Button` "Adicionar imagem" ou "Trocar imagem" (conforme `exercise.imageUrl`), `variant="secondary"`, `size="sm"`; e "Remover imagem" (`variant="ghost"`), quando houver imagem.

- [ ] **Step 5: No detalhe.** Em `ExerciseDetailView.tsx`, logo abaixo da imagem (ou do título, se não houver imagem): `{!readOnly ? <ExerciseImageActions exercise={exercise} isAdmin={isAdmin} /> : null}`. Usar a variável `isAdmin` que o arquivo já calcula.

- [ ] **Step 6: Verificar e commitar.** Rodar `npx jest src/features/exercises && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src && git commit -m "feat(exercícios): enviar foto do exercício (web)"
  ```

---

### Task 4: Tela de Ajuda

**Goal:** Guia curto embutido no app, aberto pelo Perfil.

**Files:**
- Create: `src/features/help/help-content.ts`, `src/features/help/HelpView.tsx`, `app/(app)/help.tsx`
- Modify: `app/(app)/(tabs)/profile.tsx`
- Test: `src/features/help/__tests__/HelpView.test.tsx`

**Acceptance Criteria:**
- [ ] `HELP_SECTIONS: { id, title, items: string[] }[]` com as seções:
  - **Começar um treino:** livre ou por rotina; ✓ conclui com os valores mostrados; tipos de série A/D/F; descanso; finalizar.
  - **Rotinas:** criar; faixa "8-12"; anotações da rotina; instrução por exercício; supersérie.
  - **Histórico e exercícios:** editar treino; recordes e gráfico; nota fixa do exercício; imagem.
  - **Treinador:** @usuário; convite; área do aluno; rotinas do treinador.
  - **Social:** seguir; perfil privado; Feed; curtir e comentar; perfil da pessoa e copiar rotina.
  - **Instalar no celular e offline:** Android "Instalar app"; iPhone "Adicionar à Tela de Início"; funciona offline e sincroniza depois; Feed, Trainer e Pessoas precisam de internet.
  - **Conta:** trocar senha no Perfil; sair com alterações não sincronizadas.

  Textos curtos, em português, do ponto de vista de quem usa.
- [ ] `HelpView`:
  - lista as seções com o título tocável (`accessibilityRole="button"`, `accessibilityState={{ expanded }}`);
  - tocar abre e fecha os itens;
  - começa com tudo fechado;
  - tem o botão Voltar.
- [ ] O Perfil tem o botão "Ajuda" (ícone `help-circle-outline`) acima de "Sair", que leva a `/help`.

**Verify:** `npx jest src/features/help && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/features/help/__tests__/HelpView.test.tsx`:
  ```tsx
  import { fireEvent, render, screen } from '@testing-library/react-native';
  import { HELP_SECTIONS } from '@/features/help/help-content';
  import { HelpView } from '@/features/help/HelpView';

  describe('HelpView', () => {
    it('abre e fecha as seções', async () => {
      await render(<HelpView onClose={jest.fn()} />);
      const first = HELP_SECTIONS[0];
      expect(screen.getByText(first.title)).toBeTruthy();
      expect(screen.queryByText(first.items[0])).toBeNull();
      await fireEvent.press(screen.getByText(first.title));
      expect(screen.getByText(first.items[0])).toBeTruthy();
      await fireEvent.press(screen.getByText(first.title));
      expect(screen.queryByText(first.items[0])).toBeNull();
    });

    it('tem as seções principais', () => {
      expect(HELP_SECTIONS.map((s) => s.id)).toEqual(['treino', 'rotinas', 'historico', 'treinador', 'social', 'instalar', 'conta']);
      for (const s of HELP_SECTIONS) expect(s.items.length).toBeGreaterThan(0);
    });
  });
  ```

- [ ] **Step 2: Conteúdo e tela.**
  - `help-content.ts`: as 7 seções com os ids acima e de 3 a 6 itens cada. Exemplos de texto:
    - "Toque no ✓ para concluir a série com os valores mostrados em cinza.";
    - "Nas reps da rotina, escreva uma faixa como 8-12: no treino ela aparece como dica.";
    - "Sem internet o app continua funcionando; seus treinos sincronizam quando a rede voltar.".
  - `HelpView.tsx`:
    - `ScreenContainer` com o cabeçalho (Voltar + "Ajuda"), como em `PersonView`;
    - estado `open: Set<string>`;
    - cada seção num `Card`, com um `Pressable` no título (o ícone `chevron-down`/`chevron-up` à direita) e, aberta, os itens como `AppText` com "• ".

- [ ] **Step 3: Rota e Perfil.**
  - `app/(app)/help.tsx`, no molde de `app/(app)/social/people.tsx`:
    ```tsx
    import { useRouter } from 'expo-router';
    import { SafeAreaView } from 'react-native-safe-area-context';
    import { HelpView } from '@/features/help/HelpView';
    import { colors } from '@/ui/theme';

    export default function HelpScreen() {
      const router = useRouter();
      const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
          <HelpView onClose={close} />
        </SafeAreaView>
      );
    }
    ```
  - No Perfil, antes da área de "Sair":
    ```tsx
          <View style={styles.spaced}>
            <Button label="Ajuda" icon="help-circle-outline" variant="secondary" onPress={() => router.push('/help')} fullWidth />
          </View>
    ```
    Importar `Button` de `@/ui/components`.
  - Rodar `npx expo customize tsconfig.json` se o `tsc` acusar a rota nova.

- [ ] **Step 4: Verificar e commitar.** Rodar `npx jest && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src app && git commit -m "feat(ajuda): guia do app no Perfil"
  ```

---

### Task 5: Publicar e verificar (manual)

**Goal:** Migrations na nuvem, site publicado e teste do dono.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] Com aprovação do dono, `npx supabase db push --remote` aplicou as 2 migrations do Plano 11 (coluna e bucket; imagens do catálogo).
- [ ] O deploy do PowerSync não muda: o `SELECT *` já inclui a coluna nova. Se o app não trouxer `image_url` depois do sync, o dono refaz o deploy do sync-config.
- [ ] Branch mesclada na `main` e publicada, com aprovação do dono. O deploy passou.
- [ ] No site:
  - os exercícios do catálogo mostram as imagens no detalhe, no seletor e no treino;
  - enviar uma foto num exercício próprio funciona;
  - o admin troca a imagem de um do catálogo;
  - a Ajuda abre pelo Perfil;
  - a imagem continua aparecendo offline depois de vista uma vez.

**Verify:** Manual. Registrar nas notas, na seção "Resultado da verificação do Plano 11".

# Spike PowerSync (Task 1)

## Versões instaladas
- @powersync/common 1.58.0
- @powersync/react-native 1.35.11
- @powersync/op-sqlite 0.9.17
- @op-engineering/op-sqlite ^15.2.14 (15.2.14)
- @powersync/web 1.39.2
- @journeyapps/wa-sqlite ^1.5.0
- @journeyapps/react-native-quick-sqlite ^2.5.2 (peer de @powersync/react-native 1.x)
- @azure/core-asynciterator-polyfill

## Desvios do plano
- `npx expo install ...` falhou com ERESOLVE: `@powersync/react-native@2.4.1` (latest) exige `@op-engineering/op-sqlite >=17.1 <19`,
  mas `@powersync/op-sqlite@0.9.17` (latest) só aceita op-sqlite 13–15 e `@powersync/common ^1.58`. Resolvido fixando
  toda a linha 1.x (common 1.58.0, react-native 1.35.11, web 1.39.2, op-sqlite 15.x) via `npm install` com versões explícitas.
  Rever quando `@powersync/op-sqlite` publicar suporte à linha 2.x/op-sqlite 17+.
- `@journeyapps/react-native-quick-sqlite` adicionado por ser peer obrigatório de `@powersync/react-native` 1.x (não é usado em runtime; o driver é op-sqlite).
- `npx powersync-web copy-assets -o public` existe e funcionou (bin `powersync-web` -> `bin/powersync.cjs`).
- APIs conferidas nos .d.ts: `OPSqliteOpenFactory`, `WASQLiteOpenFactory` (opção `worker` string), `PowerSyncDatabase` (`database`, `sync.worker`, `flags`) existem como no plano; nenhum ajuste de código.

## Assets web gerados
`public/@powersync/worker/WASQLiteDB.umd.js`, `public/@powersync/worker/SharedSyncImplementation.umd.js`
(+ chunks `node_modules_pnpm_journeyapps_wa-sqlite_*.umd.js` e 4 arquivos `.wasm` em `public/@powersync/`).
Os caminhos em `open-database.web.ts` batem com os nomes reais.

## Verificações automáticas
- `npx tsc --noEmit`: ok
- `npx jest`: ok
- `npx expo export --platform web`: ok (rota `/spike` empacotada)

## Resultado web
**OK (2026-11-28).** `npx expo start --web`, rota `/spike`: `spike ok: 1 linha(s)`, `2` após recarregar e `4` depois de mais recargas, ou seja, persiste em IndexedDB/OPFS. O código ficou igual ao do plano, sem flags extras.

Observação: com `CI=1 npx expo start` o Metro não recarrega alterações e a primeira tentativa falhou com `NetworkError ... importScripts` num chunk do wa-sqlite. Com o servidor normal funcionou. Se esse erro voltar, teste `flags: { enableMultiTabs: false }` antes de `useWebWorker: false`.

Os assets em `public/@powersync/` não são versionados (nomes longos quebram o git no Windows). Eles são gerados pelo script `postinstall` (`powersync-web copy-assets -o public`).

## Resultado Android
PENDENTE: esta máquina não tem Android SDK/Java. Necessário Android Studio + `npx expo run:android`, depois abrir
`treinos://spike` (`npx uri-scheme open "treinos://spike" --android`).

# App de Treinos — Recuperação de senha e confirmação por código

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pessoa recupera a senha sozinha com um código enviado por email, confirma a conta nova com um código e troca a senha no Perfil (spec §15).

**Architecture:**
- **Regras puras** (`auth-rules.ts`): validar código e nova senha, traduzir os erros novos do Supabase.
- **Serviço** (`auth.ts`): funções finas sobre o `supabase.auth`:
  - `requestPasswordReset`, `resetPassword`, `confirmSignUp`, `resendSignUpCode`, `changePassword`;
  - `signUp` passa a dizer se precisa de confirmação;
  - `signIn` passa a dizer se a conta não foi confirmada.
- **Sessão segura** (`session-gate.ts` + `SessionProvider.holdSession`): enquanto a troca de senha roda, mudanças de sessão ficam guardadas e só são publicadas no fim. Assim a navegação não troca de tela no meio.
- **Telas:** recebem as funções de autenticação por props, para os testes usarem versões falsas. As rotas ligam as funções reais.
  - `ResetPasswordView`: rota `/reset-password`.
  - `ConfirmEmailView`: passo dentro do login.
  - `ChangePasswordCard`: no Perfil.
- **Emails:** templates em português em `supabase/templates/`. O SMTP (Brevo) é configurado no painel, pelo dono.

**Tech Stack:** Expo SDK 58 + expo-router, supabase-js v2 (`verifyOtp`, `resetPasswordForEmail`, `resend`, `updateUser`), Jest + RNTL, Supabase CLI local (Mailpit).

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §15.

---

## Contexto para quem executa

- **Onde:** branch `feat/senha-codigo` (a partir da `main`), em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Verificação:** `npx tsc --noEmit` e `npx jest`. São 548 testes passando no início.
- **Testes de tela:**
  - padrão: `import { fireEvent, screen, waitFor } from '@testing-library/react-native'`;
  - componentes sem dados usam `render` direto do RNTL;
  - o RNTL junta espaços repetidos no texto.
- **Componentes de UI** (de `@/ui/components`):
  - `AppText` (`variant`, `tone`);
  - `Button` (`label`, `onPress`, `variant`, `loading`, `disabled`);
  - `TextField` (`label`, `error`, mais as props de `TextInput`);
  - `Card`.
- **Tipo de ref do TextInput:** `TextInputInstance` de `react-native`.
- **`AuthResult`** já existe em `src/services/auth.ts`: `{ ok: true } | { ok: false; message: string }`.
- **Supabase local:** `npx supabase start` com o Docker Desktop aberto. O Mailpit fica em http://127.0.0.1:54324.
- **Mensagens do Supabase (GoTrue) que importam:**
  - `Token has expired or is invalid`: código errado ou vencido;
  - `New password should be different from the old password.`;
  - `For security purposes, you can only request this after 37 seconds.`;
  - `Email not confirmed`.

---

### Task 0: Regras e serviço de autenticação

**Goal:** Validar código e nova senha, traduzir os erros novos e expor as funções de recuperação, confirmação e troca de senha.

**Files:**
- Modify: `src/services/auth-rules.ts`, `src/services/auth.ts`
- Test: `src/services/__tests__/auth.test.ts`

**Acceptance Criteria:**
- [ ] `normalizeOtp(' 123 456 ')` devolve `'123456'`.
- [ ] `validateOtp` aceita de 6 a 10 dígitos. Para o resto, devolve `'Informe o código de 6 dígitos do email'`.
- [ ] `validateNewPassword(senha, confirmação)`:
  - devolve `'A senha precisa de ao menos 6 caracteres'` para senha curta;
  - devolve `'As senhas não conferem'` quando a confirmação for diferente;
  - senão, devolve `null`.
- [ ] `authErrorMessage` traduz:
  - `Token has expired or is invalid` → `'Código inválido ou expirado'`;
  - a mensagem de "senha igual à anterior" → `'A nova senha precisa ser diferente da atual'`;
  - `For security purposes, you can only request this after N seconds.` → `'Espere N segundos para pedir outro código'`.
- [ ] `signUp` devolve `{ ok: true, needsConfirmation }`. O valor é verdadeiro quando o Supabase cria o usuário sem sessão.
- [ ] `signIn` devolve `{ ok: false, message, unconfirmed: true }` quando o erro é `Email not confirmed`.
- [ ] Existem `requestPasswordReset`, `resetPassword`, `confirmSignUp`, `resendSignUpCode` e `changePassword`. `resetPassword` roda tudo dentro do `hold` recebido e, se gravar a senha falhar, encerra a sessão local.

**Verify:** `npx jest src/services/__tests__/auth.test.ts && npx tsc --noEmit` → PASS, sem erros.

**Steps:**

- [ ] **Step 1: Testes das regras (falham)** — acrescentar ao fim de `src/services/__tests__/auth.test.ts` (e incluir `normalizeOtp, validateNewPassword, validateOtp` no import de `@/services/auth-rules`):

```ts
describe('código e nova senha', () => {
  it('normaliza e valida o código', () => {
    expect(normalizeOtp(' 123 456 ')).toBe('123456');
    expect(validateOtp('123456')).toBeNull();
    expect(validateOtp('12345678')).toBeNull();
    expect(validateOtp('12345')).toBe('Informe o código de 6 dígitos do email');
    expect(validateOtp('12a456')).toBe('Informe o código de 6 dígitos do email');
  });

  it('valida a nova senha e a confirmação', () => {
    expect(validateNewPassword('segredo1', 'segredo1')).toBeNull();
    expect(validateNewPassword('123', '123')).toBe('A senha precisa de ao menos 6 caracteres');
    expect(validateNewPassword('segredo1', 'segredo2')).toBe('As senhas não conferem');
  });

  it('traduz os erros de código e de senha', () => {
    expect(authErrorMessage('Token has expired or is invalid')).toBe('Código inválido ou expirado');
    expect(authErrorMessage('New password should be different from the old password.')).toBe('A nova senha precisa ser diferente da atual');
    expect(authErrorMessage('For security purposes, you can only request this after 37 seconds.')).toBe('Espere 37 segundos para pedir outro código');
  });
});
```

Rodar `npx jest src/services/__tests__/auth.test.ts`. Esperado: FAIL, porque `normalizeOtp` não existe.

- [ ] **Step 2: Regras** — em `src/services/auth-rules.ts`:
  - acrescentar ao `MESSAGES`:
    ```ts
      'Token has expired or is invalid': 'Código inválido ou expirado',
      'New password should be different from the old password.': 'A nova senha precisa ser diferente da atual',
    ```
  - antes do `if (/rate limit/i...)`, acrescentar:
    ```ts
      const wait = /only request this after (\d+) seconds/i.exec(message);
      if (wait) return `Espere ${wait[1]} segundos para pedir outro código`;
    ```
  - no fim do arquivo:
    ```ts
    /** O Supabase gera códigos de 6 a 10 dígitos (configurável no painel). */
    export function normalizeOtp(code: string): string {
      return code.replace(/\s+/g, '');
    }

    export function validateOtp(code: string): string | null {
      return /^\d{6,10}$/.test(normalizeOtp(code)) ? null : 'Informe o código de 6 dígitos do email';
    }

    export function validateNewPassword(password: string, confirmation: string): string | null {
      if (password.length < 6) return 'A senha precisa de ao menos 6 caracteres';
      if (password !== confirmation) return 'As senhas não conferem';
      return null;
    }
    ```

- [ ] **Step 3: Serviço** — trocar o conteúdo de `src/services/auth.ts` por:

```ts
import { authErrorMessage, normalizeInviteCode, normalizeOtp } from './auth-rules';
import { supabase } from './supabase';

export type AuthResult = { ok: true } | { ok: false; message: string };
export type SignInResult = { ok: true } | { ok: false; message: string; unconfirmed?: boolean };
export type SignUpResult = { ok: true; needsConfirmation: boolean } | { ok: false; message: string };
/** Segura as mudanças de sessão até `fn` terminar (SessionProvider.holdSession). */
export type HoldSession = <T>(fn: () => Promise<T>) => Promise<T>;

const result = (error: { message: string } | null): AuthResult =>
  error ? { ok: false, message: authErrorMessage(error.message) } : { ok: true };

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error?.message === 'Email not confirmed') return { ok: false, message: authErrorMessage(error.message), unconfirmed: true };
  return result(error);
}

/** O código vai em `user_metadata.invite_code`; o hook `before_user_created` o valida e consome. */
export async function signUp(email: string, password: string, inviteCode: string): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { invite_code: normalizeInviteCode(inviteCode) } },
  });
  if (error) return { ok: false, message: authErrorMessage(error.message) };
  // Com "Confirm email" ligado, o usuário é criado sem sessão e recebe o código por email.
  return { ok: true, needsConfirmation: !data.session };
}

/** Confirma a conta com o código do email; a sessão criada leva para dentro do app. */
export async function confirmSignUp(email: string, code: string): Promise<AuthResult> {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: normalizeOtp(code), type: 'email' });
  return result(error);
}

export async function resendSignUpCode(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resend({ email: email.trim(), type: 'signup' });
  return result(error);
}

/** Envia o código de recuperação. Não revela se o email tem conta (o Supabase responde igual). */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  return result(error);
}

/**
 * Valida o código e grava a nova senha. Validar o código já cria a sessão; o `hold` impede a
 * navegação de trocar de tela antes de a senha ser gravada. Se gravar falhar, a sessão é encerrada.
 */
export async function resetPassword(email: string, code: string, password: string, hold: HoldSession): Promise<AuthResult> {
  return hold(async () => {
    const verified = await supabase.auth.verifyOtp({ email: email.trim(), token: normalizeOtp(code), type: 'recovery' });
    if (verified.error) return result(verified.error);
    const updated = await supabase.auth.updateUser({ password });
    if (updated.error) {
      await supabase.auth.signOut({ scope: 'local' });
      return result(updated.error);
    }
    return { ok: true } as const;
  });
}

export async function changePassword(password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.updateUser({ password });
  return result(error);
}

/**
 * Encerra só a sessão deste aparelho. O escopo 'local' remove a sessão guardada antes de qualquer
 * chamada de rede, então funciona offline (o padrão 'global' falha offline e mantém a sessão).
 */
export async function signOut(): Promise<AuthResult> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return result(error);
}
```

- [ ] **Step 4: Ajustar quem usa `signUp`.** Em `app/sign-in.tsx`, a linha do `else if (mode === 'signUp')` continua compilando, porque `result.ok` ainda existe. A Task 3 troca esse trecho.

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest src/services/__tests__/auth.test.ts && npx tsc --noEmit`. Esperado: PASS e nenhum erro. Depois:

```bash
git add src/services/auth-rules.ts src/services/auth.ts src/services/__tests__/auth.test.ts
git commit -m "feat(auth): regras e serviço de código por email e troca de senha"
```

---

### Task 1: Segurar a sessão durante a troca de senha

**Goal:** `SessionProvider` ganha `holdSession(fn)`: enquanto `fn` roda, os novos estados de sessão ficam guardados, e o último é publicado quando `fn` termina, com sucesso ou com erro.

**Files:**
- Create: `src/services/session-gate.ts`
- Modify: `src/services/SessionProvider.tsx`
- Test: `src/services/__tests__/session-gate.test.ts`

**Acceptance Criteria:**
- [ ] Sem hold, `push(s)` publica na hora.
- [ ] Durante o hold, nada é publicado. Ao terminar, publica só o último estado recebido. Se nada chegou, não publica.
- [ ] Holds aninhados só liberam quando o último termina.
- [ ] Se `fn` lança erro, o hold é liberado e o erro é repassado.
- [ ] `useSession().holdSession` existe. O valor padrão do contexto só executa `fn`.

**Verify:** `npx jest src/services/__tests__/session-gate.test.ts && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/services/__tests__/session-gate.test.ts`:

```ts
import { createSessionGate } from '@/services/session-gate';

describe('createSessionGate', () => {
  it('sem hold, publica na hora', () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    gate.push(1);
    expect(published).toEqual([1]);
  });

  it('durante o hold guarda e no fim publica só o último', async () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    const value = await gate.hold(async () => {
      gate.push(1);
      gate.push(2);
      expect(published).toEqual([]);
      return 'ok';
    });
    expect(value).toBe('ok');
    expect(published).toEqual([2]);
  });

  it('sem estado novo, não publica; holds aninhados liberam no último', async () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    await gate.hold(async () => undefined);
    expect(published).toEqual([]);
    await gate.hold(async () => {
      await gate.hold(async () => gate.push(3));
      expect(published).toEqual([]);
    });
    expect(published).toEqual([3]);
  });

  it('com erro, libera e repassa o erro', async () => {
    const published: number[] = [];
    const gate = createSessionGate<number>((s) => published.push(s));
    await expect(
      gate.hold(async () => {
        gate.push(4);
        throw new Error('falhou');
      }),
    ).rejects.toThrow('falhou');
    expect(published).toEqual([4]);
    gate.push(5);
    expect(published).toEqual([4, 5]);
  });
});
```

Rodar `npx jest src/services/__tests__/session-gate.test.ts`. Esperado: FAIL, porque o módulo não existe.

- [ ] **Step 2: Implementação** — `src/services/session-gate.ts`:

```ts
/**
 * Publica estados de sessão, mas permite "segurar": durante um hold, guarda só o último estado e
 * o publica quando o hold termina. Usado na recuperação de senha (spec §15), em que validar o
 * código já cria a sessão antes de a senha nova ser gravada.
 */
export function createSessionGate<S>(publish: (state: S) => void) {
  let holds = 0;
  let pending: { state: S } | null = null;

  return {
    push(state: S) {
      if (holds > 0) pending = { state };
      else publish(state);
    },
    async hold<T>(fn: () => Promise<T>): Promise<T> {
      holds += 1;
      try {
        return await fn();
      } finally {
        holds -= 1;
        if (holds === 0 && pending) {
          const { state } = pending;
          pending = null;
          publish(state);
        }
      }
    },
  };
}
```

- [ ] **Step 3: Ligar no `SessionProvider`** — em `src/services/SessionProvider.tsx`:
  - imports: `useRef` do React e `createSessionGate` de `./session-gate`; tipo `HoldSession` de `./auth`.
  - trocar a interface e o contexto:
    ```ts
    interface SessionState {
      user: LastUser | null;
      /** Sessão expirada e sem rede: o app segue com o último usuário até o token renovar. */
      offline: boolean;
      loading: boolean;
    }

    interface SessionValue extends SessionState {
      /** Segura as mudanças de sessão até `fn` terminar (troca de senha por código). */
      holdSession: HoldSession;
    }

    const SessionContext = createContext<SessionValue>({ user: null, offline: false, loading: true, holdSession: (fn) => fn() });
    ```
  - no começo do componente, depois do `useState`:
    ```ts
      const gate = useRef(createSessionGate<SessionState>(setState)).current;
    ```
  - dentro do `useEffect`, trocar as duas chamadas `setState({...})` por `gate.push({...})`. São duas: a de `apply` e a do erro de `getSession`.
  - no `return`:
    ```tsx
      return <SessionContext.Provider value={{ ...state, holdSession: gate.hold }}>{children}</SessionContext.Provider>;
    ```

- [ ] **Step 4: Verificar e commitar.** Rodar `npx jest src/services && npx tsc --noEmit`. Esperado: PASS. Depois:

```bash
git add src/services/session-gate.ts src/services/SessionProvider.tsx src/services/__tests__/session-gate.test.ts
git commit -m "feat(auth): segurar a sessão durante a troca de senha"
```

---

### Task 2: Tela "Esqueci minha senha"

**Goal:** Rota `/reset-password`, fora da área logada, em dois passos: email → código + nova senha. O login ganha o link "Esqueci minha senha".

**Files:**
- Create: `src/features/auth/ResetPasswordView.tsx`, `app/reset-password.tsx`
- Modify: `app/_layout.tsx`, `app/sign-in.tsx`
- Test: `src/features/auth/__tests__/ResetPasswordView.test.tsx`

**Acceptance Criteria:**
- [ ] Passo 1: com email inválido, mostra `Email inválido` e não chama `requestCode`. Com email válido, chama `requestCode(email)` e vai ao passo 2. O passo 2 mostra `Enviamos um código para <email>.`
- [ ] Passo 2:
  - código ou senhas inválidos mostram a mensagem da regra e não chamam `reset`;
  - com tudo válido, chama `reset(email, código, senha)`;
  - erro mostra a mensagem;
  - sucesso chama `onDone`.
- [ ] "Reenviar código" chama `requestCode` de novo e mostra `Código reenviado.` "Usar outro email" volta ao passo 1.
- [ ] Enter avança: email → enviar; código → senha → confirmação → salvar.
- [ ] `app/_layout.tsx` registra `reset-password` no grupo sem usuário. O login tem o link "Esqueci minha senha". O email não vai na URL, para não ficar no histórico do navegador.

**Verify:** `npx jest src/features/auth && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/features/auth/__tests__/ResetPasswordView.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ResetPasswordView } from '@/features/auth/ResetPasswordView';

const ok = { ok: true } as const;

function setup(over: Partial<{ requestCode: jest.Mock; reset: jest.Mock }> = {}) {
  const requestCode = over.requestCode ?? jest.fn(async () => ok);
  const reset = over.reset ?? jest.fn(async () => ok);
  const onDone = jest.fn();
  render(<ResetPasswordView initialEmail="" requestCode={requestCode} reset={reset} onDone={onDone} onBack={jest.fn()} />);
  return { requestCode, reset, onDone };
}

async function goToStep2() {
  fireEvent.changeText(screen.getByLabelText('Email'), 'ana@exemplo.com');
  fireEvent.press(screen.getByText('Enviar código'));
  await screen.findByText('Enviamos um código para ana@exemplo.com.');
}

describe('ResetPasswordView', () => {
  it('valida o email antes de pedir o código', () => {
    const { requestCode } = setup();
    fireEvent.changeText(screen.getByLabelText('Email'), 'ana');
    fireEvent.press(screen.getByText('Enviar código'));
    expect(screen.getByText('Email inválido')).toBeTruthy();
    expect(requestCode).not.toHaveBeenCalled();
  });

  it('pede o código, valida e troca a senha', async () => {
    const { requestCode, reset, onDone } = setup();
    await goToStep2();
    expect(requestCode).toHaveBeenCalledWith('ana@exemplo.com');

    fireEvent.changeText(screen.getByLabelText('Código'), '12345');
    fireEvent.press(screen.getByText('Salvar nova senha'));
    expect(screen.getByText('Informe o código de 6 dígitos do email')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Código'), '123 456');
    fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo2');
    fireEvent.press(screen.getByText('Salvar nova senha'));
    expect(screen.getByText('As senhas não conferem')).toBeTruthy();
    expect(reset).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    fireEvent.press(screen.getByText('Salvar nova senha'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(reset).toHaveBeenCalledWith('ana@exemplo.com', '123 456', 'segredo1');
  });

  it('mostra o erro do Supabase e permite reenviar ou trocar o email', async () => {
    const reset = jest.fn(async () => ({ ok: false as const, message: 'Código inválido ou expirado' }));
    const { requestCode, onDone } = setup({ reset });
    await goToStep2();
    fireEvent.changeText(screen.getByLabelText('Código'), '123456');
    fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    fireEvent.press(screen.getByText('Salvar nova senha'));
    expect(await screen.findByText('Código inválido ou expirado')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Reenviar código'));
    expect(await screen.findByText('Código reenviado.')).toBeTruthy();
    expect(requestCode).toHaveBeenCalledTimes(2);

    fireEvent.press(screen.getByText('Usar outro email'));
    expect(screen.getByText('Enviar código')).toBeTruthy();
  });
});
```

Rodar `npx jest src/features/auth`. Esperado: FAIL, porque o módulo não existe.

- [ ] **Step 2: Tela** — `src/features/auth/ResetPasswordView.tsx`:

```tsx
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import type { AuthResult } from '@/services/auth';
import { validateCredentials, validateNewPassword, validateOtp } from '@/services/auth-rules';
import { AppText, Button, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

export interface ResetPasswordViewProps {
  initialEmail: string;
  requestCode: (email: string) => Promise<AuthResult>;
  reset: (email: string, code: string, password: string) => Promise<AuthResult>;
  onDone: () => void;
  onBack: () => void;
}

/** Spec §15: recuperar a senha com o código enviado por email. */
export function ResetPasswordView({ initialEmail, requestCode, reset, onDone, onBack }: ResetPasswordViewProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: 'danger' | 'success' } | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmationRef = useRef<TextInputInstance>(null);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const send = (resend: boolean) =>
    run(async () => {
      const invalid = validateCredentials(email, '      ').email;
      if (invalid) return setMessage({ text: invalid, tone: 'danger' });
      const result = await requestCode(email.trim());
      if (!result.ok) return setMessage({ text: result.message, tone: 'danger' });
      setStep('code');
      if (resend) setMessage({ text: 'Código reenviado.', tone: 'success' });
    });

  const save = () =>
    run(async () => {
      const invalid = validateOtp(code) ?? validateNewPassword(password, confirmation);
      if (invalid) return setMessage({ text: invalid, tone: 'danger' });
      const result = await reset(email.trim(), code, password);
      if (!result.ok) return setMessage({ text: result.message, tone: 'danger' });
      onDone();
    });

  return (
    <View style={styles.root}>
      <AppText variant="title">Recuperar senha</AppText>
      {step === 'email' ? (
        <>
          <AppText tone="muted">Informe o email da sua conta. Enviaremos um código para você criar uma senha nova.</AppText>
          <TextField
            label="Email"
            accessibilityLabel="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            returnKeyType="send"
            onSubmitEditing={() => void send(false)}
          />
          <Button label="Enviar código" onPress={() => void send(false)} loading={busy} />
        </>
      ) : (
        <>
          <AppText tone="muted">{`Enviamos um código para ${email.trim()}.`}</AppText>
          <TextField
            label="Código"
            accessibilityLabel="Código"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            value={code}
            onChangeText={setCode}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Nova senha"
            accessibilityLabel="Nova senha"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => confirmationRef.current?.focus()}
          />
          <TextField
            ref={confirmationRef}
            label="Confirmar senha"
            accessibilityLabel="Confirmar senha"
            secureTextEntry
            value={confirmation}
            onChangeText={setConfirmation}
            returnKeyType="go"
            onSubmitEditing={() => void save()}
          />
          <Button label="Salvar nova senha" onPress={() => void save()} loading={busy} />
          <Button label="Reenviar código" variant="ghost" onPress={() => void send(true)} disabled={busy} />
          <Button
            label="Usar outro email"
            variant="ghost"
            onPress={() => {
              setStep('email');
              setMessage(null);
            }}
            disabled={busy}
          />
        </>
      )}
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
      <Button label="Voltar para o login" variant="ghost" onPress={onBack} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
```

O `TextField` precisa aceitar `ref` (Enter passa o foco para o próximo campo). No React 19, `ref` chega como prop comum e o `{...rest}` já o repassa ao `TextInput`. Falta só o tipo: em `src/ui/components/TextField.tsx`, importar `type Ref` de `react` e `type TextInputInstance` de `react-native`, e acrescentar a `TextFieldProps`:

```ts
  ref?: Ref<TextInputInstance>;
```

- [ ] **Step 3: Rota e navegação**
  - `app/reset-password.tsx`:
    ```tsx
    import { useLocalSearchParams, useRouter } from 'expo-router';
    import { View } from 'react-native';
    import { ResetPasswordView } from '@/features/auth/ResetPasswordView';
    import { requestPasswordReset, resetPassword } from '@/services/auth';
    import { useSession } from '@/services/SessionProvider';
    import { colors } from '@/ui/theme';

    export default function ResetPasswordScreen() {
      const router = useRouter();
      const { holdSession } = useSession();
      const params = useLocalSearchParams<{ email?: string }>();
      return (
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <ResetPasswordView
            initialEmail={typeof params.email === 'string' ? params.email : ''}
            requestCode={requestPasswordReset}
            reset={(email, code, password) => resetPassword(email, code, password, holdSession)}
            // Com a sessão liberada, o Stack.Protected leva para a área logada sozinho.
            onDone={() => undefined}
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
          />
        </View>
      );
    }
    ```
  - `app/_layout.tsx`: no `Stack.Protected guard={!user}`, depois de `sign-in`, acrescentar `<Stack.Screen name="reset-password" />`.
  - `app/sign-in.tsx`:
    - importar `useRouter` de `expo-router`;
    - criar `const router = useRouter();`;
    - depois do botão "Criar conta", acrescentar:
      ```tsx
            <Pressable style={styles.secondary} disabled={busy} onPress={() => router.push({ pathname: '/reset-password', params: email.trim() ? { email: email.trim() } : {} })}>
              <Text style={styles.secondaryText}>Esqueci minha senha</Text>
            </Pressable>
      ```

- [ ] **Step 4: Verificar e commitar.** Rodar `npx jest src/features/auth && npx tsc --noEmit`. Esperado: PASS. Depois:

```bash
git add src/features/auth app/reset-password.tsx app/_layout.tsx app/sign-in.tsx src/ui/components/TextField.tsx
git commit -m "feat(auth): tela Esqueci minha senha com código por email"
```

---

### Task 3: Confirmar a conta com o código

**Goal:** Depois de "Criar conta" com confirmação ligada, ou ao entrar com conta não confirmada, o login mostra o passo do código.

**Files:**
- Create: `src/features/auth/ConfirmEmailView.tsx`
- Modify: `app/sign-in.tsx`
- Test: `src/features/auth/__tests__/ConfirmEmailView.test.tsx`

**Acceptance Criteria:**
- [ ] `ConfirmEmailView` mostra `Enviamos um código para <email>.`. Valida o código com `validateOtp` antes de chamar `confirm(email, código)`. Mostra o erro devolvido.
- [ ] "Reenviar código" chama `resend(email)` e mostra `Código reenviado.`. "Voltar" chama `onBack`.
- [ ] No login:
  - "Criar conta" com `needsConfirmation` abre o passo do código;
  - sem confirmação, segue como hoje e a sessão entra no app;
  - "Entrar" com `unconfirmed` chama `resendSignUpCode` e abre o passo do código.

**Verify:** `npx jest src/features/auth && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/features/auth/__tests__/ConfirmEmailView.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ConfirmEmailView } from '@/features/auth/ConfirmEmailView';

describe('ConfirmEmailView', () => {
  it('valida, confirma e mostra erro', async () => {
    const confirm = jest.fn(async () => ({ ok: false as const, message: 'Código inválido ou expirado' }));
    render(<ConfirmEmailView email="ana@exemplo.com" confirm={confirm} resend={jest.fn()} onBack={jest.fn()} />);
    expect(screen.getByText('Enviamos um código para ana@exemplo.com.')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Código'), '12');
    fireEvent.press(screen.getByText('Confirmar'));
    expect(screen.getByText('Informe o código de 6 dígitos do email')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Código'), '654321');
    fireEvent.press(screen.getByText('Confirmar'));
    expect(await screen.findByText('Código inválido ou expirado')).toBeTruthy();
    expect(confirm).toHaveBeenCalledWith('ana@exemplo.com', '654321');
  });

  it('reenvia e volta', async () => {
    const resend = jest.fn(async () => ({ ok: true as const }));
    const onBack = jest.fn();
    render(<ConfirmEmailView email="ana@exemplo.com" confirm={jest.fn()} resend={resend} onBack={onBack} />);
    fireEvent.press(screen.getByText('Reenviar código'));
    expect(await screen.findByText('Código reenviado.')).toBeTruthy();
    expect(resend).toHaveBeenCalledWith('ana@exemplo.com');
    fireEvent.press(screen.getByText('Voltar'));
    expect(onBack).toHaveBeenCalled();
  });
});
```

Rodar `npx jest src/features/auth/__tests__/ConfirmEmailView.test.tsx`. Esperado: FAIL.

- [ ] **Step 2: Tela** — `src/features/auth/ConfirmEmailView.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AuthResult } from '@/services/auth';
import { validateOtp } from '@/services/auth-rules';
import { AppText, Button, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

export interface ConfirmEmailViewProps {
  email: string;
  confirm: (email: string, code: string) => Promise<AuthResult>;
  resend: (email: string) => Promise<AuthResult>;
  onBack: () => void;
}

/** Spec §15: confirmar a conta nova com o código do email. Ao confirmar, a sessão entra no app. */
export function ConfirmEmailView({ email, confirm, resend, onBack }: ConfirmEmailViewProps) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: 'danger' | 'success' } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(async () => {
      const invalid = validateOtp(code);
      if (invalid) return setMessage({ text: invalid, tone: 'danger' });
      const result = await confirm(email, code);
      if (!result.ok) setMessage({ text: result.message, tone: 'danger' });
    });

  const again = () =>
    run(async () => {
      const result = await resend(email);
      setMessage(result.ok ? { text: 'Código reenviado.', tone: 'success' } : { text: result.message, tone: 'danger' });
    });

  return (
    <View style={styles.root}>
      <AppText variant="title">Confirme seu email</AppText>
      <AppText tone="muted">{`Enviamos um código para ${email}.`}</AppText>
      <TextField
        label="Código"
        accessibilityLabel="Código"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        value={code}
        onChangeText={setCode}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Confirmar" onPress={() => void submit()} loading={busy} />
      <Button label="Reenviar código" variant="ghost" onPress={() => void again()} disabled={busy} />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
      <Button label="Voltar" variant="ghost" onPress={onBack} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
```

- [ ] **Step 3: Ligar no login** — em `app/sign-in.tsx`:
  - imports: `confirmSignUp` e `resendSignUpCode` de `@/services/auth`; `ConfirmEmailView` de `@/features/auth/ConfirmEmailView`.
  - estado: `const [confirming, setConfirming] = useState<string | null>(null);` (o email a confirmar).
  - trocar o corpo do `try` em `submit` por:
    ```ts
          if (mode === 'signIn') {
            const result = await signIn(email, password);
            if (result.ok) return;
            if ('unconfirmed' in result && result.unconfirmed) {
              await resendSignUpCode(email);
              setConfirming(email.trim());
            } else setMessage(result.message);
          } else {
            const result = await signUp(email, password, invite);
            if (!result.ok) setMessage(result.message);
            else if (result.needsConfirmation) setConfirming(email.trim());
          }
    ```
  - antes do `return (` principal:
    ```tsx
      if (confirming) {
        return (
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <ConfirmEmailView email={confirming} confirm={confirmSignUp} resend={resendSignUpCode} onBack={() => setConfirming(null)} />
          </View>
        );
      }
    ```
    Os hooks (`useState`, `useRef`, `useRouter`) ficam todos antes desse `if`.

- [ ] **Step 4: Verificar e commitar.** Rodar `npx jest src/features/auth && npx tsc --noEmit`. Esperado: PASS. Depois:

```bash
git add src/features/auth app/sign-in.tsx
git commit -m "feat(auth): confirmar a conta com o código do email"
```

---

### Task 4: Alterar senha no Perfil

**Goal:** Card "Senha" no Perfil, com nova senha e confirmação.

**Files:**
- Create: `src/features/profile/ChangePasswordCard.tsx`
- Modify: `app/(app)/(tabs)/profile.tsx`
- Test: `src/features/profile/__tests__/ChangePasswordCard.test.tsx`

**Acceptance Criteria:**
- [ ] Senhas inválidas mostram a mensagem da regra e não chamam `onChange`.
- [ ] Com sucesso, mostra `Senha alterada.` e limpa os campos. Com erro, mostra a mensagem.
- [ ] O Perfil mostra o card depois do `UsernameCard`, ligado a `changePassword`.

**Verify:** `npx jest src/features/profile && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/features/profile/__tests__/ChangePasswordCard.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ChangePasswordCard } from '@/features/profile/ChangePasswordCard';

describe('ChangePasswordCard', () => {
  it('valida, salva e limpa', async () => {
    const onChange = jest.fn(async () => ({ ok: true as const }));
    render(<ChangePasswordCard onChange={onChange} />);
    fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'outra123');
    fireEvent.press(screen.getByText('Alterar senha'));
    expect(screen.getByText('As senhas não conferem')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    fireEvent.press(screen.getByText('Alterar senha'));
    expect(await screen.findByText('Senha alterada.')).toBeTruthy();
    expect(onChange).toHaveBeenCalledWith('segredo1');
    expect(screen.getByLabelText('Nova senha').props.value).toBe('');
  });

  it('mostra o erro', async () => {
    const onChange = jest.fn(async () => ({ ok: false as const, message: 'A nova senha precisa ser diferente da atual' }));
    render(<ChangePasswordCard onChange={onChange} />);
    fireEvent.changeText(screen.getByLabelText('Nova senha'), 'segredo1');
    fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'segredo1');
    fireEvent.press(screen.getByText('Alterar senha'));
    expect(await screen.findByText('A nova senha precisa ser diferente da atual')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Card** — `src/features/profile/ChangePasswordCard.tsx`:

```tsx
import { useState } from 'react';
import type { AuthResult } from '@/services/auth';
import { validateNewPassword } from '@/services/auth-rules';
import { AppText, Button, Card, TextField } from '@/ui/components';

/** Spec §15: trocar a senha já logado. Exige internet. */
export function ChangePasswordCard({ onChange }: { onChange: (password: string) => Promise<AuthResult> }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const save = async () => {
    const invalid = validateNewPassword(password, confirmation);
    if (invalid) return setMessage({ text: invalid, tone: 'danger' });
    setBusy(true);
    setMessage(null);
    try {
      const result = await onChange(password);
      if (!result.ok) return setMessage({ text: result.message, tone: 'danger' });
      setPassword('');
      setConfirmation('');
      setMessage({ text: 'Senha alterada.', tone: 'success' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <AppText variant="caption" tone="muted">Senha</AppText>
      <TextField label="Nova senha" accessibilityLabel="Nova senha" secureTextEntry value={password} onChangeText={setPassword} />
      <TextField
        label="Confirmar senha"
        accessibilityLabel="Confirmar senha"
        secureTextEntry
        value={confirmation}
        onChangeText={setConfirmation}
        returnKeyType="go"
        onSubmitEditing={() => void save()}
      />
      <Button label="Alterar senha" variant="secondary" onPress={() => void save()} loading={busy} />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
    </Card>
  );
}
```

- [ ] **Step 3: Perfil** — em `app/(app)/(tabs)/profile.tsx`:
  - importar `ChangePasswordCard` e `changePassword` de `@/services/auth`;
  - depois do bloco do `UsernameCard`, acrescentar:
    ```tsx
          <View style={styles.spaced}>
            <ChangePasswordCard onChange={changePassword} />
          </View>
    ```

- [ ] **Step 4: Verificar e commitar.** Rodar `npx jest src/features/profile && npx tsc --noEmit`. Esperado: PASS. Depois:

```bash
git add src/features/profile app/\(app\)/\(tabs\)/profile.tsx
git commit -m "feat(perfil): alterar senha"
```

---

### Task 5: Templates de email, Supabase local e passo a passo do painel

**Goal:** Emails em português com o código e configuração local ligada (confirmação ativa, templates). No local, o fluxo completo funciona com o Mailpit. O `docs/setup.md` explica a configuração do Brevo e do painel.

**Files:**
- Create: `supabase/templates/confirmation.html`, `supabase/templates/recovery.html`
- Modify: `supabase/config.jsonc`, `docs/setup.md`

**Acceptance Criteria:**
- [ ] Os dois templates mostram `{{ .Token }}` em destaque, em português, e não contêm links.
- [ ] `config.jsonc`:
  - `enable_confirmations: true`;
  - `template.confirmation` e `template.recovery` apontando para os arquivos;
  - `rate_limit.email_sent: 30`.
- [ ] No Supabase local (depois de `npx supabase stop && npx supabase start`), um script descartável de verificação:
  - cria uma conta com convite;
  - lê o código no Mailpit e confirma com `verifyOtp`;
  - pede a recuperação, lê o código e troca a senha;
  - entra com a senha nova.
- [ ] O `docs/setup.md` ganha a seção "Emails (Brevo)", que cobre:
  - criar a conta no Brevo e validar o remetente;
  - gerar a chave SMTP;
  - preencher Auth → SMTP Settings (host `smtp-relay.brevo.com`, porta 587, usuário e chave do Brevo, remetente);
  - subir o limite em Auth → Rate Limits;
  - colar os templates em Auth → Email Templates (assuntos "Seu código de confirmação" e "Seu código para criar uma senha nova");
  - religar "Confirm email";
  - lembrar que a chave nunca vai para o repositório.

**Verify:** o script de verificação local imprime `ok` nas quatro etapas; `npx jest` → PASS.

**Steps:**

- [ ] **Step 1: Templates** — `supabase/templates/confirmation.html`:

```html
<h2>Confirme sua conta no Treinos</h2>
<p>Use este código no app para confirmar seu email:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;font-family:monospace">{{ .Token }}</p>
<p>O código vale por 1 hora. Se você não criou uma conta, ignore este email.</p>
```

`supabase/templates/recovery.html`:

```html
<h2>Criar uma senha nova no Treinos</h2>
<p>Use este código no app, na tela "Esqueci minha senha":</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;font-family:monospace">{{ .Token }}</p>
<p>O código vale por 1 hora. Se você não pediu, ignore este email: sua senha continua a mesma.</p>
```

- [ ] **Step 2: `supabase/config.jsonc`**
  - `"email_sent": 2` → `"email_sent": 30`;
  - `"enable_confirmations": false` → `true`;
  - trocar o bloco comentado `// "template": { ... }` por:
    ```jsonc
          "template": {
            "confirmation": {
              "subject": "Seu código de confirmação",
              "content_path": "./supabase/templates/confirmation.html"
            },
            "recovery": {
              "subject": "Seu código para criar uma senha nova",
              "content_path": "./supabase/templates/recovery.html"
            }
          },
    ```

- [ ] **Step 3: Verificação local.**
  1. Rodar `npx supabase stop && npx supabase start`. Se a imagem do PostgREST não existir, apagar `supabase/.temp/rest-version`.
  2. Criar um convite pelo SQL local:
     ```bash
     npx supabase db query "insert into invites (code, expires_at) values ('TEST-0001', now() + interval '1 day') on conflict do nothing"
     ```
     Cada execução do script precisa de um convite novo (o hook marca o convite como usado). Trocar o código a cada rodada (`TEST-0002`, ...).
  3. No scratchpad, escrever um script Node que use `@supabase/supabase-js` com a URL e a chave anon de `npx supabase status -o env`. A caixa de entrada vem de `GET http://127.0.0.1:54324/api/v1/search?query=to:<email>` e o corpo do email de `GET /api/v1/message/<ID>`; o código é o primeiro `\d{6,10}` do texto. O script:
     - faz `signUp` com `invite_code`;
     - confirma com `verifyOtp` tipo `email`;
     - faz `signOut`;
     - chama `resetPasswordForEmail`;
     - faz `verifyOtp` tipo `recovery` e `updateUser`;
     - faz `signOut`;
     - faz `signInWithPassword` com a senha nova.
  4. Esperado: `ok` em cada etapa.

- [ ] **Step 4: `docs/setup.md`** — acrescentar a seção "Emails (Brevo)" com os passos dos critérios de aceite. Ela explica:
  - por que o servidor padrão do Supabase não serve: só entrega para membros da organização, cerca de 2 por hora;
  - que no local os emails aparecem no Mailpit (http://127.0.0.1:54324).

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest`. Esperado: PASS. Depois:

```bash
git add supabase/templates supabase/config.jsonc docs/setup.md
git commit -m "feat(auth): templates de email com código e passo a passo do Brevo"
```

---

### Task 6: Configurar o painel, publicar e testar (manual)

**Goal:** Com o Brevo configurado e "Confirm email" ligado na nuvem, o fluxo funciona no site publicado.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] O dono configurou no painel o SMTP do Brevo, os templates, o limite de envios e "Confirm email", seguindo `docs/setup.md`.
- [ ] A branch foi mesclada na `main` e publicada (com aprovação do dono). O deploy passou.
- [ ] No site:
  - "Esqueci minha senha" envia o código, que chega por email;
  - a senha nova funciona;
  - uma conta nova (com convite) recebe o código e entra depois de confirmar;
  - "Alterar senha" no Perfil funciona.

**Verify:** Manual. Registrar nas notas, na seção "Resultado da verificação da senha por código".

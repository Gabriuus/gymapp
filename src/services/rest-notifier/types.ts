/** Aviso de fim do descanso. `endsAt` é ISO canônico (o mesmo `rest_ends_at` da tabela local). */
export interface RestNotifier {
  /**
   * Chamado de forma síncrona dentro do toque do usuário (✓, −15/+15), antes de qualquer `await`:
   * na web, o navegador só destrava o áudio e pede permissão de notificação durante o gesto.
   */
  prepare(): void;
  /** Agenda o aviso para `endsAt`, substituindo qualquer aviso anterior. Nunca rejeita. */
  schedule(endsAt: string): Promise<void>;
  /** Cancela o aviso pendente. Nunca rejeita. */
  cancel(): Promise<void>;
}

export const noopRestNotifier: RestNotifier = {
  prepare: () => undefined,
  schedule: async () => undefined,
  cancel: async () => undefined,
};

export const REST_CONTENT = { title: 'Descanso terminado', body: 'Hora da próxima série.' } as const;

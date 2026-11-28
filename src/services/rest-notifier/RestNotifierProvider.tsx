import { useState, type ReactNode } from 'react';
import { createRestNotifier } from './index';
import { RestNotifierContext } from './RestNotifierContext';

/** Um notificador por sessão de login (montado dentro do grupo `(app)`). */
export function RestNotifierProvider({ children }: { children: ReactNode }) {
  const [notifier] = useState(createRestNotifier);
  return <RestNotifierContext.Provider value={notifier}>{children}</RestNotifierContext.Provider>;
}

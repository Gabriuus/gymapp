import { createContext, useContext } from 'react';
import { noopRestNotifier, type RestNotifier } from './types';

/** Sem provider (ex.: testes que não ligam para o aviso), o notificador não faz nada. */
export const RestNotifierContext = createContext<RestNotifier>(noopRestNotifier);

export const useRestNotifier = (): RestNotifier => useContext(RestNotifierContext);

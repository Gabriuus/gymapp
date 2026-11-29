import { createContext, useContext } from 'react';
import type { OnlineApi } from './online-api';

export const OnlineApiContext = createContext<OnlineApi | null>(null);

export function useOnlineApi(): OnlineApi {
  const api = useContext(OnlineApiContext);
  if (!api) throw new Error('useOnlineApi fora de OnlineApiContext');
  return api;
}

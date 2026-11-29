import Constants from 'expo-constants';

/** Caminho-base do site na web (ex.: "/gymapp" no GitHub Pages); "" em desenvolvimento e no app nativo. */
export function baseUrl(config: { experiments?: { baseUrl?: string } } | null | undefined = Constants.expoConfig as never): string {
  return (config?.experiments?.baseUrl ?? '').replace(/\/+$/, '');
}

/** Prefixa um caminho absoluto do site com o caminho-base. */
export function withBase(path: string, base: string = baseUrl()): string {
  return `${base}${path}`;
}

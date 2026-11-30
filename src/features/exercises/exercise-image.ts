import { baseUrl } from '@/services/base-url';

/**
 * `image_url` do exercício (spec §16.3): URL completa (foto no Storage) ou caminho relativo de uma
 * imagem publicada junto com o site (catálogo). O caminho relativo só resolve na web: o app nativo
 * ainda não tem o site embutido.
 */
export function resolveExerciseImage(url: string | null, base: string = baseUrl()): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  return `${base}/${url.replace(/^\/+/, '')}`;
}

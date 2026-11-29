import { withBase } from './base-url';

export interface HeadTag {
  tag: 'link' | 'meta';
  attrs: Record<string, string>;
}

/** Tags do `<head>` que tornam o site instalável (spec §14). Caminhos já com o caminho-base. */
export function pwaHeadTags(base: string): HeadTag[] {
  return [
    { tag: 'link', attrs: { rel: 'manifest', href: withBase('/manifest.webmanifest', base) } },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: withBase('/icons/apple-touch-icon.png', base) } },
    { tag: 'meta', attrs: { name: 'theme-color', content: '#0F1115' } },
    { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'Treinos' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' } },
  ];
}

const selector = (t: HeadTag) =>
  t.tag === 'link' ? `link[rel="${t.attrs.rel}"]` : `meta[name="${t.attrs.name}"]`;

/**
 * Insere as tags (sem duplicar) e, no build de produção, registra o service worker.
 * Em desenvolvimento o service worker não é registrado, para não guardar versões velhas.
 */
export function setupPwa(opts: { doc: Document; nav: Navigator; base: string; production: boolean }): void {
  for (const t of pwaHeadTags(opts.base)) {
    const el = opts.doc.head.querySelector(selector(t)) ?? opts.doc.head.appendChild(opts.doc.createElement(t.tag));
    for (const [k, v] of Object.entries(t.attrs)) el.setAttribute(k, v);
  }
  if (opts.production && 'serviceWorker' in opts.nav && opts.nav.serviceWorker) {
    opts.nav.serviceWorker.register(withBase('/sw.js', opts.base), { scope: `${opts.base}/` }).catch(() => undefined);
  }
}

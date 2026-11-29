/** @jest-environment node */
import { pwaHeadTags, setupPwa } from '@/services/pwa';

/** `<head>` mínimo: o preset do React Native não convive com o ambiente jsdom. */
function fakeDocument() {
  type El = { tag: string; attrs: Record<string, string>; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null };
  const children: El[] = [];
  const matches = (el: El, selector: string) => {
    const m = /^(\w+)\[(\w+)="([^"]+)"\]$/.exec(selector);
    return !!m && el.tag === m[1] && el.attrs[m[2]] === m[3];
  };
  const head = {
    children,
    querySelector: (selector: string) => children.find((el) => matches(el, selector)) ?? null,
    appendChild: (el: El) => {
      children.push(el);
      return el;
    },
  };
  const doc = {
    head,
    createElement: (tag: string): El => {
      const el: El = {
        tag,
        attrs: {},
        setAttribute(k, v) {
          el.attrs[k] = v;
        },
        getAttribute: (k) => el.attrs[k] ?? null,
      };
      return el;
    },
  };
  return { doc: doc as unknown as Document, children };
}

describe('PWA', () => {
  it('tags do cabeçalho com o caminho-base', () => {
    const tags = pwaHeadTags('/gymapp');
    expect(tags).toContainEqual({ tag: 'link', attrs: { rel: 'manifest', href: '/gymapp/manifest.webmanifest' } });
    expect(tags).toContainEqual({ tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/gymapp/icons/apple-touch-icon.png' } });
    expect(tags).toContainEqual({ tag: 'meta', attrs: { name: 'theme-color', content: '#0F1115' } });
    expect(tags).toContainEqual({ tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } });
  });

  it('insere as tags sem duplicar e registra o service worker só em produção', () => {
    const { doc, children } = fakeDocument();
    const register = jest.fn(() => Promise.resolve());
    const nav = { serviceWorker: { register } } as unknown as Navigator;

    setupPwa({ doc, nav, base: '/gymapp', production: false });
    expect(children.find((el) => el.attrs.rel === 'manifest')?.attrs.href).toBe('/gymapp/manifest.webmanifest');
    expect(register).not.toHaveBeenCalled();

    setupPwa({ doc, nav, base: '/gymapp', production: true });
    expect(register).toHaveBeenCalledWith('/gymapp/sw.js', { scope: '/gymapp/' });
    expect(children.filter((el) => el.attrs.rel === 'manifest')).toHaveLength(1);
    expect(children).toHaveLength(pwaHeadTags('/gymapp').length);
  });

  it('sem service worker no navegador, não falha', () => {
    const { doc } = fakeDocument();
    expect(() => setupPwa({ doc, nav: {} as Navigator, base: '', production: true })).not.toThrow();
  });
});

describe('tags gravadas no index.html no build', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { headTags, injectHead } = require('../../../scripts/inject-head.js');
  const html = '<html><head><title>Treinos</title></head><body></body></html>';

  it('são as mesmas que o app insere', () => {
    expect(headTags('/gymapp')).toEqual(pwaHeadTags('/gymapp'));
  });

  it('entram no <head>, uma vez só', () => {
    const once = injectHead(html, '/gymapp');
    expect(once).toContain('<link rel="manifest" href="/gymapp/manifest.webmanifest"/>');
    expect(once.indexOf('rel="manifest"')).toBeLessThan(once.indexOf('</head>'));
    expect(injectHead(once, '/gymapp')).toBe(once);
  });
});

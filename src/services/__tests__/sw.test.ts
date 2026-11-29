/** @jest-environment node */
/* eslint-disable @typescript-eslint/no-require-imports */
const { classify } = require('../../../public/sw.js') as {
  classify: (r: { method: string; url: string; mode: string }, scope: string) => 'ignore' | 'shell' | 'asset';
};
const { precacheList } = require('../../../scripts/precache.js') as { precacheList: (files: string[]) => string[] };

const SCOPE = 'https://gabriuus.github.io/gymapp/';
const req = (url: string, extra: Partial<{ method: string; mode: string }> = {}) => ({ method: 'GET', mode: 'no-cors', url, ...extra });

describe('service worker', () => {
  it('classifica os pedidos', () => {
    expect(classify(req(SCOPE, { mode: 'navigate' }), SCOPE)).toBe('shell');
    expect(classify(req(`${SCOPE}history/123`, { mode: 'navigate' }), SCOPE)).toBe('shell');
    expect(classify(req(`${SCOPE}_expo/static/js/web/entry-abc.js`), SCOPE)).toBe('asset');
    expect(classify(req(`${SCOPE}@powersync/worker/WASQLiteDB.umd.js`), SCOPE)).toBe('asset');
    expect(classify(req(`${SCOPE}sw.js`), SCOPE)).toBe('ignore');
    expect(classify(req(`${SCOPE}precache.json?x=1`), SCOPE)).toBe('ignore');
    expect(classify(req('https://xyz.supabase.co/rest/v1/rpc/feed'), SCOPE)).toBe('ignore');
    expect(classify(req('https://gabriuus.github.io/outro-site/'), SCOPE)).toBe('ignore');
    expect(classify(req(`${SCOPE}_expo/x.js`, { method: 'POST' }), SCOPE)).toBe('ignore');
  });

  it('lista de pré-cache', () => {
    expect(precacheList([
      'index.html', '404.html', 'sw.js', 'precache.json', '.nojekyll', 'metadata.json',
      '_expo/static/js/web/entry-abc.js', '_expo/static/js/web/entry-abc.js.map',
      '@powersync/worker/WASQLiteDB.umd.js', 'icons/icon-192.png', 'manifest.webmanifest',
    ])).toEqual(['@powersync/worker/WASQLiteDB.umd.js', '_expo/static/js/web/entry-abc.js', 'icons/icon-192.png', 'manifest.webmanifest']);
  });
});

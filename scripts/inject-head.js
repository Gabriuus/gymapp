// Grava no <head> do index.html as tags do PWA (spec §14).
// Sem isso elas só aparecem depois que o JavaScript roda, e o Chrome de aparelhos mais antigos
// não reconhece o site como app: "Adicionar à tela inicial" vira um atalho que abre numa aba.
// Uso: node scripts/inject-head.js dist /gymapp
// A lista precisa bater com pwaHeadTags (src/services/pwa.ts); um teste garante isso.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

function headTags(base) {
  return [
    { tag: 'link', attrs: { rel: 'manifest', href: `${base}/manifest.webmanifest` } },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${base}/icons/apple-touch-icon.png` } },
    { tag: 'meta', attrs: { name: 'theme-color', content: '#0F1115' } },
    { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'Treinos' } },
    { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' } },
  ];
}

function toHtml(t) {
  const attrs = Object.entries(t.attrs).map(([k, v]) => `${k}="${v}"`).join(' ');
  return `<${t.tag} ${attrs}/>`;
}

/** Insere as tags antes de </head>, uma vez só (rodar de novo não duplica). */
function injectHead(html, base) {
  const missing = headTags(base).filter((t) => !html.includes(toHtml(t)));
  if (!missing.length) return html;
  return html.replace('</head>', `${missing.map(toHtml).join('')}</head>`);
}

if (require.main === module) {
  const dir = process.argv[2] || 'dist';
  const base = (process.argv[3] || '').replace(/\/+$/, '');
  const file = join(dir, 'index.html');
  writeFileSync(file, injectHead(readFileSync(file, 'utf8'), base));
  console.log(`index.html: tags do PWA gravadas (base "${base}")`);
}

module.exports = { headTags, injectHead };

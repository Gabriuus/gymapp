// Gera <pasta>/precache.json: os arquivos do build web que o service worker baixa na instalação (spec §14).
// Uso: node scripts/precache.js dist
const { readdirSync, statSync, writeFileSync } = require('node:fs');
const { join, relative, sep } = require('node:path');

const SKIP = new Set(['index.html', '404.html', 'sw.js', 'precache.json', '.nojekyll', 'metadata.json']);
// O pacote da fonte Inter traz 18 variações (~6 MB); o app usa só estas quatro (app/_layout.tsx).
const UNUSED_FONT = /@expo-google-fonts\/inter\/(?!400Regular\/|500Medium\/|600SemiBold\/|700Bold\/)/;

function precacheList(files) {
  // Imagens do catálogo ficam de fora: o service worker guarda cada uma no primeiro uso.
  return files.filter((f) => !SKIP.has(f) && !f.endsWith('.map') && !UNUSED_FONT.test(f) && !f.startsWith('exercise-images/')).sort();
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

if (require.main === module) {
  const dir = process.argv[2] || 'dist';
  const files = precacheList(walk(dir).map((p) => relative(dir, p).split(sep).join('/')));
  writeFileSync(join(dir, 'precache.json'), JSON.stringify(files));
  console.log(`precache.json: ${files.length} arquivos`);
}

module.exports = { precacheList };

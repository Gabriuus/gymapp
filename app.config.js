// Estende o app.json. Com EXPO_BASE_URL (ex.: "/gymapp"), o build web roda num subcaminho,
// como no GitHub Pages (usuario.github.io/gymapp). Sem a variável (desenvolvimento), fica na raiz.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});

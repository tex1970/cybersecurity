import node from '@astrojs/node';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  trailingSlash: 'ignore',
  adapter: node({ mode: 'standalone', bodySizeLimit: 64 * 1024 }),
  // Script e fogli di stile restano file separati: la CSP in server.mjs
  // può così vietare qualunque codice scritto dentro la pagina.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  markdown: { syntaxHighlight: false },
  devToolbar: { enabled: false },
});

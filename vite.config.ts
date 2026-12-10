import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { toCssVariables } from '@kvnann/gastroflow-ui-tokens';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import { defineConfig, type Plugin } from 'vite';

const TOKENS_ID = 'virtual:gf-tokens.css';

// Tokens are the single source of truth in the shared package, so the CSS variables are
// generated at build time instead of being copied into the stylesheet.
function gfTokens(): Plugin {
  return {
    name: 'gf-tokens',
    enforce: 'pre',
    resolveId: (id) => (id === TOKENS_ID ? `\0${TOKENS_ID}` : null),
    load: (id) => (id === `\0${TOKENS_ID}` ? toCssVariables() : null),
  };
}

export default defineConfig({
  plugins: [
    gfTokens(),
    // Route modules stay in the main bundle: the app is small and tests need synchronous routes.
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: false,
      routeFileIgnorePattern: '\\.test\\.',
    }),
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // The SPA ships as one bundle (about 190 kB gzipped); the default 500 kB warning is not actionable yet.
  build: { chunkSizeWarningLimit: 800 },
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost', port: 5173, strictPort: true },
});

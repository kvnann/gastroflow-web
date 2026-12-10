import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { toCssVariables } from '@kvnann/gastroflow-ui-tokens';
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
  plugins: [gfTokens(), react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost', port: 5173, strictPort: true },
});

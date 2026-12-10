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
  build: {
    rolldownOptions: {
      output: {
        // Vendor split keeps every chunk under the default size warning without lazy routes.
        codeSplitting: {
          groups: [
            {
              // Chunks run their module bodies when loaded, so zod's JIT setting has to ship
              // with zod itself: schemas built while other chunks load would probe for eval.
              name: 'zod',
              test: /node_modules[\\/]zod[\\/]|src[\\/]lib[\\/]zod-config\.ts$/,
              priority: 50,
            },
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 40,
            },
            { name: 'tanstack', test: /node_modules[\\/]@tanstack/, priority: 30 },
            {
              name: 'ui',
              test: /node_modules[\\/](radix-ui|@radix-ui|lucide-react|sonner)/,
              priority: 20,
            },
            {
              name: 'i18n',
              test: /node_modules[\\/](i18next|react-i18next|@kvnann)/,
              priority: 10,
            },
            { name: 'vendor', test: /node_modules/, priority: 1 },
          ],
        },
      },
    },
  },
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost', port: 5173, strictPort: true },
});

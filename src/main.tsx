// Must run before any zod schema is built; the build keeps it in the zod chunk for the same reason.
import '@/lib/zod-config';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { AppProviders } from '@/app-providers';
import { AppRouter } from '@/router';
import { initI18n } from '@/lib/i18n';
import 'virtual:gf-tokens.css';
import './styles/global.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

await initI18n(resolveLocale(navigator.language));

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <AppRouter />
    </AppProviders>
  </StrictMode>,
);

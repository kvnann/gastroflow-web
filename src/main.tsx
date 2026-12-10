import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { AppProviders } from '@/app-providers';
import { Placeholder } from '@/placeholder';
import { initI18n } from '@/lib/i18n';
import 'virtual:gf-tokens.css';
import './styles/global.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

await initI18n(resolveLocale(navigator.language));

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <Placeholder />
    </AppProviders>
  </StrictMode>,
);

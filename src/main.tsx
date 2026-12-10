import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { getConfig } from '@/config';
import 'virtual:gf-tokens.css';
import './styles/global.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

const { apiUrl } = getConfig();

createRoot(root).render(
  <StrictMode>
    <main className="p-5">
      <h1 className="text-xl font-semibold">Gastroflow</h1>
      <p className="text-muted-foreground text-sm">{apiUrl}</p>
    </main>
  </StrictMode>,
);

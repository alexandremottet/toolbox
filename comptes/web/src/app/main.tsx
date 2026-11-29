import { setLegacyModeKey } from '@toolbox/theme';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { I18nProvider } from '../shared/i18n';
import { StoreProvider } from '../shared/state/store';
import './index.css';

setLegacyModeKey('comptes-theme');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <StoreProvider>
        <App />
      </StoreProvider>
    </I18nProvider>
  </StrictMode>,
);

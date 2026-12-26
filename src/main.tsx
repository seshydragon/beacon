import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/instrument-serif/400-italic.css';
import './styles.css';
import './styles-light.css';
import App from './App';
import { StoreProvider } from './lib/store';
import { LanguageProvider } from './lib/i18n';
import { IncidentModeProvider } from './lib/incidentMode';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <StoreProvider>
        <IncidentModeProvider>
          <App />
        </IncidentModeProvider>
      </StoreProvider>
    </LanguageProvider>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* The app still runs online; offline caching is a progressive enhancement. */
    });
  });
}

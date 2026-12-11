import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/anek-latin/wght.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import '@fontsource-variable/anek-tamil/wght.css';
import '@fontsource-variable/newsreader/opsz.css';
import './styles.css';
import App from './App';
import { startLang } from './lib/i18n';

// Retires the service worker left behind by the old site (see public/sw.js).
navigator.serviceWorker?.getRegistrations().then((all) => all.forEach((r) => r.update().catch(() => {})));

// The language is ready before the first paint, so the page never flashes in English.
void startLang().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  ),
);

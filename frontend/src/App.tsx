import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { MobileNav } from './components/MobileNav';
import { t, useLang } from './lib/i18n';
import Home from './pages/Home';
import Ask from './pages/ask';
import Cases from './pages/cases';
import CasePage from './pages/cases/CasePage';
import Documents from './pages/documents';
import Explain from './pages/documents/Explain';
import Studio from './pages/documents/Studio';
import Library from './pages/library';
import ActPage from './pages/library/ActPage';
import SectionPage from './pages/library/SectionPage';
import NotFound from './pages/NotFound';

export default function App() {
  const { pathname } = useLocation();
  useLang(); // draws everything again when the language changes
  // Braces matter: scrollTo returns a promise in recent Chrome, and an effect must not return one.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      <a
        href="#main"
        className="sr-only z-50 bg-surface px-4 py-2 text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t('Skip to content')}
      </a>
      <Header />
      <main id="main" className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/cases" element={<Cases />} />
          <Route path="/cases/:id" element={<CasePage />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/documents/explain" element={<Explain />} />
          <Route path="/documents/:id" element={<Studio />} />
          <Route path="/library" element={<Library />} />
          <Route path="/library/:act" element={<ActPage />} />
          <Route path="/library/:act/:n" element={<SectionPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
}

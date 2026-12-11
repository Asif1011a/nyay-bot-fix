import { Globe } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { LANGS, setLang, t, useLang, type Lang } from '../lib/i18n';
import { Logo } from './Logo';
import { NAV } from './nav';
import { ThemeToggle } from './ThemeToggle';
import { UrgentHelp } from './UrgentHelp';

export function Header() {
  // Home opens on a field of blue, and the header belongs to it.
  const home = useLocation().pathname === '/';
  return (
    <header className={home ? 'on-field relative -mb-px bg-field text-on-field' : 'border-b border-line bg-paper'}>
      <div className="wrap flex h-[4.5rem] items-center justify-between gap-3">
        <div className="flex items-center gap-9">
          <Link to="/" aria-label={t('Clearstand home')} className="flex h-11 items-center rounded-sm">
            <Logo />
          </Link>
          <nav aria-label={t('Main')} className="hidden gap-7 lg:flex">
            {NAV.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex h-11 items-center border-b-[3px] pt-[3px] font-medium transition-colors ${
                    isActive ? 'border-mark' : `border-transparent ${home ? 'text-on-field-soft hover:text-on-field' : 'text-soft hover:text-ink'}`
                  }`
                }
              >
                {t(label)}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageMenu />
          <ThemeToggle />
          <UrgentHelp />
        </div>
      </div>
    </header>
  );
}

function LanguageMenu() {
  const lang = useLang();
  return (
    <label className="relative flex h-11 items-center gap-1.5 rounded-md px-2 font-medium focus-within:outline-3 focus-within:outline-mark hover:underline hover:underline-offset-4">
      <Globe size={18} strokeWidth={1.9} aria-hidden="true" />
      <span className="sr-only">{t('Language')}</span>
      {/* The menu itself is the device's own, which works best with large text and screen readers. */}
      <select
        value={lang}
        onChange={(e) => void setLang(e.target.value as Lang)}
        className="field-sizing-content h-11 cursor-pointer appearance-none bg-transparent outline-none [&>option]:bg-surface [&>option]:text-ink"
      >
        {LANGS.map((l) => (
          <option key={l.id} value={l.id} lang={l.id}>{l.name}</option>
        ))}
      </select>
    </label>
  );
}

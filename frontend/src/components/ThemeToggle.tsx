import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { t } from '../lib/i18n';

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('clearstand.theme', next ? 'dark' : 'light');
    } catch {
      // The choice just will not be remembered.
    }
    setDark(next);
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
      className="grid size-11 place-items-center rounded-md transition-opacity hover:opacity-75"
    >
      {dark ? <Sun size={19} strokeWidth={1.75} /> : <Moon size={19} strokeWidth={1.75} />}
    </button>
  );
}

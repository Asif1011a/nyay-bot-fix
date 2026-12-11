import { NavLink } from 'react-router';
import { t } from '../lib/i18n';
import { NAV } from './nav';

export function MobileNav() {
  return (
    <nav aria-label={t('Main')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {NAV.map(({ to, label, short, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-0.5 text-[0.875rem] leading-tight max-[22rem]:[&:lang(ta)]:text-[0.75rem] ${isActive ? 'font-semibold text-accent' : 'text-soft'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-7 w-12 place-items-center rounded-full ${isActive ? 'bg-mark text-on-mark' : ''}`}>
                    <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  {t(short ?? label)}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

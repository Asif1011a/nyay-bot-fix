import { useRef } from 'react';
import { Phone, X } from 'lucide-react';
import { HELPLINES } from '../data/helplines';
import { t } from '../lib/i18n';

export function UrgentHelp() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="inline-flex h-11 items-center gap-2 rounded-md bg-mark px-3.5 font-semibold whitespace-nowrap text-on-mark transition-opacity hover:opacity-85"
      >
        <Phone size={16} strokeWidth={2.2} aria-hidden="true" />
        <span className="max-sm:sr-only">{t('Urgent help')}</span>
      </button>

      <dialog
        ref={ref}
        aria-labelledby="urgent-title"
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg bg-surface p-0 text-ink"
      >
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 id="urgent-title" className="title text-[1.75rem]">{t('Who to call now')}</h2>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label={t('Close')}
              className="-mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-md text-soft hover:text-ink"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>

          <ul className="mt-4 divide-y divide-line border-y border-line">
            {HELPLINES.map((h) => (
              <li key={h.number}>
                <a href={`tel:${h.number}`} className="group grid grid-cols-[5rem_1fr] items-baseline gap-4 py-3.5">
                  <span className="title text-2xl text-action tabular-nums underline decoration-line underline-offset-4 group-hover:decoration-current">
                    {h.number}
                  </span>
                  <span>
                    <span className="font-semibold">{t(h.name)}</span>
                    <span className="block text-[0.9375rem] leading-snug text-soft">{t(h.when)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => window.location.replace('https://www.google.com/search?q=weather')}
            className="mt-6 min-h-12 w-full rounded-md border border-danger px-4 py-2 font-semibold text-danger transition-colors hover:bg-danger-tint"
          >
            {t('Leave this site quickly')}
          </button>
          <p className="mt-2.5 text-sm text-soft">
            {t('This opens a weather search. Your browser history will still show your visit.')}
          </p>
        </div>
      </dialog>
    </>
  );
}

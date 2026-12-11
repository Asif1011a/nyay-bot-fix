import { ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { quiet, secondary, Tel } from '../../components/ui/controls';
import { TEMPLATES, type Kind } from '../../lib/documents';
import { locale, t } from '../../lib/i18n';
import { createDraft, deleteDraft, useStore } from '../../lib/store';

export default function Documents() {
  const navigate = useNavigate();
  const { drafts, cases } = useStore();
  const start = (kind: Kind) => navigate(`/documents/${createDraft(kind)}`);

  return (
    <div className="wrap py-12 md:py-16">
      <h1 className="display text-[2.75rem] md:text-[4.75rem]">{t('Documents')}</h1>
      <p className="mt-4 max-w-[52ch] text-xl text-soft">{t('Answer a few questions and download a finished document in English, Hindi or Tamil.')}</p>

      <div className="mt-10 grid gap-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
        <section>
          <h2 className="sr-only">{t('Write a document')}</h2>
          <ul className="border-t border-line">
            {Object.values(TEMPLATES).map((d) => (
              <li key={d.kind} className="border-b border-line">
                <button type="button" onClick={() => start(d.kind)} className="group flex w-full items-center justify-between gap-6 py-5 text-left">
                  <span>
                    <span className="title block text-[1.75rem] group-hover:text-accent">{t(d.title)}</span>
                    <span className="mt-1 block text-soft">{t(d.about)}</span>
                  </span>
                  <ArrowRight size={20} aria-hidden="true" className="shrink-0 text-soft group-hover:text-accent" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-6 max-w-[60ch] text-base text-soft">
            {t('These are starting points, not legal advice. Have a lawyer check anything you plan to file in court.')} {t('Free legal aid')}: <Tel n="15100" />
          </p>
        </section>

        <aside className="space-y-12">
          <section className="rounded-lg bg-mark px-6 py-7 text-on-mark">
            <h2 className="title text-2xl">{t('Received a document?')}</h2>
            <p className="mt-2">{t('See what a notice, summons or agreement means, and which dates matter.')}</p>
            <Link to="/documents/explain" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-md bg-on-mark px-5 font-semibold text-mark transition-opacity hover:opacity-85">
              {t('Explain a document')}
            </Link>
          </section>

          {drafts.length > 0 && (
            <section>
              <h2 className="title text-2xl">{t('Your drafts')}</h2>
              <ul className="mt-3 border-t border-line">
                {drafts.map((d) => {
                  const name = t(TEMPLATES[d.kind].title);
                  const detail = [d.values.to || d.values.office?.split('\n')[0] || d.values.station, cases.find((c) => c.id === d.caseId)?.title].filter(Boolean).join(', ');
                  return (
                    <li key={d.id} className="flex items-center justify-between gap-4 border-b border-line py-2">
                      <Link to={`/documents/${d.id}`} className="min-w-0 flex-1 py-1.5 hover:text-accent">
                        <span className="block font-medium">{name}</span>
                        <span className="block truncate text-base text-soft">
                          {detail || new Date(d.updated).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}
                        </span>
                      </Link>
                      <button type="button" onClick={() => confirm(t('Delete “{text}”?', { text: name })) && deleteDraft(d.id)} className={`${quiet} text-sm`}>
                        {t('Delete')}<span className="sr-only"> {name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-base text-soft">{t('Saved in this browser only. Anyone who uses this device can open them.')}</p>
            </section>
          )}
          <Link to="/cases" className={`${secondary} w-full`}>{t('See your cases')}</Link>
        </aside>
      </div>
    </div>
  );
}

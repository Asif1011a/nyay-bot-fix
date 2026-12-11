import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { input, primary, quiet, secondary } from '../../components/ui/controls';
import { shortTitle } from '../../lib/cases';
import { t } from '../../lib/i18n';
import { daysLeft, daysUntil, longDate } from '../../lib/dates';
import { createCase, deleteEverything, useStore, type CaseFile } from '../../lib/store';

const nextDate = (c: CaseFile) => c.dates.filter((d) => daysUntil(d.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];

export default function Cases() {
  const { cases, saved } = useStore();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) void navigate(`/cases/${createCase({ title: shortTitle(title), question: title.trim() })}`);
  };

  return (
    <div className="wrap py-12 md:py-16">
      <h1 className="display text-[2.75rem] md:text-[4.75rem]">{t('Cases')}</h1>
      <p className="mt-4 max-w-[52ch] text-xl text-soft">{t('Keep the steps, dates, evidence and documents for one problem in one place.')}</p>
      {!saved && <p role="alert" className="mt-4 font-semibold text-danger">{t('This browser is not saving your work, so a case will be lost when you close the page.')}</p>}

      {cases.length > 0 ? (
        <ul className="mt-10 max-w-[52rem] border-t border-line">
          {cases.map((c) => {
            const step = c.steps.find((s) => !s.done);
            const date = nextDate(c);
            return (
              <li key={c.id} className="border-b border-line">
                <Link to={`/cases/${c.id}`} className="group grid gap-x-10 gap-y-2 py-6 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <span className="min-w-0">
                    <span className="title block text-[1.625rem] wrap-anywhere group-hover:text-accent">{c.title}</span>
                    <span className="mt-1 block text-soft">{step ? `${t('Next')}: ${step.text}` : c.steps.length ? t('All steps done') : t('Started {date}', { date: longDate(c.created) })}</span>
                  </span>
                  {date && (
                    <span className="sm:text-right">
                      <span className="block font-semibold">{longDate(date.date)}</span>
                      <span className="block text-base text-soft">{daysLeft(date.date)}</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-10 max-w-[52rem] rounded-lg bg-sunk px-6 py-8 sm:px-8">
          <h2 className="title text-2xl">{t('No cases yet')}</h2>
          <p className="mt-2 text-soft">{t('The easiest way to start one is to ask about your problem, then save the answer.')}</p>
          <Link to="/ask" className={`${primary} mt-5`}>{t('Ask about a problem')}</Link>
        </div>
      )}

      <form onSubmit={add} className="mt-10 max-w-[44rem]">
        <label htmlFor="new-case" className="mb-2 block font-semibold">{t('Or start one yourself')}</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input id="new-case" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} placeholder={t('For example: deposit not returned')} className={`${input} h-12`} />
          <button type="submit" disabled={!title.trim()} className={`${secondary} shrink-0`}>{t('Start a case')}</button>
        </div>
      </form>

      <div className="mt-12 max-w-[44rem] text-base text-soft">
        <p>{t('Cases and drafts are saved in this browser only. Anyone who uses this device can open them, and clearing your browser removes them.')}</p>
        {cases.length > 0 && (
          <button type="button" className={quiet} onClick={() => confirm(t('Delete every case and draft from this browser? This cannot be undone.')) && deleteEverything()}>
            {t('Delete everything')}
          </button>
        )}
      </div>
    </div>
  );
}

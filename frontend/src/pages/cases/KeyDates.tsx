import { useState, type FormEvent, type ReactNode } from 'react';
import { CalendarPlus, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { input, primary, quiet, Remove, secondary } from '../../components/ui/controls';
import { saveFile } from '../../lib/api';
import { likelyRules } from '../../lib/cases';
import { calendarFile, daysLeft, daysUntil, isDate, longDate, RULES } from '../../lib/dates';
import { t } from '../../lib/i18n';
import { newId, type CaseFile } from '../../lib/store';
import type { Part } from './CasePage';

type KeyDate = CaseFile['dates'][number];

export function KeyDates({ file, edit }: Part) {
  const [open, setOpen] = useState(false);
  const sorted = [...file.dates].sort((a, b) => a.date.localeCompare(b.date));
  const next = sorted.find((d) => daysUntil(d.date) >= 0) ?? sorted.at(-1);
  const remind = (d: KeyDate) => saveFile(new Blob([calendarFile(`${t(d.text)} (${file.title})`, d.date)], { type: 'text/calendar' }), `${t(d.text)}.ics`);
  const remove = (id: string) => edit((c) => ({ dates: c.dates.filter((d) => d.id !== id) }));
  return (
    <section>
      {next ? (
        <div className="on-field rounded-lg bg-field px-6 py-6 text-on-field">
          <h2 className="text-on-field-soft">{t(next.text)}</h2>
          <p className="display mt-1.5 text-[2.5rem]">{longDate(next.date)}</p>
          <p className="mt-3 text-base text-on-field-soft">
            {daysLeft(next.date)}.{next.why && ` ${t(next.why)}`}
            {next.act && next.n && (
              <>
                {' ('}
                <Link to={`/library/${next.act}/${next.n}`} className="underline underline-offset-4 hover:text-on-field">{t('Section {n}', { n: next.n })}</Link>)
              </>
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5">
            <button type="button" onClick={() => remind(next)} className="inline-flex min-h-11 items-center gap-2 font-medium underline decoration-field-line underline-offset-4">
              <CalendarPlus size={17} aria-hidden="true" />
              {t('Add to calendar')}
            </button>
            <button type="button" onClick={() => remove(next.id)} className="min-h-11 font-medium text-on-field-soft underline decoration-field-line underline-offset-4">
              {t('Remove')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <h2 className="title text-2xl">{t('Key dates')}</h2>
          <p className="mt-2 text-soft">{t('Many rights end on a fixed day. Work out yours from the law.')}</p>
        </>
      )}
      {sorted.length > 1 && (
        <ul className="mt-4 border-t border-line">
          {sorted.filter((d) => d !== next).map((d) => (
            <li key={d.id} className="flex items-start justify-between gap-3 border-b border-line py-3">
              <span>
                <span className="block font-medium">{longDate(d.date)}</span>
                <span className="block text-base text-soft">{t(d.text)}. {daysLeft(d.date)}.</span>
              </span>
              <Remove label={t('Remove “{text}”', { text: t(d.text) })} onClick={() => remove(d.id)} />
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <AddDate
          first={likelyRules(file)}
          onClose={() => setOpen(false)}
          onAdd={(d) => {
            edit((c) => ({ dates: [...c.dates, { ...d, id: newId() }] }));
            setOpen(false);
          }}
        />
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={`${quiet} mt-3`}>
          <Plus size={17} aria-hidden="true" />
          {t('Add a key date')}
        </button>
      )}
    </section>
  );
}

function AddDate({ first, onAdd, onClose }: { first: string[]; onAdd: (d: Omit<KeyDate, 'id'>) => void; onClose: () => void }) {
  const rules = [...RULES].sort((a, b) => Number(first.includes(b.id)) - Number(first.includes(a.id)));
  const [id, setId] = useState(first[0] ?? 'own');
  const [from, setFrom] = useState('');
  const [text, setText] = useState('');
  const rule = rules.find((r) => r.id === id);
  const date = isDate(from) ? (rule ? rule.last(from) : from) : '';
  const ready = date && (rule || text.trim());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    onAdd(rule ? { date, text: rule.title, why: rule.why, act: rule.act, n: rule.n } : { date, text: text.trim() });
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-lg bg-sunk p-5">
      <Labelled label={t('Which date?')}>
        <select value={id} onChange={(e) => setId(e.target.value)} className={`${input} h-12`}>
          {rules.map((r) => <option key={r.id} value={r.id}>{t(r.title)}</option>)}
          <option value="own">{t('A date I already know')}</option>
        </select>
      </Labelled>
      {!rule && (
        <Labelled label={t('What is it?')}>
          <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder={t('For example: court hearing')} className={`${input} h-12`} />
        </Labelled>
      )}
      <Labelled label={rule ? t(rule.from) : t('Date')}>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${input} h-12`} />
      </Labelled>
      {rule && date && (
        <p aria-live="polite">
          <span className="block font-semibold">{longDate(date)}</span>
          <span className="text-base text-soft">{t(rule.why)}. {t('Act well before it, and confirm it with a lawyer.')}</span>
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={!ready} className={primary}>{t('Add')}</button>
        <button type="button" onClick={onClose} className={secondary}>{t('Cancel')}</button>
      </div>
    </form>
  );
}

const Labelled = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block font-medium">{label}</span>
    {children}
  </label>
);

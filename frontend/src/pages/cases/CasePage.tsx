import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { input, primary, quiet, Remove, secondary, Tel, Tick } from '../../components/ui/controls';
import { ApiError, download } from '../../lib/api';
import { caseSummary } from '../../lib/cases';
import { isDate, longDate, today } from '../../lib/dates';
import { TEMPLATES, type Kind } from '../../lib/documents';
import { t, tr, written } from '../../lib/i18n';
import { createDraft, deleteCase, newId, updateCase, useStore, type CaseFile, type Draft } from '../../lib/store';
import { KeyDates } from './KeyDates';

export default function CasePage() {
  const { id } = useParams();
  const { cases, drafts, saved } = useStore();
  const file = cases.find((c) => c.id === id);
  if (!file) {
    return (
      <section className="wrap py-16 md:py-24">
        <h1 className="display text-4xl">{t('This case is not here')}</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-soft">{t('Cases stay in the browser where you made them. It may have been deleted, or made on another device.')}</p>
        <Link to="/cases" className={`${primary} mt-8`}>{t('See your cases')}</Link>
      </section>
    );
  }
  return <Case key={file.id} file={file} drafts={drafts.filter((d) => d.caseId === file.id)} saved={saved} />;
}

export type Part = { file: CaseFile; edit: (change: (c: CaseFile) => Partial<CaseFile>) => void };

function Case({ file, drafts, saved }: { file: CaseFile; drafts: Draft[]; saved: boolean }) {
  const navigate = useNavigate();
  const part: Part = { file, edit: (change) => updateCase(file.id, change) };
  return (
    <>
      <div className="bg-sunk">
        <div className="wrap py-8 md:py-12">
          <Link to="/cases" className={quiet}>{t('Cases')}</Link>
          <Title {...part} />
          {!saved && <p role="alert" className="mt-4 font-semibold text-danger">{t('This browser is not saving your work. Download the summary before you leave.')}</p>}
          {file.facts.length > 0 && (
            <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4">
              {file.facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-sm text-soft">{t(f.label)}</dt>
                  <dd className="text-lg font-semibold wrap-anywhere">{t(f.value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      <div className="wrap grid gap-14 pt-10 md:pt-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
        <div className="min-w-0">
          <Steps {...part} />
          <Timeline {...part} />
          {file.answer && (
            <details className="mt-14 border-y border-line">
              <summary className="title py-4 text-2xl hover:text-accent">{t('The answer you saved')}</summary>
              {file.question && <p className="mb-4 font-semibold wrap-anywhere">{file.question}</p>}
              <p className="max-w-[44rem] pb-6 whitespace-pre-line wrap-anywhere">{file.answer}</p>
            </details>
          )}
          <section className="mt-14">
            <label htmlFor="notes" className="title text-2xl">{t('Notes')}</label>
            <textarea
              id="notes"
              value={file.notes}
              maxLength={6000}
              rows={4}
              onChange={(e) => part.edit(() => ({ notes: e.target.value }))}
              placeholder={t('Names, phone numbers, reference numbers')}
              className={`${input} field-sizing-content mt-3 max-h-96 min-h-28 py-3`}
            />
          </section>
        </div>

        <aside className="min-w-0 space-y-12">
          <KeyDates {...part} />
          <Evidence {...part} />
          <Papers file={file} drafts={drafts} onStart={(k) => void navigate(`/documents/${createDraft(k, file.id)}`)} />
          {file.law.length > 0 && (
            <section>
              <h2 className="title text-2xl">{t('Law that applies')}</h2>
              <ul className="mt-3 border-t border-line">
                {file.law.map((l) => (
                  <li key={l.act + l.n} className="border-b border-line">
                    <Link to={`/library/${l.act}/${l.n}`} className="block py-2.5 hover:text-accent">
                      <span className="block font-medium">{l.heading}</span>
                      <span className="block text-base text-soft">{t(l.act_name)}, {t('Section {n}', { n: l.n })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Summary file={file} drafts={drafts} />
          <button
            type="button"
            className={quiet}
            onClick={() => {
              if (!confirm(t('Delete this case and its drafts? This cannot be undone.'))) return;
              void navigate('/cases');
              deleteCase(file.id);
            }}
          >
            {t('Delete this case')}
          </button>
        </aside>
      </div>
    </>
  );
}

function Title({ file, edit }: Part) {
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <div className="mt-1">
        <h1 className="display max-w-5xl text-[2.25rem] wrap-anywhere md:text-[3.75rem]">{file.title}</h1>
        <button type="button" onClick={() => setText(file.title)} className={`${quiet} mt-1.5`}>{t('Rename')}</button>
      </div>
    );
  }
  return (
    <form
      className="mt-2 flex max-w-3xl flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) edit(() => ({ title: text.trim() }));
        setText(null);
      }}
    >
      <input autoFocus aria-label={t('Name of this case')} value={text} maxLength={120} onChange={(e) => setText(e.target.value)} className={`${input} h-13 text-lg`} />
      <button type="submit" className={primary}>{t('Save')}</button>
    </form>
  );
}

function Steps({ file, edit }: Part) {
  const next = file.steps.find((s) => !s.done);
  const toggle = (id: string) => edit((c) => ({ steps: c.steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s)) }));
  return (
    <section>
      <h2 className="title text-3xl">{t('Next steps')}</h2>
      {file.steps.length > 0 && (
        <ol className="mt-5 border-t border-line">
          {file.steps.map((s) => (
            <li key={s.id} className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] border-b border-line py-4">
              <label className="-mt-2 -ml-2 grid size-11 place-items-center">
                <Tick checked={s.done} onChange={() => toggle(s.id)} label={t('Mark “{text}” as done', { text: s.text })} />
              </label>
              <div className="min-w-0">
                <p className={`leading-snug wrap-anywhere ${s === next ? 'title text-[1.5rem]' : 'text-lg font-medium'} ${s.done ? 'text-soft line-through decoration-control' : ''}`}>{s.text}</p>
                {!s.done && s.detail && <p className="mt-1 text-soft">{s.detail}</p>}
                {!s.done && s.tel && <p className="mt-1">{tr('Call {number}', { number: <Tel n={s.tel} /> })}</p>}
                {!s.done && s.href && <a href={s.href} target="_blank" rel="noreferrer" className={quiet}>{t('Open the official site')}</a>}
              </div>
              <Remove label={t('Remove “{text}”', { text: s.text })} onClick={() => edit((c) => ({ steps: c.steps.filter((x) => x.id !== s.id) }))} />
            </li>
          ))}
        </ol>
      )}
      {file.steps.length > 0 && !next && <p className="mt-5 font-semibold">{t('All steps are done. Keep your papers until the matter is closed.')}</p>}
      <AddLine label={t('Add a step')} placeholder={t('What you need to do')} onAdd={(text) => edit((c) => ({ steps: [...c.steps, { id: newId(), text, done: false }] }))} />
    </section>
  );
}

function Timeline({ file, edit }: Part) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [text, setText] = useState('');
  // Key dates appear here too, so the past and what is coming read as one line.
  const rows = [...file.events.map((e) => ({ ...e, key: false })), ...file.dates.map(({ id, date, text }) => ({ id, date, text, key: true }))].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const ready = text.trim() && isDate(date);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    edit((c) => ({ events: [...c.events, { id: newId(), date, text: text.trim() }] }));
    setText('');
    setOpen(false);
  };
  return (
    <section className="mt-16">
      <h2 className="title text-3xl">{t('Timeline')}</h2>
      {rows.length > 0 ? (
        <ol className="mt-6 ml-1.5 border-l-2 border-line">
          {rows.map((r) => (
            <li key={r.id} className="relative flex items-start justify-between gap-3 pb-6 pl-7 last:pb-0">
              <span aria-hidden="true" className={`absolute top-1.5 -left-[0.4375rem] size-3 rounded-full border-2 ${r.key ? 'border-on-mark bg-mark dark:border-mark' : 'border-control bg-paper'}`} />
              <div className="min-w-0">
                <p className={`text-base ${r.key ? 'font-semibold text-accent' : 'text-soft'}`}>{longDate(r.date)}</p>
                <p className="font-medium wrap-anywhere">{r.key ? t(r.text) : r.text}</p>
              </div>
              {!r.key && <Remove label={t('Remove “{text}”', { text: r.text })} onClick={() => edit((c) => ({ events: c.events.filter((x) => x.id !== r.id) }))} />}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-soft">{t('Add what has happened so far, with dates. Lawyers and officials ask for this first.')}</p>
      )}
      {open ? (
        <form onSubmit={add} className="mt-5 grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
          <input type="date" aria-label={t('Date')} value={date} onChange={(e) => setDate(e.target.value)} className={`${input} h-12`} />
          <input autoFocus aria-label={t('What happened')} placeholder={t('What happened')} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} className={`${input} h-12`} />
          <button type="submit" disabled={!ready} className={primary}>{t('Add')}</button>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={`${quiet} mt-3`}>
          <Plus size={17} aria-hidden="true" />
          {t('Add an event')}
        </button>
      )}
    </section>
  );
}

function Evidence({ file, edit }: Part) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="title text-2xl">{t('Evidence')}</h2>
        {file.evidence.length > 0 && (
          <p className="text-base text-soft tabular-nums">{t('{n} of {total} ready', { n: file.evidence.filter((e) => e.have).length, total: file.evidence.length })}</p>
        )}
      </div>
      {file.evidence.length > 0 && (
        <ul className="mt-3 border-t border-line">
          {file.evidence.map((e) => (
            <li key={e.id} className="flex items-center border-b border-line">
              <label className="grid min-h-13 min-w-0 flex-1 grid-cols-[2.75rem_minmax(0,1fr)] items-center py-1">
                <Tick checked={e.have} onChange={() => edit((c) => ({ evidence: c.evidence.map((x) => (x.id === e.id ? { ...x, have: !x.have } : x)) }))} />
                <span className="wrap-anywhere">{t(e.text)}</span>
              </label>
              <Remove label={t('Remove “{text}”', { text: t(e.text) })} onClick={() => edit((c) => ({ evidence: c.evidence.filter((x) => x.id !== e.id) }))} />
            </li>
          ))}
        </ul>
      )}
      <AddLine label={t('Add evidence')} placeholder={t('For example: photos of the room')} onAdd={(text) => edit((c) => ({ evidence: [...c.evidence, { id: newId(), text, have: false }] }))} />
    </section>
  );
}

function Papers({ file, drafts, onStart }: { file: CaseFile; drafts: Draft[]; onStart: (k: Kind) => void }) {
  const [all, setAll] = useState(!file.suggested.length);
  const offer = (all ? (Object.keys(TEMPLATES) as Kind[]) : file.suggested).filter((k) => !drafts.some((d) => d.kind === k));
  return (
    <section>
      <h2 className="title text-2xl">{t('Documents')}</h2>
      <ul className="mt-3 border-t border-line">
        {drafts.map((d) => (
          <li key={d.id} className="border-b border-line">
            <Link to={`/documents/${d.id}`} className="flex min-h-13 items-center justify-between gap-4 py-2 hover:text-accent">
              <span className="font-medium">{t(TEMPLATES[d.kind].title)}</span>
              <span className="text-base text-soft">{t('Draft')}</span>
            </Link>
          </li>
        ))}
        {offer.map((k) => (
          <li key={k} className="border-b border-line">
            <button type="button" onClick={() => onStart(k)} className="flex min-h-13 w-full items-center justify-between gap-4 py-2 text-left hover:text-accent">
              <span className="font-medium">{t(TEMPLATES[k].title)}</span>
              <span className="text-base text-soft">{t('Write it')}</span>
            </button>
          </li>
        ))}
      </ul>
      {!all && <button type="button" onClick={() => setAll(true)} className={quiet}>{t('Other documents')}</button>}
    </section>
  );
}

function Summary({ file, drafts }: { file: CaseFile; drafts: Draft[] }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  async function save() {
    setState({ busy: true });
    try {
      await download('pdf', `${t('Case summary')} - ${file.title}`, written(), caseSummary(file, drafts));
      setState({});
    } catch (e) {
      setState({ error: e instanceof ApiError ? e.message : t('The download did not work. Please try again.') });
    }
  }
  return (
    <section className="rounded-lg bg-sunk px-6 py-6">
      <h2 className="title text-2xl">{t('Seeing a lawyer?')}</h2>
      <p className="mt-2 text-soft">{t('Take the facts, dates and evidence on paper. For a free lawyer, call 15100.')}</p>
      <button type="button" onClick={() => void save()} disabled={state.busy} className={`${secondary} mt-4`}>{state.busy ? t('Making the PDF') : t('Download a summary')}</button>
      {state.error && <p role="alert" className="mt-3 text-danger">{state.error}</p>}
    </section>
  );
}

function AddLine({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <button type="button" onClick={() => setText('')} className={`${quiet} mt-3`}>
        <Plus size={17} aria-hidden="true" />
        {label}
      </button>
    );
  }
  return (
    <form
      className="mt-4 flex gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onAdd(text.trim());
        setText(null);
      }}
    >
      <input autoFocus aria-label={label} placeholder={placeholder} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} className={`${input} h-12`} />
      <button type="submit" className={secondary}>{t('Add')}</button>
    </form>
  );
}

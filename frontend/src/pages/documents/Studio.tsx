import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FileDown, Sparkles } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Mic } from '../../components/Mic';
import { Paper } from '../../components/Paper';
import { Choice, input, Note, primary, quiet, secondary } from '../../components/ui/controls';
import { ApiError, download, tidyText } from '../../lib/api';
import { missing, shownFields, TEMPLATES, type Block, type Field, type Language } from '../../lib/documents';
import { t } from '../../lib/i18n';
import { updateDraft, useStore, type Draft } from '../../lib/store';

const LANGUAGES = [['English', 'English'], ['Hindi', 'हिन्दी'], ['Tamil', 'தமிழ்']] as const;

export default function Studio() {
  const { id } = useParams();
  const { drafts, cases, saved } = useStore();
  const draft = drafts.find((d) => d.id === id);
  if (!draft) {
    return (
      <section className="wrap py-16 md:py-24">
        <h1 className="display text-4xl">{t('This draft is not here')}</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-soft">{t('Drafts stay in the browser where you wrote them. It may have been deleted, or written on another device.')}</p>
        <Link to="/documents" className={`${primary} mt-8`}>{t('Start a new document')}</Link>
      </section>
    );
  }
  return <Editor key={draft.id} draft={draft} saved={saved} caseTitle={cases.find((c) => c.id === draft.caseId)?.title} />;
}

function Editor({ draft, saved, caseTitle }: { draft: Draft; saved: boolean; caseTitle?: string }) {
  const { kind, language, values } = draft;
  const template = TEMPLATES[kind];
  const blocks = useMemo(() => template.render(language, values), [template, language, values]);
  const gaps = missing(kind, values);
  const [view, setView] = useState<'form' | 'preview'>('form');
  const shown = new Set(shownFields(kind, values).map((f) => f.id));
  const set = (id: string, value: string) => updateDraft(draft.id, { values: { ...values, [id]: value } });
  const warnings = template.warn?.(values) ?? [];

  return (
    <div className="wrap pt-8 md:pt-12">
      <Link to={draft.caseId ? `/cases/${draft.caseId}` : '/documents'} className={quiet}>{caseTitle ?? t('Documents')}</Link>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <h1 className="display text-[2.5rem] md:text-[3.75rem]">{t(template.title)}</h1>
          <p className="mt-2 text-soft" role="status">
            {saved ? t('Saved in this browser as you type.') : <span className="font-semibold text-danger">{t('This browser is not saving your work. Download it before you leave.')}</span>}
          </p>
        </div>
        <Choice label={t('Language of the document')} value={language} options={LANGUAGES} onChange={(l: Language) => updateDraft(draft.id, { language: l })} />
      </header>

      {/* On small screens the form and the page take turns. */}
      <div className="sticky top-0 z-10 -mx-[clamp(1.25rem,4vw,2.5rem)] mt-6 border-y border-line bg-paper px-[clamp(1.25rem,4vw,2.5rem)] lg:hidden">
        <div role="group" aria-label={t('View')} className="flex gap-6">
          {(['form', 'preview'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className="min-h-12 border-b-[3px] border-transparent font-semibold text-soft aria-pressed:border-mark aria-pressed:text-ink">
              {v === 'form' ? t('Fill in') : t('See the page')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className={view === 'form' ? '' : 'hidden lg:block'}>
          {template.groups.map((g) => (
            <fieldset key={g.title} className="mb-10">
              <legend className="title mb-4 text-2xl">{t(g.title)}</legend>
              <div className="space-y-5">
                {g.fields.filter((f) => shown.has(f.id)).map((f) => (
                  <FieldInput key={f.id} field={f} value={values[f.id] ?? ''} language={language} onChange={(v) => set(f.id, v)} />
                ))}
              </div>
            </fieldset>
          ))}
          {language !== 'English' && (
            <Note>{t('The fixed wording is in {language}. What you type appears as you type it, so write your own parts in {language} too.', { language: t(language) })}</Note>
          )}
        </div>

        <div className={`${view === 'preview' ? '' : 'hidden lg:block'}`}>
          <div className="lg:sticky lg:top-6">
            {warnings.length > 0 && <div className="mb-5 space-y-3">{warnings.map((w) => <Note key={w}>{w}</Note>)}</div>}
            <div
              role="region"
              aria-label={t('Preview of the document')}
              tabIndex={0}
              className="max-h-[min(46rem,74dvh)] overflow-y-auto rounded-md border-[1.5px] border-line bg-surface px-6 py-8 text-[1.0625rem] sm:px-12 sm:py-12"
            >
              <Paper blocks={blocks} language={language} />
            </div>
            <Downloads title={t(template.title)} language={language} blocks={blocks} gaps={gaps} />
          </div>
        </div>
      </div>

      <div className="mt-14 grid gap-12 border-t border-line pt-10 md:grid-cols-2 md:gap-20">
        <section>
          <h2 className="title text-2xl">{t('After you download it')}</h2>
          <ol className="mt-4 list-decimal space-y-2.5 pl-5 marker:font-semibold marker:text-accent">
            {template.after.map((s) => <li key={s} className="pl-2">{t(s)}</li>)}
          </ol>
        </section>
        {template.law(values).length > 0 && (
          <section>
            <h2 className="title text-2xl">{t('The law behind it')}</h2>
            <ul className="mt-3 border-t border-line">
              {template.law(values).map((l) => (
                <li key={l.act + l.n} className="border-b border-line">
                  <Link to={`/library/${l.act}/${l.n}`} className="flex min-h-12 items-center justify-between gap-4 py-2 hover:text-accent">
                    {t(l.label)}
                    <span className="shrink-0 text-base text-soft">{t('Section {n}', { n: l.n })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Downloads({ title, language, blocks, gaps }: { title: string; language: Language; blocks: Block[]; gaps: Field[] }) {
  const [busy, setBusy] = useState<'pdf' | 'docx' | null>(null);
  const [error, setError] = useState('');
  async function save(format: 'pdf' | 'docx') {
    setBusy(format);
    setError('');
    try {
      await download(format, title, language, blocks);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('The download did not work. Please try again.'));
    }
    setBusy(null);
  }
  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!!busy} onClick={() => void save('pdf')} className={primary}>
          <FileDown size={18} aria-hidden="true" />
          {busy === 'pdf' ? t('Making the PDF') : t('Download PDF')}
        </button>
        <button type="button" disabled={!!busy} onClick={() => void save('docx')} className={secondary}>
          {busy === 'docx' ? t('Making the file') : t('Download Word')}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      {gaps.length > 0 && (
        <p className="mt-3 text-base text-soft">
          {t('Still to fill in: {list}. The file will have blank lines there.', { list: gaps.map((f) => t(f.label)).join(', ') })}
        </p>
      )}
    </div>
  );
}

function FieldInput({ field: f, value, language, onChange }: { field: Field; value: string; language: Language; onChange: (v: string) => void }) {
  const id = useId();
  const common = { id, value, 'aria-describedby': f.hint ? `${id}-hint` : undefined };
  if (f.type === 'choice') {
    return (
      <div>
        <p className="mb-2 font-medium">{t(f.label)}</p>
        <Choice label={t(f.label)} value={value} options={f.options!.map(([v, text]) => [v, t(text)] as const)} onChange={onChange} />
      </div>
    );
  }
  return (
    <div>
      <div className="flex min-h-9 items-end justify-between gap-3 pb-1.5">
        <label htmlFor={id} className="font-medium">
          {t(f.label)}
          {f.optional && <span className="font-normal text-soft"> ({t('optional')})</span>}
        </label>
        {f.type === 'area' && <Mic className="-my-2.5" onText={(said) => onChange(`${value}${value.trim() ? '\n' : ''}${said}`.slice(0, 4000))} />}
      </div>
      {f.type === 'area' ? (
        <textarea {...common} maxLength={4000} rows={f.id === 'facts' || f.id === 'info' ? 5 : 2} onChange={(e) => onChange(e.target.value)} className={`${input} field-sizing-content max-h-96 resize-y py-3`} />
      ) : (
        <input
          {...common}
          type={f.type === 'date' ? 'date' : 'text'}
          inputMode={f.type === 'amount' ? 'decimal' : undefined}
          maxLength={f.type === 'date' ? undefined : 300}
          onChange={(e) => onChange(e.target.value)}
          className={`${input} h-13`}
        />
      )}
      {f.hint && <p id={`${id}-hint`} className="mt-1.5 text-base text-soft">{t(f.hint)}</p>}
      {f.tidy && value.trim().length > 30 && <Tidy value={value} language={language} onUse={onChange} />}
    </div>
  );
}

/** Offers better wording. The user's own words stay until they accept it. */
function Tidy({ value, language, onUse }: { value: string; language: Language; onUse: (v: string) => void }) {
  const [state, setState] = useState<{ busy?: boolean; text?: string; error?: string }>({});
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function run() {
    const controller = (request.current = new AbortController());
    setState({ busy: true });
    try {
      setState({ text: await tidyText(value, language, controller.signal) });
    } catch (e) {
      if (!controller.signal.aborted) setState({ error: e instanceof ApiError ? e.message : t('That did not work. Your own words are unchanged.') });
    }
  }
  if (state.text !== undefined) {
    return (
      <div className="mt-3 rounded-md bg-sunk px-5 py-4">
        <p className="font-semibold">{t('Suggested wording')}</p>
        <p className="mt-2 whitespace-pre-line wrap-anywhere">{state.text}</p>
        <p className="mt-3 text-base text-soft">{t('An AI wrote this from your words. Check that every fact is right.')}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => (onUse(state.text!), setState({}))} className={primary}>{t('Use this')}</button>
          <button type="button" onClick={() => setState({})} className={secondary}>{t('Keep mine')}</button>
        </div>
      </div>
    );
  }
  return (
    <>
      <button type="button" onClick={() => void run()} disabled={state.busy} className={quiet}>
        <Sparkles size={16} aria-hidden="true" />
        {state.busy ? t('Improving the wording') : t('Improve the wording')}
      </button>
      {state.error && <p role="alert" className="text-base text-danger">{state.error}</p>}
    </>
  );
}

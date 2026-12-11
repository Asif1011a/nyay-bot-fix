import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { FileUp } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Composer } from '../../components/Composer';
import { ConversionCard } from '../../components/Statute';
import { Paper } from '../../components/Paper';
import { Listen } from '../../components/Listen';
import { Choice, input, Note, primary, quiet, secondary, Tel } from '../../components/ui/controls';
import { EXAMPLE_PAPERS } from '../../data/sample';
import { ApiError, explainText, type Explanation, type Quoted } from '../../lib/api';
import { daysLeft, longDate } from '../../lib/dates';
import type { Language } from '../../lib/documents';
import { t, tr, written } from '../../lib/i18n';
import { readFile } from '../../lib/readFile';
import { createCase, newId } from '../../lib/store';

const LANGUAGES = [['English', 'English'], ['Hindi', 'हिन्दी'], ['Tamil', 'தமிழ்']] as const;

export default function Explain() {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [language, setLanguage] = useState<Language>(written());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Explanation | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function run<T>(first: string, work: (signal: AbortSignal) => Promise<T>, done: (value: T) => void) {
    request.current?.abort();
    const controller = (request.current = new AbortController());
    setBusy(first);
    setError('');
    try {
      const value = await work(controller.signal);
      if (!controller.signal.aborted) done(value);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof ApiError ? e.message + (e.retryAfter ? ` ${t('Try again in about {n} seconds.', { n: e.retryAfter })}` : '') : t('That did not work. Please try again.'));
    }
    if (!controller.signal.aborted) setBusy('');
  }

  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    void run(t('Opening the file'), (signal) => readFile(file, signal, setBusy), (found) => {
      setFileName(file.name);
      setText(found);
    });
  };
  const explain = () =>
    run(t('Reading the document'), (signal) => explainText(text.trim().slice(0, 40_000), language, signal), (found) => {
      setResult(found);
      window.scrollTo(0, 0);
    });

  if (result) {
    const clear = () => {
      setText('');
      setFileName('');
      setResult(null);
    };
    return <Result result={result} onBack={() => setResult(null)} onNew={clear} />;
  }

  return (
    <div className="wrap pt-8 md:pt-12">
      <Link to="/documents" className={quiet}>{t('Documents')}</Link>
      <div className="grid gap-x-20 lg:grid-cols-[minmax(0,46rem)_minmax(0,1fr)]">
      <div>
        <h1 className="display mt-1 text-[2.5rem] md:text-[4rem]">{t('Explain a document')}</h1>
        <p className="mt-4 text-lg text-soft">{t('Add a notice, summons, order or agreement. You will see what it says, which dates matter and what to do next.')}</p>

        <label className={`mt-8 flex min-h-28 items-center justify-center gap-3 rounded-lg border-2 border-dashed border-control bg-surface px-6 py-6 text-center font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${busy ? 'cursor-wait text-soft' : 'hover:border-action'}`}>
          <FileUp size={22} aria-hidden="true" className="shrink-0" />
          {busy && !text ? busy : fileName ? `${fileName}. ${t('Choose another')}` : t('Choose a PDF or photo')}
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,text/plain" disabled={!!busy} onChange={choose} className="sr-only" />
        </label>

        <label htmlFor="document-text" className="mt-7 mb-2 block font-semibold">{fileName ? t('Check the text, and delete anything private') : t('Or paste the text')}</label>
        <textarea
          id="document-text"
          value={text}
          rows={7}
          maxLength={40_000}
          onChange={(e) => setText(e.target.value)}
          className={`${input} field-sizing-content max-h-[28rem] min-h-44 py-3`}
        />
        <p className="mt-2 text-base text-soft">
          {t('An AI service reads this text. Photos and scans are sent to it as pictures. Remove Aadhaar, bank and account numbers where you can. We keep no copy.')}
        </p>

        <div className="mt-7">
          <p className="mb-2 font-semibold">{t('Explain it in')}</p>
          <Choice label={t('Language of the explanation')} value={language} options={LANGUAGES} onChange={setLanguage} />
        </div>
        <button type="button" onClick={() => void explain()} disabled={!!busy || text.trim().length < 20} className={`${primary} mt-7`}>
          {busy && text ? busy : t('Explain it')}
        </button>
        <p role="status" className="sr-only">{busy}</p>
        {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
      </div>
        <Letter />
      </div>
    </div>
  );
}

/** A letter in the reader's language, only to show what belongs here. */
function Letter() {
  const paper = EXAMPLE_PAPERS().find((p) => p.language === written())!;
  return (
    <div aria-hidden="true" className="relative hidden max-h-[40rem] overflow-hidden rounded-lg bg-mark select-none lg:block">
      <div className="absolute inset-x-8 top-12 -bottom-6 rotate-2 overflow-hidden rounded-sm bg-white shadow-[0_18px_40px_-18px_rgb(10_18_48/0.5)] xl:inset-x-10">
        <Paper blocks={paper.blocks} language={paper.language} className="px-[9%] py-[11%] text-[0.75rem] text-[#1c1c1c]" />
      </div>
    </div>
  );
}

function Result({ result: r, onBack, onNew }: { result: Explanation; onBack: () => void; onNew: () => void }) {
  const navigate = useNavigate();
  function save() {
    const law = [
      ...r.sections.map(({ act, n, act_name, heading }) => ({ act, n, act_name, heading })),
      ...r.converted.flatMap((c) => c.targets.map((t) => ({ act: t.act, n: t.n, act_name: c.new_name, heading: t.heading }))),
    ].filter((l, i, all) => all.findIndex((x) => x.act === l.act && x.n === l.n) === i);
    const id = createCase({
      title: r.title,
      question: r.summary,
      facts: r.sender ? [{ label: t('From'), value: r.sender }] : [],
      steps: r.steps.map((text) => ({ id: newId(), text, done: false })),
      dates: r.dates.filter((d) => d.date).map((d) => ({ id: newId(), date: d.date, text: d.meaning, why: t('The document says “{quote}”', { quote: d.quote }) })),
      evidence: [{ id: newId(), text: t('The document itself, with its envelope'), have: true }],
      law,
    });
    void navigate(`/cases/${id}`);
  }

  if (!r.is_document) {
    return (
      <div className="wrap pt-8 md:pt-12">
        <h1 className="display max-w-3xl text-[2.25rem] md:text-[3rem]">{t('This does not look like a letter, notice or agreement')}</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-soft">{r.summary}</p>
        <button type="button" onClick={onNew} className={`${primary} mt-8`}>{t('Try another')}</button>
      </div>
    );
  }
  return (
    <div className="wrap pt-8 md:pt-12">
      <button type="button" onClick={onNew} className={quiet}>{t('Explain another document')}</button>
      <header className="mt-1 max-w-[46rem]">
        <h1 className="display text-[2.25rem] wrap-anywhere md:text-[3.75rem]">{r.title}</h1>
        {r.sender && <p className="mt-3 text-soft wrap-anywhere">{t('From')}: {r.sender}</p>}
      </header>

      {r.warnings.length > 0 && (
        <section role="alert" className="mt-8 max-w-[46rem] rounded-lg border-[1.5px] border-danger bg-danger-tint px-6 py-5">
          <h2 className="text-lg font-semibold">{t('This may be a scam. Do not pay or reply yet.')}</h2>
          <ul className="mt-3 space-y-3">
            {r.warnings.map((w) => (
              <li key={w.quote}>
                {w.meaning} <q className="font-serif">{w.quote}</q>
              </li>
            ))}
          </ul>
          <p className="mt-4">
            {tr('If you sent money, call {number} now.', { number: <Tel n="1930" /> })}
          </p>
        </section>
      )}

      <p className="title mt-8 max-w-[46rem] text-[1.5rem] leading-[1.35] wrap-anywhere md:text-[1.75rem]">{r.summary}</p>
      <div className="mt-3"><Listen text={[r.summary, ...r.points.map((p) => p.meaning), ...r.steps].join('\n')} /></div>
      {r.nature !== 'other' && (
        <div className="mt-6 max-w-[46rem]">
          <Note>
            {r.nature === 'court' ? t('This appears to come from a court.') : t('This appears to come from the police.')}{' '}
            {tr('Do not ignore it. Speak to a lawyer soon. For a free lawyer, call {number}.', { number: <Tel n="15100" /> })}
          </Note>
        </div>
      )}
      {r.cut_short && <div className="mt-6 max-w-[46rem]"><Note>{t('The document is long, so only the first part was read. Paste later pages separately.')}</Note></div>}

      {r.dates.length > 0 && (
        <section className="mt-12">
          <h2 className="title text-3xl">{t('Dates that matter')}</h2>
          <div className="mt-5 border-b border-line">
            {r.dates.map((d) => (
              <Pair key={d.quote} item={d}>
                <p className="display text-[1.75rem]">{d.date ? longDate(d.date) : t('Counted from another day')}</p>
                <p className="mt-1 text-lg">{d.meaning}</p>
                {d.date && <p className="text-soft">{daysLeft(d.date)}</p>}
              </Pair>
            ))}
          </div>
        </section>
      )}

      {r.points.length > 0 && (
        <section className="mt-12">
          <h2 className="title text-3xl">{t('What it says')}</h2>
          <div className="mt-5 border-b border-line">
            {r.points.map((p) => <Pair key={p.quote} item={p}><p className="text-lg leading-relaxed">{p.meaning}</p></Pair>)}
          </div>
        </section>
      )}

      {(r.converted.length > 0 || r.sections.length > 0) && (
        <section className="mt-12 max-w-[46rem]">
          <h2 className="title text-3xl">{t('Law it mentions')}</h2>
          <div className="mt-5 space-y-3">{r.converted.map((c) => <ConversionCard key={c.old_act + c.old_n} hit={c} newTab />)}</div>
          {r.sections.length > 0 && (
            <ul className="mt-4 border-t border-line">
              {r.sections.map((s) => (
                <li key={s.act + s.n} className="border-b border-line">
                  <Link to={`/library/${s.act}/${s.n}`} target="_blank" className="block py-3 hover:text-accent">
                    <span className="block font-medium">{s.heading}</span>
                    <span className="block text-base text-soft">{t(s.act_name)}, {t('Section {n}', { n: s.n })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-12 max-w-[46rem]">
        {r.steps.length > 0 && (
          <>
            <h2 className="title text-3xl">{t('What to do now')}</h2>
            <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-lg marker:font-semibold marker:text-accent">
              {r.steps.map((s) => <li key={s} className="pl-2">{s}</li>)}
            </ol>
          </>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={save} className={primary}>{t('Save as a case')}</button>
          <button type="button" onClick={onBack} className={secondary}>{t('See the text again')}</button>
        </div>
        <div className="mt-8">
          <p className="text-base text-soft">{t('The quotes are copied from your document. An AI wrote the explanation, and it can be wrong or miss something, so read the document yourself too.')}</p>
        </div>
        <div className="mt-8">
          <Composer
            label={t('Ask about this document')}
            placeholder={t('Ask about this document')}
            onSubmit={(q) => void navigate('/ask', { state: { q: `${q}\n\n${t('About a document I received')}: ${r.title}. ${r.summary}`.slice(0, 4000) } })}
          />
        </div>
      </section>
    </div>
  );
}

/** An explanation beside the exact words it comes from. */
function Pair({ item, children }: { item: Quoted; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-14 gap-y-3 border-t border-line py-5 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)]">
      <div className="min-w-0 wrap-anywhere">{children}</div>
      <blockquote className="border-l-2 border-line pl-4 font-serif text-[1.0313rem] leading-[1.5] wrap-anywhere lg:border-transparent">
        <mark className="rounded-[3px] bg-mark box-decoration-clone px-0.5 text-on-mark">{item.quote}</mark>
      </blockquote>
    </div>
  );
}

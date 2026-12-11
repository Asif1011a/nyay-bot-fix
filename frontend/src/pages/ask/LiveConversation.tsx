import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Composer } from '../../components/Composer';
import { FactList, IntakeForm, type Facts } from '../../components/Intake';
import { Note, primary, secondary, Tel } from '../../components/ui/controls';
import { UrgentNotice } from '../../components/UrgentNotice';
import { ConversionCard } from '../../components/Statute';
import { ApiError, fetchIntake, streamAnswer, type Conversion, type Intake, type Source, type Turn } from '../../lib/api';
import { caseFromAnswer } from '../../lib/cases';
import { t } from '../../lib/i18n';
import { createCase } from '../../lib/store';
import { Listen } from '../../components/Listen';
import { AnswerText } from './AnswerText';
import { Working } from './Working';

type Exchange = {
  question: string;
  text: string;
  sources: Source[];
  converted: Conversion[];
  english?: string; // the draft a Hindi or Tamil answer was translated from
  status: 'writing' | 'done' | 'stopped' | 'failed';
  error?: ApiError;
  cutShort?: boolean;
  unchecked?: string[];
};

const asApiError = (e: unknown) =>
  e instanceof ApiError ? e : new ApiError('unavailable', t('Clearstand cannot answer right now. Please try again in a few minutes.'));

export function LiveConversation({ question }: { question: string }) {
  const [intake, setIntake] = useState<Intake | null>(null);
  const [intakeError, setIntakeError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [facts, setFacts] = useState<Facts>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const request = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    setIntakeError(null);
    fetchIntake(question, controller.signal)
      .then((result) => {
        setIntake(result);
        if (!result.questions.length) void answer(question, {}, []);
      })
      .catch((e) => !controller.signal.aborted && setIntakeError(asApiError(e)));
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, [question, attempt]);

  async function answer(ask: string, known: Facts, earlier: Exchange[]) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const update = (change: (x: Exchange) => Partial<Exchange>) => {
      // A newer request may have replaced this one.
      if (request.current === controller) setExchanges((all) => all.map((x, i) => (i === earlier.length ? { ...x, ...change(x) } : x)));
    };

    setExchanges([...earlier, { question: ask, text: '', sources: [], converted: [], status: 'writing' }]);
    const history: Turn[] = earlier
      .filter((x) => x.text)
      .flatMap((x): Turn[] => [
        { role: 'user', content: x.question },
        { role: 'assistant', content: x.text.slice(0, 8000) },
      ])
      .slice(-12);
    const factList = Object.entries(known).map(([label, value]) => ({ label, value }));
    try {
      const result = await streamAnswer(
        { question: ask, facts: factList, history },
        {
          sources: (sources, converted, english) => update(() => ({ sources, converted, english })),
          text: (chunk) => update((x) => ({ text: x.text + chunk })),
        },
        controller.signal,
      );
      update(() => ({ status: 'done', ...result }));
    } catch (e) {
      update(() => (controller.signal.aborted ? { status: 'stopped' } : { status: 'failed', error: asApiError(e) }));
    }
  }

  function onFact(label: string, value: string) {
    const next = { ...facts, [label]: value };
    setFacts(next);
    setEditing(null);
    // Changing a fact after the answer makes the old answer wrong, so start again.
    if (intake!.questions.every((q) => next[q.label])) void answer(question, next, []);
  }

  /** The first answer carries the steps; follow-ups only add to it. */
  function save() {
    const first = exchanges[0];
    const known = Object.entries(facts).map(([label, value]) => ({ label, value }));
    void navigate(`/cases/${createCase(caseFromAnswer(question, known, first.text, first.sources, first.unchecked))}`);
  }

  if (intakeError) return <Problem error={intakeError} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!intake) return <Working text={t('Reading your question')} />;

  const last = exchanges.at(-1);
  const writing = last?.status === 'writing';
  const asking = editing !== null || !last;

  return (
    <>
      <UrgentNotice urgency={intake.urgency} />
      <FactList questions={intake.questions} facts={facts} onEdit={writing ? undefined : setEditing} />

      {asking ? (
        <IntakeForm questions={intake.questions} facts={facts} editing={editing} onAnswer={onFact} onSkip={last ? undefined : () => void answer(question, facts, [])} />
      ) : (
        <>
          {exchanges.map((x, i) => (
            <section key={i} className={i ? 'mt-14 border-t border-line pt-10' : 'mt-10'}>
              {i > 0 && <h2 className="title mb-6 max-w-[44rem] text-2xl wrap-anywhere">{x.question}</h2>}
              {x.converted.length > 0 && (
                <div className="mb-8 max-w-[44rem] space-y-3">
                  {x.converted.map((c) => <ConversionCard key={c.old_act + c.old_n} hit={c} newTab />)}
                </div>
              )}
              <AnswerText text={x.text} english={x.english} sources={x.sources} writing={x.status === 'writing'} />
              {x.status === 'stopped' && <p className="mt-5 text-soft">{t('You stopped this answer.')}</p>}
              {x.status === 'done' && <div className="mt-5"><Listen text={x.text} /></div>}
              {x.cutShort && <p className="mt-5 text-soft">{t('This answer reached its length limit. Ask a follow-up for the rest.')}</p>}
              {!!x.unchecked?.length && (
                <div className="mt-6 max-w-[44rem]">
                  <Note tone="danger">
                    {t('This answer mentions section {n}, which we could not match to the law we searched. Do not rely on that number until you have checked it.', { n: x.unchecked.join(', ') })}
                  </Note>
                </div>
              )}
              {x.error && <Problem error={x.error} onRetry={() => void answer(x.question, facts, exchanges.slice(0, i))} />}
            </section>
          ))}

          <div className="mt-12 max-w-[44rem]">
            {writing ? (
              <button type="button" onClick={() => request.current?.abort()} className={secondary}>
                {t('Stop')}
              </button>
            ) : (
              <>
                {last.text && (
                  <p className="mb-6 text-base text-soft">
                    {last.sources.some((x) => last.text.includes(x.id))
                      ? t('The law shown here is quoted word for word. An AI wrote the explanation, and it can be wrong, so check it before you act.')
                      : t('This answer does not rely on any section in our library. An AI wrote it, so check it with a lawyer before you act.')}{' '}
                    {t('Free legal aid')}: <Tel n="15100" />
                  </p>
                )}
                {exchanges[0].status === 'done' && intake.in_scope && (
                  <button type="button" onClick={save} className={`${primary} mb-8`}>{t('Save as a case')}</button>
                )}
                {last.status !== 'failed' && (
                  <Composer label={t('Ask a follow-up question')} placeholder={t('Ask a follow-up question')} onSubmit={(q) => void answer(q, facts, exchanges)} />
                )}
              </>
            )}
            <p role="status" className="sr-only">{writing ? t('Writing the answer') : last.status === 'done' ? t('The answer is ready') : ''}</p>
          </div>
        </>
      )}
    </>
  );
}

function Problem({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const wait = error.retryAfter;
  return (
    <div role="alert" className="mt-8 max-w-[44rem] rounded-md bg-sunk px-6 py-5">
      <p>{error.message}</p>
      {wait !== null && <p className="mt-1 text-soft">{wait < 90 ? t('Try again in about {n} seconds.', { n: wait }) : t('Try again in about {n} minutes.', { n: Math.ceil(wait / 60) })}</p>}
      <button type="button" onClick={onRetry} className={`${primary} mt-4`}>
        {t('Try again')}
      </button>
    </div>
  );
}

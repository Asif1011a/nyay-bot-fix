import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { FactList, IntakeForm, type Facts } from '../../components/Intake';
import { CiteButton, MarginNote } from '../../components/Statute';
import { primary, secondary } from '../../components/ui/controls';
import { ACT, ANSWER, INTAKE, sampleCase } from '../../data/sample';
import { t, useLang } from '../../lib/i18n';
import { createCase, createDraft } from '../../lib/store';

/** The faulty phone example: fixed content that shows how sourced answers look. */
export function SampleConversation() {
  const [facts, setFacts] = useState<Facts>({});
  const [editing, setEditing] = useState<string | null>(null);
  const lang = useLang();
  const questions = useMemo(() => INTAKE.map((q) => ({ label: t(q.label), question: t(q.question), options: q.options.map((o) => t(o)) })), [lang]);
  const ready = !editing && questions.every((q) => facts[q.label]);

  return (
    <>
      <p className="mt-4 text-soft">{t('This is a written example, not a live answer.')}</p>
      <FactList questions={questions} facts={facts} onEdit={setEditing} />
      {ready ? (
        <Answer />
      ) : (
        <IntakeForm
          questions={questions}
          facts={facts}
          editing={editing}
          onAnswer={(label, value) => {
            setFacts((f) => ({ ...f, [label]: value }));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function Answer() {
  const [active, setActive] = useState<number | null>(null);
  const navigate = useNavigate();

  return (
    <article className="mt-10">
      <p className="rise title max-w-[48rem] text-[1.75rem] md:text-[2.75rem]">
        {t('You can ask for a replacement or your full money back, and you can file the complaint in your own city.')}
      </p>

      <div className="mt-8 border-b border-line md:mt-10">
        {ANSWER.map(({ text, source }, i) => (
          <div
            key={source.id}
            style={{ animationDelay: `${120 + i * 90}ms` }}
            className="rise grid gap-x-14 border-t border-line py-5 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:py-7"
          >
            <p className="text-lg leading-relaxed">
              {t(text)}{' '}
              <CiteButton
                number={source.id}
                title={t('Section {n}', { n: source.n })}
                open={active === source.id}
                onClick={() => setActive((a) => (a === source.id ? null : source.id))}
              />
            </p>
            {/* Wide screens always show the law in the margin; small screens open it on tap. */}
            <div className={`${active === source.id ? 'mt-5 block' : 'hidden'} lg:mt-0 lg:block`}>
              <MarginNote number={source.id} title={t('Section {n}', { n: source.n })} act={ACT} text={source.text} active={active === source.id} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 max-w-[42rem]">
        <h2 className="title text-2xl">{t('What could weaken your case')}</h2>
        <p className="mt-3">
          {t('The seller may say the phone was dropped or got wet. A written report from an authorised service centre helps you answer that.')}
        </p>

        <h2 className="title mt-10 text-2xl">{t('What to do now')}</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 marker:font-semibold marker:text-accent">
          <li className="pl-2">{t('Ask the seller in writing for a refund, and keep the reply.')}</li>
          <li className="pl-2">{t('If they still refuse, send a legal notice with a clear final date.')}</li>
          <li className="pl-2">{t('If that fails, file a consumer complaint online.')}</li>
        </ol>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="button" className={primary} onClick={() => void navigate(`/cases/${createCase(sampleCase())}`)}>
            {t('Save as a case')}
          </button>
          <button type="button" className={secondary} onClick={() => void navigate(`/documents/${createDraft('notice', createCase(sampleCase()))}`)}>
            {t('Write the legal notice')}
          </button>
        </div>
      </div>
    </article>
  );
}

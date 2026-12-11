import { useLocation, useNavigate } from 'react-router';
import { Composer } from '../../components/Composer';
import { SAMPLE_QUESTION, TOPICS } from '../../data/topics';
import { t } from '../../lib/i18n';
import { LiveConversation } from './LiveConversation';
import { SampleConversation } from './SampleConversation';

export default function Ask() {
  const { state } = useLocation();
  const { q: question, sample } = (state ?? {}) as { q?: string; sample?: boolean };
  if (!question) return <Start />;
  return (
    <div className="wrap pt-10 md:pt-14">
      <header className="max-w-[44rem]">
        <p className="font-semibold text-soft">{t('You asked')}</p>
        <h1 className="title mt-1.5 text-[1.625rem] wrap-anywhere md:text-[2.25rem]">{sample ? t(SAMPLE_QUESTION) : question}</h1>
      </header>
      {/* key: a new question starts a fresh conversation. */}
      {sample ? <SampleConversation /> : <LiveConversation key={question} question={question} />}
    </div>
  );
}

function Start() {
  const navigate = useNavigate();
  const ask = (q: string, sample = false) => void navigate('/ask', { state: { q, sample } });
  return (
    <section className="wrap py-12 md:py-20">
      <h1 className="display text-[2.75rem] md:text-[4.75rem]">{t('What happened?')}</h1>
      <p className="mt-4 max-w-[48ch] text-xl text-soft">{t('Write it the way you would tell a friend. You can add details later.')}</p>
      <div className="mt-8 grid gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div>
          <Composer size="large" autoFocus label={t('Describe your legal problem')} placeholder={t('For example: my landlord will not return my deposit')} onSubmit={(q) => ask(q)} />
        </div>
        <div>
          <h2 className="font-semibold">{t('Or start from an example')}</h2>
        <ul className="mt-2 border-t border-line">
          {TOPICS.slice(0, 5).map((topic, i) => (
            <li key={topic.title} className="border-b border-line">
              <button type="button" onClick={() => ask(t(topic.example), i === 0)} className="w-full py-3 text-left text-lg leading-snug transition-colors hover:text-accent">
                {t(topic.example)}
              </button>
            </li>
          ))}
        </ul>
        </div>
      </div>
    </section>
  );
}

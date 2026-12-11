import type { ReactNode } from 'react';
import { ArrowRight, Banknote, HeartHandshake, House, Landmark, Package, ShieldAlert, Siren, Wallet, type LucideIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Composer } from '../components/Composer';
import { Paper } from '../components/Paper';
import { StatuteText } from '../components/Statute';
import { Tel } from '../components/ui/controls';
import { ACT, EXAMPLE_PAPERS, SOURCES } from '../data/sample';
import { TOPICS } from '../data/topics';
import { TEMPLATES } from '../lib/documents';
import { t, tr } from '../lib/i18n';
import { createDraft, useStore } from '../lib/store';

const ICONS: LucideIcon[] = [Package, House, Wallet, ShieldAlert, HeartHandshake, Siren, Banknote, Landmark];

export default function Home() {
  const navigate = useNavigate();
  return (
    <>
      <section className="on-field overflow-hidden bg-field text-on-field">
        <div className="wrap pt-10 pb-16 md:pt-16 lg:pb-24">
          <h1 className="display text-[clamp(3.25rem,11.5vw,9.25rem)] [&:lang(hi)]:text-[clamp(2.75rem,8.5vw,7rem)] [&:lang(ta)]:text-[clamp(2.25rem,6.4vw,5.25rem)]">
            {struck(t('Know where you *stand*.'))}
          </h1>
          <div className="mt-8 grid gap-x-16 gap-y-12 md:mt-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div>
              <p className="max-w-[44ch] text-xl leading-normal text-on-field-soft md:text-2xl md:leading-[1.4]">
                {t('Tell us what happened. See what Indian law says about it, word for word, and what to do next.')}
              </p>
              <div className="mt-7">
                <Composer
                  size="large"
                  label={t('Describe your legal problem')}
                  placeholder={t('What happened?')}
                  // Passed as router state, not in the address, so private details stay out of the URL.
                  onSubmit={(q) => void navigate('/ask', { state: { q } })}
                />
                <p className="mt-3 text-base text-on-field-soft">{t('Type or speak. An AI service writes the answer, so leave out names, Aadhaar, bank and password details.')}</p>
              </div>
            </div>
            <LawCard />
          </div>
        </div>
      </section>

      <Continue />

      <section className="wrap pt-16 lg:pt-24">
        <h2 className="display text-[2.25rem] md:text-[3.25rem]">{t('What is it about?')}</h2>
        <ul className="mt-8 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {TOPICS.map((topic, i) => {
            const Icon = ICONS[i];
            return (
              <li key={topic.title}>
                <Link
                  to="/ask"
                  state={{ q: t(topic.example), sample: i === 0 }}
                  className="group flex h-full min-h-32 flex-col gap-7 rounded-lg bg-sunk p-4 transition-colors hover:bg-field hover:text-on-field sm:min-h-52 sm:gap-10 sm:p-6"
                >
                  <Icon size={30} strokeWidth={1.8} aria-hidden="true" className="text-accent group-hover:text-mark" />
                  <span>
                    <span className="title block text-[1.25rem] sm:text-[1.5rem] max-sm:[&:lang(ta)]:text-[1rem]">{t(topic.title)}</span>
                    <span className="mt-1.5 hidden leading-snug text-soft group-hover:text-on-field-soft sm:block">{t(topic.example)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="wrap mt-16 md:mt-24">
        <div className="grid items-end gap-8 rounded-lg bg-mark px-6 py-10 text-on-mark sm:px-10 md:grid-cols-[minmax(0,1fr)_auto] md:py-14">
          <div>
            <h2 className="display max-w-[16ch] text-[2.25rem] md:text-[3.5rem] [&:lang(ta)]:max-w-none max-md:[&:lang(ta)]:text-[1.75rem]">{t('Got a notice you do not understand?')}</h2>
            <p className="mt-4 max-w-[50ch] text-xl leading-normal">{t('Add a photo or PDF. See what it says, which dates matter, and whether it looks like a scam.')}</p>
          </div>
          <Link to="/documents/explain" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-md bg-on-mark px-6 text-lg font-semibold text-mark transition-opacity hover:opacity-85">
            {t('Explain a document')}
            <ArrowRight size={20} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="wrap mt-20 grid items-center gap-x-16 gap-y-12 md:mt-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <h2 className="display text-[2.25rem] md:text-[3.25rem]">{t('Letters that are ready to send')}</h2>
          <p className="mt-4 max-w-[46ch] text-xl leading-normal text-soft">{t('Answer a few questions. Download a PDF or Word file in English, Hindi or Tamil.')}</p>
          <ul className="mt-6 border-t border-line">
            {Object.values(TEMPLATES).map((d) => (
              <li key={d.kind} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => void navigate(`/documents/${createDraft(d.kind)}`)}
                  className="group flex min-h-14 w-full items-center justify-between gap-4 py-2.5 text-left text-xl font-medium transition-colors hover:text-accent"
                >
                  {t(d.title)}
                  <ArrowRight size={20} aria-hidden="true" className="shrink-0 text-accent transition-transform group-hover:translate-x-1" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <Papers />
      </section>

      <section className="wrap mt-20 grid gap-12 md:mt-28 md:grid-cols-2 md:gap-16">
        <div>
          <h2 className="display text-[2rem] md:text-[2.5rem]">{t('Check every answer')}</h2>
          <p className="mt-4 max-w-[50ch] text-xl leading-normal text-soft">
            {t('Each point sits beside the section of law behind it. If no matching law is found, Clearstand tells you instead of guessing.')}
          </p>
        </div>
        <div>
          <h2 className="display text-[2rem] md:text-[2.5rem]">{t('Some problems need a person')}</h2>
          <p className="mt-4 max-w-[50ch] text-xl leading-normal text-soft">
            {tr('Many people in India can get a lawyer for free, including women, children and people on a low income. Call {number} to ask if you qualify.', {
              number: <span className="text-ink"><Tel n="15100" /></span>,
            })}
          </p>
        </div>
      </section>
    </>
  );
}

/** Text between stars gets the highlighter, in whichever place the language puts it. */
const struck = (text: string): ReactNode => text.split('*').map((part, i) => (i % 2 ? <mark key={i} className="marker">{part}</mark> : part));

/** The promise of the site, shown instead of described: the law beside its plain meaning. */
function LawCard() {
  const source = SOURCES[1];
  return (
    <figure className="self-start rounded-lg bg-paper px-6 pt-6 pb-6 text-ink sm:px-8 sm:pt-7">
      <p className="title text-[1.5rem] sm:text-[1.75rem]">{t('You can ask for your money back, with interest.')}</p>
      <blockquote lang="en" className="mt-5 border-t border-line pt-5 font-serif text-[1.1875rem] leading-[1.5]">
        <StatuteText text={source.text} />
      </blockquote>
      <figcaption className="mt-4 text-base text-soft">
        {t(ACT)}, {t('Section {n}', { n: '39(1)' })}
      </figcaption>
    </figure>
  );
}

/** Someone who comes back wants their own case first. */
function Continue() {
  const latest = useStore().cases[0];
  if (!latest) return null;
  const next = latest.steps.find((s) => !s.done);
  return (
    <section className="border-b border-line bg-sunk">
      <Link to={`/cases/${latest.id}`} className="wrap group flex items-center justify-between gap-6 py-6">
        <span className="min-w-0">
          <span className="block text-soft">{t('Your latest case')}</span>
          <span className="title block text-[1.375rem] wrap-anywhere group-hover:text-accent">{latest.title}</span>
          {next && <span className="mt-0.5 block wrap-anywhere">{t('Next')}: {next.text}</span>}
        </span>
        <ArrowRight size={24} aria-hidden="true" className="shrink-0 text-accent transition-transform group-hover:translate-x-1" />
      </Link>
    </section>
  );
}

/** Three real documents, made by the same code as the ones people download. */
function Papers() {
  const place = [
    'left-0 top-[9%] -rotate-[5deg]',
    'right-0 top-[9%] rotate-[5deg]',
    'left-1/2 top-0 -translate-x-1/2',
  ];
  return (
    <div aria-hidden="true" className="relative mx-auto aspect-[1/0.86] w-full max-w-[40rem] select-none">
      {EXAMPLE_PAPERS().map(({ language, blocks }, i) => (
        <div key={language} className={`absolute h-[91%] w-[52%] overflow-hidden rounded-sm border border-line bg-white shadow-[0_18px_40px_-18px_rgb(10_18_48/0.45)] ${place[i]}`}>
          <Paper blocks={blocks} language={language} className="px-[9%] py-[10%] text-[clamp(0.38rem,1.35vw,0.62rem)] text-[#1c1c1c]" />
        </div>
      ))}
    </div>
  );
}

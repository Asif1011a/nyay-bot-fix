import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { Composer } from '../../components/Composer';
import { SectionText } from '../../components/Statute';
import type { SectionDetail } from '../../lib/api';
import { secondary } from '../../components/ui/controls';
import { t } from '../../lib/i18n';
import { useLaw } from '../../lib/useLaw';
import { link, Origin, Waiting } from './parts';

export default function SectionPage() {
  const { act = '', n = '' } = useParams();
  const navigate = useNavigate();
  const { data: s, error, retry } = useLaw<SectionDetail>(`/${encodeURIComponent(act)}/${encodeURIComponent(n)}`);
  if (!s) return <Waiting error={error} retry={retry} />;
  const turn = 'inline-flex min-h-12 items-center gap-2 font-medium hover:text-accent';

  return (
    <article className="wrap pt-8 md:pt-12">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-soft">
        <Link to="/library" className={`inline-flex min-h-11 items-center ${link}`}>{t('Law library')}</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/library/${s.act}`} className={`inline-flex min-h-11 items-center ${link}`}>{t(s.act_name)}</Link>
      </nav>
      <div className="mt-4 grid gap-x-12 gap-y-12 xl:gap-x-20 lg:grid-cols-[minmax(0,44rem)_minmax(19rem,1fr)]">
        <div>
          <header className="border-b border-line pb-7">
            <p className="text-lg font-semibold text-accent">{t('Section {n}', { n: s.n })}</p>
            <h1 className="display mt-1.5 text-[2.125rem] md:text-[3.25rem]">{s.heading}</h1>
            {s.replaces.length > 0 && <p className="mt-4 text-soft">{t('Replaces {list}', { list: s.replaces.join(', ') })}</p>}
          </header>
          <div className="pt-7">
            <SectionText section={s} />
          </div>
          <div className="mt-10 border-t border-line pt-5"><Origin {...s} /></div>
          <nav aria-label="Sections" className="mt-4 flex justify-between">
            {s.previous ? (
              <Link to={`/library/${s.act}/${s.previous}`} className={turn}><ArrowLeft size={18} aria-hidden="true" />{t('Section {n}', { n: s.previous })}</Link>
            ) : <span />}
            {s.next && (
              <Link to={`/library/${s.act}/${s.next}`} className={turn}>{t('Section {n}', { n: s.next })}<ArrowRight size={18} aria-hidden="true" /></Link>
            )}
          </nav>
        </div>
        <aside className="rounded-lg bg-sunk p-6 lg:sticky lg:top-6 lg:self-start">
          <h2 className="title text-2xl">{t('Does this apply to you?')}</h2>
          <p className="mt-2 mb-5 text-soft">{t('Say what happened and Clearstand will explain this section for your situation.')}</p>
          <Composer
            label={t('Does this apply to you?')}
            placeholder={t('What happened?')}
            onSubmit={(q) => void navigate('/ask', { state: { q: t('About section {n} of the {act}: {q}', { n: s.n, act: s.act_name, q }) } })}
          />
          <Link
            to="/ask"
            state={{ q: t('Explain section {n} of the {act} in simple words.', { n: s.n, act: s.act_name }) }}
            className={`${secondary} mt-4 w-full bg-paper`}
          >
            {t('Explain this section simply')}
          </Link>
        </aside>
      </div>
    </article>
  );
}

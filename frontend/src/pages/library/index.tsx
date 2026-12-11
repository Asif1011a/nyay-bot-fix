import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import { ConversionCard } from '../../components/Statute';
import { primary } from '../../components/ui/controls';
import { ApiError, searchLaw, type Act, type SearchResult } from '../../lib/api';
import { currentLang, t } from '../../lib/i18n';
import { useLaw } from '../../lib/useLaw';
import { Waiting } from './parts';

const EXAMPLES = ['IPC 420', 'salary not paid', 'CrPC 154', 'notice to vacate', 'cheque bounced'];

export default function Library() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState<string>((state as { q?: string } | null)?.q ?? '');
  const [result, setResult] = useState<{ q: string; data?: SearchResult; error?: string } | null>(null);
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // Kept in router state so Back restores the search, without putting it in the address.
      void navigate('.', { replace: true, state: { q }, preventScrollReset: true });
      searchLaw(q, controller.signal)
        .then((data) => setResult({ q, data }))
        .catch((e) => {
          if (!controller.signal.aborted) setResult({ q, error: e instanceof ApiError ? e.message : t('The search did not work. Please try again.') });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, navigate]);

  return (
    <>
      <section className="bg-sunk">
        <div className="wrap py-12 md:py-16">
          <h1 className="display text-[2.75rem] md:text-[4.75rem]">{t('Law library')}</h1>
          <p className="mt-4 max-w-[46ch] text-xl text-soft">
            {t('Read the law word for word. Type an old IPC, CrPC or Evidence Act number to find the section that replaced it.')}
          </p>
          {currentLang() !== 'en' && <p className="mt-2 max-w-[46ch] text-soft">{t('The text of each Act is in English. Ask a question to have it explained in your language.')}</p>}
          <div className="relative mt-7 max-w-3xl text-ink">
            <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-5 left-5 text-soft" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={200}
              aria-label={t('Search the law')}
              placeholder={t('Section number or topic')}
              className="h-15 w-full rounded-lg border-[1.5px] border-control bg-surface pr-5 pl-13 text-lg placeholder:text-soft"
            />
          </div>
          {!query && (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 text-base">
              {EXAMPLES.map((e) => (
                <button key={e} type="button" onClick={() => setQuery(e)} className="min-h-11 text-accent underline decoration-accent/35 underline-offset-4 hover:decoration-current">
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
      <p role="status" className="sr-only">
        {result?.data ? t('{n} results', { n: result.data.converted.length + result.data.sections.length }) : ''}
      </p>
      <div className="wrap pt-10 pb-4 md:pt-14">{q.length >= 2 ? <Results query={q} result={result} /> : <Acts />}</div>
    </>
  );
}

function Results({ query, result }: { query: string; result: { q: string; data?: SearchResult; error?: string } | null }) {
  if (!result) return <p className="text-soft">{t('Searching')}</p>;
  if (result.error) return <p role="alert" className="text-lg">{result.error}</p>;
  const { converted, sections } = result.data!;
  if (!converted.length && !sections.length) {
    return (
      <div className="max-w-[44rem]">
        <h2 className="title text-2xl">{t('Nothing found for “{text}”', { text: result.q })}</h2>
        <p className="mt-2 text-soft">{t('Try a section number or English words such as “refund” or “bail”. The library does not hold state rent laws.')}</p>
        <Link to="/ask" state={{ q: query }} className={`${primary} mt-6`}>
          {t('Ask this as a question')}
        </Link>
      </div>
    );
  }
  return (
    <div className="max-w-[48rem]">
      {converted.length > 0 && (
        <div className="mb-8 space-y-3">{converted.map((c) => <ConversionCard key={c.old_act + c.old_n} hit={c} />)}</div>
      )}
      {sections.length > 0 && (
        <ul className="border-t border-line">
          {sections.map((s) => (
            <li key={`${s.act}/${s.n}`} className="border-b border-line">
              <Link to={`/library/${s.act}/${s.n}`} className="group block py-5">
                <span className="text-base text-soft">{t(s.act_name)}, {t('Section {n}', { n: s.n })}</span>
                <span className="title mt-0.5 block text-[1.375rem] group-hover:text-accent">{s.heading}</span>
                <span className="mt-1.5 line-clamp-2 font-serif text-[1.0313rem] leading-normal text-soft">{s.start}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Acts() {
  const { data, error, retry } = useLaw<{ acts: Act[] }>('');
  if (!data) return <Waiting error={error} retry={retry} />;
  return (
    <>
      <h2 className="title text-2xl">{t('Browse by Act')}</h2>
      <ul className="mt-4 grid border-t border-line md:grid-cols-2 md:gap-x-14">
        {data.acts.map((a) => (
          <li key={a.id} className="border-b border-line">
            <Link to={`/library/${a.id}`} className="group flex h-full flex-col justify-between gap-x-6 gap-y-1 py-4.5 sm:flex-row sm:items-baseline">
              <span className="min-w-0">
                <span className="title block text-[1.375rem] group-hover:text-accent">{t(a.name)}</span>
                <span className="mt-0.5 block text-soft">{t(a.about)}</span>
              </span>
              <span className="flex shrink-0 gap-x-3 text-base text-soft tabular-nums sm:block sm:text-right">
                {t('{n} sections', { n: a.count })}
                {!a.complete && <span className="block">{t('in part')}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 max-w-[60ch] text-soft">
        {t('State rent control laws are not here. Rent, deposits and eviction also depend on the law of your state.')}
      </p>
    </>
  );
}

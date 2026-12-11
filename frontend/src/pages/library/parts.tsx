import { Link } from 'react-router';
import { primary } from '../../components/ui/controls';
import type { Act, ApiError } from '../../lib/api';
import { locale, t, tr } from '../../lib/i18n';

export const link = 'underline decoration-control underline-offset-4 hover:decoration-ink';

export function Waiting({ error, retry }: { error?: ApiError; retry: () => void }) {
  if (!error) return <p role="status" className="wrap py-20 text-lg text-soft">{t('Opening the library')}</p>;
  const missing = error.code === 'not_found';
  return (
    <section className="wrap py-16 md:py-24">
      <h1 className="display text-4xl">{missing ? t('Not in the library') : t('The library did not load')}</h1>
      <p className="mt-4 max-w-[52ch] text-lg text-soft">
        {missing ? t('We do not hold this section. Some Acts are here only in part.') : error.message}
      </p>
      {missing ? (
        <Link to="/library" className={`${primary} mt-8`}>
          {t('Search the library')}
        </Link>
      ) : (
        <button type="button" onClick={retry} className={`${primary} mt-8`}>
          {t('Try again')}
        </button>
      )}
    </section>
  );
}

/** Where the words came from and when we checked them. */
export function Origin({ source, checked }: Pick<Act, 'source' | 'checked'>) {
  const date = new Date(`${checked}T00:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <p className="text-base text-soft">
      {tr('Text from {source}, checked on {date}. For court use, rely on the official Gazette.', {
        source: (
          <a href={source.url} target="_blank" rel="noreferrer" className={`text-ink ${link}`}>
            {source.name}
            <span className="sr-only"> ({t('new tab')})</span>
          </a>
        ),
        date,
      })}
    </p>
  );
}

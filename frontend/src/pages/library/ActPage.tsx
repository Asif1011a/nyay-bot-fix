import { useDeferredValue, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { ActDetail } from '../../lib/api';
import { input } from '../../components/ui/controls';
import { t } from '../../lib/i18n';
import { useLaw } from '../../lib/useLaw';
import { link, Origin, Waiting } from './parts';

export default function ActPage() {
  const { act: id = '' } = useParams();
  const { data: act, error, retry } = useLaw<ActDetail>(`/${encodeURIComponent(id)}`);
  const [filter, setFilter] = useState('');
  const find = useDeferredValue(filter.trim().toLowerCase());
  if (!act) return <Waiting error={error} retry={retry} />;

  const shown = act.sections.filter((s) => !find || s.n.toLowerCase() === find || s.heading.toLowerCase().includes(find));
  const chapters: { name: string; sections: typeof shown }[] = [];
  for (const s of shown) {
    if (chapters.at(-1)?.name !== s.chapter) chapters.push({ name: s.chapter, sections: [] });
    chapters.at(-1)!.sections.push(s);
  }

  return (
    <div className="wrap pt-8 md:pt-12">
      <Link to="/library" className={`inline-flex min-h-11 items-center text-soft ${link}`}>{t('Law library')}</Link>
      <header className="mt-2 max-w-[48rem]">
        <h1 className="display text-[2.25rem] md:text-[3.75rem]">{t(act.name)}</h1>
        <p className="mt-3 text-lg text-soft">{t(act.about)}. {act.number}.</p>
        {!act.complete && <p className="mt-3 text-lg">{t('We hold only the {n} sections people need most often, not the whole Act.', { n: act.count })}</p>}
        <div className="mt-3"><Origin {...act} /></div>
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label={t('Section number or heading')}
          placeholder={t('Section number or heading')}
          className={`${input} mt-7 h-13`}
        />
      </header>
      {!shown.length && <p className="mt-8 text-soft">{t('Nothing found for “{text}”', { text: filter.trim() })}</p>}
      <div className="max-w-[48rem]">
        {chapters.map((c, i) => (
          <section key={i} className="mt-10">
            {c.name && <h2 className="title text-xl">{c.name}</h2>}
            <ol role="list" className="mt-2 border-t border-line">
              {c.sections.map((s) => (
                <li key={s.n} className="border-b border-line">
                  <Link to={`/library/${act.id}/${s.n}`} className="flex min-h-12 gap-4 py-2.5 hover:text-accent">
                    <span className="w-11 shrink-0 font-semibold text-accent tabular-nums">{s.n}</span>
                    {s.heading}
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

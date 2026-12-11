import { useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { Link } from 'react-router';
import type { Conversion, Section } from '../lib/api';
import { t } from '../lib/i18n';
import { indents, type Passage } from '../lib/law';

const quiet = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent underline decoration-accent/35 underline-offset-4 hover:decoration-current';

/** The exact words of a section, with the passage that matters highlighted. */
export function StatuteText({ text: [before, marked, after] }: { text: Passage }) {
  return (
    <>
      {before}
      {marked && <mark className="rounded-[3px] bg-mark box-decoration-clone px-0.5 text-on-mark">{marked}</mark>}
      {after}
    </>
  );
}

type Note = { number: number; title: string; act: string; text: Passage; active?: boolean; full?: Section };

export function MarginNote({ number, title, act, text, active, full }: Note) {
  return (
    <div className={`rounded-md border-[1.5px] px-5 py-4 transition-colors ${active ? 'border-accent' : 'border-line'}`}>
      <p className="text-[0.9375rem] leading-snug font-semibold">
        <span className="mr-1.5 text-accent tabular-nums">{number}</span>
        {title}
      </p>
      <p className="text-sm text-soft">{t(act)}</p>
      <blockquote lang="en" className="mt-2 font-serif text-[1.0313rem] leading-[1.5]">
        <StatuteText text={text} />
      </blockquote>
      {full && <FullSection section={full} />}
    </div>
  );
}

export function CiteButton({ number, title, open, onClick }: { number: number; title: string; open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={t('Show {title}', { title })}
      className="relative mr-1 inline-grid size-7 place-items-center rounded-[6px] bg-mark align-[0.1em] text-sm leading-none font-semibold text-on-mark tabular-nums after:absolute after:-inset-y-2 after:-inset-x-0.5 hover:outline-2 hover:outline-accent"
    >
      {number}
    </button>
  );
}

const INDENT = ['', 'pl-6', 'pl-12', 'pl-16'];

/** A whole section, set out the way the Act sets it out. */
export function SectionText({ section }: { section: Pick<Section, 'paras' | 'note'> }) {
  const levels = indents(section.paras);
  return (
    <>
      {section.note && (
        <p className="mb-6 rounded-md bg-sunk px-5 py-4 text-[0.9688rem]">
          <span className="font-semibold">{t('Please note.')} </span>
          {section.note}
        </p>
      )}
      <div lang="en" className="space-y-3.5 font-serif text-[1.1875rem] leading-[1.6]">
        {section.paras.map((p, i) => (
          <p key={i} className={`wrap-anywhere ${INDENT[levels[i]]}`}>{p}</p>
        ))}
      </div>
    </>
  );
}

/** Opens over the answer, so reading the law never loses the conversation. */
function FullSection({ section }: { section: Section }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={quiet}>
        {t('Read the full section')}
      </button>
      <dialog
        ref={dialog}
        aria-label={`${t('Section {n}', { n: section.n })}, ${section.heading}`}
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className="m-auto max-h-[min(48rem,calc(100dvh-2rem))] w-[min(44rem,calc(100vw-1.5rem))] overflow-y-auto rounded-lg border border-line bg-paper text-ink"
      >
        <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-line bg-paper px-5 py-4 sm:px-8">
          <div>
            <p className="text-[0.9375rem] text-soft">{t(section.act_name)}</p>
            <h2 className="title mt-0.5 text-2xl">
              {section.n}. {section.heading}
            </h2>
          </div>
          <button type="button" aria-label={t('Close')} onClick={() => dialog.current?.close()} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-md hover:bg-sunk">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="px-5 py-6 sm:px-8">
          <SectionText section={section} />
          <Link to={`/library/${section.act}/${section.n}`} target="_blank" className={`${quiet} mt-6`}>
            {t('Open in the Law library')}
            <ExternalLink size={15} aria-hidden="true" />
            <span className="sr-only">({t('new tab')})</span>
          </Link>
        </div>
      </dialog>
    </>
  );
}

/** Where an old IPC, CrPC or Evidence Act section went. */
export function ConversionCard({ hit, newTab }: { hit: Conversion; newTab?: boolean }) {
  const old = `${hit.old_act === 'IEA' ? 'Evidence Act' : hit.old_act} ${hit.old_n}`;
  return (
    <div className="rounded-md bg-sunk px-5 py-4">
      <p className="text-soft">{hit.dropped ? t('{old} has no matching section in the new law.', { old }) : t('{old} is now', { old })}</p>
      <ul>
        {hit.targets.map((t) => (
          <li key={t.ref}>
            <Link to={`/library/${t.act}/${t.n}`} target={newTab ? '_blank' : undefined} className="group flex min-h-11 flex-wrap items-baseline gap-x-3 py-1">
              <span className="title text-2xl whitespace-nowrap">{hit.new_short} {t.ref}</span>
              <span className="text-soft underline decoration-control underline-offset-4 group-hover:text-ink">{t.heading}</span>
            </Link>
          </li>
        ))}
      </ul>
      {hit.note && <p className="mt-1 text-[0.9688rem]">{hit.note}</p>}
    </div>
  );
}

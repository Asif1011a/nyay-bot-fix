import { GAP, type Block, type Language } from '../lib/documents';
import { t } from '../lib/i18n';

/** A document as it will print. Missing details are highlighted.
 *  Sizes are in em, so the same page works full size and as a small picture. */
export function Paper({ blocks, language, className = '' }: { blocks: Block[]; language: Language; className?: string }) {
  const marked = (text: string) =>
    text.split(GAP).map((part, i) => (i % 2 ? <mark key={i} className="rounded-[3px] bg-mark px-1 text-on-mark">{t(part)}</mark> : part));
  return (
    <div lang={{ English: 'en', Hindi: 'hi', Tamil: 'ta' }[language]} className={`font-serif leading-[1.6] ${className}`}>
      {blocks.map((b, i) => {
        const text = marked(b.text);
        if (b.kind === 'title') return <p key={i} className="mb-[1.3em] text-center text-[1.15em] font-bold wrap-anywhere">{text}</p>;
        if (b.kind === 'heading') return <p key={i} className="mt-[1.2em] mb-[0.5em] font-bold wrap-anywhere">{text}</p>;
        if (b.kind === 'right') return <p key={i} className="mb-[1em] text-right whitespace-pre-line wrap-anywhere">{text}</p>;
        if (b.kind === 'item') {
          return (
            <p key={i} className="mb-[0.5em] flex gap-[0.7em]">
              <span className="min-w-[1.2em] shrink-0 tabular-nums">{b.mark}</span>
              <span className="min-w-0 wrap-anywhere">{text}</span>
            </p>
          );
        }
        return <p key={i} className="mb-[1em] whitespace-pre-line wrap-anywhere">{text}</p>;
      })}
    </div>
  );
}

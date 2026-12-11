import { useMemo, useState, type ReactNode } from 'react';
import { CiteButton, MarginNote } from '../../components/Statute';
import type { Source } from '../../lib/api';
import { inEnglish, numberSources, parseAnswer, type Piece } from '../../lib/answer';
import { t } from '../../lib/i18n';
import { pickPassage, type Passage } from '../../lib/law';
import { Working } from './Working';

type Props = { text: string; english?: string; sources: Source[]; writing: boolean };

/** Each paragraph sits beside the exact law it relies on. */
export function AnswerText({ text, english, sources, writing }: Props) {
  const blocks = useMemo(() => parseAnswer(text), [text]);
  const meaning = useMemo(() => inEnglish(blocks, english), [blocks, english]);
  const numbers = useMemo(() => numberSources(blocks, sources.map((s) => s.id)), [blocks, sources]);
  if (!blocks.length) return writing ? <Working text={sources.length ? t('Reading the law that applies') : t('Looking up the law')} /> : null;

  const shown = new Set<string>();
  const cited = (p: Piece): Cited[] =>
    p.cites
      .filter((id) => numbers.has(id))
      .map((id) => {
        const source = sources.find((s) => s.id === id)!;
        const passage = pickPassage(meaning.get(p) ?? p.text, source);
        const key = id + passage.join('');
        const repeat = shown.has(key);
        shown.add(key);
        return { number: numbers.get(id)!, source, passage, repeat };
      });

  return (
    <div>
      {blocks.map((b, i) => {
        if (b.type === 'heading') return <h3 key={i} className="title mt-10 max-w-[40rem] text-2xl">{b.text}</h3>;
        if (b.type === 'paragraph') {
          const lead = i === 0;
          // The opening is meant to be one or two sentences. If the AI writes more, large type is hard to read.
          const big = b.text.length <= 240 ? 'title text-[1.625rem] md:text-[2.25rem]' : 'text-xl leading-relaxed font-semibold';
          return (
            <Row key={i} cited={cited(b)} className={lead ? '' : 'mt-5'}>
              {(buttons) => (
                <p className={lead ? big : 'text-lg leading-relaxed'}>{b.text} {buttons}</p>
              )}
            </Row>
          );
        }
        const List = b.ordered ? 'ol' : 'ul';
        return (
          // role: Safari drops list meaning when the built-in markers are off.
          <List key={i} role="list" className="mt-4 space-y-3">
            {b.items.map((item, j) => (
              <li key={j}>
                <Row cited={cited(item)}>
                  {(buttons) => (
                    <div className="flex gap-3 text-lg leading-relaxed">
                      <span className="min-w-5 shrink-0 font-semibold text-accent tabular-nums">{b.ordered ? `${b.start + j}.` : '•'}</span>
                      <p className="min-w-0">{item.text} {buttons}</p>
                    </div>
                  )}
                </Row>
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

type Cited = { number: number; source: Source; passage: Passage; repeat: boolean };

function Row({ cited, className = '', children }: { cited: Cited[]; className?: string; children: (buttons: ReactNode) => ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className={`grid gap-x-14 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] ${className}`}>
      {children(
        cited.map(({ number, source }) => (
          <CiteButton
            key={source.id}
            number={number}
            title={`${t('Section {n}', { n: source.n })}, ${t(source.act_name)}`}
            open={open === source.id}
            onClick={() => setOpen((o) => (o === source.id ? null : source.id))}
          />
        )),
      )}
      {/* Wide screens show the law in the margin, unless the same words are already above. Small screens open it on tap. */}
      {cited.length > 0 && (
        <div className="space-y-5 lg:pb-3">
          {cited.map(({ number, source, passage, repeat }) => (
            <div key={source.id} className={`${open === source.id ? 'mt-4 block' : 'hidden'} lg:mt-0 ${repeat ? '' : 'lg:block'}`}>
              <MarginNote
                number={number}
                title={`${t('Section {n}', { n: source.n })}. ${source.heading}`}
                act={source.act_name}
                text={passage}
                active={open === source.id}
                full={source}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

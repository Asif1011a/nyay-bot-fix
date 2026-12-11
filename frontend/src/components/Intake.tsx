import { useState, type FormEvent } from 'react';
import type { Question } from '../lib/api';
import { t } from '../lib/i18n';
import { input, primary, quiet } from './ui/controls';
import { Mic } from './Mic';

export type Facts = Record<string, string>;

type Props = {
  questions: readonly Question[];
  facts: Facts;
  onAnswer: (label: string, value: string) => void;
  /** Label of the fact being changed, if any. */
  editing: string | null;
  onSkip?: () => void;
};

export function IntakeForm({ questions, facts, onAnswer, editing, onSkip }: Props) {
  const current = questions.find((q) => q.label === editing) ?? questions.find((q) => !facts[q.label]);
  if (!current) return null;
  return <Step key={current.label} {...{ current, questions, facts, onAnswer, onSkip }} />;
}

function Step({ current, questions, facts, onAnswer, onSkip }: Omit<Props, 'editing'> & { current: Question }) {
  const [own, setOwn] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (own.trim()) onAnswer(current.label, own.trim());
  };
  return (
    <div className="rise mt-8 max-w-[44rem]">
      <fieldset>
        <legend className="w-full">
          <span className="text-[0.9375rem] text-soft">
            {t('Question {n} of {total}', { n: questions.indexOf(current) + 1, total: questions.length })}
          </span>
          <span className="title mt-1 block text-2xl">{current.question}</span>
        </legend>
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {current.options.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={facts[current.label] === option}
              onClick={() => onAnswer(current.label, option)}
              className="min-h-14 rounded-md border-[1.5px] border-control bg-surface px-5 py-3 text-left font-medium transition-colors hover:border-action hover:bg-sunk aria-pressed:border-action aria-pressed:bg-sunk"
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>
      <form onSubmit={submit} className="mt-2.5 flex items-start gap-2.5">
        <input
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          maxLength={300}
          aria-label={t('Your own answer')}
          placeholder={t('Or type your own answer')}
          className={`${input} h-14`}
        />
        <Mic onText={(said) => setOwn((o) => `${o} ${said}`.trim())} />
        {own.trim() && (
          <button type="submit" className={`${primary} h-14 shrink-0`}>
            {t('Next')}
          </button>
        )}
      </form>
      {onSkip && (
        <button type="button" onClick={onSkip} className={`${quiet} mt-3`}>
          {t('Skip and answer now')}
        </button>
      )}
    </div>
  );
}

export function FactList({ questions, facts, onEdit }: { questions: readonly Question[]; facts: Facts; onEdit?: (label: string) => void }) {
  const answered = questions.filter((q) => facts[q.label]);
  if (!answered.length) return null;
  return (
    <dl className="mt-8 grid max-w-[44rem] grid-cols-2 gap-x-8 gap-y-4 border-y border-line py-5 sm:grid-cols-4">
      {answered.map((q) => (
        <div key={q.label}>
          <dt className="text-sm text-soft">{q.label}</dt>
          <dd className="mt-0.5 leading-snug font-semibold wrap-anywhere">{facts[q.label]}</dd>
          {onEdit && (
            <dd>
              <button
                type="button"
                onClick={() => onEdit(q.label)}
                className="py-1.5 text-sm text-soft underline decoration-control underline-offset-4 hover:text-ink"
              >
                {t('Change')}<span className="sr-only"> {q.label}</span>
              </button>
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

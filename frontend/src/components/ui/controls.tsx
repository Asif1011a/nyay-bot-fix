import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';

export const primary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-action px-5 py-2 font-semibold text-on-action transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:bg-sunk disabled:text-soft';
export const secondary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-md border-[1.5px] border-control px-5 py-2 font-semibold transition-colors hover:border-action hover:text-accent disabled:cursor-not-allowed disabled:text-soft';
export const quiet = 'inline-flex min-h-11 items-center gap-1.5 font-medium text-accent underline decoration-accent/35 underline-offset-4 hover:decoration-current';
export const input = 'w-full min-w-0 rounded-md border-[1.5px] border-control bg-surface px-4 text-ink placeholder:text-soft';
/** A row in a list of links. */
export const row = 'transition-colors hover:text-accent';

/** A row of options where one is always picked. */
export function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: readonly (readonly [V, string])[]; onChange: (v: V) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className="min-h-11 rounded-md border-[1.5px] border-control bg-surface px-4 py-2 text-left font-medium transition-colors hover:border-action aria-pressed:border-action aria-pressed:bg-action aria-pressed:text-on-action"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Tick({ checked, onChange, label }: { checked: boolean; onChange: () => void; label?: string }) {
  return (
    <span className="relative grid size-7 place-items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className="peer size-6 cursor-pointer appearance-none rounded-[7px] border-[1.5px] border-control bg-surface transition-colors checked:border-action checked:bg-action hover:border-action"
      />
      <Check size={16} strokeWidth={3} aria-hidden="true" className="pointer-events-none absolute hidden text-on-action peer-checked:block" />
    </span>
  );
}

export function Note({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'danger' }) {
  return <div className={`rounded-md px-5 py-4 ${tone === 'danger' ? 'bg-danger-tint' : 'bg-sunk'}`}>{children}</div>;
}

export function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-md text-soft hover:bg-sunk hover:text-ink">
      <X size={17} aria-hidden="true" />
    </button>
  );
}

/** A phone number that dials when tapped. */
export const Tel = ({ n }: { n: string }) => (
  <a href={`tel:${n}`} className="font-semibold whitespace-nowrap underline decoration-current/35 underline-offset-4 hover:decoration-current">
    {n}
  </a>
);

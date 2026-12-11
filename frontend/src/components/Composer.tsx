import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { t } from '../lib/i18n';
import { Mic } from './Mic';

type Props = { onSubmit: (text: string) => void; placeholder: string; label: string; size?: 'large' | 'small'; autoFocus?: boolean };

export function Composer({ onSubmit, placeholder, label, size = 'small', autoFocus }: Props) {
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const large = size === 'large';

  const send = () => {
    const value = text.trim();
    if (!value) return box.current?.focus();
    setText('');
    onSubmit(value);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // isComposing: do not send while an Indian-language keyboard is mid-word.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };
  // Spoken words join what is already typed, and wait for the person to check them.
  const onSpoken = (said: string) => {
    setText((now) => `${now} ${said}`.trim().slice(0, 4000));
    box.current?.focus();
  };

  return (
    <form
      onSubmit={submit}
      className={`rounded-lg border-[1.5px] border-control bg-surface p-2 text-ink focus-within:border-accent focus-within:outline-3 focus-within:outline-mark ${large ? '' : 'sm:flex sm:items-end sm:gap-1'}`}
    >
      <label htmlFor={id} className="sr-only">{label}</label>
      <textarea
        ref={box}
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoFocus={autoFocus}
        maxLength={4000}
        rows={1}
        className={`field-sizing-content max-h-60 w-full min-w-0 resize-none bg-transparent px-3 outline-none placeholder:text-soft ${large ? 'min-h-24 py-2.5 text-xl' : 'min-h-12 py-2.5'}`}
      />
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        <Mic onText={onSpoken} />
        <button
          type="submit"
          className="inline-flex h-12 shrink-0 items-center gap-2 rounded-md bg-action px-5 font-semibold text-on-action transition-colors hover:bg-action-hover"
        >
          {t('Ask')}
          <ArrowRight size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

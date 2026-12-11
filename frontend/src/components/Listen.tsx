import { useEffect, useMemo, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { t } from '../lib/i18n';
import { sentences, speechLang } from '../lib/speech';
import { quiet } from './ui/controls';

const speech = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** Reads text aloud with the device's own voice. Hidden when the device has no voice for the language. */
export function Listen({ text }: { text: string }) {
  const [voices, setVoices] = useState(() => speech?.getVoices() ?? []);
  const [on, setOn] = useState(false);
  const wanted = useMemo(() => speechLang(text), [text]);
  const voice = voices.find((v) => v.lang.replace('_', '-') === `${wanted}-IN`) ?? voices.find((v) => v.lang.startsWith(wanted));

  useEffect(() => {
    if (!speech) return;
    // Chrome loads its voices a moment after the page.
    const refresh = () => setVoices(speech.getVoices());
    speech.addEventListener?.('voiceschanged', refresh);
    return () => speech.removeEventListener?.('voiceschanged', refresh);
  }, []);
  useEffect(() => () => speech?.cancel(), [text]);
  if (!speech || !voice) return null;

  const play = () => {
    speech.cancel();
    if (on) return setOn(false);
    // One sentence at a time: Chrome goes silent partway through long text.
    const parts = sentences(text).map((part) => Object.assign(new SpeechSynthesisUtterance(part), { voice, lang: voice.lang, rate: 0.95 }));
    parts.at(-1)!.onend = () => setOn(false);
    for (const part of parts) {
      part.onerror = () => setOn(false);
      speech.speak(part);
    }
    setOn(true);
  };
  return (
    <button type="button" onClick={play} className={quiet}>
      {on ? <Square size={15} fill="currentColor" aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
      {on ? t('Stop reading') : t('Listen to this')}
    </button>
  );
}

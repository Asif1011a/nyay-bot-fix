import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Mic as MicIcon, Square } from 'lucide-react';
import { ApiError, hear } from '../lib/api';
import { t } from '../lib/i18n';

const MAX_SECONDS = 90;
const BARS = 5;
const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

type Phase = 'idle' | 'starting' | 'recording' | 'reading';

/** Speak instead of typing. The words come back as text to check before anything is sent. */
export function Mic({ onText, className = '' }: { onText: (text: string) => void; className?: string }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const bars = useRef<HTMLSpanElement>(null);
  const session = useRef<{ stop: () => void; cancel: () => void } | null>(null);
  const latest = useRef(onText);
  latest.current = onText;
  useEffect(() => () => session.current?.cancel(), []);
  if (!supported) return null;

  async function start() {
    setError('');
    setSeconds(0);
    setPhase('starting');
    let cancelled = false;
    const ending = new AbortController();
    session.current = { stop: () => undefined, cancel: () => ((cancelled = true), ending.abort()) };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    } catch (e) {
      if (cancelled) return;
      setPhase('idle');
      setError(
        (e as Error).name === 'NotFoundError'
          ? t('No microphone was found on this device.')
          : t('Clearstand cannot use the microphone. Allow it in your browser settings, or type instead.'),
      );
      return;
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (cancelled) return release();

    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported(x));
    const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);

    // Moving bars show that the microphone really hears something.
    const context = new AudioContext();
    void context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 64;
    context.createMediaStreamSource(stream).connect(analyser);
    const levels = new Uint8Array(analyser.frequencyBinCount);
    let loudest = 0;
    let looks = 0; // how often the level was really measured: some phones pause the meter but still record
    let frame = 0;
    const draw = () => {
      analyser.getByteFrequencyData(levels);
      loudest = Math.max(loudest, ...levels);
      if (context.state === 'running') looks++;
      [...(bars.current?.children ?? [])].forEach((bar, i) => ((bar as HTMLElement).style.transform = `scaleY(${0.15 + (levels[2 + i * 2] / 255) * 0.85})`));
      frame = requestAnimationFrame(draw);
    };
    draw();
    const began = Date.now();
    const clock = setInterval(() => {
      const passed = Math.floor((Date.now() - began) / 1000);
      setSeconds(passed);
      if (passed >= MAX_SECONDS && recorder.state === 'recording') recorder.stop();
    }, 250);
    const tidyUp = () => {
      clearInterval(clock);
      cancelAnimationFrame(frame);
      void context.close();
      release();
    };

    recorder.onstop = async () => {
      tidyUp();
      if (cancelled) return;
      if ((looks > 20 && loudest < 40) || Date.now() - began < 500) {
        setPhase('idle');
        setError(t('We could not hear anything. Move closer and try again.'));
        return;
      }
      setPhase('reading');
      try {
        const text = await hear(new Blob(parts, { type: recorder.mimeType }), ending.signal);
        if (!cancelled) latest.current(text);
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError ? e.message : t('That did not work. Please try again.'));
      }
      if (!cancelled) setPhase('idle');
    };
    session.current = {
      stop: () => recorder.state === 'recording' && recorder.stop(),
      cancel: () => {
        cancelled = true;
        ending.abort();
        if (recorder.state === 'recording') recorder.stop();
      },
    };
    recorder.start();
    setPhase('recording');
  }

  const recording = phase === 'recording';
  const waiting = phase === 'starting' || phase === 'reading';
  return (
    <span className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        disabled={waiting}
        onClick={() => (recording ? session.current?.stop() : void start())}
        aria-label={recording ? t('Stop and use what I said') : t('Speak instead of typing')}
        title={recording ? undefined : t('Speak instead of typing')}
        className={`inline-flex h-12 min-w-12 items-center justify-center gap-2.5 rounded-md font-semibold transition-colors ${
          recording ? 'bg-danger px-4 text-surface' : 'text-accent hover:bg-sunk disabled:cursor-wait'
        }`}
      >
        {recording ? (
          <>
            <span ref={bars} aria-hidden="true" className="flex h-6 items-center gap-[3px]">
              {Array.from({ length: BARS }, (_, i) => <span key={i} className="h-full w-[3px] origin-center scale-y-[0.15] rounded-full bg-current" />)}
            </span>
            <span className="tabular-nums" aria-hidden="true">{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</span>
            <Square size={14} fill="currentColor" aria-hidden="true" />
          </>
        ) : waiting ? (
          <LoaderCircle size={21} aria-hidden="true" className="animate-spin" />
        ) : (
          <MicIcon size={21} strokeWidth={2} aria-hidden="true" />
        )}
      </button>
      <span role="status" className="sr-only">{recording ? t('Listening') : phase === 'reading' ? t('Writing down what you said') : ''}</span>
      {error && (
        <span role="alert" className="absolute top-full right-0 z-20 mt-2 w-64 rounded-md bg-night px-4 py-3 text-left text-[0.9688rem] leading-snug text-white">
          {error}
        </span>
      )}
    </span>
  );
}

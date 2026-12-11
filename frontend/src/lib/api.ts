import { toBlank, type Block, type Language } from './documents';
import { currentLang, t, written } from './i18n';

const BASE = import.meta.env.VITE_API_URL ?? '';

export type Question = { label: string; question: string; options: readonly string[] };
export type Urgency = 'none' | 'danger' | 'domestic_violence' | 'cyber_fraud' | 'child';
export type Intake = { in_scope: boolean; urgency: Urgency; questions: Question[] };
export type Fact = { label: string; value: string };
export type Turn = { role: 'user' | 'assistant'; content: string };
export type Section = {
  act: string;
  act_name: string;
  act_short: string;
  n: string;
  heading: string;
  chapter: string;
  paras: string[];
  note: string | null;
  replaces: string[];
};
/** A section given to the AI for one answer. `focus` is the paragraph closest to the question. */
export type Source = Section & { id: string; focus: number };
export type Conversion = {
  old_act: string;
  old_n: string;
  new_name: string;
  new_short: string;
  dropped: boolean;
  note: string | null;
  targets: { ref: string; n: string; act: string; heading: string }[];
};
export type AskEvent =
  | { type: 'sources'; sources: Source[]; converted: Conversion[]; english?: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; cut_short: boolean; unchecked: string[] }
  | { type: 'error'; code: string; message: string; retry_after: number | null };

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

const post = (path: string, body: unknown, signal: AbortSignal) =>
  request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });

async function request(path: string, init: RequestInit & { signal: AbortSignal }) {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch (e) {
    if (init.signal.aborted) throw e;
    throw new ApiError('offline', t('We could not reach Clearstand. Check your internet connection and try again.'));
  }
  if (!response.ok) {
    const error = await response.json().then((b) => b.error, () => null);
    throw new ApiError(
      error?.code ?? 'unavailable',
      t(error?.message ?? 'Clearstand cannot answer right now. Please try again in a few minutes.'),
      error?.retry_after ?? null,
    );
  }
  return response;
}

/** In English the reply follows the language of the question. A chosen Indian language always wins. */
const replyIn = () => (currentLang() === 'en' ? 'auto' : written());

export async function fetchIntake(question: string, signal: AbortSignal): Promise<Intake> {
  return (await post('/api/intake', { question, language: replyIn() }, signal)).json();
}

export type Act = {
  id: string;
  name: string;
  short: string;
  about: string;
  number: string;
  complete: boolean;
  source: { name: string; url: string };
  checked: string;
  count: number;
};
export type ActDetail = Act & { sections: { n: string; heading: string; chapter: string }[] };
export type SectionDetail = Section & Pick<Act, 'source' | 'checked'> & { previous: string | null; next: string | null };
export type SearchResult = {
  converted: Conversion[];
  sections: { act: string; act_name: string; act_short: string; n: string; heading: string; start: string }[];
};

export const fetchLaw = async <T>(path: string, signal: AbortSignal): Promise<T> => (await request(`/api/law${path}`, { signal })).json();

export const searchLaw = async (query: string, signal: AbortSignal): Promise<SearchResult> =>
  (await post('/api/law/search', { query }, signal)).json();

export const tidyText = async (text: string, language: Language, signal: AbortSignal): Promise<string> =>
  (await (await post('/api/tidy', { text, language }, signal)).json()).text;

export const readPhoto = async (image: string, signal: AbortSignal): Promise<string> => (await (await post('/api/read', { image }, signal)).json()).text;

/** Turns a recording into text, in the language of the page. */
export const hear = async (audio: Blob, signal: AbortSignal): Promise<string> =>
  (await (await request(`/api/hear?language=${written()}`, { method: 'POST', headers: { 'Content-Type': audio.type }, body: audio, signal })).json()).text;

export type Quoted = { meaning: string; quote: string };
export type Explanation = {
  is_document: boolean;
  title: string;
  summary: string;
  sender: string;
  nature: 'court' | 'police' | 'other';
  points: Quoted[];
  dates: (Quoted & { date: string })[];
  warnings: Quoted[];
  steps: string[];
  converted: Conversion[];
  sections: SearchResult['sections'];
  cut_short: boolean;
};
export const explainText = async (text: string, language: Language, signal: AbortSignal): Promise<Explanation> =>
  (await post('/api/explain', { text, language }, signal)).json();

/** Makes the file and hands it to the browser to save. */
export async function download(format: 'pdf' | 'docx', title: string, language: Language, blocks: Block[]) {
  const clean = blocks.map((b) => ({ kind: b.kind, text: toBlank(b.text).replace(/[\x00-\x09\x0b-\x1f\x7f]+/g, ' ').trim(), mark: b.mark ?? '' })).filter((b) => b.text);
  const response = await post('/api/export', { format, language, title: title.slice(0, 120), blocks: clean }, new AbortController().signal);
  saveFile(await response.blob(), `${title}.${format}`);
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Split a byte stream into events. Network chunks can end anywhere, even in
 *  the middle of a Hindi or Tamil letter, so bytes and lines are both buffered. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AskEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop()!;
      for (const part of parts) if (part.startsWith('data: ')) yield JSON.parse(part.slice(6));
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Streams the law found for the question, then the answer text. Throws ApiError if the answer fails or stops early. */
export async function streamAnswer(
  request: { question: string; facts: Fact[]; history: Turn[] },
  on: { sources: (sources: Source[], converted: Conversion[], english?: string) => void; text: (chunk: string) => void },
  signal: AbortSignal,
): Promise<{ cutShort: boolean; unchecked: string[] }> {
  const response = await post('/api/ask', { ...request, language: replyIn() }, signal);
  for await (const event of readEvents(response.body!)) {
    if (event.type === 'delta') on.text(event.text);
    else if (event.type === 'sources') on.sources(event.sources, event.converted, event.english);
    else if (event.type === 'error') throw new ApiError(event.code, t(event.message), event.retry_after);
    else return { cutShort: event.cut_short, unchecked: event.unchecked };
  }
  throw new ApiError('offline', t('The connection dropped before the answer was complete. Please try again.'));
}

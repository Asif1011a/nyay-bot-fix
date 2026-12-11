import type { Section } from './api';

const STOP = new Set(
  'the and for are but not you your can may any all has have had was were will shall such that this with from they them their then than into been being which who whom whose what when where under upon other there here also only more must should would could does did its his her him one out per section act law'.split(' '),
);
const NUMBERS: Record<string, string> = {
  1: 'one', 2: 'two', 3: 'three', 5: 'five', 7: 'seven', 10: 'ten', 12: 'twelve', 15: 'fifteen', 20: 'twenty', 24: 'twenty', 30: 'thirty', 45: 'forty', 48: 'forty', 60: 'sixty', 90: 'ninety',
};
const stem = (w: string) => w.replace(/(ies|ing|ed|es|s)$/, '').replace(/e$/, '');
const words = (t: string) =>
  new Set(
    (t.toLowerCase().match(/[a-z]+|\d+/g) ?? [])
      .map((w) => NUMBERS[w] ?? w)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map(stem),
  );
const shared = (a: Set<string>, b: Set<string>) => [...a].reduce((n, w) => n + (b.has(w) ? Math.min(w.length, 8) : 0), 0);

export type Passage = [before: string, marked: string, after: string];
const MAX = 420;

/** The part of a section that supports one paragraph of an answer. It only ever
 *  cuts the stored text, so what is shown stays word for word. */
export function pickPassage(answer: string, section: Pick<Section, 'paras'> & { focus?: number }): Passage {
  const want = words(answer);
  // Long text shares more words by chance, so it has to share more to win.
  const score = (t: string) => {
    const have = words(t);
    return shared(want, have) / Math.sqrt(1 + have.size / 12);
  };
  const scored = section.paras.map(score);
  const best = scored.indexOf(Math.max(...scored));
  // An answer in Hindi or Tamil shares no words with the Act, so the server's choice is used.
  const sure = scored[best] >= 6;
  const para = section.paras[sure ? best : (section.focus ?? 0)] ?? '';
  if (!sure) return trim(para, 0, 0);

  const clauses = [...para.matchAll(/.+?(?:[,;:—]\s*|\.\s+|$)/g)].map((m) => ({ at: m.index, text: m[0] }));
  const long = clauses.filter((c) => c.text.trim().split(/\s+/).length > 3); // a word or two explains nothing
  if (!long.length) return trim(para, 0, 0);
  const top = long.reduce((a, b) => (score(b.text) > score(a.text) ? b : a));
  const lead = top.text.length - top.text.replace(/^\s*(\(\w{1,4}\)\s*)*/, '').length;
  const body = top.text.slice(lead).replace(/[\s,;:—.]+$/, '');
  return trim(para, top.at + lead, top.at + lead + body.length);
}

function trim(para: string, start: number, end: number): Passage {
  let from = 0;
  let to = para.length;
  if (para.length > MAX + 100) {
    from = Math.max(0, Math.min(start - 120, para.length - MAX));
    to = Math.min(para.length, Math.max(end, from + MAX));
    if (from) from = para.indexOf(' ', from) + 1;
    if (from > start) from = start;
    if (to < para.length) to = Math.max(end, para.lastIndexOf(' ', to));
  }
  return [(from ? '… ' : '') + para.slice(from, start), para.slice(start, end), para.slice(end, to) + (to < para.length ? ' …' : '')];
}

/** How far to indent each paragraph: (1) then (a) then (i) then (A). */
export function indents(paras: string[]): number[] {
  let letter = '';
  return paras.map((p) => {
    const mark = p.match(/^\((\w{1,4})\)/)?.[1];
    if (!mark || /^\d/.test(mark)) {
      letter = '';
      return 0;
    }
    if (/^[A-Z]/.test(mark)) return 3;
    // (i) is a letter straight after (h), and a Roman number anywhere else.
    const next = letter ? String.fromCharCode(letter.charCodeAt(0) + 1) : 'a';
    if (mark === next || !/^[ivx]+$/.test(mark)) {
      letter = mark[0];
      return 1;
    }
    return 2;
  });
}

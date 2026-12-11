import { afterEach, describe, expect, it, vi } from 'vitest';
import { inEnglish, numberSources, parseAnswer } from './answer';
import { readEvents, streamAnswer, type AskEvent } from './api';
import { indents, pickPassage } from './law';

const encode = (events: AskEvent[]) => new TextEncoder().encode(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));

function streamOf(bytes: Uint8Array, size: number) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size));
      c.close();
    },
  });
}

const DONE: AskEvent = { type: 'done', cut_short: false, unchecked: [] };
const req = { question: 'q', facts: [], history: [] };
const ignore = { sources: () => {}, text: () => {} };
const signal = () => new AbortController().signal;

describe('readEvents', () => {
  it.each([1, 2, 5, 1000])('keeps Hindi and Tamil whole when the network splits every %i bytes', async (size) => {
    const sent: AskEvent[] = [{ type: 'delta', text: 'जमा राशि' }, { type: 'delta', text: 'சட்டம்\n\n## ok' }, DONE];
    const got = [];
    for await (const e of readEvents(streamOf(encode(sent), size))) got.push(e);
    expect(got).toEqual(sent);
  });
});

describe('streamAnswer', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (events: AskEvent[]) => vi.stubGlobal('fetch', async () => new Response(streamOf(encode(events), 7)));

  it('passes on the law first, then the text', async () => {
    reply([{ type: 'sources', sources: [], converted: [] }, { type: 'delta', text: 'a' }, { type: 'delta', text: 'b' }, DONE]);
    const got: unknown[] = [];
    const on = { sources: (s: unknown) => got.push(s), text: (t: string) => got.push(t) };
    expect(await streamAnswer(req, on, signal())).toEqual({ cutShort: false, unchecked: [] });
    expect(got).toEqual([[], 'a', 'b']);
  });

  it('treats a dropped connection as a failure, not a finished answer', async () => {
    reply([{ type: 'delta', text: 'half an ans' }]);
    await expect(streamAnswer(req, ignore, signal())).rejects.toMatchObject({ code: 'offline' });
  });

  it('passes on the wait time when busy', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: { code: 'busy', message: 'Busy', retry_after: 8 } }, { status: 429 }));
    await expect(streamAnswer(req, ignore, signal())).rejects.toMatchObject({ code: 'busy', retryAfter: 8 });
  });

  it('copes with an error page that is not JSON', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>502</html>', { status: 502 }));
    await expect(streamAnswer(req, ignore, signal())).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('parseAnswer', () => {
  it('hides a note that there is no tag', () => {
    expect(parseAnswer('Check your state law. [no tag]')).toEqual([{ type: 'paragraph', text: 'Check your state law.', cites: [] }]);
  });

  const p = (text: string, ...cites: string[]) => ({ type: 'paragraph', text, cites });

  it('reads the answer format and takes the source tags out of the words', () => {
    expect(
      parseAnswer('You can **claim** [S1].\n\nBecause\nof this. [S2][S1]\n\n## What to do now\n1. Write [S3, S1]\n\nFirst.\n\n2. File【S2】\n- Keep copies'),
    ).toEqual([
      p('You can claim.', 'S1'),
      p('Because of this.', 'S2', 'S1'),
      { type: 'heading', text: 'What to do now' },
      { type: 'list', ordered: true, start: 1, items: [{ text: 'Write', cites: ['S3', 'S1'] }] },
      p('First.'),
      { type: 'list', ordered: true, start: 2, items: [{ text: 'File', cites: ['S2'] }] },
      { type: 'list', ordered: false, start: 1, items: [{ text: 'Keep copies', cites: [] }] },
    ]);
  });

  it.each(['Yes. [', 'Yes. [S', 'Yes. [S1', 'Yes. [S1, ', 'Yes.\n\n##', 'Yes.\n\n['])('hides what is still arriving: %j', (text) => {
    expect(parseAnswer(text)).toEqual([p('Yes.')]);
  });

  it('gives a tag on its own line to the text above it', () => {
    expect(parseAnswer('Yes.\n\n[S2]')).toEqual([p('Yes.', 'S2')]);
    expect(parseAnswer('- a\n[S2]')).toEqual([{ type: 'list', ordered: false, start: 1, items: [{ text: 'a', cites: ['S2'] }] }]);
  });

  it('leaves HTML as plain text', () => {
    expect(parseAnswer('<img src=x onerror=alert(1)>')[0]).toEqual(p('<img src=x onerror=alert(1)>'));
  });

  it('numbers sources in reading order and ignores made-up tags', () => {
    const blocks = parseAnswer('a [S3]\n\n- b [S9][S1]\n- c [S3]');
    expect([...numberSources(blocks, ['S1', 'S2', 'S3'])]).toEqual([['S3', 1], ['S1', 2]]);
  });
});

describe('inEnglish', () => {
  const draft = 'Pay is due.\n\n## What to do now\n1. Write [S1]\n2. Claim';
  it('pairs each part of a translation with the words it came from', () => {
    const blocks = parseAnswer('वेतन देना है।\n\n## अब क्या करें\n1. लिखें [S1]\n2. दावा करें');
    expect([...inEnglish(blocks, draft).values()]).toEqual(['Pay is due.', 'Write', 'Claim']);
  });
  it('gives nothing when the parts do not line up', () => {
    expect(inEnglish(parseAnswer('वेतन देना है।'), draft).size).toBe(0);
    expect(inEnglish(parseAnswer('Pay is due.')).size).toBe(0);
  });
});

describe('the law beside an answer', () => {
  const wages = {
    paras: [
      '(1) The employer shall pay wages to the employees, engaged on (i) daily basis, at the end of the shift;',
      '(2) Where an employee has been (i) removed or dismissed from service; or (ii) retrenched or has resigned from service, or became unemployed due to closure of the establishment, the wages payable to him shall be paid within two working days of his removal, dismissal, retrenchment or, as the case may be, his resignation.',
    ],
  };

  it('highlights the words that support the answer', () => {
    const [before, marked, after] = pickPassage('If you resigned, your wages are due within 2 working days.', wages);
    expect(before + marked + after).toBe(wages.paras[1]);
    expect(marked).toContain('within two working days');
  });

  it('does not highlight a lone word', () => {
    const [, marked] = pickPassage('This covers dismissal and removal too.', wages);
    expect(marked.split(' ').length).toBeGreaterThan(3);
  });

  it('only ever shows words from the Act', () => {
    const long = { paras: [`${'the court may consider any matter. '.repeat(40)}a refund of the price paid by the complainant, ${'and other relief as it thinks fit. '.repeat(40)}`.trim()] };
    const [before, marked, after] = pickPassage('You can get a refund of the price you paid.', long);
    expect(marked).toBe('a refund of the price paid by the complainant');
    expect(long.paras[0]).toContain((before + marked + after).replace(/^… | …$/g, ''));
    expect((before + marked + after).length).toBeLessThan(520);
  });

  it('uses the server’s choice for other languages, with nothing highlighted', () => {
    expect(pickPassage('आपको दो दिन में वेतन मिलना चाहिए।', { ...wages, focus: 1 })).toEqual(['', '', wages.paras[1]]);
  });

  it('indents like the Act', () => {
    expect(indents(['(1) x', '(a) x', '(i) x', '(ii) x', '(A) x', '(b) x', 'Explanation.', '(h) x', '(i) x', '(j) x'])).toEqual([0, 1, 2, 2, 3, 1, 0, 1, 1, 1]);
  });
});

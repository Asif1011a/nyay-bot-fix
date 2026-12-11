/** One paragraph or list item, and the ids of the sources it relies on, such as "S1". */
export type Piece = { text: string; cites: string[] };
export type Block =
  | { type: 'heading'; text: string }
  | ({ type: 'paragraph' } & Piece)
  | { type: 'list'; ordered: boolean; start: number; items: Piece[] };

const TAG = /\s*[[【]\s*(S\d+(?:\s*[,;]?\s*S\d+)*)\s*[\]】]/g;
// A tag that is still arriving, such as "[S".
const PARTIAL = /\s*[[【]S?[\dS,;\s]*$/;

// The AI sometimes writes that there is no tag, instead of leaving it out.
const EMPTY = /\s*[[【]\s*(?:no tags?|none|S)\s*[\]】]/gi;

/** Separate the source tags from the words. */
function piece(raw: string): Piece {
  const cites = [...raw.matchAll(TAG)].flatMap((m) => m[1].match(/S\d+/g)!);
  const text = raw.replace(TAG, '').replace(EMPTY, '').replace(PARTIAL, '').replace(/\*\*|__/g, '').trim();
  return { text, cites: [...new Set(cites)] };
}

const join = (a: Piece, b: Piece): Piece => ({
  text: [a.text, b.text].filter(Boolean).join(' '),
  cites: [...new Set([...a.cites, ...b.cites])],
});

/** The answer is plain text with "## " headings and simple lists. Anything else
 *  is shown as a paragraph, and nothing is ever treated as HTML. */
export function parseAnswer(text: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // can the next plain line continue the last paragraph?
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) {
      open = false;
      continue;
    }
    const heading = line.match(/^#{1,4}\s+(.+)/);
    const item = line.match(/^(?:(\d+)[.)]|[-*•])\s+(.+)/);
    const last = blocks.at(-1);
    if (heading) {
      blocks.push({ type: 'heading', text: piece(heading[1]).text });
      open = false;
    } else if (item) {
      const ordered = item[1] !== undefined;
      if (last?.type === 'list' && last.ordered === ordered) last.items.push(piece(item[2]));
      else blocks.push({ type: 'list', ordered, start: ordered ? Number(item[1]) : 1, items: [piece(item[2])] });
      open = false;
    } else if (/^#{1,4}$/.test(line)) {
      // A heading that is still arriving.
    } else {
      const next = piece(line);
      if (last?.type === 'paragraph' && (open || !next.text)) Object.assign(last, join(last, next));
      else if (last?.type === 'list' && !next.text) last.items.push(join(last.items.pop()!, next)); // a tag on its own line
      else if (next.text) {
        blocks.push({ type: 'paragraph', ...next });
        open = true;
      }
    }
  }
  return blocks;
}

const pieces = (blocks: Block[]): Piece[] => blocks.flatMap((b) => (b.type === 'list' ? b.items : b.type === 'paragraph' ? [b] : []));

/** The English words behind each part of a translated answer. The Acts are in English, so
 *  this is what finds the passage to show beside it. Empty if the two do not line up. */
export function inEnglish(blocks: Block[], draft?: string): Map<Piece, string> {
  const shown = pieces(blocks);
  const english = draft ? pieces(parseAnswer(draft)) : [];
  return new Map(shown.length === english.length ? shown.map((p, i) => [p, english[i].text]) : []);
}

/** The sources an answer really uses, numbered 1, 2, 3 in reading order.
 *  Tags that match no source are ignored. */
export function numberSources(blocks: Block[], known: string[]): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const id of pieces(blocks).flatMap((p) => p.cites)) {
    if (known.includes(id) && !numbers.has(id)) numbers.set(id, numbers.size + 1);
  }
  return numbers;
}

import { parseAnswer } from './answer';
import type { Source } from './api';
import { daysLeft, longDate, today } from './dates';
import { TEMPLATES, type Block, type Kind } from './documents';
import { t } from './i18n';
import { newId, type CaseFile, type Draft } from './store';

/** What usually helps, by the Act an answer relied on. */
export const STARTERS: { acts: string[]; evidence: string[]; suggested: Kind[]; rules: string[] }[] = [
  { acts: ['ni'], evidence: ['The bounced cheque', 'The bank’s return memo', 'Proof of the loan or sale', 'Postal receipt for the notice'], suggested: ['cheque'], rules: ['cheque-notice', 'cheque-pay', 'cheque-court'] },
  { acts: ['cpa'], evidence: ['Bill or order confirmation', 'Photos or video of the fault', 'Messages with the seller', 'Warranty card'], suggested: ['notice', 'consumer'], rules: ['consumer'] },
  { acts: ['wages'], evidence: ['Payslips', 'Offer or appointment letter', 'Bank statements', 'Messages about your pay'], suggested: ['notice'], rules: ['wages'] },
  { acts: ['tpa'], evidence: ['Rent agreement', 'Proof of the deposit and rent paid', 'Photos from when you moved in and out', 'Messages with the landlord'], suggested: ['notice'], rules: [] },
  { acts: ['rti'], evidence: ['Copy of the application', 'Fee receipt', 'Postal or online receipt', 'Any reply'], suggested: ['rti'], rules: ['rti-reply', 'rti-appeal', 'rti-second'] },
  { acts: ['dv'], evidence: ['Medical papers', 'Photos of injuries or damage', 'Messages or call records', 'Names of people who know'], suggested: ['police'], rules: [] },
  { acts: ['it'], evidence: ['Screenshots with date and time', 'Transaction numbers', 'Bank statement', 'Phone numbers, links and accounts used'], suggested: ['police'], rules: ['fir-sign'] },
  { acts: ['bns', 'bnss', 'bsa'], evidence: ['Photos, video or messages', 'Medical papers, if anyone was hurt', 'Names and numbers of witnesses', 'Your copy of the complaint'], suggested: ['police'], rules: ['fir-sign'] },
];
const starter = (law: { act: string }[]) => law.map((l) => STARTERS.find((s) => s.acts.includes(l.act))).find(Boolean);

/** The time limits most likely to matter come first in the list. */
export const likelyRules = (file: CaseFile) => starter(file.law)?.rules ?? [];

export function shortTitle(question: string): string {
  const first = question.trim().split(/(?<=[.?!।])\s|\n/)[0].replace(/[.।]$/, '');
  return first.length <= 64 ? first : `${first.slice(0, 64).replace(/\s+\S*$/, '')}…`;
}

/** Turns a finished answer into a case. The steps under its last heading become the steps of the case. */
export function caseFromAnswer(question: string, facts: CaseFile['facts'], answer: string, sources: Source[], unchecked: string[] = []): Partial<CaseFile> & { title: string } {
  const blocks = parseAnswer(answer);
  const lastPart = blocks.slice(blocks.map((b) => b.type).lastIndexOf('heading') + 1);
  const steps = lastPart.flatMap((b) => (b.type === 'list' && b.ordered ? b.items : [])).map((i) => {
    // The warning on the answer has to follow the step it belongs to.
    const doubt = unchecked.filter((n) => i.text.split(/[^0-9A-Za-z]+/).includes(n)).join(', ');
    return { id: newId(), text: i.text, done: false, ...(doubt && { detail: t('We could not match section {n} to the law. Check it first.', { n: doubt }) }) };
  });
  const cited = new Set(blocks.flatMap((b) => (b.type === 'list' ? b.items.flatMap((i) => i.cites) : b.type === 'paragraph' ? b.cites : [])));
  const law = sources.filter((s) => cited.has(s.id)).map(({ act, n, act_name, heading }) => ({ act, n, act_name, heading }));
  const start = starter(law);
  const plain = blocks.map((b) => (b.type === 'list' ? b.items.map((x, i) => `${b.ordered ? `${b.start + i}.` : '•'} ${x.text}`).join('\n') : b.text));
  if (unchecked.length) plain.push(t('We could not match section {n} to the law. Do not rely on it until you have checked it.', { n: unchecked.join(', ') }));
  return {
    title: shortTitle(question),
    question,
    facts,
    answer: plain.join('\n\n'),
    law,
    steps,
    evidence: (start?.evidence ?? []).map((text) => ({ id: newId(), text, have: false })),
    suggested: start?.suggested ?? ['notice'],
  };
}

/** A case on paper, for a lawyer or a legal aid clinic. */
export function caseSummary(c: CaseFile, drafts: Draft[]): Block[] {
  const para = (text: string): Block => ({ kind: 'para', text });
  const list = (items: string[]): Block[] => items.map((text, i) => ({ kind: 'item', mark: `${i + 1}.`, text }));
  const part = (text: string, blocks: Block[]): Block[] => (blocks.length ? [{ kind: 'heading', text }, ...blocks] : []);
  const byDate = <T extends { date: string }>(items: T[]) => [...items].sort((a, b) => a.date.localeCompare(b.date));
  return [
    { kind: 'title', text: c.title },
    para(t('Summary prepared by the client with Clearstand on {date}.', { date: longDate(today()) })),
    ...part(t('What happened'), c.question ? [para(c.question)] : []),
    ...part(t('Facts'), c.facts.map((f) => para(`${t(f.label)}: ${t(f.value)}`))),
    ...part(t('Timeline'), byDate(c.events).map((e) => para(`${longDate(e.date)}: ${e.text}`))),
    ...part(t('Key dates'), byDate(c.dates).map((d) => para(`${longDate(d.date)}: ${t(d.text)}. ${d.why ? `${t(d.why)}. ` : ''}${daysLeft(d.date)}.`))),
    ...part(t('Evidence in hand'), list(c.evidence.filter((e) => e.have).map((e) => t(e.text)))),
    ...part(t('Evidence still to collect'), list(c.evidence.filter((e) => !e.have).map((e) => t(e.text)))),
    ...part(t('Steps taken'), list(c.steps.filter((s) => s.done).map((s) => s.text))),
    ...part(t('Steps left'), list(c.steps.filter((s) => !s.done).map((s) => s.text))),
    ...part(t('Documents drafted'), list(drafts.map((d) => t(TEMPLATES[d.kind].title)))),
    ...part(t('Sections that may apply'), list(c.law.map((l) => `${t(l.act_name)}, ${t('Section {n}', { n: l.n })}: ${l.heading}`))),
    ...part(t('Notes'), c.notes.trim() ? [para(c.notes.trim())] : []),
  ];
}

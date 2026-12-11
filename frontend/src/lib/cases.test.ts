import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Source } from './api';
import { caseFromAnswer, caseSummary, shortTitle } from './cases';
import { addDays, addMonths, calendarFile, daysUntil, isDate, RULES } from './dates';
import { missing, startingValues, TEMPLATES, toBlank, type Kind, type Language, type Values } from './documents';
import { createCase, createDraft, deleteCase, reload, snapshot, updateCase, updateDraft } from './store';

const rule = (id: string, from: string) => RULES.find((r) => r.id === id)!.last(from);
const KINDS = Object.keys(TEMPLATES) as Kind[];
const LANGUAGES: Language[] = ['English', 'Hindi', 'Tamil'];

describe('dates', () => {
  it('counts across months, leap years and the end of a month', () => {
    expect(addDays('2026-12-11', 30)).toBe('2027-01-10');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(daysUntil('2027-01-10', '2026-12-11')).toBe(30);
    expect([isDate('2026-02-30'), isDate('soon'), isDate('2026-02-28')]).toEqual([false, false, true]);
  });

  it('works out the time limits in the Acts', () => {
    expect(rule('cheque-notice', '2026-12-01')).toBe('2026-12-31'); // 30 days
    expect(rule('cheque-pay', '2026-12-10')).toBe('2026-12-25'); // 15 days
    expect(rule('cheque-court', '2026-12-10')).toBe('2027-01-25'); // and one month
    expect(rule('consumer', '2026-11-21')).toBe('2028-11-20'); // two years
    expect(rule('wages', '2026-11-21')).toBe('2029-11-20'); // three years
    expect(rule('rti-second', '2026-12-01')).toBe('2027-03-01'); // 90 days
  });

  it('makes a calendar file', () => {
    const file = calendarFile('Hearing; room 4, floor 2', '2026-12-31');
    expect(file).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101');
    expect(file).toContain('SUMMARY:Hearing\\; room 4\\, floor 2');
  });
});

describe('documents', () => {
  const fill = (kind: Kind, extra: Values = {}): Values => {
    const v: Values = { ...startingValues(kind), ...extra };
    for (const f of TEMPLATES[kind].groups.flatMap((g) => g.fields)) {
      if (!v[f.id]) v[f.id] = f.type === 'date' ? '2026-11-12' : f.type === 'amount' ? '18499' : `Detail ${f.id}`;
    }
    return v;
  };
  const textOf = (kind: Kind, language: Language, v: Values) => TEMPLATES[kind].render(language, v).map((b) => b.text).join('\n');

  // Every combination of choices, in every language.
  const cases = KINDS.flatMap((kind) => {
    const choices = TEMPLATES[kind].groups.flatMap((g) => g.fields).filter((f) => f.type === 'choice');
    return choices.flatMap((f) => f.options!.map(([value]) => [kind, { [f.id]: value }] as const));
  });
  it.each(cases)('%s with %o leaves no gap or broken word once filled in', (kind, extra) => {
    for (const language of LANGUAGES) {
      const v = fill(kind, extra);
      const text = textOf(kind, language, v);
      expect(missing(kind, v)).toEqual([]);
      expect(text).not.toMatch(/undefined|null|NaN|\[object|\u27e6/);
      expect(text).toContain('Detail name');
      if (language === 'Hindi') expect(text).toMatch(/[\u0900-\u097f]{4}/);
      if (language === 'Tamil') expect(text).toMatch(/[\u0b80-\u0bff]{4}/);
    }
  });

  it.each(KINDS)('%s uses everything the user typed', (kind) => {
    // The old app silently dropped names typed into its form.
    for (const language of LANGUAGES) {
      const choices = kind === 'notice' ? [{ matter: 'other' }, { matter: 'salary' }] : kind === 'police' ? [{ level: 'sp' }, { level: 'station' }] : [{}];
      const text = choices.map((c) => textOf(kind, language, fill(kind, c as Values))).join('\n');
      for (const f of TEMPLATES[kind].groups.flatMap((g) => g.fields)) if (f.type !== 'choice' && f.type !== 'date' && f.type !== 'amount') expect(text, `${f.id} ${language}`).toContain(`Detail ${f.id}`);
      if (kind !== 'police' && kind !== 'rti') expect(text).toContain('₹18,499');
    }
  });

  it('marks what is missing and prints it as a blank line', () => {
    const text = textOf('cheque', 'English', startingValues('cheque'));
    expect(text).toContain('\u27e6Cheque number\u27e7');
    expect(toBlank(text)).toContain('cheque number __________ dated __________');
  });

  it('warns when a time limit has passed or the claim is too large', () => {
    expect(TEMPLATES.cheque.warn!({ told: '2020-01-01' })[0]).toContain('ended on 31 January 2020');
    expect(TEMPLATES.consumer.warn!({ paid: '60,00,000' })[0]).toContain('State Commission');
    expect(TEMPLATES.consumer.warn!({ paid: '₹50,00,000' })).toEqual([]);
  });

  it('cites the same sections in every language', () => {
    for (const kind of KINDS) {
      const found = LANGUAGES.map((l) => [...new Set(textOf(kind, l, fill(kind)).match(/\b(17|34|35|39|69|138|142|173|6\(1\)|6\(3\)|7\(1\)|173\(2\))(?!\d)/g) ?? [])].sort().join());
      expect(new Set(found).size, `${kind}: ${found.join(' | ')}`).toBe(1);
    }
  });
});

describe('cases', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    reload();
  });
  const source = (id: string, act: string, n: string) => ({ id, act, n, act_name: act, heading: 'H', paras: [] }) as unknown as Source;

  it('turns an answer into a case', () => {
    const answer = 'You can claim [S2].\n\n1. Not a step\n\n## What to do now\n1. Write to them [S2]\n2. File a claim [S1][S9]';
    const made = caseFromAnswer('They did not pay me. It has been months.', [{ label: 'State', value: 'Kerala' }], answer, [source('S1', 'wages', '45'), source('S2', 'wages', '17'), source('S3', 'cpa', '2')]);
    expect(made.title).toBe('They did not pay me');
    expect(made.steps!.map((s) => s.text)).toEqual(['Write to them', 'File a claim']);
    expect(made.law!.map((l) => l.n)).toEqual(['45', '17']);
    expect(made.evidence![0].text).toBe('Payslips');
    expect(made.answer).not.toContain('[S');
  });

  it('keeps the warning about a section it could not match', () => {
    const made = caseFromAnswer('Q', [], '## Do\n1. Use section 987\n2. Wait 98 days', [], ['987']);
    expect(made.steps!.map((s) => !!s.detail)).toEqual([true, false]);
    expect(made.answer).toContain('could not match section 987');
  });

  it('shortens long titles at a word', () => {
    expect(shortTitle('a'.repeat(30) + ' ' + 'b'.repeat(60))).toBe('a'.repeat(30) + '…');
  });

  it('keeps cases after a reload, and removes drafts with their case', () => {
    const id = createCase({ title: 'T', question: 'What happened' });
    const draft = createDraft('notice', id);
    updateDraft(draft, { values: { name: 'Asha', matter: 'salary' } });
    updateCase(id, () => ({ notes: 'n' }));
    reload();
    expect(snapshot().cases[0].notes).toBe('n');
    expect(snapshot().drafts[0].values.name).toBe('Asha');
    const next = createDraft('rti');
    expect(snapshot().drafts.find((d) => d.id === next)!.values.name).toBe('Asha');
    deleteCase(id);
    expect(snapshot().drafts.map((d) => d.id)).toEqual([next]);
  });

  it('says so when the browser will not save', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
    createCase({ title: 'T' });
    expect(snapshot().saved).toBe(false);
  });

  it('puts the whole case on paper', () => {
    const id = createCase({ title: 'T', question: 'Q', notes: 'N', evidence: [{ id: '1', text: 'Bill', have: true }], events: [{ id: '2', date: '2026-11-12', text: 'Bought' }] });
    const text = caseSummary(snapshot().cases.find((c) => c.id === id)!, []).map((b) => b.text).join('\n');
    for (const part of ['Q', '12 November 2026: Bought', 'Evidence in hand\nBill', 'Notes\nN']) expect(text).toContain(part);
    expect(text).not.toContain('Steps');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { HELPLINES } from '../data/helplines';
import { ANSWER, INTAKE } from '../data/sample';
import { TOPICS } from '../data/topics';
import { NAV } from '../components/nav';
import { NOTICES } from '../components/UrgentNotice';
import hi from '../locales/hi';
import ta from '../locales/ta';
import { caseSummary, STARTERS } from './cases';
import { daysLeft, longDate, RULES, addDays, today } from './dates';
import { TEMPLATES } from './documents';
import { setLang, t } from './i18n';
import { sentences, speechLang } from './speech';
import type { CaseFile } from './store';

const code = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!../locales/*'], { query: '?raw', import: 'default', eager: true });
const server = import.meta.glob<string>('../../../backend/app/*.py', { query: '?raw', import: 'default', eager: true });
const acts = import.meta.glob<{ name: string; about: string }>('../../../backend/app/law/data/*.json', { eager: true });

const unescape = (s: string) => s.replace(/\\(.)/g, '$1');
/** Every piece of English the site can show: text in the code, in the data, and from the server. */
function everything(): string[] {
  const out = new Set<string>();
  for (const [file, text] of Object.entries(code)) for (const m of text.matchAll(file.endsWith('documents.ts') ? /\bsay\(\s*'((?:[^'\\]|\\.)*)'/g : /\b(?:t|tr)\(\s*'((?:[^'\\]|\\.)*)'/g)) out.add(unescape(m[1]));
  for (const text of Object.values(code)) for (const m of text.matchAll(/\? '((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'\)/g)) if (/ /.test(m[1])) [m[1], m[2]].forEach((x) => out.add(unescape(x)));
  for (const text of Object.values(server)) for (const m of text.matchAll(/ServiceError\(\d+, "\w+", "([^"]+)"/g)) out.add(m[1]);
  out.add('Please check your message and try again.');
  for (const a of Object.values(acts)) if (a.about) [a.name, a.about].forEach((x) => out.add(x));
  for (const x of TOPICS) [x.title, x.example].forEach((s) => out.add(s));
  for (const x of NAV) [x.label, x.short].forEach((s) => s && out.add(s));
  for (const x of HELPLINES) [x.name, x.when].forEach((s) => out.add(s));
  for (const x of Object.values(NOTICES)) [x.text, ...x.numbers.map((n) => n[1])].forEach((s) => out.add(s));
  for (const x of INTAKE) [x.label, x.question, ...x.options].forEach((s) => out.add(s));
  for (const x of ANSWER) out.add(x.text);
  for (const x of STARTERS) x.evidence.forEach((s) => out.add(s));
  for (const x of RULES) [x.title, x.from, x.why].forEach((s) => out.add(s));
  for (const x of Object.values(TEMPLATES)) {
    [x.title, x.about, ...x.after].forEach((s) => out.add(s));
    for (const v of [{}, { matter: 'salary' }, { matter: 'refund' }, { level: 'sp' }] as Record<string, string>[]) x.law(v).forEach((l) => out.add(l.label));
    for (const g of x.groups) {
      out.add(g.title);
      for (const f of g.fields) [f.label, f.hint, ...(f.options ?? []).map((o) => o[1])].forEach((s) => s && out.add(s));
    }
  }
  ['English', 'Hindi', 'Tamil'].forEach((s) => out.add(s));
  return [...out].filter((s) => /[A-Za-z]{2}/.test(s));
}
const keys = everything();

describe.each([
  ['Hindi', hi, /[ऀ-ॿ]/],
  ['Tamil', ta, /[஀-௿]/],
] as const)('%s', (_, words, script) => {
  it('covers every sentence on the site', () => {
    expect(keys.length).toBeGreaterThan(400);
    expect(keys.filter((k) => !words[k])).toEqual([]);
  });
  it('holds nothing that the site no longer uses', () => {
    expect(Object.keys(words).filter((k) => !keys.includes(k))).toEqual([]);
  });
  it('keeps every gap, number and highlight, and uses its own script', () => {
    const marks = (s: string) => [...(s.match(/\{\w+\}|\*/g) ?? [])].sort().join();
    const numbers = (s: string) => [...new Set(s.match(/\d[\d,]*/g) ?? [])].sort().join();
    for (const [en, other] of Object.entries(words)) {
      expect(marks(other), en).toBe(marks(en));
      expect(numbers(other), en).toBe(numbers(en));
      expect(script.test(other), en).toBe(true);
    }
  });
});

describe('language', () => {
  afterEach(() => setLang('en', false));
  it('changes text, dates and gaps together', async () => {
    await setLang('hi', false);
    expect(t('Question {n} of {total}', { n: 1, total: 3 })).toMatch(/1.*3|3.*1/);
    expect(longDate('2026-12-11')).toBe('11 दिसंबर 2026');
    expect(longDate('2026-12-11', 'English')).toBe('11 December 2026');
    expect(daysLeft(addDays(today(), 5))).toContain('5');
    expect(t('not translated')).toBe('not translated');
  });
  it('shows a case saved in English in the language chosen later', async () => {
    const file = { title: 'x', question: '', answer: '', facts: [], law: [], steps: [], events: [], suggested: [], notes: '', id: 'a', created: '2026-12-11',
      evidence: [{ id: '1', text: 'Payslips', have: true }, { id: '2', text: 'My own photo', have: true }],
      dates: [{ id: '3', date: '2027-01-01', text: 'Last day to file a wage claim', why: 'Within three years of the claim arising' }] } as unknown as CaseFile;
    await setLang('ta', false);
    const text = JSON.stringify(caseSummary(file, []));
    expect(text).toContain(ta['Payslips']);
    expect(text).toContain(ta['Last day to file a wage claim']);
    expect(text).toContain('My own photo');
  });
});

describe('reading aloud', () => {
  it('picks the voice from the letters', () => {
    expect([speechLang('Write to them'), speechLang('FIR दर्ज करने के लिए थाने जाएँ'), speechLang('FIR பதிவு செய்ய வேண்டும்')]).toEqual(['en', 'hi', 'ta']);
  });
  it('reads sentences without tags or marks', () => {
    expect(sentences('You can claim [S1]. Act soon.\n\n## What to do now\n1. Write to them [S2][S3]')).toEqual(['You can claim.', 'Act soon.', 'What to do now', 'Write to them']);
  });
});

import { locale, t } from './i18n';

/** Dates are plain "2026-12-11" strings in local time. Times and time zones never enter into it. */
const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const format = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const today = () => format(new Date());
export const isDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && format(parse(iso)) === iso;

export function addDays(iso: string, days: number): string {
  const d = parse(iso);
  d.setDate(d.getDate() + days);
  return format(d);
}

/** The last day of a period of months. 31 January plus one month is 28 February, not 3 March. */
export function addMonths(iso: string, months: number): string {
  const d = parse(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return format(d);
}

export const daysUntil = (iso: string, from = today()) => Math.round((parse(iso).getTime() - parse(from).getTime()) / 86_400_000);

const LOCALE = { English: 'en-IN', Hindi: 'hi-IN-u-nu-latn', Tamil: 'ta-IN-u-nu-latn' } as const;

export const longDate = (iso: string, language?: keyof typeof LOCALE) =>
  isDate(iso) ? parse(iso).toLocaleDateString(language ? LOCALE[language] : locale(), { day: 'numeric', month: 'long', year: 'numeric' }) : iso;

export const daysLeft = (iso: string) => {
  const n = daysUntil(iso);
  return n > 1 ? t('{n} days left', { n }) : n === 1 ? t('Tomorrow') : n === 0 ? t('Today') : t('This date has passed');
};

export type Rule = {
  id: string;
  /** What happens on the day we work out. */
  title: string;
  /** The day to count from, as a question to the user. */
  from: string;
  why: string;
  act: string;
  n: string;
  last: (from: string) => string;
};

/** Time limits that the Acts in the library set out. Periods of months and
 *  years end a day early, because courts count strictly. */
export const RULES: Rule[] = [
  { id: 'cheque-notice', title: 'Last day to send the cheque notice', from: 'When did the bank tell you the cheque bounced?', why: 'Within 30 days of hearing from the bank', act: 'ni', n: '138', last: (d) => addDays(d, 30) },
  { id: 'cheque-pay', title: 'Last day for them to pay the cheque amount', from: 'When did they receive your notice?', why: 'Within 15 days of receiving the notice', act: 'ni', n: '138', last: (d) => addDays(d, 15) },
  { id: 'cheque-court', title: 'Last day to file the cheque case in court', from: 'When did they receive your notice?', why: 'Within one month after their 15 days to pay run out', act: 'ni', n: '142', last: (d) => addMonths(addDays(d, 15), 1) },
  { id: 'consumer', title: 'Last day to file a consumer complaint', from: 'When did the problem first arise?', why: 'Within two years of the problem', act: 'cpa', n: '69', last: (d) => addDays(addMonths(d, 24), -1) },
  { id: 'wages', title: 'Last day to file a wage claim', from: 'When should you have been paid?', why: 'Within three years of the claim arising', act: 'wages', n: '45', last: (d) => addDays(addMonths(d, 36), -1) },
  { id: 'rti-reply', title: 'RTI reply due', from: 'When did the office receive your application?', why: 'Within 30 days of receiving it', act: 'rti', n: '7', last: (d) => addDays(d, 30) },
  { id: 'rti-appeal', title: 'Last day for a first RTI appeal', from: 'When did you get the reply, or when was it due?', why: 'Within 30 days of the reply, or of the day it was due', act: 'rti', n: '19', last: (d) => addDays(d, 30) },
  { id: 'rti-second', title: 'Last day for a second RTI appeal', from: 'When was your first appeal decided, or due to be decided?', why: 'Within 90 days of that decision', act: 'rti', n: '19', last: (d) => addDays(d, 90) },
  { id: 'fir-sign', title: 'Last day to sign your emailed police complaint', from: 'When did you send it?', why: 'Within three days of sending it electronically', act: 'bnss', n: '173', last: (d) => addDays(d, 3) },
];

/** A calendar file for one date, with a reminder a week before and a day before. */
export function calendarFile(title: string, iso: string): string {
  const safe = title.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' ');
  const compact = (d: string) => d.replaceAll('-', '');
  const alarm = (days: number) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe}`, `TRIGGER:-P${days}D`, 'END:VALARM'];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Clearstand//EN', 'BEGIN:VEVENT',
    `UID:${compact(iso)}-${Math.random().toString(36).slice(2)}@clearstand`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(iso)}`, `DTEND;VALUE=DATE:${compact(addDays(iso, 1))}`, `SUMMARY:${safe}`,
    ...alarm(7), ...alarm(1), 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

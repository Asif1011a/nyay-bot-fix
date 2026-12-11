import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react';

export type Lang = 'en' | 'hi' | 'ta';
/** `written` is the name the server uses; `locale` keeps 0-9 digits, which people use in both languages. */
export const LANGS = [
  { id: 'en', name: 'English', written: 'English', locale: 'en-IN' },
  { id: 'hi', name: 'हिन्दी', written: 'Hindi', locale: 'hi-IN-u-nu-latn' },
  { id: 'ta', name: 'தமிழ்', written: 'Tamil', locale: 'ta-IN-u-nu-latn' },
] as const;

type Words = Record<string, string>;
// Loaded only when chosen, so nobody downloads a language they do not read.
const LOAD: Record<Lang, () => Promise<Words>> = {
  en: async () => ({}),
  hi: () => import('../locales/hi').then((m) => m.default),
  ta: () => import('../locales/ta').then((m) => m.default),
};

const KEY = 'clearstand.language';
let lang: Lang = 'en';
let words: Words = {};
const listeners = new Set<() => void>();

const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.id === x);
export const currentLang = () => lang;
const info = () => LANGS.find((l) => l.id === lang)!;
export const written = () => info().written;
export const locale = () => info().locale;

export async function setLang(next: Lang, remember = true) {
  words = await LOAD[next]();
  lang = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next === 'en' ? 'en-IN' : next;
  if (remember) {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The choice just will not be remembered.
    }
  }
  listeners.forEach((l) => l());
}

/** The saved choice, or else the first language of this device that we have. */
export async function startLang() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked; use the device language.
  }
  const device = navigator.languages.map((l) => l.slice(0, 2)).find(isLang);
  const first = isLang(saved) ? saved : (device ?? 'en');
  // English is always available, so a failed download still opens the site.
  await setLang(first, false).catch(() => undefined);
}

/** App calls this, so the whole page draws again when the language changes. */
export const useLang = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => lang,
  );

/** Looks up English text in the chosen language. `{name}` is filled in from `vars`. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const found = words[text] ?? text;
  return vars ? found.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')) : found;
}

/** Like `t`, but the filled-in parts can be links or other elements. */
export function tr(text: string, vars: Record<string, ReactNode>): ReactNode {
  return t(text)
    .split(/\{(\w+)\}/)
    .map((part, i) => createElement(Fragment, { key: i }, i % 2 ? vars[part] : part));
}

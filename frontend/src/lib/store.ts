import { useSyncExternalStore } from 'react';
import { startingValues, TEMPLATES, type Kind, type Language, type Values } from './documents';
import { today } from './dates';
import { written } from './i18n';

export type Step = { id: string; text: string; done: boolean; detail?: string; kind?: Kind; tel?: string; href?: string };
export type CaseFile = {
  id: string;
  title: string;
  created: string;
  question: string;
  facts: { label: string; value: string }[];
  answer: string;
  law: { act: string; n: string; act_name: string; heading: string }[];
  steps: Step[];
  events: { id: string; date: string; text: string }[];
  dates: { id: string; date: string; text: string; why?: string; act?: string; n?: string }[];
  evidence: { id: string; text: string; have: boolean }[];
  suggested: Kind[];
  notes: string;
};
export type Draft = { id: string; kind: Kind; language: Language; values: Values; caseId?: string; updated: number };
type Data = { cases: CaseFile[]; drafts: Draft[] };
type State = Data & { saved: boolean };

const KEY = 'clearstand.v1';
export const newId = () => Math.random().toString(36).slice(2, 10);

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as Data) : null;
    if (data && Array.isArray(data.cases) && Array.isArray(data.drafts)) return { cases: data.cases, drafts: data.drafts, saved: true };
  } catch {
    // Blocked or damaged storage: start empty rather than fail to open.
  }
  return { cases: [], drafts: [], saved: true };
}

let state = load();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

function change(next: Partial<Data>) {
  const data: Data = { cases: next.cases ?? state.cases, drafts: next.drafts ?? state.drafts };
  let saved = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    saved = false; // Shown to the user: they must not think their case is safe when it is not.
  }
  state = { ...data, saved };
  tell();
}

// Another tab changed something.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) {
      state = load();
      tell();
    }
  });
}

export const useStore = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );
export const snapshot = () => state;

export function createCase(file: Partial<CaseFile> & { title: string }): string {
  const id = newId();
  const blank = { question: '', facts: [], answer: '', law: [], steps: [], events: [], dates: [], evidence: [], suggested: [], notes: '' };
  change({ cases: [{ ...blank, ...file, id, created: today() }, ...state.cases] });
  return id;
}
export const updateCase = (id: string, edit: (c: CaseFile) => Partial<CaseFile>) =>
  change({ cases: state.cases.map((c) => (c.id === id ? { ...c, ...edit(c) } : c)) });
export const deleteCase = (id: string) =>
  change({ cases: state.cases.filter((c) => c.id !== id), drafts: state.drafts.filter((d) => d.caseId !== id) });

const PERSONAL = ['name', 'address', 'phone', 'place'];

/** Starts a document with what we already know: your details from the last one, and the facts of the case. */
export function createDraft(kind: Kind, caseId?: string): string {
  const id = newId();
  const values = startingValues(kind);
  const last = state.drafts.find((d) => d.values.name);
  for (const k of PERSONAL) if (last?.values[k]) values[k] = last.values[k];
  values.date = today();
  const file = state.cases.find((c) => c.id === caseId);
  const asksForFacts = TEMPLATES[kind].groups.some((g) => g.fields.some((f) => f.id === 'facts'));
  if (file && asksForFacts) values.facts = file.question;
  change({ drafts: [{ id, kind, language: last?.language ?? written(), values, caseId: file?.id, updated: Date.now() }, ...state.drafts] });
  return id;
}
export const updateDraft = (id: string, edit: Partial<Pick<Draft, 'values' | 'language'>>) =>
  change({ drafts: state.drafts.map((d) => (d.id === id ? { ...d, ...edit, updated: Date.now() } : d)) });
export const deleteDraft = (id: string) => change({ drafts: state.drafts.filter((d) => d.id !== id) });
export const deleteEverything = () => change({ cases: [], drafts: [] });

/** Reset for tests. */
export const reload = () => {
  state = load();
  tell();
};

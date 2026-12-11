/** The language to read text in, judged by its letters and not by the language of the page. */
export function speechLang(text: string): 'hi' | 'ta' | 'en' {
  const count = (letters: RegExp) => text.match(letters)?.length ?? 0;
  const hindi = count(/[ऀ-ॿ]/g);
  const tamil = count(/[஀-௿]/g);
  const latin = count(/[a-z]/gi);
  return hindi > tamil && hindi * 2 > latin ? 'hi' : tamil * 2 > latin && tamil > 0 ? 'ta' : 'en';
}

/** Short pieces for the voice, without source tags or list marks. */
export const sentences = (text: string): string[] =>
  text
    .replace(/\s?\[S\d+\]/g, '')
    .split(/\n+|(?<=[.?!।])\s+/)
    .map((s) => s.replace(/^(#+|[-•*]|\d+\.)\s*/, '').trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));

import { ApiError, readPhoto } from './api';
import { t } from './i18n';

const MAX_FILE = 20 * 1024 * 1024;
const MAX_PAGES = 30;
const MAX_PHOTOS = 3; // each page read as a photo costs an AI call
const LONG_SIDE = 2400;

const problem = (message: string) => new ApiError('file', message);

/** Gets the words out of a file. PDFs with real text are read on this device;
 *  photos and scans are sent to the AI service to be read. */
export async function readFile(file: File, signal: AbortSignal, onProgress: (text: string) => void): Promise<string> {
  if (file.size > MAX_FILE) throw problem(t('That file is larger than 20 MB. Try a photo of the main page.'));
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return readPdf(file, signal, onProgress);
  if (file.type === 'text/plain') return file.text();
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
    onProgress(t('Reading the photo'));
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw problem(t('This browser cannot open that photo. Try a JPG or PNG.'));
    }
    const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = sheet(bitmap.width * scale, bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return readPhoto(jpeg(canvas), signal);
  }
  throw problem(t('Choose a PDF or a photo. For a Word file, copy the text and paste it below.'));
}

function sheet(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff'; // a transparent photo would otherwise turn black
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function jpeg(canvas: HTMLCanvasElement): string {
  for (const quality of [0.85, 0.65, 0.45]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length < 2_800_000) return url;
  }
  throw problem(t('That photo is too detailed to send. Take a closer photo of one page.'));
}

async function readPdf(file: File, signal: AbortSignal, onProgress: (text: string) => void): Promise<string> {
  onProgress(t('Opening the PDF'));
  // Loaded only when someone opens a PDF, because it is large. The legacy build also runs on older phones.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise.catch((e: Error) => {
      throw problem(e.name === 'PasswordException' ? t('That PDF has a password. Save a copy without one, or use a photo.') : t('That PDF could not be opened. Try a photo of it instead.'));
    });
    const count = Math.min(pdf.numPages, MAX_PAGES);
    const pages: string[] = [];
    for (let n = 1; n <= count; n++) {
      signal.throwIfAborted();
      const { items } = await (await pdf.getPage(n)).getTextContent();
      pages.push(items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join(''));
    }
    const text = pages.join('\n\n').trim();
    if (text.replace(/\s/g, '').length >= 40 * Math.min(count, 3)) return text;

    // A scan: pages are pictures with no text inside.
    const read: string[] = [];
    const scans = Math.min(count, MAX_PHOTOS);
    for (let n = 1; n <= scans; n++) {
      onProgress(t('Reading page {n} of {total}', { n, total: scans }));
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(size.width, size.height) });
      const canvas = sheet(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      read.push(await readPhoto(jpeg(canvas), signal));
    }
    return read.join('\n\n') + (pdf.numPages > scans ? `\n\n[${t('Only the first {n} pages were read.', { n: scans })}]` : '');
  } finally {
    void task.destroy();
  }
}

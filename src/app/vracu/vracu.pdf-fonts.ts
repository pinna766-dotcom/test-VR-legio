import type { jsPDF } from 'jspdf';
import { reportFont } from './vracu.report-style';

interface ReportFontFiles {
  regular: Uint8Array;
  bold: Uint8Array;
  italic: Uint8Array;
}

const loading = new Map<string, Promise<ReportFontFiles | null>>();

/** The standalone file carries the fonts as data URLs: read them directly, since a content policy can block fetch on them. */
function inlineBytes(url: string): Uint8Array<ArrayBuffer> | null {
  const data = /^data:[^,]*;base64,(.*)$/s.exec(url)?.[1];
  return data === undefined ? null : Uint8Array.from(atob(data), c => c.charCodeAt(0));
}

async function download(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return new Uint8Array(await response.arrayBuffer());
}

export async function fontFile(url: string) {
  const bytes = inlineBytes(url) ?? await download(url);
  // A server returning the application shell for an unknown URL is not a font.
  if (bytes.length < 32 || new DataView(bytes.buffer).getUint32(0) !== 0x00010000) {
    throw new Error('Formato del carattere non valido');
  }
  return bytes;
}

/**
 * `files` is the file prefix in /assets/fonts (Inter, SourceSerif4).
 * The standalone HTML build inlines the same URLs, written literally below.
 */
export function loadReportFonts(files = 'Inter') {
  const urls: Record<string, [string, string, string]> = {
    Inter: ['/assets/fonts/Inter-Regular.ttf', '/assets/fonts/Inter-Bold.ttf', '/assets/fonts/Inter-Italic.ttf'],
    SourceSerif4: ['/assets/fonts/SourceSerif4-Regular.ttf', '/assets/fonts/SourceSerif4-Bold.ttf',
      '/assets/fonts/SourceSerif4-Italic.ttf']
  };
  const set = urls[files] ?? urls['Inter'];
  const key = set[0];
  let pending = loading.get(key);
  if (!pending) {
    pending = Promise.all(set.map(fontFile)).then(([regular, bold, italic]) => ({ regular, bold, italic })).catch(() => {
      loading.delete(key); // Retry after a temporarily unavailable asset.
      return null;
    });
    loading.set(key, pending);
  }
  return pending;
}

function base64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const SUBSTITUTES: Record<string, string> = {
  '≥': '>=', '≤': '<=', '≠': '!=', '≈': '~', '−': '-', '→': '->', '←': '<-', '↔': '<->', 'Δ': 'delta ', 'μ': 'µ',
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '✓': 'x', '✔': 'x', '☑': '[x]', '☐': '[ ]', '\u2011': '-', '\u2010': '-',
  '\u202f': ' ', '\u2009': ' ', '\u200b': '', '\ufeff': ''
};

/**
 * The built-in PDF fonts only know the Windows-1252 characters: anything else is printed as two wrong letters
 * («≥» becomes «"e»). Without the embedded font, write the nearest readable form instead.
 */
export function builtInFontText(text: string): string {
  return text.normalize('NFC').replace(/[^\n\r\t\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu, c => SUBSTITUTES[c] ?? '?');
}

/** Returns the registered family, or Helvetica when the files cannot be loaded. */
export async function registerReportPdfFont(doc: jsPDF, family = reportFont, files = 'Inter'): Promise<string> {
  const fonts = await loadReportFonts(files);
  if (!fonts) return 'helvetica';
  for (const [style, bytes] of Object.entries(fonts)) {
    const file = files + '-' + style + '.ttf';
    doc.addFileToVFS(file, base64(bytes));
    doc.addFont(file, family, style === 'regular' ? 'normal' : style);
  }
  doc.setFont(family, 'normal');
  return family;
}


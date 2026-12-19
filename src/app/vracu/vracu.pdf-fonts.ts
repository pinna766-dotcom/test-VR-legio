import type { jsPDF } from 'jspdf';
import { reportFont } from './vracu.report-style';

interface InterFonts {
  regular: Uint8Array;
  bold: Uint8Array;
  italic: Uint8Array;
}

let loading: Promise<InterFonts | null> | undefined;

async function fontFile(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A server returning the application shell for an unknown URL is not a font.
  if (bytes.length < 32 || new DataView(bytes.buffer).getUint32(0) !== 0x00010000) {
    throw new Error('Formato del carattere non valido');
  }
  return bytes;
}

/** The standalone HTML build also inlines these three local resources. */
export function loadReportFonts() {
  loading ??= Promise.all([
    fontFile('/assets/fonts/Inter-Regular.ttf'),
    fontFile('/assets/fonts/Inter-Bold.ttf'),
    fontFile('/assets/fonts/Inter-Italic.ttf')
  ]).then(([regular, bold, italic]) => ({ regular, bold, italic })).catch(() => {
    loading = undefined; // Retry after a temporarily unavailable asset.
    return null;
  });
  return loading;
}

function base64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function registerInterPdfFont(doc: jsPDF): Promise<string> {
  const fonts = await loadReportFonts();
  if (!fonts) return 'helvetica';
  for (const [style, bytes] of Object.entries(fonts)) {
    const file = reportFont + '-' + style + '.ttf';
    doc.addFileToVFS(file, base64(bytes));
    doc.addFont(file, reportFont, style === 'regular' ? 'normal' : style);
  }
  doc.setFont(reportFont, 'normal');
  return reportFont;
}

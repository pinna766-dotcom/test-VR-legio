import { jsPDF } from 'jspdf';

interface CachedInterFonts {
  regular: string;
  bold: string;
  italic: string;
}

let cachedFonts: CachedInterFonts | null = null;
let loadPromise: Promise<CachedInterFonts | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading font ${url}`);
  }
  const buffer = await res.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

async function loadInterFonts(): Promise<CachedInterFonts | null> {
  if (cachedFonts) return cachedFonts;
  if (typeof fetch !== 'function' || typeof btoa !== 'function') {
    return null;
  }
  if (!loadPromise) {
    loadPromise = Promise.all([
      fetchFontBase64('/assets/fonts/Inter-Regular.ttf'),
      fetchFontBase64('/assets/fonts/Inter-Bold.ttf'),
      fetchFontBase64('/assets/fonts/Inter-Italic.ttf')
    ])
      .then(([regular, bold, italic]) => {
        cachedFonts = { regular, bold, italic };
        return cachedFonts;
      })
      .catch((err) => {
        console.warn('Fallback PDF font to helvetica (Inter TTF unavailable):', err);
        loadPromise = null;
        return null;
      });
  }
  return loadPromise;
}

/**
 * Registers the local Inter TrueType font family (normal, bold, italic)
 * into a jsPDF instance and returns the active font name ('Inter' or fallback 'helvetica').
 */
export async function registerInterPdfFont(doc: jsPDF): Promise<string> {
  const fonts = await loadInterFonts();
  if (!fonts) {
    return 'helvetica';
  }
  try {
    doc.addFileToVFS('Inter-Regular.ttf', fonts.regular);
    doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');

    doc.addFileToVFS('Inter-Bold.ttf', fonts.bold);
    doc.addFont('Inter-Bold.ttf', 'Inter', 'bold');

    doc.addFileToVFS('Inter-Italic.ttf', fonts.italic);
    doc.addFont('Inter-Italic.ttf', 'Inter', 'italic');

    doc.addFont('Inter-Bold.ttf', 'Inter', 'bolditalic');
    doc.setFont('Inter', 'normal');
    return 'Inter';
  } catch (err) {
    console.warn('Unable to register Inter font in jsPDF, falling back to helvetica:', err);
    return 'helvetica';
  }
}

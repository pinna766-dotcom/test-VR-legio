/** Shared print styles. Measurements are in points. Word uses half-points at the output boundary. */
export const reportFont = 'Inter';
export const reportSize = {
  identity: 15, title: 21, subtitle: 13, structure: 15,
  contents: 17, chapter: 14, section: 11.5, label: 10.5, body: 10.5,
  note: 9, table: 9, compact: 8.5, running: 8, index: 10, subIndex: 9
};
export const reportColor = {
  title: '202020', ink: '292929', muted: '505050', rule: 'AFAFAF',
  head: 'E8E8E8', alternate: 'F7F7F7', paper: 'FFFFFF',
  /** Table header text, heading rules and the cover band. */
  headText: '202020', accent: '202020', band: '202020', bandText: 'FFFFFF'
};

export type ReportSize = typeof reportSize;
export type ReportColors = typeof reportColor;

export type ReportPaletteId = 'monocromatico' | 'blu_istituzionale' | 'ardesia' | 'verde_sanitario' | 'bordeaux' | 'blu_petrolio';
export type ReportFontId = 'inter' | 'serif';
export type ReportDensityId = 'compatta' | 'standard' | 'ariosa';
export type ReportCoverId = 'essenziale' | 'fascia' | 'istituzionale';
export type ReportConfidentialityId = 'nessuna' | 'riservato' | 'uso_interno' | 'copia_controllata';

/** Saved in the survey: the same choices drive the preview, Word and PDF. */
export interface ReportStyle {
  palette: ReportPaletteId;
  font: ReportFontId;
  density: ReportDensityId;
  cover: ReportCoverId;
  confidentiality: ReportConfidentialityId;
  /** PNG or JPEG data URL printed on the cover. */
  logo?: string;
}

export const DEFAULT_REPORT_STYLE: ReportStyle = {
  palette: 'monocromatico', font: 'inter', density: 'standard', cover: 'essenziale', confidentiality: 'nessuna'
};

// Header fills stay light and text stays dark: tables remain legible when printed in black and white.
export const REPORT_PALETTES: readonly { id: ReportPaletteId; label: string; hint: string; colors: Partial<ReportColors> }[] = [
  { id: 'monocromatico', label: 'Monocromatico', hint: 'Grigi neutri, ideale per la stampa in bianco e nero', colors: {} },
  { id: 'blu_istituzionale', label: 'Blu istituzionale', hint: 'Enti, ASL e ATS', colors: {
    title: '0B2E4F', ink: '1F2933', muted: '4A5868', rule: 'A9B7C6', head: 'E3ECF5', alternate: 'F5F8FB',
    headText: '0B2E4F', accent: '1D4E89', band: '0B2E4F', bandText: 'FFFFFF' } },
  { id: 'ardesia', label: 'Ardesia tecnica', hint: 'Manutenzione e uffici tecnici', colors: {
    title: '1E293B', ink: '1E293B', muted: '475569', rule: 'A8B3C2', head: 'E2E8F0', alternate: 'F6F8FA',
    headText: '1E293B', accent: '475569', band: '334155', bandText: 'FFFFFF' } },
  { id: 'verde_sanitario', label: 'Verde sanitario', hint: 'Strutture sanitarie e RSA', colors: {
    title: '0F3D2E', ink: '1F2A26', muted: '48584F', rule: 'A7BDB2', head: 'E1EFE8', alternate: 'F4F9F6',
    headText: '0F3D2E', accent: '1B6B4E', band: '0F3D2E', bandText: 'FFFFFF' } },
  { id: 'bordeaux', label: 'Bordeaux', hint: 'Direzioni e relazioni di sintesi', colors: {
    title: '4A1424', ink: '2A1F22', muted: '5E4B50', rule: 'C3AAB1', head: 'F2E4E8', alternate: 'FAF5F6',
    headText: '4A1424', accent: '7A2338', band: '4A1424', bandText: 'FFFFFF' } },
  { id: 'blu_petrolio', label: 'Blu petrolio', hint: 'Strutture ricettive', colors: {
    title: '0B3B45', ink: '1D2B2F', muted: '475A5F', rule: 'A3BBC0', head: 'E0EEF0', alternate: 'F4F9FA',
    headText: '0B3B45', accent: '13707F', band: '0B3B45', bandText: 'FFFFFF' } }
];

/**
 * `files` names the three TrueType faces in /assets/fonts: the PDF and the Word file embed them,
 * so the document looks the same on any computer and in the preview.
 */
export const REPORT_FONTS: readonly { id: ReportFontId; label: string; family: string; files: string; css: string }[] = [
  { id: 'inter', label: 'Moderno (Inter)', family: 'Inter', files: 'Inter', css: "'Inter', system-ui, sans-serif" },
  { id: 'serif', label: 'Editoriale (Source Serif 4)', family: 'Source Serif 4', files: 'SourceSerif4',
    css: "'Source Serif 4', Georgia, serif" }
];

export const REPORT_DENSITIES: readonly { id: ReportDensityId; label: string; scale: number; space: number }[] = [
  { id: 'compatta', label: 'Compatta', scale: 0.92, space: 0.8 },
  { id: 'standard', label: 'Standard', scale: 1, space: 1 },
  { id: 'ariosa', label: 'Ariosa', scale: 1.06, space: 1.2 }
];

export const REPORT_COVERS: readonly { id: ReportCoverId; label: string; hint: string }[] = [
  { id: 'essenziale', label: 'Essenziale', hint: 'Intestazione con filetto, senza campiture' },
  { id: 'fascia', label: 'Fascia colorata', hint: 'Titolo su una fascia piena del colore principale' },
  { id: 'istituzionale', label: 'Istituzionale', hint: 'Barra laterale e logo dello studio' }
];

export const REPORT_CONFIDENTIALITY: readonly { id: ReportConfidentialityId; label: string; text: string }[] = [
  { id: 'nessuna', label: 'Nessuna dicitura', text: '' },
  { id: 'riservato', label: 'Riservato al committente', text: 'RISERVATO AL COMMITTENTE' },
  { id: 'uso_interno', label: 'Uso interno', text: 'DOCUMENTO AD USO INTERNO' },
  { id: 'copia_controllata', label: 'Copia controllata', text: 'COPIA CONTROLLATA' }
];

export interface ResolvedReportStyle {
  style: ReportStyle;
  font: string;
  fontFiles: string;
  css: string;
  size: ReportSize;
  color: ReportColors;
  /** Multiplies vertical spacing. */
  space: number;
  cover: ReportCoverId;
  /** Confidentiality text printed on the cover and in the running footer, or ''. */
  label: string;
  logo: string;
}

const pick = <T extends { id: string }>(list: readonly T[], id: unknown): T => list.find(item => item.id === id) ?? list[0];

/** Accept only small raster images: the logo travels in every saved survey and backup. */
export function validLogo(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 300_000 && /^data:image\/(?:png|jpe?g);base64,[A-Za-z0-9+/=]+$/.test(url);
}

/** Normalize a stored or imported style: unknown values fall back to the defaults. */
export function normalizeReportStyle(input?: Partial<ReportStyle> | null): ReportStyle {
  const s = input && typeof input === 'object' ? input : {};
  const out: ReportStyle = {
    palette: pick(REPORT_PALETTES, s.palette).id,
    font: pick(REPORT_FONTS, s.font).id,
    density: s.density && REPORT_DENSITIES.some(d => d.id === s.density) ? s.density : 'standard',
    cover: pick(REPORT_COVERS, s.cover).id,
    confidentiality: pick(REPORT_CONFIDENTIALITY, s.confidentiality).id
  };
  if (validLogo(s.logo)) out.logo = s.logo;
  return out;
}

export function isDefaultReportStyle(input?: Partial<ReportStyle> | null): boolean {
  const s = normalizeReportStyle(input);
  return !s.logo && (Object.keys(DEFAULT_REPORT_STYLE) as (keyof ReportStyle)[]).every(k => s[k] === DEFAULT_REPORT_STYLE[k]);
}

export function resolveReportStyle(input?: Partial<ReportStyle> | null): ResolvedReportStyle {
  const style = normalizeReportStyle(input);
  const font = pick(REPORT_FONTS, style.font);
  const density = REPORT_DENSITIES.find(d => d.id === style.density) ?? REPORT_DENSITIES[1];
  const round = (n: number) => Math.round(n * density.scale * 2) / 2;
  const size = Object.fromEntries(Object.entries(reportSize).map(([k, v]) => [k, round(v)])) as ReportSize;
  return {
    style, font: font.family, fontFiles: font.files, css: font.css, size,
    color: { ...reportColor, ...pick(REPORT_PALETTES, style.palette).colors },
    space: density.space, cover: style.cover,
    label: pick(REPORT_CONFIDENTIALITY, style.confidentiality).text, logo: style.logo ?? ''
  };
}

export function tableSize(columnCount: number, size: ReportSize = reportSize) {
  return columnCount > 5 ? size.compact : size.table;
}

/**
 * Larghezze delle colonne secondo i pesi, ma mai sotto il minimo richiesto da ciascuna. Un minimo oltre il 40% della
 * tabella (indirizzi web, codici lunghi) si limita; se i minimi non ci stanno tutti valgono i soli pesi.
 */
export function fitColumns(weights: number[], width: number, minimum: number[]): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  const min = minimum.map(m => Math.min(m, width * 0.4));
  if (min.reduce((sum, m) => sum + m, 0) > width) return weights.map(w => width * w / total);
  const fixed = new Set<number>();
  for (;;) {
    const free = width - [...fixed].reduce((sum, i) => sum + min[i], 0);
    const share = weights.reduce((sum, w, i) => fixed.has(i) ? sum : sum + w, 0);
    const cols = weights.map((w, i) => fixed.has(i) ? min[i] : free * w / share);
    const short = cols.flatMap((c, i) => !fixed.has(i) && c < min[i] ? [i] : []);
    if (!short.length) return cols;
    short.forEach(i => fixed.add(i));
  }
}

// The assessment remains legible in monochrome and does not rely on cell colour.
export function emphasizedColumn(header: string): boolean {
  return ['Risposta', 'Livello', 'Priorità', 'Coerenza'].includes(header);
}

export function reportDate(date = ''): string {
  return date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
}

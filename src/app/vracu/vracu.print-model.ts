import type { Heading } from './vracu.final-report';

// Coordinates, line heights and image sizes use typographic points from the top left of an A4 sheet.
// Colours are hex values without '#'.
export const sheet = { width: 595.28, height: 841.89, left: 48.2, top: 54, bottom: 50, padX: 4.8, padY: 4.8 };
export const bodyWidth = sheet.width - sheet.left * 2;
export const bodyBottom = sheet.height - sheet.bottom;

/** Marks drawn at the same place by the A4 preview and the PDF. */
export const printGeometry = {
  right: sheet.width - sheet.left,
  headerBaseline: 28.3, headerRule: 36.9,
  footerRule: sheet.height - 36.9, footerBaseline: sheet.height - 22.7,
  bulletIndent: 9.4, bulletRadius: 1.8,
  ruleWidth: 0.5, strongRuleWidth: 1, cellBorderWidth: 0.4
};

export function baseline(lineHeight: number, size: number): number {
  return (lineHeight - size) / 2 + size * 0.86;
}

/** One printed line, and what separated it from the next one in the original text ('' inside a split word). */
export interface PrintLine { text: string; end: ' ' | '\n' | '' }

/** The text without the breaks added by the layout: Word wraps it again, so it stays editable. */
export function sourceText(lines: PrintLine[]): string {
  return lines.map((line, i) => line.text + (i < lines.length - 1 ? line.end : '')).join('');
}

export interface PrintImage { url: string; width: number; height: number }
export interface PrintText {
  kind: 'text';
  /** Left edge, or right edge when `align` is 'right'. */
  x: number;
  y: number;
  height: number;
  lines: PrintLine[];
  lineHeight: number;
  size: number;
  color: string;
  bold: boolean;
  align?: 'right';
  /** 'start' draws the mark, 'more' continues the item on a new page. */
  bullet?: 'start' | 'more';
  heading?: Heading;
  /** Entry of the contents, with the page number in `right`. */
  toc?: Heading;
  right?: string;
  rightSize?: number;
}
export interface PrintCell { lines: PrintLine[]; bold: boolean; image?: PrintImage }
export interface PrintRow { height: number; cells: PrintCell[]; fill: string; header: boolean }
export interface PrintTable {
  kind: 'table';
  y: number;
  height: number;
  columns: number[];
  rows: PrintRow[];
  size: number;
  lineHeight: number;
}
export interface PrintPhoto extends PrintImage { kind: 'photo'; x: number; y: number; alt: string }
export interface PrintRule { kind: 'rule'; y: number; strong: boolean }
/** Filled area of the cover. */
export interface PrintBox { kind: 'box'; x: number; y: number; width: number; height: number; color: string }
export type PrintItem = PrintText | PrintTable | PrintPhoto | PrintRule | PrintBox;
export interface PrintPage {
  number: number;
  kind: 'cover' | 'index' | 'body';
  items: PrintItem[];
  header: string;
  footer: string;
  pagination: string;
}

/** Distance from the top of the row to the first line: text is centred, signatures start at the top. */
export function cellOffset(row: PrintRow, cell: PrintCell, lineHeight: number): number {
  return cell.image ? sheet.padY : (row.height - cell.lines.length * lineHeight) / 2;
}

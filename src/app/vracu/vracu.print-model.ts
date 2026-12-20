import type { Heading } from './vracu.final-report';

// All coordinates, line heights and image sizes use typographic points from
// the top left of an A4 sheet. Colour strings are hex values without '#'.
export const sheet = { width: 595.28, height: 841.89, left: 48.2, top: 54, bottom: 56, padX: 5, padY: 4 };
export const bodyWidth = sheet.width - sheet.left * 2;
export const bodyBottom = sheet.height - sheet.bottom;

// The browser and jsPDF draw these marks on the same point grid.
export const printGeometry = {
  right: sheet.width - sheet.left,
  headerBaseline: 29, headerRule: 37,
  footerRule: sheet.height - 37, footerBaseline: sheet.height - 23,
  bulletIndent: 9, bulletRadius: 1.8,
  ruleWidth: 0.5, strongRuleWidth: 1, cellBorderWidth: 0.4
};

export function baseline(lineHeight: number, size: number): number {
  return (lineHeight - size) / 2 + size * 0.86;
}

export interface PrintImage { url: string; width: number; height: number }
export interface PrintText {
  kind: 'text';
  x: number;
  y: number;
  height: number;
  lines: string[];
  lineHeight: number;
  size: number;
  color: string;
  bold: boolean;
  bullet?: boolean;
  heading?: Heading; // chapter / section / annex
  toc?: Heading; // entry in the contents
  right?: string; // page reference for a toc entry, or a right-aligned secondary label
  rightSize?: number;
  editKey?: string;
}
export interface PrintCell {
  lines: string[];
  bold: boolean;
  image?: PrintImage; // centred below text, used by signatures
}
export interface PrintRow {
  height: number;
  cells: PrintCell[];
  fill: string;
  header: boolean;
}
export interface PrintTable {
  kind: 'table';
  y: number;
  height: number;
  columns: number[];
  rows: PrintRow[];
  size: number;
  lineHeight: number;
}
export interface PrintPhoto extends PrintImage {
  kind: 'photo';
  y: number;
  alt: string;
}
export interface PrintRule { kind: 'rule'; y: number; strong: boolean }
export type PrintItem = PrintText | PrintTable | PrintPhoto | PrintRule;
export interface PrintPage {
  number: number;
  kind: 'cover' | 'index' | 'body';
  items: PrintItem[];
  header: string;
  footer: string;
  pagination: string;
}

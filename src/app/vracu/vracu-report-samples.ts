import type { LeadSamplingRow, LegionellaSamplingRow } from './vracu.types';

// A named point may still be awaiting a report. A reading with no point
// must remain visible for review; default selectors alone are not evidence.
export function isDocumentedLegionellaSample(row: LegionellaSamplingRow): boolean {
  return !!(row.puntoPrelievo?.trim() || row.valoreRilevato?.trim());
}

export function isDocumentedLeadSample(row: LeadSamplingRow): boolean {
  return !!(row.puntoPrelievo?.trim() || row.valoreRilevatoUgL?.trim());
}

export function isReportDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

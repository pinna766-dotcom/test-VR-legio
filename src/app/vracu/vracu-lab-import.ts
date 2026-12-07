import { parseAnalyticalReading } from './vracu.analytical';
import { isReportDate } from './vracu-report-samples';
import { samplingPointCode } from './vracu-workflow';
import type { LegionellaSamplingRow } from './vracu.types';

export interface LabResultSource {
  sampleId: string;
  reportId: string;
  reportDate?: string;
  result: string;
  unit: string;
  lod: number | null;
  loq: number | null;
}

export interface LabImportRow {
  csvRow: number;
  pointCode: string;
  targetId?: string;
  source: LabResultSource;
  issues: string[];
}

function readCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '');
  const delimiter = input.split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
  const lines: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= input.length; i++) {
    const char = input[i] ?? '\n';
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else value += char;
      continue;
    }
    if (char === delimiter || char === '\n' || char === '\r') {
      row.push(value.trim());
      value = '';
      closed = false;
      if (char !== delimiter) {
        if (row.some(Boolean)) lines.push(row);
        row = [];
        if (char === '\r' && input[i + 1] === '\n') i++;
      }
    } else if (char === '"' && !value && !closed) {
      quoted = true;
    } else if (closed || char === '"') {
      throw new Error('Virgolette non valide nel CSV.');
    } else value += char;
  }
  if (quoted) throw new Error('Un campo tra virgolette è rimasto aperto.');
  return lines;
}

export function previewLabImport(text: string, rows: LegionellaSamplingRow[]): LabImportRow[] {
  const [header, ...records] = readCsv(text);
  const fields = ['codice_punto', 'id_campione', 'rapporto', 'risultato', 'unita', 'lod', 'loq'];
  const optionalDate = header?.includes('data_rapporto');
  if (!header || header.length !== fields.length + (optionalDate ? 1 : 0) || fields.some(field => !header.includes(field))) {
    throw new Error('Intestazioni richieste: ' + fields.join(';'));
  }
  if (!records.length || records.length > 2000) throw new Error('Il CSV deve contenere da 1 a 2.000 righe dati.');
  const pointCounts = new Map<string, number>();
  const sampleCounts = new Map<string, number>();
  const targets = new Map<string, LegionellaSamplingRow[]>();
  for (const row of rows.filter(row => row.puntoPrelievo.trim())) {
    const code = samplingPointCode(row);
    targets.set(code, [...(targets.get(code) ?? []), row]);
  }
  const presentSamples = new Set(rows.filter(row => row.labResultSource).map(row =>
    JSON.stringify([row.labResultSource!.reportId, row.labResultSource!.sampleId])
  ));
  const column = (values: string[], field: string) => values[header.indexOf(field)] ?? '';
  const prepared = records.map((values, i) => {
    const pointCode = column(values, 'codice_punto');
    const reportId = column(values, 'rapporto');
    const sampleId = column(values, 'id_campione');
    const sampleKey = JSON.stringify([reportId, sampleId]);
    pointCounts.set(pointCode, (pointCounts.get(pointCode) ?? 0) + 1);
    sampleCounts.set(sampleKey, (sampleCounts.get(sampleKey) ?? 0) + 1);
    return { values, csvRow: i + 2, pointCode, reportId, sampleId, sampleKey };
  });
  return prepared.map(({ values, csvRow, pointCode, reportId, sampleId, sampleKey }) => {
    const issues: string[] = [];
    const result = column(values, 'risultato');
    const unit = column(values, 'unita');
    const reportDate = column(values, 'data_rapporto');
    if (reportDate && !isReportDate(reportDate)) issues.push('Data rapporto non valida: usa AAAA-MM-GG.');
    const readLimit = (field: 'lod' | 'loq'): number | null => {
      const input = column(values, field);
      if (!input) return null;
      const parsed = Number(input.replace(',', '.'));
      if (/^\d+(?:[.,]\d+)?$/.test(input) && Number.isFinite(parsed) && parsed > 0) return parsed;
      issues.push(field.toUpperCase() + ' deve essere un numero positivo.');
      return null;
    };
    const lod = readLimit('lod');
    const loq = readLimit('loq');
    if (lod !== null && loq !== null && loq < lod) issues.push('LoQ inferiore a LoD.');
    if (values.length !== header.length || !pointCode || !sampleId || !reportId || !result) issues.push('Campi richiesti mancanti o colonne non allineate.');
    if (!/^ufc\s*\/\s*l$/i.test(unit)) issues.push('Unità richiesta: UFC/L.');
    const parsed = parseAnalyticalReading(result, { lod, loq, expectedUnit: 'UFC/L' });
    if (result && (parsed.requiresManualVerification || !parsed.isValidForCalculation)) issues.push('Risultato da verificare prima dell’importazione.');
    if ((pointCounts.get(pointCode) ?? 0) > 1 || (sampleCounts.get(sampleKey) ?? 0) > 1 || presentSamples.has(sampleKey)) issues.push('Punto o campione duplicato.');
    const matches = targets.get(pointCode) ?? [];
    if (!matches.length) issues.push('Nessun punto con questo codice.');
    if (matches.length > 1) issues.push('Codice associato a più righe del fascicolo.');
    if (matches[0]?.valoreRilevato?.trim() || matches[0]?.labResultSource) issues.push('Il punto contiene già un risultato.');
    return { csvRow, pointCode, targetId: matches.length === 1 ? matches[0].id : undefined, source: { reportId, sampleId, result, unit, lod, loq, ...(reportDate && isReportDate(reportDate) ? { reportDate } : {}) }, issues };
  });
}

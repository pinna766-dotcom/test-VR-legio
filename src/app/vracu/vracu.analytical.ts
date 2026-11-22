import {
  AlertThresholdsPreferences,
  AnalyticalBandId,
  AnalyticalLegacyStatus,
  AnalyticalMathOperator,
  AnalyticalTableId,
  InternalThresholdAlert,
  LeadAssessmentOptions,
  LeadNormativeCriterion,
  LeadSamplingAssessment,
  LeadSamplingRow,
  LegionellaSamplingRow,
  ParsedAnalyticalReading,
  ParsedLegionellaSampleReading,
  SampleConformityOutcome
} from './vracu.types';
import { DEFAULT_ALERT_THRESHOLDS, LEAD_NORMATIVE_CRITERIA } from './vracu.constants';

export interface ParseAnalyticalReadingOptions {
  lod?: number | null;
  loq?: number | null;
  expectedUnit?: 'UFC/L' | 'µg/L' | null;
  tableId?: AnalyticalTableId;
}

export function normalizeAnalyticalTableIdCore(raw?: string | null): AnalyticalTableId {
  const clean = (raw || '').trim().toUpperCase();
  if (clean === 'TABELLA_7') return 'TABELLA_7';
  if (clean === 'TABELLA_8') return 'TABELLA_8';
  if (clean === 'TABELLA_11') return 'TABELLA_11';
  if (clean === 'LIMITE_100_UFCL' || clean === 'LIMITE_100_UFC' || clean === 'CRITICI_PARTO_ACQUA') {
    return 'CRITICI_PARTO_ACQUA';
  }
  return 'TABELLA_6';
}

function sanitizeInternalThresholdsLocal(
  raw?: Partial<AlertThresholdsPreferences> | null
): AlertThresholdsPreferences {
  const src = raw || {};
  const ordRaw = Number(src.legionellaOrdinarioUfcL);
  const critRaw = Number(src.legionellaCriticoUfcL);
  return {
    acsErogazioneMinC: Number.isFinite(Number(src.acsErogazioneMinC))
      ? Number(src.acsErogazioneMinC)
      : DEFAULT_ALERT_THRESHOLDS.acsErogazioneMinC,
    acsRicircoloMinC: Number.isFinite(Number(src.acsRicircoloMinC))
      ? Number(src.acsRicircoloMinC)
      : DEFAULT_ALERT_THRESHOLDS.acsRicircoloMinC,
    acsAccumuloMinC: Number.isFinite(Number(src.acsAccumuloMinC))
      ? Number(src.acsAccumuloMinC)
      : DEFAULT_ALERT_THRESHOLDS.acsAccumuloMinC,
    afsMaxC: Number.isFinite(Number(src.afsMaxC))
      ? Number(src.afsMaxC)
      : DEFAULT_ALERT_THRESHOLDS.afsMaxC,
    legionellaOrdinarioUfcL:
      Number.isFinite(ordRaw) && ordRaw >= 1
        ? Math.min(1000000, Math.round(ordRaw))
        : DEFAULT_ALERT_THRESHOLDS.legionellaOrdinarioUfcL,
    legionellaCriticoUfcL:
      Number.isFinite(critRaw) && critRaw >= 1
        ? Math.min(1000000, Math.round(critRaw))
        : DEFAULT_ALERT_THRESHOLDS.legionellaCriticoUfcL
  };
}

/**
 * LIVELLO B — Criterio tecnico/normativo applicabile per Legionella (LG 7 maggio 2015).
 * Indipendente dalle soglie interne di allerta configurate dall'utente nelle Impostazioni.
 */
export function getDefaultLegionellaLimit(
  tabellaRiferimento: string,
  repartiCritici?: string,
  _thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS,
  metodoLoDUfcL?: number | null
): string {
  void _thresholds;
  const normTable = normalizeAnalyticalTableIdCore(tabellaRiferimento);

  if (repartiCritici === 'SI' || normTable === 'CRITICI_PARTO_ACQUA') {
    if (typeof metodoLoDUfcL === 'number' && Number.isFinite(metodoLoDUfcL) && metodoLoDUfcL > 0) {
      return `< LoD (${Math.round(metodoLoDUfcL)} UFC/L)`;
    }
    return '< LoD (assenza; < 100 UFC/L)';
  }
  if (normTable === 'TABELLA_7') {
    return '≤ 1.000 UFC/L';
  }
  if (normTable === 'TABELLA_8') {
    return '≤ 100 UFC/L';
  }
  // Tabella 6 e Tabella 11: fascia base senza interventi di bonifica LG 2015 ("Sino a 100 UFC/L")
  return '≤ 100 UFC/L';
}

/**
 * LIVELLO C — Soglia interna di allerta gestionale (separata dai criteri tecnici/normativi).
 */
export function getInternalLegionellaAlertLimit(
  tabellaRiferimento: string,
  repartiCritici?: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): { thresholdUfcL: number; label: string } {
  const t = sanitizeInternalThresholdsLocal(thresholds);
  const normTable = normalizeAnalyticalTableIdCore(tabellaRiferimento);
  const isCriticalScope =
    repartiCritici === 'SI' || normTable === 'CRITICI_PARTO_ACQUA' || normTable === 'TABELLA_8';
  const val = isCriticalScope ? t.legionellaCriticoUfcL : t.legionellaOrdinarioUfcL;
  return {
    thresholdUfcL: val,
    label: `< ${val.toLocaleString('it-IT')} UFC/L (soglia interna di allerta)`
  };
}

/**
 * Parsing numerico rigoroso: supporta separatori italiani delle migliaia (1.000, 10.000, 1.250,5),
 * virgole decimali (12,5), punti decimali (3.2), notazione scientifica (1.5e3, 2x10^4, 10^3).
 * Rifiuta token malformati come "12..5", "1,2,3", "1.23.45".
 */
export function parseStrictNumericLiteral(rawToken: string): number | null {
  const trimmed = (rawToken || '').trim();
  if (!trimmed) return null;

  // Reject negative sign or leading plus
  if (trimmed.startsWith('-') || trimmed.startsWith('+')) return null;

  // SI space thousands grouping (e.g. "1 200", "10 000", "1 250,5")
  if (/^\d{1,3}(?:\s+\d{3})+(?:[.,]\d+)?$/.test(trimmed)) {
    const val = parseFloat(trimmed.replace(/\s+/g, '').replace(',', '.'));
    return Number.isFinite(val) ? val : null;
  }

  // Reject arbitrary internal whitespace that is not valid thousands grouping (e.g. "12 34")
  if (/\s/.test(trimmed)) return null;

  const token = trimmed;

  // Scientific notation: 10^4 or 1.5x10^3 or 1,5e3
  const powOnly = token.match(/^10\^([+-]?\d+)$/i);
  if (powOnly) {
    const exp = parseInt(powOnly[1], 10);
    const val = Math.pow(10, exp);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }

  const sciTen = token.match(/^(\d+(?:[.,]\d+)?)[x×*]10\^?([+-]?\d+)$/i);
  if (sciTen) {
    const mantissa = parseFloat(sciTen[1].replace(',', '.'));
    const exp = parseInt(sciTen[2], 10);
    const val = mantissa * Math.pow(10, exp);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }

  const sciE = token.match(/^(\d+(?:[.,]\d+)?)e([+-]?\d+)$/i);
  if (sciE) {
    const mantissa = parseFloat(sciE[1].replace(',', '.'));
    const exp = parseInt(sciE[2], 10);
    const val = mantissa * Math.pow(10, exp);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }

  // Pure integer
  if (/^\d+$/.test(token)) {
    const val = Number(token);
    return Number.isFinite(val) ? val : null;
  }

  // Italian thousands with optional comma decimal: 1.000 | 10.000 | 1.250,5
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(token)) {
    const val = parseFloat(token.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(val) ? val : null;
  }

  // English thousands with optional dot decimal: 1,000 | 10,000.5
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(token)) {
    const val = parseFloat(token.replace(/,/g, ''));
    return Number.isFinite(val) ? val : null;
  }

  // Standard single decimal separator (comma or dot): 12,5 | 3.2 | 0,0 | 100.0
  if (/^\d+[.,]\d+$/.test(token)) {
    const val = parseFloat(token.replace(',', '.'));
    return Number.isFinite(val) ? val : null;
  }

  return null;
}

function canonicalizeUnit(rawUnit: string): string | null {
  const u = rawUnit.trim().toLowerCase().replace(/\s+/g, '');
  if (!u) return null;
  if (u === 'ufc/l' || u === 'ufc/litro' || u === 'ufc/dm3') return 'UFC/L';
  if (u === 'cfu/l' || u === 'cfu/litro') return 'CFU/L';
  if (u === 'ufc/100ml' || u === 'ufc/100mL'.toLowerCase()) return 'UFC/100 mL';
  if (u === 'cfu/100ml') return 'CFU/100 mL';
  if (u === 'µg/l' || u === 'μg/l' || u === 'ug/l' || u === 'mcg/l') return 'µg/L';
  if (u === 'mg/l') return 'mg/L';
  if (u === 'ppm') return 'ppm';
  if (u === 'ppb') return 'ppb';
  return null;
}

const UNIT_REGEX_SOURCE =
  '(?:(?:ufc|cfu)\\s*\\/\\s*(?:100\\s*ml|l(?:itro)?|dm3)|(?:µg|μg|ug|mcg|mg)\\s*\\/\\s*l|\\bppm\\b|\\bppb\\b)';

function extractUnitFromText(text: string): { unit: string | null; stripped: string } {
  const rx = new RegExp(UNIT_REGEX_SOURCE, 'i');
  const m = text.match(rx);
  if (!m) return { unit: null, stripped: text };
  const unit = canonicalizeUnit(m[0]);
  const stripped = (text.slice(0, m.index) + ' ' + text.slice((m.index || 0) + m[0].length))
    .replace(/\s+/g, ' ')
    .trim();
  return { unit, stripped };
}

function isUnitIncompatible(unit: string | null, expectedUnit?: 'UFC/L' | 'µg/L' | null): boolean {
  if (!unit || !expectedUnit) return false;
  if (expectedUnit === 'UFC/L') {
    return unit !== 'UFC/L' && unit !== 'CFU/L';
  }
  if (expectedUnit === 'µg/L') {
    return unit !== 'µg/L' && unit !== 'ppb';
  }
  return false;
}

function extractInlineLodLoq(text: string): { lod: number | null; loq: number | null } {
  let lod: number | null = null;
  let loq: number | null = null;

  const lodMatch = text.match(
    /\b(?:lod|l\.o\.d\.|limite\s+di\s+rilevabilit[àa])\s*(?:=|:|\(|di)?\s*([0-9][0-9.,eEx×*^+-]*)/i
  );
  if (lodMatch) {
    const parsed = parseStrictNumericLiteral(lodMatch[1]);
    if (parsed !== null && parsed > 0) lod = parsed;
  }

  const loqMatch = text.match(
    /\b(?:loq|l\.o\.q\.|limite\s+di\s+quantificazione)\s*(?:=|:|\(|di)?\s*([0-9][0-9.,eEx×*^+-]*)/i
  );
  if (loqMatch) {
    const parsed = parseStrictNumericLiteral(loqMatch[1]);
    if (parsed !== null && parsed > 0) loq = parsed;
  }

  return { lod, loq };
}

export function classifyBandForReading(
  reading: Pick<
    ParsedAnalyticalReading,
    | 'interpretationStatus'
    | 'numericValue'
    | 'lowerBound'
    | 'upperBound'
    | 'lowerBoundInclusive'
    | 'upperBoundInclusive'
    | 'lod'
  >,
  tableId: AnalyticalTableId = 'TABELLA_6',
  methodLod?: number | null
): { band: AnalyticalBandId | null; ambiguousReason: string | null } {
  const st = reading.interpretationStatus;

  if (
    st === 'DATO_MANCANTE' ||
    st === 'IN_ATTESA' ||
    st === 'NON_DETERMINATO' ||
    st === 'NON_INTERPRETABILE' ||
    st === 'CENSURATO_LOD_IGNOTO' ||
    st === 'POSITIVO_QUALITATIVO'
  ) {
    if (tableId === 'CRITICI_PARTO_ACQUA' && st === 'POSITIVO_QUALITATIVO') {
      return { band: 'RILEVATA_GE_LOD', ambiguousReason: null };
    }
    return { band: null, ambiguousReason: null };
  }

  if (tableId === 'CRITICI_PARTO_ACQUA') {
    const effLod = reading.lod ?? methodLod ?? null;
    if (st === 'VALORE_ZERO' || st === 'NON_RILEVATO' || st === 'NEGATIVO_QUALITATIVO') {
      return { band: 'NON_RILEVABILE_LT_LOD', ambiguousReason: null };
    }
    if (st === 'CENSURATO_LOD_NOTO' || st === 'MINORE_SOGLIA' || st === 'MINORE_UGUALE_SOGLIA') {
      const ub = reading.upperBound;
      if (ub === null) return { band: 'LOD_NON_DETERMINATO', ambiguousReason: 'Limite superiore non determinabile.' };
      if (ub > 100 || (effLod !== null && ub > effLod)) {
        return {
          band: 'LOD_NON_DETERMINATO',
          ambiguousReason: `Limite superiore censurato (${ub} UFC/L) superiore al LoD applicabile (${effLod ?? 100} UFC/L): assenza non dimostrata.`
        };
      }
      if (st === 'MINORE_UGUALE_SOGLIA' && effLod !== null && ub === effLod) {
        return {
          band: 'LOD_NON_DETERMINATO',
          ambiguousReason: `Espressione "≤ ${ub} UFC/L" include il valore di soglia LoD (${effLod} UFC/L): non dimostra strettamente < LoD.`
        };
      }
      return { band: 'NON_RILEVABILE_LT_LOD', ambiguousReason: null };
    }
    if (st === 'VALORE_ESATTO') {
      return (reading.numericValue ?? 0) > 0
        ? { band: 'RILEVATA_GE_LOD', ambiguousReason: null }
        : { band: 'NON_RILEVABILE_LT_LOD', ambiguousReason: null };
    }
    if (st === 'MAGGIORE_SOGLIA' || st === 'MAGGIORE_UGUALE_SOGLIA') {
      const lb = reading.lowerBound ?? 0;
      if (lb > 0 || (lb === 0 && reading.lowerBoundInclusive === false)) {
        return { band: 'RILEVATA_GE_LOD', ambiguousReason: null };
      }
      return {
        band: 'LOD_NON_DETERMINATO',
        ambiguousReason: 'Intervallo inferiore chiuso da 0 non distingue assenza da presenza.'
      };
    }
    if (st === 'INTERVALLO') {
      const lb = reading.lowerBound ?? 0;
      const ub = reading.upperBound ?? 0;
      if (lb > 0) return { band: 'RILEVATA_GE_LOD', ambiguousReason: null };
      if (ub === 0) return { band: 'NON_RILEVABILE_LT_LOD', ambiguousReason: null };
      return {
        band: 'LOD_NON_DETERMINATO',
        ambiguousReason: `Intervallo [${lb}, ${ub}] include sia assenza che rilevamento.`
      };
    }
    return { band: null, ambiguousReason: null };
  }

  // Numeric band cutoffs per table
  const getPointBand = (val: number): AnalyticalBandId => {
    if (tableId === 'TABELLA_7') {
      if (val <= 1000) return 'SINO_1000';
      if (val <= 10000) return 'TRA_1001_10000';
      if (val <= 100000) return 'TRA_10001_100000';
      return 'OLTRE_100000';
    }
    if (tableId === 'TABELLA_8') {
      if (val <= 100) return 'SINO_100';
      if (val <= 1000) return 'TRA_101_1000';
      return 'OLTRE_1000';
    }
    // TABELLA_6 and TABELLA_11
    if (val <= 100) return 'SINO_100';
    if (val <= 1000) return 'TRA_101_1000';
    if (val <= 10000) return 'TRA_1001_10000';
    return 'OLTRE_10000';
  };

  const baseMax = tableId === 'TABELLA_7' ? 1000 : 100;
  const topCutoff = tableId === 'TABELLA_7' ? 100000 : tableId === 'TABELLA_8' ? 1000 : 10000;

  if (st === 'VALORE_ZERO' || st === 'NON_RILEVATO' || st === 'NEGATIVO_QUALITATIVO') {
    return { band: getPointBand(0), ambiguousReason: null };
  }
  if (st === 'VALORE_ESATTO' && reading.numericValue !== null) {
    return { band: getPointBand(reading.numericValue), ambiguousReason: null };
  }
  if (st === 'CENSURATO_LOD_NOTO' || st === 'MINORE_SOGLIA' || st === 'MINORE_UGUALE_SOGLIA') {
    const ub = reading.upperBound;
    if (ub === null) return { band: null, ambiguousReason: 'Limite superiore censurato non noto.' };
    if (ub <= baseMax) {
      return { band: getPointBand(0), ambiguousReason: null };
    }
    return {
      band: null,
      ambiguousReason: `Intervallo censurato (${st === 'MINORE_UGUALE_SOGLIA' ? '≤' : '<'} ${ub} UFC/L) a cavallo di più fasce quantitative (include valori ≤ ${baseMax} e > ${baseMax} UFC/L): impossibile attribuire automaticamente una singola fascia.`
    };
  }
  if (st === 'MAGGIORE_SOGLIA' || st === 'MAGGIORE_UGUALE_SOGLIA') {
    const lb = reading.lowerBound;
    if (lb === null) return { band: null, ambiguousReason: 'Limite inferiore non noto.' };
    const strictlyAboveTop =
      lb > topCutoff || (lb === topCutoff && reading.lowerBoundInclusive === false);
    if (strictlyAboveTop) {
      return { band: getPointBand(topCutoff + 1), ambiguousReason: null };
    }
    return {
      band: null,
      ambiguousReason: `Intervallo aperto superiormente (${reading.lowerBoundInclusive ? '≥' : '>'} ${lb} UFC/L) compatibile con più fasce fino a oltre ${topCutoff.toLocaleString('it-IT')} UFC/L: richiesta conferma quantitativa.`
    };
  }
  if (st === 'INTERVALLO' && reading.lowerBound !== null && reading.upperBound !== null) {
    const bLow = getPointBand(reading.lowerBound);
    const bHigh = getPointBand(reading.upperBound);
    if (bLow === bHigh) return { band: bLow, ambiguousReason: null };
    return {
      band: null,
      ambiguousReason: `Intervallo [${reading.lowerBound} – ${reading.upperBound} UFC/L] attraversa più fasce quantitative (${bLow} / ${bHigh}).`
    };
  }

  return { band: null, ambiguousReason: null };
}

/**
 * PARSER ANALITICO CENTRALIZZATO (Sezione 2 P0)
 * - Conserva sempre rawValue originale del laboratorio.
 * - Valuta espressioni negative prima di quelle positive (es. "non presente", "non rilevato").
 * - Distingue <, ≤, >, ≥, intervalli, < LoD con/senza LoD noto, in attesa, dato mancante,
 *   non determinato, ND ambiguo, input malformati.
 */
export function parseAnalyticalReading(
  rawInput: string | null | undefined,
  options: ParseAnalyticalReadingOptions = {}
): ParsedAnalyticalReading {
  const rawValue = rawInput ?? '';
  const normalizedValue = rawValue.trim().replace(/\s+/g, ' ');
  const metaLod =
    typeof options.lod === 'number' && Number.isFinite(options.lod) && options.lod > 0
      ? options.lod
      : null;
  const metaLoq =
    typeof options.loq === 'number' && Number.isFinite(options.loq) && options.loq > 0
      ? options.loq
      : null;

  const base = (
    overrides: Partial<ParsedAnalyticalReading>
  ): ParsedAnalyticalReading => {
    const result: ParsedAnalyticalReading = {
      rawValue,
      normalizedValue,
      unit: null,
      operator: null,
      numericValue: null,
      lowerBound: null,
      upperBound: null,
      lowerBoundInclusive: null,
      upperBoundInclusive: null,
      lod: metaLod,
      loq: metaLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      qualitativePolarity: null,
      isCensoredInterval: false,
      isValidForCalculation: false,
      quantifiableBand: null,
      requiresManualVerification: false,
      unclassifiedReason: null,
      ...overrides
    };

    if (options.tableId) {
      const bandInfo = classifyBandForReading(result, options.tableId, result.lod);
      result.quantifiableBand = bandInfo.band;
      if (bandInfo.ambiguousReason && !result.unclassifiedReason) {
        result.unclassifiedReason = bandInfo.ambiguousReason;
        result.requiresManualVerification = true;
      }
    }
    return result;
  };

  // 1. Campo vuoto -> DATO_MANCANTE
  if (!normalizedValue) {
    return base({
      interpretationStatus: 'DATO_MANCANTE',
      isValidForCalculation: false,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  const lowerNorm = normalizedValue
    .toLowerCase()
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[–—−]/g, '-')
    .replace(/μ/g, 'µ');

  const { unit, stripped: withoutUnit } = extractUnitFromText(lowerNorm);
  const inlineLimits = extractInlineLodLoq(lowerNorm);
  const resolvedLod = inlineLimits.lod ?? metaLod;
  const resolvedLoq = inlineLimits.loq ?? metaLoq;

  // 2. Risultato in attesa
  if (
    /^(?:in\s+attesa(?:\s+di\s+(?:referto|esito|analisi))?|in\s+analisi|in\s+corso|da\s+refertare|attesa\s+referto|pending|ndr|-|--)$/.test(
      lowerNorm
    ) ||
    /\b(?:in\s+attesa|in\s+analisi|in\s+corso|da\s+refertare|pending)\b/.test(lowerNorm)
  ) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'IN_ATTESA',
      isValidForCalculation: false,
      requiresManualVerification: false,
      unclassifiedReason: 'Campione in attesa di rapporto di prova definitivo.'
    });
  }

  // 3. Valore non determinato / non determinabile / campione annullato o non prelevato
  if (
    /\b(?:non\s+determinat[oaie]?|non\s+determinabil[ei]|indeterminat[oaie]?|non\s+quantificabil[ei]|non\s+valutabil[ei]|campione\s+(?:annullat[oa]|non\s+idoneo|rotto)|annullat[oa]|non\s+prelevat[oa]|non\s+eseguit[oa])\b/.test(
      lowerNorm
    )
  ) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_DETERMINATO',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason:
        'Risultato dichiarato non determinato, non determinabile o non eseguito: escluso dal calcolo e soggetto a verifica manuale.'
    });
  }

  // 4. Espressioni censurate < LoD / < LoQ (es. "<LOD", "< LoD (10 UFC/L)", "inferiore al LoD", "< LoQ")
  const hasLodToken =
    /\b(?:lod|l\.o\.d\.|limite\s+di\s+rilevabilit[àa])\b/.test(lowerNorm);
  const hasLoqToken =
    /\b(?:loq|l\.o\.q\.|limite\s+di\s+quantificazione)\b/.test(lowerNorm);
  const isBelowLodLoq =
    (hasLodToken || hasLoqToken) &&
    (/(?:<=?|inferiore\s+al(?:lo)?|sotto\s+il|minore\s+di)\s*(?:lod|loq|l\.o\.d\.|l\.o\.q\.|limite\s+di\s+(?:rilevabilit[àa]|quantificazione))/.test(
      lowerNorm
    ) ||
      /^<=?\s*(?:lod|loq|l\.o\.d\.|l\.o\.q\.)/.test(lowerNorm));

  if (isBelowLodLoq) {
    const isLte = /<=\s*(?:lod|loq|l\.o\.d\.|l\.o\.q\.)/.test(lowerNorm);
    const knownLimit = hasLoqToken && !hasLodToken ? resolvedLoq : resolvedLod ?? resolvedLoq;
    const op: AnalyticalMathOperator = isLte ? '<=' : '<';

    if (knownLimit !== null && knownLimit > 0) {
      if (isUnitIncompatible(unit, options.expectedUnit)) {
        return base({
          unit,
          operator: op,
          lowerBound: 0,
          lowerBoundInclusive: true,
          upperBound: knownLimit,
          upperBoundInclusive: isLte,
          lod: resolvedLod,
          loq: resolvedLoq,
          interpretationStatus: 'NON_INTERPRETABILE',
          isCensoredInterval: true,
          isValidForCalculation: false,
          requiresManualVerification: true,
          unclassifiedReason: `Unità di misura "${unit}" diversa da quella attesa (${options.expectedUnit}): verificare conversione prima della classificazione.`
        });
      }
      return base({
        unit,
        operator: op,
        numericValue: null,
        lowerBound: 0,
        lowerBoundInclusive: true,
        upperBound: knownLimit,
        upperBoundInclusive: isLte,
        lod: resolvedLod ?? (hasLodToken ? knownLimit : null),
        loq: resolvedLoq ?? (hasLoqToken ? knownLimit : null),
        interpretationStatus: 'CENSURATO_LOD_NOTO',
        isCensoredInterval: true,
        isValidForCalculation: true,
        requiresManualVerification: false,
        unclassifiedReason: null
      });
    }

    return base({
      unit,
      operator: op,
      numericValue: null,
      lowerBound: 0,
      lowerBoundInclusive: true,
      upperBound: null,
      upperBoundInclusive: null,
      lod: null,
      loq: null,
      interpretationStatus: 'CENSURATO_LOD_IGNOTO',
      isCensoredInterval: true,
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason:
        'Risultato censurato "< LoD" / "< LoQ" privo del valore numerico del limite di rilevabilità/quantificazione: non determinabile quantitativamente senza indicazione del LoD del laboratorio.'
    });
  }

  // 5. Sigla "ND" / "N.D." / "N.R." ambigua (senza spiegazione esplicita tipo "non rilevato" o "< 100")
  if (
    /^\s*(?:n\.?\s*d\.?|n\.?\s*r\.?)\s*$/.test(withoutUnit) ||
    /^\s*(?:n\.?\s*d\.?|n\.?\s*r\.?)\s*\((?![^)]*(?:non\s+rilevat|assent|negativ|<\s*\d))[^)]*\)\s*$/.test(
      withoutUnit
    )
  ) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason:
        'Sigla ambigua ("ND"/"N.D."/"N.R.") non interpretabile senza chiarimento (non determinato vs non rilevato < LoD): verificare sul rapporto di prova originale.'
    });
  }

  // 6. Rifiuta operatori contraddittori o malformati (es. "< > 100", "> < 50", "<< 100", "<= > 10")
  if (
    /[<>]\s*[<>]/.test(lowerNorm) ||
    /<=\s*>=|>=\s*<=/.test(lowerNorm) ||
    /(?:<|>)\s*$/.test(withoutUnit)
  ) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: 'Sintassi con operatori di confronto contraddittori o incompleti.'
    });
  }

  // 7. Controllo token negativi PRIMA dei token positivi (fix "non presente" vs "presente", "non rilevato" vs "rilevato")
  const hasExplicitNotDetected =
    /\b(?:non\s+(?:rilevat[oaie]|rilevabil[ei]|isolat[oaie]|riscontrat[oaie])|nessun[ao]?\s+(?:coloni[ae]|crescita|legionella|rilevament[oi])|assenza\s+di\s+(?:coloni[ae]|legionella|crescita))\b/.test(
      lowerNorm
    );
  const hasExplicitQualitativeNegative =
    /\b(?:non\s+(?:present[ei]|positiv[oaie]|superat[oa])|assent[ei]|negativ[oaie])\b/.test(
      lowerNorm
    );

  // Per rilevare contraddizioni, rimuovi prima le frasi negate e verifica se residuano token positivi
  const textWithoutNegatedPhrases = lowerNorm
    .replace(/\bnon\s+(?:present[ei]|rilevat[oaie]|rilevabil[ei]|isolat[oaie]|riscontrat[oaie]|positiv[oaie]|superat[oa]|conforme)\b/g, ' ')
    .replace(/\bassenza\s+di\s+(?:coloni[ae]|legionella|crescita)\b/g, ' ')
    .replace(/\bnessun[ao]?\s+(?:coloni[ae]|crescita|legionella|rilevament[oi])\b/g, ' ');

  const hasUnnegatedPositiveToken =
    /\b(?:positiv[oaie]|present[ei]|rilevat[oaie]|isolat[oaie]|superamento|non\s+conforme)\b/.test(
      textWithoutNegatedPhrases
    ) || /\bnon\s+conforme\b/.test(lowerNorm);

  if ((hasExplicitNotDetected || hasExplicitQualitativeNegative) && hasUnnegatedPositiveToken) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: 'Espressione contraddittoria (contiene sia termini negativi che positivi).'
    });
  }

  // Se il testo contiene un confronto numerico esplicito (es. "N.D. (< 100 UFC/L)" o "presente: 450 UFC/L"),
  // estraiamo il dato quantitativo se presente e non contraddittorio.
  const numericCandidateClean = withoutUnit
    .replace(/\((?:lod|loq|l\.o\.d\.|l\.o\.q\.)[^)]*\)/gi, ' ')
    .replace(/\b(?:n\.?\s*d\.?|non\s+rilevat[oaie]|assent[ei]|negativ[oaie]|positiv[oaie]|present[ei]|rilevat[oaie]|superamento|legionella\s+spp\.?|l\.\s*pneumophila(?:\s+sg\s*[0-9-]+)?|coloni[ae]|valore)\b/gi, ' ')
    .replace(/[:;()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const hasNumericPart = /\d/.test(numericCandidateClean);

  // Negativo qualitativo / non rilevato senza numero
  if ((hasExplicitNotDetected || hasExplicitQualitativeNegative) && !hasNumericPart) {
    if (hasExplicitNotDetected) {
      return base({
        unit,
        operator: null,
        numericValue: null,
        lowerBound: 0,
        lowerBoundInclusive: true,
        upperBound: resolvedLod,
        upperBoundInclusive: resolvedLod !== null ? false : null,
        lod: resolvedLod,
        loq: resolvedLoq,
        interpretationStatus: 'NON_RILEVATO',
        qualitativePolarity: 'NEGATIVO',
        isCensoredInterval: false,
        isValidForCalculation: true,
        requiresManualVerification: false,
        unclassifiedReason: null
      });
    }
    return base({
      unit,
      operator: null,
      numericValue: null,
      lowerBound: 0,
      lowerBoundInclusive: true,
      upperBound: resolvedLod,
      upperBoundInclusive: resolvedLod !== null ? false : null,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NEGATIVO_QUALITATIVO',
      qualitativePolarity: 'NEGATIVO',
      isCensoredInterval: false,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  // Positivo qualitativo puro senza numero (es. "presente", "rilevato", "positivo", "presente (colonie)")
  if (hasUnnegatedPositiveToken && !hasNumericPart) {
    return base({
      unit,
      operator: null,
      numericValue: null,
      lowerBound: null,
      upperBound: null,
      lowerBoundInclusive: null,
      upperBoundInclusive: null,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'POSITIVO_QUALITATIVO',
      qualitativePolarity: 'POSITIVO',
      isCensoredInterval: false,
      isValidForCalculation: true,
      requiresManualVerification: true,
      unclassifiedReason:
        'Esito positivo espresso solo in forma qualitativa (senza concentrazione numerica): non utilizzabile come valore numerico per la classificazione in fascia quantitativa.'
    });
  }

  // 8. Parsing quantitativo (valore esatto, zero, <, <=, >, >=, intervallo a - b)
  if (!hasNumericPart) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: `Testo analitico non interpretabile ("${normalizedValue}"): verificare sul rapporto di prova.`
    });
  }

  // Rifiuta numeri negativi (es. "-50 UFC/L")
  if (/^-\s*\d/.test(numericCandidateClean)) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: 'Valore numerico negativo non ammissibile per una concentrazione analitica.'
    });
  }

  // Incompatibilità unità di misura esplicita (es. UFC/100 mL invece di UFC/L, mg/L invece di µg/L)
  const unitIncompatible = isUnitIncompatible(unit, options.expectedUnit);

  // 8a. Intervallo esplicito "a - b" (es. "100 - 500 UFC/L")
  const rangeMatch = numericCandidateClean.match(
    /^([0-9][0-9.,eEx×*^+-]*)\s*-\s*([0-9][0-9.,eEx×*^+-]*)$/
  );
  if (rangeMatch) {
    const low = parseStrictNumericLiteral(rangeMatch[1]);
    const high = parseStrictNumericLiteral(rangeMatch[2]);
    if (low === null || high === null || low > high || hasExplicitNotDetected || hasExplicitQualitativeNegative) {
      return base({
        unit,
        lod: resolvedLod,
        loq: resolvedLoq,
        interpretationStatus: 'NON_INTERPRETABILE',
        isValidForCalculation: false,
        requiresManualVerification: true,
        unclassifiedReason: `Intervallo numerico malformato o incoerente ("${normalizedValue}").`
      });
    }
    if (unitIncompatible) {
      return base({
        unit,
        operator: 'range',
        lowerBound: low,
        upperBound: high,
        lowerBoundInclusive: true,
        upperBoundInclusive: true,
        lod: resolvedLod,
        loq: resolvedLoq,
        interpretationStatus: 'NON_INTERPRETABILE',
        isCensoredInterval: true,
        isValidForCalculation: false,
        requiresManualVerification: true,
        unclassifiedReason: `Unità di misura "${unit}" diversa da quella attesa (${options.expectedUnit}): verificare conversione.`
      });
    }
    return base({
      unit,
      operator: 'range',
      numericValue: null,
      lowerBound: low,
      upperBound: high,
      lowerBoundInclusive: true,
      upperBoundInclusive: true,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'INTERVALLO',
      isCensoredInterval: true,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  // 8b. Operatore + singolo numero esatto: (< | <= | > | >= | =)? <num>
  const opNumMatch = numericCandidateClean.match(/^(<=|>=|<|>|=)?\s*([0-9][0-9\s.,eEx×*^+-]*)$/);
  if (!opNumMatch) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: `Formato numerico/testuale malformato o non interpretabile ("${normalizedValue}").`
    });
  }

  const rawOp = (opNumMatch[1] || '=') as '<=' | '>=' | '<' | '>' | '=';
  const parsedNum = parseStrictNumericLiteral(opNumMatch[2]);
  if (parsedNum === null || !Number.isFinite(parsedNum) || parsedNum < 0) {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: `Valore numerico malformato ("${opNumMatch[2]}").`
    });
  }

  // Contraddizione: testo negativo ("non rilevato" / "assente") con numero positivo esatto > 0 senza '<'
  if ((hasExplicitNotDetected || hasExplicitQualitativeNegative) && parsedNum > 0 && rawOp !== '<' && rawOp !== '<=') {
    return base({
      unit,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: `Contraddizione tra testo negativo e valore numerico positivo ("${normalizedValue}").`
    });
  }

  if (unitIncompatible) {
    return base({
      unit,
      operator: rawOp,
      numericValue: rawOp === '=' ? parsedNum : null,
      lowerBound: rawOp === '=' || rawOp === '>' || rawOp === '>=' ? parsedNum : 0,
      upperBound: rawOp === '=' || rawOp === '<' || rawOp === '<=' ? parsedNum : null,
      lowerBoundInclusive: rawOp === '>' ? false : true,
      upperBoundInclusive: rawOp === '<' ? false : rawOp === '=' || rawOp === '<=' ? true : null,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'NON_INTERPRETABILE',
      isCensoredInterval: rawOp !== '=',
      isValidForCalculation: false,
      requiresManualVerification: true,
      unclassifiedReason: `Unità di misura "${unit}" diversa da quella attesa (${options.expectedUnit}): verificare conversione prima della classificazione.`
    });
  }

  if (rawOp === '<') {
    if (parsedNum === 0) {
      return base({
        unit,
        lod: resolvedLod,
        loq: resolvedLoq,
        interpretationStatus: 'NON_INTERPRETABILE',
        isValidForCalculation: false,
        requiresManualVerification: true,
        unclassifiedReason: 'Espressione "< 0" non fisicamente ammissibile per una concentrazione.'
      });
    }
    return base({
      unit,
      operator: '<',
      numericValue: null,
      lowerBound: 0,
      lowerBoundInclusive: true,
      upperBound: parsedNum,
      upperBoundInclusive: false,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'MINORE_SOGLIA',
      isCensoredInterval: true,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  if (rawOp === '<=') {
    return base({
      unit,
      operator: '<=',
      numericValue: null,
      lowerBound: 0,
      lowerBoundInclusive: true,
      upperBound: parsedNum,
      upperBoundInclusive: true,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'MINORE_UGUALE_SOGLIA',
      isCensoredInterval: true,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  if (rawOp === '>') {
    return base({
      unit,
      operator: '>',
      numericValue: null,
      lowerBound: parsedNum,
      lowerBoundInclusive: false,
      upperBound: null,
      upperBoundInclusive: null,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'MAGGIORE_SOGLIA',
      isCensoredInterval: true,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  if (rawOp === '>=') {
    return base({
      unit,
      operator: '>=',
      numericValue: null,
      lowerBound: parsedNum,
      lowerBoundInclusive: true,
      upperBound: null,
      upperBoundInclusive: null,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'MAGGIORE_UGUALE_SOGLIA',
      isCensoredInterval: true,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  // Exact value or zero
  if (parsedNum === 0) {
    return base({
      unit,
      operator: '=',
      numericValue: 0,
      lowerBound: 0,
      lowerBoundInclusive: true,
      upperBound: 0,
      upperBoundInclusive: true,
      lod: resolvedLod,
      loq: resolvedLoq,
      interpretationStatus: 'VALORE_ZERO',
      isCensoredInterval: false,
      isValidForCalculation: true,
      requiresManualVerification: false,
      unclassifiedReason: null
    });
  }

  return base({
    unit,
    operator: '=',
    numericValue: parsedNum,
    lowerBound: parsedNum,
    lowerBoundInclusive: true,
    upperBound: parsedNum,
    upperBoundInclusive: true,
    lod: resolvedLod,
    loq: resolvedLoq,
    interpretationStatus: 'VALORE_ESATTO',
    isCensoredInterval: false,
    isValidForCalculation: true,
    requiresManualVerification: false,
    unclassifiedReason: null
  });
}

function mapInterpretationToLegacyStatus(
  reading: ParsedAnalyticalReading
): AnalyticalLegacyStatus {
  switch (reading.interpretationStatus) {
    case 'DATO_MANCANTE':
      return 'EMPTY';
    case 'IN_ATTESA':
      return 'IN_ATTESA';
    case 'NON_DETERMINATO':
      return 'UNDETERMINED';
    case 'NON_INTERPRETABILE':
    case 'CENSURATO_LOD_IGNOTO':
      return 'UNINTERPRETABLE';
    case 'VALORE_ZERO':
    case 'NON_RILEVATO':
    case 'NEGATIVO_QUALITATIVO':
      return 'VALID_ND';
    case 'MINORE_SOGLIA':
    case 'MINORE_UGUALE_SOGLIA':
    case 'CENSURATO_LOD_NOTO':
      return 'VALID_LT';
    case 'VALORE_ESATTO':
    case 'INTERVALLO':
      return 'VALID_EXACT';
    case 'MAGGIORE_SOGLIA':
    case 'MAGGIORE_UGUALE_SOGLIA':
      return 'VALID_GT';
    case 'POSITIVO_QUALITATIVO':
      return 'VALID_QUALITATIVE_POSITIVE';
  }
}

/**
 * Parsing centralizzato per riga Legionella.
 * NON utilizza MAI esitoConformita memorizzato in precedenza come fonte primaria
 * quando valoreRilevato è vuoto o modificato.
 */
export function parseLegionellaSampleReading(
  row: LegionellaSamplingRow,
  options?: { metodoLoDUfcL?: number | null; tableId?: AnalyticalTableId }
): ParsedLegionellaSampleReading {
  const rowLod =
    typeof row.metodoLoDUfcL === 'number' && Number.isFinite(row.metodoLoDUfcL) && row.metodoLoDUfcL > 0
      ? row.metodoLoDUfcL
      : options?.metodoLoDUfcL ?? null;
  const rowLoq =
    typeof row.metodoLoQUfcL === 'number' && Number.isFinite(row.metodoLoQUfcL) && row.metodoLoQUfcL > 0
      ? row.metodoLoQUfcL
      : null;

  const parsed = parseAnalyticalReading(row.valoreRilevato || '', {
    lod: rowLod,
    loq: rowLoq,
    expectedUnit: 'UFC/L',
    tableId: options?.tableId
  });

  const legacyStatus = mapInterpretationToLegacyStatus(parsed);
  let effectiveForBandUfcL: number | null = null;
  if (parsed.interpretationStatus === 'VALORE_ZERO') {
    effectiveForBandUfcL = 0;
  } else if (parsed.interpretationStatus === 'VALORE_ESATTO') {
    effectiveForBandUfcL = parsed.numericValue;
  } else if (parsed.interpretationStatus === 'MAGGIORE_SOGLIA' && parsed.lowerBound !== null) {
    effectiveForBandUfcL = parsed.lowerBound + 1;
  } else if (parsed.interpretationStatus === 'MAGGIORE_UGUALE_SOGLIA' && parsed.lowerBound !== null) {
    effectiveForBandUfcL = parsed.lowerBound;
  } else if (
    (parsed.interpretationStatus === 'MINORE_SOGLIA' ||
      parsed.interpretationStatus === 'MINORE_UGUALE_SOGLIA' ||
      parsed.interpretationStatus === 'CENSURATO_LOD_NOTO') &&
    parsed.upperBound !== null
  ) {
    effectiveForBandUfcL = parsed.upperBound;
  } else if (parsed.interpretationStatus === 'INTERVALLO' && parsed.upperBound !== null) {
    effectiveForBandUfcL = parsed.upperBound;
  }

  return {
    ...parsed,
    row,
    status: legacyStatus,
    upperBoundUfcL: parsed.upperBound,
    lodUfcL: parsed.lod,
    loqUfcL: parsed.loq,
    effectiveForBandUfcL,
    rawNormalized: parsed.normalizedValue.toLowerCase()
  };
}

interface ParsedThresholdConstraint {
  operator: 'LT' | 'LTE';
  value: number | null;
  hasLod: boolean;
}

export function parseThresholdConstraintFromLimitString(
  limiteStr: string | undefined,
  fallback: number,
  isLead?: boolean
): ParsedThresholdConstraint {
  if (!limiteStr || !limiteStr.trim()) {
    return { operator: 'LTE', value: fallback, hasLod: false };
  }
  const lower = limiteStr.toLowerCase().replace(/≤/g, '<=');
  const hasLod = /\blod\b|\bl\.o\.d\.\b|rilevabilit/.test(lower);
  const operator: 'LT' | 'LTE' = isLead
    ? 'LTE'
    : lower.includes('<=')
    ? 'LTE'
    : lower.includes('<')
    ? 'LT'
    : 'LTE';

  const normalizedMatch = limiteStr.match(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+[.,]?\d*)/);
  if (!normalizedMatch) {
    return {
      operator,
      value: hasLod ? null : fallback,
      hasLod
    };
  }
  const parsed = parseStrictNumericLiteral(normalizedMatch[1]);
  return {
    operator,
    value: parsed !== null && parsed > 0 ? parsed : fallback,
    hasLod
  };
}

/**
 * Valuta la conformità di un singolo campione rispetto al CRITERIO TECNICO/NORMATIVO (Livello B).
 * Le soglie interne di allerta (Livello C) NON modificano questo esito.
 */
export function evaluateSampleConformity(
  valore: string,
  limiteStr?: string,
  isLead?: boolean,
  _thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS,
  options?: { lod?: number | null; loq?: number | null; referenceDate?: string | null }
): SampleConformityOutcome {
  void _thresholds;
  const fallback = isLead
    ? resolveLeadNormativeCriterion(options?.referenceDate).valoreParametricoUgL
    : 100;
  const constraint = parseThresholdConstraintFromLimitString(limiteStr, fallback, isLead);
  const reading = parseAnalyticalReading(valore, {
    lod: options?.lod ?? (constraint.hasLod ? constraint.value : null),
    loq: options?.loq ?? null,
    expectedUnit: isLead ? 'µg/L' : 'UFC/L'
  });

  switch (reading.interpretationStatus) {
    case 'DATO_MANCANTE':
      return '';
    case 'IN_ATTESA':
      return 'in_attesa';
    case 'NON_DETERMINATO':
    case 'NON_INTERPRETABILE':
      return 'verifica_manuale';
    case 'CENSURATO_LOD_IGNOTO':
      // Senza LoD numerico noto non è determinabile quantitativamente
      return 'verifica_manuale';
    case 'VALORE_ZERO':
    case 'NON_RILEVATO':
    case 'NEGATIVO_QUALITATIVO':
      return 'conforme';
    case 'POSITIVO_QUALITATIVO':
      return 'superamento';
    default:
      break;
  }

  // Confronto rigoroso basato su intervallo [L, U] rispetto alla regione conforme [0, limit] (LTE) o [0, limit) (LT)
  if (constraint.hasLod && constraint.value === null) {
    // Criterio "< LoD" senza valore numerico di LoD esplicito nel limite
    if (reading.interpretationStatus === 'VALORE_ESATTO') {
      return (reading.numericValue ?? 0) > 0 ? 'superamento' : 'conforme';
    }
    if (
      reading.interpretationStatus === 'MAGGIORE_SOGLIA' ||
      reading.interpretationStatus === 'MAGGIORE_UGUALE_SOGLIA'
    ) {
      return (reading.lowerBound ?? 0) > 0 || reading.lowerBoundInclusive === false
        ? 'superamento'
        : 'verifica_manuale';
    }
    if (
      reading.interpretationStatus === 'MINORE_SOGLIA' ||
      reading.interpretationStatus === 'MINORE_UGUALE_SOGLIA' ||
      reading.interpretationStatus === 'CENSURATO_LOD_NOTO'
    ) {
      if (reading.upperBound !== null && reading.upperBound > 100) {
        return 'verifica_manuale';
      }
      return reading.interpretationStatus === 'CENSURATO_LOD_NOTO' ? 'conforme' : 'verifica_manuale';
    }
    return 'verifica_manuale';
  }

  const activeLeadCriterion = isLead ? resolveLeadNormativeCriterion(options?.referenceDate) : null;
  const rawLimitVal = constraint.value ?? fallback;
  const limitVal =
    isLead && activeLeadCriterion?.dataRiferimentoVerificata
      ? Math.min(rawLimitVal, activeLeadCriterion.valoreParametricoUgL)
      : rawLimitVal;
  const limitInclusive = constraint.operator === 'LTE';

  // Helper: check if value v is inside compliant region
  const isPointCompliant = (v: number): boolean => (limitInclusive ? v <= limitVal : v < limitVal);

  if (reading.interpretationStatus === 'VALORE_ESATTO' && reading.numericValue !== null) {
    return isPointCompliant(reading.numericValue) ? 'conforme' : 'superamento';
  }

  // Censored upper bound [0, U) or [0, U]
  if (
    (reading.interpretationStatus === 'MINORE_SOGLIA' ||
      reading.interpretationStatus === 'MINORE_UGUALE_SOGLIA' ||
      reading.interpretationStatus === 'CENSURATO_LOD_NOTO') &&
    reading.upperBound !== null
  ) {
    const ub = reading.upperBound;
    const ubInc = reading.upperBoundInclusive === true;
    // Entire interval [0, ub] or [0, ub) contained in [0, limitVal] or [0, limitVal)?
    if (ub < limitVal) return 'conforme';
    if (ub === limitVal) {
      if (limitInclusive || !ubInc) return 'conforme';
      // ≤ 100 vs < 100: could be 100 (superamento) or < 100 (conforme)
      return 'verifica_manuale';
    }
    // ub > limitVal (e.g. < 500 vs ≤ 100, or < 100 vs < LoD 10): crosses threshold!
    return 'verifica_manuale';
  }

  // Censored lower bound (L, +∞) or [L, +∞)
  if (
    (reading.interpretationStatus === 'MAGGIORE_SOGLIA' ||
      reading.interpretationStatus === 'MAGGIORE_UGUALE_SOGLIA') &&
    reading.lowerBound !== null
  ) {
    const lb = reading.lowerBound;
    const lbInc = reading.lowerBoundInclusive === true;
    // Entire interval strictly outside compliant region?
    if (lb > limitVal) return 'superamento';
    if (lb === limitVal) {
      // > 100 vs ≤ 100 -> strictly > 100 -> superamento
      // >= 100 vs < 100 -> >= 100 -> superamento
      // >= 100 vs ≤ 100 -> includes 100 (conforme) and > 100 (superamento) -> verifica_manuale
      if (!lbInc || !limitInclusive) return 'superamento';
      return 'verifica_manuale';
    }
    // lb < limitVal (e.g. > 50 vs ≤ 100): could be 80 (conforme) or 500 (superamento)
    return 'verifica_manuale';
  }

  // Explicit closed range [L, U]
  if (
    reading.interpretationStatus === 'INTERVALLO' &&
    reading.lowerBound !== null &&
    reading.upperBound !== null
  ) {
    if (isPointCompliant(reading.upperBound)) return 'conforme';
    if (!isPointCompliant(reading.lowerBound)) return 'superamento';
    return 'verifica_manuale';
  }

  return 'verifica_manuale';
}

/**
 * LIVELLO C — Valuta separatamente gli avvisi di soglia interna di allerta per Legionella.
 * Non modifica mai fasce, prevalenze o conformità tecnico-normative (Livello B).
 */
export function evaluateLegionellaInternalAlerts(
  rows: LegionellaSamplingRow[],
  tabellaRiferimento: string,
  repartiCritici: string | undefined,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): InternalThresholdAlert[] {
  const internal = getInternalLegionellaAlertLimit(tabellaRiferimento, repartiCritici, thresholds);
  const alerts: InternalThresholdAlert[] = [];

  for (const row of rows || []) {
    if (!row.valoreRilevato || !row.valoreRilevato.trim()) continue;
    const parsed = parseAnalyticalReading(row.valoreRilevato, {
      lod: row.metodoLoDUfcL ?? null,
      loq: row.metodoLoQUfcL ?? null,
      expectedUnit: 'UFC/L'
    });
    if (!parsed.isValidForCalculation) continue;

    let triggered = false;
    if (parsed.interpretationStatus === 'VALORE_ESATTO' && parsed.numericValue !== null) {
      triggered = parsed.numericValue >= internal.thresholdUfcL;
    } else if (
      (parsed.interpretationStatus === 'MAGGIORE_SOGLIA' ||
        parsed.interpretationStatus === 'MAGGIORE_UGUALE_SOGLIA') &&
      parsed.lowerBound !== null
    ) {
      triggered = parsed.lowerBound >= internal.thresholdUfcL;
    } else if (parsed.interpretationStatus === 'INTERVALLO' && parsed.upperBound !== null) {
      triggered = parsed.upperBound >= internal.thresholdUfcL;
    }

    if (triggered) {
      alerts.push({
        sampleId: row.id,
        puntoPrelievo: row.puntoPrelievo || 'Punto di prelievo',
        parametro: 'LEGIONELLA',
        valoreOriginale: parsed.rawValue,
        sogliaInternaLabel: internal.label,
        messaggio: `Avviso soglia interna gestionale (${row.puntoPrelievo || 'Punto prelievo'}): valore "${parsed.rawValue}" raggiunge/supera la soglia interna configurata (${internal.thresholdUfcL.toLocaleString('it-IT')} UFC/L).`,
        notaSeparazione:
          'Avviso gestionale interno (Livello C): non modifica la classificazione, le fasce quantitative né la prevalenza delle Linee Guida 2015 (Livello B).'
      });
    }
  }

  return alerts;
}

function parseReferenceDateToIso(dateStr?: string | null): string | null {
  const raw = (dateStr || '').trim();
  if (!raw) return null;

  // ISO YYYY-MM-DD (optionally with timestamp)
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    return null;
  }

  // Italian DD/MM/YYYY or DD-MM-YYYY
  const itMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (itMatch) {
    const d = Number(itMatch[1]);
    const m = Number(itMatch[2]);
    const y = Number(itMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100) {
      return `${itMatch[3]}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * Risolve il criterio normativo vigente per il Piombo (Pb) verificando la data di riferimento
 * rispetto al termine transitorio del 12 gennaio 2036 (D.Lgs. 18/2023 All. I Parte B / D.Lgs. 102/2025).
 */
export function resolveLeadNormativeCriterion(
  referenceDateStr?: string | null
): LeadNormativeCriterion {
  const parsedIso = parseReferenceDateToIso(referenceDateStr);
  if (!parsedIso) {
    return {
      ...LEAD_NORMATIVE_CRITERIA.TRANSITIONAL_UNTIL_2036,
      dataRiferimentoUtilizzata: null,
      dataRiferimentoVerificata: false,
      regimeTransitorioAttivo: true
    };
  }

  const isPostTransition = parsedIso >= LEAD_NORMATIVE_CRITERIA.DEFINITIVE_FROM_2036.dataFineTransitorioIso;
  if (isPostTransition) {
    return {
      ...LEAD_NORMATIVE_CRITERIA.DEFINITIVE_FROM_2036,
      dataRiferimentoUtilizzata: parsedIso,
      dataRiferimentoVerificata: true,
      regimeTransitorioAttivo: false
    };
  }

  return {
    ...LEAD_NORMATIVE_CRITERIA.TRANSITIONAL_UNTIL_2036,
    dataRiferimentoUtilizzata: parsedIso,
    dataRiferimentoVerificata: true,
    regimeTransitorioAttivo: true
  };
}

/**
 * Valutazione del campionamento Piombo (Pb) secondo D.Lgs. 18/2023 All. I Parte B & D.Lgs. 102/2025.
 * - Usa SEMPRE il valore analitico originale (valoreRilevatoUgL) come fonte primaria (mai esitoConformita obsoleto).
 * - Esclude dal calcolo campioni vuoti, in attesa, non determinati e non interpretabili.
 * - Verifica l'applicabilità temporale del valore parametrico (10 µg/L fino al 12/01/2036; 5 µg/L dal 12/01/2036).
 * - Non è influenzata dalle soglie interne di allerta personalizzate.
 */
export function calculateLeadAssessment(
  rows: LeadSamplingRow[],
  options?: LeadAssessmentOptions
): LeadSamplingAssessment {
  const effectiveRefDate =
    options?.referenceDate ||
    (rows || []).find((r) => r.dataPrelievo && r.dataPrelievo.trim())?.dataPrelievo ||
    null;
  const criterioNormativo = resolveLeadNormativeCriterion(effectiveRefDate);

  const activeRows = (rows || []).filter(
    (r) =>
      (r.puntoPrelievo && r.puntoPrelievo.trim() !== '') ||
      (r.valoreRilevatoUgL && r.valoreRilevatoUgL.trim() !== '')
  );

  if (activeRows.length === 0) {
    return {
      totaleCampioni: 0,
      campioniValidi: 0,
      campioniConformi: 0,
      campioniSuperamento: 0,
      campioniInAttesa: 0,
      campioniNonInterpretabili: 0,
      campioniDaVerificare: 0,
      esitoGlobale: 'NESSUN_CAMPIONE',
      richiedeVerificaManuale: false,
      dettagliCritici: [],
      avvertenze: [],
      criterioNormativo
    };
  }

  let validi = 0;
  let conformi = 0;
  let superamenti = 0;
  let inAttesa = 0;
  let nonInterpretabili = 0;
  let daVerificare = 0;
  let hasStoredObsoleteLimit = false;
  let hasUnverifiedDateBorderline5to10 = false;
  let hasTransitionalAttention5to10 = false;

  const dettagliCritici: string[] = [];
  const avvertenze: string[] = [];

  for (const r of activeRows) {
    const rowCriterion = r.dataPrelievo
      ? resolveLeadNormativeCriterion(r.dataPrelievo)
      : criterioNormativo;

    const rawVal = (r.valoreRilevatoUgL || '').trim();
    const parsed = parseAnalyticalReading(rawVal, {
      lod: r.metodoLoDUgL ?? null,
      loq: r.metodoLoQUgL ?? null,
      expectedUnit: 'µg/L'
    });

    if (parsed.interpretationStatus === 'DATO_MANCANTE') {
      // Campo vuoto non può essere conforme o superamento anche se conserva esitoConformita obsoleto
      continue;
    }

    if (parsed.interpretationStatus === 'IN_ATTESA') {
      inAttesa++;
      continue;
    }

    if (
      parsed.interpretationStatus === 'NON_DETERMINATO' ||
      parsed.interpretationStatus === 'NON_INTERPRETABILE' ||
      parsed.interpretationStatus === 'CENSURATO_LOD_IGNOTO'
    ) {
      nonInterpretabili++;
      avvertenze.push(
        `${r.puntoPrelievo || 'Punto Piombo'}: risultato "${parsed.rawValue}" non interpretabile/non determinato (${parsed.unclassifiedReason || 'verifica manuale richiesta'}).`
      );
      continue;
    }

    // Verifica applicabilità del limite memorizzato nella riga rispetto al limite normativo vigente alla data
    const storedConstraint = r.limiteUgL
      ? parseThresholdConstraintFromLimitString(r.limiteUgL, rowCriterion.valoreParametricoUgL, true)
      : null;
    const storedVal = storedConstraint?.value ?? null;

    if (storedVal !== null && storedVal > rowCriterion.valoreParametricoUgL) {
      hasStoredObsoleteLimit = true;
    }

    // Il limite normativo applicabile non può essere allentato da un valore memorizzato superiore (es. 10 µg/L dopo il 12/01/2036)
    const applicableLimitUgL =
      storedVal !== null && storedVal > 0 && storedVal < rowCriterion.valoreParametricoUgL
        ? storedVal
        : rowCriterion.valoreParametricoUgL;

    const esito = evaluateSampleConformity(rawVal, `${applicableLimitUgL} µg/L`, true, DEFAULT_ALERT_THRESHOLDS, {
      lod: r.metodoLoDUgL ?? null,
      loq: r.metodoLoQUgL ?? null,
      referenceDate: r.dataPrelievo || effectiveRefDate
    });

    if (esito === 'verifica_manuale') {
      daVerificare++;
      avvertenze.push(
        `${r.puntoPrelievo || 'Punto Piombo'}: valore "${parsed.rawValue}" a cavallo del limite normativo (≤ ${applicableLimitUgL} µg/L): richiesta verifica manuale.`
      );
      continue;
    }

    // Controllo fascia critica 5–10 µg/L in assenza di data di riferimento verificata
    const probeVal =
      parsed.numericValue ??
      (parsed.interpretationStatus === 'INTERVALLO' ? parsed.upperBound : null);
    if (
      !rowCriterion.dataRiferimentoVerificata &&
      probeVal !== null &&
      probeVal > LEAD_NORMATIVE_CRITERIA.DEFINITIVE_FROM_2036.valoreParametricoUgL &&
      probeVal <= LEAD_NORMATIVE_CRITERIA.TRANSITIONAL_UNTIL_2036.valoreParametricoUgL
    ) {
      hasUnverifiedDateBorderline5to10 = true;
      daVerificare++;
      avvertenze.push(
        `${r.puntoPrelievo || 'Punto Piombo'}: valore ${probeVal} µg/L compreso tra 5 e 10 µg/L senza data di riferimento verificata — la conformità dipende dall'applicabilità del regime transitorio (fino al 12/01/2036) vs definitivo (5 µg/L).`
      );
      continue;
    }

    validi++;
    if (esito === 'superamento') {
      superamenti++;
      dettagliCritici.push(
        `${r.puntoPrelievo || 'Punto Piombo'}: ${parsed.rawValue} (limite normativo applicabile ≤ ${applicableLimitUgL} µg/L — ${rowCriterion.versione})`
      );
    } else if (esito === 'conforme') {
      conformi++;
      if (
        rowCriterion.regimeTransitorioAttivo &&
        probeVal !== null &&
        probeVal > rowCriterion.valoreTargetFuturoUgL &&
        probeVal <= rowCriterion.valoreParametricoUgL
      ) {
        hasTransitionalAttention5to10 = true;
      }
    }
  }

  if (!criterioNormativo.dataRiferimentoVerificata && activeRows.length > 0) {
    avvertenze.push(
      'Data di riferimento del sopralluogo/campionamento non specificata: il valore parametrico transitorio di 10 µg/L (D.Lgs. 18/2023 All. I Parte B, fino al 12/01/2036) va confermato manualmente rispetto alla data effettiva del prelievo e alle eventuali disposizioni applicabili.'
    );
  }
  if (hasStoredObsoleteLimit) {
    avvertenze.push(
      `Almeno una riga riportava un limite memorizzato superiore al valore parametrico vigente (${criterioNormativo.valoreParametricoUgL} µg/L — ${criterioNormativo.versione}): la valutazione ha applicato il criterio normativo vigente.`
    );
  }
  if (hasTransitionalAttention5to10) {
    avvertenze.push(
      'Almeno un campione conforme al limite transitorio vigente (≤ 10 µg/L) supera già il valore parametrico definitivo di 5 µg/L previsto entro il 12/01/2036: programmare misure preventive/sostituzione materiali.'
    );
  }

  let esitoGlobale: LeadSamplingAssessment['esitoGlobale'] = 'NESSUN_CAMPIONE';
  if (superamenti > 0) {
    esitoGlobale = 'SUPERAMENTO';
  } else if (nonInterpretabili > 0 || daVerificare > 0 || hasUnverifiedDateBorderline5to10) {
    esitoGlobale = 'VERIFICA_MANUALE';
  } else if (validi > 0) {
    esitoGlobale = 'CONFORME';
  } else if (inAttesa > 0) {
    esitoGlobale = 'IN_ATTESA';
  }

  const richiedeVerificaManuale =
    nonInterpretabili > 0 ||
    daVerificare > 0 ||
    hasUnverifiedDateBorderline5to10 ||
    hasStoredObsoleteLimit ||
    (!criterioNormativo.dataRiferimentoVerificata && validi > 0);

  const motivoVerificaManuale = richiedeVerificaManuale
    ? avvertenze[0] || 'Richiesta verifica manuale del criterio normativo e dei risultati Piombo.'
    : undefined;

  return {
    totaleCampioni: activeRows.length,
    campioniValidi: validi,
    campioniConformi: conformi,
    campioniSuperamento: superamenti,
    campioniInAttesa: inAttesa,
    campioniNonInterpretabili: nonInterpretabili,
    campioniDaVerificare: daVerificare,
    esitoGlobale,
    richiedeVerificaManuale,
    motivoVerificaManuale,
    dettagliCritici,
    avvertenze,
    criterioNormativo
  };
}

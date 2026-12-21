/**
 * Unico punto in cui il testo scritto dal tecnico diventa un numero.
 *
 * Diagnosi, schede, calcolo dei punti, relazione e gestione leggono le misure da qui: la stessa
 * cella non può valere 45 in un capitolo ed essere «assente» in un altro. Un testo che non è una
 * misura (intervallo, lettere, input a metà) non viene interpretato: resta scritto e viene segnalato.
 */
export type MeasureState = 'vuoto' | 'valido' | 'censurato' | 'non_misurabile' | 'incompleto' | 'non_valido';
export type MeasureOperator = '<' | '≤' | '>' | '≥';

export interface Measure {
  state: MeasureState;
  /** Valore pieno, mai arrotondato. Nelle misure con «<» o «>» è il limite scritto. */
  value: number | null;
  op?: MeasureOperator;
}

const UNIT = /\s*(°\s*[cf]|gradi|l\/min|litri\/min|mg\/l|µg\/l|ug\/l|µs\/cm|us\/cm|bar|ore|h|l|n°)$/i;
const NOT_MEASURED = /^(n\.?\s?m\.?|n\.?\s?d\.?|non (misurabil|misurat|rilevat|disponibil|accessibil|eseguit)[a-z]*)$/i;

export function readMeasure(raw: string | number | null | undefined): Measure {
  const text = String(raw ?? '').trim();
  if (!text) return { state: 'vuoto', value: null };
  if (NOT_MEASURED.test(text)) return { state: 'non_misurabile', value: null };
  let body = text.replace(UNIT, '').trim().replace(/<=|=</, '≤').replace(/>=|=>/, '≥');
  const op = /^[<>≤≥]/.exec(body)?.[0] as MeasureOperator | undefined;
  if (op) body = body.slice(1).trim();
  body = body.replace(/^\+/, '').replace(',', '.');
  if (/^-?\d+(\.\d+)?$/.test(body)) return { state: op ? 'censurato' : 'valido', value: Number(body), ...(op ? { op } : {}) };
  if (/^-?(\d+\.)?$/.test(body)) return { state: 'incompleto', value: null };
  return { state: 'non_valido', value: null };
}

/** Il numero, solo quando la cella contiene una misura piena. */
export function measureValue(raw: string | number | null | undefined): number | null {
  const m = readMeasure(raw);
  return m.state === 'valido' ? m.value : null;
}

/** È sotto il limite? `null` quando il dato non basta a dirlo (vuoto, illeggibile, «<60» rispetto a 50). */
export function isBelow(m: Measure, limit: number): boolean | null {
  if (m.value === null) return null;
  if (m.op === '<') return m.value <= limit ? true : null;
  if (m.op === '≤') return m.value < limit ? true : null;
  if (m.op) return m.value >= limit ? false : null;
  return m.value < limit;
}

/** È sopra il limite? `null` quando il dato non basta a dirlo. */
export function isAbove(m: Measure, limit: number): boolean | null {
  if (m.value === null) return null;
  if (m.op === '>') return m.value >= limit ? true : null;
  if (m.op === '≥') return m.value > limit ? true : null;
  if (m.op) return m.value <= limit ? false : null;
  return m.value > limit;
}

/** Differenza senza residui binari (55,1 − 48,3 = 6,8), senza ridurre i decimali significativi. */
export function measureDelta(a: string | undefined, b: string | undefined): number | null {
  const x = measureValue(a), y = measureValue(b);
  return x === null || y === null ? null : Number((x - y).toFixed(6));
}

export function formatMeasure(m: Measure): string {
  return m.value === null ? '' : `${m.op ? m.op + ' ' : ''}${String(m.value).replace('.', ',')}`;
}

/** Perché la cella non è utilizzabile nei calcoli; '' se è vuota, misurata o dichiarata non misurabile. */
export function measureProblem(raw: string | undefined, range?: { min: number; max: number; unit: string }): string {
  const m = readMeasure(raw);
  if (m.state === 'incompleto') return 'valore incompleto';
  if (m.state === 'non_valido') return 'valore non leggibile come misura singola';
  if (range && m.value !== null && (m.value < range.min || m.value > range.max)) return `valore fuori dal campo plausibile ${range.min}-${range.max} ${range.unit}`;
  return '';
}

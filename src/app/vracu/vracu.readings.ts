import { isAbove, isBelow, readMeasure, type Measure } from './vracu.measure';
import type { AlertThresholdsPreferences, ReviewTarget, TempMeasurementRow, VracuChecklistData } from './vracu.types';

export type ControlPointKind = 'terminale' | 'accumulo' | 'ricircolo' | 'altro';

/**
 * Che cosa misura una riga di 8.1. La tabella raccoglie anche accumuli e colonne di ricircolo:
 * non sono temperature di erogazione. Il tipo scelto nella Scheda di campo prevale sul nome.
 */
export function controlPointKind(d: VracuChecklistData, row: Pick<TempMeasurementRow, 'id' | 'puntoControllo'>): ControlPointKind {
  const point = d.schedaCampo?.punti.find((p) => p.righe.temperatura === row.id);
  if (point?.tipo) {
    if (point.tipo === 'fondo_bollitore' || point.tipo === 'serbatoio_afs') return 'accumulo';
    if (point.tipo === 'ritorno_ricircolo') return 'ricircolo';
    return point.tipo === 'mandata_acs' || point.tipo === 'consegna' ? 'altro' : 'terminale';
  }
  const name = (row.puntoControllo || '').toLowerCase();
  if (/lavab|docc|bidet|lavell|vasca|rubinett|erogator|terminal|bagn|\bwc\b|cucina|fontanell/.test(name)) return 'terminale';
  if (/ricircol|\britorno\b|base (della )?colonna/.test(name)) return 'ricircolo';
  if (/bollitor|accumul|\bboiler|serbatoi/.test(name)) return 'accumulo';
  if (/\bmandata\b|punto di consegna|\bcontatore\b/.test(name)) return 'altro';
  return 'terminale';
}

/** Una temperatura registrata in Sez. 8, con il punto e il tipo di punto a cui si riferisce. */
export interface TemperatureReading {
  id: string;
  table: '8.1' | '8.6' | '8.7';
  kind: ControlPointKind;
  circuit: 'ACS' | 'AFS';
  name: string;
  raw: string;
  measure: Measure;
  /** Tempo di scorrimento annotato (solo 8.1). */
  flow: string;
  fondo: boolean;
  /** Il punto è un bollitore: la lettura AFS presa lì non riguarda un serbatoio di acqua fredda. */
  bollitore: boolean;
}

/** Cella in cui è scritta la misura. */
export const readingTarget = (r: TemperatureReading): ReviewTarget => ({
  sectionId: 'sec-8',
  targetId: r.table === '8.6' ? `cross-ritorno-${r.id}` : r.table === '8.7' ? `cross-accumulo-${r.id}` : `cross-temp-${r.circuit.toLowerCase()}-${r.id}`,
  label: `${r.table} · ${r.name} · ${r.raw} °C`
});

/** Tutte le temperature della Sez. 8. Calcoli, controlli e relazione partono da questo elenco. */
export function temperatureReadings(d: VracuChecklistData): TemperatureReading[] {
  const out: TemperatureReading[] = [];
  const add = (x: Omit<TemperatureReading, 'measure' | 'raw' | 'flow' | 'bollitore'> & { bollitore?: boolean } & { raw: string | undefined; flow?: string }) => {
    const raw = (x.raw || '').trim();
    if (raw) out.push({ ...x, bollitore: !!x.bollitore, raw, flow: (x.flow || '').trim(), measure: readMeasure(raw) });
  };
  for (const row of d.temperatureRows || []) {
    const kind = controlPointKind(d, row);
    const name = (row.puntoControllo || '').trim() || 'Punto non denominato';
    const base = { id: row.id, table: '8.1' as const, kind, name, flow: row.tempoScorrimento, fondo: /fondo/i.test(name),
      bollitore: /bollitor|\bboiler|scaldac/i.test(name) || d.schedaCampo?.punti.find((p) => p.righe.temperatura === row.id)?.tipo === 'fondo_bollitore' };
    add({ ...base, circuit: 'ACS', raw: row.tempAcs });
    add({ ...base, circuit: 'AFS', raw: row.tempAfs });
  }
  if (!d.ricircoloNonPresente) {
    for (const row of d.ricircoloRows || []) {
      add({ id: row.id, table: '8.6', kind: 'ricircolo', circuit: 'ACS', name: (row.colonnaMontante || '').trim() || 'Colonna ricircolo', raw: row.tempRitorno, fondo: false });
    }
  }
  if (!d.altreMisureNonPresente) {
    (d.altreMisureRows || []).forEach((row, i) => {
      const g = (row.grandezza || '').toLowerCase();
      const afs = g.includes('stoccaggio') && g.includes('afs');
      const fondo = !afs && g.includes('fondo dell') && g.includes('accumulo');
      if (afs || fondo) add({ id: String(i), table: '8.7', kind: 'accumulo', circuit: afs ? 'AFS' : 'ACS', name: (row.puntoNote || '').trim() || 'Accumulo', raw: row.valoreRilevato, fondo });
    });
  }
  return out;
}

/** Soglia interna di allerta pertinente al tipo di punto: un accumulo non si giudica come un rubinetto. */
export function alertLimit(r: Pick<TemperatureReading, 'kind' | 'circuit'>, t: AlertThresholdsPreferences): number {
  if (r.circuit === 'AFS') return t.afsMaxC;
  return r.kind === 'accumulo' ? t.acsAccumuloMinC : r.kind === 'ricircolo' ? t.acsRicircoloMinC : t.acsErogazioneMinC;
}

/** `true` fuori soglia, `false` in soglia, `null` se il dato non permette il confronto. */
export function outOfAlert(r: Pick<TemperatureReading, 'kind' | 'circuit' | 'measure'>, t: AlertThresholdsPreferences): boolean | null {
  return (r.circuit === 'AFS' ? isAbove : isBelow)(r.measure, alertLimit(r, t));
}

/** Confronto di una cella della tabella 8.1. `null` anche per una cella vuota. */
export function rowOutOfAlert(d: VracuChecklistData, row: TempMeasurementRow, circuit: 'ACS' | 'AFS', t: AlertThresholdsPreferences): boolean | null {
  return outOfAlert({ kind: controlPointKind(d, row), circuit, measure: readMeasure(circuit === 'ACS' ? row.tempAcs : row.tempAfs) }, t);
}

/** Ritorno di ricircolo sotto soglia. Senza misura vale l'esito scelto a mano dal tecnico. */
export function returnOutOfAlert(row: { tempRitorno?: string; esito?: string }, t: AlertThresholdsPreferences): boolean | null {
  const m = readMeasure(row.tempRitorno);
  if (m.state !== 'vuoto') return isBelow(m, t.acsRicircoloMinC);
  return row.esito === 'CRITICO_LT_50' ? true : row.esito === 'CONFORME_GE_50' ? false : null;
}

/**
 * Il fondo dell'accumulo ACS non è misurabile (B4 = No) e nessuna misura di stoccaggio è registrata: un «No» a B5 o
 * FR.AC.7 dice che il requisito non è dimostrato, non che l'acqua è sotto i 60 °C.
 */
export function storageUnmeasured(d: VracuChecklistData): boolean {
  return d.sez7Answers?.['B4']?.risposta === 'NO'
    && !temperatureReadings(d).some((r) => r.kind === 'accumulo' && r.circuit === 'ACS' && r.measure.value !== null);
}

export const STORAGE_UNMEASURED_NOTE = 'Temperatura al fondo dell’accumulo non misurabile: il rispetto dei 60 °C non è dimostrato. La risposta non attesta una temperatura inferiore.';

/** Precisazione da stampare accanto a un «No» sullo stoccaggio dato senza misura. */
export function unmeasuredNoNote(d: VracuChecklistData, code: string): string {
  const s7 = d.sez7Answers?.['B5'], fr = d.frAnswers?.['FR.AC.7'];
  const [answer, note] = code === 'B5' ? [s7?.risposta, s7?.rilievoStatoDiFatto] : code === 'FR.AC.7' ? [fr?.risposta, fr?.note] : [];
  if (answer !== 'NO' || !storageUnmeasured(d)) return '';
  // La nota scelta tra le situazioni lo dice già
  return /non dimostrat/i.test(note || '') ? '' : STORAGE_UNMEASURED_NOTE;
}

import type { FourState } from './vracu.types';
import type { PointOfUseKind } from './vracu.plant-survey';

/**
 * Scheda di campo: elenco dei punti di campionamento e dei terminali esaminati in sopralluogo.
 *
 * Un punto conserva soltanto identità e posizione. Misure e prelievi restano nelle righe della
 * Sez. 8 (e dei miscelatori), collegate per id: il dato esiste una volta sola e si può correggere
 * indifferentemente dalla scheda o dalla sezione di destinazione.
 */

export type FieldPlantKind = 'consegna' | 'serbatoio_afs' | 'mandata_acs' | 'fondo_bollitore' | 'ritorno_ricircolo';
export type FieldPointKind = PointOfUseKind | FieldPlantKind | '';
export type FieldCircuits = 'ACS' | 'AFS' | 'ENTRAMBI' | '';
export type FieldTerminalState = 'pulito' | 'incrostato' | '';

/** Id delle righe collegate. Una riga eliminata altrove equivale a un collegamento assente. */
export interface FieldPointLinks {
  temperatura?: string;
  portata?: string;
  disinfettante?: string;
  ristagnoAcs?: string;
  ristagnoAfs?: string;
  ricircolo?: string;
  accumulo?: string;
  tmv?: string;
  legAcs?: string;
  legAfs?: string;
  piombo?: string;
}

export interface FieldPoint {
  id: string;
  codice: string;
  tipo: FieldPointKind;
  edificio: string;
  piano: string;
  zona: string;
  locale: string;
  circuiti: FieldCircuits;
  /** Zona del rilievo (Sez. 3.5) a cui il punto appartiene. */
  zonaId: string;
  statoTerminale: FieldTerminalState;
  corrosione: FourState;
  righe: FieldPointLinks;
}

export interface FieldSheet {
  punti: FieldPoint[];
}

export const PLANT_KIND_LABELS: Record<FieldPlantKind, string> = {
  consegna: 'punto di consegna',
  serbatoio_afs: 'serbatoio AFS',
  mandata_acs: 'mandata ACS',
  fondo_bollitore: 'fondo bollitore ACS',
  ritorno_ricircolo: 'ritorno ricircolo'
};

export const TERMINAL_KIND_LABELS: Record<PointOfUseKind, string> = {
  lavabo: 'lavabo',
  doccia: 'doccia',
  doccino: 'doccino',
  vasca: 'vasca',
  idromassaggio: 'vasca idromassaggio',
  bidet: 'bidet',
  lavello: 'lavello',
  lavastoviglie: 'lavastoviglie',
  lavatrice: 'lavatrice',
  macchina_ghiaccio: 'macchina del ghiaccio',
  fontanella: 'fontanella / erogatore',
  altro: 'altro punto d’uso'
};

const LINK_KEYS: (keyof FieldPointLinks)[] = [
  'temperatura', 'portata', 'disinfettante', 'ristagnoAcs', 'ristagnoAfs', 'ricircolo', 'accumulo', 'tmv', 'legAcs', 'legAfs', 'piombo'
];

export function isPlantKind(kind: FieldPointKind): kind is FieldPlantKind {
  return kind in PLANT_KIND_LABELS;
}

export function kindLabel(kind: FieldPointKind): string {
  if (!kind) return '';
  return isPlantKind(kind) ? PLANT_KIND_LABELS[kind] : TERMINAL_KIND_LABELS[kind];
}

/** Circuito implicito nel tipo di punto; '' se lo decide il tecnico. */
export function circuitsForKind(kind: FieldPointKind): FieldCircuits {
  if (kind === 'consegna' || kind === 'serbatoio_afs' || kind === 'macchina_ghiaccio' || kind === 'fontanella') return 'AFS';
  if (kind === 'mandata_acs' || kind === 'fondo_bollitore' || kind === 'ritorno_ricircolo') return 'ACS';
  if (['lavabo', 'doccia', 'doccino', 'vasca', 'idromassaggio', 'bidet', 'lavello'].includes(kind)) return 'ENTRAMBI';
  return '';
}

export function hasCircuit(p: FieldPoint, c: 'ACS' | 'AFS'): boolean {
  return p.circuiti === c || p.circuiti === 'ENTRAMBI';
}

/** Nome del punto, uguale in tutte le tabelle che lo citano. */
export function fieldPointLabel(p: FieldPoint): string {
  const place = [p.edificio, p.piano, p.zona, p.locale].map((x) => x.trim()).filter(Boolean).join(' · ');
  const kind = kindLabel(p.tipo);
  if (!place) return kind ? `${p.codice} (${kind})` : p.codice;
  return kind ? `${place} (${kind})` : place;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export function normalizeFieldSheet(raw: unknown): FieldSheet {
  const list = (raw as Partial<FieldSheet> | null | undefined)?.punti;
  if (!Array.isArray(list)) return { punti: [] };
  const seen = new Set<string>();
  return {
    punti: list.filter((p) => p && typeof p === 'object').map((p, i) => {
      let id = str(p.id) || `pc-${i + 1}`;
      while (seen.has(id)) id += '-b';
      seen.add(id);
      const righe: FieldPointLinks = {};
      for (const k of LINK_KEYS) if (str(p.righe?.[k])) righe[k] = p.righe[k];
      return {
        id,
        codice: str(p.codice) || `P${String(i + 1).padStart(2, '0')}`,
        tipo: kindLabel(p.tipo) ? p.tipo : '',
        edificio: str(p.edificio),
        piano: str(p.piano),
        zona: str(p.zona),
        locale: str(p.locale),
        circuiti: (['ACS', 'AFS', 'ENTRAMBI'] as string[]).includes(p.circuiti) ? p.circuiti : '',
        zonaId: str(p.zonaId),
        statoTerminale: p.statoTerminale === 'pulito' || p.statoTerminale === 'incrostato' ? p.statoTerminale : '',
        corrosione: p.corrosione === 'SI' || p.corrosione === 'NO' ? p.corrosione : '',
        righe
      };
    })
  };
}

/** Voci della Sez. 7 a cui risponde lo stato visivo di un terminale. */
export function terminalCheckCode(kind: FieldPointKind): 'D1' | 'D2' | null {
  if (!kind || isPlantKind(kind)) return null;
  return ['doccia', 'doccino', 'vasca', 'idromassaggio'].includes(kind) ? 'D2' : 'D1';
}

/** Note delle voci di Sez. 7 smentite dall'esame visivo dei terminali. */
export function terminalFindings(sheet: FieldSheet | undefined): Record<string, string> {
  const by: Record<string, string[]> = {};
  for (const p of sheet?.punti || []) {
    const code = terminalCheckCode(p.tipo);
    if (!code) continue;
    if (p.statoTerminale === 'incrostato') (by[code] ??= []).push(fieldPointLabel(p));
    if (p.corrosione === 'SI') (by['D9'] ??= []).push(fieldPointLabel(p));
  }
  const heads: Record<string, string> = {
    D1: 'Rompigetto con incrostazioni o annerimenti',
    D2: 'Soffioni, flessibili o rosette incrostati o non puliti',
    D9: 'Segni di usura o corrosione ai terminali'
  };
  return Object.fromEntries(Object.entries(by).map(([code, points]) => [code, `${heads[code]}: ${points.join('; ')}`]));
}

/**
 * Punti raccomandati dal piano perché nati da una criticità (T fuori soglia, ristagno) già
 * coperti dal prelievo dello stesso punto della scheda: id del punto del piano → id riga 8.8.
 */
export function fieldPlanCoverage(sheet: FieldSheet | undefined): Map<string, { ACS?: string; AFS?: string }> {
  const map = new Map<string, { ACS?: string; AFS?: string }>();
  for (const { righe: r } of sheet?.punti || []) {
    const rows = { ...(r.legAcs ? { ACS: r.legAcs } : {}), ...(r.legAfs ? { AFS: r.legAfs } : {}) };
    if (r.temperatura) map.set(`rec-crit-temp-${r.temperatura}`, rows);
    if (r.ristagnoAcs) map.set(`rec-crit-dl-${r.ristagnoAcs}`, rows);
    if (r.ristagnoAfs) map.set(`rec-crit-dl-${r.ristagnoAfs}`, rows);
  }
  return map;
}

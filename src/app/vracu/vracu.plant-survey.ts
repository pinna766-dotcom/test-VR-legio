import type { FourState } from './vracu.types';

/**
 * Rilievo strutturato della rete idrica interna (ISTISAN 22/32 § 5.3.3.1 e § 5.4.2).
 * Registra dove si trovano i componenti e che cosa alimentano: punto di consegna,
 * colonne montanti, zone servite con i loro punti d'uso, connessioni con reti non potabili.
 * Le misure già raccolte (temperature, ricircolo, rami morti, miscelatori) si collegano
 * alle zone e alle colonne per id, senza duplicare i dati.
 */

export type SurveyBasis = 'schemi_aggiornati' | 'schemi_non_aggiornati' | 'solo_sopralluogo' | '';
export type ZoneUse = 'continuo' | 'intermittente' | 'stagionale' | '';
export type ConnectionNetwork = 'antincendio' | 'piovana' | 'irrigazione' | 'riuso' | 'tecnica' | 'altro';
export type PointOfUseKind =
  | 'lavabo'
  | 'doccia'
  | 'doccino'
  | 'vasca'
  | 'idromassaggio'
  | 'bidet'
  | 'lavello'
  | 'lavastoviglie'
  | 'lavatrice'
  | 'macchina_ghiaccio'
  | 'fontanella'
  | 'altro';

export interface SurveyDelivery {
  ubicazione: string;
  contatore: FourState;
  valvolaNonRitorno: FourState;
  pressurizzazione: FourState;
  note: string;
}

export interface SurveyColumn {
  id: string;
  codice: string;
  linea: 'AFS' | 'ACS' | '';
  /** Solo ACS: la colonna ha la tubazione di ritorno. */
  ricircolata: FourState;
  /** Id del generatore (hotWater.compartiGeneratori) che alimenta la colonna ACS. */
  generatoreId: string;
  edificio: string;
  pianiServiti: string;
  /** Id della riga di Sez. 8.6 (ricircolo) con le temperature di questa colonna. */
  ricircoloRowId: string;
  note: string;
}

export interface SurveyZone {
  id: string;
  edificio: string;
  piano: string;
  nome: string;
  uso: ZoneUse;
  utenzaFragile: boolean;
  colonneIds: string[];
  puntiUso: Partial<Record<PointOfUseKind, number>>;
  rompigetto: FourState;
  filtriPuntoUso: FourState;
  /** Id di righe di Sez. 8 (temperature, rami morti) e di miscelatori TMV ubicati in questa zona. */
  rilieviIds: string[];
  note: string;
}

export interface SurveyConnection {
  id: string;
  rete: ConnectionNetwork;
  descrizione: string;
  antiriflusso: FourState;
}

export interface PlantSurvey {
  baseRilievo: SurveyBasis;
  consegna: SurveyDelivery;
  colonne: SurveyColumn[];
  zone: SurveyZone[];
  connessioni: SurveyConnection[];
}

export const POINT_OF_USE_LABELS: Record<PointOfUseKind, string> = {
  lavabo: 'lavabi',
  doccia: 'docce',
  doccino: 'doccini / bidet-doccino',
  vasca: 'vasche',
  idromassaggio: 'vasche idromassaggio',
  bidet: 'bidet',
  lavello: 'lavelli',
  lavastoviglie: 'lavastoviglie',
  lavatrice: 'lavatrici',
  macchina_ghiaccio: 'macchine del ghiaccio',
  fontanella: 'fontanelle / erogatori',
  altro: 'altri punti d’uso'
};

export const BASIS_LABELS: Record<Exclude<SurveyBasis, ''>, string> = {
  schemi_aggiornati: 'schemi idraulici aggiornati, verificati in sopralluogo',
  schemi_non_aggiornati: 'schemi idraulici disponibili ma non aggiornati, integrati dal sopralluogo',
  solo_sopralluogo: 'solo sopralluogo (schemi idraulici non disponibili)'
};

export const ZONE_USE_LABELS: Record<Exclude<ZoneUse, ''>, string> = {
  continuo: 'uso continuo',
  intermittente: 'uso intermittente',
  stagionale: 'uso stagionale'
};

export const NETWORK_LABELS: Record<ConnectionNetwork, string> = {
  antincendio: 'rete antincendio',
  piovana: 'recupero acque piovane',
  irrigazione: 'rete irrigua',
  riuso: 'acque di riuso / grigie',
  tecnica: 'impianto tecnico (caldaie, raffreddamento, lavaggi)',
  altro: 'altra rete'
};

export function createEmptyPlantSurvey(): PlantSurvey {
  return {
    baseRilievo: '',
    consegna: { ubicazione: '', contatore: '', valvolaNonRitorno: '', pressurizzazione: '', note: '' },
    colonne: [],
    zone: [],
    connessioni: []
  };
}

export function newSurveyId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSurveyColumn(linea: SurveyColumn['linea'] = 'ACS'): SurveyColumn {
  return { id: newSurveyId('col'), codice: '', linea, ricircolata: '', generatoreId: '', edificio: '', pianiServiti: '', ricircoloRowId: '', note: '' };
}

export function createSurveyZone(): SurveyZone {
  return {
    id: newSurveyId('zona'),
    edificio: '',
    piano: '',
    nome: '',
    uso: '',
    utenzaFragile: false,
    colonneIds: [],
    puntiUso: {},
    rompigetto: '',
    filtriPuntoUso: '',
    rilieviIds: [],
    note: ''
  };
}

export function createSurveyConnection(): SurveyConnection {
  return { id: newSurveyId('conn'), rete: 'antincendio', descrizione: '', antiriflusso: '' };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const four = (v: unknown): FourState => (['SI', 'NO', 'NA', 'NON_VERIFICATO', ''].includes(v as string) ? (v as FourState) : '');

/** Rende sicuro un rilievo caricato da archivio, backup o versione precedente. */
export function normalizePlantSurvey(raw: unknown): PlantSurvey {
  const base = createEmptyPlantSurvey();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<PlantSurvey>;
  const c = (r.consegna || {}) as Partial<SurveyDelivery>;
  return {
    baseRilievo: (['schemi_aggiornati', 'schemi_non_aggiornati', 'solo_sopralluogo'] as string[]).includes(r.baseRilievo as string) ? r.baseRilievo! : '',
    consegna: {
      ubicazione: str(c.ubicazione),
      contatore: four(c.contatore),
      valvolaNonRitorno: four(c.valvolaNonRitorno),
      pressurizzazione: four(c.pressurizzazione),
      note: str(c.note)
    },
    colonne: (Array.isArray(r.colonne) ? r.colonne : []).map((col) => ({
      id: str(col?.id) || newSurveyId('col'),
      codice: str(col?.codice),
      linea: col?.linea === 'AFS' || col?.linea === 'ACS' ? col.linea : '',
      ricircolata: four(col?.ricircolata),
      generatoreId: str(col?.generatoreId),
      edificio: str(col?.edificio),
      pianiServiti: str(col?.pianiServiti),
      ricircoloRowId: str(col?.ricircoloRowId),
      note: str(col?.note)
    })),
    zone: (Array.isArray(r.zone) ? r.zone : []).map((z) => {
      const puntiUso: Partial<Record<PointOfUseKind, number>> = {};
      for (const key of Object.keys(POINT_OF_USE_LABELS) as PointOfUseKind[]) {
        const n = Number(z?.puntiUso?.[key]);
        if (Number.isFinite(n) && n > 0) puntiUso[key] = Math.floor(n);
      }
      return {
        id: str(z?.id) || newSurveyId('zona'),
        edificio: str(z?.edificio),
        piano: str(z?.piano),
        nome: str(z?.nome),
        uso: (['continuo', 'intermittente', 'stagionale'] as string[]).includes(z?.uso as string) ? z.uso : '',
        utenzaFragile: z?.utenzaFragile === true,
        colonneIds: strList(z?.colonneIds),
        puntiUso,
        rompigetto: four(z?.rompigetto),
        filtriPuntoUso: four(z?.filtriPuntoUso),
        rilieviIds: strList(z?.rilieviIds),
        note: str(z?.note)
      };
    }),
    connessioni: (Array.isArray(r.connessioni) ? r.connessioni : []).map((x) => ({
      id: str(x?.id) || newSurveyId('conn'),
      rete: (Object.keys(NETWORK_LABELS) as string[]).includes(x?.rete as string) ? x.rete : 'altro',
      descrizione: str(x?.descrizione),
      antiriflusso: four(x?.antiriflusso)
    }))
  };
}

export function hasPlantSurveyData(s: PlantSurvey | undefined): boolean {
  if (!s) return false;
  const c = s.consegna;
  return !!(s.baseRilievo || c.ubicazione || c.contatore || c.valvolaNonRitorno || c.pressurizzazione || c.note ||
    s.colonne.length || s.zone.length || s.connessioni.length);
}

export function zoneLabel(z: SurveyZone): string {
  return [z.edificio, z.piano, z.nome].map((x) => x.trim()).filter(Boolean).join(' · ') || 'Zona senza nome';
}

export function columnLabel(c: SurveyColumn): string {
  return [c.codice.trim() || 'Colonna senza codice', c.linea].filter(Boolean).join(' ');
}

export function pointsOfUseText(z: SurveyZone): string {
  const parts = (Object.keys(POINT_OF_USE_LABELS) as PointOfUseKind[])
    .filter((k) => (z.puntiUso[k] || 0) > 0)
    .map((k) => `${z.puntiUso[k]} ${POINT_OF_USE_LABELS[k]}`);
  return parts.join(', ');
}

export function totalPointsOfUse(z: SurveyZone): number {
  return Object.values(z.puntiUso).reduce((sum: number, n) => sum + (n || 0), 0);
}

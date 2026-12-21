import { getDefaultLegionellaLimit, resolveLeadNormativeCriterion } from './vracu.analytical';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import {
  circuitsForKind,
  fieldPlanCoverage,
  fieldPointLabel,
  isPlantKind,
  terminalCheckCode,
  type FieldPoint,
  type FieldPointKind,
  type FieldPointLinks
} from './vracu.field-points';
import { createDefaultTmvAuditData, isUnverifiedState, syncPlantPresence } from './vracu.logic';
import { createEmptyPlantSurvey, createSurveyColumn, createSurveyZone, totalPointsOfUse, type SurveyColumn, type SurveyZone } from './vracu.plant-survey';
import type {
  AlertThresholdsPreferences,
  DeadLegRow,
  LegionellaSamplingRow,
  RecommendedSamplingPoint,
  SamplingPointsPlan,
  TmvDeviceRow,
  VracuChecklistData
} from './vracu.types';

/**
 * Operazioni della Scheda di campo. Ogni funzione restituisce un nuovo fascicolo:
 * scrive il dato nella riga della sezione a cui appartiene e aggiorna i collegamenti del punto.
 * Le conseguenze su Sez. 5, 7 e 9 restano alle regole di applySection8AutoRules.
 */

export type FieldReadingKey =
  | 'tempAcs' | 'tempAfs' | 'scorrimento' | 'portata' | 'disinfettante' | 'ph'
  | 'tempMandata' | 'tempRitorno' | 'tempAccumulo' | 'tempMiscelata';

export type FieldReadings = Record<FieldReadingKey, string>;
export type SampleKind = 'ACS' | 'AFS' | 'PB';
export type StagnationCondition = DeadLegRow['condizione'];

const AUTO_ZONE = 'zona-campo-';
const AUTO_COLUMN = 'col-campo-';
const ACS_STORAGE = 'Temperatura al fondo dell’accumulo, punto più freddo (°C)';
const AFS_STORAGE = 'Temperatura di stoccaggio nel serbatoio AFS (°C)';

const norm = (s: string | undefined) => (s || '').trim().toLowerCase();
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const filled = (s: string | null | undefined) => !!s?.trim();
const num = (s: string | undefined) => {
  const clean = (s || '').trim().replace(',', '.').replace(/°\s*c$/i, '');
  const n = clean === '' ? NaN : Number(clean);
  return Number.isFinite(n) ? n : null;
};
const fmt = (n: number) => String(n).replace('.', ',');
const points = (d: VracuChecklistData) => d.schedaCampo?.punti || [];

export function findFieldPoint(d: VracuChecklistData, id: string): FieldPoint | undefined {
  return points(d).find((p) => p.id === id);
}

function setPoint(d: VracuChecklistData, id: string, patch: Partial<FieldPoint>): VracuChecklistData {
  return { ...d, schedaCampo: { punti: points(d).map((p) => (p.id === id ? { ...p, ...patch } : p)) } };
}

function setLink(d: VracuChecklistData, id: string, key: keyof FieldPointLinks, rowId: string | undefined): VracuChecklistData {
  const p = findFieldPoint(d, id);
  if (!p) return d;
  const righe = { ...p.righe };
  if (rowId) righe[key] = rowId;
  else delete righe[key];
  return setPoint(d, id, { righe });
}

/** Inserisce una riga nel primo posto vuoto precompilato, altrimenti in coda. */
function place<T>(rows: readonly T[], row: T, isBlank: (r: T) => boolean): T[] {
  const i = rows.findIndex(isBlank);
  return i < 0 ? [...rows, row] : rows.map((r, k) => (k === i ? row : r));
}

const patchRow = <T extends { id?: string }>(rows: readonly T[], id: string | undefined, patch: Partial<T>): T[] =>
  rows.map((r) => (id && r.id === id ? { ...r, ...patch } : r));

const byId = <T extends { id?: string }>(rows: readonly T[] | undefined, id: string | undefined): T | undefined =>
  id ? rows?.find((r) => r.id === id) : undefined;

export function fieldReadings(d: VracuChecklistData, p: FieldPoint): FieldReadings {
  const t = byId(d.temperatureRows, p.righe.temperatura);
  const dis = byId(d.disinfettanteRows, p.righe.disinfettante);
  const rec = byId(d.ricircoloRows, p.righe.ricircolo);
  return {
    tempAcs: t?.tempAcs || '',
    tempAfs: t?.tempAfs || '',
    scorrimento: t?.tempoScorrimento || '',
    portata: byId(d.portataRows, p.righe.portata)?.portataSingola || '',
    disinfettante: dis?.disinfettanteResiduo || '',
    ph: dis?.ph || '',
    tempMandata: rec?.tempMandata || '',
    tempRitorno: rec?.tempRitorno || '',
    tempAccumulo: byId(d.altreMisureRows, p.righe.accumulo)?.valoreRilevato || '',
    tempMiscelata: byId(d.tmvAudit?.devices, p.righe.tmv)?.tempMiscelataC || ''
  };
}

const nowTime = () => new Date().toTimeString().slice(0, 5);

function writeTemperature(d: VracuChecklistData, p: FieldPoint, patch: { tempAcs?: string; tempAfs?: string; tempoScorrimento?: string }, time: string) {
  const current = byId(d.temperatureRows, p.righe.temperatura);
  const next = {
    ...(current || { id: uid('temp'), puntoControllo: fieldPointLabel(p), tempAcs: '', tempAfs: '', tempoScorrimento: '', oraRilievo: '', acsConforme: false, afsConforme: false }),
    ...patch
  };
  if (!filled(next.tempAcs) && !filled(next.tempAfs) && !filled(next.tempoScorrimento)) {
    if (!current) return d;
    return setLink({ ...d, temperatureRows: d.temperatureRows.filter((r) => r.id !== current.id) }, p.id, 'temperatura', undefined);
  }
  if (!filled(next.oraRilievo) && (filled(next.tempAcs) || filled(next.tempAfs))) next.oraRilievo = time;
  if (current) return { ...d, temperatureRows: patchRow(d.temperatureRows, current.id, next) };
  const rows = place(d.temperatureRows, next, (r) => !filled(r.puntoControllo) && !filled(r.tempAcs) && !filled(r.tempAfs));
  return setLink({ ...d, temperatureRows: rows }, p.id, 'temperatura', next.id);
}

export function setFieldReading(d: VracuChecklistData, id: string, key: FieldReadingKey, raw: string, time = nowTime()): VracuChecklistData {
  const p = findFieldPoint(d, id);
  if (!p) return d;
  const value = raw.trim();
  const label = fieldPointLabel(p);

  switch (key) {
    case 'tempAcs':
    case 'tempAfs': {
      let next = writeTemperature(d, p, { [key]: value }, time);
      // A un terminale con miscelatore la misura si prende a monte: è la stessa della check-list TMV.
      if (p.righe.tmv) next = setTmv(next, p.righe.tmv, key === 'tempAcs' ? { tempAcsMonteC: value } : { tempAfsMonteC: value });
      return next;
    }
    case 'scorrimento':
      return writeTemperature(d, p, { tempoScorrimento: value }, time);
    case 'portata': {
      const row = byId(d.portataRows, p.righe.portata);
      if (!value) {
        if (!row) return d;
        return setLink({ ...d, portataRows: d.portataRows.filter((r) => r.id !== row.id) }, id, 'portata', undefined);
      }
      if (row) return { ...d, portataRows: patchRow(d.portataRows, row.id, { portataSingola: value, esito: 'rilevato' }) };
      const created = { id: uid('flow'), terminale: label, linea: p.circuiti === 'ACS' || p.circuiti === 'AFS' ? p.circuiti : '' as const, portataSingola: value, portataContemporanea: '', esito: 'rilevato' as const };
      return setLink({ ...d, portataRows: place(d.portataRows, created, (r) => !filled(r.terminale) && !filled(r.portataSingola)) }, id, 'portata', created.id);
    }
    case 'disinfettante':
    case 'ph': {
      const row = byId(d.disinfettanteRows, p.righe.disinfettante);
      const patch = key === 'ph' ? { ph: value } : { disinfettanteResiduo: value };
      const next = { ...(row || { id: uid('dis'), puntoMisura: label, disinfettanteResiduo: '', ph: '', conducibilita: '', torbiditaAspetto: '' }), ...patch };
      if (![next.disinfettanteResiduo, next.ph, next.conducibilita, next.torbiditaAspetto].some(filled)) {
        if (!row) return d;
        return setLink({ ...d, disinfettanteRows: d.disinfettanteRows.filter((r) => r.id !== row.id) }, id, 'disinfettante', undefined);
      }
      if (row) return { ...d, disinfettanteRows: patchRow(d.disinfettanteRows, row.id, next) };
      return setLink({ ...d, disinfettanteRows: place(d.disinfettanteRows, next, (r) => !filled(r.puntoMisura) && !filled(r.disinfettanteResiduo) && !filled(r.ph)) }, id, 'disinfettante', next.id);
    }
    case 'tempMandata':
    case 'tempRitorno': {
      const row = byId(d.ricircoloRows, p.righe.ricircolo);
      const next = { ...(row || { id: uid('rec'), colonnaMontante: label, tempMandata: '', tempRitorno: '', deltaMandataRitorno: '', esito: '' as const }), [key]: value };
      if (key === 'tempRitorno' && num(value) === null) next.esito = '';
      if (num(next.tempMandata) === null || num(next.tempRitorno) === null) next.deltaMandataRitorno = '';
      if (!filled(next.tempMandata) && !filled(next.tempRitorno)) {
        if (!row) return d;
        return syncColumns(setLink({ ...d, ricircoloRows: d.ricircoloRows.filter((r) => r.id !== row.id) }, id, 'ricircolo', undefined));
      }
      let out: VracuChecklistData = row
        ? { ...d, ricircoloRows: patchRow(d.ricircoloRows, row.id, next) }
        : setLink({ ...d, ricircoloRows: place(d.ricircoloRows, next, (r) => !filled(r.colonnaMontante) && !filled(r.tempMandata) && !filled(r.tempRitorno)) }, id, 'ricircolo', next.id);
      out = { ...out, ricircoloNonPresente: false };
      if (isUnverifiedState(out.hotWater.reteRicircoloPresente)) out = { ...out, hotWater: { ...out.hotWater, reteRicircoloPresente: 'SI' } };
      return syncColumns(out);
    }
    case 'tempAccumulo': {
      const row = byId(d.altreMisureRows, p.righe.accumulo);
      const grandezza = p.tipo === 'serbatoio_afs' ? AFS_STORAGE : ACS_STORAGE;
      if (!value) {
        if (!row) return d;
        // La riga ACS fa parte del modello precompilato di 8.7: l'ultima si svuota, non si elimina.
        const last = row.grandezza === ACS_STORAGE && d.altreMisureRows.filter((r) => r.grandezza === ACS_STORAGE).length === 1;
        const altreMisureRows = d.altreMisureRows.flatMap((r) => (r !== row ? [r] : last ? [{ grandezza: ACS_STORAGE, valoreRilevato: '', puntoNote: '' }] : []));
        return setLink({ ...d, altreMisureRows }, id, 'accumulo', undefined);
      }
      let out: VracuChecklistData;
      if (row) out = { ...d, altreMisureRows: patchRow(d.altreMisureRows, row.id, { valoreRilevato: value }) };
      else {
        const created = { id: uid('mis'), grandezza, valoreRilevato: value, puntoNote: label };
        const same = (r: { grandezza: string; valoreRilevato: string; puntoNote: string }) => r.grandezza === grandezza && !filled(r.valoreRilevato) && !filled(r.puntoNote);
        out = setLink({ ...d, altreMisureRows: place(d.altreMisureRows, created, same) }, id, 'accumulo', created.id);
      }
      out = { ...out, altreMisureNonPresente: false };
      if (p.tipo === 'fondo_bollitore' && isUnverifiedState(out.hotWater.bollitoriAccumuloPresenti)) {
        out = { ...out, hotWater: { ...out.hotWater, bollitoriAccumuloPresenti: 'SI' } };
      }
      return out;
    }
    case 'tempMiscelata':
      return p.righe.tmv ? setTmv(d, p.righe.tmv, { tempMiscelataC: value }) : d;
  }
}

function setTmv(d: VracuChecklistData, rowId: string, patch: Partial<TmvDeviceRow>): VracuChecklistData {
  if (!d.tmvAudit) return d;
  return { ...d, tmvAudit: { ...d.tmvAudit, devices: patchRow(d.tmvAudit.devices, rowId, patch) } };
}

export function hasMixer(d: VracuChecklistData, p: FieldPoint): boolean {
  return !!byId(d.tmvAudit?.devices, p.righe.tmv);
}

export function setFieldMixer(d: VracuChecklistData, id: string, on: boolean): VracuChecklistData {
  const p = findFieldPoint(d, id);
  if (!p || hasMixer(d, p) === on) return d;
  const tmv = d.tmvAudit || createDefaultTmvAuditData();
  if (!on) {
    return syncZones(setLink({ ...d, tmvAudit: { ...tmv, devices: tmv.devices.filter((r) => r.id !== p.righe.tmv) } }, id, 'tmv', undefined));
  }
  const r = fieldReadings(d, p);
  const row: TmvDeviceRow = {
    id: uid('tmv'), ubicazione: fieldPointLabel(p), tipologia: p.tipo === 'doccia' || p.tipo === 'doccino' ? 'doccia_miscelatore' : p.tipo === 'lavabo' ? 'sotto_lavabo' : 'altro',
    tempAcsMonteC: r.tempAcs, tempAfsMonteC: r.tempAfs, tempMiscelataC: '', lunghezzaTrattoValleM: '',
    valvoleRitegno: 'NON_VERIFICATO', puliziaFiltri: 'NON_VERIFICATO', testFailSafe: 'NON_VERIFICATO', dataUltimaManutenzione: '', note: ''
  };
  const next = { ...d, tmvAudit: { ...tmv, presente: tmv.presente === 'SI' ? tmv.presente : 'SI' as const, devices: [...tmv.devices, row] } };
  return syncZones(setLink(next, id, 'tmv', row.id));
}

export interface FieldStagnation {
  condizione: StagnationCondition;
  linea: 'ACS' | 'AFS' | 'ENTRAMBI' | '';
  intercettabile: DeadLegRow['intercettabileMonte'];
}

export function fieldStagnation(d: VracuChecklistData, p: FieldPoint): FieldStagnation {
  const acs = byId(d.ramiMortiRows, p.righe.ristagnoAcs);
  const afs = byId(d.ramiMortiRows, p.righe.ristagnoAfs);
  const row = acs || afs;
  return {
    condizione: row?.condizione || '',
    linea: acs && afs ? 'ENTRAMBI' : acs ? 'ACS' : afs ? 'AFS' : '',
    intercettabile: row?.intercettabileMonte || 'NON_VERIFICATO'
  };
}

export function setFieldStagnation(d: VracuChecklistData, id: string, patch: Partial<FieldStagnation>): VracuChecklistData {
  const p = findFieldPoint(d, id);
  if (!p) return d;
  const now = { ...fieldStagnation(d, p), ...patch };
  const linea = now.linea || p.circuiti || 'ENTRAMBI';
  let out = d;
  for (const c of ['ACS', 'AFS'] as const) {
    const key = c === 'ACS' ? 'ristagnoAcs' : 'ristagnoAfs';
    const row = byId(out.ramiMortiRows, p.righe[key]);
    const wanted = !!now.condizione && (linea === c || linea === 'ENTRAMBI');
    if (!wanted) {
      if (row) out = { ...out, ramiMortiRows: out.ramiMortiRows.filter((r) => r.id !== row.id) };
      out = setLink(out, id, key, undefined);
    } else if (row) {
      out = { ...out, ramiMortiRows: patchRow(out.ramiMortiRows, row.id, { condizione: now.condizione, intercettabileMonte: now.intercettabile }) };
    } else {
      const created: DeadLegRow = { id: uid('dead'), ubicazione: fieldPointLabel(p), linea: c, condizione: now.condizione, intercettabileMonte: now.intercettabile };
      out = setLink({ ...out, ramiMortiRows: place(out.ramiMortiRows, created, (r) => !filled(r.ubicazione) && !r.condizione) }, id, key, created.id);
    }
  }
  return syncZones(out);
}

const sampleLink = (kind: SampleKind) => (kind === 'ACS' ? 'legAcs' : kind === 'AFS' ? 'legAfs' : 'piombo') as 'legAcs' | 'legAfs' | 'piombo';

export function fieldSample(d: VracuChecklistData, p: FieldPoint, kind: 'ACS' | 'AFS'): LegionellaSamplingRow | undefined {
  return byId(d.legionellaRows, p.righe[sampleLink(kind)]);
}

export function hasFieldSample(d: VracuChecklistData, p: FieldPoint, kind: SampleKind): boolean {
  return kind === 'PB' ? !!byId(d.leadRows, p.righe.piombo) : !!fieldSample(d, p, kind);
}

/** Il prelievo ha già un referto: dalla scheda non si toglie. */
export function sampleHasResult(d: VracuChecklistData, p: FieldPoint, kind: SampleKind): boolean {
  if (kind === 'PB') return filled(byId(d.leadRows, p.righe.piombo)?.valoreRilevatoUgL);
  const row = fieldSample(d, p, kind);
  return filled(row?.valoreRilevato) || !!row?.labResultSource;
}

export function setFieldSample(
  d: VracuChecklistData, id: string, kind: SampleKind, on: boolean,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS, plan?: RecommendedSamplingPoint
): VracuChecklistData {
  const p = findFieldPoint(d, id);
  if (!p || hasFieldSample(d, p, kind) === on) return d;
  const key = sampleLink(kind);
  if (!on) {
    if (sampleHasResult(d, p, kind)) return d;
    const next = kind === 'PB'
      ? { ...d, leadRows: (d.leadRows || []).filter((r) => r.id !== p.righe[key]) }
      : { ...d, legionellaRows: d.legionellaRows.filter((r) => r.id !== p.righe[key]) };
    return setLink(next, id, key, undefined);
  }
  if (kind === 'PB') {
    const criterion = resolveLeadNormativeCriterion(d.general?.dataSopralluogo);
    const row = {
      id: uid('lead'), puntoPrelievo: fieldPointLabel(p), circuito: 'AFS' as const, tempoRistagnoOre: '', valoreRilevatoUgL: '',
      limiteUgL: `${criterion.valoreParametricoUgL} µg/L`, esitoConformita: 'in_attesa' as const, noteAzioni: ''
    };
    return setLink({ ...d, leadRows: place(d.leadRows || [], row, (r) => !filled(r.puntoPrelievo) && !filled(r.valoreRilevatoUgL)) }, id, key, row.id);
  }
  const row: LegionellaSamplingRow = {
    id: uid('leg'),
    controlPointCode: sampleCode(p, kind),
    ...(plan ? { planPointId: plan.id } : {}),
    puntoPrelievo: fieldPointLabel(p),
    circuito: kind,
    tipologiaPrelievo: plan?.tipologiaPrelievo || (p.tipo === 'fondo_bollitore' || p.tipo === 'serbatoio_afs' ? 'primo_getto' : 'dopo_scorrimento'),
    tempPrelievo: '',
    configurazione: plan?.configurazione || (isPlantKind(p.tipo) ? 'senza_terminale' : 'con_terminale'),
    parametroRicercato: plan?.parametroRicercato || 'legionella_spp',
    valoreRilevato: '',
    limiteRiferimento: plan?.limiteRiferimento || getDefaultLegionellaLimit(
      d.structure?.tabellaRiferimento || 'TABELLA_6', d.structure?.repartiCriticiPartoAcqua, thresholds, d.structure?.legionellaMetodoLoDUfcL),
    esitoConformita: 'in_attesa'
  };
  return setLink({ ...d, legionellaRows: place(d.legionellaRows, row, (r) => !filled(r.puntoPrelievo) && !filled(r.valoreRilevato) && !r.planPointId) }, id, key, row.id);
}

/** Codice per laboratorio e CSV dei risultati: unico anche se il punto ha due campioni. */
export function sampleCode(p: FieldPoint, kind: 'ACS' | 'AFS'): string {
  return `${p.codice}-${kind === 'ACS' ? 'C' : 'F'}`;
}

export function patchFieldSample(
  d: VracuChecklistData, id: string, kind: 'ACS' | 'AFS',
  patch: Partial<Pick<LegionellaSamplingRow, 'tipologiaPrelievo' | 'configurazione' | 'tempPrelievo' | 'planPointId'>>
): VracuChecklistData {
  const row = fieldSample(d, findFieldPoint(d, id) ?? ({ righe: {} } as FieldPoint), kind);
  return row ? { ...d, legionellaRows: patchRow<LegionellaSamplingRow>(d.legionellaRows, row.id, patch) } : d;
}

function nextCode(d: VracuChecklistData): string {
  const used = points(d).map((p) => Number(/^P(\d+)$/.exec(p.codice)?.[1] || 0));
  return `P${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
}

/** Nuovo punto in coda. La posizione dell'ultimo punto si eredita: in campo si procede per zona. */
export function addFieldPoint(d: VracuChecklistData, patch: Partial<FieldPoint> = {}): { data: VracuChecklistData; id: string } {
  const last = points(d).at(-1);
  const tipo: FieldPointKind = patch.tipo ?? '';
  const p: FieldPoint = {
    id: uid('pc'), codice: nextCode(d), tipo,
    edificio: last?.edificio || '', piano: last?.piano || '', zona: last?.zona || '', locale: '',
    circuiti: circuitsForKind(tipo), zonaId: '', statoTerminale: '', corrosione: '',
    ...patch, righe: { ...patch.righe }
  };
  return { data: syncZones({ ...d, schedaCampo: { punti: [...points(d), p] } }), id: p.id };
}

/** Copia posizione, tipo e prelievi previsti; mai le misure. */
export function duplicateFieldPoint(d: VracuChecklistData, id: string, thresholds?: AlertThresholdsPreferences): { data: VracuChecklistData; id: string } {
  const p = findFieldPoint(d, id);
  if (!p) return { data: d, id: '' };
  const copy = addFieldPoint(d, { tipo: p.tipo, circuiti: p.circuiti, edificio: p.edificio, piano: p.piano, zona: p.zona });
  const created = copy.id;
  let data = copy.data;
  for (const kind of ['ACS', 'AFS', 'PB'] as const) if (hasFieldSample(d, p, kind)) data = setFieldSample(data, created, kind, true, thresholds);
  if (hasMixer(d, p)) data = setFieldMixer(data, created, true);
  return { data, id: created };
}

export function updateFieldPoint(d: VracuChecklistData, id: string, patch: Partial<Omit<FieldPoint, 'id' | 'righe' | 'zonaId'>>): VracuChecklistData {
  const before = findFieldPoint(d, id);
  if (!before) return d;
  const change = { ...patch };
  if (patch.codice !== undefined) {
    const codice = patch.codice.trim();
    // Il codice identifica il campione in laboratorio: niente vuoti o doppioni.
    if (!codice || points(d).some((p) => p.id !== id && norm(p.codice) === norm(codice))) delete change.codice;
    else change.codice = codice;
  }
  if (patch.tipo !== undefined && patch.tipo !== before.tipo) {
    change.circuiti = circuitsForKind(patch.tipo) || before.circuiti;
    if (!terminalCheckCode(patch.tipo)) { change.statoTerminale = ''; change.corrosione = ''; }
  }
  return syncColumns(syncZones(renameRows(setPoint(d, id, change), before)));
}

/** Rinomina le righe collegate; una descrizione cambiata a mano nella sezione resta com'è. */
function renameRows(d: VracuChecklistData, before: FieldPoint): VracuChecklistData {
  const after = findFieldPoint(d, before.id)!;
  const from = fieldPointLabel(before);
  const to = fieldPointLabel(after);
  const r = after.righe;
  let out = d;
  if (from !== to) {
    const re = <T extends { id?: string }>(rows: T[], id: string | undefined, key: keyof T): T[] =>
      rows.map((x) => (id && x.id === id && x[key] === from ? { ...x, [key]: to } : x));
    out = {
      ...out,
      temperatureRows: re(out.temperatureRows, r.temperatura, 'puntoControllo'),
      portataRows: re(out.portataRows, r.portata, 'terminale'),
      disinfettanteRows: re(out.disinfettanteRows, r.disinfettante, 'puntoMisura'),
      ramiMortiRows: re(re(out.ramiMortiRows, r.ristagnoAcs, 'ubicazione'), r.ristagnoAfs, 'ubicazione'),
      ricircoloRows: re(out.ricircoloRows, r.ricircolo, 'colonnaMontante'),
      altreMisureRows: re(out.altreMisureRows, r.accumulo, 'puntoNote'),
      legionellaRows: re(re(out.legionellaRows, r.legAcs, 'puntoPrelievo'), r.legAfs, 'puntoPrelievo'),
      ...(out.leadRows ? { leadRows: re(out.leadRows, r.piombo, 'puntoPrelievo') } : {}),
      ...(out.tmvAudit ? { tmvAudit: { ...out.tmvAudit, devices: re(out.tmvAudit.devices, r.tmv, 'ubicazione') } } : {})
    };
  }
  if (before.codice !== after.codice) {
    for (const kind of ['ACS', 'AFS'] as const) {
      const row = fieldSample(out, after, kind);
      if (row?.controlPointCode === sampleCode(before, kind)) out = { ...out, legionellaRows: patchRow(out.legionellaRows, row.id, { controlPointCode: sampleCode(after, kind) }) };
    }
  }
  return out;
}

/** Elimina il punto e le sue misure. I prelievi con referto restano in Sez. 8. */
export function removeFieldPoint(d: VracuChecklistData, id: string): VracuChecklistData {
  const p = findFieldPoint(d, id);
  if (!p) return d;
  let out = d;
  for (const key of ['tempAcs', 'tempAfs', 'scorrimento', 'portata', 'disinfettante', 'ph', 'tempMandata', 'tempRitorno', 'tempAccumulo'] as const) {
    out = setFieldReading(out, id, key, '');
  }
  // Può restare se in Sez. 8.4 ci sono altri valori (conducibilità, torbidità).
  const residual = p.righe.disinfettante;
  if (residual) out = { ...out, disinfettanteRows: out.disinfettanteRows.filter((r) => r.id !== residual) };
  out = setFieldStagnation(out, id, { condizione: '' });
  out = setFieldMixer(out, id, false);
  for (const kind of ['ACS', 'AFS', 'PB'] as const) out = setFieldSample(out, id, kind, false);
  return syncColumns(syncZones({ ...out, schedaCampo: { punti: points(out).filter((x) => x.id !== id) } }));
}

const zoneKey = (z: { edificio: string; piano: string }, name: string) => [z.edificio, z.piano, name].map(norm).join('|');

/**
 * Riporta i punti nelle zone del rilievo (Sez. 3.5), creando quelle mancanti, e collega a ogni
 * zona le misure dei suoi punti. Il numero dei punti d'uso resta un censimento: non si deduce
 * dai soli terminali esaminati.
 */
export function syncZones(d: VracuChecklistData): VracuChecklistData {
  const list = points(d);
  const survey = d.rilievoImpianto ?? createEmptyPlantSurvey();
  if (!list.length && !survey.zone.some((z) => z.id.startsWith(AUTO_ZONE))) return d;
  let zones: SurveyZone[] = survey.zone;
  const punti = list.map((p) => {
    if (![p.edificio, p.piano, p.zona].some(filled) || isPlantKind(p.tipo)) return p.zonaId ? { ...p, zonaId: '' } : p;
    const key = zoneKey(p, p.zona);
    let zone = zones.find((z) => zoneKey(z, z.nome) === key);
    if (!zone) {
      zone = { ...createSurveyZone(), id: uid(AUTO_ZONE.slice(0, -1)), edificio: p.edificio.trim(), piano: p.piano.trim(), nome: p.zona.trim() };
      zones = [...zones, zone];
    }
    return p.zonaId === zone.id ? p : { ...p, zonaId: zone.id };
  });
  const owner = new Map<string, string>();
  for (const p of punti) for (const k of ['temperatura', 'ristagnoAcs', 'ristagnoAfs', 'tmv'] as const) if (p.righe[k]) owner.set(p.righe[k], p.zonaId);
  const alive = new Set([...d.temperatureRows, ...d.ramiMortiRows, ...(d.tmvAudit?.devices || [])].map((r) => r.id));
  zones = zones.map((z) => {
    const ids = [...z.rilieviIds.filter((id) => alive.has(id) && (!owner.has(id) || owner.get(id) === z.id))];
    for (const [id, zoneId] of owner) if (zoneId === z.id && alive.has(id) && !ids.includes(id)) ids.push(id);
    return ids.length === z.rilieviIds.length && ids.every((id, i) => id === z.rilieviIds[i]) ? z : { ...z, rilieviIds: ids };
  });
  // Una zona creata qui e rimasta senza punti né altri dati sparisce (es. nome corretto dal tecnico).
  zones = zones.filter((z) => !z.id.startsWith(AUTO_ZONE) || punti.some((p) => p.zonaId === z.id) || z.uso || z.utenzaFragile ||
    z.colonneIds.length || totalPointsOfUse(z) || z.rompigetto || z.filtriPuntoUso || z.note || z.rilieviIds.length);
  return { ...d, schedaCampo: { punti }, rilievoImpianto: { ...survey, zone: zones } };
}

/** Collega ogni ritorno misurato a una colonna ACS ricircolata del rilievo (Sez. 3.5). */
function syncColumns(d: VracuChecklistData): VracuChecklistData {
  const survey = d.rilievoImpianto ?? createEmptyPlantSurvey();
  const returns = points(d).filter((p) => p.tipo === 'ritorno_ricircolo' && byId(d.ricircoloRows, p.righe.ricircolo));
  let colonne: SurveyColumn[] = survey.colonne;
  for (const p of returns) {
    const rowId = p.righe.ricircolo!;
    const codice = p.locale.trim() || p.codice;
    const linked = colonne.find((c) => c.ricircoloRowId === rowId);
    if (linked) {
      if (linked.id.startsWith(AUTO_COLUMN)) colonne = patchRow(colonne, linked.id, { codice, edificio: p.edificio.trim() });
      continue;
    }
    const same = colonne.find((c) => c.linea === 'ACS' && !c.ricircoloRowId && norm(c.codice) === norm(codice));
    if (same) colonne = patchRow(colonne, same.id, { ricircoloRowId: rowId, ricircolata: same.ricircolata || 'SI' });
    else colonne = [...colonne, { ...createSurveyColumn('ACS'), id: uid(AUTO_COLUMN.slice(0, -1)), codice, edificio: p.edificio.trim(), ricircolata: 'SI', ricircoloRowId: rowId }];
  }
  const alive = new Set(d.ricircoloRows.map((r) => r.id));
  colonne = colonne.filter((c) => !c.id.startsWith(AUTO_COLUMN) || alive.has(c.ricircoloRowId) || c.note || c.pianiServiti || c.generatoreId ||
    survey.zone.some((z) => z.colonneIds.includes(c.id)));
  return colonne === survey.colonne || (!colonne.length && !survey.colonne.length) ? d : { ...d, rilievoImpianto: { ...survey, colonne } };
}

function planKind(pt: RecommendedSamplingPoint): FieldPointKind {
  if (/-mandata$/.test(pt.id)) return 'mandata_acs';
  if (/-ricircolo$/.test(pt.id)) return 'ritorno_ricircolo';
  if (/^rec-acs-(\d+-fondo|boiler-)/.test(pt.id)) return 'fondo_bollitore';
  if (/^rec-afs-(\d+-fondo|tank-)/.test(pt.id)) return 'serbatoio_afs';
  if (/^rec-spec-vasca-/.test(pt.id)) return 'idromassaggio';
  return '';
}

/** Punti attivi del piano non ancora presenti nella scheda. */
export function planPointsToImport(d: VracuChecklistData, plan: SamplingPointsPlan): RecommendedSamplingPoint[] {
  const linked = new Set(points(d).flatMap((p) => [p.righe.legAcs, p.righe.legAfs]).filter(Boolean));
  const taken = new Set(d.legionellaRows.filter((r) => linked.has(r.id)).map((r) => r.planPointId).filter(Boolean));
  const coverage = fieldPlanCoverage(d.schedaCampo);
  return plan.puntiConsigliati.filter((pt) => pt.stato !== 'escluso' && !taken.has(pt.id) && !coverage.has(pt.id));
}

/** Prepara la scheda con i punti del piano: in campo resta da indicare dove sono e misurare. */
export function importPlanPoints(d: VracuChecklistData, plan: SamplingPointsPlan, thresholds?: AlertThresholdsPreferences): { data: VracuChecklistData; added: number } {
  let data = d;
  let added = 0;
  for (const pt of planPointsToImport(d, plan)) {
    const circuit = pt.circuito || (pt.categoria === 'ACS' ? 'ACS' : 'AFS');
    const linked = new Set(points(data).flatMap((p) => [p.righe.legAcs, p.righe.legAfs]));
    const free = data.legionellaRows.filter((r) => !linked.has(r.id));
    const row = free.find((r) => r.planPointId === pt.id) ?? free.find((r) => (!r.planPointId && filled(r.puntoPrelievo) && [norm(pt.etichettaPunto), norm(pt.ubicazione)].includes(norm(r.puntoPrelievo))));
    const created = addFieldPoint(data, { tipo: planKind(pt), circuiti: circuit, edificio: '', piano: '', zona: '', locale: pt.etichettaPunto });
    data = created.data;
    const p = findFieldPoint(data, created.id)!;
    if (row) {
      const code = row.controlPointCode || (filled(row.valoreRilevato) ? undefined : sampleCode(p, circuit));
      data = setLink({
        ...data,
        legionellaRows: patchRow(data.legionellaRows, row.id, { planPointId: pt.id, puntoPrelievo: fieldPointLabel(p), circuito: row.circuito || circuit, ...(code ? { controlPointCode: code } : {}) })
      }, p.id, circuit === 'ACS' ? 'legAcs' : 'legAfs', row.id);
    } else data = setFieldSample(data, p.id, circuit, true, thresholds, pt);
    added++;
  }
  return { data, added };
}

/** Righe di Sez. 8 con un nome e non collegate, raggruppate per nome del punto. */
function looseRows(d: VracuChecklistData): Map<string, { name: string; righe: FieldPointLinks; circuits: Set<string>; kind: FieldPointKind }> {
  const linked = new Set(points(d).flatMap((p) => Object.values(p.righe)));
  const groups = new Map<string, { name: string; righe: FieldPointLinks; circuits: Set<string>; kind: FieldPointKind }>();
  const add = (name: string, id: string, key: keyof FieldPointLinks, circuits: string[], kind: FieldPointKind = '') => {
    if (!filled(name) || linked.has(id)) return;
    let k = norm(name);
    // Due righe dello stesso tipo e nome sono due punti distinti.
    while (groups.get(k)?.righe[key]) k += '#';
    const g = groups.get(k) || { name: name.trim(), righe: {}, circuits: new Set<string>(), kind };
    g.righe[key] = id;
    if (kind) g.kind = kind;
    for (const c of circuits) if (c) g.circuits.add(c);
    groups.set(k, g);
  };
  for (const r of d.temperatureRows) if (filled(r.tempAcs) || filled(r.tempAfs)) add(r.puntoControllo, r.id, 'temperatura', [filled(r.tempAcs) ? 'ACS' : '', filled(r.tempAfs) ? 'AFS' : '']);
  for (const r of d.portataRows) if (filled(r.portataSingola)) add(r.terminale, r.id, 'portata', [r.linea]);
  for (const r of d.disinfettanteRows) if (filled(r.disinfettanteResiduo) || filled(r.ph)) add(r.puntoMisura, r.id, 'disinfettante', []);
  for (const r of d.ramiMortiRows) if (r.condizione && r.linea) add(r.ubicazione, r.id, r.linea === 'ACS' ? 'ristagnoAcs' : 'ristagnoAfs', [r.linea]);
  for (const r of d.ricircoloRows) if (filled(r.tempMandata) || filled(r.tempRitorno)) add(r.colonnaMontante, r.id, 'ricircolo', ['ACS'], 'ritorno_ricircolo');
  for (const r of d.tmvAudit?.devices || []) add(r.ubicazione, r.id, 'tmv', ['ACS', 'AFS']);
  for (const r of d.legionellaRows) if (r.circuito) add(r.puntoPrelievo, r.id, r.circuito === 'ACS' ? 'legAcs' : 'legAfs', [r.circuito]);
  for (const r of d.leadRows || []) add(r.puntoPrelievo, r.id, 'piombo', ['AFS']);
  return groups;
}

export function countLooseRows(d: VracuChecklistData): number {
  return looseRows(d).size;
}

/** Porta nella scheda i punti già compilati in Sez. 8, senza modificarne le righe. */
export function importSection8Points(d: VracuChecklistData): { data: VracuChecklistData; added: number } {
  let data = d;
  const groups = [...looseRows(d).values()];
  for (const g of groups) {
    const circuiti = g.circuits.has('ACS') && g.circuits.has('AFS') ? 'ENTRAMBI' : g.circuits.has('ACS') ? 'ACS' : g.circuits.has('AFS') ? 'AFS' : '';
    data = addFieldPoint(data, { tipo: g.kind, circuiti, edificio: '', piano: '', zona: '', locale: g.name, righe: g.righe }).data;
  }
  return { data: syncColumns(data), added: groups.length };
}

export interface FieldConfirmation {
  target: 'fr' | 'sez7';
  code: string;
  note: string;
}

/**
 * Voci ancora «non verificate» a cui le misure e l'esame dei terminali permettono di rispondere «Sì».
 * Solo proposte: la dichiarazione di conformità è del tecnico, che la conferma con un tocco.
 */
export function fieldConfirmations(d: VracuChecklistData, t: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): FieldConfirmation[] {
  const out: FieldConfirmation[] = [];
  const propose = (target: 'fr' | 'sez7', code: string, note: string) => {
    const answer = target === 'fr' ? d.frAnswers[code]?.risposta : d.sez7Answers[code]?.risposta;
    if (isUnverifiedState(answer)) out.push({ target, code, note });
  };
  const values = (list: (string | undefined)[]) => list.map(num).filter((n): n is number => n !== null);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const min = (v: number[]) => fmt(Math.min(...v));
  const max = (v: number[]) => fmt(Math.max(...v));

  const acs = values(d.temperatureRows.map((r) => r.tempAcs));
  const back = d.ricircoloNonPresente ? [] : values(d.ricircoloRows.map((r) => r.tempRitorno));
  const acsOk = acs.length > 0 && acs.every((v) => v >= t.acsErogazioneMinC);
  const backOk = back.every((v) => v >= t.acsRicircoloMinC);
  if (acsOk) propose('sez7', 'B6', `ACS ≥ ${t.acsErogazioneMinC} °C in ${count(acs.length, 'punto misurato', 'punti misurati')} (minima ${min(acs)} °C)`);
  if (acsOk && backOk) propose('fr', 'FR.AC.6', `ACS ≥ ${t.acsErogazioneMinC} °C in ${count(acs.length, 'punto misurato', 'punti misurati')} (minima ${min(acs)} °C)`);
  if (back.length && backOk) propose('sez7', 'B8', `Ritorno ≥ ${t.acsRicircoloMinC} °C in ${count(back.length, 'colonna misurata', 'colonne misurate')} (minima ${min(back)} °C)`);
  const afs = values(d.temperatureRows.map((r) => r.tempAfs));
  if (afs.length && afs.every((v) => v <= t.afsMaxC)) propose('fr', 'FR.AF.5', `AFS ≤ ${t.afsMaxC} °C in ${count(afs.length, 'punto misurato', 'punti misurati')} (massima ${max(afs)} °C)`);

  const storage = (kind: FieldPointKind) => values(points(d).filter((p) => p.tipo === kind).map((p) => fieldReadings(d, p).tempAccumulo));
  const hot = storage('fondo_bollitore');
  if (hot.length && hot.every((v) => v >= t.acsAccumuloMinC)) {
    const note = `Fondo accumulo ≥ ${t.acsAccumuloMinC} °C in ${count(hot.length, 'bollitore misurato', 'bollitori misurati')} (minima ${min(hot)} °C)`;
    propose('sez7', 'B5', note);
    propose('fr', 'FR.AC.7', note);
  }
  const cold = storage('serbatoio_afs');
  if (cold.length && cold.every((v) => v <= t.afsMaxC)) propose('fr', 'FR.AF.6', `Stoccaggio AFS ≤ ${t.afsMaxC} °C in ${count(cold.length, 'serbatoio misurato', 'serbatoi misurati')} (massima ${max(cold)} °C)`);

  const flows = values(d.portataRows.map((r) => r.portataSingola));
  if (flows.length && flows.every((v) => v >= 5)) propose('sez7', 'A8', `Portata ≥ 5 l/min in ${count(flows.length, 'terminale provato', 'terminali provati')} (minima ${min(flows)} l/min), prelievo singolo`);

  const terminals = points(d).filter((p) => terminalCheckCode(p.tipo));
  for (const [code, what] of [['D1', 'Rompigetto'], ['D2', 'Docce e vasche']] as const) {
    const seen = terminals.filter((p) => terminalCheckCode(p.tipo) === code && p.statoTerminale);
    if (seen.length && seen.every((p) => p.statoTerminale === 'pulito')) propose('sez7', code, `${what} senza incrostazioni in ${count(seen.length, 'terminale esaminato', 'terminali esaminati')}`);
  }
  const worn = terminals.filter((p) => p.corrosione);
  if (worn.length && worn.every((p) => p.corrosione === 'NO')) propose('sez7', 'D9', `Nessun segno di corrosione in ${count(worn.length, 'terminale esaminato', 'terminali esaminati')}`);
  return out;
}

export function applyFieldConfirmations(d: VracuChecklistData, items: readonly FieldConfirmation[]): VracuChecklistData {
  const frAnswers = { ...d.frAnswers };
  const sez7Answers = { ...d.sez7Answers };
  for (const c of items) {
    if (c.target === 'fr') frAnswers[c.code] = { ...frAnswers[c.code], risposta: 'SI', note: c.note };
    else sez7Answers[c.code] = { risposta: 'SI', rilievoStatoDiFatto: c.note };
  }
  return { ...d, frAnswers, sez7Answers };
}

/** Una vasca idromassaggio esaminata prova che l'impianto c'è: completa la Sez. 3 se era in sospeso. */
export function syncFieldPlants(d: VracuChecklistData): VracuChecklistData {
  return points(d).some((p) => p.tipo === 'idromassaggio') && isUnverifiedState(d.otherPlantsPresence.vasche)
    ? syncPlantPresence(d, 'vasche', 'presente')
    : d;
}

/** Dove è finito il contenuto di un punto: etichette per la scheda. */
export function fieldPointDestinations(d: VracuChecklistData, p: FieldPoint): string[] {
  const r = fieldReadings(d, p);
  const s = fieldStagnation(d, p);
  return [
    ...(r.tempAcs || r.tempAfs ? ['8.1 Temperature'] : []),
    ...(r.portata ? ['8.2 Portata'] : []),
    ...(r.disinfettante || r.ph ? ['8.4 Disinfettante'] : []),
    ...(s.condizione ? ['8.5 Ristagno'] : []),
    ...(r.tempMandata || r.tempRitorno ? ['8.6 Ricircolo'] : []),
    ...(r.tempAccumulo ? ['8.7 Accumulo'] : []),
    ...(hasFieldSample(d, p, 'ACS') || hasFieldSample(d, p, 'AFS') ? ['8.8 Legionella'] : []),
    ...(hasFieldSample(d, p, 'PB') ? ['8.8 Piombo'] : []),
    ...(hasMixer(d, p) ? ['8-ter Miscelatori'] : []),
    ...(p.zonaId ? ['3.5 Zona'] : [])
  ];
}

/** Voci di Sez. 5 e 7 portate a «NO» da questo punto. */
export function fieldPointFindings(d: VracuChecklistData, p: FieldPoint): string[] {
  const label = fieldPointLabel(p);
  return Object.entries(d.noteAutomatiche || {})
    .filter(([key, note]) => {
      const code = key.slice(3);
      const answer = key.startsWith('fr:') ? d.frAnswers[code]?.risposta : d.sez7Answers[code]?.risposta;
      return answer === 'NO' && note.includes(label);
    })
    .map(([key]) => key.slice(3));
}

/** Nel sopralluogo successivo restano i punti e i loro prelievi da ripetere, non le misure. */
export function carryFieldSheet(previous: VracuChecklistData, keptSampleIds: ReadonlySet<string>): FieldPoint[] {
  return points(previous).map((p) => ({
    ...p,
    zonaId: '',
    statoTerminale: '',
    corrosione: '',
    righe: {
      ...(p.righe.legAcs && keptSampleIds.has(p.righe.legAcs) ? { legAcs: p.righe.legAcs } : {}),
      ...(p.righe.legAfs && keptSampleIds.has(p.righe.legAfs) ? { legAfs: p.righe.legAfs } : {})
    }
  }));
}

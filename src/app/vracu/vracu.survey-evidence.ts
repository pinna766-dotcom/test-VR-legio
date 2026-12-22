import { formatMeasure, isBelow, readMeasure } from './vracu.measure';
import { alertLimit, outOfAlert, temperatureReadings } from './vracu.readings';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';
import {
  POINT_OF_USE_LABELS,
  ZONE_USE_LABELS,
  hasPlantSurveyData,
  pointsOfUseText,
  totalPointsOfUse,
  zoneLabel,
  type PointOfUseKind,
  type SurveyColumn,
  type SurveyZone
} from './vracu.plant-survey';

/**
 * Riscontri del rilievo strutturato (Sez. 3.5) per un componente della Sez. 9.
 * Collega colonne, zone e punti d'uso alle misure già registrate, così lo stato di fatto
 * dice DOVE si trova ciascun riscontro (ISTISAN 22/32 § 5.4.2) invece di elencare valori isolati.
 * Ogni frase è un fatto rilevato: nessuna supposizione su ciò che il rilievo non contiene.
 */

/** Valori scritti nelle domande; ogni misura si confronta con quello del proprio tipo di punto. */
const QUESTION_LIMITS = { acsErogazioneMinC: 50, acsRicircoloMinC: 50, acsAccumuloMinC: 60, afsMaxC: 20 } as AlertThresholdsPreferences;

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function zoneWithPoints(z: SurveyZone): string {
  const n = totalPointsOfUse(z);
  return n > 0 ? `${zoneLabel(z)} (${plural(n, 'punto d’uso', 'punti d’uso')})` : zoneLabel(z);
}

function columnName(c: SurveyColumn): string {
  const code = c.codice.trim();
  return code ? `colonna ${code}` : `colonna ${c.linea || ''} senza codice`.replace('  ', ' ');
}

export interface SurveyEvidence {
  text: string;
  /** Il riscontro è uno scostamento dallo stato corretto (non un semplice dato di contesto). */
  critical: boolean;
}

export function surveyEvidenceForComponent(data: VracuChecklistData, componentId: string): SurveyEvidence[] {
  const s = data.rilievoImpianto;
  if (!s || !hasPlantSurveyData(s)) return [];

  const zones = s.zone;
  const zoneOfRow = new Map<string, SurveyZone>();
  for (const z of zones) for (const id of z.rilieviIds) if (!zoneOfRow.has(id)) zoneOfRow.set(id, z);
  const zonesOfColumn = (id: string) => zones.filter((z) => z.colonneIds.includes(id));
  const acsColumns = s.colonne.filter((c) => c.linea === 'ACS');
  const out: SurveyEvidence[] = [];
  const fact = (text: string) => out.push({ text, critical: false });
  const issue = (text: string) => out.push({ text, critical: true });

  if (componentId === 'temperature') {
    const low = new Map<string, string[]>();
    const high: string[] = [];
    for (const r of temperatureReadings(data)) {
      const z = r.table === '8.1' ? zoneOfRow.get(r.id) : undefined;
      if (!z || outOfAlert(r, QUESTION_LIMITS) !== true) continue;
      const text = `${r.name} (${zoneLabel(z)}): ${formatMeasure(r.measure)} °C`;
      if (r.circuit === 'AFS') { high.push(text); continue; }
      const place = `ACS sotto ${alertLimit(r, QUESTION_LIMITS)} °C ${r.kind === 'accumulo' ? 'nell’accumulo' : r.kind === 'ricircolo' ? 'al ritorno del ricircolo' : 'al punto d’uso'}`;
      low.set(place, [...(low.get(place) || []), text]);
    }
    for (const [place, items] of low) issue(`${place} in ${list(items)}`);
    if (high.length) issue(`AFS sopra 20 °C in ${list(high)}`);
    const measured = new Set((data.temperatureRows || []).map((r) => zoneOfRow.get(r.id)?.id).filter(Boolean));
    const unmeasured = zones.filter((z) => totalPointsOfUse(z) > 0 && !measured.has(z.id));
    if (zones.length && unmeasured.length) {
      fact(`zone del rilievo senza misura di temperatura registrata: ${list(unmeasured.map(zoneWithPoints))}`);
    }
  }

  if (componentId === 'ricircolo_acs' && !data.ricircoloNonPresente) {
    const withReturn = acsColumns.filter((c) => c.ricircolata === 'SI');
    const without = acsColumns.filter((c) => c.ricircolata === 'NO');
    if (acsColumns.length) {
      fact(`il rilievo censisce ${plural(acsColumns.length, 'colonna ACS', 'colonne ACS')}, di cui ${withReturn.length} con tubazione di ritorno`);
    }
    for (const c of without) {
      const served = zonesOfColumn(c.id);
      issue(served.length
        ? `${columnName(c)} senza ricircolo, a servizio di ${list(served.map(zoneWithPoints))}`
        : `${columnName(c)} senza ricircolo`);
    }
    const unknown = acsColumns.filter((c) => c.ricircolata !== 'SI' && c.ricircolata !== 'NO');
    if (unknown.length) fact(`presenza del ritorno non verificata per ${list(unknown.map(columnName))}`);
    for (const c of withReturn) {
      const row = (data.ricircoloRows || []).find((r) => r.id === c.ricircoloRowId);
      const back = readMeasure(row?.tempRitorno);
      if (isBelow(back, 50)) issue(`${columnName(c)}: ritorno a ${formatMeasure(back)} °C, sotto 50 °C`);
      else if (!row) fact(`${columnName(c)}: nessuna misura di ricircolo collegata`);
    }
  }

  if (componentId === 'rami_morti' || componentId === 'flussaggi') {
    const legs: string[] = [];
    for (const r of data.ramiMortiRows || []) {
      const z = zoneOfRow.get(r.id);
      if (z) legs.push(`${r.ubicazione || 'tratto'} in ${zoneLabel(z)}`);
    }
    if (legs.length) issue(`tratti a rischio di ristagno localizzati nel rilievo: ${list(legs)}`);
    const lowUse = zones.filter((z) => z.uso === 'intermittente' || z.uso === 'stagionale');
    if (lowUse.length) {
      const items = lowUse.map((z) => `${zoneWithPoints(z)}, ${ZONE_USE_LABELS[z.uso as 'intermittente' | 'stagionale']}`);
      fact(componentId === 'flussaggi'
        ? `zone a uso intermittente o stagionale da includere nel programma di flussaggio: ${list(items)}`
        : `zone a uso intermittente o stagionale: ${list(items)}`);
    }
  }

  if (componentId === 'terminali') {
    const totals = new Map<PointOfUseKind, number>();
    for (const z of zones) {
      for (const [k, n] of Object.entries(z.puntiUso) as [PointOfUseKind, number][]) totals.set(k, (totals.get(k) || 0) + n);
    }
    const all = [...totals.values()].reduce((a, b) => a + b, 0);
    if (all > 0) {
      const detail = (Object.keys(POINT_OF_USE_LABELS) as PointOfUseKind[])
        .filter((k) => totals.get(k))
        .map((k) => `${totals.get(k)} ${POINT_OF_USE_LABELS[k]}`);
      fact(`punti d’uso censiti nel rilievo: ${all} in ${plural(zones.length, 'zona', 'zone')} (${detail.join(', ')})`);
    }
    const aerosol = zones.filter((z) => (z.puntiUso.doccia || 0) + (z.puntiUso.doccino || 0) + (z.puntiUso.idromassaggio || 0) > 0);
    const fragile = aerosol.filter((z) => z.utenzaFragile);
    if (fragile.length) {
      fact(`terminali che producono aerosol in zone con utenza fragile: ${list(fragile.map((z) => `${zoneLabel(z)} (${pointsOfUseText(z)})`))}`);
    }
    const noAerator = zones.filter((z) => z.rompigetto === 'NO').map(zoneLabel);
    if (noAerator.length) issue(`rompigetto non presenti o non ispezionabili in ${list(noAerator)}`);
    const filters = zones.filter((z) => z.filtriPuntoUso === 'SI').map(zoneLabel);
    if (filters.length) fact(`filtri al punto d’uso installati in ${list(filters)}`);
  }

  // Una sola volta nella relazione: la centrale è descritta con gli accumuli, non anche con gli scambiatori.
  if (componentId === 'accumuli_acs') {
    for (const g of data.hotWater.compartiGeneratori || []) {
      const cols = acsColumns.filter((c) => c.generatoreId === g.id);
      if (!cols.length) continue;
      const zs = zones.filter((z) => z.colonneIds.some((id) => cols.some((c) => c.id === id)));
      const name = g.compartoEdificio.trim() ? `centrale ACS del comparto ${g.compartoEdificio.trim()}` : 'centrale ACS senza comparto indicato';
      const points = zs.reduce((a, z) => a + totalPointsOfUse(z), 0);
      const fed = cols.length === 1 ? `la ${columnName(cols[0])}` : `le colonne ${list(cols.map((c) => c.codice.trim() || 'senza codice'))}`;
      const reach = zs.length ? `, che ${cols.length === 1 ? 'serve' : 'servono'} ${plural(zs.length, 'zona', 'zone')} e ${plural(points, 'punto d’uso', 'punti d’uso')}` : '';
      fact(`la ${name}${g.generatore.trim() ? ` (${g.generatore.trim()})` : ''} alimenta ${fed}${reach}`);
    }
  }

  return out;
}

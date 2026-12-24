import { formatFourStateLabel, plantLabel } from './vracu.labels';
import { isUnverifiedState } from './vracu.logic';
import { formatMeasure, readMeasure } from './vracu.measure';
import { alertLimit, outOfAlert, temperatureReadings, type TemperatureReading } from './vracu.readings';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';

/**
 * Misure per lo stato di fatto: intervallo per grandezza e rinvio alla tabella che riporta ogni punto.
 * I valori fuori soglia si citano sempre uno per uno, con il punto; un valore non leggibile come numero resta com'è scritto.
 */
export const REFERENCE_LIMITS = { acsErogazioneMinC: 50, acsRicircoloMinC: 50, acsAccumuloMinC: 60, afsMaxC: 20 } as AlertThresholdsPreferences;

interface Value { point: string; raw: string | undefined }

function range(label: string, unit: string, values: Value[], points = true): string {
  const written = values.filter(v => v.raw?.trim());
  if (!written.length) return '';
  const read = written.map(v => ({ ...v, m: readMeasure(v.raw) }));
  const full = read.filter(v => v.m.state === 'valido').sort((a, b) => a.m.value! - b.m.value!);
  const others = read.filter(v => v.m.state !== 'valido').map(v => `${v.raw!.trim()} (${v.point || 'punto non identificato'})`);
  const min = full[0] && formatMeasure(full[0].m), max = full.length ? formatMeasure(full[full.length - 1].m) : '';
  const u = unit ? ' ' + unit : '';
  const where = !points || !full.length ? '' : full.length === 1 ? ` (${full[0].point || 'punto non identificato'})` : ` su ${full.length} punti`;
  const main = !full.length ? '' : (min === max ? min + u : `da ${min} a ${max}${u}`) + where;
  return `${label} ${[main, ...others].filter(Boolean).join('; ')}`;
}

const PLACE: Record<TemperatureReading['kind'], string> = {
  terminale: 'ai punti di erogazione', accumulo: 'nell’accumulo', ricircolo: 'al ritorno del ricircolo', altro: 'in altri punti della rete'
};

function temperatures(data: VracuChecklistData, keep: (r: TemperatureReading) => boolean, already: string): string[] {
  const groups = new Map<string, TemperatureReading[]>();
  for (const r of temperatureReadings(data).filter(keep)) {
    const label = `${r.circuit} ${PLACE[r.kind]}`;
    groups.set(label, [...(groups.get(label) || []), r]);
  }
  return [...groups].map(([label, list]) => {
    const out = list.filter(r => outOfAlert(r, REFERENCE_LIMITS) === true && !already.includes(`${r.name} (`));
    const text = range(label, '°C', list.map(r => ({ point: r.name, raw: r.raw })));
    if (!out.length) return text;
    return `${text}, fuori soglia (${list[0].circuit === 'AFS' ? '≤' : '≥'} ${alertLimit(list[0], REFERENCE_LIMITS)} °C): ${out.map(r => `${r.name} ${formatMeasure(r.measure)} °C`).join(', ')}`;
  });
}

/** `survey` è il testo dei riscontri del rilievo strutturato: i punti fuori soglia già citati lì non si ripetono. */
export function componentMeasures(data: VracuChecklistData, id: string, survey = ''): string[] {
  const out: string[] = [];
  const at = (table: string, ...items: (string | false | undefined)[]) => {
    const list = items.filter(Boolean);
    if (list.length) out.push(`${list.join('; ')} (Sez. ${table})`);
  };
  const other = (rule: RegExp) => (data.altreMisureNonPresente ? [] : data.altreMisureRows || [])
    .filter(r => r.valoreRilevato?.trim() && rule.test(r.grandezza || ''))
    .map(r => `${r.grandezza}: ${r.valoreRilevato.trim()}${r.puntoNote?.trim() ? ` (${r.puntoNote.trim()})` : ''}`);

  if (id === 'portata') {
    const rows = data.portataRows || [];
    const names = rows.filter(r => r.esito === 'non_rilevabile').map(r => r.terminale || 'terminale non identificato');
    at('8.2', range('portata singola', 'L/min', rows.map(r => ({ point: r.terminale, raw: r.portataSingola }))),
      range('contemporanea', 'L/min', rows.map(r => ({ point: r.terminale, raw: r.portataContemporanea }))),
      names.length > 0 && `non rilevabile per ${names.join(', ')}`);
    at('8.7', ...other(/pressione ai terminali|portata/i));
  }
  if (id === 'clorocopertura') {
    const rows = data.disinfettanteRows || [];
    const of = (get: (r: (typeof rows)[number]) => string | undefined) => rows.map(r => ({ point: r.puntoMisura, raw: get(r) }));
    at('8.4', range('disinfettante residuo', 'mg/L', of(r => r.disinfettanteResiduo)), range('pH', '', of(r => r.ph), false),
      range('conducibilità', 'µS/cm', of(r => r.conducibilita), false));
    const k = data.disinfectionKinetics;
    if (k?.includiNelReport && k.phRilevato != null && k.temperaturaAcqua != null) {
      const it = (n: number | null) => String(n ?? 'n.d.').replace('.', ',');
      const agent = k.agenteDisinfettante?.replace('cloro_gas', 'cloro gassoso').replace('_', k.agenteDisinfettante === 'perossido_argento' ? ' e ' : ' di ');
      out.push(`cinetica di disinfezione${agent ? ` (${agent})` : ''}: c×t = ${it(k.prodottoCt)} mg·min/L, frazione attiva HClO ${it(k.frazioneAcidoIpoclorosoPercentuale)}% a pH ${it(k.phRilevato)} e T ${it(k.temperaturaAcqua)} °C`);
    }
    at('8.7', ...other(/disinfettante|cloro/i));
  }
  if (id === 'filtri' || id === 'addolcitori') {
    const mine = (data.filtriRows || []).filter(r => (r.componenteUbicazione || r.tipo || r.durezzaValle || r.deltaP) && (r.tipo === 'addolcitore') === (id === 'addolcitori'));
    at('8.3', ...mine.map(r => [
      `${r.tipo ? plantLabel('tipoTrattamento', r.tipo) : 'trattamento'} ${r.componenteUbicazione || ''}`.trim(),
      r.statoElemento && plantLabel('statoFiltro', r.statoElemento), r.deltaP && `Δp ${r.deltaP} bar`,
      r.durezzaValle && `durezza a valle ${r.durezzaValle} °f`
    ].filter(Boolean).join(', ')));
    if (id === 'addolcitori') at('8.7', ...other(/durezza/i));
  }
  if (id === 'rami_morti' || id === 'flussaggi') {
    const rows = (data.ramiMortiRows || []).filter(r => r.ubicazione || r.condizione);
    if (id === 'rami_morti') {
      at('8.5', ...rows.map(r => [`${r.condizione ? plantLabel('condizioneTratto', r.condizione) : 'tratto'} ${r.ubicazione || ''}`.trim(),
        r.linea && `linea ${r.linea}`, `intercettabile a monte: ${plantLabel('intercettabile', r.intercettabileMonte).toLowerCase()}`].filter(Boolean).join(', ')));
    } else if (rows.length) {
      at('8.5', `${rows.length === 1 ? 'un tratto' : rows.length + ' tratti'} a rischio di ristagno da considerare nel programma`);
    }
  }
  if (id === 'accumuli_acs') {
    const h = data.hotWater;
    const known = (label: string, value: string) => isUnverifiedState(value) ? '' : `${label} ${formatFourStateLabel(value)}`;
    const count = h.numeroBollitori?.trim();
    // La mancata disinfezione è già tra gli scostamenti o tra i fattori con risposta negativa.
    const cleaning = data.sez7Answers['B12']?.risposta === 'NO' || data.frAnswers['FR.AC.2']?.risposta === 'NO';
    const plant = [
      count ? `n. bollitori ${count}` : known('accumuli ACS', h.bollitoriAccumuloPresenti),
      h.capacitaTotale?.trim() && `capacità totale ${h.capacitaTotale.trim()} L`, known('isolamento termico', h.bollitoriIsolati),
      !isUnverifiedState(h.collegamentoBollitori) && `collegamento ${plantLabel('collegamento', h.collegamentoBollitori)}`,
      !cleaning && known('disinfezione semestrale', h.disinfezioneSemestraleBollitori)
    ].filter(Boolean);
    if (plant.length) at('3.2', plant.join(', '));
    at('8.1', ...temperatures(data, r => r.kind === 'accumulo' && r.circuit === 'ACS', survey));
  }
  if (id === 'temperature') {
    at('8.1', ...temperatures(data, r => r.kind === 'terminale' || r.kind === 'altro' || (r.kind === 'accumulo' && r.circuit === 'AFS'), survey));
    at('8.7', ...other(/risalita della temperatura/i));
  }
  if (id === 'ricircolo_acs') {
    if (data.ricircoloNonPresente) out.push('rete di ricircolo ACS dichiarata non presente nella struttura');
    else {
      const rows = data.ricircoloRows || [];
      const name = (r: (typeof rows)[number]) => r.colonnaMontante?.trim() || 'colonna non identificata';
      const low = temperatures(data, r => r.kind === 'ricircolo', survey);
      const f = data.ricircoloFooter;
      at('8.6', range('mandata', '°C', rows.map(r => ({ point: name(r), raw: r.tempMandata }))), ...low,
        ...rows.filter(r => r.esito === 'NON_MISURABILE').map(r => `${name(r)}: ritorno non misurabile`),
        ...rows.filter(r => r.esito === 'CRITICO_LT_50' && !r.tempRitorno?.trim()).map(r => `${name(r)}: esito critico`),
        f.portataComplessiva && `portata di ricircolo ${f.portataComplessiva} L/min`,
        f.pompaRicircolo && `pompa ${plantLabel('pompa', f.pompaRicircolo)}`,
        f.valvoleBilanciamento && `valvole di bilanciamento ${plantLabel('valvole', f.valvoleBilanciamento)}`);
    }
  }
  if (id === 'scambiatori') {
    const g = data.hotWater.compartiGeneratori.filter(x => x.generatore?.trim());
    if (g.length) at('3.2', `generatori censiti: ${g.map(x => [x.compartoEdificio, x.generatore].filter(Boolean).join(', ')).join('; ')}`);
  }
  if (id === 'uta_umidificazione' && data.aeraulic.presente === 'SI') {
    at('3.4', [data.aeraulic.numeroUta && `n. UTA ${data.aeraulic.numeroUta}`,
      `umidificazione ad acqua liquida: ${formatFourStateLabel(data.aeraulic.umidificazioneAcquaLiquida)}`].filter(Boolean).join(', '));
  }
  if (id === 'torri_evaporative' && data.coolingTowers.presente === 'SI') {
    const t = data.coolingTowers;
    at('3.3', [t.numeroTorri && `n. torri ${t.numeroTorri}`, `esercizio ${plantLabel('esercizio', t.esercizio)}`,
      `iscrizione al catasto regionale: ${formatFourStateLabel(t.catastoRegionale)}`].filter(Boolean).join(', '));
  }
  return out;
}

/** Aspetto dell'acqua, scorrimento e ora dei rilievi: si scrivono una volta, raggruppando i punti con le stesse condizioni. */
export function measurementConditions(data: VracuChecklistData): string[] {
  const groups = (pairs: [string, string][], all: string) => {
    const map = new Map<string, string[]>();
    for (const [value, point] of pairs) if (value) map.set(value, [...(map.get(value) || []), point || 'punto non identificato']);
    return [...map].map(([value, points]) => `${value} · ${map.size === 1 && points.length === pairs.length && points.length > 1 ? all : points.join(', ')}`);
  };
  const conditions = groups((data.temperatureRows || []).filter(r => r.tempAcs || r.tempAfs).map(r => [
    [r.tempoScorrimento?.trim() && `Tempo di scorrimento: ${r.tempoScorrimento.trim()}`, r.oraRilievo?.trim() && `ore ${r.oraRilievo.trim()}`].filter(Boolean).join(', '),
    r.puntoControllo?.trim()]), 'tutti i punti di temperatura');
  const look = groups((data.disinfettanteRows || []).filter(r => r.puntoMisura || r.disinfettanteResiduo || r.ph).map(r => [
    r.torbiditaAspetto?.trim() ? `Aspetto dell’acqua: ${r.torbiditaAspetto.trim()}` : '', r.puntoMisura?.trim()]), 'tutti i punti di prelievo');
  return [...conditions, ...look];
}


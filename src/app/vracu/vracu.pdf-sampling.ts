import { PDF_TITLES, included } from './vracu.sections';
import { LEGIONELLA_REFERENCE_TABLES } from './vracu.legionella-tables';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import {
  calculateLeadAssessment,
  calculateSamplingPointsPlan,
  evaluateAnalyticalResultsForSurvey,
  evaluateCriticalWardAndWaterBirth,
  evaluateSampleConformity,
  evaluateTmvMaintenance,
  getDefaultLegionellaLimit,
  isUnverifiedState,
  parseAnalyticalReading,
  parseThresholdConstraintFromLimitString
} from './vracu.logic';
import { labReportsSummary, labReportsText, reportsAttached, resultsInReports } from './vracu.lab-reports';
import { formatFourStateLabel } from './vracu.labels';
import { measureDelta, readMeasure } from './vracu.measure';
import { alertLimit, controlPointKind, outOfAlert, returnOutOfAlert, rowOutOfAlert, temperatureReadings, type TemperatureReading } from './vracu.readings';
import { reportDate } from './vracu.report-style';
import type { PdfWriter } from './vracu.pdf-writer';
import { chapterRef, sec } from './vracu.report-order';
import { resolveReportText, splitReportBulletLines } from './vracu.report-text';
import type {
  AlertThresholdsPreferences, AnalyticalTableEvaluation, LeadSamplingRow, ParsedAnalyticalReading, ParsedLegionellaSampleReading,
  VracuChecklistData
} from './vracu.types';

const words = (value: string) => (value || '').replace(/_/g, ' ').toLowerCase();
const lines = (...items: (string | undefined)[]) => items.filter(Boolean).join('\n') || '—';
const numberIt = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 6 });
const hasValue = (...items: (string | undefined)[]) => items.some(v => v?.trim());

function groups(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  const evaluation = evaluateAnalyticalResultsForSurvey(data, thresholds);
  const plants = [evaluation.valutazionePrincipale, ...evaluation.valutazioniSecondarie]
    .filter(ev => ev.numeroCampioniTotali > 0);
  return { evaluation, plants };
}

function needsReview(ev: AnalyticalTableEvaluation): boolean {
  return ev.valutazioneProvvisoria || ev.richiedeValutazioneManuale ||
    (ev.tabellaApplicata === 'CRITICI_PARTO_ACQUA' && !!ev.campioniDettaglio?.some(p => !p.lod));
}

// Un punto può provenire dal programma di campionamento senza alcun prelievo.
function hasResult(reading: ParsedAnalyticalReading): boolean {
  return !['DATO_MANCANTE', 'IN_ATTESA', 'NON_INTERPRETABILE', 'NON_DETERMINATO'].includes(reading.interpretationStatus);
}

function includesEvaluation(data: VracuChecklistData, plants: AnalyticalTableEvaluation[]): boolean {
  return plants.every(ev => included(data.pdfExcluded, '7.' + ev.tabellaApplicata));
}

export function samplingSummary(data: VracuChecklistData): string {
  if (!included(data.pdfExcluded, '6.1')) return '';
  if (resultsInReports(data)) return labReportsSummary(data);
  const { evaluation, plants: all } = groups(data);
  const plants = all.filter(ev => included(data.pdfExcluded, '6.1.' + ev.tabellaApplicata));
  if (all.length && !plants.length) return '';
  const total = plants.reduce((n, ev) => n + ev.numeroCampioniTotali, 0);
  if (!total) return 'Alla data di redazione non sono disponibili risultati per la ricerca di Legionella.';
  const valid = plants.reduce((n, ev) => n + ev.numeroCampioniValidi, 0);
  if (!valid) {
    return plants.every(ev => ev.numeroCampioniInAttesa === ev.numeroCampioniTotali)
      ? 'Per i punti di prelievo indicati non sono disponibili risultati per la ricerca di Legionella.'
      : 'I dati disponibili per la ricerca di Legionella non consentono di determinare la fascia di concentrazione.';
  }
  const count = valid === 1 ? 'un risultato valutabile' : `${valid} risultati valutabili`;
  const summary = `Per la ricerca di Legionella ${valid === 1 ? 'è disponibile' : 'sono disponibili'} ${count}${valid < total ? ' su ' + total + ' registrazioni' : ''}.`;
  if (!includesEvaluation(data, plants)) return summary;
  if (evaluation.conflittoTabellaImpianto || plants.some(needsReview)) {
    return `${summary} La valutazione analitica è provvisoria. Il ${chapterRef('7')} indica le verifiche necessarie.`;
  }
  return plants.length === 1
    ? `${summary} La fascia di riferimento è «${plants[0].fasciaLabel}».`
    : `${summary} Il ${chapterRef('7')} riporta gli esiti e le indicazioni di intervento per tipologia di impianto.`;
}

function reading(raw?: string, lod?: number | null, loq?: number | null): string {
  return lines(raw?.trim() || 'Dato non disponibile', lod ? `LoD ${numberIt(lod)}` : '', loq ? `LoQ ${numberIt(loq)}` : '');
}

// Results imported from a lab CSV keep the reference to the original test report.
function labReport(r: ParsedLegionellaSampleReading['row']): string {
  const source = r.labResultSource;
  if (!source?.reportId) return '';
  return `Rapporto di prova ${source.reportId}` + (source.reportDate ? ` del ${reportDate(source.reportDate)}` : '');
}

function legionellaLimit(p: ParsedLegionellaSampleReading, ev: AnalyticalTableEvaluation): string {
  return ev.tabellaApplicata === 'CRITICI_PARTO_ACQUA'
    ? getDefaultLegionellaLimit(ev.tabellaApplicata, undefined, undefined, p.lod)
    : p.row.limiteRiferimento?.trim() || getDefaultLegionellaLimit(ev.tabellaApplicata);
}

function legionellaRow(p: ParsedLegionellaSampleReading, ev: AnalyticalTableEvaluation): string[] {
  const r = p.row;
  const critical = ev.tabellaApplicata === 'CRITICI_PARTO_ACQUA';
  const limit = legionellaLimit(p, ev);
  let result = evaluateSampleConformity(p.rawValue, limit, false, undefined, { lod: p.lod, loq: p.loq });
  if (critical && result && result !== 'in_attesa') {
    // Nei reparti critici anche un riscontro positivo inferiore alla soglia ordinaria richiede attenzione.
    const check = evaluateCriticalWardAndWaterBirth({ rows: [r], metodoLoDUfcL: p.lod, presenzaCasi: ev.presenzaCasi });
    if (check.numeroCampioniPositivi) result = 'superamento';
    else if (!p.lod || check.richiedeValutazioneManuale) result = 'verifica_manuale';
  } else if (p.interpretationStatus === 'POSITIVO_QUALITATIVO') {
    result = 'verifica_manuale';
  }
  const parameters = {
    legionella_spp: 'Legionella spp.',
    legionella_pneumophila_sg1: 'L. pneumophila sg 1',
    legionella_pneumophila_sg2_14: 'L. pneumophila sg 2–14'
  };
  return [
    lines(r.puntoPrelievo?.trim() || 'Punto non identificato', r.circuito, r.dataPrelievo ? 'Prelievo del ' + reportDate(r.dataPrelievo) : ''),
    lines(words(r.tipologiaPrelievo), words(r.configurazione)),
    r.tempPrelievo || '—',
    r.parametroRicercato ? parameters[r.parametroRicercato] : '—',
    lines(reading(p.rawValue, p.lod, p.loq), labReport(r)),
    lines(limit, result ? words(result) : 'Esito non disponibile')
  ];
}

/** Risultati nei referti allegati: la tabella serve a ritrovare il campione, non riporta colonne vuote. */
function samplingPoints(w: PdfWriter, ev: AnalyticalTableEvaluation): void {
  w.table(['Punto e linea', 'Modalità di prelievo', 'T (°C)', 'Parametro', 'Valore di riferimento'],
    (ev.campioniDettaglio || []).map(p => {
      const [point, mode, temperature, parameter] = legionellaRow(p, ev);
      return [point, mode, temperature, parameter, legionellaLimit(p, ev)];
    }), [34, 22, 9, 17, 18]);
}

function leadPoints(w: PdfWriter, rows: LeadSamplingRow[], surveyDate: string): void {
  w.label('Piombo (Pb) · punti di prelievo');
  w.table(['Punto e linea', 'Ristagno', 'Valore di riferimento', 'Note e azioni'], rows.map(r => {
    const { criterioNormativo: criterion } = calculateLeadAssessment([r], { referenceDate: r.dataPrelievo?.trim() || surveyDate });
    const standard = criterion.valoreParametricoUgL;
    const stored = parseThresholdConstraintFromLimitString(r.limiteUgL, standard, true).value;
    return [lines(r.puntoPrelievo || 'Punto non identificato', r.circuito, r.dataPrelievo?.trim() ? 'Prelievo del ' + reportDate(r.dataPrelievo) : ''),
      r.tempoRistagnoOre || '—', `≤ ${numberIt(Math.min(standard, stored ?? standard))} µg/L`, r.noteAzioni || '—'];
  }), [38, 16, 20, 26]);
}

function leadTable(w: PdfWriter, rows: LeadSamplingRow[], surveyDate: string): void {
  if (!rows.length) return;
  w.label('Piombo (Pb) · riscontri analitici');
  const warnings = new Set<string>();
  const values = rows.map(r => {
    // Una riga priva di data non deve ereditare quella del primo campione del lotto.
    const referenceDate = r.dataPrelievo?.trim() || surveyDate;
    const assessment = calculateLeadAssessment([r], { referenceDate });
    const criterion = assessment.criterioNormativo;
    const standard = criterion.valoreParametricoUgL;
    const stored = parseThresholdConstraintFromLimitString(r.limiteUgL, standard, true).value;
    const limit = Math.min(standard, stored ?? standard);
    assessment.avvertenze.forEach(warning => warnings.add(warning));
    const ref = criterion.dataRiferimentoUtilizzata;
    const outcome = assessment.esitoGlobale === 'NESSUN_CAMPIONE' ? 'Esito non disponibile' : words(assessment.esitoGlobale);
    return [
      lines(r.puntoPrelievo || 'Punto non identificato', r.circuito),
      ref ? lines(reportDate(ref), r.dataPrelievo?.trim() ? 'prelievo' : 'sopralluogo') : 'Data non disponibile',
      r.tempoRistagnoOre || '—',
      reading(r.valoreRilevatoUgL, r.metodoLoDUgL, r.metodoLoQUgL),
      lines(ref ? `≤ ${numberIt(limit)} µg/L` : 'Limite da verificare', outcome),
      r.noteAzioni || '—'
    ];
  });
  w.table(['Punto e linea', 'Data di riferimento', 'Ristagno', 'Risultato (µg/L)', 'Riferimento ed esito', 'Note e azioni'],
    values, [24, 16, 11, 13, 16, 20]);
  if (warnings.size) w.bullets([...warnings]);
}

const KIND_TEXT = {
  terminale: 'ai punti di erogazione', altro: 'ai punti di erogazione', accumulo: 'negli accumuli', ricircolo: 'al ritorno del ricircolo'
} as const;

/** Una frase per ciascun tipo di punto: la soglia di un accumulo non è quella di un rubinetto. */
function thermalSummary(data: VracuChecklistData, t: AlertThresholdsPreferences): string[] {
  const groups = new Map<string, TemperatureReading[]>();
  for (const r of temperatureReadings(data)) {
    if (r.table !== '8.1' || r.measure.state !== 'valido') continue;
    const key = r.circuit + KIND_TEXT[r.kind];
    groups.set(key, [...(groups.get(key) || []), r]);
  }
  return [...groups.values()].map(list => {
    const cold = list[0].circuit === 'AFS';
    const values = list.map(r => r.measure.value!);
    const min = Math.min(...values), max = Math.max(...values);
    const count = list.filter(r => outOfAlert(r, t) === true).length;
    const range = min === max ? `di ${numberIt(min)} °C` : `compresa tra ${numberIt(min)} e ${numberIt(max)} °C`;
    const limit = `alla soglia interna di ${numberIt(alertLimit(list[0], t))} °C`;
    const comparison = count === 0 ? `Nessuna misura è ${cold ? 'superiore' : 'inferiore'} ${limit}.`
      : count === 1 ? `Una misura è ${cold ? 'superiore' : 'inferiore'} ${limit}.`
      : `${count} misure su ${list.length} sono ${cold ? 'superiori' : 'inferiori'} ${limit}.`;
    return `La temperatura ${cold ? 'dell’acqua fredda sanitaria (AFS)' : 'dell’acqua calda sanitaria (ACS)'} ${KIND_TEXT[list[0].kind]} è risultata ${range}. ${comparison}`;
  });
}

const naturalOrder = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });
const pointKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** Intestazione della colonna del disinfettante: «cloro residuo», salvo un agente diverso dichiarato in Sez. 8.4. */
function residualLabel(d: VracuChecklistData): string {
  const agent = d.disinfectionKinetics?.agenteDisinfettante?.trim() || '';
  if (agent === 'biossido_cloro') return 'Biossido di cloro residuo (mg/L)';
  if (agent === 'perossido_argento') return 'Perossido residuo (mg/L)';
  if (agent && !['ipoclorito_sodio', 'cloro_gas'].includes(agent)) return 'Disinfettante residuo (mg/L)';
  return 'Cloro residuo (mg/L)';
}

/**
 * Un'unica tabella dei parametri di campo, ordinata per punto: temperature ACS e AFS,
 * cloro (o altro disinfettante) residuo, pH, conducibilità elettrica e portate. Un punto
 * misurato in più schede del sopralluogo occupa una sola riga; le portate indicano la linea.
 */
function writeFieldMeasurements(w: PdfWriter, d: VracuChecklistData,
  temps: { name: string; acs: string; afs: string }[], parameters: VracuChecklistData['disinfettanteRows'],
  flows: VracuChecklistData['portataRows']): void {
  interface Row { name: string; acs: string; afs: string; residual: string; ph: string; ce: string; flows: VracuChecklistData['portataRows'] }
  const rows = new Map<string, Row>();
  const row = (name: string, taken?: (r: Row) => boolean) => {
    let key = pointKey(name) || `#${rows.size}`;
    // Due misure dello stesso tipo sullo stesso punto restano su righe distinte.
    while (taken && rows.has(key) && taken(rows.get(key)!)) key += '#';
    if (!rows.has(key)) rows.set(key, { name: name.trim() || 'Punto non identificato', acs: '—', afs: '—', residual: '—', ph: '—', ce: '—', flows: [] });
    return rows.get(key)!;
  };
  for (const r of temps) Object.assign(row(r.name, x => x.acs !== '—' || x.afs !== '—'), { acs: r.acs, afs: r.afs });
  for (const r of parameters) {
    Object.assign(row(r.puntoMisura, x => x.residual !== '—' || x.ph !== '—' || x.ce !== '—'), {
      residual: r.disinfettanteResiduo?.trim() || '—', ph: r.ph?.trim() || '—', ce: r.conducibilita?.trim() || '—'
    });
  }
  // ACS e AFS dello stesso punto stanno nella stessa riga; due prove sulla stessa linea no.
  for (const r of flows) row(r.terminale, x => x.flows.some(f => f.linea === r.linea)).flows.push(r);
  if (!rows.size) return;
  const sorted = [...rows.values()].sort((a, b) => naturalOrder.compare(a.name, b.name));
  const flowCell = (r: Row, field: 'portataSingola' | 'portataContemporanea') => lines(...r.flows.map(f => {
    // L'esito si scrive solo quando aggiunge qualcosa ai valori misurati.
    const values = [f.portataSingola, f.portataContemporanea].filter(v => v?.trim()).length;
    const outcome = f.esito === 'non_rilevabile' || (f.esito && !values) ? words(f.esito) : '';
    const value = f[field]?.trim();
    const text = !value ? outcome || '—' : outcome && values === 2 ? `${value} (${outcome})` : value;
    return [f.linea, text].filter(Boolean).join(' ');
  }));
  const quality = temps.length + parameters.length > 0;
  const columns: [string, number, (r: Row) => string][] = [
    ['Punto di misura', flows.length ? 25 : 34, r => r.name],
    ...(quality ? [
      ['ACS (°C)', flows.length ? 11 : 14, r => r.acs], ['AFS (°C)', flows.length ? 11 : 14, r => r.afs],
      [residualLabel(d), flows.length ? 12 : 15, r => r.residual], ['pH', flows.length ? 7 : 9, r => r.ph],
      ['CE (µS/cm)', flows.length ? 10 : 14, r => r.ce]
    ] as [string, number, (r: Row) => string][] : []),
    ...(flows.length ? [
      ['Portata singola (L/min)', 11, r => flowCell(r, 'portataSingola')],
      ['Portata simultanea (L/min)', 13, r => flowCell(r, 'portataContemporanea')]
    ] as [string, number, (r: Row) => string][] : [])
  ];
  const total = columns.reduce((sum, [, width]) => sum + width, 0);
  w.table(columns.map(([title]) => title), sorted.map(r => columns.map(([, , cell]) => cell(r))),
    columns.map(([, width]) => width * 100 / total));
}

function measurements(w: PdfWriter, d: VracuChecklistData, t: AlertThresholdsPreferences): void {
  w.section('6.2', PDF_TITLES['6.2']);
  let temperatureCells = new Map<string, { name: string; acs: string; afs: string }>();
  if (w.include?.('6.2.temps', 'Temperature ai punti di controllo') !== false) {
    const temps = d.temperatureRows.filter(r => hasValue(r.puntoControllo, r.tempAcs, r.tempAfs, r.oraRilievo, r.tempoScorrimento));
    const summary = thermalSummary(d, t);
    if (summary.length) w.bullets(summary);
    else w.paragraph('Per i punti di controllo non sono disponibili valori numerici di temperatura.');
    const checked = (r: (typeof temps)[number], circuit: 'ACS' | 'AFS') => {
      const raw = (circuit === 'ACS' ? r.tempAcs : r.tempAfs)?.trim();
      if (!raw) return '—';
      const out = rowOutOfAlert(d, r, circuit, t);
      return lines(raw, out === null ? 'Da verificare' : out ? `Fuori soglia (${circuit === 'ACS' ? '≥' : '≤'} ${numberIt(alertLimit({ kind: controlPointKind(d, r), circuit }, t))})` : '');
    };
    if (temps.length) temperatureCells = new Map(temps.map(r => [r.id, { name: r.puntoControllo, acs: checked(r, 'ACS'), afs: checked(r, 'AFS') }]));
  }
  const parameters = d.disinfettanteRows.filter(r => hasValue(r.puntoMisura, r.disinfettanteResiduo, r.ph, r.conducibilita));
  const withParameters = parameters.length > 0 && w.include?.('6.2.parameters', 'Cloro residuo, pH e conducibilità') !== false;
  const flows = d.portataRows.filter(r => hasValue(r.terminale, r.portataSingola, r.portataContemporanea, r.esito));
  const withFlows = flows.length > 0 && w.include?.('6.2.flows', 'Portate ai terminali') !== false;
  writeFieldMeasurements(w, d, [...temperatureCells.values()], withParameters ? parameters : [], withFlows ? flows : []);

  const filters = d.filtriRows.filter(r => hasValue(r.componenteUbicazione, r.tipo, r.statoElemento, r.deltaP, r.durezzaValle, r.noteAddolcitore)
    || !isUnverifiedState(r.manutenzioneDocumentata));
  if (filters.length && w.include?.('6.2.filters', 'Filtri, addolcitori e trattamenti') !== false) w.table(['Trattamento e ubicazione', 'Stato e note', 'Δp (bar)', 'Durezza a valle (°f)', 'Manutenzione documentata'],
    filters.map(r => [lines(r.componenteUbicazione, r.tipo), lines(words(r.statoElemento), r.noteAddolcitore), r.deltaP,
      r.durezzaValle, formatFourStateLabel(r.manutenzioneDocumentata, d.naMotivi?.['filtro_' + r.id])]), [28, 29, 10, 14, 19]);
  const branches = d.ramiMortiRows.filter(r => hasValue(r.ubicazione, r.condizione) || !isUnverifiedState(r.intercettabileMonte));
  if (branches.length && w.include?.('6.2.branches', 'Rami morti e linee poco utilizzate') !== false) w.table(['Tratto di rete', 'Linea', 'Condizione', 'Intercettabile a monte'],
    branches.map(r => [r.ubicazione, r.linea, words(r.condizione), formatFourStateLabel(r.intercettabileMonte, d.naMotivi?.['ramo_' + r.id])]), [39, 12, 24, 25]);

  const hasReturn = d.ricircoloNonPresente || d.ricircoloRows.some(r => hasValue(r.colonnaMontante, r.tempMandata, r.tempRitorno, r.esito))
    || Object.values(d.ricircoloFooter).some(Boolean);
  if (hasReturn && w.include?.('6.2.ricircolo', 'Rete di ricircolo ACS') !== false) {
    if (d.ricircoloNonPresente) {
      w.note('Secondo le informazioni acquisite, la rete di ricircolo dell’acqua calda sanitaria è assente.');
    } else {
      const returns = d.ricircoloRows.filter(r => hasValue(r.colonnaMontante, r.tempMandata, r.tempRitorno, r.esito));
      if (returns.length) {
        const legend = { CONFORME_GE_50: 'In soglia', CRITICO_LT_50: 'Fuori soglia', NON_MISURABILE: 'Non misurabile' };
        w.table(['Ricircolo ACS · colonna', 'Mandata (°C)', 'Ritorno (°C)', 'Differenza (°C)', `Soglia interna ≥ ${numberIt(t.acsRicircoloMinC)} °C`],
          returns.map(r => {
            const difference = measureDelta(r.tempMandata, r.tempRitorno);
            const delta = difference !== null ? numberIt(difference) : r.deltaMandataRitorno;
            const out = returnOutOfAlert(r, t);
            const state = out !== null ? (out ? 'Fuori soglia' : 'In soglia')
              : readMeasure(r.tempRitorno).state !== 'vuoto' && r.esito !== 'NON_MISURABILE' ? 'Da verificare' : r.esito ? legend[r.esito] : '—';
            return [r.colonnaMontante, r.tempMandata, r.tempRitorno, delta || '—', state];
          }), [33, 15, 15, 15, 22]);
      }
      const f = d.ricircoloFooter;
      const details = [f.portataComplessiva && `Portata di ricircolo ${f.portataComplessiva} L/min`,
        f.pompaRicircolo && `Pompa ${f.pompaRicircolo}`, f.orariTemporizzazione,
        f.valvoleBilanciamento && `Valvole di bilanciamento ${words(f.valvoleBilanciamento)}`].filter(Boolean);
      if (details.length) w.note(details.join(' · '));
    }
  }
  const other = d.altreMisureRows.filter(r => hasValue(r.valoreRilevato, r.puntoNote));
  if (!d.altreMisureNonPresente && other.length && w.include?.('6.2.other', 'Altri parametri') !== false) w.table(['Altri parametri', 'Valore rilevato', 'Punto di misura e note'],
    other.map(r => [r.grandezza, r.valoreRilevato, r.puntoNote]), [40, 20, 40]);

  const hasTmv = !isUnverifiedState(d.tmvAudit?.presente) || d.tmvAudit?.noteGenerali?.trim();
  if (hasTmv && w.include?.('6.2.tmv', 'Valvole termostatiche e miscelatori') !== false) {
    const tmv = evaluateTmvMaintenance(d, t);
    if (tmv.presente === 'SI') {
      w.label('Valvole termostatiche e miscelatori (TMV)');
      const level = tmv.rischioTmvLivello;
      const result = level === 'NON_VERIFICATO'
        ? 'Le verifiche disponibili non consentono di determinare il livello di rischio.'
        : `Il livello di rischio relativo ai miscelatori termostatici è ${words(level)}.`;
      w.paragraph(result);
      w.bullets([
        `Verifiche con esito negativo · ${tmv.noCount}`,
        `Verifiche da completare · ${tmv.unverifiedCount}`,
        ...(level === 'ALTO' ? [`Dispositivi critici · ${tmv.criticalDevices}`] : []),
        ...(level === 'MEDIO' ? [`Dispositivi da sottoporre ad approfondimento · ${tmv.attentionDevices}`] : [])
      ]);
      const notes = new Map<string, string[]>();
      w.table(['Codice', 'Verifica', 'Risposta'], VRACU_SCHEMA.tmvChecklist.map(def => {
        const item = d.tmvAudit?.checklist?.[def.id];
        const note = item?.note?.trim();
        if (note) notes.set(note, [...(notes.get(note) || []), def.code]);
        return [def.code, def.title, formatFourStateLabel(item?.risposta)];
      }), [13, 68, 19]);
      if (notes.size) w.bullets([...notes].map(([text, codes]) =>
        `${codes.length === VRACU_SCHEMA.tmvChecklist.length ? 'Tutte le verifiche' : codes.join(', ')} · ${text}`));
      const reasons = (d.tmvAudit?.devices || []).flatMap(device =>
        (['valvoleRitegno', 'puliziaFiltri', 'testFailSafe'] as const).filter(key => device[key] === 'NA').map(key => {
          const label = { valvoleRitegno: 'Valvole di ritegno', puliziaFiltri: 'Pulizia filtri', testFailSafe: 'Prova di sicurezza' };
          return [device.ubicazione || device.id, label[key], d.naMotivi?.[`tmv_${device.id}_${key}`]?.trim() || 'Motivazione non riportata'];
        }));
      if (reasons.length) w.table(['Dispositivo', 'Verifica non applicabile', 'Motivazione'], reasons, [30, 30, 40]);
      const anomalies = tmv.deviceEvaluations.filter(dev => dev.anomalie.length);
      if (anomalies.length) w.table(['Dispositivo', 'Anomalie da verificare'], anomalies.map(dev =>
        [dev.ubicazione, lines(...dev.anomalie)]), [32, 68]);
    } else if (tmv.presente === 'NO' || tmv.presente === 'NA') {
      w.note(lines(tmv.presente === 'NO' ? 'I miscelatori termostatici risultano assenti.' :
        'La verifica dei miscelatori termostatici è stata dichiarata non applicabile.', d.tmvAudit?.naMotivo));
    }
    if (d.tmvAudit?.noteGenerali) w.bullets(splitReportBulletLines(d.tmvAudit.noteGenerali));
  }

}

function programme(w: PdfWriter, data: VracuChecklistData, thresholds: AlertThresholdsPreferences): void {
  w.section('6.3', PDF_TITLES['6.3']);
  const plan = calculateSamplingPointsPlan(data, thresholds);
  if (plan.configurazioneIncompleta) {
    w.paragraph('La descrizione degli impianti è incompleta. Il numero e la frequenza dei prelievi restano da confermare.');
  } else if (plan.impiantiAssenti) {
    w.paragraph('In base alla configurazione dichiarata, non risultano impianti per i quali programmare i prelievi.');
  }
  if (plan.totalePianificatiAttivi) {
    const n = plan.totalePianificatiAttivi;
    const sites = [
      ['Acqua calda sanitaria', plan.totaleAcs],
      ['Acqua fredda sanitaria', plan.totaleAfs],
      ['Impianti speciali', plan.totaleImpiantiSpeciali],
      ['Altri punti e criticità locali', plan.totaleCriticitaRilievi]
    ].filter(([, count]) => count).map(([system, count]) => `${system} · ${count}`);
    const frequency = plan.impiantiAssenti ? 'Da definire' :
      lines(plan.frequenzaMonitoraggio, plan.configurazioneIncompleta ? 'Provvisoria, da confermare' : '');
    w.paragraph(`Il programma di campionamento proposto per la ricerca di Legionella prevede ${n === 1 ? 'un punto di prelievo' : n + ' punti di prelievo'}. Il programma indica i punti previsti. L’esecuzione dei prelievi richiede evidenza documentale.`);
    w.table(['Punti per circuito', 'Composizione del piano', 'Frequenza proposta'],
      [[lines(...sites), lines(`Minimi inclusi · ${plan.totaleMinimoNormativo}`, `Raccomandati · ${plan.totaleRaccomandatoAggiuntivo}`,
        `Aggiunti dal tecnico · ${plan.totaleAggiuntiviTecnico}`), frequency]], [36, 32, 32]);
    if (!plan.impiantiAssenti) w.note('Frequenza del monitoraggio · ' + plan.motivazioneFrequenza);
  }
  if (plan.puntiPiomboConsigliati) w.note(`La proposta di monitoraggio del piombo prevede ${plan.puntiPiomboConsigliati === 1 ? 'un punto di prelievo' : plan.puntiPiomboConsigliati + ' punti di prelievo'} sulla rete di acqua fredda potabile, da confermare nel piano di autocontrollo.`);
  const choices = plan.puntiConsigliati.filter(p => p.stato === 'escluso' || p.noteTecnico || p.isCustomTecnico);
  if (choices.length) w.table(['Punto', 'Indicazione del tecnico', 'Motivazione e note'], choices.map(p => [
    p.etichettaPunto, p.stato === 'escluso' ? 'Escluso' : p.isCustomTecnico ? 'Aggiuntivo' : 'Incluso',
    lines(p.stato === 'escluso' ? p.motivoEsclusione || 'Motivazione non documentata' : p.isCustomTecnico ? p.motivazione : '', p.noteTecnico)
  ]), [38, 20, 42]);
  if (data.samplingCalculator?.noteMetodologiche) w.bullets(splitReportBulletLines(data.samplingCalculator.noteMetodologiche));
}

// Convert application-specific prompts to findings without changing the underlying criteria.
function reportWarning(text: string): string {
  if (text.startsWith('Esclusione normativa LG 2015')) {
    return 'I reparti con pazienti a rischio molto elevato e le vasche per il parto in acqua sono esclusi dalla tabella 11. Per questi ambiti si applica il criterio di assenza (< LoD) indicato nelle Linee guida del 7 maggio 2015, pag. 46.';
  }
  if (text.startsWith('Reparti critici / vasche parto in acqua dichiarati')) {
    return 'Per i reparti critici o le vasche per il parto in acqua dichiarati presenti, gli eventuali campioni richiedono una valutazione separata secondo il criterio di assenza (< LoD).';
  }
  if (text.startsWith('Torri evaporative presenti nella struttura')) {
    return 'Gli eventuali campioni delle torri evaporative richiedono una valutazione distinta da quella dell’impianto idrico, secondo la tabella 7.';
  }
  if (text.startsWith('Vasche idromassaggio presenti nella struttura')) {
    return 'Gli eventuali campioni delle vasche per idromassaggio richiedono una valutazione specifica secondo la tabella 8.';
  }
  if (text.startsWith('Incongruenza impianto/tabella: ')) {
    return text.replace('Incongruenza impianto/tabella: ', 'Incongruenza tra impianto e tabella · ')
      .replace(/in Sezione [35] /, 'secondo i dati del sopralluogo ');
  }
  if (text.startsWith('Stato "Presenza casi" NON VERIFICATO')) {
    return text.replace('Stato "Presenza casi" NON VERIFICATO', 'Presenza di casi clinici non verificata')
      .replace(': ', ' · ').replace('revisione VR', 'revisione della valutazione del rischio');
  }
  if (/^\d+ campione\/i /.test(text)) {
    return text.replace(/^(\d+) campione\/i/, (_, n: string) => n === '1' ? '1 campione' : n + ' campioni')
      .replace('risultano ancora vuoti o in attesa di referto e sono esclusi', 'senza esito definitivo, esclusi')
      .replace('inserire il risultato quantitativo', 'è necessario acquisire il risultato quantitativo')
      .replace(/^1 campione riportano /, '1 campione riporta ')
      .replace(': ', ' · ');
  }
  return text;
}

/** I valori sono nei referti: la relazione riporta il criterio con cui leggerli, non una fascia. */
function interventionsFromReports(w: PdfWriter, evaluation: ReturnType<typeof groups>['evaluation'], plants: AnalyticalTableEvaluation[]): void {
  w.paragraph('L’intervento richiesto si individua confrontando la concentrazione di Legionella riportata nei referti del laboratorio con i criteri delle Linee guida del 7 maggio 2015.');
  for (const ev of plants.length ? plants : [evaluation.valutazionePrincipale]) {
    if (w.include?.('7.' + ev.tabellaApplicata, ev.tabellaTitolo) === false) continue;
    const reference = LEGIONELLA_REFERENCE_TABLES[ev.tabellaApplicata];
    w.label(ev.tabellaTitolo);
    if (!reference) {
      w.paragraph('Per questi ambienti si applica il criterio di assenza (< LoD): qualsiasi riscontro positivo richiede un intervento.');
    } else if (w.include?.('7.riferimento', 'Tabelle di intervento delle Linee guida') !== false) {
      w.note(reference.title);
      w.table(['Legionella (UFC/L)', 'Intervento richiesto'], reference.rows.map(r => [r.range, r.action]), [22, 78]);
    }
  }
}

function interventions(w: PdfWriter, data: VracuChecklistData, { evaluation, plants }: ReturnType<typeof groups>): void {
  w.chapter(7, PDF_TITLES['7']);
  if (resultsInReports(data)) {
    interventionsFromReports(w, evaluation, plants);
    return;
  }
  if (!plants.length) {
    const reference = included(data.pdfExcluded, '8.2') ? ' Il ' + sec('8.2') + ' riporta l’esito della valutazione del rischio.' : '';
    w.paragraph('In assenza di risultati per la ricerca di Legionella non è possibile individuare gli interventi in funzione della concentrazione.' + reference);
    return;
  }
  const visible = plants.filter(ev => w.include?.('7.' + ev.tabellaApplicata, ev.tabellaTitolo) !== false);
  if (!visible.length) {
    w.paragraph('Le indicazioni di intervento dipendono dalla tipologia di impianto e dai riscontri analitici.');
    return;
  }
  const main = evaluation.valutazionePrincipale;
  const cases = {
    SI: 'Risultano segnalati casi clinici associati alla struttura.',
    NO: 'Non risultano segnalati casi clinici associati alla struttura.',
    NON_VERIFICATO: 'La presenza di casi clinici associati alla struttura non è stata verificata.'
  };
  const confirmation = main.confermaRisultato === 'NON_SPECIFICATO' || !visible.some(ev => ev.numeroCampioniValidi)
    ? '' : ` Stato del riscontro · ${words(main.confermaRisultato)}.`;
  w.paragraph(`I criteri di intervento delle Linee guida del 7 maggio 2015 tengono conto della tipologia di impianto, della concentrazione rilevata e delle segnalazioni di casi clinici. ${cases[main.presenzaCasi]}${confirmation}`);
  if (visible.some(ev => ev.numeroCampioniInAttesa < ev.numeroCampioniTotali)) {
    w.note('Le indicazioni tecniche riportate richiedono la valutazione del tecnico incaricato e non costituiscono prescrizioni automatiche.');
  }
  if (evaluation.conflittoTabellaImpianto && visible.includes(main)) {
    w.note('La tabella di riferimento non corrisponde alla tipologia di impianto dichiarata. La conferma degli interventi è subordinata alla verifica del criterio applicabile.');
  }
  const shownReferences = new Set<string>();
  const showReferences = w.include?.('7.riferimento', 'Tabelle di intervento delle Linee guida') !== false;
  for (const ev of visible) {
    w.label(ev.tabellaTitolo);
    const reference = LEGIONELLA_REFERENCE_TABLES[ev.tabellaApplicata];
    if (reference && showReferences && !shownReferences.has(ev.tabellaApplicata)) {
      shownReferences.add(ev.tabellaApplicata);
      w.note(reference.title);
      w.table(['Legionella (UFC/L)', 'Intervento richiesto'], reference.rows.map(r =>
        [r.band === ev.fasciaConcentrazione && ev.numeroCampioniValidi ? lines(r.range, 'Fascia riscontrata') : r.range, r.action]), [22, 78]);
    }
    if (ev.numeroCampioniInAttesa === ev.numeroCampioniTotali) {
      w.paragraph('Per i punti indicati non sono disponibili risultati. La valutazione degli interventi in funzione della concentrazione resta sospesa.');
      continue;
    }
    const provisional = needsReview(ev) || evaluation.conflittoTabellaImpianto;
    const valid = ev.numeroCampioniValidi;
    if (valid) {
      const basis = valid === 1 ? 'un risultato valutabile' : `${valid} risultati valutabili`;
      const prevalence = ev.numeroCampioniPositivi
        ? ` Campioni positivi secondo il criterio applicato · ${ev.numeroCampioniPositivi} su ${valid} (${numberIt(ev.percentualePositivita)} %).` : '';
      if (ev.tabellaApplicata === 'CRITICI_PARTO_ACQUA') {
        w.paragraph(provisional && !ev.numeroCampioniPositivi
          ? 'Il criterio di assenza deve essere verificato rispetto al limite di rilevabilità del metodo.'
          : `Esito della verifica di assenza · ${ev.fasciaLabel}.${prevalence}`);
      } else {
        w.paragraph(`La fascia di concentrazione «${ev.fasciaLabel}» è stata determinata sulla base di ${basis}.${prevalence}`);
      }
    } else {
      w.paragraph('La determinazione della fascia di concentrazione richiede l’acquisizione o la verifica dei risultati del laboratorio.');
    }
    if (provisional) w.note('L’esito della valutazione è provvisorio e richiede la verifica del tecnico incaricato.');
    if (['CRITICO', 'AZIONE_RICHIESTA', 'ATTENZIONE'].includes(ev.severitaEsito)) {
      w.label(ev.severitaEsito === 'CRITICO' ? 'Criticità · interventi immediati' : 'Misure di controllo');
    }
    const actions = ev.azioniControllo.length ? ev.azioniControllo : ev.raccomandazioniTecniche;
    const checks = new Set(actions);
    const spa = ev.vascaDettaglio;
    if (spa && (spa.necessitaRevisioneValutazione.richiesto || !provisional)) {
      checks.add(spa.sospensioneUtilizzoGestioneQualificata.dettaglio);
      if (spa.sospensioneUtilizzoGestioneQualificata.condizioniRiapertura) checks.add(spa.sospensioneUtilizzoGestioneQualificata.condizioniRiapertura);
    }
    if (checks.size) w.bullets([...checks]);
    // Gli avvisi della scheda contengono anche istruzioni di compilazione e riferimenti alla vecchia numerazione.
    const warnings = ev.avvertenze.filter(text => !text.includes('Sez. 7 (F6)') &&
      !/^Stato "Presenza casi" NON VERIFICATO[^:]*\.$/.test(text));
    if (ev.paritaEsattaSogliaPrevalenza && ev.richiedeValutazioneManuale && ev.motivoValutazioneManuale) warnings.push(ev.motivoValutazioneManuale);
    if (warnings.length) w.bullets(warnings.map(reportWarning));
  }
  const alerts = visible.flatMap(ev => ev.avvisiSogliaInterna || []);
  if (alerts.length && w.include?.('7.avvisi', 'Segnalazioni gestionali') !== false) {
    w.label('Segnalazioni gestionali');
    w.note('Le soglie interne hanno finalità gestionali e sono distinte dai criteri di classificazione delle Linee guida.');
    w.bullets(alerts.map(a => `${a.puntoPrelievo} · ${a.valoreOriginale} · ${a.sogliaInternaLabel}`));
  }
}

export function writeSampling(w: PdfWriter, data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): void {
  const evaluation = groups(data, thresholds);
  const inReports = resultsInReports(data);
  const lead = (data.leadRows || []).filter(r => hasValue(r.puntoPrelievo, r.valoreRilevatoUgL, r.noteAzioni, r.dataPrelievo));
  w.chapter(6, PDF_TITLES['6']);
  if (included(data.pdfExcluded, '6.1') && !inReports) {
    w.paragraph('Gli eventuali risultati analitici si riferiscono alle condizioni dell’acqua nel luogo e al momento del prelievo e vanno interpretati alla luce dei rilievi in sito.');
  }
  w.section('6.1', PDF_TITLES['6.1']);
  const plants = evaluation.plants.filter(ev => w.include?.('6.1.' + ev.tabellaApplicata, ev.tabellaTitolo) !== false);
  const showLead = lead.length && w.include?.('6.1.piombo', 'Piombo (Pb) · riscontri analitici') !== false;
  const h = data.legionellaHeader;
  const lab = [h.laboratorio && `Laboratorio incaricato · ${h.laboratorio}`, h.dataConsegna && `Consegna dei campioni · ${reportDate(h.dataConsegna)}`,
    // Un referto già allegato non è più atteso.
    reportsAttached(data) ? '' : h.rapportiAttesiEntro && `Data prevista per i referti del laboratorio · ${reportDate(h.rapportiAttesiEntro)}`].filter(Boolean);
  if (inReports) w.paragraph(labReportsText(data));
  if (lab.length) w.bullets(lab);
  if (evaluation.plants.length && !plants.length && !lab.length && !showLead) {
    w.paragraph('Le tabelle dei punti di prelievo non sono incluse nel presente estratto.');
  }
  if (!inReports && !evaluation.plants.length && !h.dataConsegna?.trim()) {
    w.paragraph('La documentazione disponibile non riporta punti di prelievo né risultati per la ricerca di Legionella. In assenza di dati analitici non è possibile escludere la presenza del batterio.');
  }
  const orphanTemperatures = data.legionellaRows.filter(r => r.tempPrelievo?.trim() && !hasValue(r.puntoPrelievo, r.valoreRilevato));
  if (orphanTemperatures.length) w.bullets(orphanTemperatures.map(r =>
    `Temperatura al prelievo in un punto non identificato · ${r.tempPrelievo} °C ${r.circuito || ''}`));
  const samples = plants.flatMap(ev => ev.campioniDettaglio || []);
  const analyticalResult = samples.some(hasResult);
  if (samples.length && !inReports) {
    const hot = samples.filter(p => p.row.circuito === 'ACS').length;
    const cold = samples.filter(p => p.row.circuito === 'AFS').length;
    const circuits = [hot && `${hot} sulla rete calda`, cold && `${cold} sulla rete fredda`,
      samples.length - hot - cold && `${samples.length - hot - cold} senza indicazione di linea`].filter(Boolean);
    const entries = samples.length === 1 ? 'una registrazione' : `${samples.length} registrazioni`;
    const detail = hot === samples.length ? ' sulla rete di acqua calda sanitaria'
      : cold === samples.length ? ' sulla rete di acqua fredda sanitaria'
      : ` (${circuits.join(', ')})`;
    const result = analyticalResult ? 'I risultati disponibili sono confrontati con i rispettivi valori di riferimento.'
      : 'Le registrazioni disponibili non consentono di formulare un giudizio di conformità.';
    const reference = analyticalResult && includesEvaluation(data, plants) ? ' Il ' + chapterRef('7') + ' riporta la valutazione per tipologia di impianto.' : '';
    w.paragraph(`La documentazione relativa alla ricerca di Legionella comprende ${entries}${detail}. ${result}${reference}`);
  }
  for (const ev of plants) {
    w.label(ev.tabellaTitolo);
    if (inReports) samplingPoints(w, ev);
    else w.table(['Punto e linea', 'Modalità di prelievo', 'T (°C)', 'Parametro', 'Risultato (UFC/L)', 'Riferimento ed esito'],
      (ev.campioniDettaglio || []).map(p => legionellaRow(p, ev)), [25, 18, 8, 15, 15, 19]);
  }
  if (showLead && inReports) leadPoints(w, lead, data.general.dataSopralluogo);
  else if (showLead) leadTable(w, lead, data.general.dataSopralluogo);
  const leadResult = showLead && lead.some(r => hasResult(parseAnalyticalReading(r.valoreRilevatoUgL)));
  if (analyticalResult || leadResult) {
    w.note('Le sigle LoD e LoQ indicano rispettivamente il limite di rilevabilità e il limite di quantificazione del metodo analitico.');
  }
  if (!inReports && (analyticalResult || leadResult || h.dataConsegna?.trim() || (showLead && lead.some(r => r.dataPrelievo?.trim())))) {
    w.note('I referti del laboratorio relativi ai campionamenti effettuati saranno allegati separatamente alla presente relazione a cura del tecnico incaricato.');
  }
  const notes = splitReportBulletLines(resolveReportText(data.reportTextOverrides, 'report', 'sez88.notaCampionamento', ''));
  if (notes.length && w.include?.('6.1.note', 'Note di campionamento') !== false) w.bullets(notes);
  measurements(w, data, thresholds);
  programme(w, data, thresholds);
  interventions(w, data, evaluation);
}

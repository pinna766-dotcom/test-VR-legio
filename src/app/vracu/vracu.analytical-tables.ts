import {
  AlertThresholdsPreferences,
  AnalyticalCasesState,
  AnalyticalConfirmationState,
  AnalyticalEvaluationInput,
  AnalyticalTableEvaluation,
  AnalyticalTableId,
  CriticalLodBandId,
  FourState,
  LegionellaSamplingRow,
  LotPrevalenceAssessment,
  MultiPlantAnalyticalEvaluation,
  ParsedLegionellaSampleReading,
  SampleSystemScope,
  StructureIdentification,
  Table11BandId,
  Table6BandId,
  Table7BandId,
  Table8BandId,
  Table8SeparatedActions,
  VracuChecklistData
} from './vracu.types';
import { isDocumentedLegionellaSample } from './vracu-report-samples';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import {
  evaluateLegionellaInternalAlerts,
  normalizeAnalyticalTableIdCore,
  parseLegionellaSampleReading
} from './vracu.analytical';

export const normalizeAnalyticalTableId = normalizeAnalyticalTableIdCore;

export function isHealthcareFacility(data?: Partial<VracuChecklistData> | null): boolean {
  const s = data?.structure;
  if (!s) return false;
  return (
    s.tipologia === 'nosocomiale' ||
    s.sottotipoPrioritario === 'sanitaria_con_ricovero' ||
    s.sottotipoPrioritario === 'sanitaria_senza_ricovero' ||
    s.localiSanitariInImmobile === 'SI'
  );
}

export function resolveCasesPresence(data?: Partial<VracuChecklistData> | null): AnalyticalCasesState {
  const explicit = data?.structure?.legionellaCasiSegnalati;
  if (explicit === 'SI' || explicit === 'NO' || explicit === 'NON_VERIFICATO') {
    return explicit;
  }
  // Rilievo ispettivo Sez. 7 F6: "Non risultano casi di legionellosi associati alla struttura?"
  // Risposta "NO" => risultano casi segnalati ('SI'); Risposta "SI" => nessun caso ('NO')
  const f6 = data?.sez7Answers?.['F6']?.risposta;
  if (f6 === 'NO') return 'SI';
  if (f6 === 'SI') return 'NO';
  return 'NON_VERIFICATO';
}

export function resolveConfirmationState(data?: Partial<VracuChecklistData> | null): AnalyticalConfirmationState {
  const explicit = data?.structure?.legionellaConfermaEsito;
  if (
    explicit === 'primo_rilievo' ||
    explicit === 'confermato' ||
    explicit === 'non_confermato' ||
    explicit === 'NON_SPECIFICATO'
  ) {
    return explicit;
  }
  return 'NON_SPECIFICATO';
}

export function resolveApplicableAnalyticalTable(
  data?: Partial<VracuChecklistData> | null,
  rowScope?: SampleSystemScope
): AnalyticalTableId {
  if (rowScope === 'TORRE_EVAPORATIVA') return 'TABELLA_7';
  if (rowScope === 'VASCA_IDROMASSAGGIO') return 'TABELLA_8';
  if (rowScope === 'REPARTO_CRITICO_PARTO') return 'CRITICI_PARTO_ACQUA';
  if (rowScope === 'IMPIANTO_IDRICO') {
    return isHealthcareFacility(data) ? 'TABELLA_11' : 'TABELLA_6';
  }

  const s = data?.structure;
  if (s?.tabellaRiferimento) {
    return normalizeAnalyticalTableId(s.tabellaRiferimento);
  }
  if (isHealthcareFacility(data)) {
    return 'TABELLA_11';
  }
  if (data?.coolingTowers?.presente === 'SI' && data.structure?.tipologia === 'industriale') {
    return 'TABELLA_7';
  }
  if (data?.otherPlantsPresence?.vasche === 'presente' && data.structure?.tipologia === 'termale') {
    return 'TABELLA_8';
  }
  return 'TABELLA_6';
}

export function resolveApplicableAnalyticalTableWithDiagnostics(
  data?: Partial<VracuChecklistData> | null,
  rowScope?: SampleSystemScope
): {
  tableId: AnalyticalTableId;
  isProvisional: boolean;
  missingData: string[];
} {
  const tableId = resolveApplicableAnalyticalTable(data, rowScope);
  const missingData: string[] = [];
  const s = data?.structure;
  if (!rowScope && !s?.tabellaRiferimento && !s?.tipologia && !s?.sottotipoPrioritario) {
    missingData.push(
      'Tipologia di struttura/impianto e tabella di riferimento non specificate: applicata in via provvisoria la Tabella 6 LG 2015 fino a verifica del contesto reale.'
    );
  }
  return {
    tableId,
    isProvisional: missingData.length > 0,
    missingData
  };
}

function normalizeCasesArg(val?: AnalyticalCasesState | boolean): AnalyticalCasesState {
  if (val === true || val === 'SI') return 'SI';
  if (val === false || val === 'NO') return 'NO';
  return 'NON_VERIFICATO';
}

function normalizeConfirmationArg(val?: AnalyticalConfirmationState | boolean): AnalyticalConfirmationState {
  if (val === true || val === 'confermato') return 'confermato';
  if (val === false) return 'non_confermato';
  if (
    val === 'primo_rilievo' ||
    val === 'non_confermato' ||
    val === 'NON_SPECIFICATO'
  ) {
    return val;
  }
  return 'NON_SPECIFICATO';
}

function getActiveRows(rows: LegionellaSamplingRow[]): LegionellaSamplingRow[] {
  return (rows || []).filter(isDocumentedLegionellaSample);
}

interface PartitionedSamples {
  allParsed: ParsedLegionellaSampleReading[];
  validQuantitative: ParsedLegionellaSampleReading[];
  pendingOrEmpty: ParsedLegionellaSampleReading[];
  uninterpretableOrUndetermined: ParsedLegionellaSampleReading[];
  qualitativePositives: ParsedLegionellaSampleReading[];
  openEndedPositives: ParsedLegionellaSampleReading[];
  ambiguousUpperCensored: ParsedLegionellaSampleReading[];
}

function partitionSamplesForNumericTable(
  rows: LegionellaSamplingRow[],
  tableId: 'TABELLA_6' | 'TABELLA_7' | 'TABELLA_8' | 'TABELLA_11',
  metodoLoDUfcL?: number | null
): PartitionedSamples {
  const baseMax = tableId === 'TABELLA_7' ? 1000 : 100;
  const topCutoff = tableId === 'TABELLA_7' ? 100000 : tableId === 'TABELLA_8' ? 1000 : 10000;

  const allParsed = rows.map((row) =>
    parseLegionellaSampleReading(row, { metodoLoDUfcL, tableId })
  );

  const validQuantitative: ParsedLegionellaSampleReading[] = [];
  const pendingOrEmpty: ParsedLegionellaSampleReading[] = [];
  const uninterpretableOrUndetermined: ParsedLegionellaSampleReading[] = [];
  const qualitativePositives: ParsedLegionellaSampleReading[] = [];
  const openEndedPositives: ParsedLegionellaSampleReading[] = [];
  const ambiguousUpperCensored: ParsedLegionellaSampleReading[] = [];

  for (const p of allParsed) {
    const st = p.interpretationStatus;
    if (st === 'DATO_MANCANTE' || st === 'IN_ATTESA') {
      pendingOrEmpty.push(p);
      continue;
    }
    if (st === 'NON_DETERMINATO' || st === 'NON_INTERPRETABILE' || st === 'CENSURATO_LOD_IGNOTO') {
      uninterpretableOrUndetermined.push(p);
      continue;
    }
    if (st === 'POSITIVO_QUALITATIVO') {
      qualitativePositives.push(p);
      continue;
    }

    // Intervallo censurato inferiore (< X / <= X / < LoD noto)
    if (st === 'CENSURATO_LOD_NOTO' || st === 'MINORE_SOGLIA' || st === 'MINORE_UGUALE_SOGLIA') {
      if (p.upperBound !== null && p.upperBound <= baseMax) {
        validQuantitative.push(p);
      } else {
        // Es. "< 500 UFC/L" in Tab. 6: attraversa la soglia base (100 UFC/L), impossibile stabilire se negativo o positivo
        ambiguousUpperCensored.push(p);
        uninterpretableOrUndetermined.push(p);
      }
      continue;
    }

    // Intervallo aperto superiormente (> X / >= X)
    if (st === 'MAGGIORE_SOGLIA' || st === 'MAGGIORE_UGUALE_SOGLIA') {
      const lb = p.lowerBound ?? 0;
      const strictlyAboveBase = lb > baseMax || (lb === baseMax && p.lowerBoundInclusive === false);
      const strictlyAboveTop = lb > topCutoff || (lb === topCutoff && p.lowerBoundInclusive === false);
      if (strictlyAboveTop) {
        // Inequivocabilmente nella fascia massima
        validQuantitative.push(p);
      } else if (strictlyAboveBase) {
        // Certamente positivo (> soglia base), ma fascia superiore aperta -> conta nella fascia minima accertata + segnala verifica manuale
        validQuantitative.push(p);
        openEndedPositives.push(p);
      } else {
        // Es. "> 50 UFC/L" o ">= 0 UFC/L": può essere negativo o positivo -> non determinabile
        ambiguousUpperCensored.push(p);
        uninterpretableOrUndetermined.push(p);
      }
      continue;
    }

    // Intervallo chiuso "a - b"
    if (st === 'INTERVALLO') {
      if (p.quantifiableBand !== null) {
        validQuantitative.push(p);
      } else {
        ambiguousUpperCensored.push(p);
        uninterpretableOrUndetermined.push(p);
      }
      continue;
    }

    // VALORE_ZERO, NON_RILEVATO, NEGATIVO_QUALITATIVO, VALORE_ESATTO
    validQuantitative.push(p);
  }

  return {
    allParsed,
    validQuantitative,
    pendingOrEmpty,
    uninterpretableOrUndetermined,
    qualitativePositives,
    openEndedPositives,
    ambiguousUpperCensored
  };
}

function buildMissingDataList(
  presenzaCasi: AnalyticalCasesState,
  part: PartitionedSamples
): string[] {
  const missing: string[] = [];
  if (presenzaCasi === 'NON_VERIFICATO') {
    missing.push(
      'Presenza di casi clinici di legionellosi associati alla struttura (Sez. 7 F6 / Sez. 8.8) non verificata.'
    );
  }
  if (part.pendingOrEmpty.length > 0) {
    missing.push(
      `${part.pendingOrEmpty.length} campione/i senza risultato analitico definitivo (vuoti o in attesa di referto).`
    );
  }
  if (part.uninterpretableOrUndetermined.length > 0) {
    missing.push(
      `${part.uninterpretableOrUndetermined.length} campione/i con dato non determinato, non interpretabile, "< LoD" senza valore LoD o intervallo ambiguo a cavallo di fascia.`
    );
  }
  if (part.qualitativePositives.length > 0) {
    missing.push(
      `${part.qualitativePositives.length} campione/i con esito positivo solo qualitativo (senza concentrazione quantitativa in UFC/L).`
    );
  }
  if (part.openEndedPositives.length > 0) {
    missing.push(
      `${part.openEndedPositives.length} campione/i con esito aperto superiormente (">" / "≥") compatibile con fasce superiori: richiesta diluizione/conferma quantitativa.`
    );
  }
  return missing;
}

function computeZeroValidEvaluation(
  tabellaApplicata: AnalyticalTableId,
  tabellaTitolo: string,
  ref: string,
  activeRowsCount: number,
  presenzaCasi: AnalyticalCasesState,
  conferma: AnalyticalConfirmationState,
  part: PartitionedSamples,
  sogliaPrevalenzaRiferimento: number | undefined,
  defaultRecommendations: string[],
  baseWarnings: string[],
  vascaDettaglio?: Table8SeparatedActions
): AnalyticalTableEvaluation {
  const datiMancanti = buildMissingDataList(presenzaCasi, part);
  const hasNonInterp = part.uninterpretableOrUndetermined.length > 0;
  const hasQualPos = part.qualitativePositives.length > 0;
  const avvertenze = [...baseWarnings];

  for (const u of part.uninterpretableOrUndetermined) {
    avvertenze.push(
      `${u.row.puntoPrelievo || 'Punto prelievo'}: "${u.rawValue}" escluso dal calcolo — ${u.unclassifiedReason || 'non interpretabile'}`
    );
  }
  for (const q of part.qualitativePositives) {
    avvertenze.push(
      `${q.row.puntoPrelievo || 'Punto prelievo'}: esito positivo qualitativo "${q.rawValue}" privo di concentrazione numerica (non convertito in valore numerico).`
    );
  }

  if (hasQualPos || hasNonInterp) {
    const motivo = hasQualPos
      ? `Rilevato/i ${part.qualitativePositives.length} esito/i positivo/i espresso/i solo in forma qualitativa (senza concentrazione numerica in UFC/L): impossibile attribuire automaticamente una fascia quantitativa senza rapporto di prova numerico.`
      : `Presenti ${part.uninterpretableOrUndetermined.length} campione/i non interpretabili, non determinati o con intervallo ambiguo e nessun campione quantitativo valido: valutazione non determinabile automaticamente.`;
    return {
      tabellaApplicata,
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: hasQualPos
        ? 'Positività qualitativa rilevata — concentrazione quantitativa mancante'
        : 'Esiti non interpretabili / non determinabili',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRowsCount,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: part.pendingOrEmpty.length,
      numeroCampioniNonInterpretabili: part.uninterpretableOrUndetermined.length,
      numeroCampioniQualitativiPositivi: part.qualitativePositives.length,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaRiferimento,
      sogliaPrevalenzaSuperata: false,
      valutazioneProvvisoria: true,
      statoValutazione: 'NON_DETERMINABILE',
      datiMancanti,
      richiedeValutazioneManuale: true,
      motivoValutazioneManuale: motivo,
      esitoInterpretazione: motivo,
      severitaEsito: 'VALUTAZIONE_MANUALE',
      azioniControllo: hasQualPos
        ? [
            'Acquisire immediatamente dal laboratorio la quantificazione numerica in UFC/L per i campioni risultati qualitativamente positivi.',
            'Valutare misure cautelative di controllo e ricampionamento di conferma in attesa del dato quantitativo.'
          ]
        : [
            'Verificare i rapporti di prova originali e chiarire gli esiti non interpretabili/non determinati o il LoD del metodo.'
          ],
      raccomandazioniTecniche: defaultRecommendations,
      avvertenze,
      riferimentoNormativo: ref,
      vascaDettaglio,
      campioniDettaglio: part.allParsed
    };
  }

  return {
    tabellaApplicata,
    tabellaTitolo,
    fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
    fasciaLabel: 'Nessun risultato analitico valido disponibile',
    concentrazioneMassimaRilevataUfcL: null,
    numeroCampioniTotali: activeRowsCount,
    numeroCampioniValidi: 0,
    numeroCampioniInAttesa: part.pendingOrEmpty.length,
    numeroCampioniNonInterpretabili: 0,
    numeroCampioniQualitativiPositivi: 0,
    numeroCampioniPositivi: 0,
    percentualePositivita: 0,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento,
    sogliaPrevalenzaSuperata: false,
    valutazioneProvvisoria: activeRowsCount > 0 || presenzaCasi === 'NON_VERIFICATO',
    statoValutazione: 'IN_ATTESA',
    datiMancanti,
    richiedeValutazioneManuale: presenzaCasi === 'NON_VERIFICATO' && activeRowsCount > 0,
    motivoValutazioneManuale:
      presenzaCasi === 'NON_VERIFICATO' && activeRowsCount > 0
        ? 'Presenza di casi clinici non verificata e campioni ancora in attesa di referto valido.'
        : undefined,
    esitoInterpretazione:
      activeRowsCount > 0
        ? `Sono presenti ${activeRowsCount} punti di prelievo in attesa di referto analitico valido (impossibile formulare un giudizio di conformità).`
        : `Nessun campione registrato per la valutazione ai sensi di ${tabellaTitolo}.`,
    severitaEsito: 'IN_ATTESA',
    azioniControllo: [],
    raccomandazioniTecniche: defaultRecommendations,
    avvertenze,
    riferimentoNormativo: ref,
    vascaDettaglio,
    campioniDettaglio: part.allParsed
  };
}

/**
 * TABELLA 6 — Impianti idrici a rischio legionellosi (siti civili e industriali,
 * escluse strutture sanitarie, termali e impianti aeraulici).
 * Riferimento: Linee guida 7 maggio 2015, Pag. 36.
 */
export function evaluateTable6(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 6 — Impianti idrici a rischio legionellosi (siti civili e industriali)';
  const ref =
    'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 6, pag. 36';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);
  const part = partitionSamplesForNumericTable(activeRows, 'TABELLA_6', input.metodoLoDUfcL);

  const validCount = part.validQuantitative.length;
  if (validCount === 0) {
    return computeZeroValidEvaluation(
      'TABELLA_6',
      tabellaTitolo,
      ref,
      activeRows.length,
      presenzaCasi,
      conferma,
      part,
      20,
      [
        "Mantenere la sorveglianza ordinaria delle temperature e dei flussaggi fino all'acquisizione dei rapporti di prova."
      ],
      []
    );
  }

  let maxEffUfc: number | null = null;
  let positivesCount = 0;
  const distribuzioneFasce: Record<Table6BandId, number> = {
    SINO_100: 0,
    TRA_101_1000: 0,
    TRA_1001_10000: 0,
    OLTRE_10000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of part.validQuantitative) {
    const st = p.interpretationStatus;
    if (
      st === 'VALORE_ZERO' ||
      st === 'NON_RILEVATO' ||
      st === 'NEGATIVO_QUALITATIVO' ||
      st === 'CENSURATO_LOD_NOTO' ||
      st === 'MINORE_SOGLIA' ||
      st === 'MINORE_UGUALE_SOGLIA'
    ) {
      distribuzioneFasce.SINO_100++;
      if (maxEffUfc === null && st === 'VALORE_ZERO') maxEffUfc = 0;
      continue;
    }

    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 100) {
      distribuzioneFasce.SINO_100++;
    } else if (val <= 1000) {
      distribuzioneFasce.TRA_101_1000++;
      positivesCount++;
    } else if (val <= 10000) {
      distribuzioneFasce.TRA_1001_10000++;
      positivesCount++;
    } else {
      distribuzioneFasce.OLTRE_10000++;
      positivesCount++;
    }
  }

  let fascia: Table6BandId = 'SINO_100';
  let fasciaLabel = 'Fino a 100 UFC/L';
  if (distribuzioneFasce.OLTRE_10000 > 0) {
    fascia = 'OLTRE_10000';
    fasciaLabel = 'Oltre 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_1001_10000 > 0) {
    fascia = 'TRA_1001_10000';
    fasciaLabel = 'Da 1.001 a 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_101_1000 > 0) {
    fascia = 'TRA_101_1000';
    fasciaLabel = 'Da 101 a 1.000 UFC/L';
  }

  const perc = Math.round((positivesCount / validCount) * 1000) / 10;
  const exact20 = positivesCount * 5 === validCount;
  const gt20 = positivesCount * 5 > validCount;
  const lt20 = positivesCount * 5 < validCount;

  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [];
  const datiMancanti = buildMissingDataList(presenzaCasi, part);
  let esitoInterpretazione = '';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let sogliaSuperata = false;
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;
  let valutazioneProvvisoria = false;

  if (part.pendingOrEmpty.length > 0) {
    valutazioneProvvisoria = true;
    avvertenze.push(
      `${part.pendingOrEmpty.length} campione/i su ${activeRows.length} risultano ancora vuoti o in attesa di referto e sono esclusi dal denominatore di prevalenza (${validCount} campioni quantitativi validi).`
    );
  }
  if (part.uninterpretableOrUndetermined.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale = `${part.uninterpretableOrUndetermined.length} campione/i non interpretabili, non determinati o con intervallo ambiguo esclusi dal calcolo: richiesta verifica manuale dei rapporti di prova.`;
    avvertenze.push(motivoValutazioneManuale);
  }
  if (part.qualitativePositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.qualitativePositives.length} campione/i riportano esito positivo solo qualitativo (senza concentrazione numerica in UFC/L): non convertiti in valori numerici, acquisire il valore quantitativo dal laboratorio.`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (part.openEndedPositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.openEndedPositives.length} campione/i riportano un intervallo aperto superiormente (">" / "≥"): classificati nella fascia minima accertata, ma richiedono conferma quantitativa per escludere fasce superiori.`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }

  if (fascia === 'TRA_1001_10000' && distribuzioneFasce.TRA_101_1000 > 0) {
    avvertenze.push(
      `Campioni distribuiti su più fasce (${distribuzioneFasce.TRA_1001_10000} in fascia 1.001–10.000 UFC/L e ${distribuzioneFasce.TRA_101_1000} in fascia 101–1.000 UFC/L): la percentuale complessiva di positività (${perc}%) considera tutti i campioni > 100 UFC/L.`
    );
  }
  if (conferma === 'non_confermato' && fascia !== 'SINO_100') {
    avvertenze.push(
      'Il tecnico ha segnalato "Risultato non confermato al ricampionamento": verificare la continuità delle misure preventive ordinarie e programmare controllo periodico.'
    );
  }

  if (fascia === 'SINO_100') {
    if (presenzaCasi === 'SI') {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L ma in presenza di almeno un caso clinico segnalato: attivare approfondimento epidemiologico/ambientale e verifica mirata dei punti associati al caso.';
      azioni.push(
        "Eseguire verifica epidemiologica e ricampionamento mirato sui punti d'uso esposti al caso segnalato.",
        'Valutare la revisione della valutazione del rischio alla luce della segnalazione clinica.'
      );
    } else if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      severita = 'VALUTAZIONE_MANUALE';
      const msg =
        'Valutazione provvisoria (Tabella 6): concentrazioni rilevate fino a 100 UFC/L, ma lo stato "Presenza casi" è NON VERIFICATO. Non è possibile applicare in via definitiva il ramo "assenza di casi" né attribuire conformità definitiva senza accertare l\'assenza di casi clinici.';
      motivoValutazioneManuale = motivoValutazioneManuale || msg;
      esitoInterpretazione = msg;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: compilare Sez. 7 (F6) o Sez. 8.8 prima di chiudere la valutazione analitica.'
      );
      azioni.push(
        'Verificare e documentare formalmente l\'assenza o la presenza di casi clinici di legionellosi associati alla struttura.'
      );
      raccomandazioni.push(
        'In attesa di verifica, proseguire il monitoraggio termico (ACS ≥ 50 °C, AFS ≤ 20 °C) e i flussaggi ordinari.'
      );
    } else {
      severita = 'CONFORME';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L in assenza accertata di casi: non è richiesto alcun intervento specifico di bonifica.';
      raccomandazioni.push(
        'Proseguire le normali procedure di controllo, monitoraggio termico (ACS ≥ 50 °C, AFS ≤ 20 °C) e flussaggio ordinario.'
      );
    }
  } else if (fascia === 'TRA_101_1000') {
    if (presenzaCasi === 'SI') {
      severita = conferma === 'non_confermato' ? 'ATTENZIONE' : 'AZIONE_RICHIESTA';
      esitoInterpretazione =
        'Fascia 101–1.000 UFC/L in presenza di casi segnalati: ripetere il campionamento per conferma; se il risultato è confermato, eseguire revisione della valutazione del rischio e applicare idonee misure di controllo.';
      if (conferma === 'primo_rilievo' || conferma === 'NON_SPECIFICATO') {
        azioni.push(
          'Ripetere immediatamente il campionamento nei punti positivi e nei terminali correlati al caso per conferma analitica.',
          'Se la positività viene confermata, procedere alla revisione della valutazione del rischio e agli interventi correttivi/disinfezione tramite personale qualificato.'
        );
      } else if (conferma === 'confermato') {
        azioni.push(
          'Risultato confermato in presenza di casi: procedere alla revisione della valutazione del rischio.',
          "Applicare idonee misure di controllo e bonifica dell'impianto idrico tramite personale tecnico qualificato e ripetere i controlli post-intervento."
        );
      } else {
        azioni.push(
          "Mantenere sorveglianza rafforzata a seguito di mancata conferma al ricampionamento, documentando l'indagine sul caso."
        );
      }
    } else if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      // Non abbassare mai la criticità già accertata (>100 UFC/L)
      severita = 'AZIONE_RICHIESTA';
      const msg =
        'Valutazione provvisoria (Tabella 6): accertata positività in fascia 101–1.000 UFC/L con stato "Presenza casi" NON VERIFICATO. Non è applicabile in via definitiva il ramo "assenza di casi"; in via cautelativa ripetere il campionamento e verificare immediatamente l\'eventuale presenza di casi clinici.';
      motivoValutazioneManuale = motivoValutazioneManuale || msg;
      esitoInterpretazione = msg;
      avvertenze.push(
        'Tabella 6 differenzia le misure in fascia 101–1.000 UFC/L tra assenza e presenza di casi: verificare Sez. 7 (F6) o Sez. 8.8.'
      );
      azioni.push(
        'Accertare formalmente l\'assenza o la presenza di casi clinici associati alla struttura.',
        'Programmare/eseguire campionamento di conferma nei punti risultati positivi; qualora emergano casi clinici e conferma analitica, procedere a revisione VR e misure di controllo.'
      );
      raccomandazioni.push(
        'Verificare il rispetto delle temperature di esercizio (accumulo ACS ≥ 60 °C, erogazione/ricircolo ≥ 50 °C, AFS ≤ 20 °C), decalcificare i terminali ed eliminare eventuali ristagni.'
      );
    } else {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        'Fascia 101–1.000 UFC/L in assenza accertata di casi: verificare se il risultato viene confermato da successive analisi e controllare le misure preventive di routine; in assenza di casi e criticità non è richiesta disinfezione sistematica immediata.';
      azioni.push(
        conferma === 'confermato'
          ? 'Positività confermata tra 101 e 1.000 UFC/L in assenza di casi: verificare condizioni termiche, flussaggi e stato dei terminali ed eseguire un riesame della valutazione del rischio qualora la colonizzazione persista.'
          : 'Programmare campionamento di conferma nei punti risultati positivi secondo la frequenza di sorveglianza.'
      );
      raccomandazioni.push(
        'Verificare il rispetto delle temperature di esercizio (accumulo ACS ≥ 60 °C, erogazione/ricircolo ≥ 50 °C, AFS ≤ 20 °C), decalcificare i terminali ed eliminare eventuali ristagni.'
      );
    }
  } else if (fascia === 'TRA_1001_10000') {
    if (presenzaCasi === 'SI') {
      severita = 'CRITICO';
      sogliaSuperata = true;
      esitoInterpretazione =
        "Fascia 1.001–10.000 UFC/L in presenza di almeno un caso: è necessaria la disinfezione dell'impianto, la revisione della valutazione del rischio e il controllo analitico di verifica.";
      azioni.push(
        "Attivare senza ritardo la disinfezione dell'impianto idrico tramite personale qualificato.",
        'Eseguire la revisione della valutazione del rischio (DVR Legionella / PSA) per individuare le cause della contaminazione.',
        "Ripetere i campionamenti post-intervento per verificare l'efficacia delle misure adottate."
      );
    } else {
      const isCasesUnverified = presenzaCasi === 'NON_VERIFICATO';
      if (isCasesUnverified) {
        valutazioneProvvisoria = true;
        richiedeValutazioneManuale = true;
        avvertenze.push(
          'Stato "Presenza casi" NON VERIFICATO in fascia 1.001–10.000 UFC/L: se fossero presenti casi clinici è obbligatoria la disinfezione immediata indipendentemente dalla soglia del 20%.'
        );
      }

      if (exact20) {
        richiedeValutazioneManuale = true;
        severita = 'VALUTAZIONE_MANUALE';
        motivoValutazioneManuale =
          `Prevalenza esattamente pari al 20% (${positivesCount}/${validCount} campioni positivi) in fascia 1.001–10.000 UFC/L${isCasesUnverified ? ' con presenza casi NON VERIFICATA' : ''}: la Tabella 6 LG 2015 distingue "< 20%" e "> 20%" e richiede valutazione tecnica del professionista.`;
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria — Fascia 1.001–10.000 UFC/L (presenza casi NON VERIFICATA) con prevalenza esattamente pari al 20% (${positivesCount}/${validCount}): verificare immediatamente l'eventuale presenza di casi clinici e definire la misura di bonifica.`
          : `Fascia 1.001–10.000 UFC/L (assenza di casi) con prevalenza esattamente pari al 20% (${positivesCount}/${validCount}): caso di confine che richiede valutazione manuale del professionista.`;
        azioni.push(
          'Valutazione manuale richiesta: stabilire se applicare in via cautelativa la disinfezione estesa dell\'impianto (> 20%) o il ricampionamento di conferma sui punti positivi (< 20%) con immediata revisione della valutazione del rischio.',
          'Controllare le misure termiche, lo stato dei terminali e programmare campionamento di verifica.'
        );
      } else if (gt20) {
        sogliaSuperata = true;
        severita = 'CRITICO';
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria (stato casi NON VERIFICATO) — Criticità già accertata in fascia 1.001–10.000 UFC/L con oltre il 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): è necessaria la disinfezione dell'impianto e la revisione della valutazione del rischio.`
          : `Fascia 1.001–10.000 UFC/L in assenza di casi con oltre il 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): è necessaria la disinfezione dell'impianto e la revisione della valutazione del rischio.`;
        azioni.push(
          "Eseguire la disinfezione dell'impianto tramite personale tecnico qualificato.",
          'Effettuare la revisione completa della valutazione del rischio e delle misure di controllo in atto.',
          "Ripetere il campionamento a controllo dell'efficacia degli interventi."
        );
      } else if (lt20) {
        severita = 'AZIONE_RICHIESTA';
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria — Accertata fascia 1.001–10.000 UFC/L (${perc}% — ${positivesCount}/${validCount}) con stato "Presenza casi" NON VERIFICATO: non è applicabile in via definitiva il ramo "assenza di casi"; verificare immediatamente la presenza di casi (che imporrebbe disinfezione immediata) e ripetere il campionamento.`
          : `Fascia 1.001–10.000 UFC/L in assenza accertata di casi con meno del 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento almeno nei punti positivi; se confermato, eseguire revisione della valutazione del rischio e attuare le necessarie misure di controllo.`;
        if (isCasesUnverified) {
          motivoValutazioneManuale =
            motivoValutazioneManuale ||
            'Fascia 1.001–10.000 UFC/L (< 20%) con presenza casi NON VERIFICATA: in presenza di casi clinici la Tabella 6 richiede disinfezione immediata.';
          azioni.push(
            'Accertare immediatamente se risultano casi clinici associati alla struttura (in caso affermativo, disinfezione immediata).'
          );
        }
        if (conferma === 'confermato') {
          azioni.push(
            'Risultato confermato su meno del 20% dei campioni: eseguire la revisione della valutazione del rischio per individuare le necessarie misure di controllo.',
            'Applicare interventi correttivi mirati sui circuiti/terminali interessati (eventuale disinfezione mirata tramite personale qualificato) e ripetere il controllo analitico.'
          );
        } else {
          azioni.push(
            'Ripetere il campionamento almeno nei punti risultati positivi per confermare o escludere il risultato.',
            "Qualora il risultato sia confermato, procedere alla revisione della valutazione del rischio e all'applicazione delle necessarie misure di controllo."
          );
        }
      }
    }
  } else {
    // OLTRE_10000: critico sia in assenza che in presenza di casi
    sogliaSuperata = true;
    severita = 'CRITICO';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: la criticità (> 10.000 UFC/L) è già pienamente accertata e impone disinfezione immediata; verificare comunque la presenza di casi per eventuali obblighi di notifica/indagine epidemiologica.'
      );
    }
    esitoInterpretazione =
      "Concentrazione superiore a 10.000 UFC/L (sia in assenza che in presenza di casi): è necessaria la disinfezione immediata dell'impianto e la revisione della valutazione del rischio.";
    azioni.push(
      "Eseguire immediatamente la disinfezione dell'impianto e il risanamento/sostituzione dei terminali contaminati tramite personale qualificato.",
      'Effettuare la revisione urgente della valutazione del rischio e individuare le cause strutturali/gestionali.',
      'Ripetere il campionamento di controllo dopo la bonifica per verificare il rientro dei valori.'
    );
  }

  // Se il lotto ha dati non interpretabili o positivi qualitativi e l'esito numerico sarebbe CONFORME,
  // impedisce l'attribuzione di un esito favorevole definitivo.
  if (
    severita === 'CONFORME' &&
    (part.uninterpretableOrUndetermined.length > 0 || part.qualitativePositives.length > 0)
  ) {
    severita = 'VALUTAZIONE_MANUALE';
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    esitoInterpretazione =
      'Valutazione provvisoria: i campioni quantitativi interpretabili sono ≤ 100 UFC/L, ma la presenza di esiti non interpretabili o positivi qualitativi impedisce di attribuire conformità definitiva.';
  }

  return {
    tabellaApplicata: 'TABELLA_6',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: part.pendingOrEmpty.length,
    numeroCampioniNonInterpretabili: part.uninterpretableOrUndetermined.length,
    numeroCampioniQualitativiPositivi: part.qualitativePositives.length,
    numeroCampioniPositivi: positivesCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento: 20,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    paritaEsattaSogliaPrevalenza: fascia === 'TRA_1001_10000' && presenzaCasi !== 'SI' ? exact20 : false,
    valutazioneProvvisoria,
    statoValutazione: valutazioneProvvisoria ? 'PROVVISORIA' : 'DEFINITIVA',
    datiMancanti,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce,
    campioniDettaglio: part.allParsed
  };
}

/**
 * TABELLA 7 — Torri evaporative e condensatori evaporativi.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 37.
 */
export function evaluateTable7(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 7 — Torri evaporative e condensatori evaporativi';
  const ref =
    'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 7, pag. 37';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);
  const part = partitionSamplesForNumericTable(activeRows, 'TABELLA_7', input.metodoLoDUfcL);

  const validCount = part.validQuantitative.length;
  if (validCount === 0) {
    return computeZeroValidEvaluation(
      'TABELLA_7',
      tabellaTitolo,
      ref,
      activeRows.length,
      presenzaCasi,
      conferma,
      part,
      undefined,
      [
        'Proseguire i controlli ordinari su trattamento biocida, anti-corrosione/antincrostante e registro manutenzione tramite personale qualificato.'
      ],
      []
    );
  }

  let maxEffUfc: number | null = null;
  let above1000Count = 0;
  const distribuzioneFasce: Record<Table7BandId, number> = {
    SINO_1000: 0,
    TRA_1001_10000: 0,
    TRA_10001_100000: 0,
    OLTRE_100000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of part.validQuantitative) {
    const st = p.interpretationStatus;
    if (
      st === 'VALORE_ZERO' ||
      st === 'NON_RILEVATO' ||
      st === 'NEGATIVO_QUALITATIVO' ||
      st === 'CENSURATO_LOD_NOTO' ||
      st === 'MINORE_SOGLIA' ||
      st === 'MINORE_UGUALE_SOGLIA'
    ) {
      distribuzioneFasce.SINO_1000++;
      if (maxEffUfc === null && st === 'VALORE_ZERO') maxEffUfc = 0;
      continue;
    }

    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 1000) {
      distribuzioneFasce.SINO_1000++;
    } else if (val <= 10000) {
      distribuzioneFasce.TRA_1001_10000++;
      above1000Count++;
    } else if (val <= 100000) {
      distribuzioneFasce.TRA_10001_100000++;
      above1000Count++;
    } else {
      distribuzioneFasce.OLTRE_100000++;
      above1000Count++;
    }
  }

  let fascia: Table7BandId = 'SINO_1000';
  let fasciaLabel = 'Fino a 1.000 UFC/L';
  if (distribuzioneFasce.OLTRE_100000 > 0) {
    fascia = 'OLTRE_100000';
    fasciaLabel = 'Oltre 100.000 UFC/L';
  } else if (distribuzioneFasce.TRA_10001_100000 > 0) {
    fascia = 'TRA_10001_100000';
    fasciaLabel = 'Da oltre 10.000 fino a 100.000 UFC/L';
  } else if (distribuzioneFasce.TRA_1001_10000 > 0) {
    fascia = 'TRA_1001_10000';
    fasciaLabel = 'Da 1.001 a 10.000 UFC/L';
  }

  const perc = Math.round((above1000Count / validCount) * 1000) / 10;
  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [];
  const datiMancanti = buildMissingDataList(presenzaCasi, part);
  let esitoInterpretazione = '';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let sogliaSuperata = false;
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;
  let valutazioneProvvisoria = false;

  if (part.pendingOrEmpty.length > 0) {
    valutazioneProvvisoria = true;
    avvertenze.push(`${part.pendingOrEmpty.length} campione/i in attesa di esito.`);
  }
  if (part.uninterpretableOrUndetermined.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale = `${part.uninterpretableOrUndetermined.length} campione/i su torre evaporativa non interpretabili/non determinati: richiesta verifica manuale.`;
    avvertenze.push(motivoValutazioneManuale);
  }
  if (part.qualitativePositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.qualitativePositives.length} campione/i da torre evaporativa con esito positivo qualitativo senza valore numerico in UFC/L: acquisire il dato quantitativo per applicare la fascia corretta di Tabella 7.`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (part.openEndedPositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.openEndedPositives.length} campione/i con intervallo aperto superiormente (">" / "≥"): richiesta conferma quantitativa per escludere fasce superiori (es. > 100.000 UFC/L).`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (presenzaCasi === 'SI') {
    avvertenze.push(
      "Segnalata presenza di casi clinici: coordinare con l'Autorità Sanitaria competente la valutazione epidemiologica dell'area di ricaduta dell'aerosol della torre/condensatore."
    );
  }

  if (fascia === 'SINO_1000') {
    if (presenzaCasi === 'SI') {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        "Concentrazione fino a 1.000 UFC/L ma in presenza di casi clinici segnalati: attivare verifica epidemiologica con l'Autorità Sanitaria e controllo straordinario della torre/condensatore.";
      azioni.push(
        "Coordinare con l'Autorità Sanitaria il controllo epidemiologico e ripetere il campionamento della torre evaporativa."
      );
    } else if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      severita = 'VALUTAZIONE_MANUALE';
      const msg =
        'Valutazione provvisoria (Tabella 7): concentrazioni rilevate fino a 1.000 UFC/L, ma stato "Presenza casi" NON VERIFICATO; verificare l\'assenza di casi prima di attribuire conformità definitiva.';
      motivoValutazioneManuale = motivoValutazioneManuale || msg;
      esitoInterpretazione = msg;
      avvertenze.push('Stato "Presenza casi" NON VERIFICATO.');
      azioni.push('Accertare e registrare lo stato di assenza/presenza di casi clinici associati.');
      raccomandazioni.push(
        'Proseguire il programma ordinario di manutenzione e controllo chimico-fisico tramite personale qualificato.'
      );
    } else {
      severita = 'CONFORME';
      esitoInterpretazione =
        'Concentrazione fino a 1.000 UFC/L in assenza accertata di casi: sistema sotto controllo secondo Tabella 7 LG 2015.';
      raccomandazioni.push(
        'Proseguire il normale programma di manutenzione ordinaria, controllo dei parametri chimico-fisici e gestione del programma di trattamento affidato a personale qualificato.'
      );
    }
  } else if (fascia === 'TRA_1001_10000') {
    sogliaSuperata = true;
    severita = 'ATTENZIONE';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: criticità in fascia 1.001–10.000 UFC/L già accertata; verificare anche la presenza di casi clinici.'
      );
    }
    esitoInterpretazione =
      "Fascia 1.001–10.000 UFC/L (Tabella 7): effettuare il ricampionamento dell'acqua e la verifica delle procedure di manutenzione e trattamento dell'impianto tramite personale qualificato.";
    azioni.push(
      "Ripetere il campionamento dell'acqua della torre/condensatore per verifica di conferma.",
      'Verificare il programma di gestione, lo stato dei separatori di gocce, la pulizia meccanica e il funzionamento del trattamento tramite personale qualificato.',
      'Se la carica persiste nella fascia al ricampionamento, eseguire revisione della valutazione del rischio e adeguamento delle misure di controllo mediante personale qualificato.'
    );
  } else if (fascia === 'TRA_10001_100000') {
    sogliaSuperata = true;
    severita = 'AZIONE_RICHIESTA';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: criticità in fascia > 10.000–100.000 UFC/L già accertata; verificare la presenza di casi clinici per eventuale indagine epidemiologica.'
      );
    }
    esitoInterpretazione =
      'Fascia > 10.000–100.000 UFC/L (Tabella 7): effettuare ricampionamento immediato di conferma, revisione della valutazione del rischio e interventi correttivi/sanificazione tramite personale qualificato.';
    azioni.push(
      "Eseguire ricampionamento immediato di conferma e verifica approfondita dell'efficacia del sistema di controllo e trattamento.",
      "Affidare a personale qualificato l'intervento di disinfezione/sanificazione della torre o del condensatore evaporativo e la verifica delle procedure gestionali.",
      "Procedere alla revisione della valutazione del rischio dell'impianto e ripetere il controllo analitico al termine dell'intervento."
    );
  } else {
    sogliaSuperata = true;
    severita = 'CRITICO';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: criticità > 100.000 UFC/L già accertata (fermo immediato richiesto); accertare inoltre eventuali casi clinici.'
      );
    }
    esitoInterpretazione =
      "Concentrazione oltre 100.000 UFC/L (Tabella 7): fermo immediato dell'impianto, pulizia e disinfezione straordinaria affidate a personale qualificato e revisione della valutazione del rischio; riavvio consentito solo al ripristino con esito < 1.000 UFC/L.";
    azioni.push(
      "Disporre l'arresto immediato dell'impianto (fermo ventilatori e sospensione della dispersione di aerosol).",
      'Affidare a personale qualificato la pulizia meccanica e la disinfezione straordinaria della torre/condensatore, senza applicazione di procedure improvvisate.',
      'Eseguire la revisione completa della valutazione del rischio e del programma di controllo.',
      "Ripristinare l'esercizio solo al raggiungimento di risultati analitici < 1.000 UFC/L, eseguendo successivamente controlli a 48 ore, 1 mese, 3 mesi e 6 mesi."
    );
  }

  if (
    severita === 'CONFORME' &&
    (part.uninterpretableOrUndetermined.length > 0 || part.qualitativePositives.length > 0)
  ) {
    severita = 'VALUTAZIONE_MANUALE';
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    esitoInterpretazione =
      'Valutazione provvisoria (Tabella 7): i campioni quantitativi interpretabili sono ≤ 1.000 UFC/L, ma la presenza di esiti non interpretabili o positivi qualitativi impedisce un giudizio favorevole definitivo.';
  }

  return {
    tabellaApplicata: 'TABELLA_7',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: part.pendingOrEmpty.length,
    numeroCampioniNonInterpretabili: part.uninterpretableOrUndetermined.length,
    numeroCampioniQualitativiPositivi: part.qualitativePositives.length,
    numeroCampioniPositivi: above1000Count,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    valutazioneProvvisoria,
    statoValutazione: valutazioneProvvisoria ? 'PROVVISORIA' : 'DEFINITIVA',
    datiMancanti,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce,
    campioniDettaglio: part.allParsed
  };
}

/**
 * TABELLA 8 — Vasche per idromassaggio.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 39.
 */
export function evaluateTable8(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 8 — Vasche per idromassaggio';
  const ref =
    'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 8, pag. 39';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);
  const part = partitionSamplesForNumericTable(activeRows, 'TABELLA_8', input.metodoLoDUfcL);

  const emptyDettaglio: Table8SeparatedActions = {
    verificaMisureControllo: [
      'Mantenere il programma ordinario di verifica filtrazione, ricambio idrico e controllo dei parametri da parte di personale qualificato.'
    ],
    necessitaRicampionamento: {
      richiesto: false,
      dettaglio: 'In attesa dei rapporti di prova analitici per valutare la necessità di ricampionamento.'
    },
    necessitaRevisioneValutazione: {
      richiesto: false,
      dettaglio: 'Da determinare ad acquisizione dei risultati.'
    },
    sospensioneUtilizzoGestioneQualificata: {
      richiestaSospensioneImmediata: false,
      dettaglio:
        "Verificare l'idoneità all'esercizio in base alle verifiche manutentive e igienico-sanitarie in attesa dei referti."
    }
  };

  const validCount = part.validQuantitative.length;
  if (validCount === 0) {
    return computeZeroValidEvaluation(
      'TABELLA_8',
      tabellaTitolo,
      ref,
      activeRows.length,
      presenzaCasi,
      conferma,
      part,
      undefined,
      [],
      [],
      emptyDettaglio
    );
  }

  let maxEffUfc: number | null = null;
  let positivesCount = 0;
  const distribuzioneFasce: Record<Table8BandId, number> = {
    SINO_100: 0,
    TRA_101_1000: 0,
    OLTRE_1000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of part.validQuantitative) {
    const st = p.interpretationStatus;
    if (
      st === 'VALORE_ZERO' ||
      st === 'NON_RILEVATO' ||
      st === 'NEGATIVO_QUALITATIVO' ||
      st === 'CENSURATO_LOD_NOTO' ||
      st === 'MINORE_SOGLIA' ||
      st === 'MINORE_UGUALE_SOGLIA'
    ) {
      distribuzioneFasce.SINO_100++;
      if (maxEffUfc === null && st === 'VALORE_ZERO') maxEffUfc = 0;
      continue;
    }

    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 100) {
      distribuzioneFasce.SINO_100++;
    } else if (val <= 1000) {
      distribuzioneFasce.TRA_101_1000++;
      positivesCount++;
    } else {
      distribuzioneFasce.OLTRE_1000++;
      positivesCount++;
    }
  }

  let fascia: Table8BandId = 'SINO_100';
  let fasciaLabel = 'Fino a 100 UFC/L';
  if (distribuzioneFasce.OLTRE_1000 > 0) {
    fascia = 'OLTRE_1000';
    fasciaLabel = 'Oltre 1.000 UFC/L';
  } else if (distribuzioneFasce.TRA_101_1000 > 0) {
    fascia = 'TRA_101_1000';
    fasciaLabel = 'Da 101 a 1.000 UFC/L';
  }

  const perc = Math.round((positivesCount / validCount) * 1000) / 10;
  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [];
  const datiMancanti = buildMissingDataList(presenzaCasi, part);
  let esitoInterpretazione = '';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let sogliaSuperata = false;
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;
  let valutazioneProvvisoria = false;

  if (part.pendingOrEmpty.length > 0) {
    valutazioneProvvisoria = true;
    avvertenze.push(`${part.pendingOrEmpty.length} campione/i in attesa di esito.`);
  }
  if (part.uninterpretableOrUndetermined.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale = `${part.uninterpretableOrUndetermined.length} campione/i da vasca idromassaggio non interpretabili/non determinati: richiesta verifica manuale.`;
    avvertenze.push(motivoValutazioneManuale);
  }
  if (part.qualitativePositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.qualitativePositives.length} campione/i da vasca idromassaggio riportano esito positivo qualitativo senza valore numerico in UFC/L: acquisire la quantificazione per applicare correttamente la Tabella 8.`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (part.openEndedPositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.openEndedPositives.length} campione/i con esito aperto superiormente (">" / "≥"): verificare se la carica supera 1.000 UFC/L (sospensione immediata).`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (presenzaCasi === 'SI') {
    avvertenze.push(
      "Segnalati casi clinici associati: attivare valutazione con l'Autorità Sanitaria e considerare la sospensione cautelativa della vasca fino a completamento delle verifiche."
    );
  }

  let vascaDettaglio: Table8SeparatedActions;

  if (fascia === 'SINO_100') {
    vascaDettaglio = {
      verificaMisureControllo: [
        'Proseguire i controlli ordinari di filtrazione, ricambio acqua, pulizia filtri/ugelli e verifica parametri mediante personale qualificato.'
      ],
      necessitaRicampionamento: {
        richiesto: presenzaCasi === 'SI',
        dettaglio:
          presenzaCasi === 'SI'
            ? 'Ricampionamento mirato consigliato a fronte della segnalazione di casi clinici.'
            : 'Nessun ricampionamento straordinario richiesto; rispettare la cadenza di sorveglianza programmata.'
      },
      necessitaRevisioneValutazione: {
        richiesto: false,
        dettaglio: 'Valutazione del rischio confermata per la componente vasca idromassaggio.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: false,
        dettaglio: 'Nessuna sospensione richiesta; proseguire gestione ordinaria a cura di personale qualificato.'
      }
    };

    if (presenzaCasi === 'SI') {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        'Concentrazione fino a 100 UFC/L in vasca idromassaggio ma in presenza di casi clinici segnalati: eseguire verifica epidemiologica e ricampionamento mirato.';
      azioni.push(
        "Eseguire verifica epidemiologica con l'Autorità Sanitaria e ricampionamento di conferma sulla vasca idromassaggio."
      );
    } else if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      severita = 'VALUTAZIONE_MANUALE';
      const msg =
        'Valutazione provvisoria (Tabella 8): concentrazioni fino a 100 UFC/L, ma stato "Presenza casi" NON VERIFICATO. Non è possibile attribuire conformità definitiva prima di verificare l\'assenza di casi clinici.';
      motivoValutazioneManuale = motivoValutazioneManuale || msg;
      esitoInterpretazione = msg;
      avvertenze.push('Stato "Presenza casi" NON VERIFICATO.');
      azioni.push('Accertare e documentare lo stato di assenza/presenza di casi clinici.');
      raccomandazioni.push(...vascaDettaglio.verificaMisureControllo);
    } else {
      severita = 'CONFORME';
      esitoInterpretazione =
        'Concentrazione fino a 100 UFC/L in assenza accertata di casi: sistema sotto controllo secondo Tabella 8 LG 2015.';
      raccomandazioni.push(...vascaDettaglio.verificaMisureControllo);
    }
  } else if (fascia === 'TRA_101_1000') {
    sogliaSuperata = true;
    severita = 'AZIONE_RICHIESTA';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: criticità in fascia 101–1.000 UFC/L già accertata; verificare la presenza di casi clinici.'
      );
    }
    esitoInterpretazione =
      'Fascia 101–1.000 UFC/L in vasca idromassaggio (Tabella 8): verificare immediatamente le misure di controllo e il trattamento tramite personale qualificato, eseguire ricampionamento di conferma e, se confermato o persistente, procedere a revisione della valutazione del rischio e bonifica.';
    vascaDettaglio = {
      verificaMisureControllo: [
        "Verificare immediatamente l'efficienza dei sistemi di filtrazione, pulizia/sostituzione cartucce, svuotamento/ricambio acqua e gestione del trattamento affidati a personale qualificato.",
        'Controllare i registri di gestione giornaliera e lo stato igienico delle tubazioni di ricircolo e bocchette.'
      ],
      necessitaRicampionamento: {
        richiesto: true,
        dettaglio:
          'Ricampionamento immediato di conferma dopo verifica delle misure di controllo e nuovo controllo post-intervento.'
      },
      necessitaRevisioneValutazione: {
        richiesto: true,
        dettaglio:
          conferma === 'confermato'
            ? 'Positività confermata: revisione obbligatoria della valutazione del rischio della vasca e delle procedure gestionali.'
            : 'Se il ricampionamento conferma la positività nella fascia 101–1.000 UFC/L, eseguire revisione della valutazione del rischio.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: false,
        dettaglio:
          'Affidare immediatamente la verifica e gli eventuali interventi correttivi/disinfezione a personale tecnico qualificato; valutare chiusura cautelativa in caso di persistenza o presenza di utenza vulnerabile/casi.'
      }
    };
    azioni.push(
      ...vascaDettaglio.verificaMisureControllo,
      vascaDettaglio.necessitaRicampionamento.dettaglio,
      vascaDettaglio.necessitaRevisioneValutazione.dettaglio
    );
  } else {
    sogliaSuperata = true;
    severita = 'CRITICO';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: criticità > 1.000 UFC/L già accertata (sospensione immediata); verificare comunque eventuali casi clinici.'
      );
    }
    esitoInterpretazione =
      "Concentrazione oltre 1.000 UFC/L in vasca idromassaggio (Tabella 8): sospensione immediata dell'utilizzo della vasca, verifica misure di controllo, bonifica straordinaria da parte di personale qualificato, revisione della valutazione del rischio e ricampionamento prima della riapertura.";
    vascaDettaglio = {
      verificaMisureControllo: [
        "Verificare integralmente il sistema di filtrazione, le linee di ricircolo/insufflazione aria, l'eventuale formazione di biofilm e l'idoneità del programma di trattamento mediante personale qualificato.",
        'Eseguire svuotamento completo, pulizia meccanica accurata e disinfezione straordinaria della vasca e dei relativi circuiti esclusivamente a cura di personale tecnico qualificato.'
      ],
      necessitaRicampionamento: {
        richiesto: true,
        dettaglio:
          'Ricampionamento obbligatorio di verifica post-intervento prima della riapertura e successivo monitoraggio ravvicinato di conferma.'
      },
      necessitaRevisioneValutazione: {
        richiesto: true,
        dettaglio:
          'Revisione immediata della valutazione del rischio e aggiornamento delle procedure operative della vasca.'
      },
      sospensioneUtilizzoGestioneQualificata: {
        richiestaSospensioneImmediata: true,
        condizioniRiapertura:
          'Riapertura subordinata ad intervento completato da personale qualificato, revisione soddisfacente della valutazione del rischio ed esito analitico < 100 UFC/L.',
        dettaglio:
          "SOSPENSIONE IMMEDIATA DELL'UTILIZZO (chiusura della vasca all'utenza) e gestione completa da parte di personale qualificato fino a revisione soddisfacente della valutazione del rischio ed esito analitico conforme (< 100 UFC/L)."
      }
    };
    azioni.push(
      vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio,
      ...vascaDettaglio.verificaMisureControllo,
      vascaDettaglio.necessitaRevisioneValutazione.dettaglio,
      vascaDettaglio.necessitaRicampionamento.dettaglio
    );
  }

  if (
    severita === 'CONFORME' &&
    (part.uninterpretableOrUndetermined.length > 0 || part.qualitativePositives.length > 0)
  ) {
    severita = 'VALUTAZIONE_MANUALE';
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    esitoInterpretazione =
      'Valutazione provvisoria (Tabella 8): i campioni quantitativi interpretabili sono ≤ 100 UFC/L, ma la presenza di esiti non interpretabili o positivi qualitativi impedisce di attribuire conformità definitiva.';
  }

  return {
    tabellaApplicata: 'TABELLA_8',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: part.pendingOrEmpty.length,
    numeroCampioniNonInterpretabili: part.uninterpretableOrUndetermined.length,
    numeroCampioniQualitativiPositivi: part.qualitativePositives.length,
    numeroCampioniPositivi: positivesCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    valutazioneProvvisoria,
    statoValutazione: valutazioneProvvisoria ? 'PROVVISORIA' : 'DEFINITIVA',
    datiMancanti,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    vascaDettaglio,
    distribuzioneFasce,
    campioniDettaglio: part.allParsed
  };
}

/**
 * TABELLA 11 — Impianti idrici in strutture nosocomiali / sanitarie.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 47.
 */
export function evaluateTable11(input: AnalyticalEvaluationInput): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Tabella 11 — Impianti idrici in strutture nosocomiali / sanitarie';
  const ref =
    'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Tabella 11, pag. 47';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);
  const part = partitionSamplesForNumericTable(activeRows, 'TABELLA_11', input.metodoLoDUfcL);

  const baseWarnings = [
    'Esclusione normativa LG 2015 (pag. 46): i reparti con pazienti a rischio molto elevato e le vasche per parto in acqua sono esclusi dalla Tabella 11 (richiedono assenza < LoD).'
  ];

  const validCount = part.validQuantitative.length;
  if (validCount === 0) {
    return computeZeroValidEvaluation(
      'TABELLA_11',
      tabellaTitolo,
      ref,
      activeRows.length,
      presenzaCasi,
      conferma,
      part,
      undefined,
      [
        'Mantenere il monitoraggio di temperatura/disinfezione e il protocollo di sorveglianza sanitaria in attesa dei referti.'
      ],
      baseWarnings
    );
  }

  let maxEffUfc: number | null = null;
  let positivesCount = 0;
  const distribuzioneFasce: Record<Table11BandId, number> = {
    SINO_100: 0,
    TRA_101_1000: 0,
    TRA_1001_10000: 0,
    OLTRE_10000: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of part.validQuantitative) {
    const st = p.interpretationStatus;
    if (
      st === 'VALORE_ZERO' ||
      st === 'NON_RILEVATO' ||
      st === 'NEGATIVO_QUALITATIVO' ||
      st === 'CENSURATO_LOD_NOTO' ||
      st === 'MINORE_SOGLIA' ||
      st === 'MINORE_UGUALE_SOGLIA'
    ) {
      distribuzioneFasce.SINO_100++;
      if (maxEffUfc === null && st === 'VALORE_ZERO') maxEffUfc = 0;
      continue;
    }

    const val = p.effectiveForBandUfcL ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val <= 100) {
      distribuzioneFasce.SINO_100++;
    } else if (val <= 1000) {
      distribuzioneFasce.TRA_101_1000++;
      positivesCount++;
    } else if (val <= 10000) {
      distribuzioneFasce.TRA_1001_10000++;
      positivesCount++;
    } else {
      distribuzioneFasce.OLTRE_10000++;
      positivesCount++;
    }
  }

  let fascia: Table11BandId = 'SINO_100';
  let fasciaLabel = 'Fino a 100 UFC/L';
  if (distribuzioneFasce.OLTRE_10000 > 0) {
    fascia = 'OLTRE_10000';
    fasciaLabel = 'Oltre 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_1001_10000 > 0) {
    fascia = 'TRA_1001_10000';
    fasciaLabel = 'Da 1.001 a 10.000 UFC/L';
  } else if (distribuzioneFasce.TRA_101_1000 > 0) {
    fascia = 'TRA_101_1000';
    fasciaLabel = 'Da 101 a 1.000 UFC/L';
  }

  const perc = Math.round((positivesCount / validCount) * 1000) / 10;
  const exact30 = positivesCount * 10 === 3 * validCount;
  const gt30 = positivesCount * 10 > 3 * validCount;
  const lt30 = positivesCount * 10 < 3 * validCount;
  const exact20 = positivesCount * 5 === validCount;
  const gt20 = positivesCount * 5 > validCount;
  const lt20 = positivesCount * 5 < validCount;

  const azioni: string[] = [];
  const raccomandazioni: string[] = [];
  const avvertenze: string[] = [...baseWarnings];
  const datiMancanti = buildMissingDataList(presenzaCasi, part);

  let sogliaRiferimento: number | undefined;
  let sogliaSuperata = false;
  let paritaEsatta = false;
  let richiedeValutazioneManuale = false;
  let motivoValutazioneManuale: string | undefined;
  let valutazioneProvvisoria = false;
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let esitoInterpretazione = '';

  if (part.pendingOrEmpty.length > 0) {
    valutazioneProvvisoria = true;
    avvertenze.push(
      `${part.pendingOrEmpty.length === 1 ? '1 campione in attesa di referto escluso' : `${part.pendingOrEmpty.length} campioni in attesa di referto esclusi`} dal denominatore di prevalenza.`
    );
  }
  if (part.uninterpretableOrUndetermined.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale = `${part.uninterpretableOrUndetermined.length} campione/i non interpretabili/non determinati esclusi dal calcolo (Tabella 11): richiesta verifica manuale.`;
    avvertenze.push(motivoValutazioneManuale);
  }
  if (part.qualitativePositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.qualitativePositives.length} campione/i riportano positività qualitativa senza valore numerico in UFC/L: inserire il risultato quantitativo per applicare le fasce della Tabella 11.`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (part.openEndedPositives.length > 0) {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    const msg = `${part.openEndedPositives.length} campione/i con esito aperto superiormente (">" / "≥"): richiesta conferma quantitativa per escludere fasce superiori.`;
    motivoValutazioneManuale = motivoValutazioneManuale || msg;
    avvertenze.push(msg);
  }
  if (conferma === 'non_confermato' && fascia !== 'SINO_100') {
    avvertenze.push(
      'Segnalato esito "Non confermato al ricampionamento": verificare con CIO/Direzione Sanitaria il mantenimento della sorveglianza potenziata.'
    );
  }

  if (fascia === 'SINO_100') {
    if (presenzaCasi === 'SI') {
      severita = 'ATTENZIONE';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L in struttura sanitaria ma in presenza di almeno un caso nosocomiale segnalato: attivare verifica epidemiologica/ambientale sui terminali e sorveglianza clinica secondo protocollo sanitario.';
      azioni.push(
        'Eseguire ricampionamento mirato sui terminali utilizzati dal paziente ed eventuale controllo sui punti a rischio molto elevato (< LoD).',
        "Valutare con il CIO / Direzione Sanitaria l'eventuale aggiornamento della valutazione del rischio."
      );
    } else if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      severita = 'VALUTAZIONE_MANUALE';
      const msg =
        'Valutazione provvisoria (Tabella 11): concentrazioni rilevate fino a 100 UFC/L, ma stato "Presenza casi nosocomiali" NON VERIFICATO. Impossibile attribuire conformità definitiva senza accertare l\'assenza di casi con CIO/Direzione Sanitaria.';
      motivoValutazioneManuale = motivoValutazioneManuale || msg;
      esitoInterpretazione = msg;
      avvertenze.push('Stato "Presenza casi" NON VERIFICATO in struttura sanitaria.');
      azioni.push(
        'Verificare con CIO / Direzione Sanitaria l\'assenza o la presenza di casi nosocomiali associati.'
      );
      raccomandazioni.push(
        'Mantenere il programma di sorveglianza ordinaria (temperature, flussaggi, controllo disinfezione).'
      );
    } else {
      severita = 'CONFORME';
      esitoInterpretazione =
        'Concentrazioni fino a 100 UFC/L in assenza accertata di casi (reparti non molto critici): nessun intervento specifico di bonifica richiesto dalla Tabella 11.';
      raccomandazioni.push(
        'Mantenere il programma di sorveglianza ordinaria (controllo temperature, flussaggio e verifica disinfezione in continuo ove presente).'
      );
    }
  } else if (fascia === 'TRA_101_1000') {
    sogliaRiferimento = 30;
    if (presenzaCasi === 'SI') {
      sogliaSuperata = true;
      severita = 'CRITICO';
      esitoInterpretazione =
        "Fascia 101–1.000 UFC/L in struttura sanitaria con presenza di casi: richiesta disinfezione dell'impianto, revisione della valutazione del rischio e sorveglianza clinica.";
      azioni.push(
        'Attivare misure immediate di disinfezione e protezione sui terminali esposti (inclusa valutazione filtri terminali 0,2 µm da parte di CIO/Direzione Sanitaria).',
        'Procedere alla revisione della valutazione del rischio della struttura sanitaria.',
        'Attivare/mantenere sorveglianza clinica sui pazienti e ricampionamento post-bonifica.'
      );
    } else {
      const isCasesUnverified = presenzaCasi === 'NON_VERIFICATO';
      if (isCasesUnverified) {
        valutazioneProvvisoria = true;
        richiedeValutazioneManuale = true;
        avvertenze.push(
          'Stato "Presenza casi" NON VERIFICATO (Tabella 11, fascia 101–1.000 UFC/L): in presenza di casi nosocomiali la Tabella 11 impone disinfezione immediata, revisione VR e sorveglianza clinica.'
        );
      }

      if (exact30) {
        paritaEsatta = true;
        richiedeValutazioneManuale = true;
        severita = 'VALUTAZIONE_MANUALE';
        motivoValutazioneManuale = `Prevalenza esattamente pari al 30% (${positivesCount}/${validCount} campioni positivi) in fascia 101–1.000 UFC/L (Tabella 11)${isCasesUnverified ? ' con presenza casi NON VERIFICATA' : ''}: le Linee Guida 2015 distinguono "< 30%" e "> 30%" senza assegnare automaticamente la parità esatta. Richiesta decisione congiunta di professionista, CIO e Direzione Sanitaria.`;
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria — Fascia 101–1.000 UFC/L (presenza casi NON VERIFICATA) con prevalenza esattamente pari al 30% (${positivesCount}/${validCount}): accertare subito l'eventuale presenza di casi e definire con CIO/Direzione Sanitaria l'intervento.`
          : `Fascia 101–1.000 UFC/L in assenza di casi con prevalenza esattamente pari al 30% (${positivesCount}/${validCount}): richiesta valutazione manuale tecnico-sanitaria.`;
        azioni.push(
          'Ripetere immediatamente il campionamento per conferma analitica.',
          'Valutazione manuale richiesta (soglia 30%): decidere con il CIO / Direzione Sanitaria l\'attivazione immediata della disinfezione estesa e della revisione del DVR/PSA.'
        );
      } else if (gt30) {
        sogliaSuperata = true;
        severita = conferma === 'confermato' ? 'CRITICO' : conferma === 'non_confermato' && !isCasesUnverified ? 'ATTENZIONE' : 'AZIONE_RICHIESTA';
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria (stato casi NON VERIFICATO) — Criticità accertata in fascia 101–1.000 UFC/L con oltre il 30% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): verificare immediatamente eventuali casi nosocomiali e ripetere il campionamento; in presenza di casi o conferma eseguire disinfezione e revisione VR.`
          : `Fascia 101–1.000 UFC/L in assenza accertata di casi con oltre il 30% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento; se il risultato è confermato, eseguire disinfezione dell'impianto e revisione della valutazione del rischio.`;
        if (conferma === 'confermato') {
          azioni.push(
            "Risultato confermato su oltre il 30% dei campioni: eseguire la disinfezione dell'impianto tramite personale tecnico qualificato.",
            'Procedere alla revisione della valutazione del rischio (PSA/DVR sanitario).',
            'Ripetere il campionamento di controllo al termine delle operazioni di bonifica.'
          );
        } else {
          azioni.push(
            'Ripetere il campionamento su punti rappresentativi/positivi per verificare la conferma del risultato.',
            "Se il superamento è confermato, procedere alla disinfezione dell'impianto e alla revisione della valutazione del rischio."
          );
        }
      } else if (lt30) {
        // Se presenzaCasi è NON_VERIFICATO, non abbassare criticità (in caso di casi sarebbe CRITICO): mantieni almeno AZIONE_RICHIESTA
        severita = isCasesUnverified ? 'AZIONE_RICHIESTA' : 'ATTENZIONE';
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria — Accertata positività in fascia 101–1.000 UFC/L (${perc}% — ${positivesCount}/${validCount}) con stato "Presenza casi" NON VERIFICATO: non è applicabile in via definitiva il ramo "assenza di casi"; verificare immediatamente eventuali casi con CIO/Direzione Sanitaria e ripetere il campionamento.`
          : `Fascia 101–1.000 UFC/L in assenza accertata di casi con meno del 30% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento almeno nei punti positivi; se confermato, adottare idonee misure di controllo.`;
        if (isCasesUnverified) {
          motivoValutazioneManuale =
            motivoValutazioneManuale ||
            'Fascia 101–1.000 UFC/L (Tabella 11) con stato "Presenza casi" non verificato: accertare subito l\'assenza o presenza di casi nosocomiali.';
          azioni.push(
            'Verificare con CIO / Direzione Sanitaria l\'eventuale presenza di casi nosocomiali (che comporta disinfezione immediata).'
          );
        }
        if (conferma === 'confermato') {
          azioni.push(
            "Risultato confermato su meno del 30% dei campioni: adottare idonee misure di controllo (bonifica mirata punti positivi, verifica termica/biocida, flussaggi) e monitorare l'andamento."
          );
        } else {
          azioni.push(
            'Ripetere il campionamento almeno nei punti risultati positivi per conferma del dato analitico.',
            'Qualora confermato, applicare le misure correttive mirate definite con il CIO/responsabile impianto.'
          );
        }
      }
    }
  } else if (fascia === 'TRA_1001_10000') {
    sogliaRiferimento = 20;
    if (presenzaCasi === 'SI') {
      sogliaSuperata = true;
      severita = 'CRITICO';
      esitoInterpretazione =
        'Fascia 1.001–10.000 UFC/L in struttura sanitaria con presenza di casi: disinfezione immediata, revisione della valutazione del rischio, sorveglianza clinica e divieto/restrizione aerosol (docce).';
      azioni.push(
        "Eseguire la disinfezione immediata dell'impianto tramite personale qualificato e ripetere il campionamento di controllo.",
        'Attivare o intensificare la sorveglianza clinica nei reparti coinvolti.',
        "Evitare l'uso di docce o dispositivi generanti aerosol (ovvero installare filtrazione terminale assoluta secondo disposizione sanitaria) fino al rientro dei valori.",
        'Eseguire la revisione della valutazione del rischio.'
      );
    } else {
      const isCasesUnverified = presenzaCasi === 'NON_VERIFICATO';
      if (isCasesUnverified) {
        valutazioneProvvisoria = true;
        richiedeValutazioneManuale = true;
        avvertenze.push(
          'Stato "Presenza casi" NON VERIFICATO (Tabella 11, fascia 1.001–10.000 UFC/L): in presenza di casi nosocomiali è richiesta disinfezione immediata, sorveglianza clinica e divieto docce indipendentemente dalla soglia del 20%.'
        );
      }

      if (exact20) {
        paritaEsatta = true;
        richiedeValutazioneManuale = true;
        severita = 'VALUTAZIONE_MANUALE';
        motivoValutazioneManuale = `Prevalenza esattamente pari al 20% (${positivesCount}/${validCount} campioni positivi) in fascia 1.001–10.000 UFC/L (Tabella 11)${isCasesUnverified ? ' con presenza casi NON VERIFICATA' : ''}: la linea guida distingue "< 20%" e "> 20%" senza classificare automaticamente la parità esatta. Richiesta decisione tecnica e sanitaria (CIO/Direzione Sanitaria).`;
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria — Fascia 1.001–10.000 UFC/L (presenza casi NON VERIFICATA) con prevalenza esattamente pari al 20% (${positivesCount}/${validCount}): valutazione manuale urgente con CIO/Direzione Sanitaria.`
          : `Fascia 1.001–10.000 UFC/L in assenza di casi con prevalenza esattamente pari al 20% (${positivesCount}/${validCount}): valutazione manuale richiesta.`;
        azioni.push(
          'Valutazione manuale richiesta sulla soglia del 20% (CIO / Direzione Sanitaria / Professionista).',
          'In via cautelativa: eseguire ricampionamento immediato di conferma, disporre la disinfezione/revisione VR se la contaminazione risulta sistemica, attivare sorveglianza clinica e valutare restrizioni sulle docce.'
        );
      } else if (gt20) {
        sogliaSuperata = true;
        severita = 'CRITICO';
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria (stato casi NON VERIFICATO) — Criticità già accertata in fascia 1.001–10.000 UFC/L con oltre il 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): disinfezione dell'impianto, revisione della valutazione del rischio, sorveglianza clinica e sospensione/cautela su docce e aerosol.`
          : `Fascia 1.001–10.000 UFC/L in assenza accertata di casi con oltre il 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): disinfezione dell'impianto, revisione della valutazione del rischio, sorveglianza clinica e sospensione/cautela su docce e aerosol.`;
        azioni.push(
          "Eseguire la disinfezione dell'impianto idrico tramite personale qualificato e ripetere il campionamento di controllo.",
          'Effettuare la revisione urgente della valutazione del rischio.',
          'Attivare la sorveglianza clinica sui pazienti dei reparti esposti.',
          "Sospendere l'uso di docce o pratiche che generano aerosol (salvo installazione di idonei filtri terminali approvati dal CIO) fino a verifica del rientro analitico."
        );
      } else if (lt20) {
        severita = conferma === 'confermato' ? 'CRITICO' : 'AZIONE_RICHIESTA';
        sogliaSuperata = conferma === 'confermato';
        esitoInterpretazione = isCasesUnverified
          ? `Valutazione provvisoria — Accertata fascia 1.001–10.000 UFC/L (${perc}% — ${positivesCount}/${validCount}) con stato "Presenza casi" NON VERIFICATO: verificare immediatamente eventuali casi nosocomiali con CIO/Direzione Sanitaria (in caso di casi: disinfezione immediata e blocco docce) e ripetere il campionamento.`
          : `Fascia 1.001–10.000 UFC/L in assenza accertata di casi con meno del 20% dei campioni positivi (${perc}% — ${positivesCount}/${validCount}): ripetere il campionamento per conferma; se confermato, eseguire disinfezione e revisione della valutazione del rischio.`;
        if (isCasesUnverified) {
          motivoValutazioneManuale =
            motivoValutazioneManuale ||
            'Fascia 1.001–10.000 UFC/L (< 20%, Tabella 11) con stato "Presenza casi" non verificato.';
          azioni.push(
            'Verificare immediatamente con CIO / Direzione Sanitaria l\'assenza o la presenza di casi nosocomiali.'
          );
        }
        if (conferma === 'confermato') {
          azioni.push(
            "Risultato confermato su meno del 20% dei campioni: procedere alla disinfezione dell'impianto/settore interessato tramite personale qualificato.",
            "Eseguire la revisione della valutazione del rischio e verificare con ricampionamento l'efficacia dell'intervento.",
            "Valutare misure di protezione cautelativa sull'erogazione ad aerosol (docce) nei locali risultati positivi fino a negativizzazione."
          );
        } else {
          azioni.push(
            'Ripetere immediatamente il campionamento per confermare la colonizzazione nella fascia 1.001–10.000 UFC/L.',
            'Se il dato viene confermato, eseguire disinfezione e revisione della valutazione del rischio.'
          );
        }
      }
    }
  } else {
    // OLTRE_10000
    sogliaSuperata = true;
    severita = 'CRITICO';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: criticità > 10.000 UFC/L già accertata (disinfezione immediata e blocco aerosol); accertare comunque eventuali casi nosocomiali con CIO/Direzione Sanitaria.'
      );
    }
    esitoInterpretazione =
      "Concentrazione oltre 10.000 UFC/L in struttura sanitaria (sia in assenza che in presenza di casi): disinfezione immediata, revisione urgente della valutazione del rischio, sorveglianza clinica e blocco dell'esposizione ad aerosol (docce/abluzioni).";
    azioni.push(
      "Attivare immediatamente la disinfezione dell'impianto tramite personale qualificato e ripetere i campionamenti post-bonifica.",
      "Eseguire la revisione urgente della valutazione del rischio e dell'assetto impiantistico.",
      'Attivare la sorveglianza clinica attiva nei reparti interessati.',
      "Vietare l'utilizzo di docce e terminali generanti aerosol (o installare idonei filtri terminali 0,2 µm su indicazione della Direzione Sanitaria) fino a esito conforme di verifica."
    );
  }

  if (
    severita === 'CONFORME' &&
    (part.uninterpretableOrUndetermined.length > 0 || part.qualitativePositives.length > 0)
  ) {
    severita = 'VALUTAZIONE_MANUALE';
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    esitoInterpretazione =
      'Valutazione provvisoria (Tabella 11): i campioni quantitativi interpretabili sono ≤ 100 UFC/L, ma la presenza di esiti non interpretabili o positivi qualitativi impedisce di attribuire conformità definitiva.';
  }

  return {
    tabellaApplicata: 'TABELLA_11',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: part.pendingOrEmpty.length,
    numeroCampioniNonInterpretabili: part.uninterpretableOrUndetermined.length,
    numeroCampioniQualitativiPositivi: part.qualitativePositives.length,
    numeroCampioniPositivi: positivesCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento: sogliaRiferimento,
    sogliaPrevalenzaSuperata: sogliaSuperata,
    paritaEsattaSogliaPrevalenza: paritaEsatta,
    valutazioneProvvisoria,
    statoValutazione: valutazioneProvvisoria ? 'PROVVISORIA' : 'DEFINITIVA',
    datiMancanti,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce,
    campioniDettaglio: part.allParsed
  };
}

/**
 * ESCLUSIONE TABELLA 11 — Reparti ospedalieri con pazienti a rischio molto elevato
 * e vasche per parto in acqua.
 * Riferimento: Linee guida 7 maggio 2015, Pag. 46 e Pag. 48.
 */
export function evaluateCriticalWardAndWaterBirth(
  input: AnalyticalEvaluationInput
): AnalyticalTableEvaluation {
  const tabellaTitolo = 'Esclusione Tabella 11 — Reparti a rischio molto elevato e vasche parto in acqua';
  const ref =
    'Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015) — Esclusione Tabella 11, pag. 46 e pag. 48';
  const activeRows = getActiveRows(input.rows);
  const presenzaCasi = normalizeCasesArg(input.presenzaCasi);
  const conferma = normalizeConfirmationArg(input.confermaRisultato);
  const globalLod =
    typeof input.metodoLoDUfcL === 'number' && Number.isFinite(input.metodoLoDUfcL) && input.metodoLoDUfcL > 0
      ? Math.round(input.metodoLoDUfcL)
      : null;

  const allParsed = activeRows.map((row) =>
    parseLegionellaSampleReading(row, {
      metodoLoDUfcL: globalLod,
      tableId: 'CRITICI_PARTO_ACQUA'
    })
  );

  const pendingOrEmpty: ParsedLegionellaSampleReading[] = [];
  const uninterpretableOrUndetermined: ParsedLegionellaSampleReading[] = [];
  const valid: ParsedLegionellaSampleReading[] = [];
  let qualitativePositiveCount = 0;

  for (const p of allParsed) {
    const st = p.interpretationStatus;
    if (st === 'DATO_MANCANTE' || st === 'IN_ATTESA') {
      pendingOrEmpty.push(p);
      continue;
    }
    if (st === 'NON_DETERMINATO' || st === 'NON_INTERPRETABILE' || st === 'CENSURATO_LOD_IGNOTO') {
      uninterpretableOrUndetermined.push(p);
      continue;
    }
    if (st === 'POSITIVO_QUALITATIVO') {
      qualitativePositiveCount++;
      // Nei reparti critici (< LoD), qualsiasi positività qualitativa accerta la presenza (≥ LoD)
      valid.push(p);
      continue;
    }
    valid.push(p);
  }

  const validCount = valid.length;
  const datiMancanti: string[] = [];
  if (presenzaCasi === 'NON_VERIFICATO') {
    datiMancanti.push(
      'Presenza di casi clinici di legionellosi associati alla struttura (Sez. 7 F6 / Sez. 8.8) non verificata.'
    );
  }
  if (pendingOrEmpty.length > 0) {
    datiMancanti.push(`${pendingOrEmpty.length} campione/i senza esito analitico definitivo (vuoti o in attesa).`);
  }
  if (uninterpretableOrUndetermined.length > 0) {
    datiMancanti.push(
      `${uninterpretableOrUndetermined.length} campione/i con dato non determinato, non interpretabile o "< LoD" privo di LoD numerico.`
    );
  }

  if (validCount === 0) {
    const avvertenze: string[] = uninterpretableOrUndetermined.map(
      (u) => `${u.row.puntoPrelievo || 'Punto prelievo'}: "${u.rawValue}" — ${u.unclassifiedReason || 'non interpretabile'}`
    );
    if (uninterpretableOrUndetermined.length > 0) {
      const motivo =
        'Sono presenti campioni non interpretabili, non determinati o "< LoD" senza indicazione del limite di rilevabilità del laboratorio: impossibile dimostrare l\'assenza < LoD.';
      return {
        tabellaApplicata: 'CRITICI_PARTO_ACQUA',
        tabellaTitolo,
        fasciaConcentrazione: 'LOD_NON_DETERMINATO',
        fasciaLabel: 'Verifica LoD non determinabile',
        concentrazioneMassimaRilevataUfcL: null,
        numeroCampioniTotali: activeRows.length,
        numeroCampioniValidi: 0,
        numeroCampioniInAttesa: pendingOrEmpty.length,
        numeroCampioniNonInterpretabili: uninterpretableOrUndetermined.length,
        numeroCampioniQualitativiPositivi: 0,
        numeroCampioniPositivi: 0,
        percentualePositivita: 0,
        presenzaCasi,
        confermaRisultato: conferma,
        sogliaPrevalenzaRiferimento: 0,
        sogliaPrevalenzaSuperata: false,
        valutazioneProvvisoria: true,
        statoValutazione: 'NON_DETERMINABILE',
        datiMancanti,
        richiedeValutazioneManuale: true,
        motivoValutazioneManuale: motivo,
        esitoInterpretazione: motivo,
        severitaEsito: 'VALUTAZIONE_MANUALE',
        azioniControllo: [
          'Acquisire dal laboratorio accreditato il valore esatto del LoD (< 100 UFC/L) e chiarire gli esiti non determinabili.'
        ],
        raccomandazioniTecniche: [
          'Verificare con il laboratorio accreditato il limite di rilevabilità (LoD) del metodo ISO 11731 adottato (comunque < 100 UFC/L).'
        ],
        avvertenze,
        riferimentoNormativo: ref,
        campioniDettaglio: allParsed
      };
    }

    return {
      tabellaApplicata: 'CRITICI_PARTO_ACQUA',
      tabellaTitolo,
      fasciaConcentrazione: 'NESSUN_CAMPIONE_VALIDO',
      fasciaLabel: 'Nessun risultato analitico valido disponibile',
      concentrazioneMassimaRilevataUfcL: null,
      numeroCampioniTotali: activeRows.length,
      numeroCampioniValidi: 0,
      numeroCampioniInAttesa: pendingOrEmpty.length,
      numeroCampioniNonInterpretabili: 0,
      numeroCampioniQualitativiPositivi: 0,
      numeroCampioniPositivi: 0,
      percentualePositivita: 0,
      presenzaCasi,
      confermaRisultato: conferma,
      sogliaPrevalenzaRiferimento: 0,
      sogliaPrevalenzaSuperata: false,
      valutazioneProvvisoria: activeRows.length > 0 || presenzaCasi === 'NON_VERIFICATO',
      statoValutazione: 'IN_ATTESA',
      datiMancanti,
      richiedeValutazioneManuale: presenzaCasi === 'NON_VERIFICATO' && activeRows.length > 0,
      esitoInterpretazione:
        activeRows.length > 0
          ? `Sono presenti ${activeRows.length} campioni di reparto molto critico/parto in acqua in attesa di referto valido (< LoD).`
          : 'Nessun campione registrato per la verifica di assenza (< LoD) nei reparti a rischio molto elevato / vasche parto in acqua.',
      severitaEsito: 'IN_ATTESA',
      azioniControllo: [],
      raccomandazioniTecniche: [
        'Verificare con il laboratorio accreditato il limite di rilevabilità (LoD) del metodo ISO 11731 adottato (comunque < 100 UFC/L).'
      ],
      avvertenze,
      riferimentoNormativo: ref,
      campioniDettaglio: allParsed
    };
  }

  let detectedCount = 0;
  let undeterminedLodCount = 0;
  let maxEffUfc: number | null = null;
  let missingExplicitLod = globalLod === null;
  const distribuzioneFasce: Record<CriticalLodBandId, number> = {
    NON_RILEVABILE_LT_LOD: 0,
    RILEVATA_GE_LOD: 0,
    LOD_NON_DETERMINATO: 0,
    NESSUN_CAMPIONE_VALIDO: 0
  };

  for (const p of valid) {
    const rowLod =
      typeof p.row.metodoLoDUfcL === 'number' && Number.isFinite(p.row.metodoLoDUfcL) && p.row.metodoLoDUfcL > 0
        ? Math.round(p.row.metodoLoDUfcL)
        : p.lod ?? globalLod;
    if (rowLod === null) {
      missingExplicitLod = true;
    }

    const st = p.interpretationStatus;
    if (st === 'VALORE_ZERO' || st === 'NON_RILEVATO' || st === 'NEGATIVO_QUALITATIVO') {
      distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
      if (maxEffUfc === null && st === 'VALORE_ZERO') maxEffUfc = 0;
      continue;
    }

    if (st === 'POSITIVO_QUALITATIVO') {
      detectedCount++;
      distribuzioneFasce.RILEVATA_GE_LOD++;
      continue;
    }

    if (st === 'CENSURATO_LOD_NOTO' || st === 'MINORE_SOGLIA' || st === 'MINORE_UGUALE_SOGLIA') {
      const bound = p.upperBound;
      const effectiveLodCap = rowLod ?? 100;
      if (
        bound === null ||
        bound > 100 ||
        (rowLod !== null && bound > rowLod) ||
        (st === 'MINORE_UGUALE_SOGLIA' && rowLod !== null && bound === rowLod)
      ) {
        undeterminedLodCount++;
        distribuzioneFasce.LOD_NON_DETERMINATO++;
      } else if (bound <= effectiveLodCap) {
        distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
      }
      continue;
    }

    if (st === 'MAGGIORE_SOGLIA' || st === 'MAGGIORE_UGUALE_SOGLIA') {
      const lb = p.lowerBound ?? 0;
      if (lb > 0 || (lb === 0 && p.lowerBoundInclusive === false)) {
        detectedCount++;
        distribuzioneFasce.RILEVATA_GE_LOD++;
        const eff = p.effectiveForBandUfcL ?? lb;
        if (maxEffUfc === null || eff > maxEffUfc) maxEffUfc = eff;
      } else {
        undeterminedLodCount++;
        distribuzioneFasce.LOD_NON_DETERMINATO++;
      }
      continue;
    }

    if (st === 'INTERVALLO') {
      if ((p.lowerBound ?? 0) > 0) {
        detectedCount++;
        distribuzioneFasce.RILEVATA_GE_LOD++;
        if (p.upperBound !== null && (maxEffUfc === null || p.upperBound > maxEffUfc)) {
          maxEffUfc = p.upperBound;
        }
      } else if (p.upperBound === 0) {
        distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
      } else {
        undeterminedLodCount++;
        distribuzioneFasce.LOD_NON_DETERMINATO++;
      }
      continue;
    }

    const val = p.numericValue ?? 0;
    if (maxEffUfc === null || val > maxEffUfc) {
      maxEffUfc = val;
    }
    if (val > 0) {
      detectedCount++;
      distribuzioneFasce.RILEVATA_GE_LOD++;
    } else {
      distribuzioneFasce.NON_RILEVABILE_LT_LOD++;
    }
  }

  const perc = Math.round((detectedCount / validCount) * 1000) / 10;
  const avvertenze: string[] = [];
  if (missingExplicitLod) {
    avvertenze.push(
      "LoD analitico del laboratorio non specificato esplicitamente: nei reparti a rischio molto elevato e per le vasche parto in acqua l'assenza di Legionella va verificata rispetto al LoD del metodo normato (< LoD, e comunque sempre < 100 UFC/L)."
    );
  }
  if (pendingOrEmpty.length > 0) {
    avvertenze.push(`${pendingOrEmpty.length} campione/i in attesa di referto.`);
  }
  if (uninterpretableOrUndetermined.length > 0) {
    avvertenze.push(
      `${uninterpretableOrUndetermined.length} campione/i non interpretabili o "< LoD" senza valore LoD esclusi dal denominatore: verifica manuale richiesta.`
    );
  }

  let fascia: CriticalLodBandId = 'NON_RILEVABILE_LT_LOD';
  let fasciaLabel = globalLod
    ? `Non rilevabile (< LoD = ${globalLod} UFC/L)`
    : 'Assenza (< LoD del metodo; < 100 UFC/L)';
  let severita: AnalyticalTableEvaluation['severitaEsito'] = 'CONFORME';
  let esitoInterpretazione = '';
  let richiedeValutazioneManuale = uninterpretableOrUndetermined.length > 0;
  let valutazioneProvvisoria = pendingOrEmpty.length > 0 || uninterpretableOrUndetermined.length > 0;
  let motivoValutazioneManuale: string | undefined;
  const azioni: string[] = [];
  const raccomandazioni: string[] = [];

  if (detectedCount > 0) {
    fascia = 'RILEVATA_GE_LOD';
    fasciaLabel = 'Legionella rilevata (≥ LoD) — Non conforme al criterio di assenza';
    severita = 'CRITICO';
    if (presenzaCasi === 'NON_VERIFICATO') {
      valutazioneProvvisoria = true;
      richiedeValutazioneManuale = true;
      avvertenze.push(
        'Stato "Presenza casi" NON VERIFICATO: la non conformità (< LoD) è già pienamente accertata e impone sospensione/barriere immediate; accertare inoltre eventuali casi clinici con CIO/Direzione Sanitaria.'
      );
    }
    esitoInterpretazione = `Rilevata presenza di Legionella in ${detectedCount}/${validCount} campioni (${perc}%) in reparto a rischio molto elevato / parto in acqua: esclusa applicazione della Tabella 11, richiesta assenza (< LoD) non rispettata.`;
    azioni.push(
      "Sospendere immediatamente l'uso dell'acqua tal quale per pazienti altamente vulnerabili o per vasche parto in acqua e garantire utilizzo di acqua sterile o dotata di filtrazione terminale assoluta (0,2 µm) su indicazione del CIO/Direzione Sanitaria.",
      'Eseguire bonifica/disinfezione mirata del circuito tramite personale tecnico qualificato e revisione urgente della valutazione del rischio.',
      'Ripetere il campionamento di verifica fino a documentata assenza inferiore al LoD del metodo (< LoD).'
    );
  } else if (undeterminedLodCount > 0 || uninterpretableOrUndetermined.length > 0) {
    fascia = 'LOD_NON_DETERMINATO';
    fasciaLabel = globalLod
      ? `Verifica LoD incompleta (valori "< X" superiori a LoD ${globalLod} UFC/L o non interpretabili)`
      : 'Verifica LoD non conclusiva';
    severita = 'VALUTAZIONE_MANUALE';
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    motivoValutazioneManuale =
      undeterminedLodCount > 0
        ? globalLod !== null
          ? `${undeterminedLodCount} campione/i riportano limite "< X" superiore al LoD impostato (${globalLod} UFC/L): il referto non dimostra l'assenza sotto il LoD del metodo.`
          : `${undeterminedLodCount} campione/i riportano un limite superiore a 100 UFC/L o non univoco: non è dimostrato il criterio < LoD e < 100 UFC/L.`
        : `${uninterpretableOrUndetermined.length} campione/i non interpretabili o "< LoD" senza LoD noto: impossibile attestare conformità definitiva < LoD.`;
    esitoInterpretazione = motivoValutazioneManuale;
    azioni.push(
      "Verificare sul rapporto di prova originale il LoD esatto del laboratorio accreditato o ripetere l'analisi con sensibilità adeguata (< LoD)."
    );
  } else if (presenzaCasi === 'SI') {
    severita = 'ATTENZIONE';
    esitoInterpretazione =
      'Campioni < LoD in reparto a rischio molto elevato / parto in acqua, ma segnalata presenza di casi clinici: attivare immediatamente indagine epidemiologica e ricampionamento esteso con CIO/Direzione Sanitaria.';
    azioni.push(
      'Attivare verifica epidemiologica con CIO / Direzione Sanitaria e ripetere i campionamenti su tutti i terminali del reparto critico.'
    );
  } else if (presenzaCasi === 'NON_VERIFICATO') {
    valutazioneProvvisoria = true;
    richiedeValutazioneManuale = true;
    severita = 'VALUTAZIONE_MANUALE';
    motivoValutazioneManuale =
      'Valutazione provvisoria (< LoD): campioni sotto il limite di rilevabilità, ma stato "Presenza casi" NON VERIFICATO. Accertare l\'assenza di casi clinici con CIO/Direzione Sanitaria prima di attestare conformità definitiva.';
    esitoInterpretazione = motivoValutazioneManuale;
    avvertenze.push('Stato "Presenza casi" NON VERIFICATO in reparto a rischio molto elevato.');
    azioni.push('Accertare e documentare l\'assenza/presenza di casi clinici con CIO/Direzione Sanitaria.');
    raccomandazioni.push(
      'Mantenere il monitoraggio frequente dedicato, le barriere terminali previste dal PSA e il controllo rigoroso di temperature e disinfezione.'
    );
  } else {
    esitoInterpretazione =
      'Assenza di Legionella (< LoD del metodo analitico) in assenza accertata di casi: condizione conforme per reparti a rischio molto elevato e vasche per parto in acqua.';
    raccomandazioni.push(
      'Mantenere il monitoraggio frequente dedicato, le barriere terminali previste dal PSA e il controllo rigoroso di temperature e disinfezione.'
    );
  }

  return {
    tabellaApplicata: 'CRITICI_PARTO_ACQUA',
    tabellaTitolo,
    fasciaConcentrazione: fascia,
    fasciaLabel,
    concentrazioneMassimaRilevataUfcL: maxEffUfc,
    numeroCampioniTotali: activeRows.length,
    numeroCampioniValidi: validCount,
    numeroCampioniInAttesa: pendingOrEmpty.length,
    numeroCampioniNonInterpretabili: uninterpretableOrUndetermined.length,
    numeroCampioniQualitativiPositivi: qualitativePositiveCount,
    numeroCampioniPositivi: detectedCount,
    percentualePositivita: perc,
    presenzaCasi,
    confermaRisultato: conferma,
    sogliaPrevalenzaRiferimento: 0,
    sogliaPrevalenzaSuperata: detectedCount > 0,
    valutazioneProvvisoria,
    statoValutazione: valutazioneProvvisoria ? 'PROVVISORIA' : 'DEFINITIVA',
    datiMancanti,
    richiedeValutazioneManuale,
    motivoValutazioneManuale,
    esitoInterpretazione,
    severitaEsito: severita,
    azioniControllo: azioni,
    raccomandazioniTecniche: raccomandazioni,
    avvertenze,
    riferimentoNormativo: ref,
    distribuzioneFasce,
    campioniDettaglio: allParsed
  };
}

function evaluateByTableId(
  tableId: AnalyticalTableId,
  input: AnalyticalEvaluationInput
): AnalyticalTableEvaluation {
  switch (tableId) {
    case 'TABELLA_7':
      return evaluateTable7(input);
    case 'TABELLA_8':
      return evaluateTable8(input);
    case 'TABELLA_11':
      return evaluateTable11(input);
    case 'CRITICI_PARTO_ACQUA':
      return evaluateCriticalWardAndWaterBirth(input);
    case 'TABELLA_6':
    default:
      return evaluateTable6(input);
  }
}

export function evaluateAnalyticalResultsForSurvey(
  data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): MultiPlantAnalyticalEvaluation {
  const s = data.structure || ({} as StructureIdentification);
  const activeRows = getActiveRows(data.legionellaRows || []);
  const tableDiag = resolveApplicableAnalyticalTableWithDiagnostics(data);
  const primaryTable = tableDiag.tableId;
  const presenzaCasi = resolveCasesPresence(data);
  const confermaRisultato = resolveConfirmationState(data);
  const metodoLoDUfcL = s.legionellaMetodoLoDUfcL ?? null;

  const isSanitaria = isHealthcareFacility(data);
  const selectedRaw = normalizeAnalyticalTableId(s.tabellaRiferimento || primaryTable);

  let conflittoTabellaImpianto = false;
  const conflictNotes: string[] = [];

  if (selectedRaw === 'TABELLA_11' && s.tipologia && !isSanitaria && s.tipologia !== 'altro') {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: è stata selezionata la Tabella 11 (strutture nosocomiali/sanitarie), ma la struttura non è dichiarata sanitaria né presenta locali sanitari interni.'
    );
  }
  if (selectedRaw === 'TABELLA_6' && isSanitaria && s.repartiCriticiPartoAcqua !== 'SI') {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: la struttura è sanitaria/nosocomiale (o contiene locali sanitari), quindi per gli impianti idrici si applica la Tabella 11 LG 2015 e non la Tabella 6.'
    );
  }
  if (selectedRaw === 'TABELLA_7' && data.coolingTowers?.presente === 'NO') {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: selezionata Tabella 7 (torri evaporative), ma in Sezione 3 le torri evaporative risultano assenti.'
    );
  }
  if (
    selectedRaw === 'TABELLA_8' &&
    (data.otherPlantsPresence?.vasche === 'assente' || data.otherPlantsPresence?.vasche === 'na')
  ) {
    conflittoTabellaImpianto = true;
    conflictNotes.push(
      'Incongruenza impianto/tabella: selezionata Tabella 8 (vasche idromassaggio), ma in Sezione 5 le vasche risultano assenti/N.A.'
    );
  }

  const rowsWithScope = activeRows.filter((r) => !!r.impiantoAssociato);
  const scopeGroups = new Map<AnalyticalTableId, LegionellaSamplingRow[]>();

  if (rowsWithScope.length > 0) {
    for (const r of activeRows) {
      const rowTable = r.impiantoAssociato
        ? resolveApplicableAnalyticalTable(data, r.impiantoAssociato)
        : primaryTable;
      const existing = scopeGroups.get(rowTable) || [];
      existing.push(r);
      scopeGroups.set(rowTable, existing);
    }
  } else {
    scopeGroups.set(primaryTable, activeRows);
  }

  const primaryRows = scopeGroups.get(primaryTable) || (rowsWithScope.length === 0 ? activeRows : []);
  const valutazionePrincipale = evaluateByTableId(primaryTable, {
    rows: primaryRows,
    presenzaCasi,
    confermaRisultato,
    metodoLoDUfcL
  });

  // Livello C separato: avvisi interni sulle soglie personalizzate (NON alterano il Livello B)
  const primaryInternalAlerts = evaluateLegionellaInternalAlerts(
    primaryRows,
    primaryTable,
    s.repartiCriticiPartoAcqua,
    thresholds
  );
  valutazionePrincipale.avvisiSogliaInterna = primaryInternalAlerts;

  if (conflictNotes.length > 0) {
    valutazionePrincipale.avvertenze = [...conflictNotes, ...valutazionePrincipale.avvertenze];
  }
  if (tableDiag.isProvisional) {
    valutazionePrincipale.valutazioneProvvisoria = true;
    valutazionePrincipale.datiMancanti = [
      ...tableDiag.missingData,
      ...valutazionePrincipale.datiMancanti
    ];
    if (valutazionePrincipale.statoValutazione === 'DEFINITIVA') {
      valutazionePrincipale.statoValutazione = 'PROVVISORIA';
    }
  }

  const valutazioniSecondarie: AnalyticalTableEvaluation[] = [];
  const allInternalAlerts = [...primaryInternalAlerts];
  for (const [tableId, groupRows] of scopeGroups.entries()) {
    if (tableId === primaryTable) continue;
    const secEval = evaluateByTableId(tableId, {
      rows: groupRows,
      presenzaCasi,
      confermaRisultato,
      metodoLoDUfcL
    });
    const secAlerts = evaluateLegionellaInternalAlerts(
      groupRows,
      tableId,
      s.repartiCriticiPartoAcqua,
      thresholds
    );
    secEval.avvisiSogliaInterna = secAlerts;
    allInternalAlerts.push(...secAlerts);
    valutazioniSecondarie.push(secEval);
  }

  if (primaryTable === 'TABELLA_11' && s.repartiCriticiPartoAcqua === 'SI' && !scopeGroups.has('CRITICI_PARTO_ACQUA')) {
    valutazionePrincipale.avvertenze.push(
      'Reparti critici / vasche parto in acqua dichiarati "Sì": attribuire l\'ambito "Reparto critico / Parto in acqua (< LoD)" ai relativi campioni in Sezione 8.8 per valutarli separatamente rispetto alla Tabella 11.'
    );
  }
  if (primaryTable !== 'TABELLA_7' && data.coolingTowers?.presente === 'SI' && !scopeGroups.has('TABELLA_7')) {
    valutazionePrincipale.avvertenze.push(
      'Torri evaporative presenti nella struttura: gli eventuali campioni delle torri vanno associati all\'ambito "Torre evaporativa (Tab. 7)" per non confonderli con l\'impianto idrico.'
    );
  }
  if (primaryTable !== 'TABELLA_8' && data.otherPlantsPresence?.vasche === 'presente' && !scopeGroups.has('TABELLA_8')) {
    valutazionePrincipale.avvertenze.push(
      'Vasche idromassaggio presenti nella struttura: associare i relativi campioni all\'ambito "Vasca idromassaggio (Tab. 8)".'
    );
  }

  const notaSelezioneTabella =
    "La tabella di riferimento è determinata dalla tipologia reale dell'impianto e del contesto espositivo (Tab. 6 impianti idrici civili/industriali, Tab. 7 torri/condensatori, Tab. 8 vasche idromassaggio, Tab. 11 strutture sanitarie, esclusione < LoD per reparti molto critici/parto in acqua), mai dalla sola classe di priorità Allegato VIII.";

  const datiMancantiAggregati = Array.from(
    new Set([
      ...valutazionePrincipale.datiMancanti,
      ...valutazioniSecondarie.flatMap((v) => v.datiMancanti)
    ])
  );

  const valutazioneProvvisoria =
    valutazionePrincipale.valutazioneProvvisoria ||
    valutazioniSecondarie.some((v) => v.valutazioneProvvisoria);

  return {
    valutazionePrincipale,
    valutazioniSecondarie,
    notaSelezioneTabella,
    conflittoTabellaImpianto,
    valutazioneProvvisoria,
    datiMancanti: datiMancantiAggregati,
    avvisiSogliaInterna: allInternalAlerts
  };
}

export interface CalculateLotPrevalenceOptions {
  presenzaCasi?: AnalyticalCasesState | boolean;
  confermaRisultato?: AnalyticalConfirmationState | boolean;
  repartiCriticiPartoAcqua?: FourState;
  metodoLoDUfcL?: number | null;
  isSanitaria?: boolean;
}

/**
 * Calcolo della prevalenza del lotto (Sezione 3.3 P0):
 * - Conta SOLO i campioni validi e interpretabili nel denominatore.
 * - Esclude vuoti, non prelevati, annullati, in attesa, non determinati, non interpretabili.
 * - NON utilizza MAI esitoConformita memorizzato come fallback.
 * - NON viene alterata dalle soglie interne di allerta personalizzate (Livello C),
 *   che producono esclusivamente avvisi separati in `avvisiSogliaInterna`.
 * - Non conclude mai un esito favorevole ("CONFORME") quando i campioni validi sono 0
 *   o quando la valutazione è provvisoria / richiede verifica manuale.
 */
export function calculateLotPrevalence(
  rows: LegionellaSamplingRow[],
  tabellaRiferimento: string,
  _classePriorita?: string,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS,
  options?: CalculateLotPrevalenceOptions
): LotPrevalenceAssessment {
  void _classePriorita;
  const normTable = normalizeAnalyticalTableId(tabellaRiferimento);
  const activeRows = getActiveRows(rows || []);

  const evalInput: AnalyticalEvaluationInput = {
    rows: activeRows,
    presenzaCasi: options?.presenzaCasi ?? 'NON_VERIFICATO',
    confermaRisultato: options?.confermaRisultato ?? 'NON_SPECIFICATO',
    metodoLoDUfcL: options?.metodoLoDUfcL ?? null
  };

  const analytical = evaluateByTableId(normTable, evalInput);

  // Livello C completamente indipendente: avvisi gestionali separati
  const avvisiSogliaInterna = evaluateLegionellaInternalAlerts(
    activeRows,
    normTable,
    options?.repartiCriticiPartoAcqua,
    thresholds
  );
  analytical.avvisiSogliaInterna = avvisiSogliaInterna;

  const totali = analytical.numeroCampioniValidi;
  const esclusi = Math.max(0, activeRows.length - totali);
  const positivi = analytical.numeroCampioniPositivi;
  const perc = totali > 0 ? Math.round((positivi / totali) * 1000) / 10 : 0;

  let soglia = analytical.sogliaPrevalenzaRiferimento ?? 20;
  if (normTable === 'TABELLA_7') soglia = 0;
  if (normTable === 'TABELLA_8') soglia = 0;
  if (normTable === 'CRITICI_PARTO_ACQUA') soglia = 0;

  if (totali === 0) {
    const giudizio =
      analytical.statoValutazione === 'NON_DETERMINABILE'
        ? `VALUTAZIONE MANUALE / NON DETERMINABILE: 0 campioni quantitativi validi (${esclusi} esclusi) — ${analytical.esitoInterpretazione}`
        : `IN ATTESA / NESSUN CAMPIONE VALIDO: ${analytical.esitoInterpretazione}`;
    return {
      totaleCampioni: 0,
      numeroCampioniEsclusi: esclusi,
      positiviConta: 0,
      percentualePositivi: 0,
      sogliaAttivazione: soglia,
      sogliaSuperata: false,
      tabellaApplicata: normTable,
      giudizioPrevalenza: giudizio,
      azioniRichieste:
        analytical.azioniControllo.length > 0
          ? analytical.azioniControllo
          : analytical.raccomandazioniTecniche,
      richiedeValutazioneManuale: analytical.richiedeValutazioneManuale,
      valutazioneProvvisoria: analytical.valutazioneProvvisoria,
      datiMancanti: analytical.datiMancanti,
      avvisiSogliaInterna,
      analyticalEvaluation: analytical
    };
  }

  let giudizio = '';
  if (analytical.richiedeValutazioneManuale && analytical.paritaEsattaSogliaPrevalenza) {
    giudizio = `VALUTAZIONE MANUALE: Prevalenza esattamente pari a ${perc}% (${positivi}/${totali}) su soglia ${soglia}% (${analytical.fasciaLabel})`;
  } else if (analytical.sogliaPrevalenzaSuperata) {
    giudizio =
      normTable === 'CRITICI_PARTO_ACQUA'
        ? `NON CONFORME (< LoD): ${positivi} campione/i rilevati su ${totali} (${perc}%)`
        : `${analytical.valutazioneProvvisoria ? 'PROVVISORIA — ' : ''}AZIONE / CRITICITÀ (${analytical.fasciaLabel}): ${positivi}/${totali} positivi (${perc}%)`;
  } else if (positivi > 0) {
    giudizio = `${analytical.valutazioneProvvisoria ? 'PROVVISORIA — ' : ''}MONITORAGGIO (${analytical.fasciaLabel}): ${positivi}/${totali} (${perc}%) — ${analytical.esitoInterpretazione}`;
  } else if (
    analytical.severitaEsito === 'VALUTAZIONE_MANUALE' ||
    analytical.valutazioneProvvisoria ||
    analytical.richiedeValutazioneManuale
  ) {
    giudizio = `VALUTAZIONE PROVVISORIA / MANUALE (${analytical.fasciaLabel}): 0 positivi su ${totali} campioni validi${esclusi > 0 ? ` (${esclusi} esclusi)` : ''} — dati mancanti o non verificati`;
  } else if (analytical.severitaEsito === 'ATTENZIONE') {
    giudizio = `ATTENZIONE (${analytical.fasciaLabel}): 0 positivi su ${totali} campioni validi in presenza di casi segnalati`;
  } else {
    giudizio = `CONFORME (${analytical.fasciaLabel}): 0 positivi su ${totali} campioni validi`;
  }

  const azioniRichieste =
    analytical.azioniControllo.length > 0
      ? analytical.azioniControllo
      : analytical.raccomandazioniTecniche;

  return {
    totaleCampioni: totali,
    numeroCampioniEsclusi: esclusi,
    positiviConta: positivi,
    percentualePositivi: perc,
    sogliaAttivazione: soglia,
    sogliaSuperata: analytical.sogliaPrevalenzaSuperata,
    tabellaApplicata: normTable,
    giudizioPrevalenza: giudizio,
    azioniRichieste,
    richiedeValutazioneManuale: analytical.richiedeValutazioneManuale,
    valutazioneProvvisoria: analytical.valutazioneProvvisoria,
    datiMancanti: analytical.datiMancanti,
    avvisiSogliaInterna,
    analyticalEvaluation: analytical
  };
}

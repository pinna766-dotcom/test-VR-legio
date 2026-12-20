import { reportActionFindingText, reportCorrectiveActions } from './vracu-report-actions';
import { includesReportSection } from './vracu-report-sections';
import { ISTISAN_AUTO_CRITERIA } from './vracu.istisan-auto';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import {
  calculateIstisanRisk,
  calculateLeadAssessment,
  calculatePlantRisk,
  calculateSamplingPointsPlan,
  evaluateAnalyticalResultsForSurvey,
  evaluateSampleConformity,
  evaluateStructurePriorityClassification,
  evaluateTmvMaintenance,
  getDefaultLegionellaLimit,
  formatControlEffectivenessLabel,
  formatFourStateLabel,
  formatImprovementStatusLabel,
  formatLeadPipeLabel,
  getIstisanLevelDisplayLabel,
  INCOMPLETE_EVALUATION_MESSAGE,
  isUnverifiedState,
  normalizeLeadPipeState,
  recalculateThreeStageNode,
  validateSurveyState
} from './vracu.logic';
import { IstisanRiskLevel, PlantPresenceFourState, RiskEvaluation, VracuChecklistData } from './vracu.types';
import { reportRevisionLabel, samplingPointCode, type SurveyIssueMetadata } from './vracu-workflow';
import { isDocumentedLeadSample, isDocumentedLegionellaSample, isReportDate } from './vracu-report-samples';
import { resolveReportText, WORD_DEFAULT_TEXTS } from './vracu.report-text';

export interface WordMetadataRow {
  label: string;
  value: string;
}

export interface WordDocExaminedRow {
  documento: string;
  dataRevisione: string;
  esitoRiferimento: string;
}

export interface WordRoleRow {
  funzione: string;
  responsabile: string;
  compito: string;
  recapito: string;
}

export interface WordSystemParagraph {
  code: string;
  title: string;
  intro: string;
  content: string;
  status: 'presente' | 'assente' | 'da_verificare';
}

export interface WordInstrumentalRow {
  idPunto: string;
  sistemaUbicazione: string;
  parametro: string;
  valoreUnita: string;
  dataOra: string;
  strumentoNote: string;
}

export interface WordCriticalityRow {
  id: string;
  evidenza: string;
  fonte: string;
  rilevanza: string;
  approfondimento: string;
}

export interface WordRiskMatrixRow {
  sistemaId: string;
  sistemaComponente: string;
  pericolo: string;
  eventoPericoloso: string;
  evidenza: string;
  pIniziale: string;
  gIniziale: string;
  rIniziale: string;
  misureControllo: string;
  validazione: string;
  pRivalutata: string;
  gRivalutata: string;
  rRivalutato: string;
  azioniMiglioramento: string;
  responsabile: string;
  scadenza: string;
  rischioAtteso: string;
  statoCompletezza: string;
}

export interface WordSamplingPlanRow {
  idCampione: string;
  puntoSistema: string;
  dataModalita: string;
  analisiRichiesta: string;
  laboratorio: string;
  note: string;
}

export interface WordSamplingResultRow {
  idCampione: string;
  parametroMetodo: string;
  risultatoUnita: string;
  dataRapporto: string;
  rapportoProva: string;
}

export interface WordPreventionMeasure {
  code: string;
  title: string;
  intro: string;
  description: string;
  applicabileText: string;
}

export interface WordCorrectiveActionRow {
  id: string;
  azioneMotivazione: string;
  priorita: string;
  responsabile: string;
  scadenza: string;
  evidenzaChiusura: string;
}

export interface WordMaintenanceRow {
  attivitaParametro: string;
  puntoSistema: string;
  frequenzaCriterio: string;
  responsabile: string;
  registrazione: string;
}

export interface WordAnnexRow {
  lettera: string;
  allegato: string;
  riferimentoData: string;
  stato: string;
}

export interface WordReportModel {
  codiceRevisione: string;
  footerText: string;
  cover: {
    eyebrow: string;
    title: string;
    subtitle: string;
    tagline: string;
    naturaDocumento: string;
  };
  indice: {
    notaMetodologica: string;
  };
  metadataRows: WordMetadataRow[];
  cap1: {
    premessa: string;
    scopo: string;
    campoApplicazione: string;
    obiettivi: string;
    destinatariResponsabilita: string;
    distinzioneDvr: string;
  };
  cap2: {
    intro: string;
    riferimentiNazionali: string;
    lineeGuidaTecniche: string;
    normeTecnicheApplicabili: string;
    documentazioneEsaminata: WordDocExaminedRow[];
    applicabilita: string;
  };
  cap3: {
    datiIdentificativi: WordMetadataRow[];
    attivitaEdificio: string;
    utentiVulnerabilita: string;
    modalitaUtilizzo: string;
    organizzazioneResponsabilita: WordRoleRow[];
  };
  cap4: {
    intro: string;
    regolaSistemiAssentiNote: string;
    sistemi: WordSystemParagraph[];
  };
  cap5: {
    dataModalita: WordMetadataRow[];
    documentazioneAcquisita: string;
    verificheVisiveImpiantistiche: string;
    rilieviStrumentali: WordInstrumentalRow[];
    rilieviStrumentaliVuoto: string;
    condizioniEsercizio: string;
    evidenzeFotografiche: string;
    criticitaRiscontrate: WordCriticalityRow[];
    criticitaVuoto: string;
  };
  cap6: {
    inquadramentoPericolo: string;
    sistemiPuntiRischio: string;
    fattoriRischioAllegato12: {
      impianto: string;
      si: number;
      no: number;
      na: number;
      nonVerificato: number;
      completamentoPercentuale: number;
      codiciNo: string;
      livelloProvvisorio: string;
      livelloDefinitivoImpossibile: boolean;
      motivoImpossibilita: string;
      esito: string;
    }[];
    misurePreventiveEsistenti: string;
    metodoRisultatoIntro: string;
    istisanSummary: {
      probabilita: number | null;
      gravita: number | null;
      punteggio: number | null;
      livello: IstisanRiskLevel;
      livelloLabel: string;
      giudizioSintetico: string;
      isIncompleta: boolean;
      motiviIncompletezza: string[];
      worstEventSummary: string;
      notaMetodologicaIstisan: string;
    };
    tabellaValutazione: WordRiskMatrixRow[];
    criticitaPriorita: string;
    rischioResiduo: string;
    supportoTecnicoNote: string;
  };
  cap7: {
    finalita: string;
    dimensionamentoCampionamento: string;
    pianoCampionamento: WordSamplingPlanRow[];
    pianoCampionamentoVuoto: string;
    metodoAnalitico: string;
    risultati: WordSamplingResultRow[];
    risultatiVuoto: string;
    refertiAttesiEntro: string;
    rapportiProvaAllegati: string;
    interpretazioneEsito: string;
    assenzaDatiAnalitici: boolean;
    assenzaDatiAnaliticiNote: string;
  };
  cap8: {
    intro: string;
    misure: WordPreventionMeasure[];
  };
  cap9: {
    misureCorrettive: WordCorrectiveActionRow[];
    nessunaAzioneCorrettivaNote: string;
    manutenzioneFrequenze: WordMaintenanceRow[];
    gestioneAnomalie: string;
    responsabilita: string;
    registrazioniConservazione: string;
  };
  cap10: {
    sintesiEvidenze: string;
    esitoValutazione: string;
    criticitaInterventiPrioritari: string;
    aggiornamentoValutazione: string;
    approvazione: {
      tecnicoNominativo: string;
      tecnicoData: string;
      tecnicoFirmaDataUrl: string;
      responsabileNominativo: string;
      responsabileData: string;
      responsabileFirmaDataUrl: string;
    };
  };
  cap11: {
    intro: string;
    allegati: WordAnnexRow[];
    riferimentiConsultati: string;
  };
}

function formatMaterials(m: {
  acciaioZincato: boolean;
  rame: boolean;
  multistrato: boolean;
  pePpr: boolean;
  altro: boolean;
  altroSpecificare: string;
}): string {
  const list: string[] = [];
  if (m.acciaioZincato) list.push('Acciaio zincato');
  if (m.rame) list.push('Rame');
  if (m.multistrato) list.push('Multistrato');
  if (m.pePpr) list.push('PE/PP-R');
  if (m.altro) list.push(m.altroSpecificare ? m.altroSpecificare : 'Altro materiale');
  return list.length > 0 ? list.join(', ') : 'Materiale non specificato / misto';
}

function formatTriLabel(val?: string, naMotivo?: string): string {
  return formatFourStateLabel(val, naMotivo);
}

export function buildWordReportModel(data: VracuChecklistData, thresholds = DEFAULT_ALERT_THRESHOLDS, issue?: SurveyIssueMetadata): WordReportModel {
  const gen = data.general;
  const gidi = gen.gidi;
  const struct = data.structure;
  const cw = data.coldWater;
  const hw = data.hotWater;
  const ct = data.coolingTowers;
  const uta = data.aeraulic;
  const other = data.otherPlantsPresence;
  const na = data.naMotivi || {};

  const riskAf = calculatePlantRisk('FR_AF', data.frAnswers, true);
  const riskAc = calculatePlantRisk('FR_AC', data.frAnswers, true);
  const riskTc = calculatePlantRisk('FR_TC', data.frAnswers, ct.presente);
  const riskIa = calculatePlantRisk('FR_IA', data.frAnswers, uta.presente);
  const otherStates = [other.riuniti, other.piscine, other.vasche, other.irrigazione, other.fontane];
  const otherPresence: PlantPresenceFourState = otherStates.includes('presente')
    ? 'presente'
    : otherStates.some((s) => !s || s === 'non_verificato')
    ? 'non_verificato'
    : otherStates.includes('na')
    ? 'na'
    : 'assente';
  const riskAltri = calculatePlantRisk('FR_ALTRI', data.frAnswers, otherPresence);

  const istisan = calculateIstisanRisk(data, thresholds);
  const analyticalMulti = evaluateAnalyticalResultsForSurvey(data, thresholds);
  const priorityInfo = evaluateStructurePriorityClassification(data);
  const leadAssessment = calculateLeadAssessment(data.leadRows || [], {
    referenceDate: data.general?.dataSopralluogo
  });
  const diagnostics = validateSurveyState(data, thresholds);

  const dateRef = gen.dataSopralluogo || new Date().toISOString().slice(0, 10);
  const sourceRef = gen.referente || gen.committente || 'Referente in sito';
  const codiceRevisione = reportRevisionLabel(data, issue);

  const absentRuleText = (systemName: string) =>
    `Non applicabile – il sistema (${systemName}) non è presente nella struttura, secondo le informazioni verificate in data ${dateRef} da ${sourceRef}.`;
  const unverifiedText = 'Dato non disponibile / da verificare in successivo approfondimento tecnico.';

  // Cover Metadata
  const metadataRows: WordMetadataRow[] = [
    { label: 'Struttura', value: gen.denominazione || '[DA COMPILARE · denominazione struttura]' },
    { label: 'Sede oggetto della valutazione', value: gen.indirizzoCompleto || '[DA COMPILARE · indirizzo completo]' },
    { label: 'Committente / gestore', value: gen.committente || '[DA COMPILARE · ragione sociale]' },
    { label: 'Tecnico incaricato', value: gen.tecnico || '[DA COMPILARE · nominativo tecnico]' },
    { label: 'Data sopralluogo / redazione', value: gen.dataSopralluogo || '[DA COMPILARE · data]' },
    { label: 'Codice e revisione', value: 'VRACU' }
  ];

  // Chapter 1
  const circuitLabel =
    gen.circuitoValutazione === 'acquedotto'
      ? 'rete da acquedotto pubblico'
      : gen.circuitoValutazione === 'pozzo'
      ? 'approvvigionamento autonomo da pozzo'
      : gen.circuitoValutazione === 'misto'
      ? 'approvvigionamento misto (acquedotto + pozzo)'
      : 'circuito idrico principale';

  const activeSystemsList: string[] = [
    'Impianto Acqua Fredda Sanitaria (AFS)',
    'Impianto Acqua Calda Sanitaria (ACS)'
  ];
  if (!data.ricircoloNonPresente) activeSystemsList.push('Rete di ricircolo ACS');
  if (ct.presente === 'SI') activeSystemsList.push(`Torri evaporative / condensatori (n. ${ct.numeroTorri || '1'})`);
  if (uta.presente === 'SI') activeSystemsList.push(`Impianti aeraulici / UTA (n. ${uta.numeroUta || '1'})`);
  if (other.riuniti === 'presente') activeSystemsList.push('Riuniti odontoiatrici');
  if (other.piscine === 'presente') activeSystemsList.push('Piscine');
  if (other.vasche === 'presente') activeSystemsList.push('Vasche idromassaggio');
  if (other.irrigazione === 'presente') activeSystemsList.push('Impianto di irrigazione');
  if (other.fontane === 'presente') activeSystemsList.push('Fontane ornamentali');

  const campoApplicazione = [
    `La valutazione riguarda ${gen.denominazione ? `«${gen.denominazione}»` : 'la struttura in esame'}${gen.indirizzoCompleto ? ` (${gen.indirizzoCompleto})` : ''}.`,
    `L’acqua è fornita tramite ${circuitLabel}${gen.circuitoSpecificare ? ` (${gen.circuitoSpecificare})` : ''}.`,
    ['Impianti compresi nel perimetro del sopralluogo', ...activeSystemsList].join('\n'),
    struct.confineFisicoRete ? `Confini fisici della rete verificati: ${struct.confineFisicoRete}.` : '',
    struct.localiPrioritari === 'SI' && struct.localiPrioritariQuali
      ? `Locali/reparti prioritari (All. VIII D.Lgs. 18/2023): ${struct.localiPrioritariQuali}.`
      : '',
    gen.altriCircuiti ? `Altri circuiti presenti nel complesso: ${gen.altriCircuiti}.` : ''
  ]
    .filter(Boolean)
    .join('\n\n');

  const ruoloGidiMap: Record<string, string> = {
    amministratore: 'Amministratore',
    legale_rappresentante: 'Legale Rappresentante',
    datore_lavoro: 'Datore di Lavoro',
    delegato: 'Delegato tecnico / gestore',
    altro: gidi.ruoloNominaAltro || 'Altro ruolo formalizzato'
  };

  const destinatariResponsabilita = [
    `Committente / Gestore: ${gen.committente || 'Non indicato'}.`,
    `Referente di struttura in sito: ${gen.referente || 'Non indicato'}.`,
    `Gestore della Distribuzione Idrica Interna (GIDI, ai sensi del D.Lgs. 18/2023 e D.Lgs. 102/2025): ${gidi.denominazioneReferente || 'Non formalizzato'} (${ruoloGidiMap[gidi.ruoloNomina] || 'Ruolo da formalizzare'}).`,
    gidi.attoNomina ? `Riferimento della nomina GIDI ${gidi.attoNomina}` : '',
    gidi.recapito ? `Recapito telefonico del GIDI ${gidi.recapito}` : '',
    gidi.emailPec ? `PEC del GIDI ${gidi.emailPec}` : '',
    `Redazione tecnica e rilievo: ${gen.tecnico || 'Tecnico incaricato'}.`
  ]
    .filter(Boolean)
    .join('\n');

  // Chapter 2
  const refTableDef = VRACU_SCHEMA.referenceTables.find((t) => t.id === struct.tabellaRiferimento);

  const normeTecnicheApplicabili = [
    `Classificazione edificio (${priorityInfo.riferimentoNormativo}): ${priorityInfo.classeLabel}.\nTipologia: ${priorityInfo.tipologiaStrutturaLabel}.`,
    priorityInfo.obblighiApplicabili.length > 0
      ? ['Obblighi applicabili', ...priorityInfo.obblighiApplicabili].join('\n')
      : '',
    priorityInfo.raccomandazioni.length > 0
      ? ['Raccomandazioni tecniche', ...priorityInfo.raccomandazioni].join('\n')
      : '',
    priorityInfo.condizioniParticolari.length > 0
      ? ['Condizioni particolari', ...priorityInfo.condizioniParticolari].join('\n')
      : '',
    priorityInfo.motivazioneRegistrata
      ? `Motivazione registrata (${priorityInfo.confermataDaTecnico ? 'verificata e confermata dal tecnico' : 'in attesa di conferma tecnica'}): ${priorityInfo.motivazioneRegistrata}`
      : '',
    priorityInfo.notaDistinzioneRischio,
    refTableDef ? `Soglie microbiologiche di riferimento: ${refTableDef.title} (${refTableDef.description}).` : '',
    `ReMaF (D.M. 174/2004): conformità dichiarata ${formatFourStateLabel(struct.remfa?.conformitaDm174, na['conformitaDm174'])}.\nBiocidi autorizzati Reg. (UE) 528/2012: ${struct.remfa?.tipoBiocida || 'non specificato / da verificare'}.`,
    `Disconnessione idraulica (D.M. 25/2012, UNI EN 1717, UNI EN 12729): verifica punto di consegna A11 = ${formatTriLabel(data.sez7Answers['A11']?.risposta)}.`
  ]
    .filter(Boolean)
    .join('\n\n');

  const docs = gen.documentazioneConsegnata;
  const documentazioneEsaminata: WordDocExaminedRow[] = [
    {
      documento: 'Schemi idraulici aggiornati della rete interna',
      dataRevisione: docs.schemiIdraulici ? `Verificato al ${dateRef}` : 'Mancante / non consegnato',
      esitoRiferimento: `${docs.schemiIdraulici ? 'Consegnato' : 'Non disponibile'} · Rilievo Sez. 7 A2: ${formatTriLabel(data.sez7Answers['A2']?.risposta)}`
    },
    {
      documento: 'Planimetrie generali e dislocazione impianti',
      dataRevisione: docs.planimetrie ? `Verificato al ${dateRef}` : 'Mancante / non consegnato',
      esitoRiferimento: docs.planimetrie ? 'Acquisito in sede di sopralluogo' : 'Richiesta integrazione al Gestore'
    },
    {
      documento: 'Registri d’igiene, spurghi e manutenzione impianti',
      dataRevisione: docs.registriManutenzione ? `Verificato al ${dateRef}` : 'Non consegnato',
      esitoRiferimento: `Registro igiene Sez. 2: ${formatFourStateLabel(struct.registroIgiene, na['registroIgiene'])} · Rilievo F2: ${formatTriLabel(data.sez7Answers['F2']?.risposta)}`
    },
    {
      documento: 'Rapporti di prova analitici precedenti (Legionella / potabilità)',
      dataRevisione: docs.rapportiProvaPrecedenti
        ? `Archivio 5 anni ReMaF: ${formatFourStateLabel(struct.remfa?.archiviazione5Anni, na['archiviazione5Anni'])}`
        : 'Non consegnati',
      esitoRiferimento: `Campionamenti pregressi: ${formatFourStateLabel(struct.campionamentiEffettuati, na['campionamentiEffettuati'])} · Rilievo F3: ${formatTriLabel(data.sez7Answers['F3']?.risposta)}`
    },
    {
      documento: 'Precedente valutazione del rischio Legionella / DVR',
      dataRevisione: struct.dataUltimoDVRL || (docs.precedenteDVR ? 'Consegnato (data non indicata)' : 'Assente / non consegnato'),
      esitoRiferimento: `Valutazione pregressa: ${formatFourStateLabel(struct.valutazioneEffettuata, na['valutazioneEffettuata'])} · Piano gestione: ${formatFourStateLabel(struct.pianoGestione, na['pianoGestione'])}`
    },
    {
      documento: 'Manuali d’uso e manutenzione apparecchiature / schede sicurezza biocidi',
      dataRevisione: docs.manualiUsoManutenzione ? `Verificato al ${dateRef}` : 'Non consegnati',
      esitoRiferimento: `SDS biocidi disponibili: ${formatFourStateLabel(struct.schedaSicurezzaDisponibile, na['schedaSicurezzaDisponibile'])}`
    }
  ];

  // Chapter 3
  const datiIdentificativi: WordMetadataRow[] = [
    { label: 'Denominazione / ragione sociale', value: gen.denominazione || 'Non specificata' },
    { label: 'Indirizzo e sede', value: gen.indirizzoCompleto || 'Non specificato' },
    {
      label: 'Tipologia attività & Classe Allegato VIII',
      value: `${priorityInfo.tipologiaStrutturaLabel} · ${priorityInfo.classeLabel} (${priorityInfo.confermataDaTecnico ? 'confermata' : 'da confermare'})`
    },
    { label: 'Proprietà / gestione (Committente)', value: gen.committente || 'Non specificata' },
    { label: 'Referente della struttura', value: gen.referente || 'Non specificato' }
  ];

  const cwLeadNorm = normalizeLeadPipeState(cw.presenzaTubazioniPiombo);
  const hwLeadNorm = normalizeLeadPipeState(hw.presenzaTubazioniPiombo);
  const cwLeadSentence =
    cwLeadNorm === 'accertata'
      ? `ATTENZIONE: accertata presenza di tubazioni in piombo su rete AFS (${cw.descrizionePiombo || 'dettagliare tratti interessati'}).`
      : cwLeadNorm === 'sospetta'
      ? `Sospetta presenza di tubazioni in piombo su rete AFS (${cw.descrizionePiombo || 'da verificare con campionamento primo getto'}).`
      : cwLeadNorm === 'esclusa'
      ? 'Esclusa presenza di tubazioni in piombo su rete AFS sulla base dei dati verificati.'
      : cwLeadNorm === 'NA'
      ? `Presenza di tubazioni in piombo su rete AFS: ${formatLeadPipeLabel('NA', na['cw_piombo'])}.`
      : 'Presenza di tubazioni o raccordi in piombo su rete AFS: non ancora verificata in sopralluogo.';

  const hwLeadSentence =
    hwLeadNorm === 'accertata'
      ? `ATTENZIONE: accertata presenza di tubazioni in piombo su rete ACS (${hw.descrizionePiombo || 'dettagliare tratti interessati'}).`
      : hwLeadNorm === 'sospetta'
      ? `Sospetta presenza di tubazioni in piombo su rete ACS (${hw.descrizionePiombo || 'da verificare con campionamento primo getto'}).`
      : hwLeadNorm === 'esclusa'
      ? 'Esclusa presenza di tubazioni in piombo su rete ACS.'
      : hwLeadNorm === 'NA'
      ? `Presenza di tubazioni in piombo su rete ACS: ${formatLeadPipeLabel('NA', na['hw_piombo'])}.`
      : 'Presenza di tubazioni in piombo su rete ACS: non ancora verificata.';

  const localiSanitariSentence =
    struct.localiSanitariInImmobile === 'SI'
      ? `Presenza di locali ad uso sanitario all’interno dell’immobile: ${struct.localiSanitariQuali || 'sì'} (confine rete: ${struct.confineFisicoRete || 'non indicato'}).`
      : struct.localiSanitariInImmobile === 'NO'
      ? 'Assenza verificata di reparti/locali sanitari autonomi all’interno dell’immobile.'
      : struct.localiSanitariInImmobile === 'NA'
      ? `Locali sanitari interni all’immobile: ${formatFourStateLabel('NA', na['localiSanitariInImmobile'])}.`
      : 'Presenza di locali sanitari interni all’immobile: informazione non ancora verificata.';

  const attivitaEdificio = [
    `Struttura classificata come "${priorityInfo.tipologiaStrutturaLabel}" (${priorityInfo.classeLabel}, riferimento ${priorityInfo.riferimentoNormativo}).`,
    `Epoca prevalente di costruzione / rifacimento dell’impianto idrico: ${!isUnverifiedState(cw.epocaCostruzioneEdificio) ? cw.epocaCostruzioneEdificio : 'non ancora verificata'}.`,
    cwLeadSentence,
    hwLeadSentence,
    localiSanitariSentence,
    `Coerenza affollamento/destinazione d’uso (F9): ${formatTriLabel(data.sez7Answers['F9']?.risposta)}.`
  ].join('\n');

  const utentiVulnerabilita = [
    struct.utenzaFragile === 'SI'
      ? `Presenza di utenza fragile o a rischio aumentato: ${struct.utenzaFragileQuale || 'sì, pazienti/ospiti vulnerabili'}.`
      : struct.utenzaFragile === 'NO'
      ? 'Utenza ordinaria verificata senza particolare vulnerabilità clinica.'
      : struct.utenzaFragile === 'NA'
      ? `Utenza fragile: ${formatFourStateLabel('NA', na['utenzaFragile'])}.`
      : 'Profilo di vulnerabilità dell’utenza: informazione non ancora verificata.',
    struct.repartiCriticiPartoAcqua === 'SI'
      ? 'Presenza di reparti critici, immunodepressi o parto in acqua (applicato limite rigoroso < 100 UFC/L).'
      : struct.repartiCriticiPartoAcqua === 'NO'
      ? 'Assenza verificata di reparti critici ad alta vulnerabilità o parto in acqua.'
      : struct.repartiCriticiPartoAcqua === 'NA'
      ? `Reparti critici / parto in acqua: ${formatFourStateLabel('NA', na['repartiCriticiPartoAcqua'])}.`
      : 'Presenza di reparti critici o vasche parto in acqua: non ancora verificata.',
    struct.localiPrioritari === 'SI'
      ? `Aree prioritarie ai sensi del D.Lgs. 18/2023 Allegato VIII: ${struct.localiPrioritariQuali || 'presenti'}.`
      : struct.localiPrioritari === 'NO'
      ? 'Assenza verificata di locali prioritari specifici.'
      : struct.localiPrioritari === 'NA'
      ? `Locali prioritari: ${formatFourStateLabel('NA', na['localiPrioritari'])}.`
      : 'Presenza di locali prioritari (All. VIII D.Lgs. 18/2023): non ancora verificata.'
  ].join('\n');

  const condList: string[] = [];
  if (gen.condizioni.impiantoEsercizio) condList.push('impianti in normale esercizio');
  if (gen.condizioni.impiantoFermo) condList.push('impianti fermi al sopralluogo');
  if (gen.condizioni.strutturaOccupata) condList.push('struttura regolarmente occupata');
  if (gen.condizioni.strutturaChiusa) condList.push('struttura chiusa / non occupata');

  const periodoUtilizzoDesc =
    struct.periodoEsercizio === 'stagionale'
      ? `Esercizio stagionale attivo dal ${struct.stagionaleDa || 'n.d.'} al ${struct.stagionaleA || 'n.d.'}.`
      : struct.periodoEsercizio === 'annuale'
      ? 'Esercizio continuativo su base annuale.'
      : struct.periodoEsercizio === 'NA'
      ? `Periodo di esercizio: ${formatFourStateLabel('NA', na['periodoEsercizio'])}.`
      : 'Periodo di esercizio della struttura: non ancora verificato.';

  const modalitaUtilizzo = [
    periodoUtilizzoDesc,
    condList.length > 0 ? ['Stato operativo rilevato durante il sopralluogo', ...condList].join('\n') : '',
    `Procedure note per periodi di inutilizzo/chiusura (F10): ${formatTriLabel(data.sez7Answers['F10']?.risposta)}.`
  ]
    .filter(Boolean)
    .join('\n\n');

  const organizzazioneResponsabilita: WordRoleRow[] = [
    {
      funzione: 'Gestione della struttura (Committente)',
      responsabile: gen.committente || 'Da definire',
      compito: 'Approvazione Piano, risorse, DVR D.Lgs. 81/2008',
      recapito: gen.referente || '—'
    },
    {
      funzione: 'Gestore Distribuzione Idrica Interna (GIDI)',
      responsabile: gidi.denominazioneReferente || 'Non designato',
      compito: `${ruoloGidiMap[gidi.ruoloNomina] || 'Obblighi D.Lgs. 18/2023'}${gidi.attoNomina ? ` (${gidi.attoNomina})` : ''}`,
      recapito: [gidi.recapito, gidi.emailPec].filter(Boolean).join(' · ') || '—'
    },
    {
      funzione: 'Referente piano Legionella / Impianti',
      responsabile: gen.referente || 'Non indicato',
      compito: 'Coordinamento verifiche, flussaggi e registrazioni',
      recapito: gidi.recapito || 'In sede'
    }
  ];

  // Chapter 4
  const generatoriDesc = hw.compartiGeneratori?.length
    ? hw.compartiGeneratori.map((g) => `${g.compartoEdificio || 'Comparto'}: ${g.generatore || 'generatore n.d.'} (utenze: ${g.utenzeServite || 'n.d.'}).`)
    : ['Nessun generatore singolo censito in dettaglio.'];

  const otherActiveNames: string[] = [];
  if (other.riuniti === 'presente') otherActiveNames.push('Riuniti odontoiatrici');
  if (other.piscine === 'presente') otherActiveNames.push('Piscine');
  if (other.vasche === 'presente') otherActiveNames.push('Vasche idromassaggio');
  if (other.irrigazione === 'presente') otherActiveNames.push('Impianto di irrigazione');
  if (other.fontane === 'presente') otherActiveNames.push('Fontane interne/esterne');

  const disinfezionePoints =
    struct.sistemaDisinfezione === 'SI'
      ? [
          'Sistema di disinfezione in continuo dell’acqua potabile: presente.',
          `Dosaggio del disinfettante: ${formatFourStateLabel(struct.dosaggioDisinfezione)}.`,
          `Controllo automatico: ${formatFourStateLabel(struct.controlloAutomaticoDisinfezione)}.`
        ]
      : [`Sistema di disinfezione in continuo dell’acqua potabile: ${struct.sistemaDisinfezione === 'NO' ? 'Assente (verificato)' : formatFourStateLabel(struct.sistemaDisinfezione, na['sistemaDisinfezione'])}.`];

  const cwSerbatoiPoints =
    cw.serbatoiRaccolta === 'NO'
      ? ['Serbatoi di accumulo AFS: assenti (distribuzione diretta da rete).']
      : cw.serbatoiRaccolta === 'NA'
      ? [`Serbatoi di accumulo AFS: ${formatFourStateLabel('NA', na['cw_serbatoiRaccolta'])}.`]
      : isUnverifiedState(cw.serbatoiRaccolta)
      ? [`Serbatoi di accumulo AFS: ${unverifiedText}`]
      : [
          `Serbatoi di accumulo AFS: ${cw.serbatoiRaccolta} (n. ${cw.numeroSerbatoi || '—'}, capacità totale ${cw.capacitaTotale || 'n.d.'} L).`,
          `Collegamento idraulico dei serbatoi: ${formatFourStateLabel(cw.collegamentoIdraulico)}.`,
          `Coibentazione/isolamento dei serbatoi: ${formatFourStateLabel(cw.prefabbricatiIsolati)}.`,
          `Pulizia annuale dei serbatoi: ${formatFourStateLabel(cw.puliziaAnnuale)}.`
        ];

  const hwTerminaliPriviText =
    hw.terminaliPriviACS === 'presenti'
      ? `Presenti (${hw.terminaliPriviQualiQuanti || 'da censire'})`
      : hw.terminaliPriviACS === 'nessuno'
      ? 'Nessuno (assenza verificata)'
      : formatFourStateLabel(hw.terminaliPriviACS);

  const hwBollitoriPoints =
    hw.bollitoriAccumuloPresenti === 'SI'
      ? [
          `Accumuli/bollitori ACS: presenti (n. ${hw.numeroBollitori || '—'}, capacità totale ${hw.capacitaTotale || 'n.d.'} L).`,
          `Isolamento dei bollitori: ${formatFourStateLabel(hw.bollitoriIsolati)}.`,
          `Collegamento dei bollitori: ${!isUnverifiedState(hw.collegamentoBollitori) ? hw.collegamentoBollitori : 'non verificato'}.`,
          `Disinfezione semestrale dei bollitori: ${formatFourStateLabel(hw.disinfezioneSemestraleBollitori)}.`
        ]
      : hw.bollitoriAccumuloPresenti === 'NO'
      ? ['Accumuli/bollitori ACS: assenti (produzione istantanea / senza accumulo).']
      : hw.bollitoriAccumuloPresenti === 'NA'
      ? [`Accumuli/bollitori ACS: ${formatFourStateLabel('NA', na['hw_bollitoriAccumuloPresenti'])}.`]
      : [`Accumuli/bollitori ACS: ${unverifiedText}`];

  const hwRicircoloStatus: 'presente' | 'assente' | 'da_verificare' =
    data.ricircoloNonPresente || hw.reteRicircoloPresente === 'NO' || hw.reteRicircoloPresente === 'NA'
      ? 'assente'
      : isUnverifiedState(hw.reteRicircoloPresente)
      ? 'da_verificare'
      : 'presente';

  const trattiCriticiText = `Tratti critici / rami morti censiti (Sez. 8.5): ${data.ramiMortiRows.length}.`;
  const hwRicircoloPoints = data.ricircoloNonPresente
    ? [
        absentRuleText('Rete di ricircolo ACS'),
        `Rami morti o tratti a scarso utilizzo censiti in Sez. 8.5: ${data.ramiMortiRows.length} voci.`
      ]
    : hw.reteRicircoloPresente === 'NA'
    ? [`${formatFourStateLabel('NA', na['hw_reteRicircoloPresente'])}.`, trattiCriticiText]
    : [
        `Rete di ricircolo ACS: ${formatFourStateLabel(hw.reteRicircoloPresente)}.`,
        `In funzione al sopralluogo: ${formatFourStateLabel(hw.ricircoloInFunzione)}.`,
        `Pompa ricircolo: ${data.ricircoloFooter.pompaRicircolo || 'non verificata'}.`,
        `Valvole di bilanciamento: ${data.ricircoloFooter.valvoleBilanciamento || 'non verificate'}.`,
        `Portata complessiva: ${data.ricircoloFooter.portataComplessiva || 'n.d.'} l/min.`,
        `Colonne di ritorno misurate: ${data.ricircoloRows.length}.`,
        trattiCriticiText
      ];

  const sistemiCap4: WordSystemParagraph[] = [
    {
      code: '4.1',
      title: '4.1 Approvvigionamento idrico',
      intro: 'Fonte di approvvigionamento, punto di consegna, eventuali serbatoi, trattamenti, sistemi di pressurizzazione e documentazione disponibile.',
      content: [
        `Alimentazione idrica da ${cw.fonte || gen.circuitoValutazione || 'fonte non ancora verificata'}${gen.circuitoSpecificare ? ` (${gen.circuitoSpecificare})` : ''}.`,
        `Accessibilità punto di consegna (A1): ${formatTriLabel(data.sez7Answers['A1']?.risposta)}.`,
        `Disconnettore idraulico al punto di consegna (A11): ${formatTriLabel(data.sez7Answers['A11']?.risposta)}${data.sez7Answers['A11']?.rilievoStatoDiFatto ? ` (${data.sez7Answers['A11']?.rilievoStatoDiFatto})` : ''}.`,
        ...disinfezionePoints
      ].join('\n'),
      status: 'presente'
    },
    {
      code: '4.2',
      title: '4.2 Acqua fredda sanitaria (AFS)',
      intro: 'Configurazione della rete, serbatoi, materiali, coibentazione, temperature e punti significativi.',
      content: [
        `Rete AFS con condutture in ${formatMaterials(cw.materialeCondutture)}.`,
        ...cwSerbatoiPoints,
        `Assenza di tratti esterni, esposti o non coibentati (A4): ${formatTriLabel(data.sez7Answers['A4']?.risposta)}.`,
        `Separazione o coibentazione rispetto alle tubazioni calde (A5): ${formatTriLabel(data.sez7Answers['A5']?.risposta)}.`,
        `Modifiche negli ultimi 12 mesi: ${formatFourStateLabel(cw.modifiche12Mesi, na['cw_modifiche12Mesi'])}${cw.modificheDescrizione ? ` (${cw.modificheDescrizione})` : ''}.`
      ].join('\n'),
      status: 'presente'
    },
    {
      code: '4.3',
      title: '4.3 Acqua calda sanitaria (ACS)',
      intro: 'Schema funzionale, produzione, distribuzione, ricircolo, terminali e zone servite.',
      content: [
        data.descrizioneLiberaImpianto,
        `Rete di distribuzione ACS realizzata in ${formatMaterials(hw.materialeCondutture)}.`,
        `Terminali privi di erogazione ACS: ${hwTerminaliPriviText}.`,
        `Modifiche agli impianti ACS negli ultimi 12 mesi: ${formatFourStateLabel(hw.modifiche12Mesi, na['hw_modifiche12Mesi'])}${hw.modificheDescrizione ? ` (${hw.modificheDescrizione})` : ''}.`
      ].filter(Boolean).join('\n'),
      status: 'presente'
    },
    {
      code: '4.4',
      title: '4.4 Produzione e accumulo ACS',
      intro: 'Tipologia e identificativi dei generatori e accumuli; capacità, regolazioni, manutenzioni e accessibilità.',
      content: [
        `Modalità di produzione prevalente: ${!isUnverifiedState(hw.modalitaProduzione) ? hw.modalitaProduzione : 'non ancora verificata'}.`,
        ...generatoriDesc,
        ...hwBollitoriPoints,
        `Valvola di fondo accessibile (B2): ${formatTriLabel(data.sez7Answers['B2']?.risposta)}.`,
        `Presa temperatura sul fondo (B4): ${formatTriLabel(data.sez7Answers['B4']?.risposta)}.`
      ].join('\n'),
      status: 'presente'
    },
    {
      code: '4.5',
      title: '4.5 Distribuzione e ricircolo',
      intro: 'Collettori, circuiti, rami, bilanciamento, tratti inutilizzati e caratteristiche di ritorno.',
      content: hwRicircoloPoints.join('\n'),
      status: hwRicircoloStatus
    },
    {
      code: '4.6',
      title: '4.6 Terminali di erogazione',
      intro: 'Docce, rubinetti e altri punti d’uso; tipologia, ubicazione, frequenza d’uso e dispositivi rompigetto.',
      content: [
        `Pulizia rompigetto (Sez. 7, D1): ${formatTriLabel(data.sez7Answers['D1']?.risposta)}.`,
        `Docce/soffioni (D2): ${formatTriLabel(data.sez7Answers['D2']?.risposta)}.`,
        `Registro pulizia trimestrale (D3): ${formatTriLabel(data.sez7Answers['D3']?.risposta)}.`,
        `Terminali elettronici (D4): ${formatTriLabel(data.sez7Answers['D4']?.risposta)}.`,
        `Censimento utenze a scarso utilizzo (D5): ${formatTriLabel(data.sez7Answers['D5']?.risposta)}.`,
        `Misure di portata eseguite su ${data.portataRows.length} terminali campione.`
      ].join('\n'),
      status: 'presente'
    },
    {
      code: '4.7',
      title: '4.7 Raffreddamento e torri evaporative',
      intro: 'Torri, condensatori evaporativi, umidificatori o sistemi analoghi, solo se presenti; descrivere il circuito e i controlli.',
      content:
        ct.presente === 'SI'
          ? [
              `Sistema presente: n. ${ct.numeroTorri || '—'} torri evaporative / condensatori.`,
              `Esercizio: ${!isUnverifiedState(ct.esercizio) ? ct.esercizio : 'da verificare'}${ct.stagionaleDa ? ` (${ct.stagionaleDa}–${ct.stagionaleA})` : ''}.`,
              `Iscrizione catasto regionale: ${formatFourStateLabel(ct.catastoRegionale)}.`,
              `Trattamento biocida (FR.TC.1): ${formatTriLabel(data.frAnswers['FR.TC.1']?.risposta)}${data.frAnswers['FR.TC.1']?.subValue ? ` (${data.frAnswers['FR.TC.1']?.subValue})` : ''}.`,
              `Trattamento anti-corrosione (FR.TC.2): ${formatTriLabel(data.frAnswers['FR.TC.2']?.risposta)}.`,
              `Pulizia semestrale (FR.TC.3): ${formatTriLabel(data.frAnswers['FR.TC.3']?.risposta)}.`
            ].join('\n')
          : ct.presente === 'NO'
          ? absentRuleText('Torri evaporative e condensatori evaporativi')
          : ct.presente === 'NA'
          ? `Non applicabile (${na['ct_presente']?.trim() || 'dichiarato N.A.'}).`
          : unverifiedText,
      status: ct.presente === 'SI' ? 'presente' : ct.presente === 'NO' || ct.presente === 'NA' ? 'assente' : 'da_verificare'
    },
    {
      code: '4.8',
      title: '4.8 Altri impianti e apparecchiature',
      intro: 'Piscine e vasche, fontane, apparecchiature sanitarie o altri sistemi che possono generare aerosol, se pertinenti.',
      content:
        uta.presente === 'SI' || otherActiveNames.length > 0
          ? [
              ...(uta.presente === 'SI'
                ? [
                    `Impianti aeraulici / UTA: presenti n. ${uta.numeroUta || '—'} unità.`,
                    `Umidificazione ad acqua liquida: ${formatFourStateLabel(uta.umidificazioneAcquaLiquida)}.`,
                    `Stato dell’umidificazione: ${!isUnverifiedState(uta.statoUmidificazione) ? uta.statoUmidificazione : 'non verificato'}.`
                  ]
                : [uta.presente === 'NO'
                  ? 'Impianti aeraulici (UTA): assenti.'
                  : uta.presente === 'NA'
                  ? `Impianti aeraulici (UTA): ${formatFourStateLabel('NA', na['uta_presente'])}.`
                  : 'Impianti aeraulici (UTA): presenza non ancora verificata.']),
              ...(otherActiveNames.length > 0
                ? otherActiveNames.map((name) => `Impianto speciale presente: ${name}.`)
                : [otherStates.every((s) => s === 'assente' || s === 'na')
                  ? 'Nessun altro impianto speciale idrico (riuniti, piscine, idromassaggi, irrigazione, fontane) presente/applicabile.'
                  : 'Altri impianti speciali: alcuni elementi risultano ancora da verificare.'])
            ].join('\n')
          : (uta.presente === 'NO' || uta.presente === 'NA') && otherStates.every((s) => s === 'assente' || s === 'na')
          ? absentRuleText('UTA, piscine, vasche idromassaggio, riuniti, irrigazione o fontane')
          : [
              uta.presente === 'NO' ? 'UTA non presenti.' : uta.presente === 'NA' ? `UTA N.A. (${na['uta_presente'] || 'non applicabile'}).` : 'UTA da verificare.',
              `Altri impianti speciali non ancora completamente verificati: ${unverifiedText}`
            ].join('\n'),
      status:
        uta.presente === 'SI' || otherActiveNames.length > 0
          ? 'presente'
          : (uta.presente === 'NO' || uta.presente === 'NA') && otherStates.every((s) => s === 'assente' || s === 'na')
          ? 'assente'
          : 'da_verificare'
    }
  ];

  // Chapter 5
  const inaccessibilityNotes: string[] = [];
  for (const govCode of ['A9', 'B2', 'B4', 'B9']) {
    const ans = data.sez7Answers[govCode];
    if (ans?.risposta === 'NO') {
      inaccessibilityNotes.push(`${govCode} non accessibile/misurabile (${ans.rilievoStatoDiFatto || 'verifica impossibile'})`);
    }
  }
  const sez9Unreadable = VRACU_SCHEMA.section9.filter((c) => {
    const es = data.sez9Components[c.id]?.esito;
    return es === 'non_rilevabile' || es === 'non_verificato';
  });
  for (const c of sez9Unreadable) {
    inaccessibilityNotes.push(`${c.title} (${data.sez9Components[c.id]?.esito})`);
  }

  const cap5DataModalita: WordMetadataRow[] = [
    {
      label: 'Data e orario',
      value: `${gen.dataSopralluogo || '—'} · dalle ${gen.oraInizio || '—'} alle ${gen.oraFine || '—'}`
    },
    { label: 'Tecnico/i presenti', value: gen.tecnico || '—' },
    { label: 'Referenti accompagnatori', value: gen.referente || '—' },
    {
      label: 'Aree accessibili / non accessibili',
      value:
        inaccessibilityNotes.length > 0
          ? ['Accesso regolare salvo limitazioni:', ...inaccessibilityNotes].join('\n')
          : 'Tutte le aree impiantistiche previste dal perimetro sono risultate accessibili'
    },
    {
      label: 'Metodo e strumenti',
      value: 'Ispezione visiva diretta, verifica documentale e misure strumentali in sito (termometro, flussimetro, fotometro, manometro, kit durezza)'
    }
  ];

  const deliveredDocsList = [
    docs.schemiIdraulici ? 'Schemi idraulici' : null,
    docs.registriManutenzione ? 'Registri manutenzione' : null,
    docs.rapportiProvaPrecedenti ? 'Rapporti di prova precedenti' : null,
    docs.precedenteDVR ? 'Precedente DVR/DVRL' : null,
    docs.manualiUsoManutenzione ? 'Manuali uso/manutenzione' : null,
    docs.planimetrie ? 'Planimetrie' : null
  ].filter(Boolean) as string[];

  const missingDocsList = [
    !docs.schemiIdraulici ? 'Schemi idraulici' : null,
    !docs.registriManutenzione ? 'Registri manutenzione' : null,
    !docs.rapportiProvaPrecedenti ? 'Rapporti di prova precedenti' : null,
    !docs.precedenteDVR ? 'Precedente DVR/DVRL' : null,
    !docs.manualiUsoManutenzione ? 'Manuali uso/manutenzione' : null,
    !docs.planimetrie ? 'Planimetrie' : null
  ].filter(Boolean) as string[];

  const documentazioneAcquisita = [
    `Documentazione visionata e consegnata: ${deliveredDocsList.length > 0 ? deliveredDocsList.join(', ') : 'nessun documento consegnato in sito'}.`,
    `Documentazione mancante o da integrare: ${missingDocsList.length > 0 ? missingDocsList.join(', ') : 'nessuna'}.`
  ].join('\n');

  let s7Si = 0;
  let s7No = 0;
  let s7Na = 0;
  let s7Unverified = 0;
  const s7Highlights: string[] = [];
  for (const item of VRACU_SCHEMA.section7) {
    const st = data.sez7Answers[item.cod];
    if (st?.risposta === 'SI') s7Si++;
    else if (st?.risposta === 'NO') {
      s7No++;
      s7Highlights.push(`Evidenza rilevata [${item.cod}]: ${st.rilievoStatoDiFatto || item.domanda}`);
    } else if (st?.risposta === 'NA') s7Na++;
    else s7Unverified++;
  }

  const verificheVisiveImpiantistiche =
    s7Unverified === VRACU_SCHEMA.section7.length
      ? [
          `Le ${VRACU_SCHEMA.section7.length} voci di controllo ispettivo/documentale (Sez. 7) risultano tutte nello stato "Non verificato".`,
          'Nessuna anomalia può essere esclusa prima dell’accertamento in sito.'
        ].join('\n')
      : [
          `Voci di controllo ispettivo/documentale (Sez. 7): ${VRACU_SCHEMA.section7.length}.`,
          `Conformi (Sì): ${s7Si}.`,
          `Non conformità rilevate (No): ${s7No}.`,
          `Non applicabili (N.A.): ${s7Na}.`,
          `Non ancora verificate: ${s7Unverified}.`,
          ...(s7Highlights.length > 0
            ? s7Highlights.slice(0, 6)
            : [s7Unverified > 0
              ? 'Nessuna criticità annotata sulle voci finora verificate; completare le voci residue.'
              : 'Nessuna anomalia visiva significativa annotata.'])
        ].join('\n');

  const rilieviStrumentali: WordInstrumentalRow[] = [];
  for (const t of data.temperatureRows || []) {
    if (t.puntoControllo || t.tempAcs || t.tempAfs) {
      rilieviStrumentali.push({
        idPunto: t.puntoControllo || 'Punto T',
        sistemaUbicazione: 'Rete ACS / AFS',
        parametro: 'Temperatura erogazione / accumulo',
        valoreUnita: [t.tempAcs ? `ACS: ${t.tempAcs} °C` : null, t.tempAfs ? `AFS: ${t.tempAfs} °C` : null].filter(Boolean).join('\n') || '—',
        dataOra: `${dateRef} ${t.oraRilievo || ''}`.trim(),
        strumentoNote: [
          `Scorrimento: ${t.tempoScorrimento || 'n.d.'}`,
          `Esito ACS: ${t.tempAcs ? (t.acsConforme ? 'Conforme ≥50°C' : 'CRITICO <50°C') : '—'}`
        ].join('\n')
      });
    }
  }
  for (const r of data.ricircoloRows || []) {
    if (r.colonnaMontante || r.tempMandata || r.tempRitorno) {
      rilieviStrumentali.push({
        idPunto: r.colonnaMontante || 'Colonna ricircolo',
        sistemaUbicazione: 'Collettore ricircolo ACS',
        parametro: 'T mandata / T ritorno / ΔT',
        valoreUnita: [
          `Mandata: ${r.tempMandata || '—'} °C`,
          `Ritorno: ${r.tempRitorno || '—'} °C`,
          `ΔT: ${r.deltaMandataRitorno || '—'} °C`
        ].join('\n'),
        dataOra: dateRef,
        strumentoNote: `Esito: ${r.esito === 'CONFORME_GE_50' ? 'Conforme ≥50°C' : r.esito === 'CRITICO_LT_50' ? 'CRITICO <50°C' : r.esito || 'n.d.'}`
      });
    }
  }
  for (const f of data.portataRows || []) {
    if (f.terminale || f.portataSingola || f.portataContemporanea) {
      rilieviStrumentali.push({
        idPunto: f.terminale || 'Terminale',
        sistemaUbicazione: `Linea ${f.linea || 'ACS/AFS'}`,
        parametro: 'Portata erogazione',
        valoreUnita: [`Singola: ${f.portataSingola || '—'} l/min`, `Contemp.: ${f.portataContemporanea || '—'} l/min`].join('\n'),
        dataOra: dateRef,
        strumentoNote: `Esito: ${f.esito || 'da verificare'}`
      });
    }
  }
  for (const fl of data.filtriRows || []) {
    if (fl.componenteUbicazione || fl.deltaP || fl.durezzaValle) {
      rilieviStrumentali.push({
        idPunto: fl.componenteUbicazione || 'Trattamento acqua',
        sistemaUbicazione: fl.tipo || 'Filtro / Addolcitore',
        parametro: 'ΔP / Durezza residua',
        valoreUnita: [fl.deltaP ? `ΔP: ${fl.deltaP} bar` : null, fl.durezzaValle ? `Durezza: ${fl.durezzaValle} °f` : null].filter(Boolean).join('\n') || fl.statoElemento || '—',
        dataOra: dateRef,
        strumentoNote: [
          `Stato: ${fl.statoElemento || 'non verificato'}`,
          `Manut. doc.: ${formatFourStateLabel(fl.manutenzioneDocumentata)}`
        ].join('\n')
      });
    }
  }
  for (const d of data.disinfettanteRows || []) {
    if (d.puntoMisura || d.disinfettanteResiduo || d.ph) {
      rilieviStrumentali.push({
        idPunto: d.puntoMisura || 'Punto controllo',
        sistemaUbicazione: 'Parametri chimico-fisici',
        parametro: 'Disinfettante / pH / Conducibilità',
        valoreUnita: [
          `Residuo: ${d.disinfettanteResiduo || '—'} mg/L`,
          `pH: ${d.ph || '—'}`,
          `Cond.: ${d.conducibilita || '—'} µS/cm`
        ].join('\n'),
        dataOra: dateRef,
        strumentoNote: `Torbidità/aspetto: ${d.torbiditaAspetto || 'non rilevata'}`
      });
    }
  }
  for (const am of data.altreMisureRows || []) {
    if (am.valoreRilevato && am.valoreRilevato.trim()) {
      rilieviStrumentali.push({
        idPunto: am.puntoNote || 'Impianto',
        sistemaUbicazione: 'Altre grandezze',
        parametro: am.grandezza,
        valoreUnita: am.valoreRilevato,
        dataOra: dateRef,
        strumentoNote: am.puntoNote || 'Rilievo diretto'
      });
    }
  }

  const condizioniEsercizio = [
    condList.length > 0 ? `Stato impianto e struttura: ${condList.join(', ')}.` : 'Stato operativo ordinario non specificato.',
    gen.condizioni.temperaturaEsterna ? `Temperatura esterna rilevata al sopralluogo: ${gen.condizioni.temperaturaEsterna} °C.` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const photos = data.photos || [];
  const evidenzeFotografiche =
    photos.length > 0
      ? [
          `Evidenze fotografiche acquisite e allegate al fascicolo: ${photos.length}.`,
          ...photos.map((p, idx) => `Foto ${idx + 1} [${p.componentLabel || p.sectionRef}]${p.caption ? ` ${p.caption}` : ''}`)
        ].join('\n')
      : gen.fotoEseguita === 'SI'
      ? `Documentazione fotografica eseguita in sito (${gen.fotoScatti || '0'} scatti acquisiti).`
      : gen.fotoEseguita === 'NO'
      ? 'Documentazione fotografica non eseguita in sede di sopralluogo (dichiarato No).'
      : gen.fotoEseguita === 'NA'
      ? `Documentazione fotografica: ${formatFourStateLabel('NA', na['fotoEseguita'])}.`
      : 'Documentazione fotografica: stato non ancora verificato.';

  const criticitaRiscontrate: WordCriticalityRow[] = [];
  for (const plant of VRACU_SCHEMA.section5) {
    for (const f of plant.factors) {
      const ans = data.frAnswers[f.code];
      if (ans?.risposta === 'NO') {
        criticitaRiscontrate.push({
          id: f.code,
          evidenza: ans.note || f.label,
          fonte: `Fattore FR (${plant.shortTitle})`,
          rilevanza: 'Alta — concorre al punteggio Allegato 12',
          approfondimento: 'Definire misura correttiva in Cap. 8 e Cap. 9'
        });
      }
    }
  }
  for (const item of VRACU_SCHEMA.section7) {
    const ans = data.sez7Answers[item.cod];
    if (ans?.risposta === 'NO') {
      criticitaRiscontrate.push({
        id: `SEZ7-${item.cod}`,
        evidenza: ans.rilievoStatoDiFatto || item.domanda,
        fonte: `Rilievo ${item.metodo} (${item.cod})`,
        rilevanza: 'Media/Alta — non conformità ispettiva',
        approfondimento: 'Verifica tecnica e azione manutentiva'
      });
    }
  }
  for (const dl of data.ramiMortiRows || []) {
    if (dl.ubicazione || dl.condizione) {
      criticitaRiscontrate.push({
        id: 'SEZ8.5',
        evidenza: `${dl.ubicazione || 'Tratto non specificato'} (${dl.linea || 'ACS/AFS'}): ${dl.condizione}`,
        fonte: 'Censimento rami morti',
        rilevanza: dl.condizione === 'ramo_morto' ? 'Alta (stasi biologica)' : 'Media (flussaggio)',
        approfondimento: dl.intercettabileMonte === 'SI' ? 'Taglio fisico a filo colonna' : 'Verifica tracciato ed esclusione'
      });
    }
  }
  const tmvEval = evaluateTmvMaintenance(data, thresholds);
  if (tmvEval.presente === 'SI' && (tmvEval.noCount > 0 || tmvEval.criticalDevices > 0 || tmvEval.attentionDevices > 0)) {
    criticitaRiscontrate.push({
      id: 'SEZ8-TER-TMV',
      evidenza: tmvEval.correlationSummary,
      fonte: 'Check-list TMV e Miscelatori',
      rilevanza: tmvEval.rischioTmvLivello === 'ALTO' ? 'Alta (proliferazione / fail-safe)' : 'Media (manutenzione TMV)',
      approfondimento: tmvEval.recommendedActionIds.join(', ') || 'Taratura 38-43 °C, pulizia filtri e verifica ritegno'
    });
  }

  // Chapter 6
  const formatNoCodes = (r: RiskEvaluation) =>
    r.level === 'NON_PRESENTE'
      ? 'Non applicabile'
      : r.noCodes.length > 0
      ? r.noCodes.join(', ')
      : r.definitiveLevelImpossible
      ? 'Nessuno sulle voci verificate (incompleto)'
      : 'Nessuno';

  const buildAllegato12WordRow = (impianto: string, r: RiskEvaluation) => ({
    impianto,
    si: r.siCount,
    no: r.noCount,
    na: r.naCount,
    nonVerificato: r.nonVerificatoCount,
    completamentoPercentuale: r.completionPercentage,
    codiciNo: formatNoCodes(r),
    livelloProvvisorio: r.provisionalLevelLabel || '—',
    livelloDefinitivoImpossibile: r.definitiveLevelImpossible,
    motivoImpossibilita: r.definitiveLevelImpossibleReason || '',
    esito: r.definitiveLevelImpossible
      ? `${r.levelLabel}${r.provisionalLevelLabel ? ' · Provvisorio: ' + r.provisionalLevelLabel : ''}`
      : r.levelLabel
  });

  const fattoriRischioAllegato12 = [
    buildAllegato12WordRow('Acqua Fredda Sanitaria (FR.AF)', riskAf),
    buildAllegato12WordRow('Acqua Calda Sanitaria (FR.AC)', riskAc),
    buildAllegato12WordRow('Torri Evaporative (FR.TC)', riskTc),
    buildAllegato12WordRow('Impianti Aeraulici / UTA (FR.IA)', riskIa),
    buildAllegato12WordRow('Altri Impianti Idrici (FR.ALTRI)', riskAltri)
  ];

  // Gli esempi dimostrativi (isExample === true) non sono MAI inclusi nel documento Word né nel DVR reale.
  const tabellaValutazione: WordRiskMatrixRow[] = (data.threeStageRiskNodes || [])
    .filter((raw) => !raw?.isExample)
    .map((raw) => {
    const n = recalculateThreeStageNode(raw);
    const sistemaComponente = [n.sistemaInteressato, n.componente].filter(Boolean).join(' — ') || n.nomeNodo;
    const pInizStr = n.probabilitaIniziale ? String(n.probabilitaIniziale) : '—';
    const gInizStr = n.gravitaIniziale ? String(n.gravitaIniziale) : '—';
    const rInizStr =
      n.rischioIniziale !== null
        ? `${n.rischioIniziale}/25 (${getIstisanLevelDisplayLabel(n.livelloIniziale)})`
        : INCOMPLETE_EVALUATION_MESSAGE;

    const evidenzaParts = [
      n.evidenzaIniziale ? `Evidenza: ${n.evidenzaIniziale}` : '',
      n.fontePericolo ? `Fonte: ${n.fontePericolo}` : '',
      n.modalitaEsposizione ? `Esposizione: ${n.modalitaEsposizione}` : '',
      n.motivazioneIniziale ? `Motivazione P/G: ${n.motivazioneIniziale}` : ''
    ].filter(Boolean);

    const misureParts = [
      n.misuraControllo || 'Nessuna misura specificata',
      n.descrizioneMisura ? `Descrizione: ${n.descrizioneMisura}` : '',
      n.frequenzaMonitoraggioMisura ? `Freq.: ${n.frequenzaMonitoraggioMisura}` : '',
      n.responsabileMisura ? `Resp.: ${n.responsabileMisura}` : ''
    ].filter(Boolean);

    const validazioneParts = [
      `Giudizio: ${formatControlEffectivenessLabel(n.giudizioEfficaciaMisura)}`,
      n.evidenzaDocumentaleMisura ? `Doc.: ${n.evidenzaDocumentaleMisura}` : '',
      n.evidenzaStrumentaleMisura ? `Strum.: ${n.evidenzaStrumentaleMisura}` : '',
      n.ultimaVerificaMisura ? `Ultima verifica: ${n.ultimaVerificaMisura}` : '',
      n.motivazioneGiudizioMisura ? `Motivazione: ${n.motivazioneGiudizioMisura}` : '',
      ...(n.misuraValidazioneAvvisi || [])
    ].filter(Boolean);

    const pRivStr = n.probabilitaRivalutata ? String(n.probabilitaRivalutata) : '—';
    const gRivStr = n.gravitaRivalutata ? String(n.gravitaRivalutata) : '—';
    const rRivBase =
      n.rischioResiduo !== null
        ? `${n.rischioResiduo}/25 (${getIstisanLevelDisplayLabel(n.livelloResiduo)})`
        : INCOMPLETE_EVALUATION_MESSAGE;

    const rAttBase =
      n.rischioPostIntervento !== null
        ? `P=${n.probabilitaPostIntervento}×G=${n.gravitaPostIntervento}=${n.rischioPostIntervento}/25 (${getIstisanLevelDisplayLabel(n.livelloPostIntervento)})`
        : 'Da definire';
    const provisionalNote =
      n.rischioPostIntervento !== null && n.rischioAttesoNonAncoraRaggiunto
        ? ` [Previsione non ancora raggiunta — stato: ${formatImprovementStatusLabel(n.statoAttuazioneMiglioramento)}]`
        : n.rischioPostIntervento !== null
        ? ` [${formatImprovementStatusLabel(n.statoAttuazioneMiglioramento)}]`
        : '';

    return {
      sistemaId: `${n.nodoId.toUpperCase()} · ${n.nomeNodo}`,
      sistemaComponente,
      pericolo: n.pericolo || 'Non specificato',
      eventoPericoloso: n.eventoPericoloso || n.descrizionePericolo || 'Non specificato',
      evidenza: evidenzaParts.join('\n') || 'Evidenza da completare',
      pIniziale: pInizStr,
      gIniziale: gInizStr,
      rIniziale: rInizStr,
      misureControllo: misureParts.join('\n'),
      validazione: validazioneParts.join('\n'),
      pRivalutata: pRivStr,
      gRivalutata: gRivStr,
      rRivalutato: [
        rRivBase,
        n.evidenzeRivalutazione ? `Evidenze: ${n.evidenzeRivalutazione}` : '',
        n.motivazioneRivalutazione ? `Motivazione: ${n.motivazioneRivalutazione}` : ''
      ].filter(Boolean).join('\n'),
      azioniMiglioramento: n.azioneMiglioramento || 'Nessuna azione registrata',
      responsabile: n.responsabileMiglioramento || 'Da assegnare',
      scadenza: n.scadenzaMiglioramento || 'Da pianificare',
      rischioAtteso: `${rAttBase}${provisionalNote}`,
      statoCompletezza: n.etichettaCompletezza || (n.valutazioneCompleta ? 'COMPLETA' : INCOMPLETE_EVALUATION_MESSAGE)
    };
  });

  const criticitaPriorita = istisan.pericoli
    .map((p) => [
      `${p.title} (${p.level}, ${p.score} rilievi)`,
      ...(p.criticalPoints.length > 0 ? p.criticalPoints : [p.description])
    ].join('\n'))
    .join('\n\n');

  // Chapter 7
  const pianoCampionamento: WordSamplingPlanRow[] = [];
  const risultati: WordSamplingResultRow[] = [];
  const labName = data.legionellaHeader.laboratorio || 'Laboratorio accreditato ACCREDIA (da specificare)';
  const sampleDate = data.legionellaHeader.dataConsegna || dateRef;

  for (const [idx, r] of (data.legionellaRows || []).filter(isDocumentedLegionellaSample).entries()) {
    const source = r.labResultSource;
    const sampleId = source?.sampleId || `LEG-${String(idx + 1).padStart(2, '0')}`;
    const rowLimit =
      r.limiteRiferimento ||
      getDefaultLegionellaLimit(
        data.structure?.tabellaRiferimento || 'TABELLA_6',
        data.structure?.repartiCriticiPartoAcqua,
        undefined,
        r.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
      );
    const derivedEsito = evaluateSampleConformity(r.valoreRilevato || '', rowLimit, false, undefined, {
      lod: r.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
    });
    const esitoLabel =
      derivedEsito === 'superamento'
        ? 'NON CONFORME — Superamento criterio tecnico'
        : derivedEsito === 'conforme'
          ? 'Conforme'
          : derivedEsito === 'verifica_manuale'
            ? 'Verifica manuale richiesta'
            : 'In attesa di referto';
    pianoCampionamento.push({
      idCampione: sampleId,
      puntoSistema: `${r.puntoPrelievo?.trim() || 'Punto da identificare'} (${r.circuito || 'ACS'})`,
      dataModalita: [
        sampleDate,
        `${r.tipologiaPrelievo || 'dopo_scorrimento'} (${r.configurazione || 'con_terminale'})`,
        r.tempPrelievo ? `Temperatura del prelievo: ${r.tempPrelievo} °C` : ''
      ].filter(Boolean).join('\n'),
      analisiRichiesta: r.parametroRicercato || 'Legionella spp. (ISO 11731)',
      laboratorio: labName,
      note: [`Punto: ${samplingPointCode(r)}`, `Limite rif.: ${rowLimit}`, r.impiantoAssociato ? `Ambito: ${r.impiantoAssociato}` : ''].filter(Boolean).join('\n')
    });
    risultati.push({
      idCampione: sampleId,
      parametroMetodo: r.parametroRicercato || 'Legionella spp. (UNI EN ISO 11731)',
      risultatoUnita: r.valoreRilevato ? `${r.valoreRilevato} (Esito: ${derivedEsito || 'in attesa'})` : 'In attesa di referto analitico',
      dataRapporto: source?.reportDate && isReportDate(source.reportDate) ? source.reportDate : 'Non registrata',
      rapportoProva: source
        ? `${source.reportId} · Originale: ${source.result} ${source.unit}${source.lod !== null ? ` · LoD ${source.lod}` : ''}${source.loq !== null ? ` · LoQ ${source.loq}` : ''} · ${esitoLabel}`
        : esitoLabel
    });
  }

  for (const [idx, pb] of (data.leadRows || []).filter(isDocumentedLeadSample).entries()) {
    const sampleId = `PB-${String(idx + 1).padStart(2, '0')}`;
    const pbLimitStr = pb.limiteUgL || leadAssessment.criterioNormativo.etichettaLimite;
    const pbDerived = evaluateSampleConformity(pb.valoreRilevatoUgL || '', pbLimitStr, true, undefined, {
      lod: pb.metodoLoDUgL ?? null,
      loq: pb.metodoLoQUgL ?? null,
      referenceDate: pb.dataPrelievo || data.general?.dataSopralluogo
    });
    const pbLabel =
      pbDerived === 'superamento'
        ? `SUPERAMENTO (${leadAssessment.criterioNormativo.etichettaLimite})`
        : pbDerived === 'conforme'
          ? 'Conforme'
          : pbDerived === 'verifica_manuale'
            ? 'Verifica manuale richiesta'
            : 'In attesa di referto';
    pianoCampionamento.push({
      idCampione: sampleId,
      puntoSistema: `${pb.puntoPrelievo?.trim() || 'Punto da identificare'} (${pb.circuito || 'AFS'})`,
      dataModalita: `${pb.dataPrelievo || sampleDate}\nPrimo getto dopo ristagno (${pb.tempoRistagnoOre || 'notturno'})`,
      analisiRichiesta: 'Piombo (Pb) D.Lgs. 18/2023 & D.Lgs. 102/2025',
      laboratorio: labName,
      note: `Criterio normativo: ${leadAssessment.criterioNormativo.etichettaLimite}\n${leadAssessment.criterioNormativo.periodoApplicabilita}`
    });
    risultati.push({
      idCampione: sampleId,
      parametroMetodo: 'Piombo (Pb) — D.Lgs. 18/2023 Allegato I Parte D',
      risultatoUnita: pb.valoreRilevatoUgL ? `${pb.valoreRilevatoUgL} (${pbDerived || 'in attesa'})` : 'In attesa di referto',
      dataRapporto: 'Non registrata',
      rapportoProva: pb.noteAzioni || pbLabel
    });
  }

  const samplingPlan = calculateSamplingPointsPlan(data, thresholds);
  const mainEval = analyticalMulti.valutazionePrincipale;
  const dimensionamentoCampionamento = samplingPlan.configurazioneIncompleta
    ? [
        'Piano di campionamento incompleto. La configurazione impiantistica della sezione 3 deve essere confermata.',
        ...samplingPlan.campiConfigurazioneIncompleti,
        'Nessun minimo automatico attribuito fino alla verifica tecnica in campo.'
      ].join('\n')
    : samplingPlan.impiantiAssenti
      ? `Piano di campionamento (${mainEval.tabellaTitolo}): nessun impianto idrico o speciale attivo dichiarato (0 punti minimi, 0 punti raccomandati).`
      : [
          `Dimensionamento piano di campionamento (${mainEval.tabellaTitolo})`,
          `Riferimento: ${samplingPlan.tabellaApplicata === 'TABELLA_11' ? 'Linee Guida 2015 Cap. 4 / All. 3 — Strutture Sanitarie / Prioritarie' : 'Linee Guida 2015 Cap. 3-4 / All. 3 — Strutture Civili / Ricettive'}.`,
          `Regime operativo: ${samplingPlan.riepilogoRapido.titoloRegimeGlobale}.`,
          `Minimo da fonte tecnica: ${samplingPlan.totaleMinimoNormativo} punti (minimi impianto: ${samplingPlan.totalePuntiMinimiImpianto}, sentinella: ${samplingPlan.totalePuntiSentinella}).`,
          `Raccomandati da linee guida: ${samplingPlan.totaleRaccomandatoAggiuntivo} punti.`,
          `Aggiuntivi individuati dal tecnico: ${samplingPlan.totaleAggiuntiviTecnico} punti` +
            (samplingPlan.totaleEsclusi > 0 ? ` (esclusi con motivazione: ${samplingPlan.totaleEsclusi}).` : '.'),
          `Totale piano attivo: ${samplingPlan.totalePianificatiAttivi} punti Legionella (ACS: ${samplingPlan.totaleAcs}, AFS: ${samplingPlan.totaleAfs}, impianti speciali: ${samplingPlan.totaleImpiantiSpeciali}, criticità da rilievi: ${samplingPlan.totaleCriticitaRilievi}).`,
          `Frequenza di monitoraggio indicativa: ${samplingPlan.frequenzaMonitoraggio}.`,
          `Stato di avanzamento (sezione 8.8): ${samplingPlan.puntiInseritiSez88} righe registrate, ${samplingPlan.campioniRealmentePrelevati} campioni realmente prelevati e ${samplingPlan.campioniConReferto} con referto analitico.`,
          `Copertura del piano: ${samplingPlan.puntiPianoEseguiti}/${samplingPlan.totalePianificatiAttivi} punti eseguiti (${samplingPlan.coperturaEseguitiPercentuale}%).`,
          samplingPlan.puntiPiomboConsigliati > 0
            ? `Valutare separatamente almeno ${samplingPlan.puntiPiomboConsigliati} punti indicativi per Piombo (Pb) a primo getto (D.Lgs. 18/2023, numero definitivo a carico del tecnico/GIDI nel PSA/piano di autocontrollo).`
            : ''
        ].filter(Boolean).join('\n');

  const assenzaDatiAnalitici = pianoCampionamento.length === 0;
  const formatEvalNarrative = (ev: typeof mainEval): string => {
    const parts: string[] = [
      `${ev.tabellaTitolo} — Fascia: ${ev.fasciaLabel}.`,
      `Campioni validi: ${ev.numeroCampioniValidi}/${ev.numeroCampioniTotali}.`,
      `Campioni positivi: ${ev.numeroCampioniPositivi} (${ev.percentualePositivita.toFixed(1)}%).`,
      `Presenza di casi: ${ev.presenzaCasi}. Conferma: ${ev.confermaRisultato}.`,
      ev.esitoInterpretazione
    ];
    if (ev.valutazioneProvvisoria && ev.datiMancanti.length > 0) {
      parts.push(`VALUTAZIONE PROVVISORIA (${ev.statoValutazione}) — Dati mancanti o non verificati`, ...ev.datiMancanti);
    }
    if (ev.richiedeValutazioneManuale && ev.motivoValutazioneManuale) {
      parts.push(`VALUTAZIONE MANUALE RICHIESTA: ${ev.motivoValutazioneManuale}`);
    }
    if (ev.vascaDettaglio) {
      parts.push(
        'Verifica delle misure di controllo',
        ...ev.vascaDettaglio.verificaMisureControllo,
        `Ricampionamento: ${ev.vascaDettaglio.necessitaRicampionamento.dettaglio}`,
        `Revisione VR: ${ev.vascaDettaglio.necessitaRevisioneValutazione.dettaglio}`,
        `Sospensione e gestione qualificata: ${ev.vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio}`
      );
    } else if (ev.azioniControllo.length > 0) {
      parts.push('Azioni conseguenti', ...ev.azioniControllo);
    }
    const internalAlerts = ev.avvisiSogliaInterna || [];
    if (internalAlerts.length > 0) {
      parts.push(
        'Nota gestionale interna (Livello C — non modifica la classificazione LG 2015)',
        ...internalAlerts.map((a) => `${a.puntoPrelievo}: ${a.valoreOriginale} (soglia interna ${a.sogliaInternaLabel}).`)
      );
    }
    if (ev.avvertenze.length > 0) {
      parts.push('Avvertenze', ...ev.avvertenze);
    }
    parts.push(`Rif.: ${ev.riferimentoNormativo}.`);
    return parts.join('\n');
  };

  const interpretazioneEsito = assenzaDatiAnalitici
    ? [
        'Non sono disponibili risultati analitici riferibili al periodo della presente valutazione.',
        'Il campionamento microbiologico e chimico è da pianificare o confermare nel programma di autocontrollo.',
        'L’assenza di risultati non costituisce prova di assenza di Legionella.'
      ].join('\n')
    : [
        formatEvalNarrative(mainEval),
        ...analyticalMulti.valutazioniSecondarie.map((sec) => `[Impianto separato] ${formatEvalNarrative(sec)}`),
        leadAssessment.totaleCampioni > 0
          ? [
              `Monitoraggio Piombo (${leadAssessment.criterioNormativo.fonte}, ${leadAssessment.criterioNormativo.versione} — ${leadAssessment.criterioNormativo.etichettaLimite})`,
              `Campioni conformi: ${leadAssessment.campioniConformi}/${leadAssessment.campioniValidi} validi (${leadAssessment.totaleCampioni} totali).`,
              `Esito globale: ${leadAssessment.esitoGlobale}.`,
              ...(leadAssessment.avvertenze.length > 0 ? ['Avvertenze', ...leadAssessment.avvertenze] : [])
            ].join('\n')
          : '',
        'Nota di supporto tecnico: l\'interpretazione analitica automatica supporta il professionista ma non sostituisce la valutazione clinico-sanitaria e ingegneristica complessiva.'
      ]
        .filter(Boolean)
        .join('\n\n');

  // Chapter 8 (Mapped from Section 9 "Stato corretto e di fatto" + Kinetics)
  const getCap8Text = (compId: string): string => {
    const st = data.sez9Components[compId];
    const component = VRACU_SCHEMA.section9.find((c) => c.id === compId);
    const label = component?.title || compId;
    if (st?.statoDiFatto?.trim()) {
      return `${label}: ${st.statoDiFatto}`;
    }
    if (st?.esito === 'non_presente') {
      return `${label}: componente non presente nell’impianto.`;
    }
    return `${label}: stato di fatto non ancora rilevato. Riferimento per lo stato corretto: ${component?.statoCorretto || '—'}`;
  };

  const cap8Misure: WordPreventionMeasure[] = [
    {
      code: '8.1',
      title: '8.1 Misure preventive generali',
      intro: 'Gestione dell’impianto secondo progetto e condizioni di esercizio previste; contenimento di ristagni, depositi e condizioni favorevoli alla proliferazione.',
      description: [
        getCap8Text('portata'),
        getCap8Text('clorocopertura'),
        data.disinfectionKinetics?.includiNelReport
          ? `Cinetica di disinfezione c×t (${data.disinfectionKinetics.agenteDisinfettante}): c×t=${data.disinfectionKinetics.prodottoCt} mg·min/L, frazione attiva HClO=${data.disinfectionKinetics.frazioneAcidoIpoclorosoPercentuale}% a pH ${data.disinfectionKinetics.phRilevato}. ${data.disinfectionKinetics.raccomandazioneAzione}`
          : ''
      ]
        .filter(Boolean)
        .join('\n'),
      applicabileText: 'Responsabile: GIDI / Referente\nRegistrazione: Registro controlli giornalieri/mensili'
    },
    {
      code: '8.2',
      title: '8.2 Gestione e manutenzione',
      intro: 'Programma manutentivo per componenti, serbatoi, accumuli, filtri e dispositivi, con registrazione degli interventi.',
      description: [
        getCap8Text('filtri'),
        getCap8Text('addolcitori'),
        getCap8Text('accumuli_acs')
      ]
        .filter(Boolean)
        .join('\n'),
      applicabileText: 'Responsabile: Manutentore qualificato\nRegistrazione: Registro d’igiene e schede intervento'
    },
    {
      code: '8.3',
      title: '8.3 Controllo delle temperature',
      intro: 'Definire punti e modalità di misura, strumenti, frequenze e criteri di valutazione coerenti con il sistema e con i riferimenti applicabili.',
      description: [
        getCap8Text('temperature'),
        getCap8Text('ricircolo_acs')
      ]
        .filter(Boolean)
        .join('\n'),
      applicabileText: 'Frequenza: Mensile su accumuli, colonne di ricircolo e terminali sentinella\nSoglie: ACS ≥50°C (accumulo ≥60°C), AFS ≤20°C'
    },
    {
      code: '8.4',
      title: '8.4 Terminali e punti di erogazione',
      intro: 'Definire pulizia, disincrostazione, verifica e gestione di terminali poco usati o con formazione di aerosol, inclusa la manutenzione delle valvole termostatiche miscelatrici (TMV).',
      description: [
        getCap8Text('terminali'),
        tmvEval.presente === 'SI'
          ? `Check-list manutenzione TMV/miscelatori: ${tmvEval.rischioTmvLabel} (${tmvEval.siCount}/${tmvEval.totalChecklistItems} check Sì, ${tmvEval.noCount} anomalie, ${tmvEval.deviceCount} dispositivi censiti — evidenze sincronizzabili sull'evento Terminali Nodo 5).`
          : tmvEval.presente === 'NO' || tmvEval.presente === 'NA'
          ? `Valvole termostatiche (TMV): ${tmvEval.rischioTmvLabel}.`
          : ''
      ]
        .filter(Boolean)
        .join('\n'),
      applicabileText: 'Pulizia e decalcificazione: trimestrali\nTaratura, pulizia filtri e test fail-safe TMV: almeno semestrali/annuali'
    },
    {
      code: '8.5',
      title: '8.5 Periodi di inutilizzo',
      intro: 'Stabilire procedure per chiusure e riavvii, in funzione di durata, configurazione e condizioni dell’impianto.',
      description: [
        getCap8Text('flussaggi'),
        getCap8Text('rami_morti')
      ]
        .filter(Boolean)
        .join('\n'),
      applicabileText: 'Utenze a scarso utilizzo: flussaggio settimanale di 15–20 min\nRami morti: sezionamento a monte'
    },
    {
      code: '8.6',
      title: '8.6 Pulizia e disinfezione',
      intro: 'Descrivere interventi, responsabilità, condizioni di sicurezza, parametri di controllo e verifiche di efficacia; evitare trattamenti generici non validati per il caso concreto.',
      description: [
        getCap8Text('scambiatori'),
        ct.presente === 'SI' ? getCap8Text('torri_evaporative') : '',
        uta.presente === 'SI' ? getCap8Text('uta_umidificazione') : ''
      ]
        .filter(Boolean)
        .join('\n'),
      applicabileText: 'Interventi eseguiti da ditta/personale qualificato con registrazione e verifica residui/efficacia'
    },
    {
      code: '8.7',
      title: '8.7 Monitoraggio e verifiche',
      intro: 'Definire controlli documentali, tecnici e analitici pertinenti e modalità di riesame dei risultati.',
      description: `Riesame periodico delle registrazioni di autocontrollo/verifica igienico-sanitaria, delle misure di temperatura/disinfettante residuo e dei rapporti di prova microbiologici/chimici secondo le prescrizioni ISTISAN 22/32 e D.Lgs. 18/2023 (${priorityInfo.classeLabel}).`,
      applicabileText: 'Responsabile: GIDI / Referente Legionella\nArchiviazione rapporti e registri: minimo 5 anni'
    }
  ];

  // Chapter 9 — selected actions and confirmed prescriptions (+ Sez. 10 N.A. commitments)
  const misureCorrettive: WordCorrectiveActionRow[] = [];
  const actionsInPlan = includesReportSection(data, 'word-9') && includesReportSection(data, 'word-sub-9.1');
  const confirmedIds = new Set<string>();
  for (const act of reportCorrectiveActions(data)) {
    if (act.findingRefs?.length) confirmedIds.add(act.id);
    const desc = act.description?.trim();
    const title = act.title?.trim();
    const azioneMotivazione =
      desc && title && desc !== title ? `${title}\n${desc}` : title || desc || 'Azione correttiva';
    misureCorrettive.push({
      id: act.id,
      azioneMotivazione: [azioneMotivazione, reportActionFindingText(act)].filter(Boolean).join('\n'),
      priorita: act.priorita || 'Media',
      responsabile: act.responsabile || gidi.denominazioneReferente || gen.referente || 'GIDI / Gestore',
      scadenza: act.scadenza || (act.findingRefs?.length ? 'Da definire' : 'Entro 60 giorni'),
      evidenzaChiusura: act.evidenzaChiusura || (act.findingRefs?.length ? 'Da definire' : 'Registro manutenzione / rapporto verifica')
    });
  }
  for (const na of data.naCommitments || []) {
    if (na.voceFr || na.condizioneRientro) {
      misureCorrettive.push({
        id: `NA-${na.voceFr || 'IMP'}`,
        azioneMotivazione: `Condizione di rientro per voce N.A. (${na.voceFr}): ${na.condizioneRientro}`,
        priorita: 'Condizionale (pre-riattivazione)',
        responsabile: gen.referente || 'Referente struttura',
        scadenza: 'Prima di eventuale riattivazione',
        evidenzaChiusura: 'Aggiornamento VRACU e verbale di riavvio'
      });
    }
  }

  const manutenzioneFrequenze: WordMaintenanceRow[] = VRACU_SCHEMA.section11.map((r) => ({
    attivitaParametro: r.rigaPianoAutocontrollo,
    puntoSistema: `${r.componente} (Rif. ${r.voceRilievoSez7})`,
    frequenzaCriterio: r.misuraSez8 !== '—' ? `Secondo piano autocontrollo (rif. misura ${r.misuraSez8})` : 'Verifica periodica / trimestrale-semestrale',
    responsabile: 'GIDI / Manutentore',
    registrazione: 'Registro di igiene e manutenzione'
  }));

  // Chapter 10
  const sintesiEvidenze = [
    `Sopralluogo eseguito il ${dateRef} presso "${gen.denominazione || 'Struttura in esame'}" da ${gen.tecnico || 'Tecnico incaricato'}.`,
    `Verifiche ispettive e documentali (Sez. 7): ${VRACU_SCHEMA.section7.length} voci, di cui ${s7No} anomalie.`,
    `Rilievi strumentali (Sez. 8): ${rilieviStrumentali.length} rilievi.`,
    `Check-list TMV: ${tmvEval.rischioTmvLabel}.`,
    `Campionamento analitico: ${pianoCampionamento.length} punti.`,
    `Documentazione fotografica: ${photos.length} foto allegate.`,
    includesReportSection(data, 'congruence') ? (diagnostics.length > 0 ? `Diagnostica congruenza interna: ${diagnostics.filter((d) => d.severity === 'ERROR').length} errori bloccanti e ${diagnostics.filter((d) => d.severity === 'WARNING').length} avvertenze tecniche.` : 'Diagnostica interna priva di anomalie bloccanti.') : '',
    data.annotazioniLibere ? `Annotazioni aggiuntive di sopralluogo: ${data.annotazioniLibere}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  // Chapter 11
  const allegati: WordAnnexRow[] = [
    { lettera: 'A', allegato: 'Scheda di sopralluogo VRACU', riferimentoData: `ID ${data.surveyId || 'VRACU'} · ${dateRef}`, stato: 'Allegato (generato da check list)' },
    { lettera: 'B', allegato: 'Inventario impianti e terminali', riferimentoData: `Sez. 3 & Sez. 8 (${hw.compartiGeneratori.length} comparti)`, stato: 'Allegato' },
    { lettera: 'C', allegato: 'Schemi e planimetrie', riferimentoData: docs.schemiIdraulici || docs.planimetrie ? `Visionato il ${dateRef}` : '—', stato: docs.schemiIdraulici || docs.planimetrie ? 'Disponibile / in attesa' : 'Non disponibile' },
    { lettera: 'D', allegato: 'Tabelle rilievi strumentali', riferimentoData: `${rilieviStrumentali.length} misure registrate`, stato: rilieviStrumentali.length > 0 ? 'Allegato' : 'Da integrare' },
    { lettera: 'E', allegato: 'Schede o matrici di valutazione', riferimentoData: `Allegato 12 + ISTISAN 22/32${includesReportSection(data, 'congruence') ? ' + Matrice Sez. 11' : ''}`, stato: 'Allegato' },
    { lettera: 'F', allegato: 'Piano e verbali di campionamento', riferimentoData: `${pianoCampionamento.length} punti campionati`, stato: pianoCampionamento.length > 0 ? 'Allegato' : 'Non previsto / assente' },
    { lettera: 'G', allegato: 'Rapporti di prova', riferimentoData: data.legionellaHeader.laboratorio || '—', stato: docs.rapportiProvaPrecedenti || pianoCampionamento.length > 0 ? 'Disponibile / in attesa referto' : 'Non disponibile' },
    { lettera: 'H', allegato: 'Documentazione fotografica', riferimentoData: `${photos.length} immagini`, stato: photos.length > 0 ? 'Allegato' : 'Non allegata' },
    { lettera: 'I', allegato: 'Piano di monitoraggio e manutenzione', riferimentoData: formatFourStateLabel(struct.pianoGestione, na['pianoGestione']), stato: struct.pianoGestione === 'SI' ? 'Disponibile' : struct.pianoGestione === 'NO' ? 'Assente — da adottare' : struct.pianoGestione === 'NA' ? 'Non applicabile (N.A.)' : 'Non verificato' },
    { lettera: 'L', allegato: 'Registri interventi e azioni correttive', riferimentoData: formatFourStateLabel(struct.registroIgiene, na['registroIgiene']), stato: struct.registroIgiene === 'SI' ? 'Disponibile' : struct.registroIgiene === 'NO' ? 'Assente — da attivare' : struct.registroIgiene === 'NA' ? 'Non applicabile (N.A.)' : 'Non verificato' }
  ];

  const baseModel: WordReportModel = {
    codiceRevisione,
    footerText: `Relazione tecnica Legionella • ${codiceRevisione} · Dati di sopralluogo VRACU`,
    cover: {
      eyebrow: WORD_DEFAULT_TEXTS['cover.eyebrow'],
      title: WORD_DEFAULT_TEXTS['cover.title'],
      subtitle: WORD_DEFAULT_TEXTS['cover.subtitle'],
      tagline: WORD_DEFAULT_TEXTS['cover.tagline'],
      naturaDocumento: WORD_DEFAULT_TEXTS['cover.naturaDocumento']
    },
    indice: {
      notaMetodologica: WORD_DEFAULT_TEXTS['indice.notaMetodologica']
    },
    metadataRows,
    cap1: {
      premessa: WORD_DEFAULT_TEXTS['cap1.premessa'],
      scopo: WORD_DEFAULT_TEXTS['cap1.scopo'],
      campoApplicazione,
      obiettivi: WORD_DEFAULT_TEXTS['cap1.obiettivi'],
      destinatariResponsabilita,
      distinzioneDvr: WORD_DEFAULT_TEXTS['cap1.distinzioneDvr']
    },
    cap2: {
      intro: WORD_DEFAULT_TEXTS['cap2.intro'],
      riferimentiNazionali: WORD_DEFAULT_TEXTS['cap2.riferimentiNazionali'],
      lineeGuidaTecniche: WORD_DEFAULT_TEXTS['cap2.lineeGuidaTecniche'],
      normeTecnicheApplicabili,
      documentazioneEsaminata,
      applicabilita: WORD_DEFAULT_TEXTS['cap2.applicabilita']
    },
    cap3: {
      datiIdentificativi,
      attivitaEdificio,
      utentiVulnerabilita,
      modalitaUtilizzo,
      organizzazioneResponsabilita
    },
    cap4: {
      intro: WORD_DEFAULT_TEXTS['cap4.intro'],
      regolaSistemiAssentiNote:
        'Per ciascun sottoparagrafo: se il sistema è presente, è descritto con evidenze e identificativi; se non è presente, è mantenuta la sezione con dicitura "Non applicabile"; se non verificato, è indicato "Dato non disponibile / da verificare".',
      sistemi: sistemiCap4
    },
    cap5: {
      dataModalita: cap5DataModalita,
      documentazioneAcquisita,
      verificheVisiveImpiantistiche,
      rilieviStrumentali,
      rilieviStrumentaliVuoto: WORD_DEFAULT_TEXTS['cap5.rilieviStrumentaliVuoto'],
      condizioniEsercizio,
      evidenzeFotografiche,
      criticitaRiscontrate,
      criticitaVuoto: WORD_DEFAULT_TEXTS['cap5.criticitaVuoto']
    },
    cap6: {
      inquadramentoPericolo: WORD_DEFAULT_TEXTS['cap6.inquadramentoPericolo'],
      sistemiPuntiRischio: ['Sistemi esaminati nel perimetro', ...activeSystemsList].join('\n'),
      fattoriRischioAllegato12,
      misurePreventiveEsistenti: [
        `Piano di gestione implementato: ${formatFourStateLabel(struct.pianoGestione, na['pianoGestione'])}.`,
        `Registro igiene: ${formatFourStateLabel(struct.registroIgiene, na['registroIgiene'])}.`,
        `Disinfezione in continuo: ${formatFourStateLabel(struct.sistemaDisinfezione, na['sistemaDisinfezione'])}.`
      ].join('\n'),
      metodoRisultatoIntro: [
        'La valutazione di supporto tecnico si articola su due livelli integrati.',
        'Fattori di Rischio dell’Allegato 12 delle Linee Guida 7 maggio 2015, calcolati separatamente per impianto.',
        'Matrice semi-quantitativa P×G secondo Tabella 6 dei Rapporti ISTISAN 22/32 (livelli Basso, Medio, Alto, Elevato). Si applica a ciascun evento pericoloso con verifica documentale e strumentale delle misure esistenti, rivalutazione manuale del tecnico (senza abbattimenti automatici) e previsione separata post-miglioramento.',
        ...((data.threeStageRiskNodes || []).some((n) => !n?.isExample && n?.propostaAutomatica) ? ISTISAN_AUTO_CRITERIA : [])
      ].join('\n'),
      istisanSummary: {
        probabilita: istisan.probabilitaEffettiva,
        gravita: istisan.gravitaEffettiva,
        punteggio: istisan.punteggioRischio,
        livello: istisan.livelloRischio,
        livelloLabel: istisan.livelloLabel,
        giudizioSintetico: istisan.giudizioSintetico,
        isIncompleta: istisan.isIncompleta,
        motiviIncompletezza: istisan.motiviIncompletezza,
        worstEventSummary: istisan.worstEventSummary,
        notaMetodologicaIstisan: istisan.notaMetodologicaIstisan
      },
      tabellaValutazione,
      criticitaPriorita,
      rischioResiduo: istisan.isIncompleta
        ? [
            `${INCOMPLETE_EVALUATION_MESSAGE}.`,
            ...istisan.motiviIncompletezza,
            'Un sopralluogo o evento incompleto non viene classificato automaticamente come rischio basso.',
            'Completare evidenze e attribuzioni P/G prima della validazione tecnica definitiva.'
          ].join('\n')
        : [
            `Esito rappresentativo degli eventi rivalutati: ${istisan.livelloLabel}.`,
            istisan.worstEventSummary,
            'I valori previsionali post-miglioramento non ancora attuati e verificati non costituiscono rischio residuo raggiunto.',
            'Il presente quadro supporta la valutazione del professionista e non certifica autonomamente la sicurezza dell’impianto.'
          ].filter(Boolean).join('\n'),
      supportoTecnicoNote: `${istisan.notaMetodologicaIstisan}\nL’esito automatico non certifica autonomamente la sicurezza dell’impianto e deve essere verificato e validato dal professionista incaricato sulla base dell’intero quadro delle evidenze raccolte in sito.`
    },
    cap7: {
      finalita: WORD_DEFAULT_TEXTS['cap7.finalita'],
      dimensionamentoCampionamento,
      pianoCampionamento,
      pianoCampionamentoVuoto: WORD_DEFAULT_TEXTS['cap7.pianoCampionamentoVuoto'],
      metodoAnalitico: [
        `Laboratorio incaricato: ${labName}.`,
        'Legionella spp. — Campionamento microbiologico secondo UNI EN ISO 11731. La modalità di prelievo è indicata per ogni punto.',
        'Piombo (Pb) — Determinazione chimica a primo getto secondo D.Lgs. 18/2023.'
      ].join('\n'),
      risultati,
      refertiAttesiEntro: data.legionellaHeader.rapportiAttesiEntro || '',
      risultatiVuoto: WORD_DEFAULT_TEXTS['cap7.risultatiVuoto'],
      rapportiProvaAllegati: WORD_DEFAULT_TEXTS['cap7.rapportiProvaAllegati'],
      interpretazioneEsito,
      assenzaDatiAnalitici,
      assenzaDatiAnaliticiNote: WORD_DEFAULT_TEXTS['cap7.assenzaDatiAnaliticiNote']
    },
    cap8: {
      intro: WORD_DEFAULT_TEXTS['cap8.intro'],
      misure: cap8Misure
    },
    cap9: {
      misureCorrettive,
      nessunaAzioneCorrettivaNote: WORD_DEFAULT_TEXTS['cap9.nessunaAzioneCorrettivaNote'],
      manutenzioneFrequenze,
      gestioneAnomalie: [
        'In caso di anomalia termica (ACS < 50 °C o AFS > 20 °C), guasto delle pompe di ricircolo o esito analitico non conforme, il referente documenta l’evento nel Registro d’igiene.',
        'Il referente informa il GIDI e il committente.',
        'Attiva le misure immediate (flussaggio, blocco o filtrazione dei terminali ad alto rischio, shock termico o chimico).',
        'Pianifica il campionamento di verifica di rientro.'
      ].join('\n'),
      responsabilita: [
        `Responsabile generale dell’attuazione: ${gidi.denominazioneReferente || gen.committente || 'GIDI / Gestore'}.`,
        `Referente operativo in sito: ${gen.referente || 'Da designare'}.`
      ].join('\n'),
      registrazioniConservazione: [
        'Conservare per almeno 5 anni presso la struttura i registri d’igiene, i rapporti di manutenzione e i certificati analitici.',
        `Archiviazione per 5 anni (ReMaF / D.Lgs. 18/2023): ${formatFourStateLabel(struct.remfa?.archiviazione5Anni, na['archiviazione5Anni'])}.`
      ].join('\n')
    },
    cap10: {
      sintesiEvidenze,
      esitoValutazione: [
        istisan.giudizioSintetico,
        `Livello ISTISAN 22/32: ${istisan.livelloLabel}${istisan.punteggioRischio !== null ? '' : ' — da completare'}.`,
        `Allegato 12 — AFS: ${riskAf.levelLabel}.`,
        `Allegato 12 — ACS: ${riskAc.levelLabel}.`
      ].join('\n'),
      criticitaInterventiPrioritari:
        misureCorrettive.length > 0
          ? [
              `Interventi prioritari individuati: ${misureCorrettive.length}.`,
              ...misureCorrettive.map((m) => actionsInPlan && confirmedIds.has(m.id)
                ? `[${m.id}] Prescrizione confermata: vedi Misure correttive e preventive.`
                : `[${m.id}] ${m.azioneMotivazione} (Scadenza: ${m.scadenza}).`)
            ].join('\n')
          : 'Nessuna azione correttiva selezionata nel piano d\'intervento; mantenere le misure ordinarie di autocontrollo e monitoraggio programmato.',
      aggiornamentoValutazione: [
        'Riesame programmato annualmente o immediatamente in caso di modifiche impiantistiche, periodi di chiusura prolungati, anomalie analitiche o casi di legionellosi.',
        `Ultimo aggiornamento registrato: ${struct.dataUltimoDVRL || dateRef}.`
      ].join('\n'),
      approvazione: {
        tecnicoNominativo: data.firme.tecnicoNome || gen.tecnico || '[DA COMPILARE]',
        tecnicoData: data.firme.tecnicoData || dateRef,
        tecnicoFirmaDataUrl: data.firme.tecnicoFirmaDataUrl || '',
        responsabileNominativo: data.firme.referenteNome || gen.referente || gen.committente || '[DA COMPILARE]',
        responsabileData: data.firme.referenteData || dateRef,
        responsabileFirmaDataUrl: data.firme.referenteFirmaDataUrl || ''
      }
    },
    cap11: {
      intro: WORD_DEFAULT_TEXTS['cap11.intro'],
      allegati,
      riferimentiConsultati: WORD_DEFAULT_TEXTS['cap11.riferimentiConsultati']
    }
  };

  return applyWordReportTextOverrides(baseModel, data.reportTextOverrides);
}

export function applyWordReportTextOverrides(
  base: WordReportModel,
  overrides: VracuChecklistData['reportTextOverrides']
): WordReportModel {
  if (!overrides?.word || Object.keys(overrides.word).length === 0) {
    return base;
  }
  const r = (key: string, fallback: string) => resolveReportText(overrides, 'word', key, fallback);

  return {
    ...base,
    footerText: r('footer.text', base.footerText),
    cover: {
      eyebrow: r('cover.eyebrow', base.cover.eyebrow),
      title: r('cover.title', base.cover.title),
      subtitle: r('cover.subtitle', base.cover.subtitle),
      tagline: r('cover.tagline', base.cover.tagline),
      naturaDocumento: r('cover.naturaDocumento', base.cover.naturaDocumento)
    },
    indice: {
      notaMetodologica: r('indice.notaMetodologica', base.indice.notaMetodologica)
    },
    cap1: {
      premessa: r('cap1.premessa', base.cap1.premessa),
      scopo: r('cap1.scopo', base.cap1.scopo),
      campoApplicazione: r('cap1.campoApplicazione', base.cap1.campoApplicazione),
      obiettivi: r('cap1.obiettivi', base.cap1.obiettivi),
      destinatariResponsabilita: r('cap1.destinatariResponsabilita', base.cap1.destinatariResponsabilita),
      distinzioneDvr: r('cap1.distinzioneDvr', base.cap1.distinzioneDvr)
    },
    cap2: {
      ...base.cap2,
      intro: r('cap2.intro', base.cap2.intro),
      riferimentiNazionali: r('cap2.riferimentiNazionali', base.cap2.riferimentiNazionali),
      lineeGuidaTecniche: r('cap2.lineeGuidaTecniche', base.cap2.lineeGuidaTecniche),
      normeTecnicheApplicabili: r('cap2.normeTecnicheApplicabili', base.cap2.normeTecnicheApplicabili),
      applicabilita: r('cap2.applicabilita', base.cap2.applicabilita)
    },
    cap3: {
      ...base.cap3,
      attivitaEdificio: r('cap3.attivitaEdificio', base.cap3.attivitaEdificio),
      utentiVulnerabilita: r('cap3.utentiVulnerabilita', base.cap3.utentiVulnerabilita),
      modalitaUtilizzo: r('cap3.modalitaUtilizzo', base.cap3.modalitaUtilizzo)
    },
    cap4: {
      intro: r('cap4.intro', base.cap4.intro),
      regolaSistemiAssentiNote: r('cap4.regolaSistemiAssentiNote', base.cap4.regolaSistemiAssentiNote),
      sistemi: base.cap4.sistemi.map((sys) => ({
        ...sys,
        intro: r(`cap4.sysIntro.${sys.code}`, sys.intro),
        content: r(`cap4.sys.${sys.code}`, sys.content)
      }))
    },
    cap5: {
      ...base.cap5,
      documentazioneAcquisita: r('cap5.documentazioneAcquisita', base.cap5.documentazioneAcquisita),
      verificheVisiveImpiantistiche: r('cap5.verificheVisiveImpiantistiche', base.cap5.verificheVisiveImpiantistiche),
      rilieviStrumentaliVuoto: r('cap5.rilieviStrumentaliVuoto', base.cap5.rilieviStrumentaliVuoto),
      condizioniEsercizio: r('cap5.condizioniEsercizio', base.cap5.condizioniEsercizio),
      evidenzeFotografiche: r('cap5.evidenzeFotografiche', base.cap5.evidenzeFotografiche),
      criticitaVuoto: r('cap5.criticitaVuoto', base.cap5.criticitaVuoto)
    },
    cap6: {
      ...base.cap6,
      inquadramentoPericolo: r('cap6.inquadramentoPericolo', base.cap6.inquadramentoPericolo),
      sistemiPuntiRischio: r('cap6.sistemiPuntiRischio', base.cap6.sistemiPuntiRischio),
      misurePreventiveEsistenti: r('cap6.misurePreventiveEsistenti', base.cap6.misurePreventiveEsistenti),
      metodoRisultatoIntro: r('cap6.metodoRisultatoIntro', base.cap6.metodoRisultatoIntro),
      criticitaPriorita: r('cap6.criticitaPriorita', base.cap6.criticitaPriorita),
      rischioResiduo: r('cap6.rischioResiduo', base.cap6.rischioResiduo),
      supportoTecnicoNote: r('cap6.supportoTecnicoNote', base.cap6.supportoTecnicoNote)
    },
    cap7: {
      ...base.cap7,
      finalita: r('cap7.finalita', base.cap7.finalita),
      dimensionamentoCampionamento: r('cap7.dimensionamentoCampionamento', base.cap7.dimensionamentoCampionamento),
      pianoCampionamentoVuoto: r('cap7.pianoCampionamentoVuoto', base.cap7.pianoCampionamentoVuoto),
      metodoAnalitico: r('cap7.metodoAnalitico', base.cap7.metodoAnalitico),
      risultatiVuoto: r('cap7.risultatiVuoto', base.cap7.risultatiVuoto),
      rapportiProvaAllegati: r('cap7.rapportiProvaAllegati', base.cap7.rapportiProvaAllegati),
      interpretazioneEsito: r('cap7.interpretazioneEsito', base.cap7.interpretazioneEsito),
      assenzaDatiAnaliticiNote: r('cap7.assenzaDatiAnaliticiNote', base.cap7.assenzaDatiAnaliticiNote)
    },
    cap8: {
      intro: r('cap8.intro', base.cap8.intro),
      misure: base.cap8.misure.map((mis) => ({
        ...mis,
        intro: r(`cap8.misIntro.${mis.code}`, mis.intro),
        description: r(`cap8.mis.${mis.code}`, mis.description),
        applicabileText: r(`cap8.misApp.${mis.code}`, mis.applicabileText)
      }))
    },
    cap9: {
      ...base.cap9,
      nessunaAzioneCorrettivaNote: r('cap9.nessunaAzioneCorrettivaNote', base.cap9.nessunaAzioneCorrettivaNote),
      gestioneAnomalie: r('cap9.gestioneAnomalie', base.cap9.gestioneAnomalie),
      responsabilita: r('cap9.responsabilita', base.cap9.responsabilita),
      registrazioniConservazione: r('cap9.registrazioniConservazione', base.cap9.registrazioniConservazione)
    },
    cap10: {
      ...base.cap10,
      sintesiEvidenze: r('cap10.sintesiEvidenze', base.cap10.sintesiEvidenze),
      esitoValutazione: r('cap10.esitoValutazione', base.cap10.esitoValutazione),
      criticitaInterventiPrioritari: r('cap10.criticitaInterventiPrioritari', base.cap10.criticitaInterventiPrioritari),
      aggiornamentoValutazione: r('cap10.aggiornamentoValutazione', base.cap10.aggiornamentoValutazione)
    },
    cap11: {
      ...base.cap11,
      intro: r('cap11.intro', base.cap11.intro),
      riferimentiConsultati: r('cap11.riferimentiConsultati', base.cap11.riferimentiConsultati)
    }
  };
}

import type { ReportStyle } from './vracu.report-style';
import type { ReportOrder } from './vracu.report-order';
import type { PlantSurvey } from './vracu.plant-survey';
import type { FieldSheet } from './vracu.field-points';
import type { IssuedSurveyRevision } from './vracu-workflow';
export type FourState = 'SI' | 'NO' | 'NA' | 'NON_VERIFICATO' | '';
export type TriState = FourState;
export type LeadPipeState = 'accertata' | 'sospetta' | 'esclusa' | 'NA' | 'NON_VERIFICATO' | 'SI_ACCERTATA' | 'SOSPETTA' | 'NO_ESCLUSA' | '';
export type PlantPresenceFourState = 'presente' | 'assente' | 'na' | 'non_verificato' | '';

export type RiskLevel = 'VERDE' | 'GIALLO' | 'ROSSO' | 'NON_PRESENTE' | 'NON_VALUTABILE';

export type IstisanMatrixRiskLevel = 'BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO';
export type IstisanRiskLevel = IstisanMatrixRiskLevel | 'INCOMPLETO';

export type ControlMeasureEffectiveness =
  | 'EFFICACE'
  | 'PARZIALMENTE_EFFICACE'
  | 'INEFFICACE'
  | 'NON_VERIFICATA';

export type ImprovementImplementationStatus =
  | 'PROGRAMMATA'
  | 'IN_CORSO'
  | 'REALIZZATA_VERIFICATA'
  | 'NON_PREVISTA';

export interface IstisanHazardVector {
  id: 'microbiologico' | 'chimico' | 'fisico' | 'gestionale';
  title: string;
  description: string;
  score: number; // Numero rilievi/evidenze o livello dominio (senza somma ponderata non documentata)
  level: IstisanRiskLevel;
  criticalPoints: string[];
  /** Le stesse segnalazioni, con il testo per la relazione e le azioni di catalogo che le gestiscono. */
  points: HazardPoint[];
}

export interface HazardPoint {
  text: string;
  actions: string[];
  /** Rilievi che la segnalazione riassume: chiavi intere, o prefissi se finiscono con «:». */
  keys?: string[];
}

export interface IstisanRiskAssessment {
  probabilitaCalcolata: number | null; // 1 - 5 da peggior evento valutato (o null se incompleto/non valutato)
  gravitaCalcolata: number | null;     // 1 - 5 da peggior evento valutato (o null se incompleto/non valutato)
  probabilitaEffettiva: number | null; // 1 - 5 (con override tecnico se impostato)
  gravitaEffettiva: number | null;     // 1 - 5 (con override tecnico se impostato)
  hasOverride: boolean;
  motivoOverride: string;
  punteggioRischio: number | null;     // P * G (1 - 25), oppure null se non valutato
  livelloRischio: IstisanRiskLevel;    // 'BASSO' | 'MEDIO' | 'ALTO' | 'ELEVATO' | 'INCOMPLETO'
  livelloLabel: string;
  badgeClass: string;
  azioniPrescritte: string[];
  giudizioSintetico: string;
  pericoli: IstisanHazardVector[];
  isPreliminare?: boolean;
  isIncompleta: boolean;
  completezzaLabel: string;
  motiviIncompletezza: string[];
  eventiEvaluatiCount: number;
  eventiTotaliCount: number;
  eventiIncompletiCount: number;
  worstEventSummary: string;
  notaMetodologicaIstisan: string;
  tmvEvaluation?: TmvMaintenanceEvaluation;
}

export interface RiskEvaluation {
  siCount: number;
  noCount: number;
  naCount: number;
  /** Numero di risposte in stato NON_VERIFICATO (o assenti/vuote). Non sono mai conteggiate come SI. */
  nonVerificatoCount: number;
  /** Alias retrocompatibile di nonVerificatoCount. */
  unansweredCount: number;
  /** Numero di voci applicabili dell'impianto (totalItems - naCount). */
  applicableCount: number;
  /** Numero di voci applicabili già verificate (siCount + noCount). */
  answeredApplicableCount: number;
  totalItems: number;
  /** Percentuale di completamento 0..100 (100 solo quando nonVerificatoCount === 0). */
  completionPercentage: number;
  noCodes: string[];
  level: RiskLevel;
  levelLabel: string; // '1 / 3 verde', '2 / 3 giallo', '3 / 3 rosso' (solo se definitivo)
  /** True solo quando tutte le voci applicabili sono verificate o l'impianto è definitivamente assente/N.A. */
  isDefinitive: boolean;
  /** Livello provvisorio sulle sole voci applicabili già verificate, quando la checklist è incompleta. */
  provisionalLevel: 'VERDE' | 'GIALLO' | 'ROSSO' | null;
  provisionalLevelLabel: string | null;
  /** True quando mancano risposte applicabili (o la presenza impianto non è verificata) e non è possibile attribuire un livello definitivo. */
  definitiveLevelImpossible: boolean;
  definitiveLevelImpossibleReason: string | null;
  badgeClass: string;
}

export interface GeneratorRow {
  id: string;
  compartoEdificio: string;
  generatore: string;
  utenzeServite: string;
}

export interface GidiData {
  denominazioneReferente: string;
  recapito: string;
  emailPec: string;
  cfPiva: string;
  ruoloNomina: 'amministratore' | 'legale_rappresentante' | 'datore_lavoro' | 'delegato' | 'altro' | '';
  ruoloNominaAltro?: string;
  attoNomina: string; // Estremi delibera, data o protocollo incarico
}

export interface GeneralData {
  denominazione: string;
  indirizzoCompleto: string;
  committente: string;
  referente: string;
  tecnico: string;
  dataSopralluogo: string;
  oraInizio: string;
  oraFine: string;
  condizioni: {
    impiantoEsercizio: boolean;
    impiantoFermo: boolean;
    strutturaOccupata: boolean;
    strutturaChiusa: boolean;
    temperaturaEsterna: string;
  };
  fotoEseguita: FourState;
  fotoScatti: string;
  circuitoValutazione: 'acquedotto' | 'pozzo' | 'misto' | '';
  circuitoSpecificare: string;
  altriCircuiti: string;
  documentazioneConsegnata: {
    schemiIdraulici: boolean;
    registriManutenzione: boolean;
    rapportiProvaPrecedenti: boolean;
    precedenteDVR: boolean;
    manualiUsoManutenzione: boolean;
    planimetrie: boolean;
  };
  gidi: GidiData;
}

export type NormativePriorityClass = 'CLASSE_A' | 'CLASSE_B' | 'CLASSE_C' | 'CLASSE_D';
export type InternalNonPriorityClass = 'NON_CLASSIFICATO' | 'NON_PRIORITARIO';
/**
 * Classi normative Allegato VIII (CLASSE_A..CLASSE_D) e stati interni non normativi.
 * L'eventuale valore storico 'CLASSE_E' presente in vecchi sopralluoghi salvati
 * viene migrato automaticamente in ingresso verso 'NON_CLASSIFICATO'.
 */
export type PriorityClass = NormativePriorityClass | InternalNonPriorityClass | '';

export type PriorityStructureSubtype =
  | 'sanitaria_con_ricovero'
  | 'sanitaria_senza_ricovero'
  | 'ricettiva_alberghiera'
  | 'campeggio'
  | 'istituto_penitenziario'
  | 'nave'
  | 'stazione'
  | 'aeroporto'
  | 'ristorazione_pubblica_collettiva'
  | 'mensa_aziendale'
  | 'mensa_scolastica'
  | 'caserma'
  | 'istituto_istruzione_sport'
  | 'palestra_centro_sportivo_fitness'
  | 'centro_benessere_spa'
  | 'altra_collettiva'
  | 'non_prioritario'
  | '';

export interface PriorityClassDef {
  id: NormativePriorityClass;
  shortCode: 'A' | 'B' | 'C' | 'D';
  title: string;
  subtext: string;
  obligation: string;
  obblighiApplicabili: readonly string[];
  raccomandazioni: readonly string[];
  riferimentoNormativo: string;
  condizioniParticolari?: string;
  gidiObbligatorio: true;
  badgeClass: string;
}

export interface PriorityStructureSubtypeDef {
  id: Exclude<PriorityStructureSubtype, ''>;
  label: string;
  macroTipologiaSuggerita: StructureIdentification['tipologia'];
  classeProposta: NormativePriorityClass | 'NON_PRIORITARIO';
  riferimentoNormativo: string;
  noteClassificazione: string;
  condizioniParticolari?: string;
}

export interface PriorityClassificationSummary {
  classeNormativa: NormativePriorityClass | InternalNonPriorityClass | '';
  classeLabel: string;
  isPrioritariaAllegatoVIII: boolean;
  sottotipoId: PriorityStructureSubtype;
  tipologiaStrutturaLabel: string;
  classeProposta: NormativePriorityClass | 'NON_PRIORITARIO' | '';
  classePropostaLabel: string;
  propostaMotivazioneAutomatica: string;
  confermataDaTecnico: boolean;
  classificazioneModificataManualmente: boolean;
  motivazioneRegistrata: string;
  obblighiApplicabili: string[];
  raccomandazioni: string[];
  riferimentoNormativo: string;
  condizioniParticolari: string[];
  gidiRichiesto: boolean;
  penitenziarioDerogaClasseD: boolean;
  migrataDaStoricoClasseE: boolean;
  classePrioritaStorica?: string;
  notaDistinzioneRischio: string;
}

export interface RemfaRequirements {
  conformitaDm174: FourState;
  tipoBiocida: 'PT4' | 'PT5' | 'ENTRAMBI' | 'NESSUNO' | '';
  archiviazione5Anni: FourState;
  noteReMaF: string;
}

export interface StructureIdentification {
  tipologia: 'collettivo' | 'industriale' | 'nosocomiale' | 'recettivo' | 'termale' | 'altro' | '';
  tipologiaAltro: string;
  classePriorita?: PriorityClass;
  sottotipoPrioritario?: PriorityStructureSubtype;
  classePrioritaProposta?: NormativePriorityClass | 'NON_PRIORITARIO' | '';
  classePrioritaConfermata?: boolean;
  classePrioritaMotivazione?: string;
  classePrioritaDataVerifica?: string;
  classePrioritaStorica?: string;
  penitenziarioDerogaClasseD?: boolean;
  tabellaRiferimento?: 'TABELLA_6' | 'TABELLA_7' | 'TABELLA_8' | 'TABELLA_11' | 'LIMITE_100_UFCL' | '';
  repartiCriticiPartoAcqua?: FourState;
  legionellaCasiSegnalati?: AnalyticalCasesState | '';
  legionellaConfermaEsito?: AnalyticalConfirmationState | '';
  legionellaMetodoLoDUfcL?: number | null;
  remfa?: RemfaRequirements;
  localiSanitariInImmobile: FourState;
  localiSanitariQuali: string;
  confineFisicoRete: string;
  periodoEsercizio: 'annuale' | 'stagionale' | 'NA' | 'NON_VERIFICATO' | '';
  stagionaleDa: string;
  stagionaleA: string;
  valutazioneEffettuata: FourState;
  dataUltimoDVRL: string;
  pianoGestione: FourState;
  campionamentiEffettuati: FourState;
  /** Con campionamenti effettuati: referti visionati oppure solo dichiarati. Assente nelle pratiche più vecchie. */
  refertiCampionamenti?: SamplingReports;
  /** Note del tecnico che sostituiscono il testo standard, una per risposta. */
  noteCampionamenti?: Partial<Record<SamplingReports | 'mai', string>>;
  /** Con i referti allegati: almeno un superamento per Legionella. Senza risposta la relazione resta in bozza. */
  superamentiReferti?: 'SI' | 'NO';
  /** Valore e punto del superamento, come scritti nel referto. */
  superamentiRefertiNota?: string;
  registroIgiene: FourState;
  localiPrioritari: FourState;
  localiPrioritariQuali: string;
  utenzaFragile: FourState | 'NON_DICHIARATO';
  utenzaFragileQuale: string;
  sistemaDisinfezione: FourState;
  schedaSicurezzaDisponibile: FourState;
  dosaggioDisinfezione: 'automatico' | 'manuale' | 'NA' | 'NON_VERIFICATO' | '';
  controlloAutomaticoDisinfezione: FourState;
}

export interface ColdWaterSystem {
  fonte: 'rete_municipale' | 'pozzo' | 'mista' | '';
  epocaCostruzioneEdificio?: 'ante_1970' | '1970_1999' | 'post_2000' | 'NON_VERIFICATO' | '';
  presenzaTubazioniPiombo?: LeadPipeState;
  descrizionePiombo?: string;
  materialeCondutture: {
    acciaioZincato: boolean;
    rame: boolean;
    multistrato: boolean;
    pePpr: boolean;
    altro: boolean;
    altroSpecificare: string;
  };
  serbatoiRaccolta: 'NO' | 'SI_MURATURA' | 'SI_PREFABBRICATI' | 'SI_CEMENTO' | 'SI_ALTRO' | 'NA' | 'NON_VERIFICATO' | '';
  serbatoiRaccoltaAltroSpecificare: string;
  prefabbricatiIsolati: FourState;
  collegamentoIdraulico: 'SERIE' | 'PARALLELO' | 'NA' | 'NON_VERIFICATO' | '';
  numeroSerbatoi: string;
  capacitaTotale: string;
  capacitaParziali: string;
  puliziaAnnuale: FourState;
  modifiche12Mesi: FourState;
  modificheDescrizione: string;
}

export interface HotWaterSystem {
  fonte: 'rete_municipale' | 'pozzo' | 'mista' | '';
  epocaCostruzioneEdificio?: 'ante_1970' | '1970_1999' | 'post_2000' | 'NON_VERIFICATO' | '';
  presenzaTubazioniPiombo?: LeadPipeState;
  descrizionePiombo?: string;
  materialeCondutture: {
    acciaioZincato: boolean;
    rame: boolean;
    multistrato: boolean;
    pePpr: boolean;
    altro: boolean;
    altroSpecificare: string;
  };
  modalitaProduzione: 'scambiatore' | 'bollitore_accumulo' | 'boiler_elettrico' | 'pompa_calore' | 'istantanea' | 'NA' | 'NON_VERIFICATO' | '';
  compartiGeneratori: GeneratorRow[];
  terminaliPriviACS: 'nessuno' | 'presenti' | 'NA' | 'NON_VERIFICATO' | '';
  terminaliPriviQualiQuanti: string;
  bollitoriAccumuloPresenti: FourState;
  bollitoriIsolati: FourState;
  collegamentoBollitori: 'SERIE' | 'PARALLELO' | 'NA' | 'NON_VERIFICATO' | '';
  numeroBollitori: string;
  capacitaTotale: string;
  capacitaParziali: string;
  portataBollitori: string;
  reteRicircoloPresente: FourState;
  ricircoloInFunzione: FourState;
  disinfezioneSemestraleBollitori: FourState;
  modifiche12Mesi: FourState;
  modificheDescrizione: string;
}

export interface CoolingTowerSystem {
  presente: FourState;
  numeroTorri: string;
  esercizio: 'annuale' | 'stagionale' | 'NA' | 'NON_VERIFICATO' | '';
  stagionaleDa: string;
  stagionaleA: string;
  catastoRegionale: FourState | 'NON_PREVISTO';
}

export interface AeraulicSystem {
  presente: FourState;
  numeroUta: string;
  umidificazioneAcquaLiquida: FourState;
  statoUmidificazione: 'in_funzione' | 'non_in_funzione' | 'dismessa' | 'NA' | 'NON_VERIFICATO' | '';
}

export interface RiskFactorItem {
  code: string;
  label: string;
  negativeFormulation?: boolean; // starts with "ASSENZA di..."
  subField?: {
    type: 'text';
    label: string;
  };
  regulatoryTooltip?: string;
}

export interface FrPlantConfig {
  id: 'FR_AF' | 'FR_AC' | 'FR_TC' | 'FR_IA' | 'FR_ALTRI';
  title: string;
  shortTitle: string;
  maxPoints: number;
  factors: RiskFactorItem[];
  presenceField?: string;
}

export interface FrItemState {
  risposta: TriState;
  note: string;
  subValue?: string;
}

export interface Sez7ItemDef {
  cod: string;
  domanda: string;
  metodo: 'Vista' | 'Misura' | 'Doc.' | 'Vista / Doc.' | 'Vista / Misura';
  sectionLetter: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  sectionTitle: string;
  isAccessibilityGovernor?: boolean; // A9, B2, B4, B9
  dependsOnGovernor?: string; // e.g., B5 depends on B4
  regulatoryTooltip?: string;
}

export interface Sez7ItemState {
  risposta: TriState;
  rilievoStatoDiFatto: string;
}

export interface TempMeasurementRow {
  id: string;
  puntoControllo: string;
  tempAcs: string;
  tempAfs: string;
  tempoScorrimento: string;
  oraRilievo: string;
  acsConforme: boolean; // ACS >= 50 °C
  afsConforme: boolean; // AFS <= 20 °C
}

export interface FlowMeasurementRow {
  id: string;
  terminale: string;
  linea: 'ACS' | 'AFS' | '';
  portataSingola: string;
  portataContemporanea: string;
  esito: 'rilevato' | 'non_rilevabile' | '';
}

export interface FilterTreatmentRow {
  id: string;
  componenteUbicazione: string;
  tipo: 'filtro' | 'addolcitore' | 'dosaggio' | '';
  statoElemento: 'pulito' | 'da_pulire' | 'da_sostituire' | '';
  deltaP: string;
  durezzaValle: string;
  manutenzioneDocumentata: FourState;
  noteAddolcitore?: string;
}

export interface DisinfectantMeasurementRow {
  id: string;
  puntoMisura: string;
  disinfettanteResiduo: string;
  ph: string;
  conducibilita: string;
  torbiditaAspetto: string;
}

export interface DeadLegRow {
  id: string;
  ubicazione: string;
  linea: 'ACS' | 'AFS' | '';
  condizione: 'ramo_morto' | 'limitato_utilizzo' | 'linea_stagionale' | '';
  intercettabileMonte: FourState | 'DA_VERIFICARE';
}

export interface RecirculationRow {
  id: string;
  colonnaMontante: string;
  tempMandata: string;
  tempRitorno: string;
  deltaMandataRitorno?: string; // auto-computed
  esito: 'CONFORME_GE_50' | 'CRITICO_LT_50' | 'NON_MISURABILE' | '';
}

export interface OtherMeasurementRow {
  /** Presente solo sulle righe collegate a un punto della Scheda di campo. */
  id?: string;
  grandezza: string;
  valoreRilevato: string;
  puntoNote: string;
}

export type SampleSystemScope =
  | 'IMPIANTO_IDRICO'
  | 'TORRE_EVAPORATIVA'
  | 'VASCA_IDROMASSAGGIO'
  | 'REPARTO_CRITICO_PARTO'
  | '';

export type SampleConformityOutcome =
  | 'conforme'
  | 'superamento'
  | 'in_attesa'
  | 'verifica_manuale'
  | '';

export type AnalyticalMathOperator = '=' | '<' | '<=' | '>' | '>=' | 'range' | null;

export type AnalyticalInterpretationStatus =
  | 'VALORE_ESATTO'
  | 'VALORE_ZERO'
  | 'MINORE_SOGLIA'
  | 'MINORE_UGUALE_SOGLIA'
  | 'MAGGIORE_SOGLIA'
  | 'MAGGIORE_UGUALE_SOGLIA'
  | 'INTERVALLO'
  | 'CENSURATO_LOD_NOTO'
  | 'CENSURATO_LOD_IGNOTO'
  | 'NON_DETERMINATO'
  | 'NON_RILEVATO'
  | 'POSITIVO_QUALITATIVO'
  | 'NEGATIVO_QUALITATIVO'
  | 'IN_ATTESA'
  | 'NON_INTERPRETABILE'
  | 'DATO_MANCANTE';

export type AnalyticalLegacyStatus =
  | 'EMPTY'
  | 'IN_ATTESA'
  | 'VALID_ND'
  | 'VALID_LT'
  | 'VALID_EXACT'
  | 'VALID_GT'
  | 'VALID_QUALITATIVE_POSITIVE'
  | 'UNDETERMINED'
  | 'UNINTERPRETABLE';

export interface ParsedAnalyticalReading {
  /** Valore originale riportato dal laboratorio (mai sovrascritto) */
  rawValue: string;
  /** Valore testuale normalizzato per elaborazione */
  normalizedValue: string;
  /** Unità di misura riconosciuta, se presente */
  unit: string | null;
  /** Operatore matematico riconosciuto */
  operator: AnalyticalMathOperator;
  /** Valore numerico puntuale, disponibile solo per valori esatti o zero */
  numericValue: number | null;
  /** Limite inferiore dell'intervallo, se determinabile */
  lowerBound: number | null;
  /** Limite superiore dell'intervallo, se determinabile */
  upperBound: number | null;
  /** True se il limite inferiore è incluso ([), false se escluso (() */
  lowerBoundInclusive: boolean | null;
  /** True se il limite superiore è incluso (]), false se escluso ()) */
  upperBoundInclusive: boolean | null;
  /** Limite di rilevabilità (LoD), se noto dal testo o dai metadati */
  lod: number | null;
  /** Limite di quantificazione (LoQ), se noto dal testo o dai metadati */
  loq: number | null;
  /** Stato interpretativo centralizzato */
  interpretationStatus: AnalyticalInterpretationStatus;
  /** Polarità qualitativa esplicita (negazione gestita prima delle espressioni positive) */
  qualitativePolarity: 'NEGATIVO' | 'POSITIVO' | null;
  /** True se il dato rappresenta un intervallo censurato (<, <=, >, >=, < LoD, range) */
  isCensoredInterval: boolean;
  /** True se il risultato è interpretabile come dato valido (esclude vuoti, in attesa, non determinati, non interpretabili) */
  isValidForCalculation: boolean;
  /** Eventuale fascia quantitativa attribuibile senza ambiguità */
  quantifiableBand: AnalyticalBandId | null;
  /** True se è richiesta verifica manuale del professionista */
  requiresManualVerification: boolean;
  /** Motivazione esplicita della mancata classificazione o necessità di verifica manuale */
  unclassifiedReason: string | null;
}

export interface ParsedLegionellaSampleReading extends ParsedAnalyticalReading {
  row: LegionellaSamplingRow;
  /** Stato di compatibilità storica derivato da interpretationStatus */
  status: AnalyticalLegacyStatus;
  /** Alias di compatibilità per upperBound */
  upperBoundUfcL: number | null;
  /** Alias di compatibilità per lod */
  lodUfcL: number | null;
  /** Alias di compatibilità per loq */
  loqUfcL: number | null;
  /** Valore numerico effettivo solo quando univocamente collocabile */
  effectiveForBandUfcL: number | null;
  /** Alias di compatibilità per normalizedValue */
  rawNormalized: string;
}

export interface InternalThresholdAlert {
  sampleId?: string;
  puntoPrelievo: string;
  parametro: 'LEGIONELLA' | 'PIOMBO' | 'TEMPERATURA';
  valoreOriginale: string;
  sogliaInternaLabel: string;
  messaggio: string;
  notaSeparazione: string;
}

export type SamplingReports = 'visionati' | 'non_disponibili';

/** Risultato importato da CSV nelle pratiche salvate prima dell'eliminazione della Sez. 8.8. */
export interface LabResultSource {
  sampleId: string;
  reportId: string;
  reportDate?: string;
  result: string;
  unit: string;
  lod: number | null;
  loq: number | null;
}

export interface LegionellaSamplingRow {
  id: string;
  dataPrelievo?: string;
  planPointId?: string;
  controlPointCode?: string;
  labResultSource?: LabResultSource;
  puntoPrelievo: string;
  circuito: 'ACS' | 'AFS' | '';
  tipologiaPrelievo: 'primo_getto' | 'dopo_scorrimento' | '';
  tempPrelievo: string;
  configurazione: 'con_terminale' | 'senza_terminale' | '';
  parametroRicercato?: 'legionella_pneumophila_sg1' | 'legionella_pneumophila_sg2_14' | 'legionella_spp' | '';
  valoreRilevato?: string; // UFC/L — dato originale laboratorio
  limiteRiferimento?: string; // e.g. ≤ 100 UFC/L, < LoD — criterio tecnico/normativo
  esitoConformita?: SampleConformityOutcome; // risultato derivato, non fonte primaria
  impiantoAssociato?: SampleSystemScope;
  metodoLoDUfcL?: number | null;
  metodoLoQUfcL?: number | null;
}

export interface LeadSamplingRow {
  id: string;
  puntoPrelievo: string;
  circuito: 'AFS' | 'ACS' | '';
  tempoRistagnoOre: string; // e.g. "4h", "8h", "notturno (> 8h)"
  valoreRilevatoUgL: string; // µg/L — dato originale laboratorio
  limiteUgL: string; // criterio normativo di riferimento
  esitoConformita: SampleConformityOutcome; // risultato derivato, non fonte primaria
  noteAzioni: string;
  metodoLoDUgL?: number | null;
  metodoLoQUgL?: number | null;
  dataPrelievo?: string;
}

export interface LeadNormativeCriterion {
  fonte: string;
  versione: string;
  periodoApplicabilita: string;
  valoreParametricoUgL: number;
  valoreTargetFuturoUgL: number;
  dataFineTransitorioIso: string;
  etichettaLimite: string;
  dataRiferimentoUtilizzata: string | null;
  dataRiferimentoVerificata: boolean;
  regimeTransitorioAttivo: boolean;
}

export interface LeadAssessmentOptions {
  referenceDate?: string | null;
  alertThresholds?: AlertThresholdsPreferences;
}

export interface LeadSamplingAssessment {
  totaleCampioni: number;
  campioniValidi: number;
  campioniConformi: number;
  campioniSuperamento: number;
  campioniInAttesa: number;
  campioniNonInterpretabili: number;
  campioniDaVerificare: number;
  esitoGlobale: 'CONFORME' | 'SUPERAMENTO' | 'NESSUN_CAMPIONE' | 'IN_ATTESA' | 'VERIFICA_MANUALE';
  richiedeVerificaManuale: boolean;
  motivoVerificaManuale?: string;
  dettagliCritici: string[];
  avvertenze: string[];
  criterioNormativo: LeadNormativeCriterion;
}

export interface Sez9ComponentDef {
  id: string;
  title: string;
  statoCorretto: string;
  fattoriFrCorrelati: string;
  frCodes: string[];
}

export interface Sez9ComponentState {
  esito: 'rilevato' | 'rilevato_parte' | 'non_rilevabile' | 'non_presente' | 'non_verificato' | '';
  statoDiFatto: string;
  /** Ultimo testo scritto dal generatore: se il campo è ancora uguale, non l'ha modificato il tecnico. */
  testoGenerato?: string;
  /** Testo che i dati davano quando il tecnico ha scritto o generato questo: se ora ne darebbero un altro, va riletto. */
  testoDaiDati?: string;
}

export interface Sez10NaCommitmentRow {
  id: string;
  voceFr: string;
  condizioneRientro: string;
}

export interface Sez11MatrixRowDef {
  componente: string;
  voceRilievoSez7: string;
  misuraSez8: string;
  fattoriFr: string;
  rigaPianoAutocontrollo: string;
  sez7Codes: string[];
  sez8Key: string;
  frCodes: string[];
}

export interface DisinfectionKinetics {
  agenteDisinfettante: string;
  /** `null` = non misurato: non viene sostituito con un valore tipico. */
  concentrazioneResiduo: number | null; // mg/L
  tempoContattoMinuti: number | null; // minuti
  phRilevato: number | null;
  temperaturaAcqua: number | null;
  /** Grandezze che mancano per il giudizio; vuoto se il calcolo è completo. */
  datiMancanti?: string;
  prodottoCt: number; // c * t (mg/L * min)
  frazioneAcidoIpoclorosoPercentuale: number; // % stimata HClO attivo
  condizioneInefficaciaRilevata: boolean;
  motivazioneInefficacia: string;
  raccomandazioneAzione: string;
  includiNelReport: boolean;
}

export type AnalyticalTableId =
  | 'TABELLA_6'
  | 'TABELLA_7'
  | 'TABELLA_8'
  | 'TABELLA_11'
  | 'CRITICI_PARTO_ACQUA';

export type AnalyticalCasesState = 'SI' | 'NO' | 'NON_VERIFICATO';

export type AnalyticalConfirmationState =
  | 'primo_rilievo'
  | 'confermato'
  | 'non_confermato'
  | 'NON_SPECIFICATO';

export type Table6BandId =
  | 'SINO_100'
  | 'TRA_101_1000'
  | 'TRA_1001_10000'
  | 'OLTRE_10000'
  | 'NESSUN_CAMPIONE_VALIDO';

export type Table7BandId =
  | 'SINO_1000'
  | 'TRA_1001_10000'
  | 'TRA_10001_100000'
  | 'OLTRE_100000'
  | 'NESSUN_CAMPIONE_VALIDO';

export type Table8BandId =
  | 'SINO_100'
  | 'TRA_101_1000'
  | 'OLTRE_1000'
  | 'NESSUN_CAMPIONE_VALIDO';

export type Table11BandId =
  | 'SINO_100'
  | 'TRA_101_1000'
  | 'TRA_1001_10000'
  | 'OLTRE_10000'
  | 'NESSUN_CAMPIONE_VALIDO';

export type CriticalLodBandId =
  | 'NON_RILEVABILE_LT_LOD'
  | 'RILEVATA_GE_LOD'
  | 'LOD_NON_DETERMINATO'
  | 'NESSUN_CAMPIONE_VALIDO';

export type AnalyticalBandId =
  | Table6BandId
  | Table7BandId
  | Table8BandId
  | Table11BandId
  | CriticalLodBandId;

export interface Table8SeparatedActions {
  verificaMisureControllo: string[];
  necessitaRicampionamento: {
    richiesto: boolean;
    dettaglio: string;
  };
  necessitaRevisioneValutazione: {
    richiesto: boolean;
    dettaglio: string;
  };
  sospensioneUtilizzoGestioneQualificata: {
    richiestaSospensioneImmediata: boolean;
    condizioniRiapertura?: string;
    dettaglio: string;
  };
}

export interface AnalyticalEvaluationInput {
  rows: LegionellaSamplingRow[];
  presenzaCasi?: AnalyticalCasesState | boolean;
  confermaRisultato?: AnalyticalConfirmationState | boolean;
  metodoLoDUfcL?: number | null;
}

export interface AnalyticalTableEvaluation {
  tabellaApplicata: AnalyticalTableId;
  tabellaTitolo: string;
  fasciaConcentrazione: AnalyticalBandId;
  fasciaLabel: string;
  concentrazioneMassimaRilevataUfcL: number | null;
  numeroCampioniTotali: number;
  numeroCampioniValidi: number;
  numeroCampioniInAttesa: number;
  numeroCampioniNonInterpretabili: number;
  numeroCampioniQualitativiPositivi: number;
  numeroCampioniPositivi: number;
  percentualePositivita: number;
  presenzaCasi: AnalyticalCasesState;
  confermaRisultato: AnalyticalConfirmationState;
  sogliaPrevalenzaRiferimento?: number;
  sogliaPrevalenzaSuperata: boolean;
  paritaEsattaSogliaPrevalenza?: boolean;
  valutazioneProvvisoria: boolean;
  statoValutazione: 'DEFINITIVA' | 'PROVVISORIA' | 'IN_ATTESA' | 'NON_APPLICABILE' | 'NON_DETERMINABILE';
  datiMancanti: string[];
  nonApplicabileMotivo?: string;
  richiedeValutazioneManuale: boolean;
  motivoValutazioneManuale?: string;
  esitoInterpretazione: string;
  severitaEsito:
    | 'CONFORME'
    | 'ATTENZIONE'
    | 'AZIONE_RICHIESTA'
    | 'CRITICO'
    | 'VALUTAZIONE_MANUALE'
    | 'IN_ATTESA';
  azioniControllo: string[];
  raccomandazioniTecniche: string[];
  avvertenze: string[];
  riferimentoNormativo: string;
  vascaDettaglio?: Table8SeparatedActions;
  distribuzioneFasce?: Record<string, number>;
  campioniDettaglio?: ParsedLegionellaSampleReading[];
  avvisiSogliaInterna?: InternalThresholdAlert[];
}

export interface MultiPlantAnalyticalEvaluation {
  valutazionePrincipale: AnalyticalTableEvaluation;
  valutazioniSecondarie: AnalyticalTableEvaluation[];
  notaSelezioneTabella: string;
  conflittoTabellaImpianto: boolean;
  valutazioneProvvisoria: boolean;
  datiMancanti: string[];
  avvisiSogliaInterna: InternalThresholdAlert[];
}

export interface LotPrevalenceAssessment {
  totaleCampioni: number;
  numeroCampioniEsclusi?: number;
  positiviConta: number;
  percentualePositivi: number; // %
  sogliaAttivazione: number;
  sogliaSuperata: boolean;
  tabellaApplicata: string;
  giudizioPrevalenza: string;
  azioniRichieste: string[];
  richiedeValutazioneManuale?: boolean;
  valutazioneProvvisoria?: boolean;
  datiMancanti?: string[];
  avvisiSogliaInterna?: InternalThresholdAlert[];
  analyticalEvaluation?: AnalyticalTableEvaluation;
}

export interface ThreeStageRiskNode {
  nodoId: string;
  // Fase 1 — Identificazione e Rischio Iniziale
  sistemaInteressato?: string;
  componente?: string;
  pericolo?: string;
  eventoPericoloso?: string;
  fontePericolo?: string;
  modalitaEsposizione?: string;
  evidenzaIniziale?: string;
  nomeNodo: string;
  descrizionePericolo: string;
  probabilitaIniziale: number | null;
  gravitaIniziale: number | null;
  motivazioneIniziale?: string;
  rischioIniziale: number | null;
  livelloIniziale: IstisanRiskLevel;
  // Fase 2 — Valutazione delle misure di controllo esistenti
  misuraControllo: string;
  descrizioneMisura?: string;
  evidenzaDocumentaleMisura?: string;
  evidenzaStrumentaleMisura?: string;
  ultimaVerificaMisura?: string;
  frequenzaMonitoraggioMisura?: string;
  responsabileMisura?: string;
  giudizioEfficaciaMisura?: ControlMeasureEffectiveness;
  motivazioneGiudizioMisura?: string;
  /** True solo se il giudizio EFFICACE è supportato da evidenza documentale/strumentale, data verifica e motivazione. */
  efficaciaConEvidenza?: boolean;
  misuraValidazioneAvvisi?: string[];
  /** @deprecated Campo storico mantenuto solo per migrazione; non applica abbattimenti automatici. */
  efficaciaControlloC?: number;
  // Fase 3A — Rivalutazione del rischio (attribuita manualmente dal tecnico, senza riduzioni automatiche)
  probabilitaRivalutata?: number | null;
  gravitaRivalutata?: number | null;
  motivazioneRivalutazione?: string;
  evidenzeRivalutazione?: string;
  /** Punteggio e livello rivalutato (Fase 3A) mantenuti distinti dal rischio iniziale (Fase 1) e atteso (Fase 3B). */
  rischioRivalutato?: number | null;
  livelloRivalutato?: IstisanRiskLevel;
  /** Alias di compatibilità per probabilitaRivalutata / rischioRivalutato / livelloRivalutato */
  probabilitaResidua?: number | null;
  rischioResiduo: number | null;
  livelloResiduo: IstisanRiskLevel;
  // Fase 3B — Rischio atteso dopo le azioni di miglioramento (valutazione previsionale)
  azioneMiglioramento: string;
  responsabileMiglioramento?: string;
  scadenzaMiglioramento?: string;
  statoAttuazioneMiglioramento?: ImprovementImplementationStatus;
  probabilitaPostIntervento?: number | null;
  gravitaPostIntervento?: number | null;
  motivazioneRischioAtteso?: string;
  rischioPostIntervento: number | null;
  livelloPostIntervento: IstisanRiskLevel;
  rischioAttesoNonAncoraRaggiunto?: boolean;
  // Completezza per singolo evento
  valutazioneCompleta?: boolean;
  campiMancantiValutazione?: string[];
  etichettaCompletezza?: string;
  /** Marcatore interno per gli esempi didattici: gli esempi non vanno mai inclusi nel DVR né nel Word. */
  isExample?: boolean;
  /** Evento generato dai dati raccolti: id della regola di catalogo (vracu.istisan-auto.ts). */
  sorgenteAutomatica?: string;
  /** Punteggi proposti dall'app (ISTISAN 22/32 pag. 66: supporto, mai decisione). */
  propostaAutomatica?: IstisanAutoProposal;
  /** Conferma del tecnico: vale solo finché i valori confermati non cambiano. */
  confermaTecnico?: IstisanTechnicianConfirmation;
  /** Esito del controllo sulla proposta, calcolato da recalculateThreeStageNode. */
  statoConfermaProposta?: 'NESSUNA_PROPOSTA' | 'DA_CONFERMARE' | 'CONFERMATA';
  /** Campi in cui i valori attuali differiscono dalla proposta automatica. */
  scostamentiProposta?: string[];
}

export interface IstisanAutoProposal {
  /** Testi generati con questa proposta: finché il tecnico non li cambia, si rigenerano con i dati. */
  testi?: Record<string, string>;
  generataIl: string;
  p0: number;
  g0: number;
  giudizioEfficaciaMisura: ControlMeasureEffectiveness;
  pRiv: number;
  gRiv: number;
  gAtt: number;
  /** Una riga per ciascuna regola applicata, con la fonte (pagina ISTISAN o voce dei dati raccolti). */
  regole: string[];
}

export interface IstisanTechnicianConfirmation {
  /** Valori confermati: se cambiano, la conferma decade. */
  p0: number | null;
  g0: number | null;
  giudizioEfficaciaMisura: ControlMeasureEffectiveness;
  pRiv: number | null;
  gRiv: number | null;
  confermataIl: string;
  confermataDa: string;
  /** Obbligatoria se i valori confermati differiscono dalla proposta. */
  motivazioneScostamento?: string;
}

export interface MaterialBiocideCompatibilityItem {
  materiale: string;
  biocida: string;
  compatibilita: 'COMPATIBILE' | 'COMPATIBILE_CON_LIMITI' | 'CRITICA' | 'INCOMPATIBILE';
  criticitaRilevata: string;
  raccomandazione: string;
}

export interface DiagnosticIssue {
  severity: 'ERROR' | 'WARNING';
  section: string;
  sectionId?: string; // e.g. 'sec-5', 'sec-7', 'sec-8', 'sec-9'
  message: string;
  code?: string;
  hint?: string;
  targetId?: string; // HTML element id for direct scroll/focus e.g. 'fr-FR.AF.2', 'sez7-B4'
  blocking?: boolean;
  category?: string;
}

export type CrossConsistencyStatus = 'CONFORME' | 'INCOERENZA' | 'BLOCCO' | 'NON_APPLICABILE';

export interface ReviewTarget {
  sectionId: string;
  targetId: string;
  label: string;
}

export interface CrossConsistencyCheckResult {
  id: string;
  code: string;
  title: string;
  category: 'Governance / GIDI' | 'Temperature / FR' | 'Rami Morti / Reti' | 'Impianti / Presenza' | 'Normativa / Analisi' | 'Integrità dei dati';
  status: CrossConsistencyStatus;
  blocking: boolean;
  message: string;
  hint?: string;
  sectionsInvolved: string;
  matrixComponents: string[];
  sectionId: string;
  targetId?: string;
  reviewTargets?: ReviewTarget[];
}

export interface CrossConsistencyReport {
  checks: CrossConsistencyCheckResult[];
  blockingCount: number;
  warningCount: number;
  passedCount: number;
  notApplicableCount: number;
  canDeliver: boolean;
  blockingReasons: CrossConsistencyCheckResult[];
  inconsistencies: CrossConsistencyCheckResult[];
}

export interface Section11RowCongruenceResult {
  status: 'OK' | 'INCOERENZA' | 'BLOCCO' | 'DISCORDANZA' | 'NON_COMPILATO';
  message: string;
  details: string[];
  primaryIssue?: CrossConsistencyCheckResult;
  reviewTargets?: ReviewTarget[];
}

export type UncompiledCategory = 'anagrafica' | 'non_verificato' | 'firme';

export interface UncompiledFieldItem {
  id: string;
  category: UncompiledCategory;
  categoryLabel: string;
  sectionLabel: string;
  fieldLabel: string;
  detail: string;
  step: number;
  sectionId: string;
  targetId?: string;
}

export interface VracuChecklistData {
  /** Shared by the preview, Word and PDF. Kept under its original key for saved surveys. */
  pdfExcluded?: string[];
  /** Palette, font, density, cover and confidentiality of the final report (preview, Word and PDF). */
  reportStyle?: ReportStyle;
  /** Custom order of chapters 2–13 and of their sections. Numbering follows the order. */
  reportOrder?: ReportOrder;
  /** Legacy 11-chapter selections have unrelated numbering. Retained for backup compatibility only. */
  wordExcluded?: string[];
  localSaveRevision?: number;
  excludedReportSections?: string[];
  previousSurveyId?: string;
  reviewRequestedAt?: string;
  issuedRevisions?: IssuedSurveyRevision[];
  general: GeneralData;
  structure: StructureIdentification;
  coldWater: ColdWaterSystem;
  hotWater: HotWaterSystem;
  coolingTowers: CoolingTowerSystem;
  aeraulic: AeraulicSystem;
  descrizioneLiberaImpianto: string;
  
  // Section 5
  frAnswers: Record<string, FrItemState>;
  otherPlantsPresence: {
    riuniti: PlantPresenceFourState;
    piscine: PlantPresenceFourState;
    vasche: PlantPresenceFourState;
    irrigazione: PlantPresenceFourState;
    fontane: PlantPresenceFourState;
  };
  naMotivi?: Record<string, string>;

  // Section 7
  sez7Answers: Record<string, Sez7ItemState>;

  // Section 8
  temperatureRows: TempMeasurementRow[];
  portataRows: FlowMeasurementRow[];
  filtriRows: FilterTreatmentRow[];
  disinfettanteRows: DisinfectantMeasurementRow[];
  ramiMortiRows: DeadLegRow[];
  ricircoloNonPresente?: boolean;
  ricircoloRows: RecirculationRow[];
  ricircoloFooter: {
    portataComplessiva: string;
    pompaRicircolo: 'continua' | 'temporizzata' | 'ferma' | '';
    orariTemporizzazione: string;
    valvoleBilanciamento: 'presenti' | 'assenti' | 'non_regolabili' | '';
  };
  altreMisureNonPresente?: boolean;
  altreMisureRows: OtherMeasurementRow[];
  legionellaHeader: {
    laboratorio: string;
    dataConsegna: string;
    rapportiAttesiEntro: string;
  };
  legionellaRows: LegionellaSamplingRow[];
  leadRows?: LeadSamplingRow[];

  // Section 9
  sez9Components: Record<string, Sez9ComponentState>;

  // Section 10
  annotazioniLibere: string;
  naCommitments: Sez10NaCommitmentRow[];
  firme: {
    tecnicoNome: string;
    tecnicoData: string;
    tecnicoFirmaDataUrl: string;
    referenteNome: string;
    referenteData: string;
    referenteFirmaDataUrl: string;
  };

  // ISTISAN 22/32 - D.Lgs. 18/2023 Risk parameters
  istisanOverride?: {
    attivaOverride: boolean;
    probabilita?: number;
    gravita?: number;
    motivo: string;
  };
  istisanAssessment?: IstisanRiskAssessment;

  surveyId?: string;
  photos?: VracuPhoto[];

  // Cinetica di disinfezione c*t e pH (Sez. 8.4)
  disinfectionKinetics?: DisinfectionKinetics;

  // Matrice del rischio a 3 stadi (PSA / ISTISAN 22/32)
  threeStageRiskNodes?: ThreeStageRiskNode[];
  /** Matrice P × G non applicata: motivata in relazione, oppure riquadro omesso. */
  matriceIstisan?: { scelta?: 'motivata' | 'omessa'; motivazione?: string };

  // Azioni correttive selezionate per il piano d'intervento e report finale
  selectedCorrectiveActions?: SelectedCorrectiveAction[];
  reportCorrectiveActions?: SelectedCorrectiveAction[]; // issuance snapshot, not an editable selection

  // Calcolatore automatico numero punti di campionamento (LG 2015 / ISTISAN 22-32 / D.Lgs. 18/2023)
  samplingCalculator?: SamplingCalculatorConfig;

  // Check-list verifica manutenzione valvole termostatiche (TMV) e miscelatori (Sez. 8-ter)
  tmvAudit?: TmvAuditData;

  // Rilievo strutturato della rete: consegna, colonne, zone e punti d'uso, connessioni (ISTISAN 22/32 § 5.4.2)
  rilievoImpianto?: PlantSurvey;

  // Esposizione dei lavoratori (D.Lgs. 81/2008, Titolo X): dati forniti dal datore di lavoro
  esposizioneLavoratori?: WorkerExposure;

  // Scheda di campo: punti di campionamento e terminali esaminati, collegati alle righe di Sez. 8
  schedaCampo?: FieldSheet;

  /**
   * Ultima nota scritta dalle regole automatiche per ogni voce (chiave 'fr:' o 's7:' + codice).
   * Serve a togliere un «NO» automatico quando la misura che lo causava viene corretta.
   */
  noteAutomatiche?: Record<string, string>;

  /** «N.A.» compilati da un'assenza già dichiarata (chiave 'fr:', 's7:' o 's9:' + codice): si ritirano se la dichiarazione cambia. */
  risposteDichiarate?: Record<string, string>;

  /** Testo dei suggerimenti applicati con un tocco (stesse chiavi): se la misura o la dichiarazione cambia, la risposta si aggiorna o si riapre. */
  noteSuggerite?: Record<string, string>;

  /** Risposte date dal tecnico prima che l'impianto fosse escluso o rimesso in verifica (stesse chiavi), da riconfermare. */
  risposteArchiviate?: Record<string, { risposta: string; nota: string }>;

  /** Proposte di azione respinte: codice del catalogo → rilievi presenti al momento del rifiuto. */
  azioniRespinte?: Record<string, string[]>;

  /** Gravità modificate dal tecnico: chiave della criticità → scelta motivata (vracu.severity.ts). */
  gravitaCriticita?: Record<string, FindingSeverityChoice>;

  /** Schede unite o rinominate dal tecnico. Un rilievo assente da qui ha una scheda propria (vracu.cards.ts). */
  schedeCriticita?: CriticalityGroup[];
  /** Unioni proposte che il tecnico ha rifiutato. */
  unioniRespinte?: string[];

  // Testi personalizzati dal tecnico nelle anteprime ed esportazioni Relazione Word / Report A4-PDF-HTML
  reportTextOverrides?: ReportTextOverrides;

  lastSavedTimestamp?: string;
}

export interface WorkerJob {
  id: string;
  mansione: string;
  addetti: string;
  attivita: string;
  misure: string;
}

export interface WorkerExposure {
  datoreLavoro: string;
  rspp: string;
  medicoCompetente: string;
  rls: string;
  dvrRiferimento: string;
  dvrData: string;
  dvrLegionella: FourState;
  formazione: FourState;
  mansioni: WorkerJob[];
  note: string;
}

export type ReportTextScope = 'word' | 'report';

export interface ReportTextOverrides {
  word?: Record<string, string>;
  report?: Record<string, string>;
  updatedAt?: string;
}

export type TmvDeviceType =
  | 'centralizzato'
  | 'sotto_lavabo'
  | 'doccia_miscelatore'
  | 'gruppo_termostatico_reparto'
  | 'altro';

export interface TmvChecklistItemDef {
  id: string;
  code: string;
  title: string;
  description: string;
  severityWeight: 1 | 2 | 3;
  normativeRef: string;
  matrixDomain: 'microbiologico' | 'fisico' | 'gestionale';
}

export interface TmvChecklistItemState {
  id: string;
  risposta: FourState;
  note: string;
  dataVerifica?: string;
}

export interface TmvDeviceRow {
  id: string;
  ubicazione: string;
  tipologia: TmvDeviceType;
  tempAcsMonteC: string;
  tempAfsMonteC: string;
  tempMiscelataC: string;
  lunghezzaTrattoValleM: string;
  valvoleRitegno: FourState;
  puliziaFiltri: FourState;
  testFailSafe: FourState;
  dataUltimaManutenzione: string;
  note: string;
}

export interface TmvAuditData {
  presente: FourState;
  naMotivo?: string;
  checklist: Record<string, TmvChecklistItemState>;
  devices: TmvDeviceRow[];
  noteGenerali?: string;
}

export type TmvRiskLevel = 'BASSO' | 'MEDIO' | 'ALTO' | 'NON_VERIFICATO' | 'NON_PRESENTE';

export interface TmvDeviceEvaluation {
  id: string;
  ubicazione: string;
  esito: 'CONFORME' | 'ATTENZIONE' | 'CRITICO' | 'DA_COMPILARE';
  anomalie: string[];
}

export interface TmvMaintenanceEvaluation {
  presente: FourState;
  totalChecklistItems: number;
  siCount: number;
  noCount: number;
  naCount: number;
  unverifiedCount: number;
  noCodes: string[];
  deviceCount: number;
  conformingDevices: number;
  attentionDevices: number;
  criticalDevices: number;
  deviceEvaluations: TmvDeviceEvaluation[];
  rischioTmvLivello: TmvRiskLevel;
  rischioTmvLabel: string;
  deltaProbPoints: number;
  bumpGravityToFive: boolean;
  bioImpacts: string[];
  fisImpacts: string[];
  gestImpacts: string[];
  recommendedActionIds: string[];
  correlationSummary: string;
}

export type SamplingPlanCategory = 'minimo' | 'raccomandato' | 'aggiuntivo';
export type SamplingPointRole = 'minimo_impianto' | 'sentinella' | 'speciale' | 'tecnico';
export type SamplingPointStatus = 'programmato' | 'eseguito' | 'escluso';

export interface CustomSamplingPointInput {
  id: string;
  codice?: string;
  sistema: 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'ALTRO';
  ubicazione: string;
  circuito: 'ACS' | 'AFS' | '';
  tipologiaPrelievo: 'primo_getto' | 'dopo_scorrimento';
  configurazione: 'con_terminale' | 'senza_terminale';
  parametroRicercato: 'legionella_spp' | 'legionella_pneumophila_sg1' | 'legionella_pneumophila_sg2_14';
  limiteRiferimento: string;
  motivazione: string;
  fonteNormativaTecnica?: string;
  noteTecnico?: string;
}

export interface SamplingPointTechnicianOverride {
  escluso?: boolean;
  motivoEsclusione?: string;
  noteTecnico?: string;
}

export interface SamplingCalculatorConfig {
  usaParametriAutomatici: boolean;
  numeroImpiantiAcs: number;
  numeroBollitoriAcs: number;
  reteRicircoloPresente: boolean;
  numeroColonneRicircolo: number;
  numeroImpiantiAfs: number;
  numeroSerbatoiAfs: number;
  postiLetto: number;
  numeroUnitaCamere: number;
  numeroPiani: number;
  repartiCriticiPresenti: boolean;
  numeroTorriEvaporative: number;
  numeroUtaAcqua: number;
  numeroVascheIdromassaggio: number;
  numeroRiunitiPiscineFontane: number;
  copriTutteColonne: boolean;
  includiPuntiCriticiRilievi: boolean;
  includiPiomboDls18: boolean;
  noteMetodologiche?: string;
  /** Punti aggiuntivi definiti dal tecnico con motivazione esplicita */
  puntiAggiuntiviTecnico?: CustomSamplingPointInput[];
  /** Override per esclusioni motivate e note del tecnico sui singoli punti (chiave: point.id) */
  overridePuntiTecnico?: Record<string, SamplingPointTechnicianOverride>;
}

export interface RecommendedSamplingPoint {
  id: string;
  codice: string;
  sistema: string;
  ubicazione: string;
  categoria: 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'CRITICITA';
  categoriaLabel: string;
  /** Distinzione fondamentale: 'minimo' (fonte normativa/tecnica), 'raccomandato' (linea guida), 'aggiuntivo' (tecnico) */
  categoriaPiano: SamplingPlanCategory;
  /** Distinzione tra punto minimo d'impianto (mandata/ricircolo/fondo) e punto sentinella (terminale rappresentativo) */
  ruoloPunto: SamplingPointRole;
  etichettaPunto: string;
  circuito: 'ACS' | 'AFS' | '';
  tipologiaPrelievo: 'primo_getto' | 'dopo_scorrimento';
  configurazione: 'con_terminale' | 'senza_terminale';
  parametroRicercato: 'legionella_spp' | 'legionella_pneumophila_sg1' | 'legionella_pneumophila_sg2_14';
  limiteRiferimento: string;
  /** True SOLO se categoriaPiano === 'minimo' (espressamente richiesto dalla fonte) */
  obbligatorioNorma: boolean;
  motivazione: string;
  fonteNormativaTecnica: string;
  /** Stato operativo: 'programmato' | 'eseguito' | 'escluso' */
  stato: SamplingPointStatus;
  motivoEsclusione?: string;
  noteTecnico: string;
  isCustomTecnico?: boolean;
}

export interface SamplingCalculationLine {
  id: string;
  categoria: 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'CRITICITA' | 'PIOMBO';
  categoriaPiano: SamplingPlanCategory;
  titolo: string;
  formula: string;
  punti: number;
  riferimentoNormativo: string;
  obbligatorio: boolean;
}

export type SamplingRegime = 'SOLO_ACS' | 'SOLO_AFS' | 'ACS_E_AFS' | 'SPECIALE';

export interface SamplingQuickSummaryItem {
  id: string;
  zonaOPunto: string;
  puntiElenco: string[];
  regime: SamplingRegime;
  regimeLabel: string;
  puntiAcs: number;
  puntiAfs: number;
  puntiSpeciali: number;
  puntiPb: number;
  totalePunti: number;
  indicazioneOperativa: string;
}

export interface SamplingGlobalSummary {
  regimeGlobale: 'ACS_E_AFS' | 'SOLO_ACS' | 'SOLO_AFS' | 'NESSUNO';
  titoloRegimeGlobale: string;
  descrizioneRegimeGlobale: string;
  zoneSoloAcs: number;
  puntiSoloAcs: number;
  zoneSoloAfs: number;
  puntiSoloAfs: number;
  puntiSoloAfsPb: number;
  zoneEntrambiAcsAfs: number;
  puntiEntrambiAcs: number;
  puntiEntrambiAfs: number;
  zoneSpeciali: number;
  puntiSpeciali: number;
  vociRiepilogo: SamplingQuickSummaryItem[];
}

export interface SamplingPointsPlan {
  effectiveInputs: SamplingCalculatorConfig;
  /** True se in modalità automatica mancano dati di configurazione impianto essenziali in Sez. 3 */
  configurazioneIncompleta: boolean;
  campiConfigurazioneIncompleti: string[];
  /** Stato impianti rilevati */
  impiantiAssenti: boolean;
  minimoNormativoAcs: number;
  estensioniDimensioneAcs: number;
  totaleAcs: number;
  minimoNormativoAfs: number;
  estensioniDimensioneAfs: number;
  totaleAfs: number;
  totaleImpiantiSpeciali: number;
  totaleCriticitaRilievi: number;
  /** 1. Numero minimo effettivamente previsto dalla fonte (punti attivi, al netto di eventuali esclusioni) */
  totaleMinimoNormativo: number;
  /** Minimo teorico dalla fonte prima di eventuali esclusioni motivate del tecnico */
  totaleMinimoFonteTeorico: number;
  /** 2. Campioni raccomandati dalla linea guida (in aggiunta al minimo, attivi) */
  totaleRaccomandatoAggiuntivo: number;
  /** 3. Campioni aggiuntivi individuati dal tecnico con motivazione (attivi) */
  totaleAggiuntiviTecnico: number;
  /** Totale punti esclusi con motivazione dal tecnico */
  totaleEsclusi: number;
  /** Totale punti attivi nel piano (minimo + raccomandato + aggiuntivo tecnico). Alias retrocompatibile di totalePianificatiAttivi */
  totaleConsigliato: number;
  totalePianificatiAttivi: number;
  /** Distinzione ruolo: punti minimi d'impianto (mandata, ricircolo, fondo accumuli/serbatoi) vs punti sentinella */
  totalePuntiMinimiImpianto: number;
  totalePuntiSentinella: number;
  puntiPiomboConsigliati: number;
  motivazionePiombo: string;
  tabellaApplicata: string;
  frequenzaMonitoraggio: string;
  motivazioneFrequenza: string;
  /** Cadenza minima indicata dalla fonte, se esiste. */
  frequenzaMinima: string;
  /** Intervallo in mesi per lo scadenzario; null se non determinabile. */
  frequenzaMesi: number | null;
  /** Righe inserite/pianificate nella elenco dei campioni (possono essere ancora in attesa di prelievo) */
  puntiInseritiSez88: number;
  /** Campioni effettivamente prelevati (con temperatura, valore rilevato o esito definitivo) */
  campioniRealmentePrelevati: number;
  /** Campioni con referto analitico compilato */
  campioniConReferto: number;
  /** Punti del piano nello stato 'eseguito' */
  puntiPianoEseguiti: number;
  /** Punti del piano nello stato 'programmato' */
  puntiPianoProgrammati: number;
  puntiPiomboInseritiSez88: number;
  coperturaPercentuale: number;
  coperturaEseguitiPercentuale: number;
  scostamentoMinimo: number;
  scostamentoConsigliato: number;
  vociCalcolo: SamplingCalculationLine[];
  puntiConsigliati: RecommendedSamplingPoint[];
  avvertenzeNormative: string[];
  riepilogoRapido: SamplingGlobalSummary;
}

export type CorrectiveActionCategory =
  | 'afs'
  | 'acs'
  | 'terminali'
  | 'disinfezione'
  | 'speciali'
  | 'gestione';

export type CorrectiveActionPriority = 'Alta / Urgente' | 'Media' | 'Ordinaria';

export interface CorrectiveActionCatalogItem {
  id: string;
  category: CorrectiveActionCategory;
  categoryLabel: string;
  title: string;
  description: string;
  defaultPriorita: CorrectiveActionPriority;
  defaultScadenza: string;
  defaultEvidenza: string;
  /** Come si verifica che l'intervento abbia avuto effetto, distinto dalla prova di averlo eseguito. */
  defaultVerifica: string;
  /** Pagina della fonte che sostiene l'azione, oppure `NO_SOURCE`. */
  fonte: string;
  /** Cadenza della misura mitigante, quando può bastare da sola a gestire una criticità. */
  defaultFrequenza?: string;
  /** Voce delle versioni precedenti che riuniva più ambiti: se è già in piano, copre anche questa. */
  sostituisce?: string;
  /** Voce riunita delle versioni precedenti: resta leggibile nelle pratiche salvate, non viene più proposta. */
  superata?: boolean;
}

/** `grave` si legge «Alta» nell'app e nella relazione. */
export type FindingSeverity = 'grave' | 'media' | 'bassa';

/** Gravità scelta dal tecnico al posto di quella dei criteri. Vale con il motivo e finché il rilievo resta lo stesso. */
export interface FindingSeverityChoice {
  livello: FindingSeverity;
  motivo: string;
  /** Serbatoi e bollitori: perché l'effetto dell'attività alternativa è almeno equivalente. */
  equivalenza?: string;
  rilievo: string;
}

/** Rilievi che il tecnico gestisce in una sola scheda perché hanno la stessa causa. */
export interface CriticalityGroup {
  /** Chiavi dei rilievi. */
  rilievi: string[];
  titolo?: string;
  /** Testo del primo rilievo quando il titolo è stato scritto: se cambia, il titolo non vale più. */
  base?: string;
}

/** Rilievo che giustifica un'azione correttiva. */
export interface ActionOrigin {
  key: string;
  impianto: string;
  label: string;
}

export interface ReportFindingRef {
  key: string;
  code: string;
  source: string;
  title: string;
  responsible: string;
  deadline: string;
}

export interface SelectedCorrectiveAction {
  id: string;
  catalogId?: string;
  category: CorrectiveActionCategory | 'custom';
  title: string;
  description: string;
  priorita: CorrectiveActionPriority;
  responsabile: string;
  scadenza: string;
  evidenzaChiusura: string;
  /** Criterio di verifica dell'efficacia. Assente nelle azioni salvate prima della sua introduzione. */
  verificaEfficacia?: string;
  /** Cadenza della misura mitigante. */
  frequenza?: string;
  /** Rilievi presenti quando il tecnico ha confermato l'azione. */
  origini?: ActionOrigin[];
  /** Il tecnico l'ha scelta o riconfermata senza un rilievo che la proponesse. */
  senzaRilievi?: boolean;
  /** Criticità che il tecnico ha collegato a questa azione (vracu.findings.ts). */
  gestisce?: string[];
  /** Criticità per cui il tecnico ha approvato l'azione come misura mitigante: riduce il rischio, non le risolve. */
  mitiga?: string[];
  isCustom?: boolean;
  findingRefs?: ReportFindingRef[]; // only projected into report snapshots
}

export interface VracuPhoto {
  id: string;
  dataUrl: string; // base64 encoded compressed image
  caption: string;
  sectionRef: string; // 'sez1', 'sez7_A', 'sez7_B', 'sez7_C', 'sez7_D', 'sez7_E', 'sez7_F', 'sez9', 'generale'
  componentLabel: string;
  timestamp: string;
}

export type VracuTemplateType = 'sanitaria_rsa' | 'recettivo_hotel' | 'terziario_uffici';

export interface ArchivedSurveySummary {
  id: string;
  denominazione: string;
  committente: string;
  dataSopralluogo: string;
  tecnico: string;
  lastSavedTimestamp: string;
  riskSummary: {
    afLevel: string;
    acLevel: string;
    tcLevel?: string;
    iaLevel?: string;
    istisanLevel: string;
  };
  errorsCount: number;
  warningsCount: number;
  photosCount: number;
}

export interface VracuSnapshot {
  id: string;
  timestamp: string;
  formattedTime: string;
  denominazione: string;
  committente: string;
  tecnico: string;
  dataSopralluogo: string;
  data: VracuChecklistData;
  sizeKb: number;
  trigger: 'auto_periodico' | 'manuale' | 'ripristino' | 'import' | 'demo';
}

export interface CloudSurveySummary {
  id: string;
  revision: number;
  denominazione: string;
  indirizzoCompleto?: string;
  committente?: string;
  tecnico?: string;
  dataSopralluogo?: string;
  lastSavedTimestamp: string;
  summary?: string;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface AlertThresholdsPreferences {
  acsErogazioneMinC: number;
  acsRicircoloMinC: number;
  acsAccumuloMinC: number;
  afsMaxC: number;
  legionellaOrdinarioUfcL: number;
  legionellaCriticoUfcL: number;
  updatedAt?: string;
}


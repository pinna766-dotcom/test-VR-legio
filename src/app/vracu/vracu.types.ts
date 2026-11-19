export type FourState = 'SI' | 'NO' | 'NA' | 'NON_VERIFICATO' | '';
export type TriState = FourState;
export type LeadPipeState = 'accertata' | 'sospetta' | 'esclusa' | 'NA' | 'NON_VERIFICATO' | 'SI_ACCERTATA' | 'SOSPETTA' | 'NO_ESCLUSA' | '';
export type PlantPresenceFourState = 'presente' | 'assente' | 'na' | 'non_verificato' | '';

export type RiskLevel = 'VERDE' | 'GIALLO' | 'ROSSO' | 'NON_PRESENTE' | 'NON_VALUTABILE';

export type IstisanRiskLevel = 'BASSO' | 'MEDIO' | 'ALTO';

export interface IstisanHazardVector {
  id: 'microbiologico' | 'chimico' | 'fisico' | 'gestionale';
  title: string;
  description: string;
  score: number; // 1 to 5
  level: IstisanRiskLevel;
  criticalPoints: string[];
}

export interface IstisanRiskAssessment {
  probabilitaCalcolata: number; // 1 - 5
  gravitaCalcolata: number;     // 1 - 5
  probabilitaEffettiva: number; // 1 - 5 (con override se impostato)
  gravitaEffettiva: number;     // 1 - 5 (con override se impostato)
  hasOverride: boolean;
  motivoOverride: string;
  punteggioRischio: number;     // P * G (1 - 25)
  livelloRischio: IstisanRiskLevel;
  livelloLabel: string;        // 'Rischio Basso (1 - 6)', 'Rischio Medio (7 - 12)', 'Rischio Alto (13 - 25)'
  badgeClass: string;
  azioniPrescritte: string[];
  giudizioSintetico: string;
  pericoli: IstisanHazardVector[];
  isPreliminare?: boolean;
  tmvEvaluation?: TmvMaintenanceEvaluation;
}

export interface RiskEvaluation {
  siCount: number;
  noCount: number;
  naCount: number;
  unansweredCount: number;
  totalItems: number;
  noCodes: string[];
  level: RiskLevel;
  levelLabel: string; // '1 / 3 verde', '2 / 3 giallo', '3 / 3 rosso'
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

export type PriorityClass = 'CLASSE_A' | 'CLASSE_B' | 'CLASSE_C' | 'CLASSE_D' | 'CLASSE_E' | '';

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
  tabellaRiferimento?: 'TABELLA_6' | 'TABELLA_7' | 'TABELLA_8' | 'TABELLA_11' | 'LIMITE_100_UFCL' | '';
  repartiCriticiPartoAcqua?: FourState;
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
  grandezza: string;
  valoreRilevato: string;
  puntoNote: string;
}

export interface LegionellaSamplingRow {
  id: string;
  puntoPrelievo: string;
  circuito: 'ACS' | 'AFS' | '';
  tipologiaPrelievo: 'primo_getto' | 'dopo_scorrimento' | '';
  tempPrelievo: string;
  configurazione: 'con_terminale' | 'senza_terminale' | '';
  parametroRicercato?: 'legionella_pneumophila_sg1' | 'legionella_pneumophila_sg2_14' | 'legionella_spp' | '';
  valoreRilevato?: string; // UFC/L
  limiteRiferimento?: string; // e.g. < 1000 UFC/L, < 100 UFC/L
  esitoConformita?: 'conforme' | 'superamento' | 'in_attesa' | '';
}

export interface LeadSamplingRow {
  id: string;
  puntoPrelievo: string;
  circuito: 'AFS' | 'ACS' | '';
  tempoRistagnoOre: string; // e.g. "4h", "8h", "notturno (> 8h)"
  valoreRilevatoUgL: string; // µg/L
  limiteUgL: string; // predefinito "10 µg/L" (D.Lgs. 18/2023)
  esitoConformita: 'conforme' | 'superamento' | 'in_attesa' | '';
  noteAzioni: string;
}

export interface LeadSamplingAssessment {
  totaleCampioni: number;
  campioniConformi: number;
  campioniSuperamento: number;
  esitoGlobale: 'CONFORME' | 'SUPERAMENTO' | 'NESSUN_CAMPIONE';
  dettagliCritici: string[];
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
  concentrazioneResiduo: number; // mg/L
  tempoContattoMinuti: number; // minuti
  phRilevato: number;
  temperaturaAcqua: number;
  prodottoCt: number; // c * t (mg/L * min)
  frazioneAcidoIpoclorosoPercentuale: number; // % stimata HClO attivo
  condizioneInefficaciaRilevata: boolean;
  motivazioneInefficacia: string;
  raccomandazioneAzione: string;
  includiNelReport: boolean;
}

export interface LotPrevalenceAssessment {
  totaleCampioni: number;
  positiviConta: number;
  percentualePositivi: number; // %
  sogliaAttivazione: number;
  sogliaSuperata: boolean;
  tabellaApplicata: string;
  giudizioPrevalenza: string;
  azioniRichieste: string[];
}

export interface ThreeStageRiskNode {
  nodoId: string;
  nomeNodo: string;
  descrizionePericolo: string;
  probabilitaIniziale: number;
  gravitaIniziale: number;
  rischioIniziale: number;
  livelloIniziale: 'BASSO' | 'MEDIO' | 'ALTO';
  misuraControllo: string;
  efficaciaControlloC: number;
  probabilitaResidua?: number;
  rischioResiduo: number;
  livelloResiduo: 'BASSO' | 'MEDIO' | 'ALTO';
  azioneMiglioramento: string;
  probabilitaPostIntervento?: number;
  rischioPostIntervento: number;
  livelloPostIntervento: 'BASSO' | 'MEDIO' | 'ALTO';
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

  // Azioni correttive selezionate per il piano d'intervento e report finale
  selectedCorrectiveActions?: SelectedCorrectiveAction[];

  // Calcolatore automatico numero punti di campionamento (LG 2015 / ISTISAN 22-32 / D.Lgs. 18/2023)
  samplingCalculator?: SamplingCalculatorConfig;

  // Check-list verifica manutenzione valvole termostatiche (TMV) e miscelatori (Sez. 8-ter)
  tmvAudit?: TmvAuditData;

  lastSavedTimestamp?: string;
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
  suggestedThreeStageP0: number;
  suggestedThreeStageC: 1 | 2 | 3;
  bioImpacts: string[];
  fisImpacts: string[];
  gestImpacts: string[];
  recommendedActionIds: string[];
  correlationSummary: string;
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
}

export interface RecommendedSamplingPoint {
  id: string;
  codice: string;
  categoria: 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'CRITICITA';
  categoriaLabel: string;
  etichettaPunto: string;
  circuito: 'ACS' | 'AFS' | '';
  tipologiaPrelievo: 'primo_getto' | 'dopo_scorrimento';
  configurazione: 'con_terminale' | 'senza_terminale';
  parametroRicercato: 'legionella_spp' | 'legionella_pneumophila_sg1' | 'legionella_pneumophila_sg2_14';
  limiteRiferimento: string;
  obbligatorioNorma: boolean;
  motivazione: string;
}

export interface SamplingCalculationLine {
  id: string;
  categoria: 'ACS' | 'AFS' | 'IMPIANTI_SPECIALI' | 'CRITICITA' | 'PIOMBO';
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
  minimoNormativoAcs: number;
  estensioniDimensioneAcs: number;
  totaleAcs: number;
  minimoNormativoAfs: number;
  estensioniDimensioneAfs: number;
  totaleAfs: number;
  totaleImpiantiSpeciali: number;
  totaleCriticitaRilievi: number;
  totaleMinimoNormativo: number;
  totaleConsigliato: number;
  puntiPiomboConsigliati: number;
  motivazionePiombo: string;
  tabellaApplicata: string;
  frequenzaMonitoraggio: string;
  motivazioneFrequenza: string;
  puntiInseritiSez88: number;
  puntiPiomboInseritiSez88: number;
  coperturaPercentuale: number;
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
  isCustom?: boolean;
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


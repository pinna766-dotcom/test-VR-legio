import { createSelectedActionFromCatalog } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, VRACU_SCHEMA } from './vracu.constants';
import { buildComponentStatoDiFattoContext, createInitialChecklistData, type Sez9Esito } from './vracu.logic';
import type { FourState, VracuChecklistData } from './vracu.types';

/** Pratica inventata per le prove: piccola palestra con un boiler elettrico il cui fondo non è misurabile. */
export function gymSurvey(): VracuChecklistData {
  const d = createInitialChecklistData();
  const s7 = (codes: string, risposta: FourState, note = '') => {
    for (const cod of codes.split(' ')) d.sez7Answers[cod] = { risposta: risposta as 'SI', rilievoStatoDiFatto: note };
  };
  const fr = (codes: string, risposta: FourState, note = '') => { for (const c of codes.split(' ')) d.frAnswers[c] = { risposta: risposta as 'SI', note }; };
  d.surveyId = 'prova-palestra';
  Object.assign(d.general, { denominazione: 'Palestra di esempio', indirizzoCompleto: 'Via di prova 1', committente: 'Committente di esempio',
    tecnico: 'Tecnico di esempio', referente: 'Referente di esempio', dataSopralluogo: '2026-12-01', oraInizio: '10:00', oraFine: '12:00' });
  Object.assign(d.structure, { sottotipoPrioritario: 'altra_collettiva', classePriorita: 'CLASSE_D', classePrioritaConfermata: true,
    periodoEsercizio: 'annuale', pianoGestione: 'SI', registroIgiene: 'SI', valutazioneEffettuata: 'NO', localiPrioritari: 'NO', utenzaFragile: 'NO', sistemaDisinfezione: 'NO' });
  Object.assign(d.coldWater, { fonte: 'rete_municipale', serbatoiRaccolta: 'NO', presenzaTubazioniPiombo: 'esclusa' });
  Object.assign(d.hotWater, { modalitaProduzione: 'boiler_elettrico', bollitoriAccumuloPresenti: 'SI', numeroBollitori: '1', capacitaTotale: '80',
    bollitoriIsolati: 'SI', collegamentoBollitori: 'SERIE', disinfezioneSemestraleBollitori: 'NO', reteRicircoloPresente: 'NO', presenzaTubazioniPiombo: 'esclusa' });
  d.ricircoloNonPresente = true;
  d.coolingTowers.presente = 'NO';
  d.aeraulic.presente = 'NO';
  for (const k of Object.keys(d.otherPlantsPresence) as (keyof typeof d.otherPlantsPresence)[]) d.otherPlantsPresence[k] = 'assente';

  const noTank = 'Nessun serbatoio di accumulo AFS (dichiarato in Sez. 3.1)', noLoop = 'Rete di ricircolo ACS assente (dichiarato in Sez. 3.2)';
  s7('A1 A6 A8 B1 B2 B3 B6 B11 C9 D1 D2 D9 F1 F2 F3 F4 F5 F7 F9 F10', 'SI');
  s7('F6', 'SI', 'N.A');
  s7('A9 A10', 'NA', noTank);
  s7('A11', 'NO', 'Disconnettore non installato al punto di consegna');
  s7('B4', 'NO', 'Nessun pozzetto, termometro o valvola che permetta la misura al fondo dell’accumulo; Fondo dell’accumulo non accessibile per la misura');
  s7('B5', 'NO', 'Misura non eseguibile perché il fondo dell’accumulo non è accessibile: rispetto dei 60 °C non dimostrato');
  s7('B7', 'NO', noLoop);
  s7('B8', 'NA', noLoop);
  s7('B9', 'NA', 'Scambiatori non presenti');
  s7('B10', 'NA', 'Miscelatori termostatici assenti');
  s7('B12', 'NO', 'Nessun documento attesta spurgo e disinfezione semestrale degli accumuli ACS');
  s7('B13', 'NO', 'Accumuli ACS senza boccaporto o flangia di ispezione');
  s7('B14', 'NO', 'Accumuli ACS senza valvole di sezionamento');
  s7('C1 C2 C3 C4 C5 C6 C7 C8 C10 D7 F11', 'NA', 'N.A');
  s7('D3', 'NO', 'Mancanza evidenza documentale');
  s7('D4', 'NA', 'N.A; Terminali elettronici non presenti');
  s7('D8 F8', 'NA', 'Nessun locale prioritario');
  s7('E1 E2 E3 E4 E5 E6', 'NA', 'N.A; Impianti aeraulici assenti');
  s7('E7 E8', 'NA', 'N.A; Torri e condensatori evaporativi assenti');
  s7('E9', 'NA', 'Nessun impianto che produce aerosol');
  s7('E10', 'NA', 'Impianto di irrigazione assente');
  s7('E11', 'NA', 'Fontane, vasche idromassaggio, riuniti odontoiatrici e piscine assenti');

  fr('FR.AF.2 FR.AF.3 FR.AF.4 FR.AF.5 FR.AC.3 FR.AC.4 FR.AC.5 FR.AC.6', 'SI');
  fr('FR.AF.1 FR.AF.6', 'NA', noTank);
  fr('FR.AC.1', 'NO', 'Spurgo regolare dalla valvola di fondo non effettuato');
  fr('FR.AC.2', 'NO', 'Disinfezione almeno semestrale degli accumuli ACS non effettuata e nessuna azione di controllo alternativa adeguata');
  fr('FR.AC.7', 'NO', 'Temperatura al fondo dell’accumulo non misurabile: superamento dei 60 °C non dimostrato; Temperatura di stoccaggio non misurabile perché il fondo dell’accumulo non è accessibile: rispetto dei 60 °C non dimostrato');
  fr('FR.TC.1 FR.TC.2 FR.TC.3 FR.IA.1 FR.IA.2 FR.RO FR.PI FR.VI FR.IR FR.FO', 'NA');

  [['Soffione doccia spogliatoio uomini', '58'], ['Soffione doccia spogliatoio donne', '60']].forEach(([name, acs], i) => {
    d.temperatureRows[i] = { ...d.temperatureRows[i], puntoControllo: name, tempAcs: acs, tempAfs: '19', tempoScorrimento: '120', oraRilievo: '10:00' };
    d.portataRows[i] = { ...d.portataRows[i], terminale: name, linea: 'ACS', portataSingola: '8', portataContemporanea: '8', esito: 'rilevato' };
    d.disinfettanteRows[i] = { ...d.disinfettanteRows[i], puntoMisura: name, disinfettanteResiduo: '0,1', ph: '7,4', conducibilita: '380', torbiditaAspetto: 'limpida' };
  });
  for (const id of ['AC-ACS-01', 'AC-ACS-05', 'AC-TERM-01', 'AC-GEST-03', 'AC-GEST-04']) {
    d.selectedCorrectiveActions = [...(d.selectedCorrectiveActions || []),
      createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find(a => a.id === id)!, d)];
  }
  const esiti: Record<string, Sez9Esito> = { portata: 'rilevato', clorocopertura: 'rilevato_parte', accumuli_acs: 'rilevato', terminali: 'rilevato', temperature: 'rilevato', rami_morti: 'non_presente', ricircolo_acs: 'non_presente',
    scambiatori: 'non_presente', filtri: 'non_presente', addolcitori: 'non_presente', uta_umidificazione: 'non_presente', torri_evaporative: 'non_presente' };
  return withGeneratedStates(d, esiti);
}

/** Scrive lo stato di fatto di ogni scheda come fa il pulsante «Genera». */
export function withGeneratedStates(d: VracuChecklistData, esiti?: Record<string, Sez9Esito>): VracuChecklistData {
  for (const { id } of VRACU_SCHEMA.section9) {
    if (esiti && !esiti[id]) continue;
    const ctx = buildComponentStatoDiFattoContext(d, id, esiti?.[id]);
    d.sez9Components[id] = { esito: ctx.esitoTesto, statoDiFatto: ctx.deterministicParagraph, testoGenerato: ctx.deterministicParagraph, testoDaiDati: ctx.deterministicParagraph };
  }
  return d;
}

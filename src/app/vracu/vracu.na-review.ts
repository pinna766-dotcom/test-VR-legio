import { VRACU_SCHEMA } from './vracu.constants';
import { isNaState } from './vracu.labels';
import { observationReportId } from './vracu.pdf-assessment';
import type { VracuChecklistData } from './vracu.types';

export interface NaResponse {
  id: string;
  label: string;
  reason: string;
  sectionId: string;
  step: number;
  targetId?: string;
  reportId: string;
}

// La barra rapida e la scheda dell'impianto registrano la stessa decisione.
function plantFields(d: VracuChecklistData) {
  const other = d.otherPlantsPresence;
  return [
    { id: 'ct_presente', alias: 'plant_torri', label: 'Torri evaporative', value: d.coolingTowers.presente,
      prefix: 'FR.TC.', component: 'torri_evaporative', target: 'field-ct-presente' },
    { id: 'uta_presente', alias: 'plant_aeraulici', label: 'Impianti aeraulici (UTA)', value: d.aeraulic.presente,
      prefix: 'FR.IA.', component: 'uta_umidificazione', target: 'field-uta-presente' },
    { id: 'plant_riuniti', label: 'Riuniti odontoiatrici', value: other?.riuniti, prefix: 'FR.RO' },
    { id: 'plant_piscine', label: 'Piscine', value: other?.piscine, prefix: 'FR.PI' },
    { id: 'plant_vasche', label: 'Vasche idromassaggio', value: other?.vasche, prefix: 'FR.VI' },
    { id: 'plant_irrigazione', label: 'Impianti di irrigazione', value: other?.irrigazione, prefix: 'FR.IR' },
    { id: 'plant_fontane', label: 'Fontane ornamentali', value: other?.fontane, prefix: 'FR.FO' }
  ];
}

/** Raccoglie le risposte attive. Il filtro dei capitoli si applica al reportId in fase di verifica. */
export function collectNaResponses(data: VracuChecklistData): NaResponse[] {
  const result: NaResponse[] = [];
  const { structure: s, coldWater: c, hotWater: h, coolingTowers: ct, aeraulic: uta, tmvAudit: tmv } = data;
  const reasons = data.naMotivi ?? {};
  function group(step: number, sectionId: string, reportId: string) {
    return (value: unknown, id: string, label: string, targetId?: string, reason = reasons[id]) => {
      if (isNaState(value)) {
        result.push({ id, label, step, sectionId, reportId, targetId, reason: reason?.trim() || '' });
      }
    };
  }

  group(1, 'sec-1', '3')(data.general.fotoEseguita, 'fotoEseguita', 'Documentazione fotografica', 'field-general-foto');
  const structure = group(1, 'sec-2', '3');
  structure(s.repartiCriticiPartoAcqua, 'repartiCriticiPartoAcqua', 'Reparti critici o parto in acqua', 'field-structure-reparti');
  structure(s.localiSanitariInImmobile, 'localiSanitariInImmobile', 'Locali sanitari nell’immobile', 'field-structure-locali-sanitari');
  structure(s.periodoEsercizio, 'periodoEsercizio', 'Periodo di esercizio', 'field-structure-esercizio');
  structure(s.valutazioneEffettuata, 'valutazioneEffettuata', 'Precedente valutazione del rischio', 'field-structure-valutazione');
  structure(s.pianoGestione, 'pianoGestione', 'Piano di gestione', 'field-structure-piano');
  structure(s.campionamentiEffettuati, 'campionamentiEffettuati', 'Campionamenti precedenti', 'field-structure-campionamenti');
  structure(s.registroIgiene, 'registroIgiene', 'Registro di igiene e manutenzione', 'field-structure-registro');
  structure(s.localiPrioritari, 'localiPrioritari', 'Locali prioritari', 'field-structure-locali-prioritari');
  structure(s.utenzaFragile, 'utenzaFragile', 'Utenza fragile', 'field-structure-utenza-fragile');
  const treatment = group(1, 'sec-2', '5.1');
  treatment(s.sistemaDisinfezione, 'sistemaDisinfezione', 'Sistema di disinfezione', 'field-structure-disinfezione');
  if (s.sistemaDisinfezione === 'SI') {
    treatment(s.schedaSicurezzaDisponibile, 'schedaSicurezzaDisponibile', 'Scheda di sicurezza del disinfettante', 'field-structure-disinfezione');
    treatment(s.dosaggioDisinfezione, 'dosaggioDisinfezione', 'Dosaggio del disinfettante', 'field-structure-disinfezione');
    treatment(s.controlloAutomaticoDisinfezione, 'controlloAutomaticoDisinfezione', 'Controllo automatico della disinfezione', 'field-structure-disinfezione');
  }
  treatment(s.remfa?.conformitaDm174, 'conformitaDm174', 'Conformità dei materiali a contatto (D.M. 174/2004 · art. 10 D.Lgs. 18/2023)', 'field-structure-remfa');
  treatment(s.remfa?.archiviazione5Anni, 'archiviazione5Anni', 'Archiviazione quinquennale delle dichiarazioni di conformità', 'field-structure-remfa');

  const water = group(2, 'sec-3', '5.1');
  water(c.presenzaTubazioniPiombo, 'cw_piombo', 'Tubazioni in piombo AFS', 'field-cw-piombo');
  water(c.serbatoiRaccolta, 'cw_serbatoiRaccolta', 'Serbatoi di raccolta AFS', 'field-cw-serbatoi');
  if (c.serbatoiRaccolta?.startsWith('SI_')) {
    water(c.prefabbricatiIsolati, 'cw_prefabbricatiIsolati', 'Isolamento dei serbatoi prefabbricati AFS', 'field-cw-serbatoi');
    water(c.collegamentoIdraulico, 'cw_collegamentoIdraulico', 'Collegamento idraulico dei serbatoi AFS', 'field-cw-serbatoi');
    water(c.puliziaAnnuale, 'cw_puliziaAnnuale', 'Pulizia annuale dei serbatoi AFS', 'field-cw-serbatoi');
  }
  water(c.modifiche12Mesi, 'cw_modifiche12Mesi', 'Modifiche alla rete AFS negli ultimi 12 mesi', 'field-cw-modifiche');
  water(h.modalitaProduzione, 'hw_modalitaProduzione', 'Modalità di produzione ACS', 'field-hw-produzione');
  water(h.presenzaTubazioniPiombo, 'hw_piombo', 'Tubazioni in piombo ACS', 'field-hw-piombo');
  water(h.terminaliPriviACS, 'hw_terminaliPriviACS', 'Terminali privi di ACS');
  water(h.reteRicircoloPresente, 'hw_reteRicircoloPresente', 'Rete di ricircolo ACS', 'field-hw-ricircolo');
  if (h.reteRicircoloPresente === 'SI') {
    water(h.ricircoloInFunzione, 'hw_ricircoloInFunzione', 'Funzionamento del ricircolo ACS', 'field-hw-ricircolo');
  }
  water(h.bollitoriAccumuloPresenti, 'hw_bollitoriAccumuloPresenti', 'Bollitori e accumuli ACS', 'field-hw-bollitori');
  if (h.bollitoriAccumuloPresenti === 'SI') {
    water(h.bollitoriIsolati, 'hw_bollitoriIsolati', 'Isolamento dei bollitori ACS', 'field-hw-bollitori');
    water(h.collegamentoBollitori, 'hw_collegamentoBollitori', 'Collegamento dei bollitori ACS', 'field-hw-bollitori');
  }
  water(h.disinfezioneSemestraleBollitori, 'hw_disinfezioneSemestraleBollitori', 'Disinfezione semestrale dei bollitori ACS', 'field-hw-modifiche');
  water(h.modifiche12Mesi, 'hw_modifiche12Mesi', 'Modifiche alla rete ACS negli ultimi 12 mesi', 'field-hw-modifiche');

  const other = group(2, 'sec-3', '5.2');
  const plants = plantFields(data);
  for (const p of plants) {
    other(p.value, p.id, p.label, p.target || 'quick-plant-bar', reasons[p.id]?.trim() || (p.alias && reasons[p.alias]));
  }
  if (ct.presente === 'SI') {
    other(ct.esercizio, 'ct_esercizio', 'Esercizio delle torri evaporative', 'field-ct-presente');
    other(ct.catastoRegionale, 'ct_catastoRegionale', 'Iscrizione delle torri al catasto regionale', 'field-ct-presente');
  }
  if (uta.presente === 'SI') {
    other(uta.umidificazioneAcquaLiquida, 'uta_umidificazioneAcquaLiquida', 'Umidificazione ad acqua liquida delle UTA', 'field-uta-presente');
  }
  for (const { cod, domanda } of VRACU_SCHEMA.section7) {
    const state = data.sez7Answers[cod];
    if (!isNaState(state?.risposta)) continue;
    const id = 'sez7-' + cod;
    group(2, 'sec-7', observationReportId(data, cod))(state.risposta, id, cod + ' · ' + domanda, id, state.rilievoStatoDiFatto);
  }
  // syncPlantPresence imposta automaticamente tutti i fattori degli impianti assenti o N.A.
  const inactive = plants.filter(p => p.value === 'NO' || p.value === 'assente' || isNaState(p.value));
  for (const plant of VRACU_SCHEMA.section5) {
    const factor = group(3, 'sec-5', '4.' + plant.id);
    for (const { code, label } of plant.factors) {
      if (inactive.some(p => code.startsWith(p.prefix))) continue;
      const state = data.frAnswers[code];
      const id = 'fr-' + code;
      factor(state?.risposta, id, code + ' · ' + label, id, state?.note);
    }
  }

  // Le annotazioni generiche di una riga non giustificano automaticamente le singole verifiche.
  const filter = group(4, 'sec-8', '6.2.filters');
  data.filtriRows.forEach((row, i) => {
    const name = row.componenteUbicazione?.trim() || 'Trattamento ' + (i + 1);
    filter(row.manutenzioneDocumentata, 'filtro_' + row.id, name + ' · Documentazione della manutenzione', 'sec-8-filtri');
  });
  const branch = group(4, 'sec-8', '6.2.branches');
  data.ramiMortiRows.forEach((row, i) => {
    const name = row.ubicazione?.trim() || 'Tratto ' + (i + 1);
    branch(row.intercettabileMonte, 'ramo_' + row.id, name + ' · Intercettazione a monte', 'sec-8-ramimorti');
  });
  const valve = group(4, 'sec-tmv', '6.2.tmv');
  if (tmv && isNaState(tmv.presente)) {
    valve(tmv.presente, 'tmv_presente', 'Valvole termostatiche e miscelatori', 'tmv-na-motivo', tmv.naMotivo?.trim() || reasons['tmv_presente']);
  } else if (tmv && tmv.presente !== 'NO') {
    for (const { id, code, title } of VRACU_SCHEMA.tmvChecklist) {
      const item = tmv.checklist?.[id];
      valve(item?.risposta, 'tmv-item-' + id, code + ' · ' + title, 'tmv-item-' + id, item?.note);
    }
    tmv.devices?.forEach((row, i) => {
      const name = 'TMV ' + (row.ubicazione?.trim() || (i + 1)) + ' · ';
      const prefix = 'tmv_' + row.id + '_';
      valve(row.valvoleRitegno, prefix + 'valvoleRitegno', name + 'Valvole di ritegno');
      valve(row.puliziaFiltri, prefix + 'puliziaFiltri', name + 'Pulizia dei filtri');
      valve(row.testFailSafe, prefix + 'testFailSafe', name + 'Prova di sicurezza antiscottatura');
    });
  }
  return result;
}

/** Aggiorna soltanto le risposte ancora attive, anche se la scheda è cambiata dopo l'apertura del riepilogo. */
export function updateNaReason(data: VracuChecklistData, id: string, reason: string): VracuChecklistData {
  const response = collectNaResponses(data).find(item => item.id === id);
  if (!response) return data;
  if (id.startsWith('fr-')) {
    const code = id.slice('fr-'.length);
    return { ...data, frAnswers: { ...data.frAnswers, [code]: { ...data.frAnswers[code], note: reason } } };
  }
  if (id.startsWith('sez7-')) {
    const cod = id.slice('sez7-'.length);
    return { ...data, sez7Answers: { ...data.sez7Answers, [cod]: { ...data.sez7Answers[cod], rilievoStatoDiFatto: reason } } };
  }
  const tmv = data.tmvAudit;
  if (tmv && id.startsWith('tmv-item-')) {
    const key = id.slice('tmv-item-'.length);
    const checklist = { ...tmv.checklist, [key]: { ...tmv.checklist[key], note: reason } };
    return { ...data, tmvAudit: { ...tmv, checklist } };
  }
  const naMotivi = { ...data.naMotivi, [id]: reason };
  if (tmv && id === 'tmv_presente') {
    return { ...data, naMotivi, tmvAudit: { ...tmv, naMotivo: reason } };
  }
  const plant = plantFields(data).find(p => p.id === id);
  if (!plant) return { ...data, naMotivi };
  if (plant.alias) naMotivi[plant.alias] = reason;

  // Propaga solo alle copie automatiche, conservando eventuali rilievi specifici del tecnico.
  const automatic = (value: string) => !value?.trim() || value.trim() === response.reason ||
    value.trim() === 'Impianto non applicabile alla struttura in esame (N.A.)';
  const frAnswers = { ...data.frAnswers };
  for (const [code, answer] of Object.entries(frAnswers)) {
    if (code.startsWith(plant.prefix) && isNaState(answer.risposta) && automatic(answer.note)) {
      frAnswers[code] = { ...answer, note: reason };
    }
  }
  const sez9Components = { ...data.sez9Components };
  const key = plant.component;
  if (key && sez9Components[key]?.esito === 'non_presente' && automatic(sez9Components[key].statoDiFatto)) {
    sez9Components[key] = { ...sez9Components[key], statoDiFatto: reason };
  }
  return { ...data, naMotivi, frAnswers, sez9Components };
}

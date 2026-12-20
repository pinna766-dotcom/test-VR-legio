import { included } from './vracu.sections';
import type { RiskEvaluation, VracuChecklistData } from './vracu.types';

// La dichiarazione della struttura e la consegna di un documento sono evidenze distinte.
export function previousAssessment(data: VracuChecklistData, date: string): string {
  const prior = data.structure.valutazioneEffettuata;
  const delivered = data.general.documentazioneConsegnata.precedenteDVR;
  if (prior === 'SI') {
    const when = date ? ' in data ' + date : '';
    return 'La struttura dichiara di avere già effettuato una valutazione del rischio di legionellosi' + when + '.' +
      (delivered ? ' La consegna del DVR precedente è documentata.' : ' La consegna del DVR precedente non risulta documentata.');
  }
  if (prior === 'NO') {
    return 'La struttura dichiara di non avere effettuato precedenti valutazioni del rischio di legionellosi.' +
      (delivered ? ' Poiché risulta consegnato un DVR precedente, occorre verificarne l’ambito di applicazione.' : '');
  }
  if (prior === 'NA') return 'La voce relativa alla precedente valutazione del rischio di legionellosi è indicata come non applicabile.';
  return delivered ? 'Risulta consegnato un DVR precedente. Resta da verificare se comprenda la valutazione del rischio di legionellosi.'
    : 'I dati disponibili non consentono di stabilire se il rischio di legionellosi sia già stato valutato.';
}

export function operatingConditions({ general, structure }: VracuChecklistData): string {
  const { impiantoFermo, impiantoEsercizio } = general.condizioni;
  if (impiantoFermo && impiantoEsercizio) {
    return 'Per l’impianto risultano indicati sia il fermo sia l’esercizio. Occorre precisare a quali circuiti e periodi si riferiscano i rilievi.';
  }
  if (impiantoFermo) return 'Al momento del sopralluogo l’impianto era fermo. I rilievi eseguiti in tali condizioni non descrivono il funzionamento a regime.';
  if (structure.periodoEsercizio === 'stagionale') return 'L’attività è stagionale. Il ricambio dell’acqua richiede particolare attenzione alla ripresa dell’esercizio dopo i periodi di fermo.';
  if (structure.periodoEsercizio === 'annuale') return 'L’attività si svolge durante tutto l’anno.';
  return '';
}

export function preliminaryOutcome(risks: RiskEvaluation[]): string {
  const applicable = risks.filter(r => r.applicableCount > 0);
  if (!applicable.length) return 'Per gli impianti considerati non risultano voci applicabili ai fini del calcolo.';
  if (!applicable.some(r => r.answeredApplicableCount)) {
    return 'La lista di controllo non contiene risposte verificabili per le voci applicabili. Non è possibile attribuire un livello di rischio.';
  }
  const findings = applicable.some(r => r.noCount)
    ? 'Le risposte negative individuano i fattori da approfondire per ciascun impianto.'
    : 'Tra le voci verificate non risultano risposte negative.';
  return applicable.some(r => !r.isDefinitive)
    ? findings + ' Per gli impianti con verifiche incomplete il giudizio resta sospeso.'
    : findings;
}

export function inspectionLimits(data: VracuChecklistData): string[] {
  const limits: string[] = [];
  if (included(data.pdfExcluded, '8.1.accumuli_acs') && data.sez7Answers['B4']?.risposta === 'NO') {
    limits.push('Durante il sopralluogo non è stato possibile misurare la temperatura sul fondo dell’accumulo ACS. La temperatura nel punto più freddo resta da verificare.');
  }
  for (const [id, component] of [['accumuli_acs', 'Accumuli ACS'], ['ricircolo_acs', 'Ricircolo ACS'], ['terminali', 'Terminali di erogazione']]) {
    if (!included(data.pdfExcluded, '8.1.' + id)) continue;
    const outcome = data.sez9Components[id]?.esito;
    if (outcome === 'non_rilevabile') limits.push(component + ' · Non è stato possibile rilevare lo stato del componente.');
    if (outcome === 'rilevato_parte') limits.push(component + ' · La verifica riguarda soltanto le parti esaminate.');
  }
  return limits;
}

export function registerStatus({ structure, general }: VracuChecklistData): string {
  const delivered = general.documentazioneConsegnata.registriManutenzione;
  if (structure.registroIgiene === 'SI') {
    return delivered ? 'La struttura dichiara di tenere il registro di igiene e manutenzione. Risulta documentata la consegna dei registri di manutenzione.'
      : 'La struttura dichiara di tenere il registro di igiene e manutenzione. La consegna dei registri di manutenzione non risulta documentata.';
  }
  if (structure.registroIgiene === 'NO') {
    return 'La struttura dichiara di non tenere un registro di igiene e manutenzione.' +
      (delivered ? ' Occorre chiarire quali attività siano già documentate nei registri di manutenzione consegnati.' : '');
  }
  if (structure.registroIgiene === 'NA') return 'La tenuta del registro di igiene e manutenzione è indicata come non applicabile. L’utilizzo delle schede è subordinato alla verifica della loro pertinenza.';
  return delivered ? 'Sono stati consegnati registri di manutenzione. Resta da verificare se comprendano i controlli igienici.'
    : 'La disponibilità di un registro di igiene e manutenzione resta da verificare.';
}

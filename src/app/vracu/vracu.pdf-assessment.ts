import { criticalityCards, findingCode, findingText, type CriticalityCard } from './vracu.cards';
import { isMitigating, reviewFindings, type FindingCoverage, type FindingsReview } from './vracu.findings';
import { analysesInAssessment, FUTURE_EXCEEDANCE } from './vracu.lab-reports';
import { unmeasuredNoNote } from './vracu.readings';
import { matrixOmitted, matrixReason, matrixWaived } from './vracu.matrix-choice';
import { included, PDF_TITLES } from './vracu.sections';
import { VRACU_SCHEMA } from './vracu.constants';
import {
  calculateIstisanRisk,
  formatControlEffectivenessLabel,
  formatImprovementStatusLabel,
  getIstisanLevelDisplayLabel,
  isUnverifiedState,
  recalculateThreeStageNode
} from './vracu.logic';
import { formatFourStateLabel } from './vracu.labels';
import { pdfPlants } from './vracu.pdf-intro';
import { ISTISAN_AUTO_CRITERIA } from './vracu.istisan-auto';
import { actionsToReview } from './vracu.actions';
import { SEVERITY_LABEL } from './vracu.severity';
import { actionFrequency, actionSource, effectivenessCheck, missingActionFields, prescribedActions } from './vracu.prescriptions';
import { reportActionFindingText } from './vracu-report-actions';
import { reportDate } from './vracu.report-style';
import type { PdfWriter } from './vracu.pdf-writer';
import { hasWorkerData, workerExposure } from './vracu.workers';
import { sec } from './vracu.report-order';
import { resolveReportText, splitReportBulletLines } from './vracu.report-text';
import type {
  AlertThresholdsPreferences, IstisanRiskLevel, SelectedCorrectiveAction, Sez9ComponentState,
  ThreeStageRiskNode, VracuChecklistData
} from './vracu.types';

// Domande di Sez. 7 di ogni componente.
const links: Record<string, { checks: string[] }> = {
  consegna: { checks: ['A1', 'A11'] },
  distribuzione: { checks: ['A2', 'A3', 'A4', 'A5', 'A7'] },
  serbatoi_afs: { checks: ['A9', 'A10'] },
  accumuli_acs: { checks: ['B2', 'B3', 'B4', 'B5', 'B12', 'B13', 'B14'] },
  ricircolo_acs: { checks: ['B7', 'B8'] },
  scambiatori: { checks: ['B9'] },
  temperature: { checks: ['B6', 'F4'] },
  portata: { checks: ['A8'] },
  rami_morti: { checks: ['A6', 'B11'] },
  filtri: { checks: ['C1', 'C2', 'C3'] },
  addolcitori: { checks: ['C4', 'C5', 'C6', 'C10'] },
  clorocopertura: { checks: ['C7', 'C8', 'C9'] },
  terminali: { checks: ['B10', 'D1', 'D2', 'D3', 'D4', 'D7', 'D8', 'D9'] },
  flussaggi: { checks: ['D5', 'D6'] },
  uta_umidificazione: { checks: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'] },
  torri_evaporative: { checks: ['E7', 'E8', 'E9'] }
};

const shortCriteria: Record<string, string> = {
  portata: 'Portata adeguata anche in caso di prelievi simultanei. L’intervallo di riferimento adottato per il sopralluogo è di 5–7 L/min.',
  clorocopertura: 'La verifica riguarda la concentrazione residua del disinfettante ai punti distali e la sua compatibilità con i requisiti di potabilità. In assenza di residuo, la valutazione considera le altre misure di controllo disponibili.'
};

const readable = (title: string) => title.toLocaleLowerCase('it').replace(/^./, c => c.toUpperCase())
  .replace(/\b(acs|uta)\b/gi, acronym => acronym.toUpperCase());

const observations = [
  {
    id: 'consegna', title: 'Punto di consegna', frCodes: [],
    statoCorretto: 'Punto di consegna accessibile, contatore leggibile e protezione dal riflusso adeguata al tipo di allaccio.'
  },
  {
    id: 'distribuzione', title: 'Tubazioni di distribuzione', frCodes: ['FR.AF.4', 'FR.AC.5'],
    statoCorretto: 'Percorsi e materiali identificabili. Linee fredde protette dalle fonti di calore e circuiti tecnici separati dalla rete sanitaria.'
  },
  {
    id: 'serbatoi_afs', title: 'Serbatoi di acqua fredda sanitaria', frCodes: ['FR.AF.1', 'FR.AF.6'],
    statoCorretto: 'Coperture integre, sfiati protetti e assenza di depositi visibili. Svuotamenti e pulizie documentati.'
  },
  ...VRACU_SCHEMA.section9.map(component => ({
    ...component,
    title: readable(component.title),
    statoCorretto: component.statoCorretto.replace(/; (.)/g, (_, c: string) => '. ' + c.toUpperCase())
  }))
];

const surveyLabels: Record<Sez9ComponentState['esito'], string> = {
  '': 'Esito non indicato', non_verificato: 'Non verificato', rilevato: 'Rilevato',
  rilevato_parte: 'Rilevato in parte', non_rilevabile: 'Non rilevabile', non_presente: 'Non presente'
};

function observationState(data: VracuChecklistData, id: string) {
  const state = data.sez9Components[id];
  // Il generatore cita il componente con il titolo maiuscolo della lista: in stampa si usa la forma leggibile, il testo salvato non cambia.
  const name = VRACU_SCHEMA.section9.find(c => c.id === id)?.title;
  const saved = resolveReportText(data.reportTextOverrides, 'report', `sez9.statoDiFatto.${id}`, state?.statoDiFatto || '').trim();
  const finding = name ? saved.replaceAll(`"${name}"`, `"${readable(name)}"`) : saved;
  const inspected = links[id]?.checks.some(cod => ['SI', 'NO'].includes(data.sez7Answers[cod]?.risposta));
  const showTable = state?.esito !== 'non_presente' && (inspected || !!finding || !isUnverifiedState(state?.esito));
  return { state, finding, showTable };
}

// Le voci senza una scheda di componente attiva confluiscono negli ulteriori rilievi.
// Lo stesso criterio serve alla verifica finale per localizzare le motivazioni N.A.
export function observationReportId(data: VracuChecklistData, cod: string): string {
  const component = observations.find(({ id }) => links[id]?.checks.includes(cod));
  return component && observationState(data, component.id).showTable ? '8.1.' + component.id : '8.1.altri';
}

function observationNote(data: VracuChecklistData, cod: string): string {
  const answer = data.sez7Answers[cod];
  const note = answer.rilievoStatoDiFatto?.trim();
  return answer.risposta === 'NA' ? (note ? 'Motivazione · ' + note : 'Motivazione non riportata') : note;
}

function writeObservations(w: PdfWriter, data: VracuChecklistData, cards: CriticalityCard[]) {
  w.section('8.1', PDF_TITLES['8.1']);
  const checks = VRACU_SCHEMA.section7.filter(({ cod }) => {
    const ans = data.sez7Answers[cod];
    return !isUnverifiedState(ans?.risposta) || ans?.rilievoStatoDiFatto?.trim();
  });
  const visible = checks.filter(({ cod }) => included(data.pdfExcluded, observationReportId(data, cod)));
  const count = (value: string) => visible.filter(({ cod }) => data.sez7Answers[cod].risposta === value).length;
  const yes = count('SI');
  const no = count('NO');
  const na = count('NA');
  w.paragraph('Per ciascun componente dell\'impianto la sezione confronta le condizioni di riferimento, desunte dalle Linee guida per la prevenzione e il controllo della legionellosi (Accordo Stato-Regioni del 7 maggio 2015) e dai Rapporti ISTISAN 22/32, con lo stato di fatto accertato in sopralluogo mediante ispezione visiva, esame della documentazione di gestione e misure di campo. ' +
    'Ogni scheda riporta le condizioni di riferimento, lo stato di fatto con l\'esito del rilievo (rilevato, rilevato in parte, non rilevabile, non verificato) e le singole verifiche con il relativo esito; le verifiche con esito negativo indicano una criticità da gestire' + (included(data.pdfExcluded, '8.4') ? ', trattata nella scheda indicata del ' + sec('8.4') : '') + '.');
  if (yes + no) {
    const naText = !na ? ''
      : na === 1 ? ' La voce dichiarata non applicabile è accompagnata dalla motivazione indicata e non concorre alla valutazione.'
      : ' Le voci dichiarate non applicabili sono accompagnate dalla motivazione indicata e non concorrono alla valutazione.';
    const method = included(data.pdfExcluded, '4.1') ? ' La sintesi dei fattori di rischio è riportata al ' + sec('4.1') + '.' : '';
    w.paragraph(`L'esito di ciascuna verifica è riportato nella scheda del componente cui si riferisce.${naText}${method}`);
  } else {
    if (visible.length || !checks.length) {
      w.paragraph('Le verifiche riportate non documentano esiti positivi o negativi sui componenti: il confronto con le condizioni di riferimento resta incompleto.');
    }
    if (na) w.paragraph(na === 1 ? 'Una voce è stata dichiarata non applicabile, con la motivazione indicata.' : `${na} voci sono state dichiarate non applicabili, con la motivazione indicata.`);
  }

  const remaining = new Set(checks);
  for (const component of observations) {
    const { id, title, frCodes } = component;
    const { state, finding, showTable } = observationState(data, id);
    if (!showTable) {
      if (finding && w.include?.('8.1.' + id, title) !== false) w.note(`${title} · ${finding}`);
      continue;
    }
    const related = checks.filter(item => links[id]?.checks.includes(item.cod));
    const rows = [['Condizioni di riferimento', shortCriteria[id] || component.statoCorretto]];
    if (finding || !isUnverifiedState(state?.esito)) {
      rows.push(['Stato di fatto', [surveyLabels[state?.esito], finding].filter(Boolean).join('\n')]);
    }
    for (const item of related) {
      const answer = data.sez7Answers[item.cod];
      const note = observationNote(data, item.cod);
      const text = answer.risposta === 'SI' && note ? note : [item.domanda, note, unmeasuredNoNote(data, item.cod)].filter(Boolean).join('\n');
      rows.push([`${item.cod} · ${item.metodo}\n${formatFourStateLabel(answer.risposta)}`, text]);
      remaining.delete(item);
    }
    const no = frCodes.filter(code => data.frAnswers[code]?.risposta === 'NO');
    if (no.length) rows.push(['Fattori con risposta negativa', no.join(' · ')]);
    const own = new Set([...links[id]?.checks.map(c => 's7:' + c) ?? [], ...frCodes.map(c => 'fr:' + c)]);
    const treated = cards.filter(c => c.rilievi.some(f => own.has(f.key)));
    if (treated.length && included(data.pdfExcluded, '8.4')) {
      rows.push(['Criticità (' + sec('8.4') + ')', treated.map(c => `${c.id} · ${c.titolo}`).join('\n')]);
    }
    if (w.include?.('8.1.' + id, title) !== false) w.table(['Componente', title], rows, [22, 78]);
  }

  if (remaining.size && w.include?.('8.1.altri', 'Ulteriori rilievi e verifiche documentali') !== false) {
    w.label('Ulteriori rilievi e verifiche documentali');
    w.table(['Rilievo', 'Verifica', 'Risposta', 'Osservazioni'], Array.from(remaining, ({ cod, domanda, metodo }) => {
      const answer = data.sez7Answers[cod];
      return [`${cod}\n${metodo}`, domanda, formatFourStateLabel(answer.risposta), observationNote(data, cod) || '—'];
    }), [13, 42, 13, 32]);
  }
  return no;
}

/** Livello per la relazione: l'avviso esteso per chi compila resta a schermo. */
const levelText = (level: IstisanRiskLevel) => level === 'INCOMPLETO' ? 'Non attribuito' : getIstisanLevelDisplayLabel(level);

function score(value: number | null, level: IstisanRiskLevel): string {
  return value == null ? 'Non valutato' : `${value}/25\n${levelText(level)}`;
}

// Evidenziamo l'oggetto della verifica anche quando manca una nota del tecnico.
const topics: Record<string, string> = {
  'FR.AF.1': 'la pulizia dei serbatoi', 'FR.AF.2': 'i rami morti', 'FR.AF.3': 'i tratti a basso utilizzo',
  'FR.AF.4': 'l’isolamento delle linee', 'FR.AF.5': 'la temperatura ai terminali', 'FR.AF.6': 'la temperatura di stoccaggio',
  'FR.AC.1': 'lo spurgo degli accumuli', 'FR.AC.2': 'la disinfezione degli accumuli', 'FR.AC.3': 'i rami morti',
  'FR.AC.4': 'i tratti a basso utilizzo', 'FR.AC.5': 'l’isolamento delle linee',
  'FR.AC.6': 'la temperatura ai terminali', 'FR.AC.7': 'la temperatura di stoccaggio',
  'FR.TC.1': 'il trattamento biocida', 'FR.TC.2': 'il controllo di corrosioni e incrostazioni',
  'FR.TC.3': 'la pulizia e la disinfezione', 'FR.IA.1': 'l’igiene dell’acqua di umidificazione',
  'FR.IA.2': 'il programma di ispezione e sanificazione', 'FR.RO': 'la manutenzione dei riuniti odontoiatrici',
  'FR.PI': 'la manutenzione delle piscine', 'FR.VI': 'la manutenzione delle vasche idromassaggio',
  'FR.IR': 'l’esposizione agli aerosol dell’irrigazione', 'FR.FO': 'la manutenzione delle fontane'
};

function writeOutcome(w: PdfWriter, data: VracuChecklistData, nodes: ThreeStageRiskNode[], findings: FindingsReview, cards: CriticalityCard[], thresholds?: AlertThresholdsPreferences) {
  w.section('8.2', PDF_TITLES['8.2']);
  const plants = pdfPlants(data).filter(({ risk }) => risk.level !== 'NON_PRESENTE' && risk.answeredApplicableCount);
  if (plants.length) {
    const flagged = plants.filter(({ risk }) => risk.noCount);
    if (flagged.length) {
      const list = new Intl.ListFormat('it', { type: 'conjunction' });
      w.bullets(flagged.map(({ plant, risk }) => {
        const focus = list.format(risk.noCodes.map(code => topics[code] || code));
        return `${plant.shortTitle} · Le verifiche da approfondire riguardano ${focus}.`;
      }));
    }
    w.table(['Impianto', 'Livello', 'Fattori con risposta negativa'], plants.map(({ plant, risk }) => [
      plant.shortTitle, risk.provisionalLevelLabel || risk.levelLabel, risk.noCodes.join(' · ') || 'Nessuno tra quelli verificati'
    ]), [31, 39, 30]);
    if (plants.some(({ risk }) => !risk.isDefinitive)) {
      const reference = included(data.pdfExcluded, '4.1') ? ' indicate al ' + sec('4.1') : '';
      w.note(`Per gli impianti con livello di rischio provvisorio, il giudizio definitivo richiede il completamento delle verifiche${reference}.`);
    }
  } else {
    w.paragraph('I dati della lista di controllo non consentono di attribuire un livello di rischio agli impianti.');
  }

  w.note(analysesInAssessment(data, findings.uncovered.filter(f => f.key.startsWith('8.8:')).map(f => f.label.replace(/^Legionella /, '')),
    findings.uncovered.some(f => f.key === '2:superamento-referti')));
  w.note(FUTURE_EXCEEDANCE);

  if (w.include?.('8.2.istisan', 'Sicurezza della rete idrica interna · ISTISAN 22/32') === false) return;
  const assessment = calculateIstisanRisk(data, thresholds);
  // Il tecnico può omettere il riquadro della matrice non usata. Le segnalazioni del sopralluogo restano.
  if (!matrixOmitted(data)) w.label('Sicurezza della rete idrica interna · Rapporti ISTISAN 22/32');
  if (nodes.length) {
    w.paragraph(resolveReportText(data.reportTextOverrides, 'report', 'psa.intro',
      'Per ciascun evento pericoloso, la rivalutazione del rischio tiene conto delle misure di controllo documentate. Il rischio atteso è una stima riferita allo scenario successivo agli interventi. Il punteggio è espresso come prodotto della probabilità (P) per la gravità (G).'));
    // Criteria are stated only when at least one event comes from the automatic proposal.
    if (nodes.some(n => n.propostaAutomatica)) w.bullets([...ISTISAN_AUTO_CRITERIA]);
    w.table(['Evento pericoloso', 'Iniziale', 'Misura e verifica', 'Rivalutato', 'Atteso'], nodes.map(n => [
      [n.nomeNodo, n.eventoPericoloso].filter(Boolean).join('\n'),
      score(n.rischioIniziale, n.livelloIniziale),
      [n.misuraControllo, formatControlEffectivenessLabel(n.giudizioEfficaciaMisura), n.evidenzaDocumentaleMisura, n.evidenzaStrumentaleMisura, ...(n.misuraValidazioneAvvisi || [])].filter(Boolean).join('\n'),
      score(n.rischioResiduo, n.livelloResiduo),
      score(n.rischioPostIntervento, n.livelloPostIntervento)
    ]), [26, 14, 30, 16, 14]);
    if (assessment.eventiEvaluatiCount) {
      // Preserve the calculated ranking and the technician’s original event description.
      const summary = assessment.worstEventSummary.replace(
        /^Evento più critico valutato: "([\s\S]+)" \((Rivalutazione post-verifiche|Rischio iniziale \((?:rivalutazione da completare|riduzione non documentata)\)): (P=.*) → (.*)\)\.$/,
        'Evento con il rischio maggiore tra quelli valutati · «$1». $2 · $3, livello $4.'
      );
      w.paragraph(summary);
    }
  } else if (matrixOmitted(data)) {
    // Nessun testo
  } else if (matrixWaived(data) && matrixReason(data)) {
    w.paragraph(matrixReason(data));
  } else {
    w.paragraph(resolveReportText(data.reportTextOverrides, 'report', 'psa.notaVuota', 'La matrice di rischio dei Rapporti ISTISAN 22/32 non è stata compilata: nessun evento pericoloso è stato valutato con probabilità e gravità.' +
      (plants.length ? ' Il livello di rischio degli impianti è quello ricavato dalla lista di controllo dell’Allegato 12, riportato sopra.' : '')));
  }
  if (assessment.hasOverride) {
    w.label('Giudizio di sintesi del tecnico');
    w.paragraph(assessment.motivoOverride.trim() || 'Motivazione non documentata.');
  }
  if (assessment.livelloRischio !== 'INCOMPLETO') {
    w.paragraph(`${assessment.isIncompleta ? 'Esito provvisorio' : 'Esito della matrice'} · ${assessment.livelloLabel}`);
  }
  if (assessment.isIncompleta && nodes.length) {
    w.note('Valutazione incompleta. I dati disponibili non consentono di formulare un giudizio definitivo.');
  }

  // Gli indicatori segnalano ambiti da approfondire. Gli esiti sui singoli campioni
  // e i relativi limiti compaiono solo nelle tabelle analitiche dei capitoli 6 e 7.
  const hazards = assessment.pericoli.filter(h => h.points.length);
  const points = hazards.flatMap(h => h.points.map(p => ({ ...p, area: h.title.replace(/ \(.*$/, ''), level: h.level })));
  if (!points.length) return;
  w.label('Segnalazioni emerse dal sopralluogo');
  const area = (p: (typeof points)[number]) => p.area + (nodes.length ? '\nLivello · ' + levelText(p.level) : '');
  if (!included(data.pdfExcluded, '8.4')) {
    w.table(['Ambito', 'Segnalazione'], points.map(p => [area(p), p.text]), [32, 68]);
    return;
  }
  // Ogni segnalazione rimanda alle schede che trattano i suoi rilievi. Basta una scheda da gestire perché resti aperta.
  const rows = points.map(p => {
    const keys = new Set(findings.ofPoint(p).map(f => f.key));
    return { p, treated: cards.filter(c => c.rilievi.some(f => keys.has(f.key))) };
  });
  const pending = rows.filter(r => r.treated.some(c => !c.gestita)).length;
  w.paragraph(`Segnalazioni · ${rows.length}. ` + (pending
    ? `Il giudizio non è definitivo: ${pending} su ${rows.length} rimandano a una criticità ancora da gestire.`
    : `Tutte sono trattate nelle schede del ${sec('8.4')}, che indicano gravità, intervento, responsabile, termine ed evidenza di chiusura.`));
  w.table(['Ambito', 'Segnalazione', 'Criticità (' + sec('8.4') + ')'], rows.map(({ p, treated }) => [
    area(p), p.text, treated.map(c => c.id + (c.gestita ? '' : ' (da gestire)')).join('\n')
  ]), [32, 50, 18]);
}

function writeHistory(w: PdfWriter, data: VracuChecklistData, nodes: ThreeStageRiskNode[]) {
  w.section('8.3', PDF_TITLES['8.3']);
  const events: string[][] = [];
  if (data.structure.valutazioneEffettuata === 'SI' && data.structure.dataUltimoDVRL) {
    events.push([data.structure.dataUltimoDVRL, 'Precedente valutazione del rischio di legionellosi.']);
  }
  if (data.general.dataSopralluogo && data.general.denominazione.trim()) {
    events.push([data.general.dataSopralluogo, `Sopralluogo tecnico presso ${data.general.denominazione.trim()}.`]);
  }
  if (included(data.pdfExcluded, '6.1') && data.legionellaHeader.dataConsegna?.trim()) {
    const lab = data.legionellaHeader.laboratorio?.trim();
    events.push([data.legionellaHeader.dataConsegna, `Consegna dei campioni per la ricerca di Legionella${lab ? ' · ' + lab : ''}`]);
  }
  for (const row of data.leadRows || []) {
    if (included(data.pdfExcluded, '6.1.piombo') && row.dataPrelievo?.trim() && (row.puntoPrelievo || row.valoreRilevatoUgL)) {
      events.push([row.dataPrelievo, ['Prelievo per la ricerca di piombo', row.puntoPrelievo, row.circuito].filter(Boolean).join(' · ')]);
    }
  }
  for (const node of nodes) {
    if (included(data.pdfExcluded, '8.2.istisan') && node.ultimaVerificaMisura) events.push([node.ultimaVerificaMisura, `Verifica · ${node.nomeNodo} · ${formatControlEffectivenessLabel(node.giudizioEfficaciaMisura)}`]);
  }
  if (events.length) {
    events.sort(([a], [b]) => a.localeCompare(b));
    w.table(['Data', 'Evento documentato'], events.map(([date, event]) => [reportDate(date), event]), [20, 80]);
  } else {
    w.paragraph('Le informazioni disponibili non consentono di ricostruire la cronologia degli eventi.');
  }
}

/** Rilievi che giustificano l'azione, raggruppati per impianto. */
function originText(a: SelectedCorrectiveAction): string {
  if (!a.origini?.length) return '';
  const plants = [...new Set(a.origini.map(o => o.impianto))];
  return 'Rilievi d’origine\n' + plants.map(p => `${p || 'Impianto non indicato'} · ${a.origini!.filter(o => o.impianto === p).map(o => o.label).join('; ')}`).join('\n');
}

/** Rilievi della scheda: il codice e il paragrafo che ne riporta il testo. Se quel paragrafo manca, il testo sta qui. */
function findingRows(data: VracuChecklistData, card: CriticalityCard): string {
  return card.rilievi.map((f: FindingCoverage) => {
    const code = findingCode(f), source = f.key.startsWith('fr:') ? '4.1' : '8.1';
    if (!code) return card.rilievi.length === 1 && findingText(f) === card.titolo ? '' : f.label;
    const printed = included(data.pdfExcluded, source) && (source === '4.1' || (f.key.startsWith('s7:') && included(data.pdfExcluded, observationReportId(data, code))));
    return printed && !f.key.startsWith('tmv:') ? `${code} (${sec(source)})` : f.label;
  }).filter(Boolean).join('\n');
}

function writeActions(w: PdfWriter, data: VracuChecklistData, actions: SelectedCorrectiveAction[], nodes: ThreeStageRiskNode[], { findings, uncovered }: FindingsReview, cards: CriticalityCard[], thresholds?: AlertThresholdsPreferences) {
  w.section('8.4', PDF_TITLES['8.4']);
  const easing = actions.filter(a => isMitigating(a, findings));
  const corrective = actions.filter(a => !easing.includes(a));
  const heading = (a: SelectedCorrectiveAction) => `${a.id} · ${a.title?.trim() || 'Titolo non indicato'}`;
  const who = (a: SelectedCorrectiveAction) => `${a.responsabile?.trim() || 'Responsabile non indicato'} · ${reportDate(a.scadenza?.trim()) || 'Termine non indicato'}`;
  const closing = (a: SelectedCorrectiveAction) => 'Evidenza di chiusura · ' + (a.evidenzaChiusura?.trim() || 'Non indicata') + '\nVerifica dell’efficacia · ' + (effectivenessCheck(a) || 'Non indicata');
  const body = (a: SelectedCorrectiveAction, mitigating: boolean) => [heading(a), a.description !== a.title && a.description, reportActionFindingText(a),
    mitigating && actionFrequency(a) && 'Frequenza · ' + actionFrequency(a), actionSource(a) && 'Riferimento · ' + actionSource(a)].filter(Boolean).join('\n');

  if (cards.length) {
    w.paragraph('Una scheda per ogni criticità, in ordine di gravità. La criticità riunisce i rilievi con la stessa causa. L’azione correttiva rimuove la causa. La misura mitigante riduce il rischio fino al completamento dell’azione e non la sostituisce' +
      (cards.some(c => c.gravita === 'bassa') ? '; se la gravità è bassa può bastare da sola, quando gestisce la criticità e il tecnico l’ha approvata' : '') +
      '. La criticità si chiude con l’evidenza e la verifica indicate, non con la sola prescrizione. Né l’azione né la misura garantiscono l’assenza di Legionella nel tempo, che resta affidata ai controlli periodici.');
  }
  if (actions.length) {
    const urgent = actions.filter(a => a.priorita === 'Alta / Urgente').length;
    w.paragraph(`Criticità · ${cards.length}. Azioni correttive prescritte dal tecnico · ${corrective.length}. ${easing.length ? `Misure mitiganti approvate dal tecnico · ${easing.length}. ` : ''}Interventi ad alta priorità · ${urgent}.`);
  } else {
    w.paragraph(resolveReportText(data.reportTextOverrides, 'report', 'azioni.notaVuota', uncovered.length
      ? 'Non risultano azioni correttive prescritte per le criticità rilevate.'
      : 'Non risultano azioni correttive prescritte. La necessità di interventi va valutata sulla base delle evidenze disponibili.'));
  }
  const open = cards.filter(c => !c.gestita);
  if (open.length) {
    w.note(`Criticità ancora da gestire · ${open.map(c => c.id).join(', ')}. La relazione resta in bozza finché il tecnico non prescrive l’azione correttiva` +
      (open.some(c => c.bastano.length) ? ' o, se la gravità è bassa, non approva la misura mitigante che basta.' : '.'));
  }
  const incomplete = actions.flatMap(a => {
    const fields = missingActionFields(a);
    return fields.length ? [`${a.id} · ${fields.join(', ')}`] : [];
  });
  if (incomplete.length) {
    w.label('Dati da completare per ciascuna azione');
    w.bullets(incomplete);
  }

  // Un intervento che serve a più criticità si descrive una volta sola: le altre schede lo richiamano.
  const described = new Map<string, string>();
  const intervention = (card: CriticalityCard, a: SelectedCorrectiveAction, title: string, mitigating: boolean): string[][] => {
    const home = described.get(a.id);
    if (home) return [[title, `${heading(a)}\nDescritta nella scheda ${home}, con responsabile, termine e verifica.`]];
    described.set(a.id, card.id);
    return [[title, body(a, mitigating)], ['Responsabile e termine', `${who(a)}\nPriorità · ${a.priorita || 'Non indicata'}`], ['Chiusura e verifica', closing(a)]];
  };
  for (const card of cards) {
    const found = findingRows(data, card);
    w.ensure(120);
    w.table([card.id, card.titolo], [
      ['Gravità', `${SEVERITY_LABEL[card.gravita]} · ${card.criterio}`],
      ...(card.impianto ? [['Impianto', card.impianto]] : []),
      ...(found ? [['Rilievi', found]] : []),
      ...card.azioni.flatMap(a => intervention(card, a, 'Azione correttiva', false)),
      ...(card.gestita ? card.azioni.length ? [] : [['Azione correttiva', 'Non necessaria: per la gravità bassa basta la misura mitigante approvata, finché è applicata con la frequenza prevista.']]
        : [['Azione correttiva', card.azioni.length ? 'Gli interventi indicati non gestiscono tutti i rilievi della scheda.' : 'Nessuna azione prescritta.']]),
      ...card.mitigate.filter(a => !card.azioni.some(x => x.id === a.id)).flatMap(a => intervention(card, a, card.azioni.length ? 'Misura mitigante nel frattempo' : 'Misura mitigante', true))
    ], [22, 78]);
  }

  // Interventi che il tecnico ha aggiunto senza riferirli a un rilievo.
  const loose = actions.filter(a => !described.has(a.id));
  if (loose.length) {
    w.label(cards.length ? 'Altri interventi prescritti, non riferiti a una criticità' : 'Interventi prescritti');
    w.table(['Priorità', 'Intervento', 'Responsabile e termine', 'Chiusura e verifica'], loose.map(a => [
      a.priorita || 'Non indicata', [body(a, easing.includes(a)), originText(a)].filter(Boolean).join('\n'), who(a), closing(a)
    ]), [11, 43, 18, 28]);
  }
  const reviews = actionsToReview(data, thresholds);
  if (reviews.length) {
    w.label('Azioni da riesaminare');
    w.note('I rilievi alla base di queste azioni sono cambiati dopo la conferma del tecnico.');
    w.bullets(reviews.map(r => r.message));
  }
  const improvements = nodes.filter(n => n.azioneMiglioramento?.trim());
  if (improvements.length && w.include?.('8.4.miglioramenti', 'Interventi di miglioramento ISTISAN') !== false) {
    w.label('Proposte di miglioramento della matrice ISTISAN');
    w.note('Le proposte della matrice non costituiscono di per sé prescrizioni del tecnico. Quelle prescritte rimandano alla scheda della criticità.');
    w.table(['Evento', 'Intervento', 'Responsabile', 'Termine', 'Stato'], improvements.map(n => {
      const card = cards.find(c => c.rilievi.some(f => f.key === '6:' + n.nodoId));
      const prescribed = card?.azioni.find(a => a.title === n.azioneMiglioramento.trim());
      return [
      [n.nomeNodo, card && `Criticità ${card.id}`].filter(Boolean).join('\n'), prescribed ? `Prescritto con ${prescribed.id}, scheda ${card!.id}` : n.azioneMiglioramento, n.responsabileMiglioramento || 'Non indicato',
      reportDate(n.scadenzaMiglioramento) || 'Non indicato', formatImprovementStatusLabel(n.statoAttuazioneMiglioramento)
    ]; }), [21, 33, 17, 14, 15]);
  }
  const notes = splitReportBulletLines(resolveReportText(data.reportTextOverrides, 'report', 'azioni.notaPiano', ''));
  if (notes.length && w.include?.('8.4.note', 'Note al piano di intervento') !== false) w.bullets(notes);
}

/** Esposizione dei lavoratori: la valutazione è del datore di lavoro, la relazione riporta ciò che è stato fornito. */
function writeWorkers(w: PdfWriter, data: VracuChecklistData) {
  w.section('8.5', PDF_TITLES['8.5']);
  const x = workerExposure(data);
  w.paragraph('Legionella è classificata tra gli agenti biologici del gruppo 2 (D.Lgs. 81/2008, Allegato XLVI). La valutazione dell’esposizione dei lavoratori spetta al datore di lavoro (artt. 17 e 271) e confluisce nel documento di valutazione dei rischi (DVR). La presente relazione integra il DVR aziendale con gli elementi tecnici sugli impianti e non lo sostituisce: il datore di lavoro la recepisce nel DVR e completa la valutazione dei lavoratori esposti.');
  if (!hasWorkerData(x)) {
    w.paragraph('I dati sull’organizzazione della prevenzione e sui lavoratori esposti non sono stati forniti in sede di sopralluogo. Il DVR deve riportare le fasi lavorative con rischio di esposizione, il numero dei lavoratori addetti, le generalità del RSPP, i metodi di lavoro e le misure di prevenzione e protezione applicate (art. 271, comma 5).');
    return;
  }
  const missing = 'Dato non fornito';
  w.table(['Elemento', 'Dati forniti'], [
    ['Datore di lavoro', x.datoreLavoro.trim() || missing],
    ['Responsabile del servizio di prevenzione e protezione (RSPP)', x.rspp.trim() || missing],
    ['Medico competente', x.medicoCompetente.trim() || missing],
    ['Rappresentante dei lavoratori per la sicurezza (RLS)', x.rls.trim() || missing],
    ['Documento di valutazione dei rischi (DVR)', [x.dvrRiferimento.trim(), reportDate(x.dvrData)].filter(Boolean).join(' · ') || missing],
    ['Rischio Legionella valutato nel DVR', isUnverifiedState(x.dvrLegionella) ? missing : formatFourStateLabel(x.dvrLegionella)],
    ['Formazione degli addetti sul rischio Legionella', isUnverifiedState(x.formazione) ? missing : formatFourStateLabel(x.formazione)]
  ], [38, 62]);
  const jobs = x.mansioni.filter(m => [m.mansione, m.addetti, m.attivita, m.misure].some(v => v.trim()));
  if (jobs.length) {
    w.table(['Mansione', 'Addetti', 'Attività con possibile esposizione ad aerosol', 'Misure e DPI indicati'],
      jobs.map(m => [m.mansione, m.addetti, m.attivita, m.misure].map(v => v.trim() || missing)), [22, 12, 33, 33]);
  } else {
    w.paragraph('Le mansioni esposte e il numero degli addetti non sono stati forniti.');
  }
  if (x.dvrLegionella === 'NO') w.paragraph('Il rischio da esposizione a Legionella non risulta valutato nel DVR. Si raccomanda al datore di lavoro di integrarlo, con la collaborazione del RSPP e del medico competente.');
  if (x.note.trim()) w.bullets([x.note.trim()]);
}

export function writeAssessment(w: PdfWriter, data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): void {
  const actions = prescribedActions(data);
  const nodes = (data.threeStageRiskNodes || []).filter(n => !n.isExample).map(recalculateThreeStageNode);
  w.chapter(8, PDF_TITLES['8']);
  const review = reviewFindings(data, thresholds), cards = criticalityCards(data, review.findings);
  writeObservations(w, data, cards);
  writeOutcome(w, data, nodes, review, cards, thresholds);
  writeHistory(w, data, nodes);
  writeActions(w, data, actions, nodes, review, cards, thresholds);
  writeWorkers(w, data);
}

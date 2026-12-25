import { parseLegionellaSampleReading } from './vracu.analytical';
import { evaluateAnalyticalResultsForSurvey } from './vracu.analytical-tables';
import { analysesInAssessment, FUTURE_EXCEEDANCE } from './vracu.lab-reports';
import { unmeasuredNoNote } from './vracu.readings';
import { matrixOmitted, matrixReason, matrixWaived } from './vracu.matrix-choice';
import { included, PDF_TITLES } from './vracu.sections';
import { CORRECTIVE_ACTIONS_CATALOG, VRACU_SCHEMA } from './vracu.constants';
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
import { actionProposals, actionsToReview, isActionCovered, isActionRejected } from './vracu.actions';
import { effectivenessCheck, missingActionFields, prescribedActions } from './vracu.prescriptions';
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

// Le azioni personalizzate non hanno un riferimento strutturato al componente.
// Le riportiamo integralmente nel piano, senza dedurre il collegamento dal titolo.
const links: Record<string, { checks: string[]; actions: string[] }> = {
  consegna: { checks: ['A1', 'A11'], actions: ['AC-AFS-04'] },
  distribuzione: { checks: ['A2', 'A3', 'A4', 'A5', 'A7'], actions: ['AC-AFS-03', 'AC-SPEC-01'] },
  serbatoi_afs: { checks: ['A9', 'A10'], actions: ['AC-AFS-01'] },
  accumuli_acs: { checks: ['B2', 'B3', 'B4', 'B5', 'B12', 'B13', 'B14'], actions: ['AC-ACS-01', 'AC-ACS-03', 'AC-ACS-05', 'AC-ACS-06'] },
  ricircolo_acs: { checks: ['B7', 'B8'], actions: ['AC-ACS-04'] },
  scambiatori: { checks: ['B9'], actions: [] },
  temperature: { checks: ['B6', 'F4'], actions: ['AC-AFS-03', 'AC-ACS-03'] },
  portata: { checks: ['A8'], actions: [] },
  rami_morti: { checks: ['A6', 'B11'], actions: ['AC-AFS-02', 'AC-ACS-02'] },
  filtri: { checks: ['C1', 'C2', 'C3'], actions: ['AC-DIS-01'] },
  addolcitori: { checks: ['C4', 'C5', 'C6', 'C10'], actions: ['AC-DIS-01'] },
  clorocopertura: { checks: ['C7', 'C8', 'C9'], actions: ['AC-DIS-02', 'AC-DIS-03'] },
  terminali: { checks: ['B10', 'D1', 'D2', 'D3', 'D4', 'D7', 'D8', 'D9'], actions: ['AC-TERM-01', 'AC-TERM-03', 'AC-TERM-TMV-01', 'AC-TERM-TMV-02'] },
  flussaggi: { checks: ['D5', 'D6'], actions: ['AC-TERM-02'] },
  uta_umidificazione: { checks: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'], actions: ['AC-SPEC-05', 'AC-SPEC-02'] },
  torri_evaporative: { checks: ['E7', 'E8', 'E9'], actions: ['AC-SPEC-04', 'AC-SPEC-02'] }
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

function writeObservations(w: PdfWriter, data: VracuChecklistData, actions: SelectedCorrectiveAction[]) {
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
    'Ogni scheda riporta le condizioni di riferimento, lo stato di fatto con l\'esito del rilievo (rilevato, rilevato in parte, non rilevabile, non verificato) e le singole verifiche con il relativo esito; le verifiche con esito negativo costituiscono non conformità e sono ricondotte alle azioni correttive.');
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
    const selected = actions.filter(a => !a.isCustom && links[id]?.actions.includes(a.catalogId || a.id));
    if (selected.length && included(data.pdfExcluded, '8.4')) {
      rows.push(['Azioni correttive (' + sec('8.4') + ')', selected.map(a => `${a.id} · ${a.title?.trim() || 'Titolo non indicato'}`).join('\n')]);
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

function writeOutcome(w: PdfWriter, data: VracuChecklistData, nodes: ThreeStageRiskNode[], thresholds?: AlertThresholdsPreferences) {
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

  w.note(analysesInAssessment(data, unmanagedExceedances(data, thresholds)));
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
  // Ogni segnalazione rimanda all'azione che la gestisce: senza azione resta aperta, oppure il tecnico ha scelto
  // di non prescriverla. La relazione distingue i due casi, come fa il § 8.4.
  const selected = data.selectedCorrectiveActions || [];
  const proposals = actionProposals(data, thresholds);
  const rows = points.map(p => {
    const relevant = p.actions.filter(id => proposals.has(id));
    const wanted = relevant.length ? relevant : p.actions;
    const inPlan = (id: string) => selected.filter(a => {
      const item = CORRECTIVE_ACTIONS_CATALOG.find(x => x.id === id);
      return !!item && isActionCovered([a], item);
    });
    const ids = [...new Set(wanted.flatMap(id => inPlan(id).map(a => a.id)))];
    const missing = relevant.filter(id => !inPlan(id).length);
    const declined = missing.length > 0 && missing.every(id => isActionRejected(data, id, proposals.get(id)!));
    const open = !declined && (!ids.length || missing.length > 0);
    return { p, ids, open, declined };
  });
  const pending = rows.filter(r => r.open).length;
  const declined = rows.filter(r => r.declined).length;
  const handled = rows.length - pending - declined;
  w.paragraph(`Segnalazioni · ${rows.length}. ` + (handled === rows.length
    ? `Tutte sono gestite dalle azioni correttive del ${sec('8.4')}, che indica responsabile, termine ed evidenza di chiusura.`
    : [
      `Le azioni prescritte ne coprono per intero ${handled} su ${rows.length}`,
      declined && `per ${declined} il tecnico ha valutato di non prescrivere una o più azioni proposte`,
      pending && (pending === 1 ? 'una resta aperta e richiede una decisione del tecnico' : `${pending} restano aperte e richiedono una decisione del tecnico`)
    ].filter(Boolean).join('; ') + '.'));
  w.table(['Ambito', 'Segnalazione', 'Gestione (' + sec('8.4') + ')'], rows.map(({ p, ids, open, declined }) => [
    area(p), p.text, [...ids, ...(open ? [ids.length ? 'Copertura parziale' : 'Nessuna azione prescritta'] : []),
      ...(declined ? [ids.length ? 'Altre azioni non prescritte per scelta del tecnico' : 'Azione non prescritta per scelta del tecnico'] : [])].join('\n')
  ]), [28, 47, 25]);
  w.note('La segnalazione si chiude con l’evidenza indicata nell’azione correttiva, non con la sola prescrizione.');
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

/**
 * Superamenti di Legionella registrati a cui il piano non risponde. Dove le Linee guida 2015 chiedono la disinfezione
 * (oltre 10.000 UFC/L; oltre 1.000 con più del 20% di positivi; oltre 100 in presenza di casi) conta solo quella;
 * altrimenti basta una delle azioni proposte per quel campione.
 */
function unmanagedExceedances(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): string[] {
  const planned = prescribedActions(data);
  const covered = (id: string) => {
    const item = CORRECTIVE_ACTIONS_CATALOG.find(x => x.id === id);
    return !!item && isActionCovered(planned, item);
  };
  const proposals = actionProposals(data, thresholds);
  const samples = (proposals.get('AC-DIS-03') || []).filter(o => o.key.startsWith('8.8:'));
  if (!samples.length || covered('AC-DIS-03')) return [];
  const { valutazionePrincipale: lot } = evaluateAnalyticalResultsForSurvey(data, thresholds);
  return samples.filter(o => {
    const row = data.legionellaRows.find(x => '8.8:' + x.id === o.key)!;
    const value = parseLegionellaSampleReading(row, { metodoLoDUfcL: data.structure.legionellaMetodoLoDUfcL }).effectiveForBandUfcL ?? 0;
    const disinfection = value > 10000 || (value > 1000 && lot.sogliaPrevalenzaSuperata) || (value > 100 && lot.presenzaCasi === 'SI');
    return disinfection || ![...proposals].some(([id, origins]) => origins.some(x => x.key === o.key) && covered(id));
  }).map(o => o.label.replace(/^Legionella /, ''));
}

/** Rilievi fuori criterio che nessuna azione confermata copre: una criticità aperta resta visibile anche nel definitivo. */
function openFindings(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): { pending: string[]; assessed: string[] } {
  const selected = data.selectedCorrectiveActions || [];
  const covered = new Set<string>();
  const uncovered = new Map<string, { text: string; rejected: boolean }>();
  for (const [id, origins] of actionProposals(data, thresholds)) {
    const item = CORRECTIVE_ACTIONS_CATALOG.find(x => x.id === id);
    const isCovered = !!item && isActionCovered(selected, item);
    const rejected = isActionRejected(data, id, origins);
    for (const o of origins) {
      if (isCovered) covered.add(o.key);
      else uncovered.set(o.key, { text: `${o.impianto} · ${o.label}`, rejected: rejected && (uncovered.get(o.key)?.rejected ?? true) });
    }
  }
  const list = [...uncovered].filter(([key]) => !covered.has(key)).map(([, x]) => x);
  return { pending: list.filter(x => !x.rejected).map(x => x.text), assessed: list.filter(x => x.rejected).map(x => x.text) };
}

function writeActions(w: PdfWriter, data: VracuChecklistData, actions: SelectedCorrectiveAction[], nodes: ThreeStageRiskNode[], negative: number, thresholds?: AlertThresholdsPreferences) {
  w.section('8.4', PDF_TITLES['8.4']);
  const open = openFindings(data, thresholds);
  if (actions.length) {
    const urgent = actions.filter(a => a.priorita === 'Alta / Urgente');
    w.paragraph(`Azioni correttive prescritte dal tecnico · ${actions.length}. Interventi ad alta priorità · ${urgent.length}.`);
    const incomplete = actions.flatMap(a => {
      const fields = missingActionFields(a);
      return fields.length ? [`${a.id} · ${fields.join(', ')}`] : [];
    });
    if (incomplete.length) {
      w.label('Dati da completare per ciascuna azione');
      w.bullets(incomplete);
    }
    if (urgent.length) {
      w.label('Interventi ad alta priorità');
      w.bullets(urgent.map(a => `${a.title?.trim() || a.id} · ${reportDate(a.scadenza?.trim()) || 'Termine non indicato'}`));
    }
    w.table(['Priorità', 'Azione correttiva', 'Responsabile', 'Termine', 'Chiusura e verifica'], actions.map(a => [
      a.priorita || 'Non indicata',
      [`${a.id} · ${a.title?.trim() || 'Titolo non indicato'}`, a.description !== a.title && a.description, originText(a), reportActionFindingText(a)].filter(Boolean).join('\n'),
      a.responsabile?.trim() || 'Non indicato', reportDate(a.scadenza?.trim()) || 'Non indicato', ['Evidenza di chiusura · ' + (a.evidenzaChiusura?.trim() || 'Non indicata'), 'Verifica dell’efficacia · ' + (effectivenessCheck(a) || 'Non indicata')].join('\n')
    ]), [11, 37, 14, 12, 26]);
    const reviews = actionsToReview(data, thresholds);
    if (reviews.length) {
      w.label('Azioni da riesaminare');
      w.note('I rilievi alla base di queste azioni sono cambiati dopo la conferma del tecnico.');
      w.bullets(reviews.map(r => r.message));
    }
  } else {
    // Le risposte «No» senza una proposta collegata non hanno ricevuto una decisione: restano da valutare.
    const origins = new Set([...actionProposals(data, thresholds).values()].flat().map(o => o.key));
    const undecided = [
      ...Object.entries(data.frAnswers).filter(([code, a]) => a.risposta === 'NO' && !origins.has('fr:' + code)),
      ...Object.entries(data.sez7Answers).filter(([code, a]) => a.risposta === 'NO' && !origins.has('s7:' + code))
    ].map(([code]) => code);
    const toAssess = [open.pending.length && 'i rilievi aperti elencati di seguito',
      undecided.length && `le risposte «No» senza un’azione proposta (${undecided.join(', ')})`].filter(Boolean).join(' e ');
    w.paragraph(resolveReportText(data.reportTextOverrides, 'report', 'azioni.notaVuota',
      open.assessed.length ? 'Non risultano azioni correttive prescritte' + (toAssess
        ? `. Per una parte dei rilievi il tecnico ha valutato di non prescrivere le azioni proposte; restano da valutare ${toAssess}.`
        : ': il tecnico ha valutato di non prescrivere le azioni proposte.')
        : negative && included(data.pdfExcluded, '8.1') ? 'Non risultano azioni correttive prescritte. Le verifiche con esito negativo riportate al ' + sec('8.1') + ' richiedono una valutazione del tecnico.'
        : 'Non risultano azioni correttive prescritte. La necessità di interventi va valutata sulla base delle evidenze disponibili.'));
  }
  if ((open.pending.length || open.assessed.length) && w.include?.('8.4.aperti', 'Rilievi senza azione correttiva confermata') !== false) {
    w.label('Rilievi senza azione correttiva confermata');
    if (open.pending.length) {
      w.note('I rilievi seguenti restano aperti. La scelta degli interventi spetta al tecnico.');
      w.bullets(open.pending);
    }
    if (open.assessed.length) {
      w.note('Per i rilievi seguenti il tecnico ha valutato di non prescrivere l’azione proposta.');
      w.bullets(open.assessed);
    }
  }
  const improvements = nodes.filter(n => n.azioneMiglioramento?.trim());
  if (improvements.length && w.include?.('8.4.miglioramenti', 'Interventi di miglioramento ISTISAN') !== false) {
    w.label('Proposte di miglioramento della matrice ISTISAN');
    w.note('Le proposte della matrice non costituiscono di per sé prescrizioni del tecnico.');
    w.table(['Evento', 'Intervento', 'Responsabile', 'Termine', 'Stato'], improvements.map(n => [
      n.nomeNodo, n.azioneMiglioramento, n.responsabileMiglioramento || 'Non indicato',
      reportDate(n.scadenzaMiglioramento) || 'Non indicato', formatImprovementStatusLabel(n.statoAttuazioneMiglioramento)
    ]), [21, 33, 17, 14, 15]);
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
  const negative = writeObservations(w, data, actions);
  writeOutcome(w, data, nodes, thresholds);
  writeHistory(w, data, nodes);
  writeActions(w, data, actions, nodes, negative, thresholds);
  writeWorkers(w, data);
}

import { outcomeNotConsidered } from './vracu.lab-reports';
import { materialsReference } from './vracu.norme';
import { PDF_TITLES, included } from './vracu.sections';
import { registerStatus } from './vracu.adaptive-text';
import type { PdfWriter } from './vracu.pdf-writer';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';
import { chapterRef, sec } from './vracu.report-order';
import { calculateSamplingPointsPlan } from './vracu.logic';
import { reviewFrequency } from './vracu.frequencies';

interface Operation {
  component: string;
  task: string;
  frequency: string;
  operator: string;
  prevention?: string;
}

// Solo le misure di controllo della fase 2. Gli interventi straordinari e
// migliorativi appartengono al capitolo 8 e non diventano attività ricorrenti.
function recordedControls(data: VracuChecklistData): (Operation & { byTechnician: boolean })[] {
  return (data.threeStageRiskNodes ?? [])
    .filter(n => !n.isExample && (n.misuraControllo?.trim() || n.descrizioneMisura?.trim()))
    .map(n => ({
      // Una misura proposta dall'app diventa del tecnico quando conferma l'evento o ne riscrive il testo.
      byTechnician: !n.propostaAutomatica || n.statoConfermaProposta === 'CONFERMATA' ||
        (n.misuraControllo?.trim() || '') !== (n.propostaAutomatica.testi?.['misuraControllo'] ?? n.misuraControllo?.trim() ?? ''),
      component: n.componente?.trim() || n.sistemaInteressato?.trim() || n.nomeNodo?.trim() || 'Non indicato',
      task: [...new Set([n.misuraControllo?.trim(), n.descrizioneMisura?.trim()].filter(Boolean))].join('\n'),
      frequency: n.frequenzaMonitoraggioMisura?.trim() || 'Non indicata',
      operator: n.responsabileMisura?.trim() || 'Non indicato'
    }));
}

/** Frequenze indicative coerenti con i criteri delle schede di sopralluogo.
 *  Una scheda vuota o una domanda non verificata non prova la presenza di un impianto. */
function proposedControls(d: VracuChecklistData): Operation[] {
  const ops: Operation[] = [];
  const add = (component: string, task: string, frequency: string, prevention: string, operator = 'Manutentore') =>
    ops.push({ component, task, frequency, operator, prevention });
  const absent = (key: string) => d.sez9Components[key]?.esito === 'non_presente';
  const seen = (key: string) => ['rilevato', 'rilevato_parte'].includes(d.sez9Components[key]?.esito);
  const confirmed = (code: string) => d.sez7Answers[code]?.risposta === 'SI';
  const hot = d.hotWater;
  const cold = d.coldWater;
  const storage = hot.modalitaProduzione !== 'NA' && !absent('accumuli_acs') &&
    (hot.bollitoriAccumuloPresenti === 'SI' || (!['NO', 'NA'].includes(hot.bollitoriAccumuloPresenti) && seen('accumuli_acs')));
  const circulation = hot.modalitaProduzione !== 'NA' && !absent('ricircolo_acs') && !d.ricircoloNonPresente && (hot.reteRicircoloPresente === 'SI' ||
    (!['NO', 'NA'].includes(hot.reteRicircoloPresente) && seen('ricircolo_acs')));
  const terminals = !absent('terminali') && (seen('terminali') || confirmed('D1') || confirmed('D2') || d.portataRows.some(r => r.terminale?.trim()));
  const temperatures = seen('temperature') || d.temperatureRows.some(r => r.tempAfs?.trim() || r.tempAcs?.trim());

  if (cold.fonte || hot.fonte || confirmed('A1') || d.general.circuitoValutazione)
    add('Distribuzione', 'Verifica del punto di consegna e aggiornamento dello schema di rete', 'A ogni modifica',
      'Individuazione delle derivazioni, protezione della rete dai riflussi e limitazione degli scambi termici tra circuiti.');
  if (cold.serbatoiRaccolta?.startsWith('SI_'))
    add('Serbatoi AFS', 'Ispezione delle protezioni e registrazione della pulizia dei serbatoi', 'Annuale',
      'Verifica dell’integrità dei coperchi e delle protezioni degli sfiati. Controllo dei depositi sul fondo e del ricambio dell’acqua.');
  if (['boiler_elettrico', 'pompa_calore', 'istantanea'].includes(hot.modalitaProduzione)) {
    const name = hot.modalitaProduzione === 'boiler_elettrico' ? 'Boiler elettrici' :
      hot.modalitaProduzione === 'pompa_calore' ? 'Pompe di calore' : 'Produzione istantanea ACS';
    add(name, 'Controllo della regolazione e della temperatura in uscita', 'Secondo il manuale del costruttore',
      'Verifica del funzionamento del generatore in relazione alle utenze servite e segnalazione di eventuali oscillazioni di temperatura.');
  }
  if (storage) {
    add('Accumuli ACS', 'Ispezione del fondo e registrazione dello spurgo, ove praticabile', 'Mensile',
      'Limitazione della stratificazione termica e dell’accumulo di sedimenti. Verifica della coibentazione e dell’accessibilità per la manutenzione.');
    ops.push({ component: 'Accumuli ACS', task: 'Verifica della disinfezione o della misura alternativa documentata',
      frequency: 'Semestrale', operator: 'Tecnico qualificato' });
  }
  if (circulation)
    add('Ricircolo ACS', 'Controllo delle pompe e misura della temperatura di ritorno di ciascuna colonna', 'Mensile',
      'Verifica del bilanciamento tra le colonne e individuazione dei rami con circolazione insufficiente.');
  if (hot.modalitaProduzione !== 'NA' && !absent('scambiatori') && (hot.modalitaProduzione === 'scambiatore' || seen('scambiatori') || confirmed('B9')))
    add('Scambiatori', 'Ispezione degli scambiatori e registrazione degli interventi di pulizia', 'Annuale',
      'Prevenzione delle incrostazioni e verifica della separazione tra il circuito dell’acqua sanitaria e il circuito tecnico.');
  if (!absent('filtri') && (seen('filtri') || confirmed('C1') || d.filtriRows.some(r => r.tipo === 'filtro')))
    add('Filtri', 'Verifica della presenza di sedimenti e della perdita di carico', 'Mensile',
      'Confronto della perdita di carico con i valori indicati dal costruttore. Registrazione degli interventi di pulizia o sostituzione.');
  if (!absent('addolcitori') && (seen('addolcitori') || confirmed('C4') || d.filtriRows.some(r => r.tipo === 'addolcitore')))
    add('Addolcitori', 'Controllo del ciclo di rigenerazione e della durezza dell’acqua in uscita', 'Secondo il manuale del costruttore',
      'Verifica delle condizioni delle resine e pulizia del serbatoio della salamoia.');
  if (d.structure.sistemaDisinfezione === 'SI')
    add('Disinfezione', 'Verifica del dosaggio e del disinfettante residuo nei punti di controllo', 'In funzione del trattamento',
      'Confronto delle misure con i valori previsti per il prodotto impiegato e verifica della taratura degli strumenti.');
  if (temperatures || terminals || storage || circulation)
    add('Temperature', 'Misura della temperatura in punti rappresentativi dei circuiti serviti', 'Mensile',
      'Registrazione del circuito, del punto, dell’ora e delle condizioni di prelievo per consentire il confronto delle misure nel tempo.');
  if (terminals)
    add('Terminali', 'Ispezione e decalcificazione dei terminali', 'Trimestrale',
      'Rimozione delle incrostazioni e sostituzione dei componenti deteriorati. Accertamento delle cause di eventuali riduzioni di portata segnalate.');
  if (d.tmvAudit?.presente === 'SI')
    add('Miscelatori termostatici', 'Controllo della taratura e dei dispositivi di sicurezza', 'Secondo il manuale del costruttore',
      'Verifica della protezione dalle ustioni e limitazione del ristagno nei tratti a valle del miscelatore.');
  if (seen('flussaggi') || d.ramiMortiRows.some(r => ['limitato_utilizzo', 'linea_stagionale'].includes(r.condizione)))
    add('Punti a uso saltuario', 'Registrazione dei flussaggi previsti dalla procedura della struttura', 'In funzione dell’utilizzo',
      'Aggiornamento dell’elenco dei punti a uso saltuario e verifica del ricambio d’acqua prima della ripresa del servizio.');
  if (d.aeraulic.presente === 'SI')
    add('Unità di trattamento dell’aria', 'Ispezione delle sezioni a contatto con acqua e condensa', 'Secondo il manuale del costruttore',
      'Prevenzione dei ristagni nelle bacinelle e verifica del deflusso delle condense.');
  if (d.coolingTowers.presente === 'SI' && !absent('torri_evaporative'))
    add('Torri evaporative', 'Verifica dello stato di pulizia, del trattamento dell’acqua e dei separatori di gocce', 'Secondo il programma di esercizio',
      'Limitazione della dispersione di aerosol e verifica delle condizioni di riavvio dopo i periodi di fermo.', 'Tecnico qualificato');

  const other = d.otherPlantsPresence;
  if (other.riuniti === 'presente')
    add('Riuniti odontoiatrici', 'Verifica delle condizioni igieniche e della manutenzione dei circuiti idrici', 'Secondo il manuale del costruttore',
      'Controllo del ricambio idrico e dei dispositivi antireflusso.', 'Personale incaricato');
  for (const [presence, name] of [[other.piscine, 'Piscine'], [other.vasche, 'Vasche idromassaggio']]) {
    if (presence === 'presente') add(name,
      'Registrazione delle verifiche sul ricambio, sulla filtrazione e sul trattamento dell’acqua', 'Secondo il piano di gestione',
      'Controllo dei parametri dell’acqua e delle condizioni igieniche del circuito di ricircolo.', 'Personale incaricato');
  }
  for (const [presence, name] of [[other.irrigazione, 'Irrigazione'], [other.fontane, 'Fontane']]) {
    if (presence === 'presente')
      add(name, 'Ispezione del circuito e degli ugelli', 'Alla riattivazione e durante l’uso',
        'Prevenzione dei ristagni e limitazione della diffusione di aerosol nelle aree frequentate.');
  }
  if (ops.length || d.legionellaRows.some(r => r.puntoPrelievo?.trim()))
    ops.push({ component: 'Campionamento', task: 'Verifica dei prelievi per la ricerca di Legionella e acquisizione dei referti di laboratorio',
      frequency: 'Secondo il programma di campionamento' + (included(d.pdfExcluded, '6.3') ? ' (' + sec('6.3') + ')' : ''), operator: 'Referente e laboratorio' });
  if (ops.length || d.structure.pianoGestione === 'SI' || d.structure.registroIgiene === 'SI')
    ops.push({ component: 'Riesame', task: 'Confronto delle registrazioni con gli esiti analitici e aggiornamento del piano',
      frequency: reviewFrequency(d).months ? reviewFrequency(d).label + ' e a ogni variazione rilevante' : 'A ogni variazione rilevante', operator: 'Gestore e valutatore' });
  return ops;
}

function communication(w: PdfWriter, d: VracuChecklistData): void {
  const { general, structure } = d;
  const site = general.denominazione?.trim();
  w.chapter(9, PDF_TITLES['9']);
  w.paragraph(`Si raccomanda alla direzione della struttura${site ? ' «' + site + '»' : ''} di informare il personale e gli addetti alla manutenzione sulle eventuali criticità, sulle precauzioni da adottare e sui recapiti per le segnalazioni.`);
  const contacts = [
    general.committente?.trim() && 'Committente · ' + general.committente.trim(),
    general.referente?.trim() && 'Referente in sede · ' + general.referente.trim(),
    general.gidi?.denominazioneReferente?.trim() && 'Gestore della distribuzione idrica interna · ' + general.gidi.denominazioneReferente.trim()
  ].filter(Boolean);
  if (contacts.length && w.include?.('9.contatti', 'Referenti e contatti') !== false) w.bullets(contacts);
  w.paragraph('Ogni segnalazione dovrebbe riportare la data, il punto interessato e la descrizione dell’anomalia. In caso di limitazioni d’uso, è opportuno comunicare agli utenti interessati le restrizioni previste, i tempi e le condizioni per la ripresa del servizio.');
  if (structure.utenzaFragile === 'SI')
    w.paragraph('Per gli utenti fragili segnalati in sede di sopralluogo, si raccomanda di concordare le precauzioni con il personale di assistenza e di verificare che ne siano informati gli addetti di tutti i turni.');
  if (structure.periodoEsercizio === 'stagionale' || (general.condizioni.impiantoFermo && !general.condizioni.impiantoEsercizio))
    w.paragraph('Prima della riapertura è opportuno comunicare agli incaricati le verifiche previste per la rimessa in servizio e documentarne gli esiti.');
}

/** Cadenze consigliate per la revisione della valutazione e per la ricerca di Legionella. */
function frequencies(w: PdfWriter, d: VracuChecklistData, thresholds?: AlertThresholdsPreferences): void {
  if (w.include?.('10.frequenze', 'Frequenze consigliate di revisione e monitoraggio') === false) return;
  const review = reviewFrequency(d);
  const sampling = calculateSamplingPointsPlan(d, thresholds);
  w.ensure(80); // Titolo e tabella restano sulla stessa pagina.
  w.label('Frequenze consigliate di revisione e monitoraggio');
  w.table(['Attività', 'Frequenza consigliata', 'Minimo indicato dalla fonte', 'Motivazione e riferimento'], [
    ['Revisione della valutazione del rischio', review.label, review.minimum, review.basis],
    ['Monitoraggio di Legionella', sampling.frequenzaMonitoraggio, sampling.frequenzaMinima, sampling.motivazioneFrequenza]
  ], [21, 20, 17, 42]);
  if (sampling.configurazioneIncompleta && !sampling.impiantiAssenti)
    w.note('La frequenza del monitoraggio è provvisoria. La descrizione degli impianti va completata.');
  w.paragraph('La revisione è anticipata in caso di modifiche agli impianti o alla tipologia di utenti e quando gli esiti analitici richiedono un intervento. La segnalazione di un possibile caso di legionellosi richiede una revisione urgente e un nuovo campionamento.');
  if (['CLASSE_A', 'CLASSE_B', 'CLASSE_C', 'CLASSE_D'].includes(d.structure.classePriorita || ''))
    w.note('Per gli edifici prioritari resta distinto il riesame almeno ogni 6 anni della valutazione e gestione del rischio dei sistemi di distribuzione interni, previsto dal D.Lgs. 18/2023, art. 6, c. 8.');
}

export function writePlan(w: PdfWriter, data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): void {
  communication(w, data);
  const recorded = recordedControls(data);
  const proposed = proposedControls(data);
  const plan = data.structure.pianoGestione;
  w.chapter(10, PDF_TITLES['10']);
  w.paragraph(plan === 'SI' ? 'La struttura dichiara di aver adottato un piano di gestione. Per le eventuali integrazioni si raccomanda un confronto con il programma dei controlli in vigore.'
    : plan === 'NO' ? 'La struttura dichiara di non aver adottato un piano di gestione. Prima dell’avvio dei controlli occorre definirne la periodicità e individuare i responsabili.'
    : plan === 'NA' ? 'In sede di sopralluogo il piano di gestione è stato indicato come non applicabile. L’eventuale adozione delle misure richiede una verifica preliminare del loro campo di applicazione.'
    : 'L’adozione del piano di gestione è da verificare. Prima dell’attuazione occorre confermare il programma delle attività, la periodicità e gli incarichi.');
  frequencies(w, data, thresholds);
  const table = (rows: Operation[]) => w.table(['Componente', 'Operazione', 'Periodicità', 'Incaricato'],
    rows.map(r => [r.component, r.task, r.frequency, r.operator]), [22, 40, 19, 19]);
  if (recorded.length && w.include?.('10.misure', 'Misure indicate dal tecnico') !== false) {
    const confirmed = recorded.filter(r => r.byTechnician), suggested = recorded.filter(r => !r.byTechnician);
    if (confirmed.length) {
      w.label('Misure indicate dal tecnico nella valutazione del rischio');
      table(confirmed);
    }
    if (suggested.length) {
      w.label('Misure raccomandate nella valutazione del rischio');
      table(suggested);
    }
  }
  if (proposed.length && w.include?.('10.proposte', 'Controlli ordinari raccomandati') !== false) {
    w.label('Controlli ordinari raccomandati');
    table(proposed);
    w.note('Le frequenze e gli incarichi sono raccomandazioni. Il gestore li recepisce nel piano adottato. Se esiste un piano approvato, valgono le indicazioni previste per le attività che disciplina. Per le altre attività occorre considerare le condizioni di esercizio e le istruzioni dei costruttori.');
  }
  if (!proposed.length && !recorded.length)
    w.paragraph('I dati disponibili non consentono di definire i controlli per i singoli impianti. A tal fine occorre completare il censimento e individuare i punti di verifica.');
  if (included(data.pdfExcluded, '14.1')) w.paragraph('L’Allegato 1 contiene le schede per la registrazione dei controlli.');
  if (data.selectedCorrectiveActions?.length && included(data.pdfExcluded, '8.4'))
    w.paragraph('Gli interventi correttivi di cui al ' + sec('8.4') + ' si documentano con rapporti separati.');

  w.chapter(11, PDF_TITLES['11']);
  w.table(['Riferimento', 'Ambito di applicazione'], [
    ['D.Lgs. 18/2023, modificato dal D.Lgs. 102/2025', 'Qualità delle acque destinate al consumo umano. L’art. 9 e l’Allegato VIII disciplinano la valutazione e la gestione del rischio nei sistemi di distribuzione interni e le classi di priorità degli edifici.'],
    ['D.Lgs. 18/2023, Allegato I, Parte D', 'Parametri per i sistemi di distribuzione interni: Legionella con valore di parametro inferiore a 1.000 UFC/L e piombo.'],
    ['D.Lgs. 81/2008, Titolo X', 'Valutazione dell’esposizione dei lavoratori agli agenti biologici, compresi i batteri del genere Legionella.'],
    ['Accordo Stato-Regioni del 7 maggio 2015', 'Linee guida per la prevenzione e il controllo della legionellosi. Gli allegati 12 e 13 riguardano la valutazione e le misure di controllo.'],
    ['Rapporti ISTISAN 22/32', 'Indirizzi tecnici per valutare e gestire la sicurezza dell’acqua nelle reti interne degli edifici.'],
    ['UNI EN ISO 11731', 'Metodo di prova per la ricerca e la conta di Legionella nei campioni d’acqua.'],
    materialsReference(data.general?.dataSopralluogo),
    ...(data.structure.sistemaDisinfezione === 'SI' || data.filtriRows.some(r => r.tipo) || proposed.some(r => ['Filtri', 'Addolcitori'].includes(r.component))
      ? [['D.M. 7 febbraio 2012, n. 25', 'Apparecchiature per il trattamento dell’acqua destinata al consumo umano.']] : []),
    ...(data.structure.sistemaDisinfezione === 'SI' || ['PT4', 'PT5', 'ENTRAMBI'].includes(data.structure.remfa?.tipoBiocida ?? '')
      ? [['D.Lgs. 18/2023, art. 11 e Allegato IX', 'Reagenti chimici e materiali filtranti (ReMaF) impiegati nel trattamento dell’acqua.'],
        ['Regolamento (UE) 528/2012', 'Immissione sul mercato e uso dei biocidi impiegati per la disinfezione dell’acqua.']] : [])
  ], [35, 65]);

  w.chapter(12, PDF_TITLES['12']);
  w.paragraph('I batteri del genere Legionella sono presenti negli ambienti acquatici e possono colonizzare le reti idriche degli edifici. L’inalazione di aerosol contaminato può causare la legionellosi. Le persone anziane, immunodepresse o affette da patologie croniche presentano un rischio maggiore di sviluppare forme gravi.');
  w.paragraph('Il ristagno dell’acqua, la temperatura e la presenza di depositi con biofilm possono influire sulla proliferazione di Legionella. Ciascun risultato analitico si riferisce al punto e al momento del prelievo. La valutazione del rischio considera anche le modalità di utilizzo dell’impianto e le caratteristiche delle persone esposte.');
  w.section('12.1', PDF_TITLES['12.1']);
  const assessment = ['4.1', '5.1', '6.1', '7', '8.1'].every(id => included(data.pdfExcluded, id));
  const controls = (recorded.length && included(data.pdfExcluded, '10.misure')) ||
    (proposed.length && included(data.pdfExcluded, '10.proposte'));
  w.bullets([
    (outcomeNotConsidered(data) ? 'La valutazione integra le informazioni sugli impianti e i rilievi del sopralluogo'
      : 'La valutazione integra le informazioni sugli impianti, i rilievi del sopralluogo e gli esiti analitici disponibili') + (assessment ? ' (capitoli da 4 a 8).' : '.'),
    'La gestione comprende la programmazione dei controlli' + (controls ? ' (' + chapterRef('10') + ')' : '') + ', la registrazione degli esiti e la verifica dell’efficacia degli interventi.',
    'In caso di variazioni delle condizioni di esercizio, le istruzioni vanno aggiornate e comunicate ' +
      (included(data.pdfExcluded, '9') ? 'ai destinatari individuati nel ' + chapterRef('9') + '.' : 'al personale e agli utenti interessati.')
  ]);

  w.chapter(13, PDF_TITLES['13']);
  const measures = proposed.flatMap(r => r.prevention ? [[r.component, r.prevention]] : []);
  if (measures.length) w.table(['Componente', 'Misura preventiva'], measures, [26, 74]);
  else w.paragraph('Le informazioni disponibili non consentono di individuare misure preventive specifiche. Occorre verificare la presenza dei componenti e le relative modalità di utilizzo.');
}

export function writeRegister(w: PdfWriter, data: VracuChecklistData): void {
  w.paragraph(registerStatus(data));
  w.paragraph('Il registro prevede una riga per ciascun controllo eseguito. La registrazione comprende il punto di controllo, il valore rilevato con la relativa unità di misura o l’esito della verifica, le eventuali anomalie e il riferimento al rapporto di intervento, se disponibile.');
  // A standalone register remains available when the whole plan is omitted.
  const standalone = !included(data.pdfExcluded, '10');
  const recorded = standalone || included(data.pdfExcluded, '10.misure') ? recordedControls(data) : [];
  const proposed = standalone || included(data.pdfExcluded, '10.proposte') ? proposedControls(data) : [];
  const rows = [...recorded, ...proposed];
  if (proposed.length) w.note('Le schede dei controlli raccomandati si utilizzano dopo l’adozione del piano da parte del gestore. Per i controlli già registrati non è necessaria una seconda annotazione.');
  const grid = () => w.table(['Data', 'Punto, valore o esito', 'Operatore', 'Note', 'Firma'],
    Array.from({ length: 3 }, () => ['', '\n', '', '', '']), [15, 30, 19, 21, 15]);
  if (!rows.length) {
    w.label('Componente e operazione ________________________________________');
    grid();
  }
  rows.forEach((op, index) => {
    w.ensure(index < recorded.length ? 76 : 64);
    w.label(`${op.component} · ${op.task}`);
    const status = index < recorded.length && recorded[index].byTechnician ? 'Misura indicata dal tecnico' : 'Controllo raccomandato';
    w.note(`${status}   /   Periodicità — ${op.frequency}   /   Incaricato — ${op.operator}`);
    grid();
  });
}

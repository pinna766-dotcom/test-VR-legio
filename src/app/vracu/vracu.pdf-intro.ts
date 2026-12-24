import { printedNote } from './vracu.component-checks';
import { unmeasuredNoNote } from './vracu.readings';
import { samplingHistoryLabel, samplingHistoryNote } from './vracu.sampling-history';
import { materialsLabel, REMAF_LABEL } from './vracu.norme';
import { PDF_TITLES, included } from './vracu.sections';
import { inspectionLimits, operatingConditions, preliminaryOutcome, previousAssessment } from './vracu.adaptive-text';
import { VRACU_SCHEMA } from './vracu.constants';
import {
  calculatePlantRisk,
  evaluateStructurePriorityClassification,
  formatLeadPipeLabel,
  isUnverifiedState,
  LEGACY_CLASS_MIGRATION
} from './vracu.logic';
import { formatFourStateLabel } from './vracu.labels';
import { resolveReportText } from './vracu.report-text';
import { reportDate } from './vracu.report-style';
import type { PdfWriter } from './vracu.pdf-writer';
import {
  BASIS_LABELS, columnLabel, hasPlantSurveyData, NETWORK_LABELS, pointsOfUseText, ZONE_USE_LABELS, zoneLabel
} from './vracu.plant-survey';
import type { ColdWaterSystem, VracuChecklistData } from './vracu.types';
import { chapterRef, num } from './vracu.report-order';

const join = (...values: (string | false | null | undefined)[]) => values.filter(Boolean).join(' · ');
const source = { rete_municipale: 'rete municipale', pozzo: 'pozzo', mista: 'alimentazione mista', '': '' };
const otherNames = {
  riuniti: 'Riuniti odontoiatrici', piscine: 'Piscine', vasche: 'Vasche idromassaggio',
  irrigazione: 'Irrigazione', fontane: 'Fontane'
};

export function pdfPlants(data: VracuChecklistData) {
  const others = Object.values(data.otherPlantsPresence);
  const presence = {
    FR_AF: true, FR_AC: true, FR_TC: data.coolingTowers.presente || 'NON_VERIFICATO',
    FR_IA: data.aeraulic.presente || 'NON_VERIFICATO',
    FR_ALTRI: others.includes('presente') ? 'presente' : others.some(v => isUnverifiedState(v))
      ? 'non_verificato' : others.includes('na') ? 'na' : 'assente'
  };
  return VRACU_SCHEMA.section5.map(plant => ({
    plant, risk: calculatePlantRisk(plant.id, data.frAnswers, presence[plant.id])
  }));
}

function riskFactors(w: PdfWriter, data: VracuChecklistData) {
  w.chapter(2, PDF_TITLES['2']);
  w.paragraph('La valutazione considera le condizioni che favoriscono la proliferazione di Legionella nell’acqua, la formazione di aerosol e la suscettibilità delle persone esposte. L’analisi segue il percorso dell’acqua dal punto di ingresso nell’edificio ai punti di erogazione.');
  w.section('2.1', PDF_TITLES['2.1']);
  const factors = [
    ['Rete di distribuzione', 'Un ricambio insufficiente favorisce il ristagno. La vicinanza delle condotte e un isolamento termico inadeguato possono causare il riscaldamento dell’acqua fredda e il raffreddamento dell’acqua calda.'],
    ['Terminali di erogazione', 'Le incrostazioni e il biofilm possono trattenere microrganismi nei rompigetto e nei soffioni. Durante l’erogazione si possono formare goccioline inalabili.']
  ];
  if (data.coldWater.serbatoiRaccolta?.startsWith('SI_'))
    factors.push(['Serbatoi di acqua fredda', 'Il ricambio insufficiente e i depositi sul fondo possono favorire la persistenza dei microrganismi.']);
  if (data.hotWater.bollitoriAccumuloPresenti === 'SI' || data.hotWater.modalitaProduzione === 'bollitore_accumulo')
    factors.push(['Accumuli di acqua calda', 'La temperatura al fondo può essere inferiore a quella di mandata. La stratificazione e i sedimenti possono ridurre l’efficacia dei controlli.']);
  if (data.hotWater.reteRicircoloPresente === 'SI')
    factors.push(['Ricircolo', 'Uno squilibrio idraulico tra le colonne può ridurre la circolazione e la temperatura dell’acqua nei rami più distanti.']);
  if (data.coolingTowers.presente === 'SI')
    factors.push(['Torri evaporative', 'Le gocce trascinate dal flusso d’aria possono disperdersi all’esterno della torre.']);
  if (data.aeraulic.presente === 'SI')
    factors.push(['Impianti aeraulici', 'Nelle sezioni umide, il flusso d’aria può trascinare goccioline di acqua stagnante.']);
  for (const [k, name] of Object.entries(otherNames)) {
    if (data.otherPlantsPresence[k as keyof typeof otherNames] === 'presente')
      factors.push([name, 'La valutazione riguarda il ricambio e il trattamento dell’acqua e le possibili vie di esposizione durante l’uso e la manutenzione.']);
  }
  w.table(['Componente', 'Fattori di rischio potenziali'], factors, [25, 75]);
  const detail = included(data.pdfExcluded, '5.1') && included(data.pdfExcluded, '8.1')
    ? ' I capitoli ' + num('5') + ' e ' + num('8') + ' riportano le condizioni rilevate presso la struttura.'
    : ' Per valutare la rilevanza di ciascun fattore occorre considerare le condizioni di esercizio e i rilievi disponibili.';
  w.note('La tabella sintetizza i fattori generali di rischio richiamati dalle Linee guida per la prevenzione e il controllo della legionellosi (2015) e dal rapporto ISTISAN 22/32.' + detail);
}

function siteProfile(w: PdfWriter, data: VracuChecklistData) {
  const { general: g, structure: s, naMotivi: na = {} } = data;
  const c = g.condizioni, docs = g.documentazioneConsegnata, mgr = g.gidi;
  const priority = evaluateStructurePriorityClassification(data);
  const classification = priority.classeNormativa === 'NON_PRIORITARIO'
    ? 'Edificio non prioritario ai fini dell’Allegato VIII' : priority.classeLabel;
  const classificationStatus = !priority.classeNormativa || priority.classeNormativa === 'NON_CLASSIFICATO'
    ? 'Classificazione in attesa di verifica tecnica'
    : join(classification, priority.confermataDaTecnico ? 'Confermata dal tecnico' : 'In attesa di conferma da parte del tecnico');
  const season = s.periodoEsercizio === 'stagionale'
    ? join('Stagionale', s.stagionaleDa && 'da ' + s.stagionaleDa, s.stagionaleA && 'a ' + s.stagionaleA)
    : s.periodoEsercizio === 'annuale' ? 'Annuale' : formatFourStateLabel(s.periodoEsercizio, na['periodoEsercizio']);
  w.chapter(3, PDF_TITLES['3']);
  const building = g.denominazione.trim() ? 'La valutazione riguarda la struttura «' + g.denominazione.trim() + '»' : 'La denominazione della struttura non è riportata nella documentazione di sopralluogo';
  const address = g.indirizzoCompleto?.trim();
  w.paragraph([building + '.', address && 'La sede oggetto del sopralluogo si trova in ' + address + '.', operatingConditions(data)].filter(Boolean).join(' '));
  const conditions = join(c.impiantoEsercizio && 'Impianto in esercizio', c.impiantoFermo && 'Impianto fermo',
    c.strutturaOccupata && 'Struttura occupata', c.strutturaChiusa && 'Struttura chiusa',
    c.temperaturaEsterna && 'Temperatura esterna ' + c.temperaturaEsterna + ' °C');
  const documents = join(docs.schemiIdraulici && 'Schemi idraulici', docs.registriManutenzione && 'Registri di manutenzione',
    docs.rapportiProvaPrecedenti && 'Rapporti di prova precedenti', docs.precedenteDVR && 'DVR precedente',
    docs.manualiUsoManutenzione && 'Manuali di uso e manutenzione', docs.planimetrie && 'Planimetrie');
  const rows = [
    ['Tipologia', s.tipologia || s.sottotipoPrioritario ? priority.tipologiaStrutturaLabel : 'Non indicata'], ['Periodo di esercizio', season],
    ['Condizioni al momento del sopralluogo', conditions || 'Non documentate'],
    ['Circuito esaminato', join(g.circuitoValutazione, g.circuitoSpecificare) || 'Non indicato'],
    ['Altri circuiti', g.altriCircuiti],
    ['Locali prioritari', join(formatFourStateLabel(s.localiPrioritari, na['localiPrioritari']), s.localiPrioritari === 'SI' && s.localiPrioritariQuali)],
    ['Utenza fragile', join(formatFourStateLabel(s.utenzaFragile, na['utenzaFragile']), s.utenzaFragile === 'SI' && s.utenzaFragileQuale)],
    ['Locali sanitari', join(formatFourStateLabel(s.localiSanitariInImmobile, na['localiSanitariInImmobile']), s.localiSanitariInImmobile === 'SI' && s.localiSanitariQuali, s.confineFisicoRete)],
    ['Reparti critici, acque termali o vasche per il parto', formatFourStateLabel(s.repartiCriticiPartoAcqua, na['repartiCriticiPartoAcqua'])],
    ['Referente in sede', g.referente || 'Nominativo non indicato'],
    ['Gestore della distribuzione idrica interna (GIDI)', join(mgr?.denominazioneReferente, mgr?.recapito, mgr?.emailPec, mgr?.cfPiva, mgr?.attoNomina) || 'Dati non disponibili'],
    ['Documenti consegnati', documents || 'Nessuna consegna documentata'],
    ['Rilievi fotografici', join(formatFourStateLabel(g.fotoEseguita, na['fotoEseguita']), g.fotoEseguita === 'SI' && g.fotoScatti && 'Fotografie dichiarate n. ' + g.fotoScatti)],
    ['Classificazione della struttura (Allegato VIII)', classificationStatus],
    ['Precedente valutazione del rischio di legionellosi', formatFourStateLabel(s.valutazioneEffettuata, na['valutazioneEffettuata'])],
    ['Piano di gestione adottato', formatFourStateLabel(s.pianoGestione, na['pianoGestione'])],
    ['Campionamenti precedenti', [samplingHistoryLabel(data, na['campionamentiEffettuati']), samplingHistoryNote(data)].filter(Boolean).join('\n')],
    ['Registro di igiene e manutenzione', formatFourStateLabel(s.registroIgiene, na['registroIgiene'])]
  ];
  w.table(['Elemento', 'Dati della struttura'], rows.filter(r => r[1]), [33, 67]);
  const recorded = priority.motivazioneRegistrata === LEGACY_CLASS_MIGRATION
    ? (priority.confermataDaTecnico ? '' : 'La classificazione precedente richiede una nuova verifica ai sensi dell’Allegato VIII.')
    : priority.motivazioneRegistrata;
  const motivation = resolveReportText(data.reportTextOverrides, 'report', 'sez2.motivazione', recorded || '');
  if (motivation.trim()) w.bullets([motivation]);
  if (priority.classeNormativa && priority.confermataDaTecnico) {
    w.note(priority.riferimentoNormativo);
    if (priority.obblighiApplicabili.length && w.include?.('3.obblighi', 'Obblighi per la classe indicata') !== false) { w.label('Obblighi per la classe indicata'); w.bullets(priority.obblighiApplicabili); }
    const notes = [...priority.raccomandazioni, ...priority.condizioniParticolari];
    if (notes.length && w.include?.('3.note', 'Raccomandazioni e condizioni particolari') !== false) { w.label('Raccomandazioni e condizioni particolari'); w.bullets(notes); }
  }
}

function preliminary(w: PdfWriter, data: VracuChecklistData) {
  w.chapter(4, PDF_TITLES['4']);
  w.paragraph('La valutazione preliminare si basa sulla lista di controllo dell’Allegato 12 alle Linee guida del 7 maggio 2015. Per ciascun impianto si assegna un punto a ogni risposta «No» e zero punti a ogni risposta «Sì». Le voci non applicabili (N.A.) sono escluse dal calcolo. In presenza di voci non verificate, il livello di rischio definitivo non è attribuibile.');
  const groups = pdfPlants(data);
  for (const { plant, risk } of groups) {
    if (risk.level === 'NON_PRESENTE' && !plant.factors.some(f => data.frAnswers[f.code]?.note?.trim())) continue;
    if (risk.completionPercentage === 0 && !plant.factors.some(f => data.frAnswers[f.code]?.note?.trim() || data.frAnswers[f.code]?.subValue)) continue;
    if (w.include?.('4.' + plant.id, plant.shortTitle) === false) continue;
    w.label(plant.shortTitle);
    w.table(['Codice', 'Fattore di rischio', 'Risposta', 'Note e motivazione'], plant.factors.map(f => {
      const a = data.frAnswers[f.code];
      const details = [printedNote(a?.note, f.code), a?.subValue && join(f.subField?.label, a.subValue), unmeasuredNoNote(data, f.code)].filter(Boolean);
      return [f.code, f.label, formatFourStateLabel(a?.risposta),
        details.join('\n') || (a?.risposta === 'NO' || a?.risposta === 'NA' ? 'Motivazione non riportata' : '—')];
    }), [12, 49, 13, 26]);
  }
  w.section('4.1', PDF_TITLES['4.1']);
  w.paragraph(preliminaryOutcome(groups.map(({ risk }) => risk)));
  w.table(['Impianto', 'Sì', 'No', 'N.A.', 'Voci non verificate', 'Livello', 'Fattori con risposta «No»'],
    groups.map(({ plant, risk: r }) => [
      plant.shortTitle, String(r.siCount), String(r.noCount), String(r.naCount), String(r.nonVerificatoCount),
      r.definitiveLevelImpossible ? join('Livello definitivo non attribuibile', r.provisionalLevelLabel) : r.levelLabel,
      r.noCodes.join(', ') || '—'
    ]), [25, 6, 6, 7, 12, 22, 22]);
  w.note(resolveReportText(data.reportTextOverrides, 'report', 'sez6.notaMetodologica',
    'Il livello di rischio si riferisce al singolo impianto.' + (included(data.pdfExcluded, '8.1')
      ? ' Il ' + chapterRef('8') + ' esamina le criticità riscontrate in relazione ai rilievi e alle misure di controllo.' : '')));
}

function materials(m: ColdWaterSystem['materialeCondutture']): string {
  const names = [m.acciaioZincato && 'acciaio zincato', m.rame && 'rame', m.multistrato && 'multistrato',
    m.pePpr && 'PE/PP-R', m.altro && (m.altroSpecificare || 'altro materiale')].filter((v): v is string => !!v);
  return new Intl.ListFormat('it', { type: 'conjunction' }).format(names);
}

function installations(w: PdfWriter, data: VracuChecklistData) {
  const { coldWater: c, hotWater: h, structure: s, coolingTowers: ct, aeraulic: air, naMotivi: na = {} } = data;
  w.chapter(5, PDF_TITLES['5']);
  w.section('5.1', PDF_TITLES['5.1']);
  const production = {
    scambiatore: 'mediante scambiatore di calore', bollitore_accumulo: 'con bollitore ad accumulo',
    boiler_elettrico: 'con boiler elettrico', pompa_calore: 'mediante pompa di calore', istantanea: 'con sistema istantaneo',
    '': '', NA: '', NON_VERIFICATO: ''
  }[h.modalitaProduzione];
  const coldSource = { rete_municipale: 'dalla rete municipale', pozzo: 'da pozzo', mista: 'da un sistema di approvvigionamento misto', '': '' }[c.fonte];
  const cistern = c.serbatoiRaccolta?.startsWith('SI_');
  const cold = [
    coldSource ? 'L’acqua fredda sanitaria (AFS) proviene ' + coldSource + '.' : 'La fonte di approvvigionamento dell’acqua fredda sanitaria (AFS) non è documentata.',
    c.serbatoiRaccolta === 'NO' ? 'La rete è priva di serbatoi di raccolta.' : cistern ? 'La rete comprende serbatoi di raccolta.' : '',
    materials(c.materialeCondutture) && 'Le condotte di distribuzione dell’AFS sono in ' + materials(c.materialeCondutture) + '.'
  ];
  const hot = [
    production ? 'L’acqua calda sanitaria (ACS) è prodotta ' + production + '.' : h.modalitaProduzione === 'NA'
      ? 'La produzione di acqua calda sanitaria (ACS) è indicata come non applicabile.' : 'La modalità di produzione dell’acqua calda sanitaria (ACS) non risulta verificata.',
    materials(h.materialeCondutture) && 'Le condotte di distribuzione dell’ACS sono in ' + materials(h.materialeCondutture) + '.',
    h.reteRicircoloPresente === 'SI' ? 'La rete dispone di un circuito di ricircolo.' : h.reteRicircoloPresente === 'NO' ? 'La rete è priva di ricircolo.' : ''
  ];
  w.paragraph(cold.filter(Boolean).join(' '));
  w.paragraph(hot.filter(Boolean).join(' '));
  const connections = (v: string, reason: string) => ['SERIE', 'PARALLELO'].includes(v) ? 'in ' + v.toLowerCase()
    : v === 'NA' ? 'Collegamento · ' + formatFourStateLabel(v, reason) : '';
  const tank = { SI_MURATURA: 'in muratura', SI_PREFABBRICATI: 'prefabbricati', SI_CEMENTO: 'in cemento armato', SI_ALTRO: c.serbatoiRaccoltaAltroSpecificare };
  const rows = [
    ['Serbatoi AFS', cistern ? join(c.numeroSerbatoi && 'N. ' + c.numeroSerbatoi, tank[c.serbatoiRaccolta as keyof typeof tank],
      connections(c.collegamentoIdraulico, na['cw_collegamentoIdraulico']), c.capacitaTotale && c.capacitaTotale + ' L totali', c.capacitaParziali) || 'Presenti'
      : formatFourStateLabel(c.serbatoiRaccolta, na['cw_serbatoiRaccolta']),
      cistern ? join('Pulizia annuale · ' + formatFourStateLabel(c.puliziaAnnuale, na['cw_puliziaAnnuale']),
        c.serbatoiRaccolta === 'SI_PREFABBRICATI' && 'Isolamento · ' + formatFourStateLabel(c.prefabbricatiIsolati, na['cw_prefabbricatiIsolati'])) : '—'],
    ['Condotte AFS', 'Presenza di piombo', join(formatLeadPipeLabel(c.presenzaTubazioniPiombo, na['cw_piombo']), c.descrizionePiombo)],
    ['Condotte ACS', join('Presenza di piombo', source[h.fonte] && 'Fonte ACS · ' + source[h.fonte]), join(formatLeadPipeLabel(h.presenzaTubazioniPiombo, na['hw_piombo']), h.descrizionePiombo)],
    ['Bollitori e accumuli ACS', h.bollitoriAccumuloPresenti === 'SI'
      ? join(h.numeroBollitori && 'N. ' + h.numeroBollitori, connections(h.collegamentoBollitori, na['hw_collegamentoBollitori']), h.capacitaTotale && h.capacitaTotale + ' L totali', h.capacitaParziali, h.portataBollitori) || 'Presenti'
      : formatFourStateLabel(h.bollitoriAccumuloPresenti, na['hw_bollitoriAccumuloPresenti']),
      h.bollitoriAccumuloPresenti === 'SI' ? 'Isolamento · ' + formatFourStateLabel(h.bollitoriIsolati, na['hw_bollitoriIsolati']) + '\nDisinfezione semestrale · ' + formatFourStateLabel(h.disinfezioneSemestraleBollitori, na['hw_disinfezioneSemestraleBollitori']) : '—'],
    ['Ricircolo ACS', formatFourStateLabel(h.reteRicircoloPresente, na['hw_reteRicircoloPresente']),
      h.reteRicircoloPresente === 'SI' ? 'In funzione · ' + formatFourStateLabel(h.ricircoloInFunzione, na['hw_ricircoloInFunzione']) : '—'],
    ['Disinfezione', formatFourStateLabel(s.sistemaDisinfezione, na['sistemaDisinfezione']),
      s.sistemaDisinfezione === 'SI' ? ['Dosaggio · ' + (['automatico','manuale'].includes(s.dosaggioDisinfezione) ? s.dosaggioDisinfezione : formatFourStateLabel(s.dosaggioDisinfezione, na['dosaggioDisinfezione'])),
        'Scheda di sicurezza · ' + formatFourStateLabel(s.schedaSicurezzaDisponibile, na['schedaSicurezzaDisponibile']),
        'Controllo automatico · ' + formatFourStateLabel(s.controlloAutomaticoDisinfezione, na['controlloAutomaticoDisinfezione'])].join('\n') : '—']
  ];
  if (s.remfa) {
    rows.push([materialsLabel(data.general?.dataSopralluogo), 'Conformità dei materiali a contatto con l’acqua',
      formatFourStateLabel(s.remfa.conformitaDm174, na['conformitaDm174']) +
      '\nArchiviazione delle dichiarazioni per 5 anni · ' + formatFourStateLabel(s.remfa.archiviazione5Anni, na['archiviazione5Anni'])]);
    if (s.remfa.tipoBiocida && s.remfa.tipoBiocida !== 'NESSUNO') rows.push([REMAF_LABEL, s.remfa.tipoBiocida, '—']);
  }
  w.table(['Componente', 'Caratteristiche', 'Riscontro'], rows, [23, 36, 41]);
  const limits = inspectionLimits(data);
  if (limits.length) w.bullets(limits);
  const generators = h.compartiGeneratori.filter(r => r.compartoEdificio || r.generatore || r.utenzeServite);
  if (generators.length && w.include?.('5.1.generatori', 'Generatori e utenze servite') !== false) w.table(['Comparto', 'Generatore', 'Utenze servite'], generators.map(r => [r.compartoEdificio, r.generatore, r.utenzeServite]), [25, 42, 33]);
  networkSurvey(w, data);
  if (h.terminaliPriviACS === 'presenti') w.paragraph('Risultano terminali privi di alimentazione ACS. ' + (h.terminaliPriviQualiQuanti || 'Il numero e l’ubicazione non sono indicati.'));
  const changes = (system: typeof c | typeof h, circuit: string, key: string) => {
    const title = 'Modifiche alla rete ' + circuit + ' negli ultimi 12 mesi';
    if (system.modifiche12Mesi === 'SI') return join(title, system.modificheDescrizione || 'Descrizione non disponibile');
    return system.modifiche12Mesi === 'NA' ? join(title, formatFourStateLabel('NA', na[key])) : '';
  };
  w.bullets([s.remfa?.noteReMaF || '',
    h.modalitaProduzione === 'NA' && na['hw_modalitaProduzione'] ? join('Produzione ACS', formatFourStateLabel('NA', na['hw_modalitaProduzione'])) : '',
    h.terminaliPriviACS === 'NA' ? join('Terminali privi di alimentazione ACS', formatFourStateLabel('NA', na['hw_terminaliPriviACS'])) : '',
    changes(c, 'AFS', 'cw_modifiche12Mesi'), changes(h, 'ACS', 'hw_modifiche12Mesi')]);
  w.section('5.2', PDF_TITLES['5.2']);
  const systems = [
    ['Torri evaporative', formatFourStateLabel(ct.presente, na['ct_presente'] || na['plant_torri']), ct.presente === 'SI'
      ? join(ct.numeroTorri && 'N. ' + ct.numeroTorri, ct.esercizio === 'annuale' ? 'Annuale' : ct.esercizio === 'stagionale' ? join('Stagionale', ct.stagionaleDa, ct.stagionaleA) : formatFourStateLabel(ct.esercizio, na['ct_esercizio']),
        'Iscrizione al catasto regionale · ' + formatFourStateLabel(ct.catastoRegionale, na['ct_catastoRegionale'])) : ''],
    ['Impianti aeraulici', formatFourStateLabel(air.presente, na['uta_presente'] || na['plant_aeraulici']), air.presente === 'SI'
      ? join(air.numeroUta && 'N. UTA ' + air.numeroUta, 'Umidificazione ad acqua · ' + formatFourStateLabel(air.umidificazioneAcquaLiquida, na['uta_umidificazioneAcquaLiquida'])) : '']
  ];
  for (const [k, name] of Object.entries(otherNames)) systems.push([name, formatFourStateLabel(data.otherPlantsPresence[k as keyof typeof otherNames], na['plant_' + k]), '']);
  w.table(['Impianto', 'Presenza', 'Dettagli'], systems, [32, 25, 43]);
  if (data.descrizioneLiberaImpianto?.trim() && w.include?.('5.2.note', 'Osservazioni del tecnico sugli impianti') !== false) {
    w.label('Osservazioni del tecnico sugli impianti');
    w.bullets([data.descrizioneLiberaImpianto]);
  }
}

/** Rilievo strutturato della rete (ISTISAN 22/32 § 5.4.2): consegna, colonne, zone e punti d'uso, connessioni. */
function networkSurvey(w: PdfWriter, data: VracuChecklistData) {
  const s = data.rilievoImpianto;
  if (!s || !hasPlantSurveyData(s) || w.include?.('5.1.rilievo', 'Rilievo della rete') === false) return;
  const na = data.naMotivi || {};
  const yes = (v: string, label: string) => v === 'SI' ? label : '';
  w.label('Rilievo della rete');
  if (s.baseRilievo) w.paragraph('Base del rilievo: ' + BASIS_LABELS[s.baseRilievo] + '.');
  const c = s.consegna;
  const delivery = join(c.ubicazione, yes(c.contatore, 'Contatore'), yes(c.valvolaNonRitorno, 'Valvola di non ritorno'),
    yes(c.pressurizzazione, 'Pressurizzazione'), c.valvolaNonRitorno === 'NO' && 'Valvola di non ritorno assente', c.note);
  if (delivery) w.paragraph('Punto di consegna: ' + delivery + '.');
  const generator = (id: string) => data.hotWater.compartiGeneratori.find(r => r.id === id);
  if (s.colonne.length) {
    w.table(['Colonna', 'Alimentazione', 'Edificio e piani serviti', 'Note'], s.colonne.map(col => [
      columnLabel(col) + (col.linea === 'ACS' ? '\n' + (col.ricircolata === 'SI' ? 'Ricircolata' : col.ricircolata === 'NO' ? 'Senza ricircolo' : 'Ricircolo ' + formatFourStateLabel(col.ricircolata, na['ricircolata']).toLowerCase()) : ''),
      col.linea === 'ACS' ? (generator(col.generatoreId)?.compartoEdificio || generator(col.generatoreId)?.generatore || '—') : 'Rete AFS',
      join(col.edificio, col.pianiServiti && 'Piani ' + col.pianiServiti) || '—',
      col.note || '—'
    ]), [20, 26, 30, 24]);
  }
  if (s.zone.length) {
    const columnCode = (id: string) => s.colonne.find(col => col.id === id)?.codice || '';
    w.table(['Zona', 'Uso', 'Colonne', 'Punti d’uso e dispositivi'], s.zone.map(z => [
      zoneLabel(z),
      join(z.uso && ZONE_USE_LABELS[z.uso], z.utenzaFragile && 'Utenza fragile') || '—',
      z.colonneIds.map(columnCode).filter(Boolean).join(', ') || '—',
      [pointsOfUseText(z), yes(z.rompigetto, 'Rompigetto installati'), yes(z.filtriPuntoUso, 'Filtri al punto d’uso'), z.note].filter(Boolean).join('\n') || '—'
    ]), [26, 18, 16, 40]);
  }
  if (s.connessioni.length) {
    w.table(['Rete collegata', 'Descrizione', 'Antiriflusso'], s.connessioni.map(x => [
      NETWORK_LABELS[x.rete], x.descrizione || '—', formatFourStateLabel(x.antiriflusso)
    ]), [30, 45, 25]);
  }
}

export function writeIntro(w: PdfWriter, data: VracuChecklistData, sampleSummary: string, summary: () => boolean = () => false) {
  const { general: g, structure: s } = data;
  w.chapter(1, PDF_TITLES['1']);
  const site = g.denominazione?.trim() ? ' della struttura «' + g.denominazione.trim() + '»' : ' della struttura in esame';
  w.paragraph('La presente relazione valuta il rischio di esposizione a Legionella e la sicurezza dell’acqua destinata al consumo umano nelle reti di distribuzione interna' + site + '. ' +
    (g.dataSopralluogo ? 'La valutazione si basa sui dati raccolti durante il sopralluogo del ' + reportDate(g.dataSopralluogo) + '.' : 'La data del sopralluogo non è riportata nella documentazione disponibile.'));
  w.paragraph('Il presente documento costituisce un’integrazione al documento di valutazione dei rischi (DVR) aziendale, per il rischio di esposizione a Legionella (D.Lgs. 81/2008, Titolo X).');
  w.paragraph(previousAssessment(data, reportDate(s.dataUltimoDVRL)));
  // La sintesi riporta già la frase sui risultati di laboratorio.
  if (!summary() && sampleSummary && included(data.pdfExcluded, '6.1')) w.paragraph(sampleSummary);
  if (data.reportTextOverrides?.report?.['sez1.notaGenerale'] && w.include?.('1.note', 'Nota del tecnico') !== false) {
    w.bullets([resolveReportText(data.reportTextOverrides, 'report', 'sez1.notaGenerale', '')]);
  }
  if (w.include?.('1.riferimenti', 'Riferimenti normativi e tecnici') !== false) w.table(['Profilo', 'Riferimento normativo', 'Documento tecnico'], [
    ['Rischio di legionellosi', 'D.Lgs. 81/2008, Titolo X', 'Linee guida del 7 maggio 2015, Allegato 12'],
    ['Acqua destinata al consumo umano', 'D.Lgs. 18/2023, modificato dal D.Lgs. 102/2025', 'Rapporti ISTISAN 22/32']
  ], [30, 34, 36]);
  riskFactors(w, data);
  siteProfile(w, data);
  preliminary(w, data);
  installations(w, data);
}

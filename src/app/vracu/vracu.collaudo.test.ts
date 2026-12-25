import { describe, expect, test } from 'vitest';
import {
  actionProposals, actionsToReview, createSelectedActionFromCatalog, isActionRejected, openActionProposals,
  reconfirmAction, rejectActionProposal
} from './vracu.actions';
import { measuredAnswers } from './vracu.answer-rules';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { answerHints, applyAnswerHints, applyDeclaredAnswers } from './vracu.declared-answers';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport } from './vracu.final-report';
import { applyIstisanAutoProposals, confirmIstisanNode } from './vracu.istisan-auto';
import {
  applyStructuralTemplate, calculateIstisanRisk, calculatePlantRisk, createDemoChecklistData, createInitialChecklistData,
  evaluateCrossConsistencyChecks, evaluateStructurePriorityClassification, proposePriorityClassForStructure, syncPlantPresence
} from './vracu.logic';
import { isAbove, isBelow, readMeasure } from './vracu.measure';
import { outOfAlert, temperatureReadings } from './vracu.readings';
import type { VracuChecklistData } from './vracu.types';
import { createFollowUpSurvey } from './vracu-workflow';

/**
 * Collaudo sui 14 casi richiesti, con dati sintetici e senza riferimenti a strutture reali.
 * Le regole generali si provano sulle tre configurazioni: semplice, con più circuiti indipendenti, incompleta.
 */
const T = DEFAULT_ALERT_THRESHOLDS;
const clone = <V>(v: V): V => JSON.parse(JSON.stringify(v)) as V;

/** Uffici: nessun accumulo, nessun ricircolo, nessun impianto speciale. */
function semplice(): VracuChecklistData {
  let d = createInitialChecklistData();
  d.surveyId = 'collaudo-semplice';
  d.general.denominazione = 'Edificio di prova S';
  d.general.dataSopralluogo = '2026-07-15';
  d.structure.sottotipoPrioritario = 'altra_collettiva';
  d.structure.classePriorita = 'CLASSE_D';
  d.hotWater.bollitoriAccumuloPresenti = 'NO';
  d.hotWater.reteRicircoloPresente = 'NO';
  d.hotWater.modalitaProduzione = 'istantanea';
  d.coldWater.serbatoiRaccolta = 'NO';
  for (const p of ['torri', 'aeraulici', 'riuniti', 'piscine', 'vasche', 'irrigazione', 'fontane'] as const) d = syncPlantPresence(d, p, 'NO');
  d.temperatureRows[0] = { ...d.temperatureRows[0], puntoControllo: 'Lavabo PT', tempAcs: '52', tempAfs: '18', tempoScorrimento: '60' };
  return applyDeclaredAnswers(d);
}

/** Struttura con ricovero: due centrali ACS, tre colonne, torri e UTA. */
function complessa(): VracuChecklistData {
  let d = createInitialChecklistData();
  d.surveyId = 'collaudo-complessa';
  d.general.denominazione = 'Edificio di prova C';
  d.general.dataSopralluogo = '2026-07-15';
  d.structure.sottotipoPrioritario = 'sanitaria_con_ricovero';
  d.structure.classePriorita = 'CLASSE_A';
  d.structure.tabellaRiferimento = 'TABELLA_6';
  d.hotWater.compartiGeneratori = [
    { id: 'g1', compartoEdificio: 'Ala Nord', generatore: 'Bollitore 1', utenzeServite: 'Degenze' },
    { id: 'g2', compartoEdificio: 'Ala Sud', generatore: 'Bollitore 2', utenzeServite: 'Ambulatori' }
  ];
  d.hotWater.bollitoriAccumuloPresenti = 'SI';
  d.hotWater.numeroBollitori = '2';
  d.hotWater.reteRicircoloPresente = 'SI';
  d.hotWater.ricircoloInFunzione = 'SI';
  d.ricircoloFooter.pompaRicircolo = 'continua';
  d = syncPlantPresence(d, 'torri', 'SI');
  d = syncPlantPresence(d, 'aeraulici', 'SI');
  const temp = (i: number, puntoControllo: string, tempAcs: string, tempAfs = '') =>
    d.temperatureRows[i] = { ...d.temperatureRows[i], puntoControllo, tempAcs, tempAfs, tempoScorrimento: '60' };
  temp(0, 'Lavabo Nord 1', '55', '18');
  temp(1, 'Doccia Sud 1', '53', '19');
  temp(2, 'Fondo bollitore Nord', '62');
  temp(3, 'Fondo bollitore Sud', '61');
  ['Colonna Nord', 'Colonna Sud', 'Colonna Est'].forEach((colonnaMontante, i) =>
    d.ricircoloRows[i] = { ...d.ricircoloRows[i], colonnaMontante, tempMandata: '60', tempRitorno: '52' });
  return applyDeclaredAnswers(d);
}

/** Dati in gran parte mancanti, con presenze mai dichiarate. */
function incompleta(): VracuChecklistData {
  const d = createInitialChecklistData();
  d.surveyId = 'collaudo-incompleta';
  d.general.dataSopralluogo = '2026-07-15';
  d.temperatureRows[0] = { ...d.temperatureRows[0], puntoControllo: 'Doccia spogliatoio' };
  return applyDeclaredAnswers(d);
}

const CONFIG = [['semplice', semplice], ['complessa', complessa], ['incompleta', incompleta]] as const;
const setAcs = (d: VracuChecklistData, v: string, i = 0) => {
  d.temperatureRows[i] = { ...d.temperatureRows[i], tempAcs: v, tempoScorrimento: '60' };
  return d;
};
const measured = (d: VracuChecklistData, code: string) => measuredAnswers(d).find((x) => x.code === code)?.esito;
const codes = (d: VracuChecklistData) => evaluateCrossConsistencyChecks(d, T).checks.filter((c) => c.status === 'BLOCCO' || c.status === 'INCOERENZA').map((c) => c.code);
const check = (d: VracuChecklistData, code: string) => evaluateCrossConsistencyChecks(d, T).checks.find((c) => c.code === code);
const text = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d, T).blocks);
const item = (id: string) => CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === id)!;

describe.each(CONFIG)('configurazione %s', (_name, make) => {
  test('1. un numero scritto cifra per cifra e poi corretto lascia solo l’esito dell’ultimo valore', () => {
    const d = make();
    for (const v of ['4', '45', '45,', '45,5']) setAcs(d, v);
    expect(measured(d, 'FR.AC.6')).toBe('NO');
    expect(actionProposals(d, T).has('AC-ACS-03')).toBe(true);
    // Il tecnico accetta la risposta suggerita, poi corregge la lettura
    const hint = answerHints(d).get('fr:FR.AC.6')!;
    let next = applyDeclaredAnswers(applyAnswerHints(d, [hint]));
    expect(next.frAnswers['FR.AC.6']).toMatchObject({ risposta: 'NO', note: expect.stringContaining('45,5') });
    next = applyDeclaredAnswers(setAcs(clone(next), '54,5'));
    expect(next.frAnswers['FR.AC.6'].risposta).toBe('NON_VERIFICATO');
    expect(next.frAnswers['FR.AC.6'].note).toBe('');
    expect(measured(next, 'FR.AC.6')).toBe('SI');
    expect(actionProposals(next, T).has('AC-ACS-03')).toBe(false);
  });

  test('1b. la nota modificata dal tecnico non viene toccata quando cambia la misura', () => {
    let d = setAcs(make(), '45');
    d = applyAnswerHints(d, [answerHints(d).get('fr:FR.AC.6')!]);
    d.frAnswers['FR.AC.6'].note = 'Caldaia ferma per guasto, da ripetere';
    d = applyDeclaredAnswers(setAcs(clone(d), '55'));
    expect(d.frAnswers['FR.AC.6']).toMatchObject({ risposta: 'NO', note: 'Caldaia ferma per guasto, da ripetere' });
    // La discordanza non è silenziosa
    expect(measured(d, 'FR.AC.6')).toBe('SI');
  });

  test('2. due letture discordanti dello stesso punto restano entrambe e vengono segnalate', () => {
    const d = setAcs(make(), '46');
    const name = d.temperatureRows[0].puntoControllo;
    d.temperatureRows[7] = { ...d.temperatureRows[7], puntoControllo: name, tempAcs: '54', tempoScorrimento: '60' };
    const c = check(d, 'MISURE-DISCORDANTI')!;
    expect(c.message).toContain('46 °C');
    expect(c.message).toContain('54 °C');
    expect(c.reviewTargets).toHaveLength(2);
    expect(temperatureReadings(d).filter((r) => r.name === name && r.circuit === 'ACS')).toHaveLength(2);
    expect(measured(d, 'FR.AC.6')).toBe('NO');
    expect(reviewFinalReport(d, T).draft).toBe(true);
  });

  test('3. impianto presente, assente e di nuovo presente: le voci si escludono, lo storico resta, serve la riconferma', () => {
    let d = syncPlantPresence(make(), 'torri', 'SI');
    d.frAnswers['FR.TC.1'] = { risposta: 'NO', note: 'Separatore di gocce danneggiato' };
    d = applyDeclaredAnswers(syncPlantPresence(d, 'torri', 'NO'));
    expect(d.frAnswers['FR.TC.1'].risposta).toBe('NA');
    expect(actionProposals(d, T).has('AC-SPEC-04')).toBe(false);
    expect(d.risposteArchiviate?.['fr:FR.TC.1']).toEqual({ risposta: 'NO', nota: 'Separatore di gocce danneggiato' });
    d = applyDeclaredAnswers(syncPlantPresence(d, 'torri', 'SI'));
    expect(d.frAnswers['FR.TC.1'].risposta).toBe('NON_VERIFICATO');
    const hint = answerHints(d).get('fr:FR.TC.1')!;
    expect(hint).toMatchObject({ esito: 'NO', testo: 'Separatore di gocce danneggiato' });
    expect(applyAnswerHints(d, [hint]).frAnswers['FR.TC.1']).toMatchObject({ risposta: 'NO', note: 'Separatore di gocce danneggiato' });
  });

  test('3b. accumulo assente ma misurato: il conflitto blocca il definitivo, la misura non viene cancellata', () => {
    const d = make();
    d.hotWater.bollitoriAccumuloPresenti = 'NO';
    d.temperatureRows[9] = { ...d.temperatureRows[9], puntoControllo: 'Fondo bollitore B', tempAcs: '48', tempoScorrimento: '60' };
    const next = applyDeclaredAnswers(d);
    expect(next.temperatureRows[9].tempAcs).toBe('48');
    expect(check(next, 'COMPONENTE-ASSENTE')?.blocking).toBe(true);
  });

  test('4. ignoto, mancante, zero e vuoto non sono equivalenti', () => {
    expect(readMeasure('')).toEqual({ state: 'vuoto', value: null });
    expect(readMeasure(null).state).toBe('vuoto');
    expect(readMeasure('0')).toEqual({ state: 'valido', value: 0 });
    expect(readMeasure('n.d.').state).toBe('non_misurabile');
    expect(readMeasure('48-52').state).toBe('non_valido');
    expect(readMeasure('45abc').state).toBe('non_valido');
    const empty = setAcs(make(), '');
    const zero = setAcs(make(), '0');
    const id = empty.temperatureRows[0].id;
    const of = (d: VracuChecklistData) => temperatureReadings(d).filter((r) => r.id === id && r.circuit === 'ACS').map((r) => outOfAlert(r, T));
    expect(of(empty)).toEqual([]);
    expect(of(zero)).toEqual([true]);
    expect(of(setAcs(make(), 'n.d.'))).toEqual([null]);
    // Presenza ignota: la voce resta aperta, non diventa «N.A.»
    const d = make();
    d.hotWater.bollitoriAccumuloPresenti = 'NON_VERIFICATO';
    const open = applyDeclaredAnswers(d);
    expect(open.frAnswers['FR.AC.1'].risposta).toBe('NON_VERIFICATO');
  });

  test('4b. un valore illeggibile non sparisce: resta scritto, viene segnalato e tiene la relazione in bozza', () => {
    const d = setAcs(make(), '4 5');
    expect(check(d, 'MISURA-NON-LEGGIBILE')?.message).toContain('4 5');
    expect(measured(d, 'FR.AC.6')).toBe('SOSPESO');
    expect(d.temperatureRows[0].tempAcs).toBe('4 5');
    expect(reviewFinalReport(d, T).draft).toBe(true);
  });

  test('5. sotto, uguale e sopra la soglia, con la virgola e senza arrotondare prima', () => {
    const limit = T.acsErogazioneMinC;
    const row = (v: string) => outOfAlert(temperatureReadings(setAcs(make(), v)).find((r) => r.id === make().temperatureRows[0].id && r.circuit === 'ACS')!, T);
    expect(row(String(limit - 0.01).replace('.', ','))).toBe(true);
    expect(row(String(limit))).toBe(false);
    expect(row(String(limit + 0.01).replace('.', ','))).toBe(false);
    expect([measured(setAcs(make(), '49,96'), 'FR.AC.6'), measured(setAcs(make(), '50'), 'FR.AC.6'), measured(setAcs(make(), '50,04'), 'FR.AC.6')]).toEqual(['NO', 'SOSPESO', 'SI']);
    for (const [v, below, above] of [['<45', true, false], ['<60', null, null], ['>45', null, null], ['≥50', false, null], ['>50', false, true]] as const) {
      expect([v, isBelow(readMeasure(v), 50), isAbove(readMeasure(v), 50)]).toEqual([v, below, above]);
    }
  });

  test('6. dichiarazioni discordanti tra anagrafica e check list: nessuna viene sovrascritta', () => {
    const d = make();
    d.general.documentazioneConsegnata.registriManutenzione = true;
    d.structure.registroIgiene = 'NO';
    const next = applyDeclaredAnswers(d);
    expect(check(next, 'DICHIARAZIONI-DISCORDANTI')?.message).toContain('registro d’igiene');
    expect([next.general.documentazioneConsegnata.registriManutenzione, next.structure.registroIgiene]).toEqual([true, 'NO']);
  });

  test('7. punti previsti, referto parziale e risultato «<» restano stati distinti', () => {
    const d = make();
    const row = (i: number, x: object) => d.legionellaRows[i] = { ...d.legionellaRows[i], circuito: 'ACS', limiteRiferimento: '≤ 100 UFC/L', ...x };
    row(0, { puntoPrelievo: 'Punto L1' });
    row(1, { puntoPrelievo: 'Punto L2' });
    expect(actionProposals(d, T).has('AC-DIS-04')).toBe(false);
    const planned = text(d);
    expect(planned).toContain('Punto L1');
    row(0, { puntoPrelievo: 'Punto L1', valoreRilevato: '<100' });
    const partial = text(d);
    expect(partial).toMatch(/< ?100/);
    expect(actionProposals(d, T).has('AC-DIS-04')).toBe(false);
    row(1, { puntoPrelievo: 'Punto L2', valoreRilevato: '1200' });
    expect(actionProposals(d, T).get('AC-DIS-04')?.map((o) => o.label).join()).toContain('Punto L2');
    expect(actionProposals(d, T).get('AC-DIS-04')).toHaveLength(1);
  });

  test('8. il cambio di classe rivaluta gli obblighi', () => {
    const d = make();
    const of = (classe: 'CLASSE_A' | 'CLASSE_C' | 'CLASSE_D', sottotipoPrioritario: VracuChecklistData['structure']['sottotipoPrioritario']) => {
      d.structure = { ...d.structure, classePriorita: classe, sottotipoPrioritario, classePrioritaConfermata: true };
      expect(proposePriorityClassForStructure(d.structure).classeProposta).toBe(classe);
      return evaluateStructurePriorityClassification(d).obblighiApplicabili.join(' ');
    };
    expect(of('CLASSE_A', 'sanitaria_con_ricovero')).toMatch(/Piano di Sicurezza dell'Acqua/i);
    expect(of('CLASSE_C', 'ricettiva_alberghiera')).not.toMatch(/Piano di Sicurezza dell'Acqua/i);
    expect(of('CLASSE_D', 'altra_collettiva')).not.toMatch(/Piano di Sicurezza dell'Acqua/i);
  });

  test('9. più rilievi per la stessa azione danno una sola azione con tutte le origini; ambiti diversi restano separati', () => {
    const d = setAcs(make(), '44');
    d.temperatureRows[8] = { ...d.temperatureRows[8], puntoControllo: 'Doccia prova 2', tempAcs: '43', tempAfs: '24', tempoScorrimento: '60' };
    const p = actionProposals(d, T);
    expect(p.get('AC-ACS-03')).toHaveLength(2);
    expect(p.get('AC-AFS-03')).toHaveLength(1);
    expect(p.get('AC-ACS-03')!.every((o) => o.impianto === 'Acqua calda sanitaria')).toBe(true);
    expect(p.get('AC-AFS-03')![0].impianto).toBe('Acqua fredda sanitaria');
    expect(openActionProposals(d, T).filter((x) => x.item.id === 'AC-ACS-03')).toHaveLength(1);
  });

  test('10. azione confermata e poi rilievo modificato: resta com’è, va riesaminata, si può riconfermare', () => {
    let d = setAcs(make(), '44');
    d.selectedCorrectiveActions = [{ ...createSelectedActionFromCatalog(item('AC-ACS-03'), d, T), description: 'Testo del tecnico' }];
    expect(actionsToReview(d, T)).toEqual([]);
    setAcs(d, '47');
    expect(actionsToReview(d, T)[0].stato).toBe('rilievo_cambiato');
    expect(d.selectedCorrectiveActions[0].description).toBe('Testo del tecnico');
    expect(codes(d)).toContain('AZIONE-DA-RIESAMINARE');
    expect(reviewFinalReport(d, T).draft).toBe(true);
    d = reconfirmAction(d, 'AC-ACS-03', T);
    expect(actionsToReview(d, T)).toEqual([]);
    expect(d.selectedCorrectiveActions![0].description).toBe('Testo del tecnico');
    setAcs(d, '55');
    expect(actionsToReview(d, T)[0].stato).toBe('rilievo_assente');
  });

  test('10b. una proposta respinta non torna per lo stesso rilievo e torna per uno nuovo', () => {
    let d = setAcs(make(), '44');
    d = rejectActionProposal(d, 'AC-ACS-03', T);
    setAcs(d, '45');
    expect(openActionProposals(d, T).some((x) => x.item.id === 'AC-ACS-03')).toBe(false);
    d.temperatureRows[8] = { ...d.temperatureRows[8], puntoControllo: 'Doccia nuova', tempAcs: '41', tempoScorrimento: '60' };
    expect(isActionRejected(d, 'AC-ACS-03', actionProposals(d, T).get('AC-ACS-03')!)).toBe(false);
    expect(openActionProposals(d, T).some((x) => x.item.id === 'AC-ACS-03')).toBe(true);
  });

  test('11. un’azione soltanto prevista non riduce il rischio e la matrice iniziata resta incompleta', () => {
    const d = setAcs(make(), '44');
    d.threeStageRiskNodes = applyIstisanAutoProposals(d).nodes;
    const before = calculateIstisanRisk(d, T);
    d.selectedCorrectiveActions = [createSelectedActionFromCatalog(item('AC-ACS-03'), d, T)];
    const after = calculateIstisanRisk(d, T);
    expect(after.livelloRischio).toBe(before.livelloRischio);
    if (d.threeStageRiskNodes.length) expect(reviewFinalReport(d, T).draft).toBe(true);
    const plant = (x: VracuChecklistData) => calculatePlantRisk('FR_AC', x.frAnswers);
    expect(plant({ ...d, selectedCorrectiveActions: [] })).toEqual(plant(d));
  });

  test('12. due salvataggi, due esportazioni e un nuovo sopralluogo: nessun dato perso, duplicato o ereditato', () => {
    let d = setAcs(make(), '44');
    d = applyAnswerHints(d, [answerHints(d).get('fr:FR.AC.6')!]);
    d = rejectActionProposal(d, 'AC-ACS-03', T);
    d.legionellaRows[0] = { ...d.legionellaRows[0], puntoPrelievo: 'Punto L1', circuito: 'ACS', valoreRilevato: '300' };
    const once = applyDeclaredAnswers(clone(d));
    const twice = applyDeclaredAnswers(clone(once));
    expect(twice).toEqual(once);
    expect(twice.azioniRespinte).toEqual(d.azioniRespinte);
    expect(twice.noteSuggerite).toEqual(d.noteSuggerite);
    const raw = JSON.stringify(once);
    expect(text(once)).toBe(text(once));
    expect(JSON.stringify(once)).toBe(raw);
    const next = createFollowUpSurvey(once);
    expect(next.surveyId).not.toBe(once.surveyId);
    expect(next.legionellaRows[0]).toMatchObject({ puntoPrelievo: 'Punto L1' });
    expect(next.legionellaRows[0].valoreRilevato || '').toBe('');
    expect(next.temperatureRows.some((r) => r.tempAcs)).toBe(false);
    expect(next.azioniRespinte ?? {}).toEqual({});
    expect(next.selectedCorrectiveActions ?? []).toEqual([]);
    expect(next.firme.tecnicoFirmaDataUrl).toBe('');
  });

  test('13. un estratto non cambia dati, rischio, azioni e controlli', () => {
    const full = setAcs(make(), '44');
    const part = { ...clone(full), pdfExcluded: ['4', '6', '7'], disinfectionKinetics: { ...clone(full).disinfectionKinetics!, includiNelReport: false } };
    expect(calculateIstisanRisk(part, T)).toEqual(calculateIstisanRisk(full, T));
    expect([...actionProposals(part, T)]).toEqual([...actionProposals(full, T)]);
    expect(codes(part)).toEqual(codes(full));
    // Ogni riga di tabella dell'estratto è uguale nell'integrale, a meno di numerazione e rinvii
    const rows = (d: VracuChecklistData) => buildFinalReport(d, T).blocks.flatMap((b) => b.kind === 'table' ? b.rows.map((r) => JSON.stringify(r).replace(/ ?\((§|cap|scheda di sopralluogo)[^)]*\)|§ ?[\d.]+|scheda di sopralluogo|cap\. \d+/g, '')) : []);
    const all = new Set(rows(full));
    expect(rows(part).length).toBeGreaterThan(0);
    expect(rows(part).filter((r) => !all.has(r))).toEqual([]);
  });
});

test('4c. in una pratica nuova nessuna misura, presenza o documento è già compilato', () => {
  const d = createInitialChecklistData();
  expect(d.disinfectionKinetics).toMatchObject({ agenteDisinfettante: '', concentrazioneResiduo: null, tempoContattoMinuti: null, phRilevato: null, temperaturaAcqua: null });
  expect(d.leadRows!.every((r) => !r.tempoRistagnoOre)).toBe(true);
  for (const type of ['sanitaria_rsa', 'recettivo_hotel', 'terziario_uffici'] as const) {
    const x = applyStructuralTemplate(d, type);
    expect({ ...x, structure: null, istisanAssessment: null }).toEqual({ ...d, structure: null, istisanAssessment: null });
    expect([x.structure.registroIgiene, x.structure.pianoGestione, x.structure.campionamentiEffettuati, x.structure.sistemaDisinfezione, x.structure.remfa?.conformitaDm174, x.structure.periodoEsercizio])
      .toEqual(Array(6).fill('NON_VERIFICATO'));
  }
});

test('4d. la cinetica tipica delle vecchie pratiche viene segnalata, non cancellata', () => {
  const d = semplice();
  const typical = { concentrazioneResiduo: 0.2, tempoContattoMinuti: 30, phRilevato: 7.4, temperaturaAcqua: 20 };
  d.disinfectionKinetics = { ...d.disinfectionKinetics!, agenteDisinfettante: 'ipoclorito_sodio', includiNelReport: true, ...typical };
  expect(codes(d)).toContain('CINETICA-NON-MISURATA');
  expect(d.disinfectionKinetics).toMatchObject(typical);
  d.disinfettanteRows[0] = { ...d.disinfettanteRows[0], puntoMisura: 'Dosaggio', disinfettanteResiduo: '0,2' };
  expect(codes(d)).not.toContain('CINETICA-NON-MISURATA');
});

test('5b. ogni tipo di punto si confronta con la propria soglia', () => {
  const d = complessa();
  const fondo = temperatureReadings(d).filter((r) => r.kind === 'accumulo');
  expect(fondo).toHaveLength(2);
  setAcs(d, '58', 2);
  // 58 °C è conforme a un rubinetto e non a un accumulo
  expect(measured(d, 'B5')).toBe('NO');
  expect(measured(d, 'FR.AC.6')).toBe('SI');
  expect(actionProposals(d, T).has('AC-ACS-04')).toBe(false);
});

test('8b. circuiti indipendenti: il rilievo di un generatore non passa all’altro e i fattori contano per impianto', () => {
  const d = complessa();
  d.ricircoloRows[1] = { ...d.ricircoloRows[1], tempRitorno: '44' };
  const o = actionProposals(d, T).get('AC-ACS-04')!;
  expect(o).toHaveLength(1);
  expect(o[0].label).toContain('Colonna Sud');
  expect(o[0].label).not.toContain('Nord');
  d.frAnswers['FR.AC.3'] = { risposta: 'NO', note: 'Ramo morto' };
  expect(calculatePlantRisk('FR_AC', d.frAnswers).noCount).toBe(1);
  expect(calculatePlantRisk('FR_AF', d.frAnswers).noCount).toBe(0);
});

test('11b. una matrice confermata si riapre se cambiano i dati e il giudizio del tecnico resta scritto', () => {
  const d = complessa();
  d.threeStageRiskNodes = applyIstisanAutoProposals(d).nodes.map((n) => confirmIstisanNode(n, 'Tecnico di prova'));
  const node = d.threeStageRiskNodes[0];
  setAcs(d, '40', 2);
  setAcs(d, '41', 3);
  const after = applyIstisanAutoProposals(d).nodes.find((n) => n.sorgenteAutomatica === node.sorgenteAutomatica)!;
  expect(after.probabilitaIniziale).toBe(node.probabilitaIniziale);
  expect(after.propostaAutomatica!.testi).toBeTruthy();
});

test('14. una non conformità reale, documentata e senza dati in conflitto può stare nella relazione definitiva', () => {
  const d = createDemoChecklistData();
  const review = reviewFinalReport(d, T);
  expect(Object.values(d.frAnswers).some((a) => a.risposta === 'NO')).toBe(true);
  expect(review.blockers).toEqual([]);
  expect(review.draft).toBe(false);
  expect(buildFinalReport(d, T).draft).toBe(false);
  // Lo stesso fascicolo con una contraddizione determinante torna bozza, ma la relazione si genera comunque
  d.frAnswers['FR.AC.6'] = { risposta: 'SI', note: '' };
  d.temperatureRows[0] = { ...d.temperatureRows[0], tempAcs: '41', tempoScorrimento: '60' };
  expect(reviewFinalReport(d, T).blockers.length).toBeGreaterThan(0);
  const report = buildFinalReport(d, T);
  expect(report.draft).toBe(true);
  expect(report.blocks.length).toBeGreaterThan(50);
});

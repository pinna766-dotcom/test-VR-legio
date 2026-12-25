import { describe, expect, test } from 'vitest';
import { actionProposals, actionsToReview, createSelectedActionFromCatalog, legacyPsaAction, rejectActionProposal, requiredPlan } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport } from './vracu.final-report';
import {
  buildComponentStatoDiFattoContext, calculateIstisanRisk, classificationReason, createDemoChecklistData, createInitialChecklistData,
  evaluateCrossConsistencyChecks, refreshStatiDiFatto, staleStatiDiFatto
} from './vracu.logic';
import { builtInFontText, fontFile } from './vracu.pdf-fonts';
import { applyQualityFix, qualityFixes, undoQualityFix } from './vracu.quality-fixes';
import { surveyTableReference, translateSurveyReferences } from './vracu.report-order';
import { applyIstisanAutoProposals, ISTISAN_EVENT_CATALOG, proposeForEvent } from './vracu.istisan-auto';
import type { FourState, VracuChecklistData } from './vracu.types';

/** Dati sintetici che riproducono le contraddizioni segnalate su una relazione reale. */
const NO_ACTION = CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === 'AC-ACS-03')!;
const PSA_ACTION = CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === 'AC-GEST-01')!;

const fr = (d: VracuChecklistData, code: string, risposta: FourState, note = '') => { d.frAnswers[code] = { risposta, note }; };
const s7 = (d: VracuChecklistData, code: string, risposta: FourState, rilievoStatoDiFatto = '') => {
  d.sez7Answers[code] = { ...d.sez7Answers[code], risposta, rilievoStatoDiFatto };
};

function pratica(): VracuChecklistData {
  const d = createInitialChecklistData();
  d.surveyId = 'criticita';
  d.general.denominazione = 'Edificio di prova';
  d.general.dataSopralluogo = '2026-07-15';
  d.structure.sottotipoPrioritario = 'altra_collettiva';
  d.structure.classePriorita = 'CLASSE_D';
  d.hotWater.bollitoriAccumuloPresenti = 'SI';
  d.hotWater.reteRicircoloPresente = 'NO';
  d.temperatureRows[0] = { ...d.temperatureRows[0], puntoControllo: 'Lavabo uomini', tempAcs: '58', tempoScorrimento: '60' };
  d.temperatureRows[1] = { ...d.temperatureRows[1], puntoControllo: 'Lavabo donne', tempAcs: '60', tempoScorrimento: '60' };
  d.disinfettanteRows[0] = { ...d.disinfettanteRows[0], puntoMisura: 'Lavabo uomini', disinfettanteResiduo: '0,1' };
  fr(d, 'FR.AC.6', 'SI');
  s7(d, 'B6', 'NO', 'T ≥ 50 °C non rispettata');
  s7(d, 'C9', 'NA');
  s7(d, 'A11', 'NA', 'DA VERIFICARE');
  return d;
}

const checks = (d: VracuChecklistData) => evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).checks;
const open = (d: VracuChecklistData) => checks(d).filter((c) => c.status === 'INCOERENZA' || c.status === 'BLOCCO').map((c) => c.id);
const fixOf = (d: VracuChecklistData, code: string) => qualityFixes(d, DEFAULT_ALERT_THRESHOLDS).find((f) => f.code === code);
const text = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d).blocks);

describe('B6 = No con 58 e 60 °C', () => {
  test('il No smentito e la risposta opposta di FR.AC.6 vengono segnalati e tengono la relazione in bozza', () => {
    const d = pratica();
    expect(open(d)).toEqual(expect.arrayContaining(['cross-no-smentito', 'cross-risposte-opposte']));
    expect(reviewFinalReport(d).draft).toBe(true);
  });
  test('la correzione proposta porta B6 a Sì, si può annullare e non è mai automatica', () => {
    const d = pratica();
    const fix = fixOf(d, 'NO-SMENTITO')!;
    const fixed = applyQualityFix(d, fix);
    expect(d.sez7Answers['B6'].risposta).toBe('NO');
    expect(fixed.sez7Answers['B6'].risposta).toBe('SI');
    expect(open(fixed)).not.toContain('cross-no-smentito');
    expect(open(fixed)).not.toContain('cross-risposte-opposte');
    expect(undoQualityFix(fixed, fix).sez7Answers['B6']).toEqual(d.sez7Answers['B6']);
  });
  test('senza tempo di scorrimento segnala ma non propone il Sì', () => {
    const d = pratica();
    for (const i of [0, 1]) d.temperatureRows[i] = { ...d.temperatureRows[i], tempoScorrimento: '' };
    expect(open(d)).toContain('cross-no-smentito');
    expect(fixOf(d, 'NO-SMENTITO')?.changes ?? []).toEqual([]);
  });
  test('un No vero, con una misura sotto 50 °C, non viene contestato', () => {
    const d = pratica();
    d.temperatureRows[0] = { ...d.temperatureRows[0], tempAcs: '44' };
    fr(d, 'FR.AC.6', 'NO');
    expect(open(d)).not.toContain('cross-no-smentito');
    expect(open(d)).not.toContain('cross-risposte-opposte');
  });
  test('l’azione urgente AC-ACS-03 già salvata va riesaminata quando le risposte sono Sì', () => {
    const d = pratica();
    s7(d, 'B6', 'SI');
    const legacy = createSelectedActionFromCatalog(NO_ACTION, d);
    delete legacy.origini;
    delete legacy.senzaRilievi;
    d.selectedCorrectiveActions = [legacy];
    expect(actionsToReview(d).map((x) => x.action.id)).toContain('AC-ACS-03');
  });
});

describe('stato di fatto degli accumuli', () => {
  const write = (d: VracuChecklistData) => {
    const t = buildComponentStatoDiFattoContext(d, 'accumuli_acs', 'rilevato').deterministicParagraph;
    d.sez9Components['accumuli_acs'] = { ...d.sez9Components['accumuli_acs'], esito: 'rilevato', statoDiFatto: t, testoGenerato: t, testoDaiDati: t };
    return t;
  };
  const boiler = (d: VracuChecklistData) => ({ ...d, hotWater: { ...d.hotWater, numeroBollitori: '1', capacitaTotale: '80', bollitoriIsolati: 'SI' as const } });

  test('non descrive come «non indicate» le voci vuote', () => {
    expect(write(pratica())).not.toMatch(/non indicat|Non verificato/);
  });
  test('un testo generato segue i dati compilati dopo', () => {
    const d = pratica();
    write(d);
    expect(refreshStatiDiFatto(boiler(d)).sez9Components['accumuli_acs'].statoDiFatto).toMatch(/n\. bollitori 1.*capacità totale 80 L.*isolamento termico S/);
  });
  test('un testo ritoccato dal tecnico resta com’è ma viene segnalato', () => {
    const d = pratica();
    const mine = write(d) + ' Serpentino incrostato.';
    d.sez9Components['accumuli_acs'].statoDiFatto = mine;
    const next = refreshStatiDiFatto(boiler(d));
    expect(next.sez9Components['accumuli_acs'].statoDiFatto).toBe(mine);
    expect(staleStatiDiFatto(next).map((x) => x.id)).toContain('accumuli_acs');
    expect(open(next)).toContain('cross-stato-di-fatto-superato');
  });
});

describe('risposte N.A.', () => {
  test('C9 = N.A. con cloro misurato e A11 = N.A. «DA VERIFICARE» sono segnalati e diventano Non verificato, con la nota intatta', () => {
    const d = pratica();
    expect(open(d)).toEqual(expect.arrayContaining(['cross-na-misurato', 'cross-na-da-verificare']));
    const fixed = applyQualityFix(applyQualityFix(d, fixOf(d, 'NA-MISURATO')!), fixOf(d, 'NA-DA-VERIFICARE')!);
    expect(fixed.sez7Answers['C9'].risposta).toBe('NON_VERIFICATO');
    expect(fixed.sez7Answers['A11']).toMatchObject({ risposta: 'NON_VERIFICATO', rilievoStatoDiFatto: 'DA VERIFICARE' });
  });
  test('un impianto fermo con verifica alla riapertura resta N.A.', () => {
    const d = pratica();
    s7(d, 'A11', 'NA', 'Impianto spento, da verificare alla riapertura stagionale');
    expect(open(d)).not.toContain('cross-na-da-verificare');
  });
});

test('rami morti assenti: i fattori con risposta Sì non diventano «non applicabili»', () => {
  const d = pratica();
  for (const c of ['FR.AF.2', 'FR.AF.3', 'FR.AC.3', 'FR.AC.4']) fr(d, c, 'SI');
  const t = buildComponentStatoDiFattoContext(d, 'rami_morti', 'non_presente').deterministicParagraph;
  expect(t).toMatch(/non sono stati individuati rami morti.*esito positivo: FR\.AF\.2/s);
  expect(t).not.toMatch(/non applicabili/);
});

test('un componente non verificato non indica a rischio i fattori con risposta Sì', () => {
  const d = pratica();
  for (const c of ['FR.AF.5', 'FR.AC.6']) fr(d, c, 'SI');
  for (const id of ['temperature', 'terminali']) {
    const t = buildComponentStatoDiFattoContext(d, id, 'non_verificato').deterministicParagraph;
    expect(t).not.toMatch(/FR\.AF\.5|FR\.AC\.6/);
  }
});

describe('piano previsto dall’Allegato VIII', () => {
  test.each([['CLASSE_A', /Sicurezza dell’Acqua/], ['CLASSE_B', /autocontrollo/], ['CLASSE_C', /autocontrollo/], ['CLASSE_D', /verifica igienico-sanitaria/]] as const)('%s', (cls, plan) => {
    const d = pratica();
    d.structure.classePriorita = cls;
    expect(requiredPlan(d)?.plan).toMatch(plan);
  });
  test('l’azione PSA salvata in Classe D si sostituisce mantenendo responsabile e termine', () => {
    const d = pratica();
    d.selectedCorrectiveActions = [{ ...createSelectedActionFromCatalog(PSA_ACTION, d), responsabile: 'Gestore', scadenza: '2026-12-31' }];
    expect(open(d)).toContain('cross-piano-non-pertinente');
    const fixed = applyQualityFix(d, fixOf(d, 'PIANO-NON-PERTINENTE')!);
    expect(fixed.selectedCorrectiveActions![0]).toMatchObject({ id: 'AC-GEST-05', responsabile: 'Gestore', scadenza: '2026-12-31' });
    expect(fixed.selectedCorrectiveActions![0].title).toMatch(/verifica igienico-sanitaria/);
    expect(open(fixed)).not.toContain('cross-piano-non-pertinente');
    d.structure.classePriorita = 'CLASSE_A';
    expect(legacyPsaAction(d)).toBeNull();
  });
});

describe('testi della relazione', () => {
  test('le istruzioni di compilazione non diventano la motivazione della classe', () => {
    const guide = 'Selezionare la sottocategoria specifica per la proposta della classe.';
    expect(classificationReason(guide)).toBe('');
    expect(classificationReason('Palestra con docce aperta al pubblico.')).toBe('Palestra con docce aperta al pubblico.');
    const d = pratica();
    d.structure.classePrioritaMotivazione = guide;
    expect(text(d)).not.toContain('Selezionare la sottocategoria');
  });
  test('nessun rimando alla numerazione della scheda e nessun testo di bozza', () => {
    for (const d of [pratica(), createDemoChecklistData(), createInitialChecklistData()]) {
      expect(text(d)).not.toMatch(/\b[Ss]ez(\.|ione) ?\d/);
      expect(text(d)).not.toMatch(/[Pp]roposta da confermare|conferma del tecnico|VALUTAZIONE INCOMPLETA/);
    }
  });
  test('traduce i rimandi della scheda e lascia quelli delle fonti', () => {
    expect(translateSurveyReferences('Dati tecnici Sez. 3.2: accumuli')).toBe('Dati tecnici § 5.1: accumuli');
    expect(surveyTableReference('8.3 · 8.7')).toBe('§ 6.2');
  });
  test('l’indice contiene 8.1 e il capitolo 10 non ha sottosezioni', () => {
    const ids = buildFinalReport(pratica()).blocks.flatMap((b) => (b.kind === 'heading' ? [b.id] : []));
    expect(ids).toEqual(expect.arrayContaining(['8.1', '8.2', '8.3', '8.4', '8.5', '10']));
    expect(ids.filter((id) => id.startsWith('10.'))).toEqual([]);
  });
});

describe('§ 8.5 lavoratori', () => {
  test('la relazione si dichiara integrazione al DVR aziendale, anche se il § 8.5 è escluso', () => {
    const d = pratica();
    expect(text(d)).toContain('integra il DVR aziendale');
    d.pdfExcluded = ['8.5'];
    expect(text(d)).toContain('costituisce un’integrazione al documento di valutazione dei rischi (DVR) aziendale');
  });
  test('senza dati lo dichiara, con i dati li riporta e non inventa il resto', () => {
    const d = pratica();
    expect(text(d)).toContain('non sono stati forniti in sede di sopralluogo');
    d.esposizioneLavoratori = {
      datoreLavoro: '', rspp: 'RSPP di prova', medicoCompetente: '', rls: '', dvrRiferimento: '', dvrData: '', dvrLegionella: 'NO',
      formazione: 'NON_VERIFICATO', note: '', mansioni: [{ id: 'm1', mansione: 'Manutentore', addetti: '3', attivita: 'Spurgo', misure: '' }]
    };
    const t = text(d);
    expect(t).toContain('RSPP di prova');
    expect(t).toContain('Manutentore');
    expect(t).toContain('Dato non fornito');
    expect(t).toContain('non risulta valutato nel DVR');
  });
});

describe('simbolo ≥ nel PDF', () => {
  test('senza font incorporato diventa leggibile', () => {
    expect(builtInFontText('T ≥ 50 °C · Classe D')).toBe('T >= 50 °C · Classe D');
  });
  test('il font incorporato nell’HTML si legge senza passare da fetch', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = () => Promise.reject(new Error('bloccato dalla CSP'));
    try {
      const font = Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(40, 7)]);
      expect([...await fontFile('data:font/ttf;base64,' + font.toString('base64'))]).toEqual([...font]);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('AC-TERM-01 con terminali puliti', () => {
  const catalog = (id: string) => CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)!;
  const answers = (d: VracuChecklistData, a: FourState) => ['D1', 'D2', 'D9'].forEach((c) => s7(d, c, a));
  const create = (d: VracuChecklistData, id: string) => createSelectedActionFromCatalog(catalog(id), d);

  test('il testo segue D1, D2 e D9', () => {
    const d = pratica();
    answers(d, 'SI');
    expect(create(d, 'AC-TERM-01').description).toContain('puliti e privi di usura');
    expect(create(d, 'AC-TERM-01').description).not.toMatch(/incrostat/);
    s7(d, 'D9', 'NO');
    expect(create(d, 'AC-TERM-01').description).toMatch(/^Sostituzione dei terminali incrostati, usurati o corrosi/);
    s7(d, 'D9', 'NON_VERIFICATO');
    expect(create(d, 'AC-TERM-01').description).toContain('dei soli elementi che all’ispezione');
  });
  test('un testo salvato smentito si segnala e si corregge con conferma; quello del tecnico non si tocca', () => {
    const d = pratica();
    answers(d, 'SI');
    d.selectedCorrectiveActions = [{ ...create(d, 'AC-TERM-01'), description: catalog('AC-TERM-01').description }];
    expect(open(d)).toContain('cross-azione-testo-smentito');
    expect(reviewFinalReport(d).draft).toBe(true);
    const fixed = applyQualityFix(d, fixOf(d, 'AZIONE-TESTO-SMENTITO')!);
    expect(fixed.selectedCorrectiveActions![0].description).toContain('puliti e privi di usura');
    expect(open(fixed)).not.toContain('cross-azione-testo-smentito');
    d.selectedCorrectiveActions[0].description = 'Sostituire i terminali incrostati del secondo piano.';
    expect(open(d)).not.toContain('cross-azione-testo-smentito');
  });
  test('il testo di catalogo resta valido quando il difetto c’è', () => {
    const d = pratica();
    s7(d, 'D1', 'NO');
    d.selectedCorrectiveActions = [{ ...create(d, 'AC-TERM-01'), description: catalog('AC-TERM-01').description }];
    expect(open(d)).not.toContain('cross-azione-testo-smentito');
  });
});

describe('Segnalazioni e matrice ISTISAN 22/32', () => {
  const outcome = (d: VracuChecklistData) => {
    const blocks = buildFinalReport(d).blocks;
    const table = blocks.find((b) => b.kind === 'table' && b.headers[1] === 'Segnalazione');
    return table?.kind === 'table' ? table : undefined;
  };
  test('ogni segnalazione conteggiata è elencata con l’azione che la gestisce o come aperta', () => {
    const d = pratica();
    d.structure.pianoGestione = 'NO';
    d.structure.registroIgiene = 'NO';
    s7(d, 'F1', 'NO');
    s7(d, 'F2', 'NO');
    s7(d, 'F5', 'NO');
    const rows = outcome(d)!.rows;
    const total = calculateIstisanRisk(d, DEFAULT_ALERT_THRESHOLDS).pericoli.reduce((n, h) => n + h.score, 0);
    expect(rows).toHaveLength(total);
    expect(rows.every((r) => r[2] === 'Nessuna azione prescritta')).toBe(true);
    d.selectedCorrectiveActions = [createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === 'AC-GEST-06')!, d)];
    expect(outcome(d)!.rows.find((r) => r[1].startsWith('Personale'))![2]).toBe('AC-GEST-06');
  });
  test('una proposta respinta è una scelta del tecnico in § 8.2 come in § 8.4, non una decisione mancante', () => {
    let d = pratica();
    d.sez7Answers = {};
    d.structure.registroIgiene = 'NO';
    s7(d, 'F2', 'NO');
    s7(d, 'F5', 'NO');
    const text = (x: VracuChecklistData) => JSON.stringify(buildFinalReport(x).blocks);
    const cell = (x: VracuChecklistData, start: string) => outcome(x)!.rows.find((r) => r[1].startsWith(start))![2];
    d = rejectActionProposal(d, 'AC-GEST-06', DEFAULT_ALERT_THRESHOLDS);
    expect(cell(d, 'Personale')).toBe('Azione non prescritta per scelta del tecnico');
    expect(outcome(d)!.rows.some((r) => r[2] === 'Nessuna azione prescritta')).toBe(true);
    expect(text(d)).toMatch(/richied(e|ono) una decisione del tecnico/);

    for (const id of actionProposals(d, DEFAULT_ALERT_THRESHOLDS).keys()) d = rejectActionProposal(d, id, DEFAULT_ALERT_THRESHOLDS);
    expect(outcome(d)!.rows.every((r) => r[2] === 'Azione non prescritta per scelta del tecnico')).toBe(true);
    expect(text(d)).not.toMatch(/Nessuna azione prescritta|una decisione del tecnico|una valutazione del tecnico/);
    expect(text(d)).toContain('il tecnico ha valutato di non prescrivere le azioni proposte');

    // Un «No» senza proposta collegata resta da valutare, e la relazione dice quale.
    const other = structuredClone(d);
    s7(other, 'A2', 'NO');
    expect([...actionProposals(other, DEFAULT_ALERT_THRESHOLDS).values()].flat().some((o) => o.key === 's7:A2')).toBe(false);
    expect(text(other)).toContain('restano da valutare le risposte «No» senza un’azione proposta (A2)');

    // Un rilievo nuovo riapre la decisione.
    s7(d, 'F1', 'NO');
    expect(outcome(d)!.rows.some((r) => r[2] === 'Nessuna azione prescritta')).toBe(true);
    expect(text(d)).toContain('una decisione del tecnico');
  });
  test('con § 8.4 escluso la tabella non rimanda alle azioni', () => {
    const d = pratica();
    s7(d, 'F5', 'NO');
    d.pdfExcluded = ['8.4'];
    expect(outcome(d)!.headers).toHaveLength(2);
  });
  test('la proposta copre accumulo ACS, piombo, cessione dai materiali e carenza di piano e registro', () => {
    const d = pratica();
    d.structure.pianoGestione = 'NO';
    d.structure.registroIgiene = 'NO';
    d.structure.remfa!.conformitaDm174 = 'NO';
    d.coldWater.presenzaTubazioniPiombo = 'accertata' as typeof d.coldWater.presenzaTubazioniPiombo;
    const { nodes } = applyIstisanAutoProposals(d);
    const by = (id: string) => nodes.find((n) => n.sorgenteAutomatica === id);
    expect(nodes.some((n) => /accumul/i.test(n.componente || ''))).toBe(true);
    expect(by('auto-piombo')).toMatchObject({ probabilitaIniziale: 4, gravitaIniziale: 4 });
    expect(by('auto-cessione')).toMatchObject({ probabilitaIniziale: 3, gravitaIniziale: 4, giudizioEfficaciaMisura: 'INEFFICACE' });
    expect(by('auto-gestione')).toMatchObject({ probabilitaIniziale: 3, gravitaIniziale: 5, giudizioEfficaciaMisura: 'INEFFICACE' });
    expect(nodes.every((n) => !n.confermaTecnico)).toBe(true);
  });
  test('nessun evento in più quando le carenze non sono dichiarate', () => {
    const ids = applyIstisanAutoProposals(createInitialChecklistData()).nodes.map((n) => n.sorgenteAutomatica);
    expect(ids).not.toEqual(expect.arrayContaining(['auto-gestione']));
    expect(ids).not.toEqual(expect.arrayContaining(['auto-cessione']));
    const def = ISTISAN_EVENT_CATALOG.find((x) => x.id === 'auto-gestione')!;
    expect(proposeForEvent(createInitialChecklistData(), def).check.evidenzaDocumentale).toEqual([]);
  });
  test('una temperatura non misurata non viene descritta come fuori soglia', () => {
    const d = pratica();
    fr(d, 'FR.AC.7', 'NO', 'Misura non effettuata');
    const row = outcome(d)!.rows.find((r) => r[1].startsWith('Temperatura'))!;
    expect(row[1]).toContain('stoccaggio ACS (FR.AC.7). Nessuna misura registrata risulta fuori soglia');
    d.temperatureRows[0].tempAcs = '40';
    expect(outcome(d)!.rows.find((r) => r[1].startsWith('Temperatura'))![1]).toContain('fuori soglia in almeno un punto');
  });
  test('F3 con «nessun campionamento» e campionamenti dichiarati viene segnalato', () => {
    const d = pratica();
    s7(d, 'F3', 'NO', 'Nessun campionamento precedente (Sez. 2): non esistono rapporti di prova');
    d.structure.campionamentiEffettuati = 'NO';
    const found = () => checks(d).some((c) => c.id === 'cross-dichiarazioni-discordanti' && c.status === 'INCOERENZA');
    expect(found()).toBe(false);
    d.structure.campionamentiEffettuati = 'SI';
    expect(found()).toBe(true);
  });
});

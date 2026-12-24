import { describe, expect, test } from 'vitest';
import { actionProposals, actionsToReview, createSelectedActionFromCatalog, deniedActionTexts } from './vracu.actions';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { reviewFinalReport } from './vracu.final-check';
import { buildFinalReport } from './vracu.final-report';
import { calculatePlantRisk, createInitialChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { noteSuggestions } from './vracu.note-suggestions';
import { STORAGE_UNMEASURED_NOTE } from './vracu.readings';
import { matrixReason, matrixWaived } from './vracu.matrix-choice';
import { fitColumns } from './vracu.report-style';
import { applyStorageSituation, currentStorageSituation, storageSituations } from './vracu.storage-situations';
import type { FourState, VracuChecklistData } from './vracu.types';

const s7 = (d: VracuChecklistData, code: string, risposta: FourState) => { d.sez7Answers[code] = { ...d.sez7Answers[code], risposta }; };
const make = (d: VracuChecklistData, id: string) => createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)!, d);
const text = (d: VracuChecklistData) => JSON.stringify(buildFinalReport(d).blocks);

function struttura(classe: 'CLASSE_B' | 'CLASSE_D'): VracuChecklistData {
  const d = createInitialChecklistData();
  d.general.denominazione = 'Edificio di prova';
  d.structure.classePriorita = classe;
  return d;
}

/** Terminali conformi, fondo dell'accumulo non misurabile, nessuna valvola di sezionamento. */
function pratica(): VracuChecklistData {
  const d = struttura('CLASSE_D');
  d.hotWater.bollitoriAccumuloPresenti = 'SI';
  d.temperatureRows[0] = { ...d.temperatureRows[0], puntoControllo: 'Lavabo uomini', tempAcs: '58', tempoScorrimento: '60' };
  d.frAnswers['FR.AC.6'] = { risposta: 'SI', note: '' };
  d.frAnswers['FR.AC.7'] = { risposta: 'NO', note: '' };
  for (const c of ['B4', 'B5', 'B14']) s7(d, c, 'NO');
  for (const c of ['B2', 'B6']) s7(d, c, 'SI');
  return d;
}

describe('temperatura al fondo dell’accumulo non misurabile', () => {
  test('si prescrive il punto di misura, non la regolazione termica', () => {
    const p = actionProposals(pratica());
    expect(p.has('AC-ACS-03')).toBe(false);
    expect(p.get('AC-ACS-05')!.map((o) => o.key)).toEqual(['s7:B4', 'fr:FR.AC.7', 's7:B5']);
    expect(p.get('AC-ACS-06')!.map((o) => o.key)).toEqual(['s7:B14']);
  });
  test('una misura sotto soglia riporta la regolazione termica', () => {
    const d = pratica();
    d.altreMisureRows = [{ grandezza: 'Temperatura al fondo dell’accumulo ACS', valoreRilevato: '52', puntoNote: 'Boiler' } as never];
    const row = actionProposals(d).get('AC-ACS-03');
    expect(row?.some((o) => o.key.startsWith('8.7:'))).toBe(true);
  });
  test('un terminale freddo o un No con punto di misura presente propongono ancora la regolazione', () => {
    const cold = pratica();
    cold.temperatureRows[0].tempAcs = '44';
    expect(actionProposals(cold).has('AC-ACS-03')).toBe(true);
    const measurable = pratica();
    s7(measurable, 'B4', 'SI');
    expect(actionProposals(measurable).has('AC-ACS-03')).toBe(true);
    expect(actionProposals(measurable).has('AC-ACS-05')).toBe(false);
  });
  test('senza accumulo nessuna azione sull’accumulo', () => {
    const d = pratica();
    d.hotWater.bollitoriAccumuloPresenti = 'NO';
    expect([...actionProposals(d).keys()].filter((id) => ['AC-ACS-05', 'AC-ACS-06'].includes(id))).toEqual([]);
  });
  test('il testo parte dalla valvola di fondo esistente e cambia se non è utilizzabile', () => {
    const d = pratica();
    const action = make(d, 'AC-ACS-05');
    expect(action.description).toMatch(/^Misura della temperatura a regime sull’acqua prelevata dalla valvola di fondo esistente/);
    d.selectedCorrectiveActions = [action];
    expect(deniedActionTexts(d)).toEqual([]);
    s7(d, 'B2', 'NO');
    expect(make(d, 'AC-ACS-05').description).toMatch(/^Ripristino della valvola di fondo/);
    expect(deniedActionTexts(d).map((x) => x.action.id)).toEqual(['AC-ACS-05']);
  });
  test('una AC-ACS-03 già in piano per B5 e FR.AC.7 va riesaminata e non viene tolta', () => {
    const d = pratica();
    d.selectedCorrectiveActions = [{ ...make(d, 'AC-ACS-03'), senzaRilievi: undefined, origini: [{ key: 's7:B5', impianto: '', label: 'B5 = No' }] }];
    expect(actionsToReview(d).map((x) => x.action.id)).toEqual(['AC-ACS-03']);
  });
});

describe('matrice ISTISAN non applicata per scelta', () => {
  const reasons = (d: VracuChecklistData) => reviewFinalReport(d).reasons.map((r) => r.id);
  test('in Classe D la relazione riporta la motivazione standard al posto della nota di mancata compilazione', () => {
    const d = pratica();
    expect(text(d)).toContain('non è stata compilata');
    d.matriceIstisan = { scelta: 'motivata' };
    expect(text(d)).toContain('non è stata applicata per scelta del tecnico');
    expect(text(d)).toContain('L’Allegato 12 non riguarda il piombo');
    expect(text(d)).not.toContain('non è stata compilata');
    expect(reasons(d)).not.toContain('cross-matrice-da-motivare');
    d.matriceIstisan.motivazione = 'Motivazione di prova.';
    expect(text(d)).toContain('Motivazione di prova.');
  });
  test('nelle altre classi la motivazione è obbligatoria', () => {
    const d = struttura('CLASSE_B');
    d.matriceIstisan = { scelta: 'motivata' };
    expect(matrixReason(d)).toBe('');
    expect(reasons(d)).toContain('cross-matrice-da-motivare');
    d.matriceIstisan.motivazione = 'Motivazione di prova.';
    expect(reasons(d)).not.toContain('cross-matrice-da-motivare');
  });
  test('con un evento in matrice la scelta non vale', () => {
    const d = pratica();
    d.matriceIstisan = { scelta: 'motivata' };
    d.threeStageRiskNodes = [{ nodoId: 'x', nomeNodo: 'Evento' } as never];
    expect(matrixWaived(d)).toBe(false);
  });
});

describe('riquadro della matrice omesso', () => {
  test('sparisce il riquadro, restano le segnalazioni e la relazione non diventa un estratto', () => {
    const d = pratica();
    d.matriceIstisan = { scelta: 'omessa' };
    expect(text(d)).not.toContain('Sicurezza della rete idrica interna · Rapporti');
    expect(text(d)).not.toContain('non è stata compilata');
    expect(text(d)).toContain('Segnalazioni emerse dal sopralluogo');
    expect(JSON.stringify(buildFinalReport(d))).not.toContain('Estratto della relazione');
  });
});

describe('No o N.A. sullo stoccaggio non misurabile', () => {
  const level = (d: VracuChecklistData) => calculatePlantRisk('FR_AC', d.frAnswers);
  test('il No non viene letto come temperatura sotto i 60 °C', () => {
    const d = pratica();
    expect(text(d)).toContain(STORAGE_UNMEASURED_NOTE);
    s7(d, 'B4', 'SI');
    expect(text(d)).not.toContain(STORAGE_UNMEASURED_NOTE);
  });
  test('il No conta un punto, N.A. nessuno', () => {
    const d = pratica();
    for (const c of ['FR.AC.1', 'FR.AC.2']) d.frAnswers[c] = { risposta: 'NO', note: '' };
    for (const c of ['FR.AC.3', 'FR.AC.4', 'FR.AC.5']) d.frAnswers[c] = { risposta: 'SI', note: '' };
    expect(level(d).noCount).toBe(3);
    const label = level(d).levelLabel;
    d.frAnswers['FR.AC.7'].risposta = 'NA';
    expect(level(d).noCount).toBe(2);
    expect(level(d).levelLabel).toBe(label);
    d.frAnswers['FR.AC.2'].risposta = 'SI';
    expect(level(d).levelLabel).not.toBe(label);
  });
  test('N.A. a FR.AC.7 senza misura di compenso si segnala, con la misura no', () => {
    const d = pratica();
    const open = () => evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).inconsistencies.map((c) => c.code);
    d.frAnswers['FR.AC.7'] = { risposta: 'NA', note: 'Temperatura non misurabile' };
    expect(open()).toContain('NA-SENZA-COMPENSO');
    d.frAnswers['FR.AC.7'].note = 'Misura di compenso in atto: disinfezione in continuo';
    expect(open()).not.toContain('NA-SENZA-COMPENSO');
  });
  test('B5 = N.A. con nota è accettato e ha un suggerimento', () => {
    const d = pratica();
    s7(d, 'B5', 'NA');
    const hint = noteSuggestions(d, 'sez7', 'B5', 'NA');
    expect(hint.avviso).toBe('');
    expect(hint.frasi).toHaveLength(1);
    d.sez7Answers['B5'].rilievoStatoDiFatto = hint.frasi[0];
    const codes = evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).inconsistencies.map((c) => c.code);
    expect(codes).not.toContain('NA-DA-VERIFICARE');
    expect(codes).not.toContain('NA-MISURATO');
  });
});

describe('situazione dell’accumulo scelta dal tecnico', () => {
  const codes = (d: VracuChecklistData) => evaluateCrossConsistencyChecks(d, DEFAULT_ALERT_THRESHOLDS).inconsistencies.map((c) => c.code);
  test.each(['manca_punto', 'non_accessibile', 'compensata', 'non_eseguita'] as const)('%s: risposte, note e azione non si contraddicono', (id) => {
    const d = applyStorageSituation(pratica(), id);
    expect(currentStorageSituation(d)).toBe(id);
    expect(codes(d).filter((c) => /RISPOSTE-OPPOSTE|NA-DA-VERIFICARE|NA-MISURATO/.test(c))).toEqual([]);
    expect(actionProposals(d).has('AC-ACS-05')).toBe(id !== 'non_eseguita');
    expect(actionProposals(d).has('AC-ACS-03')).toBe(false);
    expect(codes(d).includes('NA-SENZA-COMPENSO')).toBe(id === 'compensata');
  });
  test('cambiando situazione resta la nota del tecnico e sparisce solo quella precedente', () => {
    let d = pratica();
    d.frAnswers['FR.AC.7'].note = 'Boiler da 80 litri';
    d = applyStorageSituation(applyStorageSituation(d, 'manca_punto'), 'non_accessibile');
    expect(d.frAnswers['FR.AC.7'].note).toMatch(/^Boiler da 80 litri; Temperatura di stoccaggio non misurabile perché il fondo/);
    expect(d.frAnswers['FR.AC.7'].note).not.toContain('assenza di un punto');
  });
  test('con una misura o senza accumulo non si propone nulla', () => {
    const d = pratica();
    d.altreMisureRows = [{ grandezza: 'Temperatura al fondo dell’accumulo ACS', valoreRilevato: '62', puntoNote: 'Boiler' } as never];
    expect(storageSituations(d)).toEqual([]);
    const none = pratica();
    none.hotWater.bollitoriAccumuloPresenti = 'NO';
    expect(storageSituations(none)).toEqual([]);
  });
});

describe('testo e impaginazione', () => {
  test('il nome del componente non è in maiuscolo e il testo salvato non cambia', () => {
    const d = pratica();
    const id = 'portata';
    const saved = 'Il componente "PORTATA AI TERMINALI" è stato rilevato.';
    d.sez9Components[id] = { ...d.sez9Components[id], esito: 'rilevato', statoDiFatto: saved };
    expect(text(d)).toContain('Il componente \\"Portata ai terminali\\" è stato rilevato.');
    expect(d.sez9Components[id].statoDiFatto).toBe(saved);
  });
  test('nessuna colonna scende sotto la parola più lunga e la tabella conserva la larghezza', () => {
    const cols = fitColumns([10, 10, 80], 100, [18, 5, 20]);
    expect(cols[0]).toBe(18);
    expect(cols[1]).toBeGreaterThanOrEqual(5);
    expect(cols.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    expect(fitColumns([1, 1], 100, [10, 10])).toEqual([50, 50]);
    expect(fitColumns([1, 1, 1], 90, [40, 40, 40])).toEqual([30, 30, 30]);
  });
});

import { expect, test } from 'vitest';
import { createInitialChecklistData, recalculateThreeStageNode } from './vracu.logic';
import {
  applyIstisanAutoProposals,
  confirmIstisanNode,
  ISTISAN_EVENT_CATALOG,
  proposeForEvent
} from './vracu.istisan-auto';
import type { VracuChecklistData } from './vracu.types';

const def = (id: string) => ISTISAN_EVENT_CATALOG.find((d) => d.id === id)!;

function base(): VracuChecklistData {
  const d = createInitialChecklistData();
  d.general.dataSopralluogo = '2026-12-01';
  return d;
}

test('G0 = 5 per Legionella, 4 per piombo (Tab. 6 pag. 65)', () => {
  const d = base();
  expect(proposeForEvent(d, def('auto-terminali')).proposal.g0).toBe(5);
  expect(proposeForEvent(d, def('auto-piombo')).proposal.g0).toBe(4);
});

test('P0 = 3 senza storico né fattori strutturali, misura senza evidenze = inefficace e nessuna riduzione', () => {
  const d = base();
  const p = proposeForEvent(d, def('auto-filtri-addolcitori')).proposal;
  expect(p.p0).toBe(3);
  expect(p.giudizioEfficaciaMisura).toBe('INEFFICACE');
  expect(p.pRiv).toBe(3);
  expect(p.gRiv).toBe(5);
});

test('P0 = 4 con fattore strutturale (rami morti censiti)', () => {
  const d = base();
  d.ramiMortiRows = [{ id: 'r1', ubicazione: 'Piano 2', linea: 'AFS', condizione: 'ramo_morto', intercettabileMonte: 'NO' }];
  expect(proposeForEvent(d, def('auto-ristagno')).proposal.p0).toBe(4);
});

test('P0 = 4 con Legionella rilevata, 5 se confermata o con casi; misura al più parziale', () => {
  const d = base();
  d.legionellaRows = [
    { id: 'l1', puntoPrelievo: 'Doccia 101', circuito: 'ACS', tipologiaPrelievo: 'primo_getto', tempPrelievo: '45', configurazione: 'con_terminale', valoreRilevato: '1200', impiantoAssociato: 'IMPIANTO_IDRICO' }
  ];
  d.temperatureRows = [{ id: 't1', puntoControllo: 'Doccia 101', tempAcs: '55', tempAfs: '15', tempoScorrimento: '', oraRilievo: '', acsConforme: true, afsConforme: true }];
  d.sez7Answers = { ...d.sez7Answers, F4: { risposta: 'SI', rilievoStatoDiFatto: '' } };
  let p = proposeForEvent(d, def('auto-distribuzione-acs')).proposal;
  expect(p.p0).toBe(4);
  expect(p.giudizioEfficaciaMisura).toBe('PARZIALMENTE_EFFICACE');
  expect(p.pRiv).toBe(3);
  d.structure.legionellaConfermaEsito = 'confermato';
  p = proposeForEvent(d, def('auto-distribuzione-acs')).proposal;
  expect(p.p0).toBe(5);
  // il circuito AFS non è toccato dalla positività in ACS
  expect(proposeForEvent(d, def('auto-afs-riscaldamento')).proposal.p0).toBeLessThan(5);
});

test('temperature fuori soglia rendono la misura inefficace', () => {
  const d = base();
  d.temperatureRows = [{ id: 't1', puntoControllo: 'Lavabo', tempAcs: '42', tempAfs: '15', tempoScorrimento: '', oraRilievo: '', acsConforme: false, afsConforme: true }];
  const p = proposeForEvent(d, def('auto-distribuzione-acs')).proposal;
  expect(p.giudizioEfficaciaMisura).toBe('INEFFICACE');
  expect(p.pRiv).toBe(p.p0);
});

test('misura efficace: P rivalutata = P0 - 2 con minimo 2', () => {
  const d = base();
  d.temperatureRows = [{ id: 't1', puntoControllo: 'Lavabo', tempAcs: '56', tempAfs: '14', tempoScorrimento: '', oraRilievo: '', acsConforme: true, afsConforme: true }];
  d.sez7Answers = { ...d.sez7Answers, F4: { risposta: 'SI', rilievoStatoDiFatto: '' } };
  const p = proposeForEvent(d, def('auto-afs-riscaldamento')).proposal;
  expect(p.giudizioEfficaciaMisura).toBe('EFFICACE');
  expect(p.pRiv).toBe(Math.max(2, p.p0 - 2));
});

test('ogni regola cita la fonte', () => {
  const p = proposeForEvent(base(), def('auto-terminali')).proposal;
  for (const r of p.regole) expect(r).toMatch(/ISTISAN|Tab\. 8/);
});

test('gli eventi proposti restano incompleti finché il tecnico non conferma', () => {
  const d = base();
  const { nodes, created } = applyIstisanAutoProposals(d);
  expect(created).toBeGreaterThan(0);
  const n = nodes.find((x) => x.sorgenteAutomatica === 'auto-terminali')!;
  expect(n.statoConfermaProposta).toBe('DA_CONFERMARE');
  expect(n.campiMancantiValutazione).toContain('Conferma del tecnico sui punteggi proposti dai dati raccolti');
  const c = confirmIstisanNode(n, 'Ing. Test');
  expect(c.statoConfermaProposta).toBe('CONFERMATA');
  expect(c.campiMancantiValutazione).not.toContain('Conferma del tecnico sui punteggi proposti dai dati raccolti');
});

test('modificare un punteggio dopo la conferma la fa decadere; lo scostamento va motivato', () => {
  const d = base();
  const n = applyIstisanAutoProposals(d).nodes.find((x) => x.sorgenteAutomatica === 'auto-terminali')!;
  const confirmed = confirmIstisanNode(n, 'Ing. Test');
  const changed = recalculateThreeStageNode({ ...confirmed, probabilitaIniziale: 2 });
  expect(changed.statoConfermaProposta).toBe('DA_CONFERMARE');
  const reconfirmed = confirmIstisanNode(changed, 'Ing. Test');
  expect(reconfirmed.scostamentiProposta).toContain('P iniziale');
  expect(reconfirmed.campiMancantiValutazione).toContain('Motivazione dello scostamento dalla proposta automatica');
  const motivated = confirmIstisanNode(reconfirmed, 'Ing. Test', 'Rete rifatta nel 2025 in multistrato, nessun ristagno.');
  expect(motivated.campiMancantiValutazione).not.toContain('Motivazione dello scostamento dalla proposta automatica');
});

test('una nuova proposta non sovrascrive i punteggi confermati né i testi del tecnico; eventi manuali intatti', () => {
  const d = base();
  const first = applyIstisanAutoProposals(d).nodes;
  const t = first.findIndex((x) => x.sorgenteAutomatica === 'auto-terminali');
  first[t] = confirmIstisanNode({ ...first[t], fontePericolo: 'Testo del tecnico' }, 'Ing. Test');
  first.push({ ...first[t], nodoId: 'manuale', sorgenteAutomatica: undefined, propostaAutomatica: undefined, nomeNodo: 'Manuale' });
  d.threeStageRiskNodes = first;
  d.ramiMortiRows = [{ id: 'r1', ubicazione: 'Piano 2', linea: 'AFS', condizione: 'ramo_morto', intercettabileMonte: 'NO' }];
  const { nodes } = applyIstisanAutoProposals(d);
  const n = nodes.find((x) => x.sorgenteAutomatica === 'auto-terminali')!;
  expect(n.fontePericolo).toBe('Testo del tecnico');
  expect(n.statoConfermaProposta).toBe('CONFERMATA');
  expect(nodes.find((x) => x.nodoId === 'manuale')?.nomeNodo).toBe('Manuale');
  expect(nodes.filter((x) => x.sorgenteAutomatica === 'auto-terminali')).toHaveLength(1);
});

test('la relazione dichiara i criteri solo se ci sono eventi proposti dai dati', async () => {
  const { buildFinalReport } = await import('./vracu.final-report');
  const reportText = (data: ReturnType<typeof base>) => JSON.stringify(buildFinalReport(data).blocks);
  const d = base();
  expect(reportText(d)).not.toContain('Criteri di assegnazione');
  d.threeStageRiskNodes = applyIstisanAutoProposals(d).nodes;
  expect(reportText(d)).toContain('Criteri di assegnazione dei punteggi adottati dal valutatore');
});

test('gli eventi proposti hanno il nome del componente', () => {
  const n = applyIstisanAutoProposals(base()).nodes.find((x) => x.sorgenteAutomatica === 'auto-accumuli-acs')!;
  expect(n.nomeNodo).toBe('Accumuli / bollitori ACS');
});

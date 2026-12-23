import { expect, test } from 'vitest';
import { inspectionLimits, operatingConditions, previousAssessment, registerStatus } from './vracu.adaptive-text';
import { buildFinalReport } from './vracu.final-report';
import { createBlankResetChecklistData } from './vracu.logic';
import type { VracuChecklistData } from './vracu.types';

function text(data: VracuChecklistData, ...sections: string[]) {
  let visible = false;
  return buildFinalReport(data).blocks.flatMap(block => {
    if (block.kind === 'heading') visible = sections.includes(block.id);
    if (!visible) return [];
    if ('text' in block) return [block.text];
    if (block.kind === 'table') return block.rows.flat();
    return block.kind === 'bullets' ? block.items : [];
  }).join(' ').replace(/\s+/g, ' ');
}

test('DVR e registri · distingue dichiarazione, consegna e dato non verificato', () => {
  const d = createBlankResetChecklistData();
  expect(previousAssessment(d, '10/11/2025')).toContain('non consentono di stabilire');
  expect(registerStatus(d)).toContain('resta da verificare');
  d.structure.valutazioneEffettuata = 'SI';
  d.structure.dataUltimoDVRL = '2025-11-10';
  d.structure.registroIgiene = 'SI';
  expect(text(d, '1')).toContain('10/11/2025. La consegna del DVR precedente non risulta documentata');
  expect(registerStatus(d)).toContain('non risulta documentata');
  d.general.documentazioneConsegnata.precedenteDVR = true;
  d.general.documentazioneConsegnata.registriManutenzione = true;
  expect(previousAssessment(d, '')).toContain('è documentata');
  expect(registerStatus(d)).toContain('documentata la consegna');
  d.structure.valutazioneEffettuata = 'NO';
  d.structure.registroIgiene = 'NO';
  expect(previousAssessment(d, '10/11/2025')).toContain('verificarne l’ambito');
  expect(previousAssessment(d, '10/11/2025')).not.toContain('10/11/2025');
  expect(registerStatus(d)).toContain('Occorre chiarire');
});

test('Il fermo, una verifica impedita e un rilievo parziale hanno significati distinti', () => {
  const d = createBlankResetChecklistData();
  expect(inspectionLimits(d)).toEqual([]);
  d.general.condizioni.impiantoFermo = true;
  expect(operatingConditions(d)).toContain('l’impianto era fermo');
  expect(inspectionLimits(d)).toEqual([]);
  d.general.condizioni.impiantoEsercizio = true;
  expect(operatingConditions(d)).toContain('sia il fermo sia l’esercizio');
  d.sez7Answers['B4'].risposta = 'NO';
  d.sez9Components['ricircolo_acs'].esito = 'rilevato_parte';
  d.sez9Components['terminali'].esito = 'non_rilevabile';
  const lines = inspectionLimits(d);
  expect(lines).toHaveLength(3);
  expect(lines.join(' ')).toMatch(/fondo dell’accumulo.*soltanto le parti esaminate.*Non è stato possibile rilevare/);
  d.pdfExcluded = ['8.1.terminali', '8.1.accumuli_acs'];
  expect(inspectionLimits(d)).toEqual([lines[1]]);
});

test('La sintesi distingue dati insufficienti e risposte negative e conserva il testo del tecnico', () => {
  const d = createBlankResetChecklistData();
  expect(text(d, '4.1')).toContain('Non è possibile attribuire un livello di rischio');
  d.frAnswers['FR.AF.1'].risposta = 'NO';
  d.reportTextOverrides = { report: { 'sez6.notaMetodologica': 'Nota originale del tecnico' } };
  d.pdfExcluded = ['8'];
  expect(text(d, '4.1')).toMatch(/risposte negative.*incomplete.*Nota originale del tecnico/);
});

test('Le motivazioni N.A. sono visibili solo accanto alle voci pertinenti', () => {
  const d = createBlankResetChecklistData();
  d.structure.repartiCriticiPartoAcqua = 'NA';
  d.coldWater.serbatoiRaccolta = 'SI_PREFABBRICATI';
  d.coldWater.collegamentoIdraulico = 'NA';
  d.coolingTowers.presente = 'SI';
  d.coolingTowers.catastoRegionale = 'NA';
  d.otherPlantsPresence.piscine = 'na';
  d.naMotivi = {
    repartiCriticiPartoAcqua: 'Attività ricettiva', cw_collegamentoIdraulico: 'Serbatoio singolo',
    ct_catastoRegionale: 'Motivo catasto', plant_piscine: 'Motivo piscine'
  };
  expect(text(d, '3', '5.1', '5.2')).toMatch(/Attività ricettiva.*Serbatoio singolo.*Motivo catasto.*Motivo piscine/);
  d.coldWater.serbatoiRaccolta = 'NO';
  d.coolingTowers.presente = 'NO';
  d.otherPlantsPresence.piscine = 'assente';
  expect(text(d, '5.1', '5.2')).not.toMatch(/Serbatoio singolo|Motivo catasto|Motivo piscine/);
});

test('L’estratto elimina i rimandi alle parti escluse anche nel registro autonomo', () => {
  const d = createBlankResetChecklistData();
  d.coldWater.fonte = 'pozzo';
  expect(text(d, '2.1', '4.1', '10', '12.1', '14.1')).toMatch(/capitoli 5 e 8.*capitolo 8.*§ 6\.3.*capitolo 10.*capitolo 9.*§ 6\.3/);
  d.pdfExcluded = ['5.1', '6.1', '6.3', '8.1', '9', '14.1'];
  expect(text(d, '1')).not.toContain('ricerca di Legionella');
  expect(text(d, '2.1', '4.1', '10', '12.1')).not.toMatch(/capitoli 5 e 8|capitolo 8|capitoli da 4 a 8|§ 6\.3|Allegato 1\b/);
  // Escluso il 9, il piano di autocontrollo diventa il capitolo 9 e i rimandi lo seguono.
  expect(text(d, '12.1')).not.toContain('capitolo 10');
  expect(buildFinalReport(d).contents.map(h => h.text)).toContain('9 · Piano di autocontrollo');
  d.pdfExcluded = ['6', '8', '9', '10'];
  expect(text(d, '12.1')).not.toMatch(/capitol[oi] /);
  const register = text(d, '14.1');
  expect(register).toContain('Secondo il programma di campionamento');
  expect(register).not.toContain('§ 6.3');
});

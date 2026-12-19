// @vitest-environment node
import { expect, test } from 'vitest';
import { CORRECTIVE_ACTIONS_CATALOG } from './vracu.constants';
import {
  createEmptyThreeStageNode, createInitialChecklistData, createSelectedActionFromCatalog
} from './vracu.logic';
import { writeAssessment } from './vracu.pdf-assessment';
import type { PdfWriter } from './vracu.pdf-writer';
import type { VracuChecklistData } from './vracu.types';

function assessment(data: VracuChecklistData): string {
  const output: string[] = [];
  const append = (value: string) => output.push(value);
  const writer: PdfWriter = {
    chapter: (number, title) => append(`${number} · ${title}`),
    section: (number, title) => append(`${number} · ${title}`),
    paragraph: append, note: append, label: append,
    bullets: items => items.forEach(append),
    table: (headers, rows) => {
      append(headers.join(' | '));
      for (const row of rows) {
        expect(row).toHaveLength(headers.length);
        append(row.join(' | '));
      }
    },
    ensure: () => undefined
  };
  writeAssessment(writer, data);
  return output.join('\n');
}

test('Capitolo 8 · scheda vuota e voci didattiche non generano esiti o eventi fittizi', () => {
  const data = createInitialChecklistData();
  data.threeStageRiskNodes = [
    { ...createEmptyThreeStageNode(), isExample: true, nomeNodo: 'Esempio escluso', ultimaVerificaMisura: '2021-08-03' }
  ];
  data.legionellaHeader.rapportiAttesiEntro = '2027-12-01';
  const text = assessment(data);
  expect(text).toContain('Valutazione incompleta');
  expect(text).not.toMatch(/Esempio escluso|03\/08\/2021|01\/12\/2027|Stato corretto|Sopralluogo tecnico presso|Basso \(B\)/);
});

test('Capitolo 8 · rispetta note, collegamenti alle azioni e priorità senza modificare la scheda', () => {
  const data = createInitialChecklistData();
  data.sez7Answers['B2'] = { risposta: 'NO', rilievoStatoDiFatto: 'Valvola ostruita.\nAccesso limitato.' };
  data.sez9Components['accumuli_acs'] = { esito: 'rilevato_parte', statoDiFatto: 'Testo da sostituire' };
  data.frAnswers['FR.AC.1'] = { risposta: 'NO', note: 'Controllo assente' };
  data.reportTextOverrides = { report: {
    'sez9.statoDiFatto.accumuli_acs': 'Testo rivisto',
    'azioni.notaPiano': 'Una nota.\nUna seconda nota.'
  } };
  const action = createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find(a => a.id === 'AC-ACS-01')!, data);
  data.selectedCorrectiveActions = [
    { ...action, id: 'Ord', title: 'Riesame del registro', priorita: 'Ordinaria', isCustom: true },
    { ...action, priorita: 'Alta / Urgente', responsabile: 'Incaricato', evidenzaChiusura: 'Verbale datato' }
  ];
  const before = JSON.stringify(data);
  const text = assessment(data);
  expect(JSON.stringify(data)).toEqual(before);
  const [detail, outcome] = text.split('8.2 ·');
  expect(detail).toContain('Valvola ostruita.\nAccesso limitato.');
  expect(detail).toContain('Testo rivisto');
  expect(detail).not.toMatch(/Testo da sostituire|Riesame del registro/);
  expect(detail).toContain('AC-ACS-01');
  expect(outcome).toContain('lo spurgo degli accumuli');
  expect(outcome).toContain('provvisorio');
  const plan = outcome.split('8.4 ·')[1];
  expect(plan.indexOf('Alta / Urgente')).toBeLessThan(plan.indexOf('Ordinaria'));
  expect(plan).toContain('Incaricato');
  expect(plan).toContain('Verbale datato');
  expect(plan).toContain('Una nota.\nUna seconda nota.');
});

test('Capitolo 8 · distingue consegna e data attesa e ordina gli eventi per data', () => {
  const data = createInitialChecklistData();
  data.general.denominazione = 'Edificio di prova';
  data.general.dataSopralluogo = '2025-12-04';
  data.structure.valutazioneEffettuata = 'SI';
  data.structure.dataUltimoDVRL = '2024-12-10';
  data.legionellaHeader = { laboratorio: 'Laboratorio prova', dataConsegna: '2025-12-05', rapportiAttesiEntro: '2026-01-03' };
  data.leadRows![0].dataPrelievo = '2025-11-09';
  data.leadRows![0].puntoPrelievo = 'Ingresso';
  const history = assessment(data).split('8.3 ·')[1].split('8.4 ·')[0];
  expect(history.match(/\d{2}\/\d{2}\/\d{4}/g)).toEqual(['10/12/2024', '09/11/2025', '04/12/2025', '05/12/2025']);
  expect(history).toContain('Consegna dei campioni');
});

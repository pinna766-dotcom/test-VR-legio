// @vitest-environment node
import { expect, test } from 'vitest';
import { CORRECTIVE_ACTIONS_CATALOG } from './vracu.constants';
import {
  createEmptyThreeStageNode, createInitialChecklistData, createSelectedActionFromCatalog
} from './vracu.logic';
import { included } from './vracu.sections';
import { observationReportId, writeAssessment } from './vracu.pdf-assessment';
import type { PdfWriter } from './vracu.pdf-writer';
import type { VracuChecklistData } from './vracu.types';

function assessment(data: VracuChecklistData): string {
  const output: string[] = [];
  let visible = true;
  const append = (value: string) => { if (visible) output.push(value); };
  const writer: PdfWriter = {
    include: id => included(data.pdfExcluded, id),
    chapter: (number, title) => {
      visible = included(data.pdfExcluded, String(number));
      append(`${number} · ${title}`);
    },
    section: (number, title) => {
      visible = included(data.pdfExcluded, number);
      append(`${number} · ${title}`);
    },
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
  expect(text).toContain('non è stata compilata');
  expect(text).not.toMatch(/valutazione incompleta|non riporta eventi/i);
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
  // Il § 8.1 rimanda alla scheda, che descrive l'azione una volta sola.
  expect(detail).toMatch(/Criticità \(§ 8\.4\) \| C\d · Controllo assente\nC\d · Valvola ostruita/);
  expect(detail).not.toContain('AC-ACS-01');
  expect(outcome).toContain('AC-ACS-01');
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

test('Le motivazioni N.A. seguono il componente e restano distinte dagli esiti negativi', () => {
  const d = createInitialChecklistData();
  d.sez7Answers['B2'] = { risposta: 'NO', rilievoStatoDiFatto: 'Verifica incompleta' };
  d.sez7Answers['B3'] = { risposta: 'NA', rilievoStatoDiFatto: 'Accesso non richiesto' };
  d.sez7Answers['F6'] = { risposta: 'NA', rilievoStatoDiFatto: '' };
  expect(observationReportId(d, 'B3')).toBe('8.1.accumuli_acs');
  expect(observationReportId(d, 'F6')).toBe('8.1.altri');
  const text = assessment(d);
  expect(text).toContain('L\'esito di ciascuna verifica è riportato nella scheda del componente cui si riferisce.');
  expect(text).toContain('Le voci dichiarate non applicabili sono accompagnate dalla motivazione indicata e non concorrono alla valutazione.');
  expect(text).not.toMatch(/verifiche? con esito (positivo|negativo)\./);
  expect(text).toMatch(/confronta le condizioni di riferimento[\s\S]*ISTISAN 22\/32/);
  expect(text).toContain('Motivazione · Accesso non richiesto');
  expect(text).toContain('Motivazione non riportata');
  expect(text).toMatch(/Criticità ancora da gestire · C1\.[\s\S]*C1 \| Verifica incompleta[\s\S]*Rilievi \| B2 \(§ 8\.1\)[\s\S]*Nessuna azione prescritta/);
  d.pdfExcluded = ['8.1.accumuli_acs'];
  const partial = assessment(d);
  expect(partial).toContain('Una voce è stata dichiarata non applicabile, con la motivazione indicata.');
  expect(partial).not.toMatch(/§ 8\.1|Accesso non richiesto/);
  // Il rilievo resta tra quelli senza azione, non nella descrizione dei componenti
  expect(partial.split('8.2 ·')[0]).not.toContain('Verifica incompleta');
  d.pdfExcluded = ['8.1'];
  expect(assessment(d)).not.toContain('§ 8.1');
});

test('Le proposte ISTISAN non generano prescrizioni e le azioni mancanti sono indicate per voce', () => {
  const d = createInitialChecklistData();
  d.threeStageRiskNodes = [{ ...createEmptyThreeStageNode(), isExample: false, nomeNodo: 'Zona A', azioneMiglioramento: 'Proposta da discutere' }];
  const plan = assessment(d).split('8.4 ·')[1];
  expect(plan).toContain('Non risultano azioni correttive prescritte');
  expect(plan).toContain('Proposte di miglioramento');
  expect(plan).toContain('Proposta da discutere');
  const action = createSelectedActionFromCatalog(CORRECTIVE_ACTIONS_CATALOG.find(a => a.id === 'AC-ACS-01')!, d);
  d.selectedCorrectiveActions = [{ ...action, id: 'Ordine-1', scadenza: '', responsabile: '  ', evidenzaChiusura: '' }];
  d.sez7Answers['B2'] = { risposta: 'NO', rilievoStatoDiFatto: 'Controllo non disponibile' };
  d.pdfExcluded = ['8.4.miglioramenti', '4.1'];
  const incomplete = assessment(d);
  expect(incomplete).toContain('Azioni correttive prescritte dal tecnico · 1');
  expect(incomplete).toContain('Ordine-1 · responsabile, termine, evidenza di chiusura');
  expect(incomplete).not.toMatch(/§ 4\.1|Proposta da discutere/);
  d.pdfExcluded = ['8.4', '4'];
  expect(assessment(d)).not.toMatch(/§ 8\.4|Ordine-1|§ 4\.1|capitolo 4/);
});

test('La cronologia non ripubblica i dati delle sezioni escluse', () => {
  const d = createInitialChecklistData();
  d.legionellaHeader = { laboratorio: 'Laboratorio Gamma', dataConsegna: '2026-03-19', rapportiAttesiEntro: '' };
  Object.assign(d.leadRows![0], { puntoPrelievo: 'Punto Gamma', dataPrelievo: '2026-02-20' });
  d.threeStageRiskNodes = [{ ...createEmptyThreeStageNode(), isExample: false, nomeNodo: 'Nodo Gamma', ultimaVerificaMisura: '2026-01-02' }];
  d.pdfExcluded = ['6.1.piombo', '8.2.istisan'];
  const text = assessment(d);
  expect(text).toContain('Laboratorio Gamma');
  expect(text).not.toMatch(/Punto Gamma|Nodo Gamma/);
  d.pdfExcluded = ['6'];
  expect(assessment(d)).not.toContain('Laboratorio Gamma');
});

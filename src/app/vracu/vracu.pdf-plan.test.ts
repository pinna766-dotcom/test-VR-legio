import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createBlankResetChecklistData, createEmptyThreeStageNode } from './vracu.logic';
import { writePlan, writeRegister } from './vracu.pdf-plan';
import type { PdfWriter } from './vracu.pdf-writer';
import type { VracuChecklistData } from './vracu.types';

function capture(d: VracuChecklistData) {
  const chapters: number[] = [];
  const text: string[] = [];
  const plan: string[][] = [];
  const sheets: string[] = [];
  const notes: string[] = [];
  const w: PdfWriter = {
    chapter(n: number) { chapters.push(n); },
    section() { return; },
    paragraph(s: string) { text.push(s); },
    note(s: string) { notes.push(s); },
    bullets(items: string[]) { text.push(...items); },
    label(s: string) { if (chapters.at(-1) === 13) sheets.push(s); },
    table(headers: string[], rows: string[][]) {
      if (headers[1] === 'Operazione') plan.push(...rows);
    },
    ensure() { return; }
  };
  writePlan(w, d);
  writeRegister(w, d);
  return { chapters, text: text.join(' '), plan, sheets, notes: notes.join(' ') };
}

test('PDF · un sopralluogo vuoto non attribuisce impianti, controlli o incarichi al sito', () => {
  const result = capture(createBlankResetChecklistData());
  assert.deepEqual(result.chapters, [9, 10, 11, 12, 13]);
  assert.equal(result.plan.length, 0);
  assert.match(result.text, /adozione del piano di gestione è da verificare/);
  assert.match(result.sheets[0], /Componente e operazione/);
});

test('PDF · il registro corrisponde al piano, distingue le misure rilevate ed esclude gli esempi', () => {
  const d = createBlankResetChecklistData();
  d.general.denominazione = 'Centro di prova';
  d.general.referente = 'Referente di prova';
  d.structure.pianoGestione = 'NO';
  d.structure.periodoEsercizio = 'stagionale';
  d.hotWater.modalitaProduzione = 'boiler_elettrico';
  d.hotWater.bollitoriAccumuloPresenti = 'NO';
  d.hotWater.reteRicircoloPresente = 'NO';
  d.otherPlantsPresence.vasche = 'presente';
  d.coolingTowers.presente = 'NO';
  d.sez9Components['ricircolo_acs'].esito = 'rilevato';
  d.threeStageRiskNodes = [
    { ...createEmptyThreeStageNode(), isExample: true, misuraControllo: 'Esempio' },
    { ...createEmptyThreeStageNode(), componente: 'Rete', misuraControllo: 'Lettura di prova', responsabileMisura: 'Squadra B', frequenzaMonitoraggioMisura: 'Quindicinale' }
  ];
  const result = capture(d);
  assert.match(result.text, /Centro di prova.*Referente di prova.*riapertura/);
  assert.deepEqual(result.plan[0], ['Rete', 'Lettura di prova', 'Quindicinale', 'Squadra B']);
  assert.match(result.notes, /Quindicinale.*Squadra B.*Controllo raccomandato/);
  assert.doesNotMatch(result.notes + result.text, /da confermare|conferma del tecnico/);
  assert.deepEqual(result.sheets, result.plan.map(([component, task]) => `${component} · ${task}`));
  assert.match(result.sheets.join(' '), /Boiler elettrici.*Vasche idromassaggio/);
  assert.doesNotMatch(result.sheets.join(' '), /Esempio|Torri evaporative|Ricircolo ACS|Accumuli ACS|Piscine/);
});

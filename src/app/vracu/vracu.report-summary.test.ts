import { expect, test } from 'vitest';
import { buildFinalReport, reportOutline } from './vracu.final-report';
import { gymSurvey } from './vracu.gym-fixture';
import { SUMMARY_ID } from './vracu.report-summary';
import type { VracuChecklistData } from './vracu.types';

function summary(d: VracuChecklistData): string {
  const { blocks } = buildFinalReport(d);
  const i = blocks.findIndex(b => b.kind === 'label' && b.text === 'Sintesi dei risultati');
  const table = blocks[i + 1];
  return i >= 0 && table.kind === 'table' ? table.rows.map(r => r.join(' | ')).join('\n') : '';
}

test('la sintesi riporta livelli, ogni «No», interventi urgenti e rilievi senza intervento', () => {
  const d = gymSurvey(), text = summary(d);
  expect(text).toContain('Acqua calda sanitaria (FR.AC) · 2 / 3 giallo');
  for (const [cod, a] of Object.entries(d.sez7Answers)) expect(text.includes(`(${cod})`), cod).toBe(a.risposta === 'NO');
  for (const a of d.selectedCorrectiveActions || []) if (a.priorita === 'Alta / Urgente') expect(text).toContain(a.title);
  expect(text).toContain('Rilievi ancora senza intervento');
  expect(text).not.toContain('Temperature fuori soglia');
});

test('le misure fuori soglia compaiono con il loro punto', () => {
  const d = gymSurvey();
  d.temperatureRows[0].tempAcs = '46,5';
  d.temperatureRows[1].tempAfs = '23';
  expect(summary(d)).toContain('Soffione doccia spogliatoio uomini · ACS 46,5 °C (riferimento ≥ 50 °C)');
  expect(summary(d)).toContain('Soffione doccia spogliatoio donne · AFS 23 °C (riferimento ≤ 20 °C)');
});

test('la sintesi si può escludere e non cita le parti escluse', () => {
  const d = gymSurvey();
  expect(reportOutline(d).some(s => s.id === SUMMARY_ID)).toBe(true);
  d.pdfExcluded = [SUMMARY_ID];
  expect(summary(d)).toBe('');
  d.pdfExcluded = ['8.1', '8.4'];
  expect(summary(d)).not.toMatch(/esito negativo|Interventi prescritti|\(B4\)/);
});

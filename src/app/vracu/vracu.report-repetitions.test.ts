import { describe, expect, test } from 'vitest';
import { VRACU_SCHEMA } from './vracu.constants';
import { buildFinalReport, type ReportBlock } from './vracu.final-report';
import { gymSurvey, withGeneratedStates } from './vracu.gym-fixture';
import { createDemoChecklistData, refreshStatiDiFatto } from './vracu.logic';
import { translateSurveyReferences } from './vracu.report-order';
import type { VracuChecklistData } from './vracu.types';

/**
 * Accorciare la relazione non deve far sparire un rilievo: ogni nota, ogni «No» e ogni misura del sopralluogo
 * devono restare stampati, e le note delle verifiche una volta sola nelle schede dei componenti.
 */
function plain(blocks: ReportBlock[]): string {
  return blocks.map(b => 'text' in b ? b.text : b.kind === 'bullets' ? b.items.join('\n')
    : b.kind === 'table' ? [b.headers, ...b.rows].map(r => r.join(' | ')).join('\n') : '').join('\n');
}
function chapter(data: VracuChecklistData, from: string, to?: string): string {
  const { blocks } = buildFinalReport(data);
  const at = (id: string) => blocks.findIndex(b => b.kind === 'heading' && b.id === id);
  return plain(blocks.slice(at(from), to ? at(to) : undefined));
}
const count = (text: string, part: string) => text.split(part).length - 1;

/** Una nota diversa e riconoscibile per ogni domanda, con la risposta indicata. */
function numbered(answer: (i: number) => 'SI' | 'NO' | 'NA' | 'NON_VERIFICATO'): VracuChecklistData {
  const d = createDemoChecklistData();
  VRACU_SCHEMA.section7.forEach(({ cod }, i) => { d.sez7Answers[cod] = { risposta: answer(i), rilievoStatoDiFatto: `Rilievo specifico ${cod}#` }; });
  VRACU_SCHEMA.section5.flatMap(p => p.factors).forEach(({ code }, i) => { d.frAnswers[code] = { risposta: answer(i), note: `Nota del fattore ${code}#` }; });
  return withGeneratedStates(d);
}

describe('nessun rilievo perso, nessuna nota ripetuta', () => {
  const ANSWERS = ['SI', 'NO', 'NA', 'NON_VERIFICATO'] as const;
  test.each([...ANSWERS.map(a => [a, () => a] as const), ['miste', (i: number) => ANSWERS[i % 4]] as const])('risposte %s', (_, answer) => {
    const d = numbered(answer);
    const cards = chapter(d, '8.1', '8.2'), list = chapter(d, '4', '4.1');
    for (const { cod } of VRACU_SCHEMA.section7) expect(count(cards, `Rilievo specifico ${cod}#`), cod).toBe(1);
    for (const { code } of VRACU_SCHEMA.section5.flatMap(p => p.factors)) {
      // Gli impianti assenti con tutte N.A. restano stampati se hanno una nota.
      expect(count(list, `Nota del fattore ${code}#`), code).toBe(1);
      expect(cards).not.toContain(`Nota del fattore ${code}#`);
    }
  });

  test.each([['demo', () => withGeneratedStates(createDemoChecklistData())], ['palestra', gymSurvey]] as const)('%s: ogni «No» e ogni misura restano nella relazione', (_, make) => {
    const d = make();
    const text = plain(buildFinalReport(d).blocks), cards = chapter(d, '8.1', '8.2');
    for (const { cod, metodo, domanda } of VRACU_SCHEMA.section7) if (d.sez7Answers[cod]?.risposta === 'NO') {
      const row = cards.split('\n').findIndex((line, k, all) => line === `${cod} · ${metodo}` && all[k + 1] === `No | ${domanda}`);
      expect(row >= 0 || cards.includes(`${cod}\n${metodo} | ${domanda} | No | `), cod).toBe(true);
    }
    for (const [code, a] of Object.entries(d.frAnswers)) if (a.risposta === 'NO') expect(count(text, code)).toBeGreaterThan(1);
    const keys = ['puntoControllo', 'tempAcs', 'tempAfs', 'tempoScorrimento', 'oraRilievo', 'terminale', 'portataSingola', 'portataContemporanea', 'puntoMisura',
      'disinfettanteResiduo', 'ph', 'conducibilita', 'torbiditaAspetto', 'componenteUbicazione', 'deltaP', 'durezzaValle', 'ubicazione', 'colonnaMontante', 'tempMandata', 'tempRitorno'];
    for (const row of [...d.temperatureRows, ...d.portataRows, ...d.disinfettanteRows, ...d.filtriRows, ...d.ramiMortiRows, ...d.ricircoloRows]) {
      for (const [k, v] of Object.entries(row)) if (keys.includes(k) && typeof v === 'string' && v.trim()) expect(text, `${k} = ${v}`).toContain(v.trim());
    }
  });

  test('un testo scritto dal tecnico che non cita la nota la lascia accanto alla domanda', () => {
    const d = gymSurvey();
    d.sez9Components['accumuli_acs'] = { esito: 'rilevato', statoDiFatto: 'Boiler in buono stato esterno.' };
    const cards = chapter(d, '8.1', '8.2');
    for (const cod of ['B4', 'B5', 'B12', 'B13', 'B14']) expect(cards).toContain(d.sez7Answers[cod].rilievoStatoDiFatto);
  });

  test('se la lista di controllo è esclusa, le note dei fattori negativi passano nella scheda', () => {
    const d = gymSurvey();
    d.pdfExcluded = ['4'];
    expect(chapter(d, '8.1', '8.2')).toContain('Spurgo regolare dalla valvola di fondo non effettuato');
  });
});

describe('boiler con il fondo non misurabile', () => {
  test('la causa e il limite dei 60 °C compaiono una volta sola nella scheda e non nella scheda Temperature', () => {
    const d = gymSurvey();
    const cards = chapter(d, '8.1', '8.2');
    expect(count(cards, 'Fondo dell’accumulo non accessibile per la misura')).toBe(1);
    expect(count(cards, 'rispetto dei 60 °C non dimostrato')).toBe(1);
    expect(d.sez9Components['temperature'].statoDiFatto).toMatch(/\(B4\) e .*\(B5\), v\. «Accumuli di acqua calda sanitaria»/);
  });
  test('i rilievi d’origine rinviano ai codici; una nota cambiata dopo la conferma resta per esteso', () => {
    const d = gymSurvey();
    expect(chapter(d, '8.4', '8.5')).toMatch(/Acqua calda sanitaria · B4, FR\.AC\.7, B5 = No/);
    d.sez7Answers['B4'] = { risposta: 'NO', rilievoStatoDiFatto: 'Pozzetto ostruito' };
    expect(chapter(d, '8.4', '8.5')).toContain('B4 = No · Nessun pozzetto');
  });
});

test('un valore fuori soglia è sempre citato con il suo punto nello stato di fatto', () => {
  const d = gymSurvey();
  d.temperatureRows[0].tempAcs = '46,5';
  d.temperatureRows[1].tempAfs = 'n.m.';
  const text = withGeneratedStates(d).sez9Components['temperature'].statoDiFatto;
  expect(text).toContain('fuori soglia (≥ 50 °C): Soffione doccia spogliatoio uomini 46,5 °C');
  expect(text).toContain('n.m. (Soffione doccia spogliatoio donne)');
});

test('un testo del generatore precedente si aggiorna alla prima modifica, uno del tecnico no', () => {
  const d = gymSurvey();
  const old = 'Il componente "ACCUMULI DI ACQUA CALDA SANITARIA" è stato rilevato in sopralluogo, con ispezione visiva, verifica documentale e misure di campo.';
  d.sez9Components['accumuli_acs'] = { esito: 'rilevato', statoDiFatto: old, testoGenerato: old, testoDaiDati: old };
  expect(refreshStatiDiFatto(d).sez9Components['accumuli_acs'].statoDiFatto).toMatch(/^Scostamenti rispetto alle condizioni di riferimento:/);
  d.sez9Components['accumuli_acs'].statoDiFatto = 'Testo mio.';
  expect(refreshStatiDiFatto(d).sez9Components['accumuli_acs'].statoDiFatto).toBe('Testo mio.');
  expect(translateSurveyReferences('Sez. 8.1')).toBe('§ 6.2');
});

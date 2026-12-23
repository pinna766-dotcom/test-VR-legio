import { describe, expect, test } from 'vitest';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { buildFinalReport, reportOutline } from './vracu.final-report';
import { createDemoChecklistData } from './vracu.logic';
import {
  canonicalReferences, isDefaultReportOrder, mapReferences, moveInOrder, num, orderedOutline, reportNumbering,
  resolveReportOrder, withNumbering
} from './vracu.report-order';

const data = createDemoChecklistData();
const outline = reportOutline(data, DEFAULT_ALERT_THRESHOLDS);
const headings = (d = data) => buildFinalReport(d, DEFAULT_ALERT_THRESHOLDS).contents.map(h => h.text);
const allText = (d = data) => JSON.stringify(buildFinalReport(d, DEFAULT_ALERT_THRESHOLDS).blocks);

describe('ordine dei capitoli della relazione', () => {
  test('senza ordine personalizzato la relazione è identica', () => {
    expect(isDefaultReportOrder(outline, undefined)).toBe(true);
    const stored = { ...data, reportOrder: resolveReportOrder(outline) };
    expect(isDefaultReportOrder(outline, stored.reportOrder)).toBe(true);
    expect(JSON.stringify(buildFinalReport(stored, DEFAULT_ALERT_THRESHOLDS)))
      .toBe(JSON.stringify(buildFinalReport(data, DEFAULT_ALERT_THRESHOLDS)));
  });

  test('premessa e allegati restano fissi; gli altri capitoli si spostano e si rinumerano', () => {
    // Porta l'analisi del rischio (8) subito dopo la premessa.
    let order = moveInOrder(outline, undefined, '', '8', -1);
    for (let i = 0; i < 5; i++) order = moveInOrder(outline, order, '', '8', -1);
    expect(resolveReportOrder(outline, order).chapters[0]).toBe('8');
    const list = headings({ ...data, reportOrder: order });
    const chapters = list.filter(t => /^\d+ · /.test(t));
    expect(chapters[0]).toMatch(/^1 · Premessa/);
    expect(chapters[1]).toMatch(/^2 · Analisi del rischio/);
    expect(chapters.at(-1)).toMatch(/^14 · Allegati/);
    expect(list).toContain('2.2 · Esito della valutazione');
    // Numeri consecutivi, nessun duplicato.
    expect(chapters.map(t => Number(t.split(' ')[0]))).toEqual(chapters.map((_, i) => i + 1));
  });

  test('i rimandi interni seguono la nuova numerazione, quelli alle fonti esterne no', () => {
    const order = moveInOrder(outline, undefined, '', '8', -1); // 8 prima di 7
    const text = allText({ ...data, reportOrder: order });
    expect(reportNumbering(outline, order).get('8')).toBe('7');
    expect(text).toContain('§ 7.2');
    expect(text).not.toContain('§ 8.2');
    expect(text).toContain('capitolo 8'); // il vecchio capitolo 7 ora è l'8
    expect(text).toContain('capitolo 5.5 delle Linee guida');
  });

  test('i sottocapitoli si spostano all’interno del capitolo con il loro contenuto', () => {
    const order = moveInOrder(outline, undefined, '8', '8.4', -1);
    const list = headings({ ...data, reportOrder: order });
    const i83 = list.indexOf('8.4 · Analisi storica degli eventi');
    const i84 = list.indexOf('8.3 · Azioni da intraprendere e priorità');
    expect(i84).toBeGreaterThan(-1);
    expect(i84).toBeLessThan(i83);
  });

  test('un estratto conserva la numerazione dell’ordine scelto', () => {
    const order = moveInOrder(outline, undefined, '', '8', -1);
    const list = headings({ ...data, reportOrder: order, pdfExcluded: ['7'] });
    expect(list.some(t => t.startsWith('7 · Analisi del rischio'))).toBe(true);
    expect(list.some(t => t.startsWith('8 · Interventi'))).toBe(false);
  });

  test('ordini salvati con capitoli sconosciuti o mancanti vengono completati', () => {
    const resolved = resolveReportOrder(outline, { chapters: ['99', '9', '9'], sections: { '8': ['8.9'] } });
    expect(resolved.chapters[0]).toBe('9');
    expect(new Set(resolved.chapters).size).toBe(resolved.chapters.length);
    expect(resolved.sections['8']).toEqual(['8.1', '8.2', '8.3', '8.4', '8.5']);
  });

  test('elenco delle sezioni nell’ordine di stampa', () => {
    const order = moveInOrder(outline, undefined, '', '3', 1);
    const items = orderedOutline(outline, order).filter(i => !i.parent).map(i => i.title);
    expect(items[1]).toMatch(/^2 · Impianti/);
    expect(items[2]).toMatch(/^3 · Valutazione preliminare/);
    expect(items[3]).toMatch(/^4 · Complesso/);
    expect(withNumbering(new Map(), () => num('8.2'))).toBe('8.2');
  });
});

describe('rimandi nei testi scritti dal tecnico', () => {
  const swap = new Map([['7', '8'], ['8', '7'], ['7.2', '8.2'], ['8.2', '7.2'], ['5', '5']]);

  test('aggiorna § e «capitolo N» della relazione', () => {
    expect(mapReferences('Vedi § 8.2 e il capitolo 7; i capitoli 5, 7 e 8 restano validi.', swap))
      .toBe('Vedi § 7.2 e il capitolo 8; i capitoli 5, 8 e 7 restano validi.');
  });

  test('non tocca i riferimenti a norme, linee guida e ISTISAN', () => {
    const text = 'Come da § 7.2 delle Linee guida 2015, Rapporto ISTISAN 22/32 § 8.2, capitolo 7 del D.Lgs. 18/2023 e § 8.2.1.';
    expect(mapReferences(text, swap)).toBe(text);
  });

  test('il testo salvato resta nella numerazione standard e si riallinea a ogni ordine', () => {
    const printed = 'Le azioni del § 7.2 derivano dal capitolo 8.';
    const stored = canonicalReferences(printed, swap);
    expect(stored).toBe('Le azioni del § 8.2 derivano dal capitolo 7.');
    expect(mapReferences(stored, swap)).toBe(printed);
  });

  test('un testo di sezione segue lo spostamento del capitolo in Word, PDF e anteprima', () => {
    const order = moveInOrder(outline, undefined, '', '8', -1);
    const moved = {
      ...data, reportOrder: order,
      reportTextOverrides: { ...data.reportTextOverrides, report: { ...data.reportTextOverrides?.report, 'final.3': 'Si rimanda al § 8.2 e al capitolo 8.' } }
    };
    const printed = reportNumbering(outline, order).get('8');
    const block = buildFinalReport(moved, DEFAULT_ALERT_THRESHOLDS).blocks.find(b => b.kind === 'editorial' && b.key === 'final.3');
    expect(printed).toBe('7');
    expect(block && 'text' in block ? block.text : '').toBe('Si rimanda al § 7.2 e al capitolo 7.');
  });
});

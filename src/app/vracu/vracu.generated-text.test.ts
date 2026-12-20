import { describe, expect, it, test } from 'vitest';
import { VRACU_SCHEMA } from './vracu.constants';
import { internalPlantCodes } from './vracu.labels';
import {
  buildCapitolo5DeterministicText,
  buildComponentStatoDiFattoContext,
  createDemoChecklistData,
  createInitialChecklistData
} from './vracu.logic';
import { buildFinalReport } from './vracu.final-report';

/**
 * I testi generati dai pulsanti "Genera descrizione della rete" e "Genera stato di fatto"
 * finiscono nella relazione firmata: non devono contenere codici interni né dichiarare
 * "Non verificato" un dato che il tecnico ha indicato.
 */
const codes = internalPlantCodes();

function generatedTexts(data = createDemoChecklistData()): string[] {
  return [
    buildCapitolo5DeterministicText(data),
    ...VRACU_SCHEMA.section9.map(c => buildComponentStatoDiFattoContext(data, c.id).deterministicParagraph)
  ];
}

test('i testi generati non contengono codici interni', () => {
  for (const text of [...generatedTexts(), ...generatedTexts(createInitialChecklistData())]) {
    for (const code of codes) expect(text, code).not.toContain(code);
    expect(text).not.toMatch(/->|\[[A-F]\d+\]/);
  }
});

test('la descrizione della rete riporta i valori indicati, non "Non verificato"', () => {
  const demo = createDemoChecklistData();
  const text = buildCapitolo5DeterministicText(demo);
  expect(demo.structure.dosaggioDisinfezione).toBe('automatico');
  expect(text).toContain('con dosaggio automatico');
  expect(text).toContain('collegati in parallelo');
  expect(text).toContain('bollitore ad accumulo');
  expect(text).not.toMatch(/dosaggio: Non verificato|collegamento: Non verificato/i);
  expect(text).not.toMatch(/CAPITOLO 5/);
});

test('la descrizione della rete dichiara il limite quando mancano gli schemi idraulici', () => {
  const demo = createDemoChecklistData();
  demo.rilievoImpianto = undefined;
  demo.sez7Answers['A2'] = { risposta: 'NO', rilievoStatoDiFatto: '' };
  expect(buildCapitolo5DeterministicText(demo)).toMatch(/^Non sono disponibili schemi idraulici aggiornati/);
});

test('la relazione resta priva di codici interni anche dopo aver usato i generatori', () => {
  const demo = createDemoChecklistData();
  demo.descrizioneLiberaImpianto = buildCapitolo5DeterministicText(demo);
  for (const c of VRACU_SCHEMA.section9) {
    demo.sez9Components[c.id] = {
      ...demo.sez9Components[c.id],
      statoDiFatto: buildComponentStatoDiFattoContext(demo, c.id).deterministicParagraph
    };
  }
  const report = JSON.stringify(buildFinalReport(demo));
  for (const code of codes) expect(report, code).not.toContain(code);
});

test('la base del rilievo indicata nel rilievo strutturato prevale', () => {
  const demo = createDemoChecklistData();
  demo.rilievoImpianto!.baseRilievo = 'solo_sopralluogo';
  expect(buildCapitolo5DeterministicText(demo)).toMatch(/^Non sono disponibili schemi idraulici della rete interna/);
});

test('il rilievo strutturato entra nella descrizione della rete e nel capitolo 5', () => {
  const demo = createDemoChecklistData();
  const text = buildCapitolo5DeterministicText(demo);
  expect(text).toContain('Colonne montanti rilevate: AF1 AFS');
  expect(text).toContain('C3 Est ACS (senza ricircolo, centrale ACS Padiglione Est');
  expect(text).toContain('30 lavabi, 30 docce, 30 bidet');
  expect(text).toContain('rete irrigua (Rubinetto esterno giardino), dispositivo antiriflusso non verificato');
  const report = JSON.stringify(buildFinalReport(demo));
  expect(report).toContain('Rilievo della rete');
  expect(report).toContain('Base del rilievo: schemi idraulici disponibili ma non aggiornati');
});

test('un rilievo vuoto non aggiunge nulla al capitolo 5', () => {
  const blank = createInitialChecklistData();
  expect(JSON.stringify(buildFinalReport(blank))).not.toContain('Rilievo della rete');
});

test('lo schema funzionale nasce dal rilievo e segnala le criticità', async () => {
  const { buildNetworkDiagram } = await import('./vracu.network-diagram');
  const demo = createDemoChecklistData();
  const diagram = buildNetworkDiagram(demo)!;
  expect(diagram.svg).toMatch(/^<svg /);
  for (const label of ['Punto di consegna', 'C1 Nord', 'C3 Est', 'P2 · Degenza', 'rete irrigua']) {
    expect(diagram.svg).toContain(label);
  }
  expect(diagram.findings).toEqual(['P2 · Degenza: Ramo morto']);
  demo.rilievoImpianto!.connessioni[1].antiriflusso = 'NO';
  demo.ricircoloRows[0].tempRitorno = '46';
  const worse = buildNetworkDiagram(demo)!;
  expect(worse.findings).toContain('connessione con rete irrigua senza dispositivo antiriflusso');
  expect(worse.findings).toContain('colonna C1 Nord: ritorno ricircolo 46 °C');
  const report = buildFinalReport(demo);
  const figure = report.blocks.find(b => b.kind === 'figure');
  expect(figure && figure.kind === 'figure' && figure.caption).toContain('senza dispositivo antiriflusso');
  expect(buildNetworkDiagram(createInitialChecklistData())).toBeNull();
});

test('i testi del rilievo sono resi sicuri nello schema', async () => {
  const { buildNetworkDiagram } = await import('./vracu.network-diagram');
  const demo = createDemoChecklistData();
  demo.rilievoImpianto!.zone[0].nome = '<script>alert(1)</script> & "x"';
  const svg = buildNetworkDiagram(demo)!.svg;
  expect(svg).not.toContain('<script>');
  expect(svg).toContain('&lt;script&gt;');
});

describe('stato di fatto Sez. 9 dal rilievo della rete', () => {
  it('localizza i riscontri del rilievo nelle zone e nelle colonne', () => {
    const demo = createDemoChecklistData();
    const ric = buildComponentStatoDiFattoContext(demo, 'ricircolo_acs');
    expect(ric.surveyItems.some((i) => i.critical && /colonna C3 Est senza ricircolo, a servizio di Padiglione Est/.test(i.text))).toBe(true);
    expect(ric.deterministicParagraph).toContain('Dal rilievo della rete (Sez. 3.5):');
    const acc = buildComponentStatoDiFattoContext(demo, 'accumuli_acs');
    expect(acc.deterministicParagraph).toMatch(/alimenta le colonne C1 Nord e C2 Sud, che servono 3 zone/);
    expect(acc.deterministicParagraph).toMatch(/alimenta la colonna C3 Est, che serve 1 zona e 14 punti d’uso/);
    expect(buildComponentStatoDiFattoContext(demo, 'scambiatori').surveyItems).toHaveLength(0);
    const flu = buildComponentStatoDiFattoContext(demo, 'flussaggi');
    expect(flu.deterministicParagraph).toMatch(/programma di flussaggio: Padiglione Est · PT · Uffici e spogliatoi \(14 punti d’uso\)/);
  });

  it('un riscontro critico del rilievo impedisce la frase "tutte le voci conformi"', () => {
    const data = createDemoChecklistData();
    for (const k of Object.keys(data.sez7Answers)) data.sez7Answers[k] = { ...data.sez7Answers[k], risposta: 'SI' };
    for (const k of Object.keys(data.frAnswers)) data.frAnswers[k] = { ...data.frAnswers[k], risposta: 'SI' };
    const ctx = buildComponentStatoDiFattoContext(data, 'ricircolo_acs');
    expect(ctx.suggestedEsito).toBe('rilevato_parte');
    expect(ctx.deterministicParagraph).not.toMatch(/tutte le voci verificate risultano allineate/);
  });

  it('senza rilievo il testo resta quello di prima', () => {
    const data = createDemoChecklistData();
    data.rilievoImpianto = undefined;
    for (const c of ['ricircolo_acs', 'terminali', 'temperature', 'flussaggi']) {
      const ctx = buildComponentStatoDiFattoContext(data, c);
      expect(ctx.surveyItems).toHaveLength(0);
      expect(ctx.deterministicParagraph).not.toContain('Dal rilievo della rete');
    }
  });

  it('una zona non misurata compare tra le zone senza temperatura', () => {
    const data = createDemoChecklistData();
    const t = buildComponentStatoDiFattoContext(data, 'temperature');
    expect(t.surveyItems.map((i) => i.text).join(' ')).toMatch(/senza misura di temperatura registrata: Padiglione Est/);
  });
});

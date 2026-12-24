import { describe, expect, it, test } from 'vitest';
import { VRACU_SCHEMA } from './vracu.constants';
import { internalPlantCodes } from './vracu.labels';
import {
  buildCapitolo5DeterministicText,
  buildComponentStatoDiFattoContext,
  isGeneratedStatoDiFatto,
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

test('la relazione non contiene più lo schema funzionale generato', () => {
  const report = buildFinalReport(createDemoChecklistData());
  expect(JSON.stringify(report)).not.toContain('Schema funzionale');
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

describe('stato di fatto Sez. 9: il testo segue l\'esito scelto', () => {
  const esiti = ['rilevato', 'rilevato_parte', 'non_rilevabile', 'non_presente', 'non_verificato'] as const;

  it('ogni esito produce un testo diverso e coerente', () => {
    const demo = createDemoChecklistData();
    const t = Object.fromEntries(esiti.map((e) => [e, buildComponentStatoDiFattoContext(demo, 'ricircolo_acs', e)]));
    expect(new Set(esiti.map((e) => t[e].deterministicParagraph)).size).toBe(5);
    for (const e of esiti) expect(t[e].esitoTesto).toBe(e);
    expect(t['rilevato'].deterministicParagraph).toMatch(/^(Le voci verificate sono conformi|Scostamenti rispetto) all/);
    expect(t['rilevato_parte'].deterministicParagraph).toMatch(/limitato alle parti ispezionate/);
    expect(t['non_rilevabile'].deterministicParagraph).toMatch(/non è stato possibile rilevarlo direttamente[\s\S]*non può essere escluso/);
    expect(t['non_presente'].deterministicParagraph).toMatch(/non è presente/);
    // «Non applicabili» solo per i fattori che lo sono: nel fascicolo demo hanno già una risposta Sì o No.
    expect(t['non_presente'].deterministicParagraph).not.toMatch(/non sono applicabili/);
    for (const c of ['FR.AC.3', 'FR.AC.4', 'FR.AC.6', 'FR.AC.7']) demo.frAnswers[c] = { risposta: 'NA', note: '' };
    expect(buildComponentStatoDiFattoContext(demo, 'ricircolo_acs', 'non_presente').deterministicParagraph).toMatch(/non è presente[\s\S]*non sono applicabili/);
    expect(t['non_verificato'].deterministicParagraph).toMatch(/non è stato verificato[\s\S]*prossimo sopralluogo/);
    // Le dichiarazioni di assenza o mancata verifica non riportano misure.
    expect(t['non_presente'].deterministicParagraph).not.toContain('Misure e riscontri');
    expect(t['non_verificato'].deterministicParagraph).not.toContain('Dal rilievo della rete');
    expect(t['non_rilevabile'].deterministicParagraph).toContain('riscontri indiretti');
  });

  it('segnala al tecnico un esito in contrasto con i dati, senza scriverlo nella relazione', () => {
    const demo = createDemoChecklistData();
    const nv = buildComponentStatoDiFattoContext(demo, 'ricircolo_acs', 'non_verificato');
    expect(nv.warnings.join(' ')).toMatch(/i dati raccolti indicano/);
    expect(nv.deterministicParagraph).not.toMatch(/Nota|controlla/);
    const np = buildComponentStatoDiFattoContext(demo, 'ricircolo_acs', 'non_presente');
    expect(np.warnings.join(' ')).toMatch(/risultano rilievi o misure/);
  });

  it('senza esito scelto vale quello suggerito', () => {
    const demo = createDemoChecklistData();
    const ctx = buildComponentStatoDiFattoContext(demo, 'ricircolo_acs');
    expect(ctx.esitoTesto).toBe(ctx.suggestedEsito);
  });
});

describe('stato di fatto Sez. 9: note del sopralluogo', () => {
  it('riporta le note delle voci conformi, non verificate e non applicabili', () => {
    const d = createDemoChecklistData();
    d.sez7Answers['C1'] = { ...d.sez7Answers['C1'], risposta: 'SI', rilievoStatoDiFatto: 'Filtro a cartuccia ispezionato, pulito.' };
    d.sez7Answers['C2'] = { ...d.sez7Answers['C2'], risposta: 'NON_VERIFICATO', rilievoStatoDiFatto: 'Registro manutenzioni non disponibile in sito.' };
    d.sez7Answers['C3'] = { ...d.sez7Answers['C3'], risposta: 'NA', rilievoStatoDiFatto: 'Manometri assenti a monte e a valle.' };
    const parte = buildComponentStatoDiFattoContext(d, 'filtri', 'rilevato_parte').deterministicParagraph;
    // Le note stanno accanto alla loro domanda (§ 8.1): lo stato di fatto le richiama e non le riscrive.
    expect(parte).toContain('Non è stato possibile verificare: documentazione della manutenzione dei filtri (C2)');
    for (const esito of ['rilevato_parte', 'non_verificato', 'non_presente'] as const) {
      const text = buildComponentStatoDiFattoContext(d, 'filtri', esito).deterministicParagraph;
      d.sez9Components['filtri'] = { esito, statoDiFatto: text, testoGenerato: text };
      const report = JSON.stringify(buildFinalReport(d));
      for (const cod of ['C1', 'C2', 'C3']) {
        const note = d.sez7Answers[cod].rilievoStatoDiFatto;
        expect(text).not.toContain(note.replace(/\.$/, ''));
        expect(report.split(note).length - 1, `${esito} ${cod}`).toBeGreaterThan(0);
      }
    }
  });

  it('le note dei fattori di rischio restano nella lista di controllo della relazione', () => {
    const d = createDemoChecklistData();
    const note = 'Flussaggi settimanali programmati e registrati su tutti i terminali poco usati';
    expect(buildComponentStatoDiFattoContext(d, 'flussaggi', 'rilevato').deterministicParagraph).not.toContain(note);
    expect(JSON.stringify(buildFinalReport(d))).toContain(note);
  });
});

describe('stato di fatto Sez. 9: riconoscimento del testo generato', () => {
  it('un testo generato resta riscrivibile anche dopo che i dati sono cambiati', () => {
    const d = createDemoChecklistData();
    const old = buildComponentStatoDiFattoContext(d, 'filtri', 'rilevato').deterministicParagraph;
    d.sez9Components['filtri'] = { esito: 'rilevato', statoDiFatto: old, testoGenerato: old };
    d.sez7Answers['C1'] = { ...d.sez7Answers['C1'], risposta: 'NO', rilievoStatoDiFatto: 'Filtro intasato.' };
    expect(buildComponentStatoDiFattoContext(d, 'filtri', 'rilevato').deterministicParagraph).not.toBe(old);
    expect(isGeneratedStatoDiFatto(d, 'filtri', old)).toBe(true);
  });

  it('riconosce i testi generati prima che venisse registrato l\'ultimo testo', () => {
    const d = createDemoChecklistData();
    for (const e of ['rilevato', 'rilevato_parte', 'non_rilevabile', 'non_presente', 'non_verificato'] as const) {
      const text = buildComponentStatoDiFattoContext(d, 'filtri', e).deterministicParagraph;
      d.sez7Answers['C1'] = { ...d.sez7Answers['C1'], risposta: 'NO', rilievoStatoDiFatto: 'Filtro intasato.' };
      expect(isGeneratedStatoDiFatto(d, 'filtri', text)).toBe(true);
    }
    expect(isGeneratedStatoDiFatto(d, 'filtri', 'In sede di ispezione visiva, verifica documentale e rilievo strumentale per il componente "FILTRI ACQUA", tutte le voci verificate risultano allineate.')).toBe(true);
    expect(isGeneratedStatoDiFatto(d, 'filtri', 'Componente "FILTRI ACQUA" allo stato NON VERIFICATO: non risultano evidenze.')).toBe(true);
  });

  it('non tocca un testo scritto dal tecnico', () => {
    const d = createDemoChecklistData();
    expect(isGeneratedStatoDiFatto(d, 'filtri', 'Filtro a cartuccia sostituito il mese scorso, nessun registro.')).toBe(false);
    expect(isGeneratedStatoDiFatto(d, 'filtri', 'Il componente "FILTRI ACQUA" mi sembra in buono stato.')).toBe(false);
    expect(isGeneratedStatoDiFatto(d, 'filtri', '')).toBe(true);
  });
});

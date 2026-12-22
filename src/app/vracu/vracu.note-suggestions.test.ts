import { describe, expect, test } from 'vitest';
import { applyDeclaredAnswers, refreshSuggestedAnswers } from './vracu.declared-answers';
import { VRACU_SCHEMA } from './vracu.constants';
import { createBlankResetChecklistData } from './vracu.logic';
import { NO_PHRASES } from './vracu.note-phrases';
import { applyNoteSuggestion, hasNotePhrase, noteAfterAnswerChange, noteSuggestions, refreshTmvNotes, toggleNotePhrase, type NoteTarget } from './vracu.note-suggestions';
import type { TmvDeviceRow, VracuChecklistData } from './vracu.types';

const blank = () => createBlankResetChecklistData();
const questions: [NoteTarget, string][] = [
  ...VRACU_SCHEMA.section5.flatMap((p) => p.factors).map((f): [NoteTarget, string] => ['fr', f.code]),
  ...VRACU_SCHEMA.section7.map((i): [NoteTarget, string] => ['sez7', i.cod]),
  ...VRACU_SCHEMA.tmvChecklist.map((i): [NoteTarget, string] => ['tmv', i.id])
];
const hotTerminal = (d: VracuChecklistData, tempAcs: string): VracuChecklistData => ({
  ...d, temperatureRows: [{ ...d.temperatureRows[0], id: 't1', puntoControllo: 'Doccia 12', tempAcs, tempoScorrimento: '60' }]
});

describe('Suggerimenti per le note di «No» e «N.A.»', () => {
  test('ogni domanda ha suggerimenti per «No» e un’indicazione per «N.A.»; nessuno per le altre risposte', () => {
    expect(Object.keys(NO_PHRASES).sort()).toEqual(questions.map(([, code]) => code).sort());
    const d = blank();
    for (const [target, code] of questions) {
      const no = noteSuggestions(d, target, code, 'NO');
      expect(no.frasi.length, code).toBeGreaterThan(0);
      expect(no.precisa, code).toBeTruthy();
      const na = noteSuggestions(d, target, code, 'NA');
      expect(na.frasi.length + na.avviso.length, code).toBeGreaterThan(0);
      for (const answer of ['SI', 'NON_VERIFICATO', undefined]) expect(noteSuggestions(d, target, code, answer).frasi).toEqual([]);
    }
  });

  test('le frasi non contengono campi da riempire e non portano il punto finale', () => {
    for (const { frasi } of Object.values(NO_PHRASES)) for (const f of frasi) expect(f).not.toMatch(/[[\]_]|\.\.\.|…|[.;]\s*$/);
  });

  test('la misura fuori limite viene proposta con punto e valore, e resta legata al dato', () => {
    let d = hotTerminal(blank(), '44,5');
    d = { ...d, sez7Answers: { ...d.sez7Answers, B6: { risposta: 'NO', rilievoStatoDiFatto: '' } } };
    const [text] = noteSuggestions(d, 'sez7', 'B6', 'NO').dati;
    expect(text).toContain('Doccia 12');
    expect(text).toContain('44,5');
    d = applyNoteSuggestion(d, 'sez7', 'B6', text);
    expect(d.sez7Answers['B6']).toEqual({ risposta: 'NO', rilievoStatoDiFatto: text });
    expect(refreshSuggestedAnswers(hotTerminal(d, '46')).sez7Answers['B6'].rilievoStatoDiFatto).toContain('46');
  });

  test('N.A. non propone «non presente» per un componente dichiarato presente', () => {
    const d = blank();
    expect(noteSuggestions(d, 'sez7', 'B2', 'NA').frasi).toEqual(['Bollitori e accumuli ACS non presenti']);
    const present = { ...d, hotWater: { ...d.hotWater, bollitoriAccumuloPresenti: 'SI' as const } };
    const s = noteSuggestions(present, 'sez7', 'B2', 'NA');
    expect(s.frasi).toEqual([]);
    expect(s.avviso).toContain('in contrasto');
    const absent = applyDeclaredAnswers({ ...d, hotWater: { ...d.hotWater, bollitoriAccumuloPresenti: 'NO' as const } });
    expect(noteSuggestions(absent, 'sez7', 'B2', 'NA')).toMatchObject({ dati: [expect.stringContaining('Sez. 3.2')], frasi: [], avviso: '' });
  });

  test('i fattori compensabili chiedono la misura di compenso; senza dosaggio non si propone la disinfezione', () => {
    const d = blank();
    expect(noteSuggestions(d, 'fr', 'FR.AC.6', 'NA')).toMatchObject({ frasi: [expect.stringContaining('disinfezione')], avviso: expect.stringContaining('Allegato 12') });
    const none = { ...d, structure: { ...d.structure, sistemaDisinfezione: 'NO' as const } };
    expect(noteSuggestions(none, 'fr', 'FR.AC.6', 'NA').frasi).toEqual([]);
    expect(noteSuggestions(d, 'fr', 'FR.AC.3', 'NA').frasi[0]).toContain('flussaggio');
  });

  test('risposta contraria ai dati: lo dice, non lo nasconde', () => {
    const d = blank();
    expect(noteSuggestions(hotTerminal(d, '55'), 'sez7', 'B6', 'NO').avviso).toContain('portano invece a Sì');
    expect(noteSuggestions(hotTerminal(d, '44'), 'sez7', 'B6', 'NA').avviso).toContain('portano invece a No');
  });

  test('aggiungere e togliere una frase lascia intatto il testo del tecnico', () => {
    const own = 'Bagno piano 2.';
    const one = toggleNotePhrase(own, 'Rompigetto non puliti');
    expect(one).toBe('Bagno piano 2; Rompigetto non puliti');
    const two = toggleNotePhrase(one, 'Rompigetto con incrostazioni');
    expect(toggleNotePhrase(two, 'Rompigetto non puliti')).toBe('Bagno piano 2; Rompigetto con incrostazioni');
    expect(hasNotePhrase('Terminali con segni di usura lieve', 'Terminali con segni di usura')).toBe(false);
  });

  test('cambiando risposta cadono solo le note fatte di suggerimenti', () => {
    const before = noteSuggestions(blank(), 'sez7', 'D1', 'NO');
    expect(noteAfterAnswerChange(before.frasi.join('; '), before)).toBe('');
    const mixed = `${before.frasi[0]}; bagno 3`;
    expect(noteAfterAnswerChange(mixed, before)).toBe(mixed);
  });

  test('check-list miscelatori: la nota presa dal registro segue il registro', () => {
    const row = (lunghezzaTrattoValleM: string) => ({
      id: 'm1', ubicazione: 'Doccia 4', tipologia: 'doccia_miscelatore', tempAcsMonteC: '', tempAfsMonteC: '', tempMiscelataC: '', lunghezzaTrattoValleM,
      valvoleRitegno: 'NON_VERIFICATO', puliziaFiltri: 'NON_VERIFICATO', testFailSafe: 'NON_VERIFICATO', dataUltimaManutenzione: '', note: ''
    }) as TmvDeviceRow;
    const base = blank();
    const make = (length: string, note: string): VracuChecklistData => ({
      ...base, tmvAudit: { ...base.tmvAudit!, presente: 'SI', devices: [row(length)], checklist: { 'TMV-5': { id: 'TMV-5', risposta: 'NO', note } } }
    });
    const [text] = noteSuggestions(make('3.5', ''), 'tmv', 'TMV-5', 'NO').dati;
    expect(text).toContain('Doccia 4: Tratto a valle 3,5 m');
    const before = make('3.5', `${text}; piano terra`);
    const fixed = refreshTmvNotes(before, make('1', before.tmvAudit!.checklist['TMV-5'].note));
    expect(fixed.tmvAudit!.checklist['TMV-5']).toMatchObject({ risposta: 'NO', note: 'piano terra' });
  });
});

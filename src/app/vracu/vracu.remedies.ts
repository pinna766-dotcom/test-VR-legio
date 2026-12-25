/**
 * Che cosa risolve e che cosa mitiga ogni criticità. Unica tabella per proposte, bozza, relazione ed elenco da rivedere.
 *
 * L'azione risolutiva rimuove la causa della criticità: se la gravità è grave o media va prescritta, altrimenti la relazione resta in bozza.
 * La misura mitigante riduce il rischio finché la causa c'è ancora: l'app la propone soltanto, entra nella relazione
 * se il tecnico la approva. Basta da sola solo per le criticità di gravità bassa indicate in vracu.severity.ts (Linee guida 2015 pagg. 34-35 e 136, ISTISAN 22/32 pag. 130).
 */

/** Azioni risolutive per risposta «No» (Sez. 5 e 7). Più voci: alternative o interventi distinti, scelti in `vracu.actions.ts`. */
export const REMEDIES: Record<string, string[]> = {
  'FR.AF.1': ['AC-AFS-01'], A9: ['AC-AFS-01'], A10: ['AC-AFS-01'],
  'FR.AF.2': ['AC-AFS-02'],
  'FR.AF.3': ['AC-TERM-04'], 'FR.AC.4': ['AC-TERM-04'],
  'FR.AF.4': ['AC-AFS-03'], 'FR.AF.5': ['AC-AFS-03'], 'FR.AF.6': ['AC-AFS-03'], A4: ['AC-AFS-03'], A5: ['AC-AFS-03'],
  A1: ['AC-AFS-06'], A2: ['AC-GEST-09'], A3: ['AC-SPEC-11'], A6: ['AC-GEST-10'], A7: ['AC-AFS-05'], A8: ['AC-TERM-05'], A11: ['AC-AFS-04'],

  'FR.AC.1': ['AC-ACS-01'], 'FR.AC.2': ['AC-ACS-01'], B12: ['AC-ACS-01'],
  'FR.AC.3': ['AC-ACS-02'],
  'FR.AC.5': ['AC-ACS-09'], B3: ['AC-ACS-09'],
  'FR.AC.6': ['AC-ACS-03'], B6: ['AC-ACS-03'],
  'FR.AC.7': ['AC-ACS-03', 'AC-ACS-05'], B5: ['AC-ACS-03', 'AC-ACS-05'],
  B1: ['AC-GEST-09'], B4: ['AC-ACS-05'], B2: ['AC-ACS-05'], B7: ['AC-ACS-04'], B8: ['AC-ACS-04'], B9: ['AC-ACS-07'],
  B10: ['AC-TERM-TMV-02'], B11: ['AC-ACS-08'], B13: ['AC-ACS-10'], B14: ['AC-ACS-06'],

  C1: ['AC-DIS-01'], C2: ['AC-DIS-01'], C3: ['AC-DIS-01'], C4: ['AC-DIS-01'], C5: ['AC-DIS-01'], C6: ['AC-DIS-01'],
  C7: ['AC-DIS-02'], C9: ['AC-DIS-02'], C8: ['AC-DIS-06'], C10: ['AC-DIS-06'],

  // L'usura dei terminali si risolve sui terminali; le condutture zincate corrose sono un intervento distinto.
  D1: ['AC-TERM-01'], D2: ['AC-TERM-01'], D3: ['AC-TERM-01'], D9: ['AC-TERM-01', 'AC-SPEC-01'],
  D4: ['AC-TERM-06'], D5: ['AC-GEST-10'], D6: ['AC-TERM-02'], D7: ['AC-TERM-07'], D8: ['AC-GEST-11'],

  'FR.TC.1': ['AC-SPEC-04'], 'FR.TC.2': ['AC-SPEC-04'], 'FR.TC.3': ['AC-SPEC-04'], E7: ['AC-SPEC-04'], E8: ['AC-SPEC-04'],
  'FR.IA.1': ['AC-SPEC-05'], 'FR.IA.2': ['AC-SPEC-05'],
  E1: ['AC-SPEC-05'], E2: ['AC-SPEC-05'], E3: ['AC-SPEC-05'], E4: ['AC-SPEC-05'], E5: ['AC-SPEC-05'], E6: ['AC-SPEC-05'],
  E9: ['AC-SPEC-12'], E10: ['AC-SPEC-09'], E11: ['AC-GEST-12'],
  'FR.RO': ['AC-SPEC-06'], 'FR.PI': ['AC-SPEC-07'], 'FR.VI': ['AC-SPEC-08'], 'FR.IR': ['AC-SPEC-09'], 'FR.FO': ['AC-SPEC-10'],

  F1: ['AC-GEST-05'], F2: ['AC-GEST-02'], F3: ['AC-GEST-03'], F4: ['AC-GEST-13'], F5: ['AC-GEST-06'], F6: ['AC-GEST-15'],
  F7: ['AC-GEST-09'], F8: ['AC-GEST-11'], F9: ['AC-GEST-16'], F10: ['AC-GEST-17'], F11: ['AC-GEST-14']
};

const FLUSHING = 'AC-TERM-02', FILTERS = 'AC-TERM-03', DOSING = 'AC-DIS-05', SAMPLING = 'AC-GEST-07', SHUTDOWN = 'AC-GEST-08';

/** Misure mitiganti proponibili finché l'azione risolutiva non è completata. Un elenco vuoto è una scelta: nessuna misura pertinente. */
export const MITIGATIONS: Record<string, string[]> = {
  'AC-AFS-01': [DOSING, SAMPLING],
  'AC-AFS-02': [FLUSHING, SAMPLING],
  'AC-AFS-03': [DOSING, FLUSHING, SAMPLING],
  'AC-AFS-04': ['AC-AFS-07'],
  'AC-AFS-05': ['AC-AFS-07'],
  'AC-AFS-06': [],
  'AC-ACS-01': [DOSING, SAMPLING],
  'AC-ACS-02': [FLUSHING, SAMPLING],
  'AC-ACS-03': [DOSING, FLUSHING, SAMPLING],
  'AC-ACS-04': [DOSING, FLUSHING, SAMPLING],
  'AC-ACS-05': [SAMPLING],
  'AC-ACS-06': [],
  'AC-ACS-07': [SAMPLING],
  'AC-ACS-08': [FLUSHING, SAMPLING],
  'AC-ACS-09': [DOSING, FLUSHING, SAMPLING],
  'AC-ACS-10': ['AC-ACS-01', SAMPLING],
  'AC-TERM-01': [FLUSHING, SAMPLING],
  'AC-TERM-02': [SAMPLING],
  'AC-TERM-04': [FLUSHING, SAMPLING],
  'AC-TERM-05': ['AC-TERM-01', FLUSHING],
  'AC-TERM-06': [FLUSHING, SAMPLING],
  'AC-TERM-07': [SHUTDOWN],
  'AC-TERM-TMV-01': [FLUSHING, FILTERS, SHUTDOWN],
  'AC-TERM-TMV-02': [FLUSHING, FILTERS, SHUTDOWN],
  'AC-DIS-01': [SAMPLING],
  'AC-DIS-02': [FLUSHING, SAMPLING],
  'AC-DIS-04': ['AC-DIS-03', FILTERS, DOSING, SHUTDOWN],
  'AC-DIS-06': ['AC-DIS-07', SAMPLING],
  'AC-SPEC-01': ['AC-SPEC-13', 'AC-GEST-03'],
  'AC-SPEC-11': ['AC-SPEC-13', 'AC-GEST-03'],
  'AC-SPEC-04': [SHUTDOWN, SAMPLING],
  'AC-SPEC-05': [SHUTDOWN],
  'AC-SPEC-06': [FILTERS, SHUTDOWN],
  'AC-SPEC-07': [SHUTDOWN, SAMPLING],
  'AC-SPEC-08': [SHUTDOWN, SAMPLING],
  'AC-SPEC-09': [SHUTDOWN],
  'AC-SPEC-10': [SHUTDOWN, SAMPLING],
  'AC-SPEC-12': ['AC-SPEC-04', SHUTDOWN],
  'AC-GEST-02': [],
  'AC-GEST-03': [],
  'AC-GEST-04': [],
  'AC-GEST-05': [FLUSHING, SAMPLING],
  'AC-GEST-06': [],
  'AC-GEST-09': [SAMPLING],
  'AC-GEST-10': [FLUSHING, SAMPLING],
  'AC-GEST-11': [SAMPLING],
  'AC-GEST-12': [SHUTDOWN],
  'AC-GEST-13': [SAMPLING],
  'AC-GEST-14': [],
  'AC-GEST-15': ['AC-DIS-03', FILTERS, SHUTDOWN],
  'AC-GEST-16': [FLUSHING, SAMPLING],
  'AC-GEST-17': [FLUSHING]
};

/** Misure mitiganti di una criticità, senza quelle che per la stessa criticità sono già risolutive. */
export function mitigationsFor(resolving: readonly string[]): string[] {
  return [...new Set(resolving.flatMap((id) => MITIGATIONS[id] ?? []))].filter((id) => !resolving.includes(id));
}

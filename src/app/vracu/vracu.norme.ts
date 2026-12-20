/**
 * Riferimenti normativi che dipendono dalla data del sopralluogo.
 *
 * Il D.M. 174/2004 è abrogato dal 31/12/2026 (D.Lgs. 18/2023, art. 25, c. 1-bis,
 * introdotto dal D.Lgs. 102/2025). Da quella data i materiali a contatto con
 * l'acqua seguono l'art. 10 del D.Lgs. 18/2023 e i Regolamenti delegati (UE)
 * 2024/367–371, con le misure transitorie. I ReMaF (reagenti chimici e
 * materiali filtranti, art. 11 e All. IX) sono un'altra cosa: il campo
 * `conformitaDm174` riguarda i materiali a contatto e mantiene il suo nome
 * solo per non cambiare i dati già salvati.
 */
export const DM174_ABROGATION_DATE = '2026-12-31';

export function dm174Abrogated(surveyDate?: string): boolean {
  return !!surveyDate && surveyDate.slice(0, 10) >= DM174_ABROGATION_DATE;
}

/** Etichetta breve per tabelle e schede. */
export function materialsLabel(surveyDate?: string): string {
  return dm174Abrogated(surveyDate)
    ? 'Materiali a contatto (art. 10 D.Lgs. 18/2023)'
    : 'Materiali a contatto (D.M. 174/2004)';
}

/** Riferimento completo per il capitolo dei riferimenti normativi. */
export function materialsReference(surveyDate?: string): [string, string] {
  return dm174Abrogated(surveyDate)
    ? ['D.Lgs. 18/2023, art. 10 e Regolamenti delegati (UE) 2024/367–371',
      'Materiali a contatto con l’acqua destinata al consumo umano. Il D.M. 174/2004 è abrogato dal 31/12/2026: per i prodotti già in uso valgono le misure transitorie.']
    : ['D.M. 174/2004 (abrogato dal 31/12/2026, D.Lgs. 18/2023 art. 25 c. 1-bis)',
      'Materiali a contatto con l’acqua destinata al consumo umano. Dal 31/12/2026 si applicano l’art. 10 del D.Lgs. 18/2023 e i Regolamenti delegati (UE) 2024/367–371.'];
}

export const REMAF_LABEL = 'Reagenti e biocidi dosati (ReMaF, art. 11 D.Lgs. 18/2023)';

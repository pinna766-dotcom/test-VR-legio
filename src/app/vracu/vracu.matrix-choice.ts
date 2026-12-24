import { normalizePriorityClass } from './vracu.logic';
import type { VracuChecklistData } from './vracu.types';

/**
 * Scelta di non applicare la matrice P × G (Sez. 6). In Classe D il testo standard regge: nei Rapporti ISTISAN 22/32 la
 * matrice è nel capitolo sul PSA (§ 5.6), mentre per la Classe D il capitolo 7 chiede un piano di verifica semplificato,
 * almeno per Legionella e piombo. Nelle altre classi la motivazione la scrive il tecnico.
 */
const CLASS_D_REASON = 'La matrice di probabilità e gravità dei Rapporti ISTISAN 22/32 non è stata applicata per scelta del tecnico. '
  + 'Nel documento la matrice fa parte della valutazione del rischio del Piano di Sicurezza dell’Acqua (§ 5.6). Per gli edifici di Classe D il capitolo 7 '
  + 'prevede un piano di verifica igienico-sanitaria semplificato rispetto a tale piano, riferito almeno a Legionella e piombo. '
  + 'Il rischio Legionella si valuta con la lista di controllo dell’Allegato 12 delle Linee guida 2015. '
  + 'L’Allegato 12 non riguarda il piombo, che si controlla con il piano di verifica igienico-sanitaria.';

export function isClassD(d: VracuChecklistData): boolean {
  return !!d.structure?.penitenziarioDerogaClasseD || normalizePriorityClass(d.structure?.classePriorita) === 'CLASSE_D';
}

/** Con almeno un evento reale in matrice la scelta non vale: in relazione va la matrice. */
export function matrixChoice(d: VracuChecklistData): 'motivata' | 'omessa' | undefined {
  const used = (d.threeStageRiskNodes || []).some((n) => !n?.isExample) || !!d.istisanOverride?.attivaOverride;
  return used ? undefined : d.matriceIstisan?.scelta;
}

export const matrixWaived = (d: VracuChecklistData): boolean => matrixChoice(d) === 'motivata';
export const matrixOmitted = (d: VracuChecklistData): boolean => matrixChoice(d) === 'omessa';

export const standardMatrixReason = (d: VracuChecklistData): string => isClassD(d) ? CLASS_D_REASON : '';

/** Motivazione per la relazione: quella del tecnico, altrimenti il testo standard della Classe D. */
export function matrixReason(d: VracuChecklistData): string {
  return d.matriceIstisan?.motivazione?.trim() || standardMatrixReason(d);
}

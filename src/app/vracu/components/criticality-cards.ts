import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { VracuManagementService } from '../management/vracu-management.service';
import { competing, findingCode, findingText, type CriticalityCard, type MergeSuggestion } from '../vracu.cards';
import type { FindingCoverage } from '../vracu.findings';
import { actionFrequency, effectivenessCheck, missingActionFields } from '../vracu.prescriptions';
import { VracuService } from '../vracu.service';
import { SEVERITY_LABEL } from '../vracu.severity';
import type { SelectedCorrectiveAction } from '../vracu.types';
import { FindingSeverityEditor } from './finding-severity';

/**
 * Una scheda per criticità: rilievi, gravità, azione correttiva e misure mitiganti nello stesso posto.
 * È l'unico punto in cui si compila l'intervento; relazione e registro dell'attuazione leggono da qui.
 */
@Component({
  selector: 'app-criticality-cards',
  imports: [FindingSeverityEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block text-sm text-slate-900' },
  styles: `.field { display: block; width: 100%; margin-top: .125rem; padding: .5rem; font-weight: 400; background: white; border: 1px solid #a8a29e; border-radius: .5rem; }`,
  templateUrl: './criticality-cards.html'
})
export class CriticalityCards {
  readonly s = inject(VracuService);
  private readonly mgmt = inject(VracuManagementService);
  /** Nella verifica finale si mostrano solo le schede da gestire, senza id: sarebbero doppi. */
  readonly soloAperte = input(false);
  readonly goTo = output<{ sectionId: string; targetId?: string }>();

  readonly label = SEVERITY_LABEL;
  readonly competing = competing;
  readonly actionFrequency = actionFrequency;
  readonly effectivenessCheck = effectivenessCheck;

  readonly cards = computed(() => this.s.finalReview().cards);
  readonly shown = computed(() => (this.soloAperte() ? this.cards().filter((c) => !c.gestita) : this.cards()));
  readonly open = computed(() => this.cards().filter((c) => !c.gestita).length);
  readonly suggestions = computed<MergeSuggestion[]>(() => (this.soloAperte() ? [] : this.s.finalReview().unioni));
  readonly plan = computed(() => this.s.finalReview().actions.map((x) => x.action));

  /** Schede aperte o chiuse dal tecnico; le altre sono aperte finché c'è qualcosa da fare. */
  private readonly toggled = signal<Record<string, boolean>>({});
  readonly renaming = signal<string | null>(null);

  isOpen(c: CriticalityCard): boolean {
    return this.toggled()[c.key] ?? (!c.gestita || this.missing(c).length > 0);
  }

  setOpen(c: CriticalityCard, open: boolean): void {
    if (open !== this.isOpen(c)) this.toggled.update((t) => ({ ...t, [c.key]: open }));
  }

  private keepOpen(c: CriticalityCard): void {
    this.toggled.update((t) => ({ ...t, [c.key]: true }));
  }

  readonly text = findingText;

  code(f: FindingCoverage): string {
    return findingCode(f) || (f.sectionId === 'sec-6' ? 'Matrice ISTISAN' : f.label.match(/\((Sez\. [^)]+)\)$/)?.[1] ?? '');
  }

  title(id: string): string {
    return this.s.catalogTitle(id);
  }

  ids(actions: readonly SelectedCorrectiveAction[]): string {
    return actions.map((a) => a.id).join(', ');
  }

  status(c: CriticalityCard): string {
    if (c.gestita) return this.missing(c).length ? 'Dati da completare' : 'Gestita';
    return c.azioni.length ? 'Gestita solo in parte' : 'Da gestire';
  }

  missing(c: CriticalityCard): string[] {
    return [...c.azioni, ...c.mitigate].filter((a) => this.home(a, c) === c).flatMap((a) => missingActionFields(a).map((x) => `${a.id}: ${x}`));
  }

  /** La scheda che descrive l'azione per esteso: la prima che la usa. Le altre la richiamano. */
  home(a: SelectedCorrectiveAction, c: CriticalityCard): CriticalityCard {
    return this.cards().find((x) => [...x.azioni, ...x.mitigate].some((y) => y.id === a.id)) ?? c;
  }

  rejected(c: CriticalityCard): boolean {
    return c.proposte.length > 0 && c.proposte.every((id) => this.s.rejectedActionIds().has(id));
  }

  /** Azioni proposte che non sono ancora nella scheda, se manca un intervento. */
  proposals(c: CriticalityCard): string[] {
    return c.gestita ? [] : [...new Set(c.rilievi.filter((f) => !f.gestita).flatMap((f) => f.proposte))].filter((id) => !c.azioni.some((a) => (a.catalogId || a.id) === id));
  }

  /** Intervento scritto nella matrice per un evento di questa scheda, non ancora prescritto. */
  matrixProposals(c: CriticalityCard): { key: string; text: string }[] {
    if (c.gestita) return [];
    return c.rilievi.filter((f) => f.key.startsWith('6:') && !f.gestita).flatMap((f) => {
      const text = this.s.data().threeStageRiskNodes?.find((n) => '6:' + n.nodoId === f.key)?.azioneMiglioramento?.trim();
      return text ? [{ key: f.key, text }] : [];
    });
  }

  /** Una misura che per il rilievo scoperto è solo mitigante non si può collegare come risolutiva. */
  linkable(c: CriticalityCard): SelectedCorrectiveAction[] {
    if (c.gestita) return [];
    return this.plan().filter((a) => !c.azioni.includes(a) && !c.rilievi.some((f) => !f.gestita && f.mitiganti.includes(a.catalogId || a.id)));
  }

  pendingMitigations(c: CriticalityCard): string[] {
    return c.mitiganti.filter((id) => c.rilievi.some((f) => f.mitiganti.includes(id) && !f.mitigate.some((a) => (a.catalogId || a.id) === id)));
  }

  /** Altre schede per cui la stessa misura è proponibile e non ancora approvata. */
  alsoFor(id: string, c: CriticalityCard): number {
    return this.cards().filter((x) => x.key !== c.key && this.pendingMitigations(x).includes(id)).length;
  }

  description(id: string): string {
    return this.s.finalReview().mitigations.find((m) => m.item.id === id)?.item.description ?? '';
  }

  approve(c: CriticalityCard, id: string, all = false): void {
    this.keepOpen(c);
    this.s.approveMitigation(id, all ? undefined : c.rilievi.map((f) => f.key));
  }

  withdraw(c: CriticalityCard, a: SelectedCorrectiveAction): void {
    this.keepOpen(c);
    this.s.withdrawMitigation(a.catalogId || a.id, c.rilievi.map((f) => f.key));
  }

  prescribe(c: CriticalityCard, id: string): void {
    this.keepOpen(c);
    const target = c.rilievi.find((f) => !f.gestita && f.proposte.includes(id)) ?? c.rilievi[0];
    this.s.prescribeForFinding(target.key, id);
  }

  prescribeMatrix(c: CriticalityCard, key: string): void {
    this.keepOpen(c);
    this.s.prescribeMatrixAction(key);
  }

  link(c: CriticalityCard, select: HTMLSelectElement): void {
    if (!select.value) return;
    this.keepOpen(c);
    for (const f of c.rilievi.filter((x) => !x.gestita)) this.s.linkFinding(f.key, select.value);
  }

  linkedHere(c: CriticalityCard, a: SelectedCorrectiveAction): boolean {
    return c.rilievi.some((f) => a.gestisce?.includes(f.key));
  }

  unlink(c: CriticalityCard, a: SelectedCorrectiveAction): void {
    this.keepOpen(c);
    for (const f of c.rilievi) this.s.unlinkFinding(f.key, a.id);
  }

  /** Quante schede perderebbero l'azione togliendola dal piano. */
  usedBy(a: SelectedCorrectiveAction): string[] {
    return this.cards().filter((x) => x.azioni.some((y) => y.id === a.id)).map((x) => x.id);
  }

  fromRegister(a: SelectedCorrectiveAction): boolean {
    return !!a.findingRefs?.length;
  }

  remove(c: CriticalityCard, a: SelectedCorrectiveAction): void {
    this.keepOpen(c);
    if (a.findingRefs?.length) this.mgmt.clearRegisterPrescriptions(a.findingRefs.map((r) => r.key));
    this.s.removeSelectedCorrectiveAction(a.id);
  }

  update(a: SelectedCorrectiveAction, patch: Partial<SelectedCorrectiveAction>): void {
    this.s.updateSelectedCorrectiveAction(a.id, patch);
  }

  mergeable(c: CriticalityCard): CriticalityCard[] {
    const ok = (x: CriticalityCard) => x.rilievi.every((f) => !f.contrasto && f.livelli.length > 1);
    return ok(c) ? this.cards().filter((x) => x.key !== c.key && ok(x)) : [];
  }

  mergeWith(c: CriticalityCard, select: HTMLSelectElement): void {
    const other = this.cards().find((x) => x.key === select.value);
    if (!other) return;
    this.keepOpen(c);
    this.s.mergeCriticalities([...c.rilievi, ...other.rilievi].map((f) => f.key), c.titolo);
  }

  rename(c: CriticalityCard, titolo: string): void {
    this.s.renameCriticality(c, titolo);
    this.renaming.set(null);
  }
}

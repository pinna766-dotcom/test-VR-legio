import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { reportDate } from '../vracu.report-style';
import { cardClosureError, formatIsoDate, registerCards, type RegisterCard } from './vracu-management.logic';
import { VracuManagementService } from './vracu-management.service';
import type { NonConformityProgressNote, NonConformityRecord, NonConformitySeverity, NonConformityStatus } from './vracu-management.types';

const STATUS: Record<NonConformityStatus, string> = { aperta: 'Da attuare', in_gestione: 'In corso', chiusa: 'Chiusa' };
const SEVERITY: Record<NonConformitySeverity, string> = { ALTA: 'Alta', MEDIA: 'Media', BASSA: 'Bassa' };

/**
 * Attuazione degli interventi, una voce per criticità della relazione. Qui non si prescrive nulla: gli interventi si
 * compilano nella scheda della criticità. Il registro raccoglie avanzamento, prove e verifica dell'efficacia.
 */
@Component({
  selector: 'app-non-conformities-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule],
  host: { class: 'block text-sm text-slate-900' },
  styles: `.field { display: block; width: 100%; margin-top: .125rem; padding: .5rem; font-weight: 400; background: white; border: 1px solid #a8a29e; border-radius: .5rem; }`,
  templateUrl: './non-conformities-register.html'
})
export class NonConformitiesRegister {
  readonly mgmt = inject(VracuManagementService);

  readonly records = input.required<NonConformityRecord[]>();
  readonly scopeMode = input<'active_survey' | 'portfolio'>('portfolio');
  readonly showHeader = input<boolean>(true);
  readonly maxHeightClass = input<string>('max-h-[640px]');
  readonly jumpToSection = output<{ sectionId: string; targetId?: string }>();

  readonly statuses = Object.keys(STATUS) as NonConformityStatus[];
  readonly statusLabel = STATUS;
  readonly severityLabel = SEVERITY;
  readonly date = reportDate;
  readonly today = formatIsoDate(new Date());

  readonly statusFilter = signal<'all' | NonConformityStatus>('all');
  readonly severityFilter = signal<'all' | NonConformitySeverity>('all');
  readonly search = signal('');

  /** Scheda con il modulo di chiusura o di nota aperto. */
  readonly closing = signal<string | null>(null);
  readonly noting = signal<string | null>(null);
  readonly closureError = signal('');

  readonly closureForm = new FormGroup({
    closedAt: new FormControl('', { nonNullable: true }),
    evidenza: new FormControl('', { nonNullable: true }),
    verifica: new FormControl('', { nonNullable: true }),
    esito: new FormControl<'' | 'si' | 'no'>('', { nonNullable: true })
  });

  readonly cards = computed(() => registerCards(this.records()));
  readonly count = computed(() => {
    const of = (s: NonConformityStatus) => this.cards().filter((c) => c.status === s).length;
    return { aperta: of('aperta'), in_gestione: of('in_gestione'), chiusa: of('chiusa') };
  });

  readonly shown = computed(() => {
    const status = this.statusFilter(), severity = this.severityFilter(), q = this.search().trim().toLowerCase();
    return this.cards().filter((c) => (status === 'all' || c.status === status) && (severity === 'all' || c.main.severity === severity) &&
      (!q || c.records.some((nc) => [nc.cardId, nc.cardTitle, nc.code, nc.title, nc.detail, nc.sourceLabel, nc.facilityName, nc.clientName, nc.resolutionNote,
        ...nc.interventi.flatMap((a) => [a.id, a.title, a.responsabile]), ...nc.progressNotes.map((n) => n.text)].join(' ').toLowerCase().includes(q))));
  });

  /** Solo la relazione in lavorazione: per le pratiche archiviate la scheda si apre dal fascicolo. */
  readonly draft = computed(() => this.scopeMode() === 'active_survey' && this.cards().length > 0 && !this.cards()[0].main.relazioneEmessa);

  notes(c: RegisterCard): { nc: NonConformityRecord; note: NonConformityProgressNote }[] {
    return c.records.flatMap((nc) => nc.progressNotes.map((note) => ({ nc, note }))).sort((a, b) => b.note.timestamp.localeCompare(a.note.timestamp));
  }

  /** Prove di chiusura della scheda, una volta sola se uguali per tutti i rilievi. */
  evidence(c: RegisterCard): string[] {
    return [...new Set(c.records.map((nc) => nc.resolutionNote.trim()).filter(Boolean))];
  }

  closedAt(c: RegisterCard): string {
    return c.records.map((nc) => nc.closedAt).filter(Boolean).sort().at(-1) ?? '';
  }

  /** Assegnazioni scritte nel registro prima che responsabile e termine passassero alla scheda. */
  oldDeadlines(c: RegisterCard): string {
    return [...new Set(c.records.filter((nc) => nc.targetDate).map((nc) => `${nc.assignedTo} · ${reportDate(nc.targetDate)}`))].join('; ');
  }

  startClosure(c: RegisterCard): void {
    this.noting.set(null);
    this.closureError.set('');
    this.closureForm.reset({ closedAt: this.closedAt(c), evidenza: c.senzaProva ? this.evidence(c).join('\n') : '', verifica: '', esito: '' });
    this.closing.set(c.key);
  }

  saveClosure(c: RegisterCard): void {
    const { esito, ...raw } = this.closureForm.getRawValue();
    const closure = { ...raw, efficace: esito ? esito === 'si' : null };
    const error = cardClosureError(closure);
    this.closureError.set(error);
    if (!error && this.mgmt.closeCard(c, closure)) this.closing.set(null);
  }

  toggleNote(c: RegisterCard): void {
    this.closing.set(null);
    this.noting.set(this.noting() === c.key ? null : c.key);
  }

  addNote(c: RegisterCard, field: HTMLTextAreaElement): void {
    if (this.mgmt.addNonConformityProgressNote(c.main, field.value)) field.value = '';
  }

  resetFilters(): void {
    this.statusFilter.set('all');
    this.severityFilter.set('all');
    this.search.set('');
  }

  time(iso: string): string {
    return [reportDate(iso.slice(0, 10)), iso.slice(11, 16)].filter(Boolean).join(' ');
  }
}

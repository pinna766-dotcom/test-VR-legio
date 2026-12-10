import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VracuManagementService } from './vracu-management.service';
import {
  NonConformityRecord,
  NonConformitySeverity,
  NonConformitySource,
  NonConformityStatus
} from './vracu-management.types';

const SOURCE_GROUP_LABELS: Record<NonConformitySource, string> = {
  FR_ALLEGATO_12: 'Sez. 5 · Fattori di Rischio (All. 12)',
  RILIEVI_SEZ_7: 'Sez. 7 · Rilievi Componenti',
  TEMPERATURE_SEZ_8_1: 'Sez. 8.1 · Temperature Terminali',
  FILTRI_TRATTAMENTI_SEZ_8_3: 'Sez. 8.3 · Filtri e Trattamento',
  CINETICA_DISINFEZIONE_SEZ_8_4: 'Sez. 8.4 · Cinetica Disinfezione',
  RAMI_MORTI_SEZ_8_5: 'Sez. 8.5 · Rami Morti / Stagnazione',
  RICIRCOLO_SEZ_8_6: 'Sez. 8.6 · Rete Ricircolo ACS',
  TMV_SEZ_8_TER: 'Sez. 8-ter · Valvole TMV e Miscelatori',
  ANALITICA_LEGIONELLA: 'Sez. 8.8 · Analitica Legionella',
  ANALITICA_PIOMBO: 'Sez. 8.8 · Analitica Piombo (Pb)',
  REQUISITI_DOCUMENTALI_SEZ_2: 'Sez. 2 · Documentazione e ReMaF',
  RISCHIO_ISTISAN_SEZ_6: 'Sez. 6 · Eventi Critici ISTISAN 22/32'
};

@Component({
  selector: 'app-non-conformities-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule],
  templateUrl: './non-conformities-register.html'
})
export class NonConformitiesRegister {
  readonly mgmt = inject(VracuManagementService);

  readonly records = input.required<NonConformityRecord[]>();
  readonly scopeMode = input<'active_survey' | 'portfolio'>('portfolio');
  readonly showHeader = input<boolean>(true);
  readonly maxHeightClass = input<string>('max-h-[640px]');

  readonly jumpToSection = output<{ sectionId: string; targetId?: string }>();

  readonly statusFilter = signal<'all' | NonConformityStatus>('all');
  readonly severityFilter = signal<'all' | NonConformitySeverity>('all');
  readonly sourceFilter = signal<'all' | NonConformitySource>('all');
  readonly localSearch = signal<string>('');

  readonly expandedNotesNcKey = signal<string | null>(null);
  readonly editingDetailsNcKey = signal<string | null>(null);
  readonly noteFormSubmitted = signal<boolean>(false);

  readonly progressNoteForm = new FormGroup({
    text: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2)] }),
    nextStatus: new FormControl<'' | NonConformityStatus>('', { nonNullable: true }),
    author: new FormControl('', { nonNullable: true })
  });

  readonly ncDetailsForm = new FormGroup({
    status: new FormControl<NonConformityStatus>('aperta', { nonNullable: true }),
    assignedTo: new FormControl('', { nonNullable: true }),
    targetDate: new FormControl('', { nonNullable: true }),
    resolutionNote: new FormControl('', { nonNullable: true }),
    actionText: new FormControl('', { nonNullable: true }),
    confirmAction: new FormControl(false, { nonNullable: true })
  });

  readonly summaryCounts = computed(() => {
    const list = this.records();
    let critiche = 0;
    let alte = 0;
    let aperte = 0;
    let inGestione = 0;
    let chiuse = 0;
    let totalProgressNotes = 0;
    for (const nc of list) {
      if (nc.severity === 'CRITICA') critiche++;
      else if (nc.severity === 'ALTA') alte++;
      if (nc.status === 'aperta') aperte++;
      else if (nc.status === 'in_gestione') inGestione++;
      else if (nc.status === 'chiusa') chiuse++;
      totalProgressNotes += nc.progressNotes.length;
    }
    return {
      totale: list.length,
      critiche,
      alte,
      aperte,
      inGestione,
      chiuse,
      totalProgressNotes
    };
  });

  readonly availableSources = computed<{ value: NonConformitySource; label: string; count: number }[]>(() => {
    const counts = new Map<NonConformitySource, number>();
    for (const nc of this.records()) {
      counts.set(nc.source, (counts.get(nc.source) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([value, count]) => ({
        value,
        label: SOURCE_GROUP_LABELS[value] || value,
        count
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'it'));
  });

  readonly filteredRecords = computed<NonConformityRecord[]>(() => {
    const st = this.statusFilter();
    const sev = this.severityFilter();
    const src = this.sourceFilter();
    const q = this.localSearch().trim().toLowerCase();

    return this.records().filter((nc) => {
      if (st !== 'all' && nc.status !== st) return false;
      if (sev !== 'all' && nc.severity !== sev) return false;
      if (src !== 'all' && nc.source !== src) return false;
      if (q) {
        const hay = `${nc.code} ${nc.title} ${nc.detail} ${nc.sourceLabel} ${nc.facilityName} ${nc.clientName} ${nc.assignedTo} ${nc.resolutionNote} ${nc.prescribedAction || nc.suggestedAction} ${nc.progressNotes.map((n) => n.text).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  toggleNotesPanel(nc: NonConformityRecord): void {
    if (this.expandedNotesNcKey() === nc.ncKey) {
      this.expandedNotesNcKey.set(null);
      return;
    }
    this.expandedNotesNcKey.set(nc.ncKey);
    this.noteFormSubmitted.set(false);
    this.progressNoteForm.reset({
      text: '',
      nextStatus: '',
      author: ''
    });
  }

  submitProgressNote(nc: NonConformityRecord): void {
    this.noteFormSubmitted.set(true);
    if (this.progressNoteForm.invalid) return;
    const raw = this.progressNoteForm.getRawValue();
    const nextStatus = raw.nextStatus ? (raw.nextStatus as NonConformityStatus) : undefined;
    const added = this.mgmt.addNonConformityProgressNote(nc, raw.text, nextStatus, raw.author);
    if (added) {
      this.noteFormSubmitted.set(false);
      this.progressNoteForm.reset({
        text: '',
        nextStatus: '',
        author: raw.author
      });
    }
  }

  removeProgressNote(nc: NonConformityRecord, noteId: string): void {
    this.mgmt.deleteNonConformityProgressNote(nc, noteId);
  }

  quickSetStatus(nc: NonConformityRecord, status: NonConformityStatus): void {
    this.mgmt.updateNonConformityOverlay(
      nc.ncKey,
      {
        status,
        assignedTo: nc.assignedTo,
        targetDate: nc.targetDate,
        resolutionNote: nc.resolutionNote
      },
      {
        title: nc.title,
        clientId: nc.clientId,
        facilityId: nc.facilityId,
        surveyId: nc.surveyId
      }
    );
  }

  startEditDetails(nc: NonConformityRecord): void {
    if (this.editingDetailsNcKey() === nc.ncKey) {
      this.editingDetailsNcKey.set(null);
      return;
    }
    this.editingDetailsNcKey.set(nc.ncKey);
    this.ncDetailsForm.reset({
      status: nc.status,
      assignedTo: nc.assignedTo,
      targetDate: nc.targetDate,
      resolutionNote: nc.resolutionNote,
      actionText: nc.prescribedAction || nc.suggestedAction,
      confirmAction: !!nc.prescribedAction
    });
  }

  saveDetails(nc: NonConformityRecord): void {
    const { actionText, confirmAction, ...details } = this.ncDetailsForm.getRawValue();
    if (confirmAction && !actionText.trim()) return;
    this.mgmt.updateNonConformityOverlay(nc.ncKey, {
      ...details,
      prescribedAction: confirmAction ? actionText.trim() || undefined : undefined
    }, {
      title: nc.title,
      clientId: nc.clientId,
      facilityId: nc.facilityId,
      surveyId: nc.surveyId
    });
    this.editingDetailsNcKey.set(null);
  }

  resetFilters(): void {
    this.statusFilter.set('all');
    this.severityFilter.set('all');
    this.sourceFilter.set('all');
    this.localSearch.set('');
  }

  getStatusLabel(status: NonConformityStatus): string {
    if (status === 'in_gestione') return 'In gestione';
    if (status === 'chiusa') return 'Chiusa';
    return 'Aperta';
  }

  formatTimestampIt(iso: string): string {
    if (!iso) return 'n.d.';
    const datePart = iso.slice(0, 10);
    const timePart = iso.length >= 16 ? iso.slice(11, 16) : '';
    const parts = datePart.split('-');
    if (parts.length === 3) {
      return timePart ? `${parts[2]}/${parts[1]}/${parts[0]} ${timePart}` : `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return iso;
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { VracuManagementService } from '../management/vracu-management.service';
import { BackupPanel } from './backup-panel';

@Component({
  selector: 'app-survey-archive-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, BackupPanel],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-brand-950 text-white px-6 py-4 flex items-center justify-between border-b border-brand-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-sky-500/20 text-sky-300 rounded-xl">
              <mat-icon class="leading-none!">folder_shared</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-extrabold tracking-tight m-0">Archivio Fascicoli &amp; Sopralluoghi</h2>
              <p class="text-xs text-sky-200/80 m-0">Gestione pratiche multi-struttura salvate in locale nel dispositivo</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Chiudi archivio"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Controls Toolbar -->
        <div class="bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="createNew()"
              class="px-3 py-1.5 bg-brand-700 hover:bg-brand-600 text-white font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add_circle</mat-icon>
              <span>Nuovo Sopralluogo</span>
            </button>

            <button
              type="button"
              (click)="openTemplates()"
              class="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-brand-700">auto_stories</mat-icon>
              <span>Da Template Rapido</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="exportArchive()"
              [disabled]="vracuService.archivedSurveys().length === 0"
              class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-medium border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              title="Esporta tutti i sopralluoghi e i dati gestionali in un unico file JSON"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-emerald-600">download</mat-icon>
              <span>Esporta Archivio</span>
            </button>

            <label
              class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-medium border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Importa archivio completo o legacy da file JSON"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-amber-600">upload_file</mat-icon>
              <span>Importa Archivio</span>
              <input type="file" accept=".json,.txt,application/json,text/plain" (change)="onImportFile($event)" class="hidden" />
            </label>

            <button
              type="button"
              (click)="clearAllArchive()"
              [disabled]="vracuService.archivedSurveys().length === 0"
              class="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold border border-rose-200 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              title="Elimina tutti i fascicoli archiviati e i dati gestionali collegati (con conferma e backup JSON facoltativo)"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-rose-700">delete_sweep</mat-icon>
              <span>Svuota Archivio</span>
            </button>
          </div>
        </div>

        <app-backup-panel />

        <!-- Multi-select Bar -->
        @if (vracuService.archivedSurveys().length > 0) {
          <div
            class="px-6 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs transition-colors"
            [class.bg-rose-50]="selectedCount() > 0"
            [class.bg-white]="selectedCount() === 0"
          >
            <label class="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                [checked]="allSelected()"
                (change)="toggleSelectAll()"
                class="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                aria-label="Seleziona tutti i fascicoli archiviati"
              />
              <span>Seleziona tutti ({{ vracuService.archivedSurveys().length }})</span>
            </label>

            @if (selectedCount() > 0) {
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-rose-900 tabular-nums">
                  {{ selectedCount() }} {{ selectedCount() === 1 ? 'fascicolo selezionato' : 'fascicoli selezionati' }}
                </span>
                <button
                  type="button"
                  (click)="clearSelection()"
                  class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-medium transition cursor-pointer"
                >
                  Deseleziona
                </button>
                <button
                  type="button"
                  (click)="deleteSelected()"
                  class="px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">delete_forever</mat-icon>
                  <span>Elimina selezionati ({{ selectedCount() }})</span>
                </button>
              </div>
            } @else {
              <span class="text-[11px] text-slate-500">
                Seleziona uno o più fascicoli per la cancellazione multipla con pulizia dei dati collegati
              </span>
            }
          </div>
        }

        <!-- Surveys List -->
        <div class="p-6 overflow-y-auto flex-1 space-y-3">
          @if (vracuService.archivedSurveys().length === 0) {
            <div class="text-center py-12 text-slate-500">
              <mat-icon class="text-4xl! w-10! h-10! text-slate-300 mb-2">folder_off</mat-icon>
              <p class="font-semibold text-sm text-slate-700 m-0">Nessun fascicolo archiviato</p>
              <p class="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                L'archivio locale è vuoto. Crea un nuovo sopralluogo, usa un template rapido oppure importa un backup JSON.
              </p>
            </div>
          } @else {
            @for (survey of vracuService.archivedSurveys(); track survey.id) {
              <div
                class="border rounded-xl p-4 transition-all hover:border-brand-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
                [class.bg-rose-50/40]="isSelected(survey.id)"
                [class.border-rose-300]="isSelected(survey.id)"
                [class.bg-brand-50/50]="!isSelected(survey.id) && isCurrentSurvey(survey.id)"
                [class.border-brand-400]="!isSelected(survey.id) && isCurrentSurvey(survey.id)"
                [class.bg-white]="!isSelected(survey.id) && !isCurrentSurvey(survey.id)"
                [class.border-slate-200]="!isSelected(survey.id) && !isCurrentSurvey(survey.id)"
              >
                <div class="flex items-start gap-3 flex-1 min-w-0">
                  <input
                    type="checkbox"
                    [checked]="isSelected(survey.id)"
                    (change)="toggleSelect(survey.id)"
                    class="mt-1 w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                    [attr.aria-label]="'Seleziona fascicolo ' + (survey.denominazione || 'Sopralluogo senza denominazione')"
                  />

                  <!-- Info Section -->
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap mb-1">
                      @if (isCurrentSurvey(survey.id)) {
                        <span class="px-2 py-0.5 text-[10px] font-bold bg-brand-700 text-white rounded-md tracking-wide uppercase">
                          In Lavorazione
                        </span>
                      }
                      <h3 class="font-bold text-slate-900 text-sm truncate m-0">
                        {{ survey.denominazione || 'Sopralluogo senza denominazione' }}
                      </h3>
                    </div>

                    <div class="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-600 tabular-nums">
                      <span class="flex items-center gap-1">
                        <mat-icon class="text-xs! w-3.5! h-3.5! text-slate-400">business</mat-icon>
                        {{ survey.committente || 'Committente non specificato' }}
                      </span>
                      <span class="flex items-center gap-1">
                        <mat-icon class="text-xs! w-3.5! h-3.5! text-slate-400">calendar_today</mat-icon>
                        {{ survey.dataSopralluogo || 'Data n.d.' }}
                      </span>
                      <span class="flex items-center gap-1">
                        <mat-icon class="text-xs! w-3.5! h-3.5! text-slate-400">badge</mat-icon>
                        {{ survey.tecnico || 'Tecnico n.d.' }}
                      </span>
                    </div>

                    <!-- Badges & Diagnostics -->
                    <div class="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-slate-100 tabular-nums">
                      <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-slate-100 text-slate-700">
                        AFS: {{ survey.riskSummary.afLevel }}
                      </span>
                      <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-slate-100 text-slate-700">
                        ACS: {{ survey.riskSummary.acLevel }}
                      </span>
                      <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-brand-50 text-brand-800 border border-brand-200">
                        {{ survey.riskSummary.istisanLevel }}
                      </span>
                      @if (survey.errorsCount > 0) {
                        <span class="text-[11px] px-2 py-0.5 rounded font-semibold bg-red-100 text-red-800 flex items-center gap-1">
                          <mat-icon class="text-[12px]! w-3! h-3!">error</mat-icon>
                          {{ survey.errorsCount }} non conf.
                        </span>
                      }
                      @if (survey.photosCount > 0) {
                        <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-emerald-50 text-emerald-800 flex items-center gap-1">
                          <mat-icon class="text-[12px]! w-3! h-3!">photo_camera</mat-icon>
                          {{ survey.photosCount }} foto
                        </span>
                      }
                    </div>
                  </div>
                </div>

                <!-- Actions -->
                <div class="flex items-center gap-2 shrink-0 self-end md:self-center">
                  @if (!isCurrentSurvey(survey.id)) {
                    <button
                      type="button"
                      (click)="vracuService.switchArchivedSurvey(survey.id)"
                      class="px-3 py-1.5 bg-brand-700 hover:bg-brand-600 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <mat-icon class="text-sm! w-4! h-4!">folder_open</mat-icon>
                      <span>Apri</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="vracuService.duplicateArchivedSurvey(survey.id)"
                    class="p-1.5 text-slate-600 hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                    title="Duplica fascicolo"
                    aria-label="Duplica fascicolo"
                  >
                    <mat-icon class="text-base!">content_copy</mat-icon>
                  </button>
                  <button
                    type="button"
                    (click)="deleteSingle(survey.id)"
                    class="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Elimina fascicolo e dati collegati"
                    [attr.aria-label]="'Elimina fascicolo ' + (survey.denominazione || 'senza denominazione')"
                  >
                    <mat-icon class="text-base!">delete_outline</mat-icon>
                  </button>
                </div>
              </div>
            }
          }
        </div>

        <!-- Footer -->
        <div class="bg-slate-50 border-t border-slate-200 px-6 py-3 flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>Totale: {{ vracuService.archivedSurveys().length }} sopralluoghi salvati in locale</span>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 bg-brand-800 hover:bg-brand-700 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>

      </div>
    </div>
  `
})
export class SurveyArchiveModal {
  readonly vracuService = inject(VracuService);
  readonly mgmt = inject(VracuManagementService);
  readonly closeModal = output<void>();

  private readonly rawSelectedIds = signal<Set<string>>(new Set());

  readonly validSelectedIds = computed<Set<string>>(() => {
    const existing = new Set(this.vracuService.archivedSurveys().map((s) => s.id));
    const next = new Set<string>();
    for (const id of this.rawSelectedIds()) {
      if (existing.has(id)) next.add(id);
    }
    return next;
  });

  readonly selectedCount = computed<number>(() => this.validSelectedIds().size);

  readonly allSelected = computed<boolean>(() => {
    const total = this.vracuService.archivedSurveys().length;
    return total > 0 && this.selectedCount() === total;
  });

  isCurrentSurvey(id: string): boolean {
    return !this.vracuService.isPristineEmptyDraft() && this.vracuService.data().surveyId === id;
  }

  isSelected(id: string): boolean {
    return this.validSelectedIds().has(id);
  }

  toggleSelect(id: string): void {
    this.rawSelectedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  toggleSelectAll(): void {
    if (this.allSelected()) {
      this.rawSelectedIds.set(new Set());
    } else {
      this.rawSelectedIds.set(new Set(this.vracuService.archivedSurveys().map((s) => s.id)));
    }
  }

  clearSelection(): void {
    this.rawSelectedIds.set(new Set());
  }

  deleteSingle(id: string): void {
    this.mgmt.requestDeleteSingleSurvey(id);
  }

  deleteSelected(): void {
    const ids = Array.from(this.validSelectedIds());
    if (ids.length === 0) return;
    this.mgmt.requestDeleteMultipleSurveys(ids);
  }

  clearAllArchive(): void {
    this.mgmt.requestClearAllArchive();
  }

  exportArchive(): void {
    this.vracuService.exportArchiveJson(this.mgmt.store());
  }

  createNew(): void {
    this.vracuService.createNewSurvey();
    this.closeModal.emit();
  }

  openTemplates(): void {
    this.closeModal.emit();
    this.vracuService.isTemplateModalOpen.set(true);
  }

  onImportFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        if (text) {
          this.mgmt.importFullArchiveJson(text);
        }
      };
      reader.readAsText(file);
      input.value = '';
    }
  }
}


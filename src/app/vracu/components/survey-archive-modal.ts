import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-survey-archive-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
              <mat-icon class="leading-none!">folder_shared</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Archivio Fascicoli & Sopralluoghi</h2>
              <p class="text-xs text-slate-300">Gestione pratiche multi-struttura salvate in locale nel dispositivo</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Chiudi archivio"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Controls Toolbar -->
        <div class="bg-slate-50 border-b border-stone-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="createNew()"
              class="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add_circle</mat-icon>
              <span>Nuovo Sopralluogo</span>
            </button>

            <button
              type="button"
              (click)="openTemplates()"
              class="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold border border-stone-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-indigo-600">auto_stories</mat-icon>
              <span>Da Template Rapido</span>
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="vracuService.exportArchiveJson()"
              class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-medium border border-stone-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Esporta tutti i sopralluoghi salvati in un unico file JSON"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-emerald-600">download</mat-icon>
              <span>Esporta Archivio</span>
            </button>

            <label
              class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-medium border border-stone-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Importa archivio da file JSON"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none! text-amber-600">upload_file</mat-icon>
              <span>Importa Archivio</span>
              <input type="file" accept=".json" (change)="onImportFile($event)" class="hidden" />
            </label>
          </div>
        </div>

        <!-- Surveys List -->
        <div class="p-6 overflow-y-auto flex-1 space-y-3">
          @if (vracuService.archivedSurveys().length === 0) {
            <div class="text-center py-12 text-stone-500">
              <mat-icon class="text-4xl! w-10! h-10! text-stone-300 mb-2">folder_off</mat-icon>
              <p class="font-medium text-sm text-slate-700">Nessun fascicolo archiviato</p>
              <p class="text-xs text-stone-500 max-w-sm mx-auto mt-1">I tuoi sopralluoghi vengono automaticamente salvati in questo archivio ad ogni modifica.</p>
            </div>
          } @else {
            @for (survey of vracuService.archivedSurveys(); track survey.id) {
              <div
                class="border rounded-xl p-4 transition-all hover:border-blue-300 flex flex-col md:flex-row md:items-center justify-between gap-4"
                [class.bg-blue-50/40]="isCurrentSurvey(survey.id)"
                [class.border-blue-400]="isCurrentSurvey(survey.id)"
                [class.bg-white]="!isCurrentSurvey(survey.id)"
                [class.border-stone-200]="!isCurrentSurvey(survey.id)"
              >
                <!-- Info Section -->
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap mb-1">
                    @if (isCurrentSurvey(survey.id)) {
                      <span class="px-2 py-0.5 text-[10px] font-bold bg-blue-600 text-white rounded-full tracking-wide uppercase">
                        In Lavorazione
                      </span>
                    }
                    <h3 class="font-bold text-slate-900 text-sm truncate">
                      {{ survey.denominazione || 'Sopralluogo senza denominazione' }}
                    </h3>
                  </div>

                  <div class="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-stone-600">
                    <span class="flex items-center gap-1">
                      <mat-icon class="text-xs! w-3.5! h-3.5! text-stone-400">business</mat-icon>
                      {{ survey.committente || 'Committente non specificato' }}
                    </span>
                    <span class="flex items-center gap-1">
                      <mat-icon class="text-xs! w-3.5! h-3.5! text-stone-400">calendar_today</mat-icon>
                      {{ survey.dataSopralluogo || 'Data n.d.' }}
                    </span>
                    <span class="flex items-center gap-1">
                      <mat-icon class="text-xs! w-3.5! h-3.5! text-stone-400">badge</mat-icon>
                      {{ survey.tecnico || 'Tecnico n.d.' }}
                    </span>
                  </div>

                  <!-- Badges & Diagnostics -->
                  <div class="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-stone-100">
                    <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-stone-100 text-stone-700">
                      AFS: {{ survey.riskSummary.afLevel }}
                    </span>
                    <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-stone-100 text-stone-700">
                      ACS: {{ survey.riskSummary.acLevel }}
                    </span>
                    <span class="text-[11px] px-2 py-0.5 rounded font-medium bg-indigo-50 text-indigo-700">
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

                <!-- Actions -->
                <div class="flex items-center gap-2 shrink-0">
                  @if (!isCurrentSurvey(survey.id)) {
                    <button
                      type="button"
                      (click)="vracuService.switchArchivedSurvey(survey.id)"
                      class="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <mat-icon class="text-sm! w-4! h-4!">folder_open</mat-icon>
                      <span>Apri</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="vracuService.duplicateArchivedSurvey(survey.id)"
                    class="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                    title="Duplica fascicolo"
                  >
                    <mat-icon class="text-base!">content_copy</mat-icon>
                  </button>
                  <button
                    type="button"
                    (click)="vracuService.deleteArchivedSurvey(survey.id)"
                    class="p-1.5 text-stone-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    title="Elimina fascicolo"
                  >
                    <mat-icon class="text-base!">delete</mat-icon>
                  </button>
                </div>
              </div>
            }
          }
        </div>

        <!-- Footer -->
        <div class="bg-slate-50 border-t border-stone-200 px-6 py-3 flex items-center justify-between text-xs text-stone-500">
          <span>Totale: {{ vracuService.archivedSurveys().length }} sopralluoghi salvati in locale</span>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-lg transition-colors cursor-pointer"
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
  readonly closeModal = output<void>();

  isCurrentSurvey(id: string): boolean {
    return this.vracuService.data().surveyId === id;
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
          this.vracuService.importArchiveJson(text);
        }
      };
      reader.readAsText(file);
    }
  }
}

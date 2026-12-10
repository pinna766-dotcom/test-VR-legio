import { CONGRUENCE_TITLE, includesReportSection, numberedWordOutline, type ReportSectionId, wordSubId } from '../vracu-report-sections';
import { CongruenceReportPreview } from './congruence-report-preview';
import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { buildWordReportModel, WordReportModel } from '../vracu.word-model';
import {
  countReportTextOverrides,
  hasReportTextOverride
} from '../vracu.report-text';
import { EditableReportText } from './editable-report-text';

@Component({
  selector: 'app-word-preview-modal',
  imports: [MatIconModule, EditableReportText, CongruenceReportPreview],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vracu-print-preview fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm print:static print:bg-white print:p-0">
      <!-- Top Action Bar (hidden when printing) -->
      <header class="shrink-0 bg-brand-950 border-b border-brand-800 text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
            <mat-icon>description</mat-icon>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-[11px] uppercase tracking-wider font-semibold text-sky-300">
                Anteprima Relazione Word (.docx)
              </span>
              <span class="text-[11px] text-sky-200/75 hidden sm:inline tabular-nums">
                Modello 11 Capitoli · A4
              </span>
            </div>
            <h2 class="text-sm sm:text-base font-extrabold text-white tracking-tight truncate max-w-md">
              {{ vracuService.data().general.denominazione || 'Valutazione e gestione del rischio Legionella' }}
            </h2>
          </div>
        </div>

        <!-- Controls & Export Actions -->
        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" class="px-3 py-1.5 rounded-lg border border-brand-700 bg-brand-900 text-white text-xs font-semibold cursor-pointer"
                  (click)="vracuService.isReportSectionsOpen.set(true)">Sezioni del report</button>
          <!-- Zoom Controls -->
          <div class="hidden md:flex items-center bg-brand-900 rounded-lg p-0.5 border border-brand-700 text-xs">
            <button
              type="button"
              (click)="decreaseZoom()"
              [disabled]="zoomLevel() <= 0.75"
              class="px-2 py-1 text-sky-100 hover:text-white disabled:opacity-40 cursor-pointer"
              title="Riduci zoom"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">remove</mat-icon>
            </button>
            <span class="px-2 text-sky-100 font-semibold tabular-nums">{{ zoomPercent() }}%</span>
            <button
              type="button"
              (click)="increaseZoom()"
              [disabled]="zoomLevel() >= 1.25"
              class="px-2 py-1 text-sky-100 hover:text-white disabled:opacity-40 cursor-pointer"
              title="Aumenta zoom"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon>
            </button>
            <button
              type="button"
              (click)="resetZoom()"
              class="px-2 py-1 text-sky-200/80 hover:text-white border-l border-brand-700 cursor-pointer tabular-nums"
              title="Reimposta 100%"
            >
              100%
            </button>
          </div>

          <!-- Modifica testo toggle -->
          <button
            type="button"
            (click)="toggleEditMode()"
            [class]="editMode()
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-sm transition cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-sky-100 text-xs font-medium transition cursor-pointer'"
            title="Apri tutti i campi di testo in modifica simultanea (oppure clicca direttamente su qualsiasi paragrafo per modificarlo in-place)"
          >
            <mat-icon class="text-base! w-4! h-4!">{{ editMode() ? 'check_circle' : 'edit_note' }}</mat-icon>
            <span>{{ editMode() ? 'Fine modifica' : 'Modifica tutto' }}</span>
          </button>

          @if (customOverrideCount() > 0) {
            <span class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[11px] font-semibold tabular-nums">
              <span>{{ customOverrideCount() }} {{ customOverrideCount() === 1 ? 'modificato' : 'modificati' }}</span>
            </span>
            <button
              type="button"
              (click)="resetAllWordTexts()"
              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-amber-200 hover:text-white text-xs font-medium transition cursor-pointer"
              title="Ripristina tutti i testi narrativi della relazione ai valori generati dal sopralluogo"
            >
              <mat-icon class="text-base! w-4! h-4!">restart_alt</mat-icon>
              <span class="hidden sm:inline">Ripristina testi</span>
            </button>
          }

          <!-- Stampa / PDF Browser -->
          <button
            type="button"
            (click)="printDocument()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-sky-100 text-xs font-medium transition cursor-pointer"
            title="Stampa anteprima o salva come PDF dal browser"
          >
            <mat-icon class="text-base! w-4! h-4!">print</mat-icon>
            <span class="hidden sm:inline">Stampa</span>
          </button>

          <!-- Scarica Word (.docx) -->
          <button
            type="button"
            (click)="vracuService.exportWordDocx()"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            title="Scarica il documento Word (.docx) completo"
          >
            <mat-icon class="text-base! w-4! h-4!">download</mat-icon>
            <span>Scarica Word (.docx)</span>
          </button>

          <!-- Chiudi -->
          <button
            type="button"
            (click)="closeModal.emit()"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sky-200 hover:text-white hover:bg-brand-800 transition cursor-pointer text-xs font-medium"
            title="Chiudi anteprima"
          >
            <mat-icon class="text-lg! w-5! h-5!">close</mat-icon>
            <span class="hidden sm:inline">Chiudi</span>
          </button>
        </div>
      </header>

      @if (vracuService.hasDeliveryBlockers()) {
        <div class="shrink-0 bg-rose-900 border-b border-rose-700 text-white px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
          <div class="flex items-center gap-2 min-w-0">
            <mat-icon class="text-base! w-4! h-4! text-rose-300 shrink-0">gpp_bad</mat-icon>
            <span class="font-semibold truncate">
              Consegna bloccata: {{ vracuService.deliveryBlockers().length }} {{ vracuService.deliveryBlockers().length === 1 ? 'controllo incrociato bloccante' : 'controlli incrociati bloccanti' }} da risolvere prima del download Word (.docx).
            </span>
          </div>
          <button
            type="button"
            (click)="vracuService.openDeliveryBlockModal('Word (.docx)')"
            class="px-3 py-1 rounded-lg bg-white text-rose-900 hover:bg-rose-50 font-extrabold text-[11px] transition cursor-pointer shrink-0"
          >
            Vedi blocchi e risolvi
          </button>
        </div>
      }

      <!-- Chapter Quick-Navigation Strip (hidden on print) -->
      <nav class="shrink-0 bg-brand-900/95 border-b border-brand-800 px-4 py-2 flex items-center gap-1.5 overflow-x-auto print:hidden">
        <span class="text-[11px] font-semibold text-sky-200/80 uppercase tracking-wider mr-1 shrink-0">Capitoli:</span>
        @for (nav of chapterLinks(); track nav.id) {
          <button
            type="button"
            (click)="scrollToChapter(nav.id)"
            [class]="activeChapter() === nav.id
              ? 'px-2.5 py-1 rounded-md text-xs font-semibold bg-sky-500 text-white shrink-0 cursor-pointer transition'
              : 'px-2.5 py-1 rounded-md text-xs font-medium text-sky-100/80 hover:text-white hover:bg-brand-800 shrink-0 cursor-pointer transition'"
          >
            {{ nav.label }}
          </button>
        }
      </nav>

      @if (editMode()) {
        <div class="shrink-0 bg-sky-50 border-b border-sky-200 px-4 sm:px-6 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 text-xs text-brand-900 print:hidden">
          <div class="flex items-center gap-2 min-w-0">
            <mat-icon class="text-base! w-4! h-4! text-brand-700 shrink-0">edit_document</mat-icon>
            <span class="truncate">
              <strong>Modifica completa attiva:</strong> tutti i blocchi testuali sono aperti in text-area (salvataggio automatico in Word e stampa). Tabelle e calcoli normativi restano protetti.
            </span>
          </div>
          <button
            type="button"
            (click)="toggleEditMode()"
            class="px-2.5 py-1 rounded-md bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs transition cursor-pointer shrink-0"
          >
            Fine modifica
          </button>
        </div>
      } @else {
        <div class="shrink-0 bg-slate-900/90 border-b border-brand-800/80 px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-[11px] text-sky-200/85 print:hidden">
          <span class="inline-flex items-center gap-1.5 truncate">
            <mat-icon class="text-[14px]! w-3.5! h-3.5! text-sky-400 shrink-0">touch_app</mat-icon>
            <span class="truncate">Editing in-place attivo: clicca su qualsiasi sezione testuale del documento per modificarla rapidamente prima dell'esportazione.</span>
          </span>
        </div>
      }

      <!-- Scrollable A4 Document Canvas -->
      <div class="vracu-print-container flex-1 overflow-y-auto p-4 sm:p-8 flex items-start justify-center bg-slate-900/60 print:p-0 print:overflow-visible print:bg-white">
        @let m = model();
        <article
          class="bg-white text-slate-800 w-full max-w-[210mm] h-fit shadow-xl rounded-sm p-6 sm:p-12 print:shadow-none print:p-6 print:max-w-none print:w-full transition-transform origin-top space-y-8"
          [style.transform]="'scale(' + zoomLevel() + ')'"
        >
          <!-- Running Header Simulation -->
          <div class="flex items-center justify-between text-[11px] text-brand-700 font-semibold border-b border-slate-200 pb-2">
            <span>VRACU · DOCUMENTO TECNICO</span>
            <span>RELAZIONE TECNICA LEGIONELLA — {{ vracuService.data().general.denominazione || 'Struttura in esame' }}</span>
          </div>

          <!-- COPERTINA -->
          <section id="doc-cover" class="space-y-5">
            <div class="space-y-2">
              <app-editable-report-text
                label="Intestazione copertina"
                [value]="m.cover.eyebrow"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cover.eyebrow')"
                [multiline]="false"
                textClass="text-xs font-bold tracking-widest uppercase text-brand-700"
                inputClass="text-xs font-bold tracking-widest uppercase text-brand-700"
                (valueChange)="updateWordText('cover.eyebrow', $event)"
                (resetValue)="resetWordText('cover.eyebrow')"
              />
              <div class="border-b-2 border-brand-700 pb-3">
                <app-editable-report-text
                  label="Titolo relazione"
                  [value]="m.cover.title"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('cover.title')"
                  [multiline]="false"
                  textClass="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight"
                  inputClass="text-xl sm:text-2xl font-bold text-slate-950"
                  (valueChange)="updateWordText('cover.title', $event)"
                  (resetValue)="resetWordText('cover.title')"
                />
              </div>
              <app-editable-report-text
                label="Sottotitolo relazione"
                [value]="m.cover.subtitle"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cover.subtitle')"
                [multiline]="false"
                textClass="text-lg font-medium text-slate-500"
                inputClass="text-base font-medium text-slate-700"
                (valueChange)="updateWordText('cover.subtitle', $event)"
                (resetValue)="resetWordText('cover.subtitle')"
              />
              <app-editable-report-text
                label="Descrizione sintetica copertina"
                [value]="m.cover.tagline"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cover.tagline')"
                [multiline]="false"
                textClass="text-sm italic text-brand-700"
                inputClass="text-xs italic text-brand-800"
                (valueChange)="updateWordText('cover.tagline', $event)"
                (resetValue)="resetWordText('cover.tagline')"
              />
            </div>

            <!-- Cover Metadata Table -->
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-3 py-2 font-semibold w-[36%] border-r border-brand-800">Dato Identificativo</th>
                    <th class="px-3 py-2 font-semibold">Valore Rilevato</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of m.metadataRows; track row.label; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-3 py-2 font-semibold text-slate-900 border-r border-slate-200">{{ row.label }}</td>
                      <td class="px-3 py-2 text-slate-700">{{ row.value }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- Callout Natura del documento -->
            <div class="p-3.5 bg-brand-50 border border-brand-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-700">Natura del documento:</strong>
              <app-editable-report-text
                label="Natura del documento"
                [value]="m.cover.naturaDocumento"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cover.naturaDocumento')"
                textClass="text-xs leading-relaxed text-slate-800"
                (valueChange)="updateWordText('cover.naturaDocumento', $event)"
                (resetValue)="resetWordText('cover.naturaDocumento')"
              />
            </div>
          </section>

          @if (indexEntries().length > 0) {
          <hr class="border-dashed border-slate-300 print:break-before-page" />
          <!-- INDICE -->
          <section id="doc-indice" class="space-y-4">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">Indice</h2>
            <div class="grid grid-cols-1 gap-1.5 text-xs">
              @for (item of indexEntries(); track item.id) {
                <span class="hidden print:block">{{ item.title }}</span>
                <button
                  type="button"
                  (click)="scrollToChapter(item.id)"
                  class="print:hidden text-left px-2.5 py-1.5 rounded hover:bg-slate-100 text-slate-800 font-medium flex items-center justify-between transition cursor-pointer"
                >
                  <span>{{ item.title }}</span>
                  <mat-icon class="text-sm! w-4! h-4! text-slate-400 print:hidden">arrow_forward</mat-icon>
                </button>
                @for (sub of item.children; track sub.id) {
                  <span class="pl-5 text-slate-600">{{ sub.label }}</span>
                }
              }
            </div>
            <div class="p-3.5 bg-brand-50 border border-brand-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-700">Nota metodologica:</strong>
              <app-editable-report-text
                label="Nota metodologica"
                [value]="m.indice.notaMetodologica"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('indice.notaMetodologica')"
                textClass="text-xs leading-relaxed text-slate-800"
                (valueChange)="updateWordText('indice.notaMetodologica', $event)"
                (resetValue)="resetWordText('indice.notaMetodologica')"
              />
            </div>
          </section>
          }

          @if (included('word-1')) {
          <hr class="border-dashed border-slate-300 print:break-before-page" />
          <!-- CAPITOLO 1 -->
          <section id="doc-cap-1" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-1') }}</h2>

            @if (included('word-sub-1.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-1.1') }}</h3>
              <app-editable-report-text
                label="Premessa"
                [value]="m.cap1.premessa"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap1.premessa')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap1.premessa', $event)"
                (resetValue)="resetWordText('cap1.premessa')"
              />
            </div>
            }
            @if (included('word-sub-1.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-1.2') }}</h3>
              <app-editable-report-text
                label="Scopo della valutazione"
                [value]="m.cap1.scopo"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap1.scopo')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap1.scopo', $event)"
                (resetValue)="resetWordText('cap1.scopo')"
              />
            </div>
            }
            @if (included('word-sub-1.3')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-1.3') }}</h3>
              <app-editable-report-text
                label="Campo di applicazione"
                [value]="m.cap1.campoApplicazione"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap1.campoApplicazione')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap1.campoApplicazione', $event)"
                (resetValue)="resetWordText('cap1.campoApplicazione')"
              />
            </div>
            }
            @if (included('word-sub-1.4')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-1.4') }}</h3>
              <app-editable-report-text
                label="Obiettivi"
                [value]="m.cap1.obiettivi"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap1.obiettivi')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap1.obiettivi', $event)"
                (resetValue)="resetWordText('cap1.obiettivi')"
              />
            </div>
            }
            @if (included('word-sub-1.5')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-1.5') }}</h3>
              <app-editable-report-text
                label="Destinatari e responsabilità"
                [value]="m.cap1.destinatariResponsabilita"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap1.destinatariResponsabilita')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap1.destinatariResponsabilita', $event)"
                (resetValue)="resetWordText('cap1.destinatariResponsabilita')"
              />
            </div>
            }
            <div class="p-3.5 bg-brand-50 border border-brand-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-700">Distinzione dal DVR:</strong>
              <app-editable-report-text
                label="Distinzione dal DVR"
                [value]="m.cap1.distinzioneDvr"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap1.distinzioneDvr')"
                textClass="text-xs leading-relaxed text-slate-800"
                (valueChange)="updateWordText('cap1.distinzioneDvr', $event)"
                (resetValue)="resetWordText('cap1.distinzioneDvr')"
              />
            </div>
          </section>
          }

          @if (included('word-2')) {
          <!-- CAPITOLO 2 -->
          <section id="doc-cap-2" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-2') }}</h2>
            <app-editable-report-text
              label="Introduzione del capitolo"
              [value]="m.cap2.intro"
              [editMode]="editMode()"
              [isCustomized]="isOverridden('cap2.intro')"
              textClass="text-xs leading-relaxed text-slate-700"
              (valueChange)="updateWordText('cap2.intro', $event)"
              (resetValue)="resetWordText('cap2.intro')"
            />

            @if (included('word-sub-2.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-2.1') }}</h3>
              <app-editable-report-text
                label="Riferimenti normativi nazionali"
                [value]="m.cap2.riferimentiNazionali"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap2.riferimentiNazionali')"
                [displayAsBullets]="true"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap2.riferimentiNazionali', $event)"
                (resetValue)="resetWordText('cap2.riferimentiNazionali')"
              />
            </div>
            }
            @if (included('word-sub-2.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-2.2') }}</h3>
              <app-editable-report-text
                label="Linee guida e documenti tecnici"
                [value]="m.cap2.lineeGuidaTecniche"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap2.lineeGuidaTecniche')"
                [displayAsBullets]="true"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap2.lineeGuidaTecniche', $event)"
                (resetValue)="resetWordText('cap2.lineeGuidaTecniche')"
              />
            </div>
            }
            @if (included('word-sub-2.3')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-2.3') }}</h3>
              <app-editable-report-text
                label="Norme tecniche applicabili"
                [value]="m.cap2.normeTecnicheApplicabili"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap2.normeTecnicheApplicabili')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap2.normeTecnicheApplicabili', $event)"
                (resetValue)="resetWordText('cap2.normeTecnicheApplicabili')"
              />
            </div>
            }
            @if (included('word-sub-2.4')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-2.4') }}</h3>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Documento / fonte</th>
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Data o revisione</th>
                    <th class="px-3 py-2 font-semibold">Esito / riferimento</th>
                  </tr>
                </thead>
                <tbody>
                  @for (docRow of m.cap2.documentazioneEsaminata; track docRow.documento; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-3 py-2 font-medium text-slate-900 border-r border-slate-200">{{ docRow.documento }}</td>
                      <td class="px-3 py-2 text-slate-700 border-r border-slate-200">{{ docRow.dataRevisione }}</td>
                      <td class="px-3 py-2 text-slate-700">{{ docRow.esitoRiferimento }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
            <div class="p-3.5 bg-brand-50 border border-brand-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-700">Applicabilità:</strong>
              <app-editable-report-text
                label="Applicabilità normativa"
                [value]="m.cap2.applicabilita"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap2.applicabilita')"
                textClass="text-xs leading-relaxed text-slate-800"
                (valueChange)="updateWordText('cap2.applicabilita', $event)"
                (resetValue)="resetWordText('cap2.applicabilita')"
              />
            </div>
          </section>
          }

          @if (included('word-3')) {
          <!-- CAPITOLO 3 -->
          <section id="doc-cap-3" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-3') }}</h2>

            @if (included('word-sub-3.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-3.1') }}</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-3 py-2 font-semibold w-[36%] border-r border-brand-800">Dato</th>
                    <th class="px-3 py-2 font-semibold">Informazione</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of m.cap3.datiIdentificativi; track row.label; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-3 py-2 font-semibold text-slate-900 border-r border-slate-200">{{ row.label }}</td>
                      <td class="px-3 py-2 text-slate-700">{{ row.value }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
            @if (included('word-sub-3.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-3.2') }}</h3>
              <app-editable-report-text
                label="Attività ed edificio"
                [value]="m.cap3.attivitaEdificio"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap3.attivitaEdificio')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap3.attivitaEdificio', $event)"
                (resetValue)="resetWordText('cap3.attivitaEdificio')"
              />
            </div>
            }
            @if (included('word-sub-3.4')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-3.4') }}</h3>
              <app-editable-report-text
                label="Utenti e vulnerabilità"
                [value]="m.cap3.utentiVulnerabilita"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap3.utentiVulnerabilita')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap3.utentiVulnerabilita', $event)"
                (resetValue)="resetWordText('cap3.utentiVulnerabilita')"
              />
            </div>
            }
            @if (included('word-sub-3.5')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-3.5') }}</h3>
              <app-editable-report-text
                label="Modalità e periodo di utilizzo"
                [value]="m.cap3.modalitaUtilizzo"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap3.modalitaUtilizzo')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap3.modalitaUtilizzo', $event)"
                (resetValue)="resetWordText('cap3.modalitaUtilizzo')"
              />
            </div>
            }
            @if (included('word-sub-3.6')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-3.6') }}</h3>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Funzione / ruolo</th>
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Responsabile</th>
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Compito / delega</th>
                    <th class="px-3 py-2 font-semibold">Recapito o riferimento</th>
                  </tr>
                </thead>
                <tbody>
                  @for (role of m.cap3.organizzazioneResponsabilita; track role.funzione; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-3 py-2 font-medium text-slate-900 border-r border-slate-200">{{ role.funzione }}</td>
                      <td class="px-3 py-2 text-slate-700 border-r border-slate-200">{{ role.responsabile }}</td>
                      <td class="px-3 py-2 text-slate-700 border-r border-slate-200">{{ role.compito }}</td>
                      <td class="px-3 py-2 text-slate-700">{{ role.recapito }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
          </section>
          }

          @if (included('word-4')) {
          <!-- CAPITOLO 4 -->
          <section id="doc-cap-4" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-4') }}</h2>
            <app-editable-report-text
              label="Introduzione del capitolo"
              [value]="m.cap4.intro"
              [editMode]="editMode()"
              [isCustomized]="isOverridden('cap4.intro')"
              textClass="text-xs leading-relaxed text-slate-700"
              (valueChange)="updateWordText('cap4.intro', $event)"
              (resetValue)="resetWordText('cap4.intro')"
            />
            <div class="p-3.5 bg-brand-50 border border-brand-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-700">Regola per sistemi assenti:</strong>
              <app-editable-report-text
                label="Regola per sistemi assenti"
                [value]="m.cap4.regolaSistemiAssentiNote"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap4.regolaSistemiAssentiNote')"
                textClass="text-xs leading-relaxed text-slate-800"
                (valueChange)="updateWordText('cap4.regolaSistemiAssentiNote', $event)"
                (resetValue)="resetWordText('cap4.regolaSistemiAssentiNote')"
              />
            </div>

            <div class="space-y-3">
              @for (sys of m.cap4.sistemi; track sys.code) {
              @if (included(wordSubId(sys.code))) {
                <div class="p-3 rounded border border-slate-200 bg-slate-50/50 space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="text-sm font-bold text-brand-700">{{ title(wordSubId(sys.code)) }}</h3>
                    <span [class]="sys.status === 'presente'
                      ? 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800'
                      : sys.status === 'assente'
                      ? 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200 text-slate-700'
                      : 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800'">
                      {{ sys.status === 'presente' ? 'Presente' : sys.status === 'assente' ? 'Non applicabile' : 'Da verificare' }}
                    </span>
                  </div>
                  <app-editable-report-text
                    [label]="title(wordSubId(sys.code)) + ' — Inquadramento'"
                    [value]="sys.intro"
                    [editMode]="editMode()"
                    [isCustomized]="isOverridden('cap4.sysIntro.' + sys.code)"
                    [multiline]="false"
                    textClass="text-[11px] italic text-slate-500"
                    inputClass="text-[11px] italic text-slate-700"
                    (valueChange)="updateWordText('cap4.sysIntro.' + sys.code, $event)"
                    (resetValue)="resetWordText('cap4.sysIntro.' + sys.code)"
                  />
                  <app-editable-report-text
                    [label]="title(wordSubId(sys.code))"
                    [value]="sys.content"
                    [displayAsBullets]="true"
                    [editMode]="editMode()"
                    [isCustomized]="isOverridden('cap4.sys.' + sys.code)"
                    textClass="text-xs leading-relaxed text-slate-700"
                    (valueChange)="updateWordText('cap4.sys.' + sys.code, $event)"
                    (resetValue)="resetWordText('cap4.sys.' + sys.code)"
                  />
                </div>
              }
              }
            </div>
          </section>
          }

          @if (included('word-5')) {
          <!-- CAPITOLO 5 -->
          <section id="doc-cap-5" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-5') }}</h2>

            @if (included('word-sub-5.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-5.1') }}</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-3 py-2 font-semibold w-[32%] border-r border-brand-800">Aspetto</th>
                    <th class="px-3 py-2 font-semibold">Dato</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of m.cap5.dataModalita; track row.label; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-3 py-2 font-semibold text-slate-900 border-r border-slate-200">{{ row.label }}</td>
                      <td class="px-3 py-2 text-slate-700">{{ row.value }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
            @if (included('word-sub-5.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-5.2') }}</h3>
              <app-editable-report-text
                label="Documentazione acquisita"
                [value]="m.cap5.documentazioneAcquisita"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap5.documentazioneAcquisita')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap5.documentazioneAcquisita', $event)"
                (resetValue)="resetWordText('cap5.documentazioneAcquisita')"
              />
            </div>
            }
            @if (included('word-sub-5.3')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-5.3') }}</h3>
              <app-editable-report-text
                label="Verifiche visive e impiantistiche"
                [value]="m.cap5.verificheVisiveImpiantistiche"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap5.verificheVisiveImpiantistiche')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap5.verificheVisiveImpiantistiche', $event)"
                (resetValue)="resetWordText('cap5.verificheVisiveImpiantistiche')"
              />
            </div>
            }
            @if (included('word-sub-5.4')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-5.4') }}</h3>

            @if (m.cap5.rilieviStrumentali.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse tabular-nums">
                  <thead>
                    <tr class="bg-brand-900 text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">ID punto</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Sistema / ubicazione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Parametro</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Valore e unità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Data / ora</th>
                      <th class="px-2.5 py-2 font-semibold">Strumento / note</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of m.cap5.rilieviStrumentali; track $index; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-200">{{ r.idPunto }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ r.sistemaUbicazione }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ r.parametro }}</td>
                        <td class="px-2.5 py-1.5 text-slate-900 font-medium border-r border-slate-200">{{ r.valoreUnita }}</td>
                        <td class="px-2.5 py-1.5 text-slate-600 border-r border-slate-200">{{ r.dataOra }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700">{{ r.strumentoNote }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <app-editable-report-text
                label="Nota assenza rilievi strumentali"
                [value]="m.cap5.rilieviStrumentaliVuoto"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap5.rilieviStrumentaliVuoto')"
                textClass="text-xs text-slate-600 italic"
                (valueChange)="updateWordText('cap5.rilieviStrumentaliVuoto', $event)"
                (resetValue)="resetWordText('cap5.rilieviStrumentaliVuoto')"
              />
            }
            </div>
            }
            @if (included('word-sub-5.5')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-5.5') }}</h3>
              <app-editable-report-text
                label="Condizioni di esercizio"
                [value]="m.cap5.condizioniEsercizio"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap5.condizioniEsercizio')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap5.condizioniEsercizio', $event)"
                (resetValue)="resetWordText('cap5.condizioniEsercizio')"
              />
            </div>
            }
            @if (included('word-sub-5.6')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-5.6') }}</h3>
              <app-editable-report-text
                label="Evidenze fotografiche"
                [value]="m.cap5.evidenzeFotografiche"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap5.evidenzeFotografiche')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap5.evidenzeFotografiche', $event)"
                (resetValue)="resetWordText('cap5.evidenzeFotografiche')"
              />
            </div>
            }
            @if (included('word-sub-5.7')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-5.7') }}</h3>

            @if (m.cap5.criticitaRiscontrate.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="bg-brand-900 text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">ID</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Evidenza / criticità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Fonte</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Possibile rilevanza</th>
                      <th class="px-2.5 py-2 font-semibold">Approfondimento richiesto</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of m.cap5.criticitaRiscontrate; track $index; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 tabular-nums font-semibold text-slate-900 border-r border-slate-200">{{ c.id }}</td>
                        <td class="px-2.5 py-1.5 text-slate-800 border-r border-slate-200">{{ c.evidenza }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ c.fonte }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ c.rilevanza }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700">{{ c.approfondimento }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <app-editable-report-text
                label="Nota assenza criticità"
                [value]="m.cap5.criticitaVuoto"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap5.criticitaVuoto')"
                textClass="text-xs text-slate-600 italic"
                (valueChange)="updateWordText('cap5.criticitaVuoto', $event)"
                (resetValue)="resetWordText('cap5.criticitaVuoto')"
              />
            }
            </div>
            }
          </section>
          }

          @if (included('word-6')) {
          <!-- CAPITOLO 6 -->
          <section id="doc-cap-6" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-6') }}</h2>

            @if (included('word-sub-6.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-6.1') }}</h3>
              <app-editable-report-text
                label="Inquadramento del pericolo"
                [value]="m.cap6.inquadramentoPericolo"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.inquadramentoPericolo')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap6.inquadramentoPericolo', $event)"
                (resetValue)="resetWordText('cap6.inquadramentoPericolo')"
              />
            </div>
            }
            @if (included('word-sub-6.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-6.2') }}</h3>
              <app-editable-report-text
                label="Sistemi e punti potenzialmente a rischio"
                [value]="m.cap6.sistemiPuntiRischio"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.sistemiPuntiRischio')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap6.sistemiPuntiRischio', $event)"
                (resetValue)="resetWordText('cap6.sistemiPuntiRischio')"
              />
            </div>
            }
            @if (included('word-sub-6.3')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-6.3') }}</h3>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-[11px] border-collapse tabular-nums">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-2 py-2 font-semibold border-r border-brand-800">Impianto</th>
                    <th class="px-2 py-2 font-semibold border-r border-brand-800 text-center">SI</th>
                    <th class="px-2 py-2 font-semibold border-r border-brand-800 text-center">NO (+1)</th>
                    <th class="px-2 py-2 font-semibold border-r border-brand-800 text-center">N.A.</th>
                    <th class="px-2 py-2 font-semibold border-r border-brand-800 text-center">Non verif.</th>
                    <th class="px-2 py-2 font-semibold border-r border-brand-800 text-center">Compl.</th>
                    <th class="px-2 py-2 font-semibold border-r border-brand-800">Codici NO</th>
                    <th class="px-2 py-2 font-semibold">Livello / Stato</th>
                  </tr>
                </thead>
                <tbody>
                  @for (f of m.cap6.fattoriRischioAllegato12; track f.impianto; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-2 py-1.5 font-medium text-slate-900 border-r border-slate-200">{{ f.impianto }}</td>
                      <td class="px-2 py-1.5 text-center text-emerald-700 font-semibold border-r border-slate-200">{{ f.si }}</td>
                      <td class="px-2 py-1.5 text-center text-red-700 font-semibold border-r border-slate-200">{{ f.no }}</td>
                      <td class="px-2 py-1.5 text-center text-slate-500 border-r border-slate-200">{{ f.na }}</td>
                      <td class="px-2 py-1.5 text-center font-semibold border-r border-slate-200" [class]="f.nonVerificato > 0 ? 'text-amber-800 bg-amber-50/70' : 'text-slate-500'">{{ f.nonVerificato }}</td>
                      <td class="px-2 py-1.5 text-center tabular-nums text-slate-700 border-r border-slate-200">{{ f.completamentoPercentuale }}%</td>
                      <td class="px-2 py-1.5 tabular-nums text-slate-700 border-r border-slate-200">{{ f.codiciNo }}</td>
                      <td class="px-2 py-1.5">
                        <div class="font-semibold" [class]="f.livelloDefinitivoImpossibile ? 'text-slate-800' : 'text-slate-900'">{{ f.esito }}</div>
                        @if (f.livelloDefinitivoImpossibile) {
                          <div class="text-[10px] text-amber-800 mt-0.5">
                            @if (f.livelloProvvisorio) {
                              <span>Provvisorio: {{ f.livelloProvvisorio }} · </span>
                            }
                            <span>{{ f.motivoImpossibilita }}</span>
                          </div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
            @if (included('word-sub-6.4')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-6.4') }}</h3>
              <app-editable-report-text
                label="Misure preventive esistenti"
                [value]="m.cap6.misurePreventiveEsistenti"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.misurePreventiveEsistenti')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap6.misurePreventiveEsistenti', $event)"
                (resetValue)="resetWordText('cap6.misurePreventiveEsistenti')"
              />
            </div>
            }
            @let includeMethod = included('word-sub-6.5');
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1" [class.print:hidden]="!includeMethod">
              <h3 class="text-sm font-bold text-brand-700">
                {{ title('word-sub-6.5') || 'Metodo e risultato della valutazione' }}
              </h3>
              <label class="inline-flex items-center gap-2 cursor-pointer text-xs text-slate-700 print:hidden">
                <input type="checkbox" [checked]="includeMethod"
                       aria-label="Includi Metodo e risultato della valutazione nella relazione Word"
                       (change)="vracuService.setReportSectionIncluded('word-sub-6.5', $any($event.target).checked)" />
                <span>Includi nella relazione Word</span>
              </label>
            </div>
            @if (!includeMethod) {
              <p class="text-xs text-slate-600 print:hidden">Escluso dalla relazione. Il testo e i risultati restano nel fascicolo.</p>
            }
            @if (includeMethod || editMode()) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700" [class.print:hidden]="!includeMethod">
              <app-editable-report-text
                label="Metodo e risultato della valutazione"
                [value]="m.cap6.metodoRisultatoIntro"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.metodoRisultatoIntro')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap6.metodoRisultatoIntro', $event)"
                (resetValue)="resetWordText('cap6.metodoRisultatoIntro')"
              />

            <!-- Summary ISTISAN Box -->
            <div class="p-3.5 rounded border border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
              <div class="space-y-1 flex-1 min-w-0">
                <div class="font-bold text-slate-900">Sintesi ISTISAN 22/32 · Tabella 6 (Supporto Tecnico)</div>
                <div class="text-slate-700">{{ m.cap6.istisanSummary.worstEventSummary }}</div>
                <div class="text-slate-700">{{ m.cap6.istisanSummary.giudizioSintetico }}</div>
                @if (m.cap6.istisanSummary.isIncompleta) {
                  <div class="p-2 rounded bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold">
                    <div>{{ m.cap6.istisanSummary.livelloLabel }}</div>
                    <ul class="mt-1 list-disc space-y-1 whitespace-pre-line pl-5">
                      @for (motivo of m.cap6.istisanSummary.motiviIncompletezza; track $index) {
                        <li>{{ motivo }}</li>
                      }
                    </ul>
                  </div>
                }
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <div class="text-right">
                  <div class="text-[11px] text-slate-500">
                    P = {{ m.cap6.istisanSummary.probabilita ?? '—' }}/5 · G = {{ m.cap6.istisanSummary.gravita ?? '—' }}/5
                  </div>
                  <div class="text-base font-bold text-slate-950">
                    {{ m.cap6.istisanSummary.punteggio !== null ? m.cap6.istisanSummary.punteggio + ' / 25' : 'Incompleto' }}
                  </div>
                </div>
                <span [class]="m.cap6.istisanSummary.livello === 'ELEVATO'
                  ? 'px-3 py-1 rounded-md font-bold text-xs bg-red-100 text-red-900 border border-red-300'
                  : m.cap6.istisanSummary.livello === 'ALTO'
                  ? 'px-3 py-1 rounded-md font-bold text-xs bg-orange-100 text-orange-900 border border-orange-300'
                  : m.cap6.istisanSummary.livello === 'MEDIO'
                  ? 'px-3 py-1 rounded-md font-bold text-xs bg-amber-100 text-amber-800 border border-amber-200'
                  : m.cap6.istisanSummary.livello === 'BASSO'
                  ? 'px-3 py-1 rounded-md font-bold text-xs bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'px-3 py-1 rounded-md font-bold text-xs bg-slate-200 text-slate-800 border border-slate-300'">
                  {{ m.cap6.istisanSummary.livello }}
                </span>
              </div>
            </div>

            <!-- Schede analitiche a 15 campi per singolo evento pericoloso -->
            <div class="space-y-3">
              @if (m.cap6.tabellaValutazione.length === 0) {
                <div class="p-3.5 rounded border border-slate-300 bg-slate-50 text-xs text-slate-700 italic">
                  Nessun evento pericoloso ancora censito nella valutazione a tre stadi (ISTISAN 22/32). Gli eventuali esempi dimostrativi della piattaforma sono esclusi dalla relazione Word e dal DVR reale.
                </div>
              } @else {
                @for (row of m.cap6.tabellaValutazione; track row.sistemaId; let idx = $index) {
                  <div class="border border-slate-300 rounded overflow-hidden">
                    <div class="px-3 py-2 bg-brand-900 text-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span class="font-bold">{{ idx + 1 }}. {{ row.sistemaComponente }}</span>
                      <span class="px-2 py-0.5 rounded bg-white/15 tabular-nums text-[10px]">{{ row.statoCompletezza }}</span>
                    </div>
                    <table class="w-full text-[11px] border-collapse">
                      <tbody>
                        <tr class="border-t border-slate-200 bg-white">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 w-44 border-r border-slate-200">Pericolo</th>
                          <td class="px-2.5 py-1.5 text-slate-900 border-r border-slate-200">{{ row.pericolo }}</td>
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 w-40 border-r border-slate-200">Evento pericoloso</th>
                          <td class="px-2.5 py-1.5 text-slate-900">{{ row.eventoPericoloso }}</td>
                        </tr>
                        <tr class="border-t border-slate-200 bg-slate-50/40">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">Evidenza</th>
                          <td class="px-2.5 py-1.5 text-slate-800" colspan="3">{{ row.evidenza }}</td>
                        </tr>
                        <tr class="border-t border-slate-200 bg-white tabular-nums">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">P iniziale · G iniziale</th>
                          <td class="px-2.5 py-1.5 text-slate-900 tabular-nums border-r border-slate-200">P iniziale: {{ row.pIniziale }} · G iniziale: {{ row.gIniziale }}</td>
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">R iniziale</th>
                          <td class="px-2.5 py-1.5 font-bold text-slate-900">{{ row.rIniziale }}</td>
                        </tr>
                        <tr class="border-t border-slate-200 bg-slate-50/40">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">Misure di controllo</th>
                          <td class="px-2.5 py-1.5 text-slate-800 border-r border-slate-200">{{ row.misureControllo }}</td>
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">Validazione</th>
                          <td class="px-2.5 py-1.5 text-slate-800">{{ row.validazione }}</td>
                        </tr>
                        <tr class="border-t border-slate-200 bg-white tabular-nums">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">P rivalutata · G rivalutata</th>
                          <td class="px-2.5 py-1.5 text-slate-900 tabular-nums border-r border-slate-200">P rivalutata: {{ row.pRivalutata }} · G rivalutata: {{ row.gRivalutata }}</td>
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">R rivalutato</th>
                          <td class="px-2.5 py-1.5 font-bold text-slate-900">{{ row.rRivalutato }}</td>
                        </tr>
                        <tr class="border-t border-slate-200 bg-slate-50/40">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">Azioni di miglioramento</th>
                          <td class="px-2.5 py-1.5 text-slate-800" colspan="3">{{ row.azioniMiglioramento }}</td>
                        </tr>
                        <tr class="border-t border-slate-200 bg-white">
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">Responsabile · Scadenza</th>
                          <td class="px-2.5 py-1.5 text-slate-800 border-r border-slate-200">Responsabile: {{ row.responsabile }} · Scadenza: {{ row.scadenza }}</td>
                          <th class="px-2.5 py-1.5 text-left font-semibold text-slate-700 bg-slate-50 border-r border-slate-200">Rischio atteso</th>
                          <td class="px-2.5 py-1.5 font-semibold text-slate-900">{{ row.rischioAtteso }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                }
              }
            </div>
            </div>
            }
            @if (included('word-sub-6.6')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-6.6') }}</h3>
              <app-editable-report-text
                label="Criticità e priorità"
                [value]="m.cap6.criticitaPriorita"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.criticitaPriorita')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap6.criticitaPriorita', $event)"
                (resetValue)="resetWordText('cap6.criticitaPriorita')"
              />
            </div>
            }
            @if (included('word-sub-6.7')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-6.7') }}</h3>
              <app-editable-report-text
                label="Rischio residuo e ruolo professionale"
                [value]="m.cap6.rischioResiduo"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.rischioResiduo')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap6.rischioResiduo', $event)"
                (resetValue)="resetWordText('cap6.rischioResiduo')"
              />
            </div>
            }
            <div class="p-3.5 bg-brand-50 border border-brand-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-700">Supporto tecnico e responsabilità professionale:</strong>
              <app-editable-report-text
                label="Nota supporto tecnico e responsabilità professionale"
                [value]="m.cap6.supportoTecnicoNote"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap6.supportoTecnicoNote')"
                textClass="text-xs leading-relaxed text-slate-800"
                (valueChange)="updateWordText('cap6.supportoTecnicoNote', $event)"
                (resetValue)="resetWordText('cap6.supportoTecnicoNote')"
              />
            </div>
          </section>
          }

          @if (included('word-7')) {
          <!-- CAPITOLO 7 -->
          <section id="doc-cap-7" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-7') }}</h2>

            @if (included('word-sub-7.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-7.1') }}</h3>
              <app-editable-report-text
                label="Finalità"
                [value]="m.cap7.finalita"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap7.finalita')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap7.finalita', $event)"
                (resetValue)="resetWordText('cap7.finalita')"
              />
            </div>
            }
            @if (included('word-sub-7.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-7.2') }}</h3>
              <div class="p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-800">
                <app-editable-report-text
                  label="Dimensionamento campionamento"
                  [value]="m.cap7.dimensionamentoCampionamento"
                  [displayAsBullets]="true"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('cap7.dimensionamentoCampionamento')"
                  textClass="text-xs leading-relaxed text-slate-800"
                  (valueChange)="updateWordText('cap7.dimensionamentoCampionamento', $event)"
                  (resetValue)="resetWordText('cap7.dimensionamentoCampionamento')"
                />
              </div>

            @if (m.cap7.pianoCampionamento.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="bg-brand-900 text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">ID campione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Punto / sistema</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Data e modalità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Analisi richiesta</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Laboratorio</th>
                      <th class="px-2.5 py-2 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of m.cap7.pianoCampionamento; track p.idCampione; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 tabular-nums font-semibold text-slate-900 border-r border-slate-200">{{ p.idCampione }}</td>
                        <td class="px-2.5 py-1.5 text-slate-800 border-r border-slate-200">{{ p.puntoSistema }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ p.dataModalita }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ p.analisiRichiesta }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ p.laboratorio }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700">{{ p.note }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <app-editable-report-text
                label="Nota assenza punti campionamento"
                [value]="m.cap7.pianoCampionamentoVuoto"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap7.pianoCampionamentoVuoto')"
                textClass="text-xs text-slate-600 italic"
                (valueChange)="updateWordText('cap7.pianoCampionamentoVuoto', $event)"
                (resetValue)="resetWordText('cap7.pianoCampionamentoVuoto')"
              />
            }
            </div>
            }
            @if (included('word-sub-7.5')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-7.5') }}</h3>
              <app-editable-report-text
                label="Metodo analitico"
                [value]="m.cap7.metodoAnalitico"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap7.metodoAnalitico')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap7.metodoAnalitico', $event)"
                (resetValue)="resetWordText('cap7.metodoAnalitico')"
              />
            </div>
            }
            @if (included('word-sub-7.6')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-7.6') }}</h3>

            @if (m.cap7.risultati.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse tabular-nums">
                  <thead>
                    <tr class="bg-brand-900 text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">ID campione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Parametro / metodo</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Risultato e unità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Data rapporto</th>
                      <th class="px-2.5 py-2 font-semibold">Rapporto / Esito</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of m.cap7.risultati; track r.idCampione; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 tabular-nums font-semibold text-slate-900 border-r border-slate-200">{{ r.idCampione }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ r.parametroMetodo }}</td>
                        <td class="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-200">{{ r.risultatoUnita }}</td>
                        <td class="px-2.5 py-1.5 text-slate-600 border-r border-slate-200">{{ r.dataRapporto }}</td>
                        <td class="px-2.5 py-1.5 font-semibold text-slate-800">{{ r.rapportoProva }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <app-editable-report-text
                label="Nota assenza rapporti di prova"
                [value]="m.cap7.risultatiVuoto"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap7.risultatiVuoto')"
                textClass="text-xs text-slate-600 italic"
                (valueChange)="updateWordText('cap7.risultatiVuoto', $event)"
                (resetValue)="resetWordText('cap7.risultatiVuoto')"
              />
            }

            @if (m.cap7.refertiAttesiEntro) {
              <p class="text-xs text-slate-700">Referti attesi entro: {{ m.cap7.refertiAttesiEntro }}</p>
            }
              <app-editable-report-text
                label="Rapporti di prova da allegare"
                [value]="m.cap7.rapportiProvaAllegati"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap7.rapportiProvaAllegati')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap7.rapportiProvaAllegati', $event)"
                (resetValue)="resetWordText('cap7.rapportiProvaAllegati')"
              />
            </div>
            }
            @if (included('word-sub-7.7')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-7.7') }}</h3>
              <app-editable-report-text
                label="Interpretazione ed esito"
                [value]="m.cap7.interpretazioneEsito"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap7.interpretazioneEsito')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap7.interpretazioneEsito', $event)"
                (resetValue)="resetWordText('cap7.interpretazioneEsito')"
              />

            @if (m.cap7.assenzaDatiAnalitici) {
              <div class="p-3.5 bg-amber-50 border border-amber-200 rounded text-xs leading-relaxed text-slate-800 space-y-1">
                <strong class="text-amber-900">Assenza di dati analitici:</strong>
                <app-editable-report-text
                  label="Nota assenza dati analitici"
                  [value]="m.cap7.assenzaDatiAnaliticiNote"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('cap7.assenzaDatiAnaliticiNote')"
                  textClass="text-xs leading-relaxed text-slate-800"
                  (valueChange)="updateWordText('cap7.assenzaDatiAnaliticiNote', $event)"
                  (resetValue)="resetWordText('cap7.assenzaDatiAnaliticiNote')"
                />
              </div>
            }
            </div>
            }
          </section>
          }

          @if (included('word-8')) {
          <!-- CAPITOLO 8 -->
          <section id="doc-cap-8" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-8') }}</h2>
            <app-editable-report-text
              label="Introduzione del capitolo"
              [value]="m.cap8.intro"
              [editMode]="editMode()"
              [isCustomized]="isOverridden('cap8.intro')"
              textClass="text-xs leading-relaxed text-slate-700"
              (valueChange)="updateWordText('cap8.intro', $event)"
              (resetValue)="resetWordText('cap8.intro')"
            />
            <div class="space-y-3">
              @for (mis of m.cap8.misure; track mis.code) {
              @if (included(wordSubId(mis.code))) {
                <div class="p-3 rounded border border-slate-200 bg-slate-50/40 space-y-1.5">
                  <h3 class="text-sm font-bold text-brand-700">{{ title(wordSubId(mis.code)) }}</h3>
                  <app-editable-report-text
                    [label]="title(wordSubId(mis.code)) + ' — Inquadramento'"
                    [value]="mis.intro"
                    [editMode]="editMode()"
                    [isCustomized]="isOverridden('cap8.misIntro.' + mis.code)"
                    [multiline]="false"
                    textClass="text-[11px] italic text-slate-500"
                    inputClass="text-[11px] italic text-slate-700"
                    (valueChange)="updateWordText('cap8.misIntro.' + mis.code, $event)"
                    (resetValue)="resetWordText('cap8.misIntro.' + mis.code)"
                  />
                  <app-editable-report-text
                    [label]="title(wordSubId(mis.code)) + ' — Descrizione'"
                    [value]="mis.description"
                    [displayAsBullets]="true"
                    [editMode]="editMode()"
                    [isCustomized]="isOverridden('cap8.mis.' + mis.code)"
                    textClass="text-xs leading-relaxed text-slate-700"
                    (valueChange)="updateWordText('cap8.mis.' + mis.code, $event)"
                    (resetValue)="resetWordText('cap8.mis.' + mis.code)"
                  />
                  <app-editable-report-text
                    [label]="title(wordSubId(mis.code)) + ' — Responsabilità / Frequenza'"
                    [value]="mis.applicabileText"
                    [displayAsBullets]="true"
                    [editMode]="editMode()"
                    [isCustomized]="isOverridden('cap8.misApp.' + mis.code)"
                    textClass="text-[11px] font-medium text-slate-600 pt-0.5"
                    inputClass="text-[11px] font-medium text-slate-700"
                    (valueChange)="updateWordText('cap8.misApp.' + mis.code, $event)"
                    (resetValue)="resetWordText('cap8.misApp.' + mis.code)"
                  />
                </div>
              }
              }
            </div>
          </section>
          }

          @if (included('word-9')) {
          <!-- CAPITOLO 9 -->
          <section id="doc-cap-9" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-9') }}</h2>

            @if (included('word-sub-9.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-9.1') }}</h3>
            @if (m.cap9.misureCorrettive.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="bg-brand-900 text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">ID</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Azione / motivazione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Priorità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Responsabile</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Scadenza</th>
                      <th class="px-2.5 py-2 font-semibold">Evidenza di chiusura</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of m.cap9.misureCorrettive; track c.id; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 tabular-nums font-semibold text-slate-900 border-r border-slate-200">{{ c.id }}</td>
                        <td class="px-2.5 py-1.5 text-slate-800 border-r border-slate-200 whitespace-pre-line">{{ c.azioneMotivazione }}</td>
                        <td class="px-2.5 py-1.5 font-medium text-slate-700 border-r border-slate-200">{{ c.priorita }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ c.responsabile }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ c.scadenza }}</td>
                        <td class="px-2.5 py-1.5 text-slate-700">{{ c.evidenzaChiusura }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <app-editable-report-text
                label="Nota misure correttive"
                [value]="m.cap9.nessunaAzioneCorrettivaNote"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap9.nessunaAzioneCorrettivaNote')"
                textClass="text-xs text-slate-600 italic"
                (valueChange)="updateWordText('cap9.nessunaAzioneCorrettivaNote', $event)"
                (resetValue)="resetWordText('cap9.nessunaAzioneCorrettivaNote')"
              />
            }
            </div>
            }
            @if (included('word-sub-9.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-9.2') }}</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Attività / parametro</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Punto / sistema</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Frequenza e criterio</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800">Responsabile</th>
                    <th class="px-2.5 py-2 font-semibold">Registrazione</th>
                  </tr>
                </thead>
                <tbody>
                  @for (mf of m.cap9.manutenzioneFrequenze; track $index; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-200">{{ mf.attivitaParametro }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ mf.puntoSistema }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ mf.frequenzaCriterio }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ mf.responsabile }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700">{{ mf.registrazione }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
            @if (included('word-sub-9.5')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-9.5') }}</h3>
              <app-editable-report-text
                label="Gestione anomalie"
                [value]="m.cap9.gestioneAnomalie"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap9.gestioneAnomalie')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap9.gestioneAnomalie', $event)"
                (resetValue)="resetWordText('cap9.gestioneAnomalie')"
              />
            </div>
            }
            @if (included('word-sub-9.7')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-9.7') }}</h3>
              <app-editable-report-text
                label="Responsabilità"
                [value]="m.cap9.responsabilita"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap9.responsabilita')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap9.responsabilita', $event)"
                (resetValue)="resetWordText('cap9.responsabilita')"
              />
            </div>
            }
            @if (included('word-sub-9.8')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-9.8') }}</h3>
              <app-editable-report-text
                label="Registrazioni e conservazione"
                [value]="m.cap9.registrazioniConservazione"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap9.registrazioniConservazione')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap9.registrazioniConservazione', $event)"
                (resetValue)="resetWordText('cap9.registrazioniConservazione')"
              />
            </div>
            }
          </section>
          }

          @if (included('word-10')) {
          <!-- CAPITOLO 10 -->
          <section id="doc-cap-10" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-10') }}</h2>

            @if (included('word-sub-10.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-10.1') }}</h3>
              <app-editable-report-text
                label="Sintesi delle evidenze"
                [value]="m.cap10.sintesiEvidenze"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap10.sintesiEvidenze')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap10.sintesiEvidenze', $event)"
                (resetValue)="resetWordText('cap10.sintesiEvidenze')"
              />
            </div>
            }
            @if (included('word-sub-10.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-10.2') }}</h3>
              <app-editable-report-text
                label="Esito della valutazione"
                [value]="m.cap10.esitoValutazione"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap10.esitoValutazione')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap10.esitoValutazione', $event)"
                (resetValue)="resetWordText('cap10.esitoValutazione')"
              />
            </div>
            }
            @if (included('word-sub-10.3')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-10.3') }}</h3>
              <app-editable-report-text
                label="Criticità e interventi prioritari"
                [value]="m.cap10.criticitaInterventiPrioritari"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap10.criticitaInterventiPrioritari')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap10.criticitaInterventiPrioritari', $event)"
                (resetValue)="resetWordText('cap10.criticitaInterventiPrioritari')"
              />
            </div>
            }
            @if (included('word-sub-10.5')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-10.5') }}</h3>
              <app-editable-report-text
                label="Aggiornamento della valutazione"
                [value]="m.cap10.aggiornamentoValutazione"
                [displayAsBullets]="true"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap10.aggiornamentoValutazione')"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap10.aggiornamentoValutazione', $event)"
                (resetValue)="resetWordText('cap10.aggiornamentoValutazione')"
              />
            </div>
            }
            @if (included('word-sub-10.6')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700 pt-1">{{ title('word-sub-10.6') }}</h3>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Ruolo</th>
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Nominativo</th>
                    <th class="px-3 py-2 font-semibold border-r border-brand-800">Data</th>
                    <th class="px-3 py-2 font-semibold">Firma</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="bg-white border-t border-slate-200">
                    <td class="px-3 py-2.5 font-semibold text-slate-900 border-r border-slate-200">Tecnico incaricato</td>
                    <td class="px-3 py-2.5 text-slate-700 border-r border-slate-200">{{ m.cap10.approvazione.tecnicoNominativo }}</td>
                    <td class="px-3 py-2.5 text-slate-700 border-r border-slate-200">{{ m.cap10.approvazione.tecnicoData }}</td>
                    <td class="px-3 py-2 text-slate-700">
                      @if (m.cap10.approvazione.tecnicoFirmaDataUrl) {
                        <img
                          [src]="m.cap10.approvazione.tecnicoFirmaDataUrl"
                          alt="Firma Tecnico incaricato"
                          class="h-10 max-w-[140px] object-contain"
                          referrerpolicy="no-referrer"
                        />
                      } @else {
                        <span class="text-slate-400">_________________________</span>
                      }
                    </td>
                  </tr>
                  <tr class="bg-slate-50 border-t border-slate-200">
                    <td class="px-3 py-2.5 font-semibold text-slate-900 border-r border-slate-200">Responsabile della struttura / gestore</td>
                    <td class="px-3 py-2.5 text-slate-700 border-r border-slate-200">{{ m.cap10.approvazione.responsabileNominativo }}</td>
                    <td class="px-3 py-2.5 text-slate-700 border-r border-slate-200">{{ m.cap10.approvazione.responsabileData }}</td>
                    <td class="px-3 py-2 text-slate-700">
                      @if (m.cap10.approvazione.responsabileFirmaDataUrl) {
                        <img
                          [src]="m.cap10.approvazione.responsabileFirmaDataUrl"
                          alt="Firma Responsabile struttura"
                          class="h-10 max-w-[140px] object-contain"
                          referrerpolicy="no-referrer"
                        />
                      } @else {
                        <span class="text-slate-400">_________________________</span>
                      }
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            </div>
            }
          </section>
          }

          @if (included('word-11')) {
          <!-- CAPITOLO 11 -->
          <section id="doc-cap-11" class="space-y-3">
            <h2 class="text-lg font-bold text-brand-900 border-b border-brand-700 pb-1.5">{{ title('word-11') }}</h2>
            <app-editable-report-text
              label="Introduzione del capitolo"
              [value]="m.cap11.intro"
              [editMode]="editMode()"
              [isCustomized]="isOverridden('cap11.intro')"
              [multiline]="false"
              textClass="text-xs leading-relaxed text-slate-700"
              (valueChange)="updateWordText('cap11.intro', $event)"
              (resetValue)="resetWordText('cap11.intro')"
            />

            @if (included('word-sub-11.1')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-11.1') }}</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr class="bg-brand-900 text-white text-left">
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800 w-[12%]">Lettera / ID</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800 w-[34%]">Allegato</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-brand-800 w-[28%]">Riferimento / data</th>
                    <th class="px-2.5 py-2 font-semibold">Stato</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of m.cap11.allegati; track a.lettera; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-2.5 py-1.5 tabular-nums font-bold text-slate-900 border-r border-slate-200">{{ a.lettera }}</td>
                      <td class="px-2.5 py-1.5 font-medium text-slate-800 border-r border-slate-200">{{ a.allegato }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ a.riferimentoData }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700">{{ a.stato }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            </div>
            }
            @if (included('word-sub-11.2')) {
            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-brand-700">{{ title('word-sub-11.2') }}</h3>
              <app-editable-report-text
                label="Riferimenti consultati"
                [value]="m.cap11.riferimentiConsultati"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('cap11.riferimentiConsultati')"
                [displayAsBullets]="true"
                textClass="text-xs leading-relaxed text-slate-700"
                (valueChange)="updateWordText('cap11.riferimentiConsultati', $event)"
                (resetValue)="resetWordText('cap11.riferimentiConsultati')"
              />
            </div>
            }
          </section>
          }

          <app-congruence-report-preview id="doc-congruence" [chapterNumber]="outline().length + 1" />

          <!-- Document Footer Simulation -->
          <footer class="pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
            <app-editable-report-text
              label="Piè di pagina della relazione"
              [value]="m.footerText"
              [editMode]="editMode()"
              [isCustomized]="isOverridden('footer.text')"
              [multiline]="false"
              textClass="text-center text-[11px] text-slate-500"
              inputClass="text-xs text-slate-700"
              (valueChange)="updateWordText('footer.text', $event)"
              (resetValue)="resetWordText('footer.text')"
            />
          </footer>
        </article>
      </div>
    </div>
  `,
  styles: [`
    article td {
      white-space: pre-line;
      vertical-align: top;
    }

    @media print {
      body {
        background-color: white !important;
        color: black !important;
      }
      .print\\:hidden {
        display: none !important;
      }
    }
  `]
})
export class WordPreviewModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  included(id: ReportSectionId): boolean {
    return includesReportSection(this.vracuService.data(), id);
  }


  readonly model = computed<WordReportModel>(() => buildWordReportModel(this.vracuService.reportData(), this.vracuService.alertThresholds()));
  readonly zoomLevel = signal<number>(1.0);
  readonly zoomPercent = computed(() => Math.round(this.zoomLevel() * 100));
  readonly activeChapter = signal<string>('doc-cover');
  readonly editMode = signal<boolean>(false);
  readonly wordSubId = wordSubId;
  readonly outline = computed(() => numberedWordOutline(this.vracuService.data()));
  readonly titles = computed(() => new Map(this.outline().flatMap(chapter =>
    [chapter, ...chapter.children].map(entry => [entry.id, entry.label] as const)
  )));

  title(id: ReportSectionId): string {
    return this.titles().get(id) || '';
  }

  readonly customOverrideCount = computed<number>(() =>
    countReportTextOverrides(this.vracuService.data().reportTextOverrides, 'word')
  );

  readonly indexEntries = computed(() => [
    ...this.outline().map(section => ({
      id: section.id.replace('word-', 'doc-cap-'), title: section.label, children: section.children
    })),
    ...(this.included('congruence') ? [{
      id: 'doc-congruence', title: `${this.outline().length + 1}. ${CONGRUENCE_TITLE}`, children: []
    }] : [])
  ]);

  readonly chapterLinks = computed(() => [
    { id: 'doc-cover', label: 'Copertina' },
    ...(this.indexEntries().length ? [{ id: 'doc-indice', label: 'Indice' }] : []),
    ...this.indexEntries().map(section => ({ id: section.id, label: section.title }))
  ]);

  toggleEditMode(): void {
    this.editMode.update((v) => !v);
  }

  isOverridden(key: string): boolean {
    return hasReportTextOverride(this.vracuService.data().reportTextOverrides, 'word', key);
  }

  updateWordText(key: string, value: string): void {
    this.vracuService.setReportTextOverride('word', key, value);
  }

  resetWordText(key: string): void {
    this.vracuService.resetReportTextOverride('word', key);
  }

  resetAllWordTexts(): void {
    this.vracuService.resetAllReportTextOverrides('word');
  }

  scrollToChapter(elementId: string): void {
    this.activeChapter.set(elementId);
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  increaseZoom(): void {
    if (this.zoomLevel() < 1.25) {
      this.zoomLevel.update((z) => Math.round((z + 0.1) * 10) / 10);
    }
  }

  decreaseZoom(): void {
    if (this.zoomLevel() > 0.75) {
      this.zoomLevel.update((z) => Math.round((z - 0.1) * 10) / 10);
    }
  }

  resetZoom(): void {
    this.zoomLevel.set(1.0);
  }

  printDocument(): void {
    if (this.vracuService.hasDeliveryBlockers()) {
      this.vracuService.openDeliveryBlockModal('PDF');
      return;
    }
    window.print();
  }
}

import { matrixOmitted, matrixReason, matrixWaived } from '../vracu.matrix-choice';
import { isMitigating } from '../vracu.findings';
import { reportActionFindingText, reportCorrectiveActions } from '../vracu-report-actions';
import { includesReportSection, technicalChapterNumbers, type ReportSectionId } from '../vracu-report-sections';
import { CongruenceReportPreview } from './congruence-report-preview';
import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { labReportsText, resultsInReports } from '../vracu.lab-reports';
import { VracuService } from '../vracu.service';
import { isDocumentedLeadSample, isDocumentedLegionellaSample } from '../vracu-report-samples';
import { VRACU_SCHEMA } from '../vracu.constants';
import {
  formatControlEffectivenessLabel,
  getIstisanLevelShortCode
} from '../vracu.logic';
import { formatFourStateLabel } from '../vracu.labels';
import { ControlMeasureEffectiveness, IstisanRiskLevel, SelectedCorrectiveAction } from '../vracu.types';
import {
  countReportTextOverrides,
  hasReportTextOverride,
  REPORT_DEFAULT_TEXTS,
  resolveReportText
} from '../vracu.report-text';
import { MissingDataAlert, type MissingDataTarget } from './missing-data-alert';
import { EditableReportText } from './editable-report-text';

@Component({
  selector: 'app-report-preview-modal',
  imports: [MatIconModule, EditableReportText, MissingDataAlert, CongruenceReportPreview],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="print-report fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-md animate-fade-in print:bg-white print:p-0">
      <!-- Top Action Bar (hidden when printing) -->
      <header class="shrink-0 bg-brand-950 border-b border-brand-800 text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg print:hidden">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
            <mat-icon>menu_book</mat-icon>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-[11px] uppercase tracking-wider font-semibold text-sky-300">
                Anteprima scheda di sopralluogo
              </span>
              <span class="text-[11px] text-sky-200/75 hidden sm:inline">A4 · HTML</span>
            </div>
            <h2 class="text-sm sm:text-base font-extrabold text-white tracking-tight truncate max-w-md">
              {{ vracuService.data().general.denominazione || 'Sopralluogo Tecnico VRACU' }}
            </h2>
          </div>
        </div>

        <!-- Controls & Export Actions -->
        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" class="px-3 py-1.5 rounded-lg border border-brand-700 bg-brand-900 text-white text-xs font-semibold cursor-pointer"
                  (click)="vracuService.isReportSectionsOpen.set(true)">Sezioni HTML e stampa</button>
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
            <span class="px-2 text-sky-100 font-semibold tabular-nums">{{ Math.round(zoomLevel() * 100) }}%</span>
            <button
              type="button"
              (click)="increaseZoom()"
              [disabled]="zoomLevel() >= 1.3"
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
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-sky-100 text-xs font-medium transition-all cursor-pointer'"
            title="Apri tutti i campi di testo in modifica simultanea (oppure clicca direttamente su qualsiasi testo per modificarlo in-place)"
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
              (click)="resetAllReportTexts()"
              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-amber-200 hover:text-white text-xs font-medium transition-all cursor-pointer"
              title="Ripristina tutti i testi personalizzati del report ai valori predefiniti"
            >
              <mat-icon class="text-base! w-4! h-4!">restart_alt</mat-icon>
              <span class="hidden sm:inline">Ripristina testi</span>
            </button>
          }

          <!-- Stampa Diretta (window.print) -->
          <button
            type="button"
            (click)="printDocument()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-600 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
            title="Stampa la scheda di sopralluogo"
          >
            <mat-icon class="text-base! w-4! h-4!">print</mat-icon>
            <span>Stampa scheda</span>
          </button>

          <!-- Scarica PDF Ufficiale JS -->
          <button
            type="button"
            (click)="vracuService.exportPdf()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-sky-100 text-xs font-medium transition-all cursor-pointer"
            title="Scarica la relazione tecnica in 14 capitoli con il registro di autocontrollo"
          >
            <mat-icon class="text-base! w-4! h-4! text-rose-400">picture_as_pdf</mat-icon>
            <span class="hidden sm:inline">Relazione PDF</span>
          </button>

          <!-- HTML Autonomo -->
          <button
            type="button"
            (click)="vracuService.exportStandaloneHtml()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 border border-brand-700 text-sky-100 text-xs font-medium transition-all cursor-pointer"
            title="Esporta file HTML autonomo consultabile offline su qualsiasi PC"
          >
            <mat-icon class="text-base! w-4! h-4! text-emerald-400">html</mat-icon>
            <span class="hidden md:inline">Report HTML</span>
          </button>

          <!-- Close Modal -->
          <button
            type="button"
            (click)="closeModal.emit()"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sky-200 hover:text-white hover:bg-brand-800 transition-colors cursor-pointer text-xs font-medium"
            title="Chiudi anteprima"
          >
            <mat-icon class="text-lg! w-5! h-5!">close</mat-icon>
            <span class="hidden sm:inline">Chiudi</span>
          </button>
        </div>
      </header>

      @if (vracuService.finalReview().draft) {
        <div class="hidden print:block font-bold mb-4">BOZZA · Documento non definitivo: restano verifiche o contraddizioni aperte</div>
      }
      <app-missing-data-alert class="shrink-0" [inPreview]="true" (goTo)="goTo.emit($event)" />

      @if (editMode()) {
        <div class="shrink-0 bg-sky-50 border-b border-sky-200 px-4 sm:px-6 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 text-xs text-brand-900 print:hidden">
          <div class="flex items-center gap-2 min-w-0">
            <mat-icon class="text-base! w-4! h-4! text-brand-700 shrink-0">edit_document</mat-icon>
            <span class="truncate">
              <strong>Modifica completa attiva:</strong> tutti i campi testuali sono aperti in text-area (salvataggio automatico in PDF, HTML e Stampa).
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
            <span class="truncate">Editing in-place attivo: clicca su qualsiasi sezione testuale del report per modificarla rapidamente prima della finalizzazione.</span>
          </span>
        </div>
      }

      <!-- Main Scrollable Body containing A4 Sheet -->
      <div class="vracu-print-container flex-1 overflow-y-auto p-4 sm:p-8 flex items-start justify-center bg-slate-900/60 print:p-0 print:overflow-visible print:bg-white">
        <article
          class="bg-white text-slate-900 w-full max-w-[210mm] h-fit rounded-sm shadow-2xl p-8 sm:p-12 print:shadow-none print:p-6 print:max-w-none print:w-full transition-transform origin-top tabular-nums"
          [style.transform]="'scale(' + zoomLevel() + ')'"
        >
          <!-- Document Header -->
          <header class="border-b-2 border-brand-900 pb-5 mb-6">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div class="flex-1 min-w-[240px] space-y-1.5">
                <app-editable-report-text
                  label="Intestazione organizzazione"
                  [value]="getReportText('header.org', defaultTexts['header.org'])"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('header.org')"
                  [multiline]="false"
                  textClass="text-[11px] tracking-widest text-brand-700 font-bold uppercase"
                  inputClass="text-xs tracking-wider text-brand-700 font-bold uppercase"
                  (valueChange)="updateReportText('header.org', $event, defaultTexts['header.org'])"
                  (resetValue)="resetReportText('header.org')"
                />
                <app-editable-report-text
                  label="Titolo report"
                  [value]="getReportText('header.title', defaultTexts['header.title'])"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('header.title')"
                  [multiline]="false"
                  textClass="text-2xl sm:text-3xl font-extrabold text-brand-950 tracking-tight leading-none"
                  inputClass="text-lg sm:text-xl font-extrabold text-brand-950"
                  (valueChange)="updateReportText('header.title', $event, defaultTexts['header.title'])"
                  (resetValue)="resetReportText('header.title')"
                />
                <app-editable-report-text
                  label="Sottotitolo report"
                  [value]="getReportText('header.subtitle', defaultTexts['header.subtitle'])"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('header.subtitle')"
                  textClass="text-xs sm:text-sm font-medium text-slate-700 leading-snug"
                  inputClass="text-xs sm:text-sm font-medium text-slate-700"
                  (valueChange)="updateReportText('header.subtitle', $event, defaultTexts['header.subtitle'])"
                  (resetValue)="resetReportText('header.subtitle')"
                />
              </div>
              <div class="text-right text-xs space-y-1 tabular-nums text-slate-600 border-l border-slate-300 pl-4">
                <div><strong>Data:</strong> {{ vracuService.data().general.dataSopralluogo || '—' }}</div>
                <div><strong>Inizio/Fine:</strong> {{ vracuService.data().general.oraInizio || '—' }} / {{ vracuService.data().general.oraFine || '—' }}</div>
                <div class="text-[10px] text-slate-500">ID: {{ vracuService.data().surveyId }}</div>
              </div>
            </div>

            <!-- Regulatory references banner -->
            <div class="mt-4 p-2.5 bg-brand-50 rounded border border-brand-200 text-[11px] leading-relaxed text-slate-800 space-y-1">
              <strong class="text-brand-900">Quadro normativo applicato:</strong>
              <app-editable-report-text
                label="Quadro normativo applicato"
                [value]="getReportText('header.quadroNormativo', defaultTexts['header.quadroNormativo'])"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('header.quadroNormativo')"
                textClass="text-[11px] leading-relaxed text-slate-800"
                inputClass="text-[11px] text-slate-800"
                (valueChange)="updateReportText('header.quadroNormativo', $event, defaultTexts['header.quadroNormativo'])"
                (resetValue)="resetReportText('header.quadroNormativo')"
              />
            </div>
          </header>

          @if (included('general')) {
          <!-- SEZIONE 1: Dati Generali, Committente, Sopralluogo & GIDI -->
          <section class="mb-6 pb-5 border-b border-slate-200">
            <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-3 flex items-center gap-1.5">
              <span>{{ number('general') }}. Dati generali, committente, sopralluogo e identificazione GIDI</span>
            </h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div>
                <span class="text-slate-500 font-medium">Struttura:</span>
                <span class="font-bold text-slate-900 ml-1.5">{{ vracuService.data().general.denominazione || '—' }}</span>
              </div>
              <div>
                <span class="text-slate-500 font-medium">Indirizzo:</span>
                <span class="font-semibold text-slate-900 ml-1.5">{{ vracuService.data().general.indirizzoCompleto || '—' }}</span>
              </div>
              <div>
                <span class="text-slate-500 font-medium">Committente:</span>
                <span class="font-semibold text-slate-900 ml-1.5">{{ vracuService.data().general.committente || '—' }}</span>
              </div>
              <div>
                <span class="text-slate-500 font-medium">Referente in sito:</span>
                <span class="font-semibold text-slate-900 ml-1.5">{{ vracuService.data().general.referente || '—' }}</span>
              </div>
              <div>
                <span class="text-slate-500 font-medium">Tecnico incaricato:</span>
                <span class="font-bold text-slate-900 ml-1.5">{{ vracuService.data().general.tecnico || '—' }}</span>
              </div>
              <div>
                <span class="text-slate-500 font-medium">Circuito valutato:</span>
                <span class="font-semibold text-slate-900 ml-1.5 uppercase">{{ vracuService.data().general.circuitoValutazione }} ({{ vracuService.data().general.circuitoSpecificare || '—' }})</span>
              </div>
            </div>

            @if (included('general-gidi')) {
            <!-- GIDI Highlight Box -->
            <div class="mt-3 p-3 bg-brand-50 border border-brand-200 rounded text-xs">
              <div class="font-bold text-brand-950 flex items-center gap-1.5 mb-1">
                <mat-icon class="text-sm text-brand-700">badge</mat-icon>
                <span>Gestore della Distribuzione Idrica Interna (GIDI - D.Lgs. 18/2023 - 102/2025):</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-800">
                <div><strong>Nominativo:</strong> {{ vracuService.data().general.gidi.denominazioneReferente || 'Non designato' }}</div>
                <div><strong>Recapiti:</strong> {{ vracuService.data().general.gidi.recapito || '—' }}</div>
                <div><strong>Ruolo / Nomina:</strong> {{ vracuService.data().general.gidi.ruoloNomina || '—' }} ({{ vracuService.data().general.gidi.attoNomina || '—' }})</div>
              </div>
            </div>

            }
            @if (included('general-note')) {
            <div class="mt-2.5" [class.print:hidden]="!getReportText('sez1.notaGenerale', '').trim()">
              <app-editable-report-text
                label="Nota integrativa sul sopralluogo"
                [value]="getReportText('sez1.notaGenerale', '')"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('sez1.notaGenerale')"
                [hideEmptyInPrint]="true"
                placeholder="Clicca per aggiungere una nota introduttiva o precisazioni sul sopralluogo (opzionale)..."
                textClass="text-[11px] text-slate-700 bg-slate-50 p-2 rounded border border-slate-200"
                inputClass="text-[11px] text-slate-800"
                (valueChange)="updateReportText('sez1.notaGenerale', $event, '')"
                (resetValue)="resetReportText('sez1.notaGenerale')"
              />
            </div>
            }
          </section>
          }

          @if (included('structure')) {
          <!-- SEZIONE 2: Identificazione Struttura & Classificazione -->
          @let pInfo = vracuService.priorityClassification();
          <section class="mb-6 pb-5 border-b border-slate-200">
            <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-3">
              {{ number('structure') }}. Identificazione della struttura (rif. § 4.4 VRACU · All. VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025)
            </h2>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
              <div class="p-2 bg-slate-50 border border-slate-200 rounded">
                <div class="text-[10px] text-slate-500 font-medium uppercase">Tipologia</div>
                <div class="font-bold text-slate-900">{{ pInfo.tipologiaStrutturaLabel }}</div>
              </div>
              <div class="p-2 bg-slate-50 border border-slate-200 rounded">
                <div class="text-[10px] text-slate-500 font-medium uppercase">Classe Normativa (All. VIII)</div>
                <div class="font-bold text-brand-900">{{ pInfo.classeLabel }}</div>
                <div class="text-[10px] text-slate-500">{{ pInfo.confermataDaTecnico ? 'Confermata dal tecnico' : 'Da confermare' }}</div>
              </div>
              <div class="p-2 bg-slate-50 border border-slate-200 rounded">
                <div class="text-[10px] text-slate-500 font-medium uppercase">Tabella di Riferimento</div>
                <div class="font-bold text-slate-900">{{ vracuService.data().structure.tabellaRiferimento || 'Non definita' }}</div>
              </div>
              <div class="p-2 bg-slate-50 border border-slate-200 rounded">
                <div class="text-[10px] text-slate-500 font-medium uppercase">Esercizio</div>
                <div class="font-bold text-slate-900 capitalize">{{ vracuService.data().structure.periodoEsercizio === 'annuale' ? 'Annuale' : vracuService.data().structure.periodoEsercizio === 'stagionale' ? 'Stagionale' : formatState(vracuService.data().structure.periodoEsercizio, 'periodoEsercizio') }}</div>
              </div>
            </div>

            <div class="p-2.5 mb-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-800 space-y-1">
              <div><strong>Riferimento normativo:</strong> {{ pInfo.riferimentoNormativo }}</div>
              <div><strong>Obblighi applicabili:</strong> {{ pInfo.obblighiApplicabili.join(' · ') || '—' }}</div>
              @if (pInfo.raccomandazioni.length > 0) {
                <div><strong>Raccomandazioni:</strong> {{ pInfo.raccomandazioni.join(' · ') }}</div>
              }
              @if (pInfo.condizioniParticolari.length > 0) {
                <div class="text-amber-900"><strong>Condizioni particolari:</strong> {{ pInfo.condizioniParticolari.join(' ') }}</div>
              }
              <div class="pt-0.5" [class.print:hidden]="!getReportText('sez2.motivazione', pInfo.motivazioneRegistrata || '').trim()">
                <strong class="block mb-0.5">Motivazione classificazione / note struttura:</strong>
                <app-editable-report-text
                  label="Motivazione classificazione Sezione 2"
                  [value]="getReportText('sez2.motivazione', pInfo.motivazioneRegistrata || '')"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('sez2.motivazione')"
                  [hideEmptyInPrint]="true"
                  placeholder="Clicca per inserire o integrare la motivazione tecnica della classificazione..."
                  textClass="text-[11px] text-slate-800"
                  inputClass="text-[11px] text-slate-800"
                  (valueChange)="updateReportText('sez2.motivazione', $event, pInfo.motivazioneRegistrata || '')"
                  (resetValue)="resetReportText('sez2.motivazione')"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-700 bg-slate-50 p-2.5 rounded border border-slate-200">
              <div><strong>Locali prioritari:</strong> {{ formatState(vracuService.data().structure.localiPrioritari, 'localiPrioritari') }} ({{ vracuService.data().structure.localiPrioritariQuali || '—' }})</div>
              <div><strong>Utenza fragile:</strong> {{ formatState(vracuService.data().structure.utenzaFragile, 'utenzaFragile') }} ({{ vracuService.data().structure.utenzaFragileQuale || '—' }})</div>
              @if (included('structure-remaf')) {
              <div><strong>Materiali a contatto (D.M. 174/2004 · art. 10 D.Lgs. 18/2023):</strong> {{ formatState(vracuService.data().structure.remfa?.conformitaDm174, 'conformitaDm174') }} (Archivio 5 anni: {{ formatState(vracuService.data().structure.remfa?.archiviazione5Anni, 'archiviazione5Anni') }})</div>
              }
            </div>
          </section>
          }

          @if (included('risk-summary')) {
          <!-- SEZIONE 6 & 5: Esito Rischio Allegato 12 LG 7 Maggio 2015 -->
          <section class="mb-6 pb-5 border-b border-slate-200">
            <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-2">
              {{ number('risk-summary') }}. Sintesi Esiti Fattori di Rischio (Allegato 12 LG 7 Maggio 2015)
            </h2>
            <div class="mb-3">
              <app-editable-report-text
                label="Nota metodologica Sezione 6"
                [value]="getReportText('sez6.notaMetodologica', defaultTexts['sez6.notaMetodologica'])"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('sez6.notaMetodologica')"
                textClass="text-[11px] text-slate-600 italic"
                inputClass="text-[11px] text-slate-700"
                (valueChange)="updateReportText('sez6.notaMetodologica', $event, defaultTexts['sez6.notaMetodologica'])"
                (resetValue)="resetReportText('sez6.notaMetodologica')"
              />
            </div>

            <table class="w-full text-[11px] border border-slate-300 border-collapse mb-4">
              <thead>
                <tr class="bg-brand-900 border-b border-brand-800 text-white text-left">
                  <th class="p-2 border-r border-slate-300">Impianto Idrico</th>
                  <th class="p-2 text-center border-r border-slate-300">SI</th>
                  <th class="p-2 text-center border-r border-slate-300">NO (+1)</th>
                  <th class="p-2 text-center border-r border-slate-300">N.A.</th>
                  <th class="p-2 text-center border-r border-slate-300">Non verif.</th>
                  <th class="p-2 text-center border-r border-slate-300">Compl.</th>
                  <th class="p-2 border-r border-slate-300">Codici NO</th>
                  <th class="p-2 text-center">Livello / Stato</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 text-slate-900">
                @for (row of allegato12SummaryRows(); track row.title) {
                  <tr>
                    <td class="p-2 font-bold border-r border-slate-300">{{ row.title }}</td>
                    <td class="p-2 text-center border-r border-slate-300">{{ row.eval.siCount }}</td>
                    <td class="p-2 text-center font-bold border-r border-slate-300 text-red-600">{{ row.eval.noCount }}</td>
                    <td class="p-2 text-center border-r border-slate-300">{{ row.eval.naCount }}</td>
                    <td class="p-2 text-center font-semibold border-r border-slate-300" [class]="row.eval.nonVerificatoCount > 0 ? 'text-amber-800 bg-amber-50/70' : 'text-slate-500'">{{ row.eval.nonVerificatoCount }}</td>
                    <td class="p-2 text-center tabular-nums border-r border-slate-300">{{ row.eval.completionPercentage }}%</td>
                    <td class="p-2 border-r border-slate-300 tabular-nums text-[10px]">{{ row.eval.noCodes.join(', ') || (row.eval.nonVerificatoCount > 0 ? 'Verifica incompleta' : 'Nessuno') }}</td>
                    <td class="p-2 text-center text-[11px]" [class]="row.eval.badgeClass">
                      <div class="font-bold">{{ row.eval.levelLabel }}</div>
                      @if (row.eval.definitiveLevelImpossible) {
                        <div class="text-[10px] font-normal mt-0.5 text-amber-900">
                          @if (row.eval.provisionalLevelLabel) {
                            <span>Provv.: {{ row.eval.provisionalLevelLabel }} · </span>
                          }
                          <span>Livello definitivo non attribuibile</span>
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
          }

          @if (included('psa')) {
          <!-- MATRICE DEL RISCHIO A 3 STADI (PSA / ISTISAN 22/32) -->
          <section class="mb-6 pb-5 border-b border-slate-200">
            <div class="flex items-center justify-between mb-2">
              <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900">
                {{ number('psa') }}. VALUTAZIONE DEL RISCHIO A 3 STADI · PIANO DI SICUREZZA DELLE ACQUE (PSA)
              </h2>
              <span class="text-[11px] font-semibold text-slate-600">Rapporti ISTISAN 22/32 · D.Lgs. 18/2023 - 102/2025</span>
            </div>
            <div class="mb-3">
              <app-editable-report-text
                label="Nota introduttiva PSA / ISTISAN 22/32"
                [value]="getReportText('psa.intro', defaultTexts['psa.intro'])"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('psa.intro')"
                textClass="text-[11px] text-slate-600"
                inputClass="text-[11px] text-slate-700"
                (valueChange)="updateReportText('psa.intro', $event, defaultTexts['psa.intro'])"
                (resetValue)="resetReportText('psa.intro')"
              />
            </div>

            @if (included('psa-details')) {
            @if (realThreeStageNodes().length === 0) {
              <div class="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 italic">
                @if (matrixReason(); as reason) { <p class="m-0 whitespace-pre-line">{{ reason }}</p> } @else {
                <app-editable-report-text
                  label="Nota assenza eventi PSA"
                  [value]="getReportText('psa.notaVuota', defaultTexts['psa.notaVuota'])"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('psa.notaVuota')"
                  textClass="text-xs text-slate-600 italic"
                  inputClass="text-xs text-slate-700"
                  (valueChange)="updateReportText('psa.notaVuota', $event, defaultTexts['psa.notaVuota'])"
                  (resetValue)="resetReportText('psa.notaVuota')"
                />
                }
              </div>
            } @else {
              <table class="w-full text-[11px] border border-slate-300 border-collapse mb-3">
                <thead>
                  <tr class="bg-brand-900 border-b border-brand-800 text-white text-left">
                    <th class="p-2 border-r border-slate-300">Evento / Sistema</th>
                    <th class="p-2 text-center border-r border-slate-300">R₀ (Iniziale)</th>
                    <th class="p-2 border-r border-slate-300">Misure &amp; Validazione (Fase 2)</th>
                    <th class="p-2 text-center border-r border-slate-300">R_riv (Rivalutato)</th>
                    <th class="p-2 border-r border-slate-300">Azione di Miglioramento</th>
                    <th class="p-2 text-center">R_att (Previsionale)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200 text-slate-900">
                  @for (nodo of realThreeStageNodes(); track nodo.nodoId) {
                    <tr>
                      <td class="p-2 border-r border-slate-300">
                        <div class="font-bold text-slate-900">{{ nodo.nomeNodo || 'Evento pericoloso' }}</div>
                        <div class="text-[10px] text-slate-600">{{ nodo.eventoPericoloso || nodo.descrizionePericolo || 'Da definire' }}</div>
                      </td>
                      <td class="p-2 text-center border-r border-slate-300 tabular-nums font-bold">
                        <span [class]="getIstisanTextClass(nodo.livelloIniziale)">
                          {{ nodo.rischioIniziale !== null ? nodo.rischioIniziale + '/25 (' + getIstisanLevelShort(nodo.livelloIniziale) + ')' : 'Incompleto' }}
                        </span>
                        @if (nodo.probabilitaIniziale && nodo.gravitaIniziale) {
                          <div class="text-[10px] font-normal text-slate-500">
                            {{ nodo.probabilitaIniziale }} × {{ nodo.gravitaIniziale }}
                          </div>
                        }
                      </td>
                      <td class="p-2 border-r border-slate-300 text-[10px] text-slate-700">
                        <div class="font-semibold text-slate-900">{{ getControlEffLabel(nodo.giudizioEfficaciaMisura) }}</div>
                        <div>{{ nodo.misuraControllo || 'Nessuna misura dichiarata' }}</div>
                        @if (formatNodeEvidences(nodo)) {
                          <div class="text-slate-500 mt-0.5">Evidenze: {{ formatNodeEvidences(nodo) }}</div>
                        }
                      </td>
                      <td class="p-2 text-center border-r border-slate-300 tabular-nums font-bold">
                        <span [class]="getIstisanTextClass(nodo.livelloResiduo)">
                          {{ nodo.rischioResiduo !== null ? nodo.rischioResiduo + '/25 (' + getIstisanLevelShort(nodo.livelloResiduo) + ')' : 'Incompleto' }}
                        </span>
                        @if (nodo.probabilitaRivalutata && nodo.gravitaRivalutata) {
                          <div class="text-[10px] font-normal text-slate-500">
                            {{ nodo.probabilitaRivalutata }} × {{ nodo.gravitaRivalutata }}
                          </div>
                        }
                      </td>
                      <td class="p-2 border-r border-slate-300 text-[10px] text-slate-700">
                        {{ nodo.azioneMiglioramento || 'Da pianificare' }}
                      </td>
                      <td class="p-2 text-center tabular-nums font-bold">
                        <span [class]="getIstisanTextClass(nodo.livelloPostIntervento)">
                          {{ nodo.rischioPostIntervento !== null ? nodo.rischioPostIntervento + '/25 (' + getIstisanLevelShort(nodo.livelloPostIntervento) + ')' : 'Da pianificare' }}
                        </span>
                        @if (nodo.probabilitaPostIntervento && nodo.gravitaPostIntervento) {
                          <div class="text-[10px] font-normal text-slate-500">
                            {{ nodo.probabilitaPostIntervento }} × {{ nodo.gravitaPostIntervento }}
                          </div>
                        }
                        @if (nodo.rischioAttesoNonAncoraRaggiunto && nodo.rischioPostIntervento !== null) {
                          <div class="text-[9px] font-normal text-amber-800">Previsione non raggiunta</div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            }
          </section>
          }

          @if (included('disinfection')) {
          <!-- SEZIONE 8.4: CINETICA DI DISINFEZIONE (se inclusa) -->
          @if (vracuService.data().disinfectionKinetics?.includiNelReport) {
            <section class="mb-6 pb-5 border-b border-slate-200">
              <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-2">
                {{ number('disinfection') }}. RILIEVO CINETICA DI DISINFEZIONE (c × t) E PARAMETRI CHIMICO-FISICI (Sez. 8.4)
              </h2>
              <div class="p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-2 tabular-nums text-[11px]">
                  <div><strong>Agente:</strong> {{ vracuService.data().disinfectionKinetics?.agenteDisinfettante }}</div>
                  <div><strong>Concentrazione c:</strong> {{ vracuService.data().disinfectionKinetics?.concentrazioneResiduo ?? 'non misurata' }}@if (vracuService.data().disinfectionKinetics?.concentrazioneResiduo || vracuService.data().disinfectionKinetics?.concentrazioneResiduo === 0) { mg/L}</div>
                  <div><strong>Tempo contatto t:</strong> {{ vracuService.data().disinfectionKinetics?.tempoContattoMinuti ?? 'non misurato' }}@if (vracuService.data().disinfectionKinetics?.tempoContattoMinuti || vracuService.data().disinfectionKinetics?.tempoContattoMinuti === 0) { min}</div>
                  <div><strong>Prodotto c × t:</strong> {{ vracuService.data().disinfectionKinetics?.datiMancanti ? 'non determinabile' : vracuService.data().disinfectionKinetics?.prodottoCt + ' mg·min/L' }}</div>
                  <div><strong>pH rilevato:</strong> {{ vracuService.data().disinfectionKinetics?.phRilevato ?? 'non misurato' }}</div>
                  <div><strong>Temperatura acqua:</strong> {{ vracuService.data().disinfectionKinetics?.temperaturaAcqua ?? 'non misurata' }}@if (vracuService.data().disinfectionKinetics?.temperaturaAcqua || vracuService.data().disinfectionKinetics?.temperaturaAcqua === 0) { °C}</div>
                  <div><strong>Frazione attiva (HClO):</strong> {{ vracuService.data().disinfectionKinetics?.datiMancanti ? 'non determinabile' : vracuService.data().disinfectionKinetics?.frazioneAcidoIpoclorosoPercentuale + '%' }}</div>
                  <div><strong>Efficacia:</strong> {{ vracuService.data().disinfectionKinetics?.datiMancanti ? 'NON DETERMINABILE' : vracuService.data().disinfectionKinetics?.condizioneInefficaciaRilevata ? 'NON IDONEA' : 'CONFORME' }}</div>
                </div>

                @if (vracuService.data().disinfectionKinetics?.condizioneInefficaciaRilevata) {
                  <div class="p-2 bg-red-50 border border-red-300 rounded text-red-800 text-[11px] mb-1 font-semibold">
                    {{ vracuService.data().disinfectionKinetics?.motivazioneInefficacia }}
                  </div>
                }
                <div class="text-[11px] text-slate-700 italic space-y-1">
                  <strong>Raccomandazione tecnica:</strong>
                  <app-editable-report-text
                    label="Raccomandazione tecnica cinetica disinfezione"
                    [value]="getReportText('sez84.raccomandazione', vracuService.data().disinfectionKinetics?.raccomandazioneAzione || '')"
                    [editMode]="editMode()"
                    [isCustomized]="isOverridden('sez84.raccomandazione')"
                    textClass="text-[11px] text-slate-700 italic"
                    inputClass="text-[11px] text-slate-800"
                    (valueChange)="updateReportText('sez84.raccomandazione', $event, vracuService.data().disinfectionKinetics?.raccomandazioneAzione || '')"
                    (resetValue)="resetReportText('sez84.raccomandazione')"
                  />
                </div>
              </div>
            </section>
          }
          }

          @if (included('sampling') || (included('lead') && leadSamples().length > 0)) {
          <!-- PREVALENZA DEL LOTTO & CAMPIONAMENTO -->
          <section class="mb-6 pb-5 border-b border-slate-200">
            @if (included('sampling')) {
            <div class="flex items-center justify-between mb-2">
              <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900">
                {{ number('sampling') }}. {{ inReports() ? 'PUNTI DI PRELIEVO E REFERTI' : 'PUNTI DI PRELIEVO E PREVALENZA DEL LOTTO' }}
              </h2>
              @if (included('sampling-interpretation') && !inReports()) {
              <span class="text-[11px] font-bold" [class]="vracuService.lotPrevalence().sogliaSuperata ? 'text-red-600' : 'text-emerald-700'">
                {{ vracuService.lotPrevalence().giudizioPrevalenza }}
              </span>
              }
            </div>

            @if (included('sampling-interpretation') && !inReports()) {
            <!-- Prevalenza Summary Badge -->
            <div class="p-2.5 bg-slate-100 rounded border border-slate-300 text-xs flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <strong>Lotto analitico:</strong> {{ vracuService.lotPrevalence().totaleCampioni }} punti campionati |
                <strong>Positivi:</strong> {{ vracuService.lotPrevalence().positiviConta }} |
                <strong>Prevalenza rilevata:</strong> <span class="font-bold">{{ vracuService.lotPrevalence().percentualePositivi }}%</span>
              </div>
              <div>
                <strong>Soglia di allarme applicata:</strong>
                <span class="font-bold tabular-nums">≥ {{ vracuService.lotPrevalence().sogliaAttivazione }}%</span> ({{ vracuService.data().structure.tabellaRiferimento }})
              </div>
            </div>

            }
            @if (inReports()) {
              <p class="mb-3 text-xs text-slate-800">{{ reportsText() }}</p>
            }
            @if (included('sampling-points')) {
            <!-- Sampling table -->
            <table class="w-full text-xs border border-slate-300 border-collapse mb-3">
              <thead>
                <tr class="bg-brand-900 border-b border-brand-800 text-white text-left">
                  <th class="p-1.5 border-r border-slate-300">Punto di prelievo</th>
                  <th class="p-1.5 text-center border-r border-slate-300">Circuito</th>
                  <th class="p-1.5 border-r border-slate-300">Parametro</th>
                  @if (!inReports()) {
                  <th class="p-1.5 border-r border-slate-300">Valore</th>
                  <th class="p-1.5 border-r border-slate-300">Limite</th>
                  <th class="p-1.5 text-center">Esito</th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 text-slate-900">
                @for (row of legionellaSamples(); track row.id) {
                    <tr>
                      <td class="p-1.5 border-r border-slate-300 font-medium">{{ row.puntoPrelievo?.trim() || 'Punto da identificare' }}</td>
                      <td class="p-1.5 text-center border-r border-slate-300 uppercase">{{ row.circuito }}</td>
                      <td class="p-1.5 border-r border-slate-300 tabular-nums text-[11px]">{{ row.parametroRicercato }}</td>
                      @if (!inReports()) {
                      <td class="p-1.5 border-r border-slate-300 font-bold">{{ row.valoreRilevato || 'In analisi' }}</td>
                      <td class="p-1.5 border-r border-slate-300 text-[11px] text-slate-600">{{ row.limiteRiferimento || '—' }}</td>
                      <td class="p-1.5 text-center font-bold text-[11px]"
                          [class]="row.esitoConformita === 'superamento' ? 'text-red-600' : row.esitoConformita === 'conforme' ? 'text-emerald-700' : row.esitoConformita === 'verifica_manuale' ? 'text-amber-700' : 'text-slate-500'">
                        {{ row.esitoConformita === 'verifica_manuale' ? 'VERIFICA MANUALE' : row.esitoConformita ? row.esitoConformita : 'IN ATTESA' }}
                      </td>
                      }
                    </tr>
                }
              </tbody>
            </table>
            }

            }

            @let leadList = leadSamples();
            @let leadEval = vracuService.leadAssessment();
            @if (included('lead') && leadList.length > 0) {
              <div class="mt-4 pt-3 border-t border-slate-200">
                <div class="flex items-center justify-between mb-2">
                  <div class="font-bold text-[11px] text-amber-950 uppercase flex items-center gap-1.5">
                    <mat-icon class="text-xs! text-amber-700">water_drop</mat-icon>
                    <span>{{ number('lead') }}. Campionamento Piombo (Pb) a primo getto ({{ leadEval.criterioNormativo.versione }})</span>
                  </div>
                  @if (!inReports()) {
                  <span class="text-[10px] font-bold tabular-nums px-2 py-0.5 rounded border"
                        [class]="leadEval.esitoGlobale === 'SUPERAMENTO' ? 'bg-red-100 text-red-800 border-red-300' : leadEval.esitoGlobale === 'CONFORME' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : leadEval.esitoGlobale === 'VERIFICA_MANUALE' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-slate-100 text-slate-600 border-slate-200'">
                    {{ leadEval.esitoGlobale === 'SUPERAMENTO' ? 'SUPERAMENTO PIOMBO' : leadEval.esitoGlobale === 'CONFORME' ? 'PIOMBO CONFORME (' + leadEval.criterioNormativo.etichettaLimite + ')' : leadEval.esitoGlobale === 'VERIFICA_MANUALE' ? 'VERIFICA MANUALE' : 'IN ATTESA' }}
                  </span>
                  }
                </div>
                <table class="w-full border-collapse border border-slate-300 text-[10.5px]">
                  <thead>
                    <tr class="bg-amber-50/70 border-b border-slate-300 text-slate-700 text-left">
                      <th class="p-1.5 border-r border-slate-300">Punto di prelievo</th>
                      <th class="p-1.5 text-center border-r border-slate-300 w-16">Circuito</th>
                      <th class="p-1.5 border-r border-slate-300 w-28">Tempo ristagno</th>
                      @if (!inReports()) {
                      <th class="p-1.5 border-r border-slate-300 w-28">Valore <span class="normal-case">(µg/L)</span></th>
                      <th class="p-1.5 border-r border-slate-300 w-24">Limite di legge</th>
                      <th class="p-1.5 text-center w-24">Conformità</th>
                      }
                      <th class="p-1.5">Note / Azioni</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200 text-slate-900">
                    @for (row of leadList; track row.id) {
                        <tr>
                          <td class="p-1.5 border-r border-slate-300 font-medium">{{ row.puntoPrelievo?.trim() || 'Punto da identificare' }}</td>
                          <td class="p-1.5 text-center border-r border-slate-300 uppercase tabular-nums">{{ row.circuito }}</td>
                          <td class="p-1.5 border-r border-slate-300">{{ row.tempoRistagnoOre || '—' }}</td>
                          @if (!inReports()) {
                          <td class="p-1.5 border-r border-slate-300 font-bold" [class.text-red-600]="row.esitoConformita === 'superamento'">{{ row.valoreRilevatoUgL ? row.valoreRilevatoUgL + ' µg/L' : 'In attesa' }}</td>
                          <td class="p-1.5 border-r border-slate-300 text-slate-600">{{ row.limiteUgL || leadEval.criterioNormativo.etichettaLimite }}</td>
                          <td class="p-1.5 text-center font-bold text-[10px]"
                              [class]="row.esitoConformita === 'superamento' ? 'text-red-600' : row.esitoConformita === 'conforme' ? 'text-emerald-700' : row.esitoConformita === 'verifica_manuale' ? 'text-amber-700' : 'text-slate-500'">
                            {{ row.esitoConformita === 'superamento' ? 'SUPERAMENTO' : row.esitoConformita === 'conforme' ? 'CONFORME' : row.esitoConformita === 'verifica_manuale' ? 'VERIFICA MANUALE' : 'IN ATTESA' }}
                          </td>
                          }
                          <td class="p-1.5 text-slate-600 italic">{{ row.noteAzioni || '—' }}</td>
                        </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            <div class="mt-2.5" [class.print:hidden]="!getReportText('sez88.notaCampionamento', '').trim()">
              <app-editable-report-text
                label="Nota integrativa campionamento"
                [value]="getReportText('sez88.notaCampionamento', '')"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('sez88.notaCampionamento')"
                [hideEmptyInPrint]="true"
                placeholder="Clicca per aggiungere note editoriali sul campionamento prima della finalizzazione (opzionale)..."
                textClass="text-[11px] text-slate-700 bg-slate-50 p-2 rounded border border-slate-200"
                inputClass="text-[11px] text-slate-800"
                (valueChange)="updateReportText('sez88.notaCampionamento', $event, '')"
                (resetValue)="resetReportText('sez88.notaCampionamento')"
              />
            </div>
          </section>
          }

          @if (included('components')) {
          <!-- SEZIONE 9: Sintesi per componente (Stato Corretto vs Stato di Fatto) -->
          <section class="mb-6 pb-5 border-b border-slate-200">
            <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-3">
              {{ number('components') }}. Sintesi per componente (Stato di fatto vs Stato corretto — Cap. 8 VRACU)
            </h2>
            <div class="space-y-3">
              @for (comp of schema.section9; track comp.id) {
                @let st = vracuService.data().sez9Components[comp.id];
                @if (st && st.esito && st.esito !== 'non_presente') {
                  <div class="p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                    <div class="flex items-center justify-between mb-1">
                      <strong class="text-slate-950 font-bold uppercase">{{ comp.title }}</strong>
                      <span class="px-2 py-0.5 rounded text-[10px] tabular-nums font-bold uppercase bg-slate-200 text-slate-800">
                        {{ st.esito }}
                      </span>
                    </div>
                    <div class="text-[11px] text-slate-600 mb-1.5 italic">
                      <strong>Stato corretto:</strong> {{ comp.statoCorretto }}
                    </div>
                    <div class="text-xs text-slate-900 bg-white p-2 rounded border border-slate-200 font-medium space-y-1">
                      <strong>Stato di fatto rilevato:</strong>
                      <app-editable-report-text
                        [label]="'Stato di fatto — ' + comp.title"
                        [value]="getSez9StatoDiFatto(comp.id)"
                        [editMode]="editMode()"
                        [isCustomized]="isOverridden('sez9.statoDiFatto.' + comp.id)"
                        textClass="text-xs text-slate-900 font-medium"
                        inputClass="text-xs text-slate-900"
                        (valueChange)="updateReportText('sez9.statoDiFatto.' + comp.id, $event, getSez9DefaultStatoDiFatto(comp.id))"
                        (resetValue)="resetReportText('sez9.statoDiFatto.' + comp.id)"
                      />
                    </div>
                  </div>
                }
              }
            </div>
          </section>
          }

          @if (included('actions')) {
          <!-- AZIONI CORRETTIVE SELEZIONATE PER IL PIANO D'INTERVENTO -->
          <section class="mb-6 pb-5 border-b border-slate-200">
            <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-3">
              {{ number('actions') }}. PIANO D'INTERVENTO · Azioni Correttive Selezionate ({{ reportActions().length }})
            </h2>
            @let selectedActions = reportActions();
            @if (selectedActions.length > 0) {
              <div class="border border-slate-300 rounded overflow-hidden">
                <table class="w-full text-[11px] border-collapse">
                  <thead class="bg-brand-900 text-white font-bold uppercase text-[10px]">
                    <tr>
                      <th class="p-2 border-b border-r border-brand-800 text-left w-24">Codice</th>
                      <th class="p-2 border-b border-r border-brand-800 text-left">Azione Correttiva / Dettaglio</th>
                      <th class="p-2 border-b border-r border-brand-800 text-left w-28">Priorità</th>
                      <th class="p-2 border-b border-r border-brand-800 text-left w-36">Responsabile</th>
                      <th class="p-2 border-b border-brand-800 text-left w-28">Scadenza</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (act of selectedActions; track act.id) {
                      <tr class="border-t border-slate-200 odd:bg-white even:bg-slate-50/70">
                        <td class="p-2 border-r border-slate-200 tabular-nums font-bold text-slate-900 align-top">{{ act.id }}</td>
                        <td class="p-2 border-r border-slate-200 align-top">
                          <div class="font-bold text-slate-900">{{ mitigating(act) ? 'Misura mitigante · ' : '' }}{{ act.title }}</div>
                          @if (act.description && act.description !== act.title) {
                            <div class="text-[10px] text-slate-600 mt-0.5">{{ act.description }}</div>
                          }
                          @if (act.findingRefs?.length) {
                            <div class="text-[10px] text-slate-700 mt-1 whitespace-pre-line">{{ reportActionFindingText(act) }}</div>
                          }
                        </td>
                        <td class="p-2 border-r border-slate-200 align-top font-semibold text-slate-800">{{ act.priorita }}</td>
                        <td class="p-2 border-r border-slate-200 align-top text-slate-700">{{ act.responsabile }}</td>
                        <td class="p-2 align-top text-slate-700">{{ act.scadenza }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="mt-2.5" [class.print:hidden]="!getReportText('azioni.notaPiano', '').trim()">
                <app-editable-report-text
                  label="Nota integrativa piano d'intervento"
                  [value]="getReportText('azioni.notaPiano', '')"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('azioni.notaPiano')"
                  [hideEmptyInPrint]="true"
                  placeholder="Clicca per aggiungere precisazioni sul piano d'intervento (opzionale)..."
                  textClass="text-[11px] text-slate-700 bg-slate-50 p-2 rounded border border-slate-200"
                  inputClass="text-[11px] text-slate-800"
                  (valueChange)="updateReportText('azioni.notaPiano', $event, '')"
                  (resetValue)="resetReportText('azioni.notaPiano')"
                />
              </div>
            } @else {
              <div class="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 italic">
                <app-editable-report-text
                  label="Nota piano d'intervento (nessuna azione selezionata)"
                  [value]="getReportText('azioni.notaVuota', defaultTexts['azioni.notaVuota'])"
                  [editMode]="editMode()"
                  [isCustomized]="isOverridden('azioni.notaVuota')"
                  textClass="text-xs text-slate-600 italic"
                  inputClass="text-xs text-slate-700"
                  (valueChange)="updateReportText('azioni.notaVuota', $event, defaultTexts['azioni.notaVuota'])"
                  (resetValue)="resetReportText('azioni.notaVuota')"
                />
              </div>
            }
          </section>
          }

          @if (included('closure')) {
          <!-- SEZIONE 10: Firme e Chiusura Sopralluogo -->
          <section class="mb-4">
            <h2 class="text-xs font-bold tabular-nums uppercase tracking-wider text-brand-900 mb-3">
              {{ number('closure') }}. Chiusura, sottoscrizione e validazione formale del sopralluogo
            </h2>

            @if (included('closure-notes')) {
            <div class="mb-4 p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1" [class.print:hidden]="!hasAnnotazioniToShow()">
              <strong>Annotazioni conclusive del valutatore:</strong>
              <app-editable-report-text
                label="Annotazioni conclusive del valutatore"
                [value]="getReportText('sez10.annotazioni', vracuService.data().annotazioniLibere || '')"
                [editMode]="editMode()"
                [isCustomized]="isOverridden('sez10.annotazioni')"
                [hideEmptyInPrint]="true"
                placeholder="Clicca per inserire annotazioni conclusive del valutatore da riportare nel report..."
                textClass="mt-1 text-slate-800"
                inputClass="text-xs text-slate-800"
                (valueChange)="updateReportText('sez10.annotazioni', $event, vracuService.data().annotazioniLibere || '')"
                (resetValue)="resetReportText('sez10.annotazioni')"
              />
            </div>

            }
            @if (included('closure-signatures')) {
            <!-- Firme digitali -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-4 pt-4 border-t border-slate-300">
              <!-- Firma Tecnico -->
              <div class="p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                <div class="text-[10px] uppercase font-bold text-slate-500 mb-1">Il Tecnico Incaricato (Valutatore)</div>
                <div class="font-bold text-slate-900">{{ vracuService.data().firme.tecnicoNome || vracuService.data().general.tecnico || '—' }}</div>
                <div class="text-[11px] text-slate-600">Data: {{ vracuService.data().firme.tecnicoData || vracuService.data().general.dataSopralluogo || '—' }}</div>
                @if (vracuService.data().firme.tecnicoFirmaDataUrl) {
                  <div class="mt-2 h-14 border border-slate-300 rounded bg-white flex items-center justify-center p-1">
                    <img [src]="vracuService.data().firme.tecnicoFirmaDataUrl" alt="Firma Tecnico" class="max-h-full max-w-full" referrerpolicy="no-referrer" />
                  </div>
                }
              </div>

              <!-- Firma Referente -->
              <div class="p-3 bg-slate-50 border border-slate-200 rounded text-xs">
                <div class="text-[10px] uppercase font-bold text-slate-500 mb-1">Il Referente in Sito / GIDI (Presa d'atto)</div>
                <div class="font-bold text-slate-900">{{ vracuService.data().firme.referenteNome || vracuService.data().general.referente || '—' }}</div>
                <div class="text-[11px] text-slate-600">Data: {{ vracuService.data().firme.referenteData || vracuService.data().general.dataSopralluogo || '—' }}</div>
                @if (vracuService.data().firme.referenteFirmaDataUrl) {
                  <div class="mt-2 h-14 border border-slate-300 rounded bg-white flex items-center justify-center p-1">
                    <img [src]="vracuService.data().firme.referenteFirmaDataUrl" alt="Firma Referente" class="max-h-full max-w-full" referrerpolicy="no-referrer" />
                  </div>
                }
              </div>
            </div>
            }
          </section>
          }

          <app-congruence-report-preview [chapterNumber]="number('congruence')" />

          <!-- Document Footer -->
          <footer class="mt-8 pt-4 border-t border-slate-300 text-center text-[10px] text-slate-500 tabular-nums">
            <app-editable-report-text
              label="Piè di pagina del report"
              [value]="getReportText('footer.text', defaultTexts['footer.text'])"
              [editMode]="editMode()"
              [isCustomized]="isOverridden('footer.text')"
              [multiline]="false"
              textClass="text-center text-[10px] text-slate-500"
              inputClass="text-[11px] text-slate-700"
              (valueChange)="updateReportText('footer.text', $event, defaultTexts['footer.text'])"
              (resetValue)="resetReportText('footer.text')"
            />
          </footer>
        </article>
      </div>
    </div>
  `,
  styles: [`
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
export class ReportPreviewModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();
  readonly goTo = output<MissingDataTarget>();

  included(id: ReportSectionId): boolean {
    const data = this.vracuService.data();
    return includesReportSection(data, id) && !(id === 'psa' && matrixOmitted(data));
  }

  readonly numbers = computed(() => {
    const data = this.vracuService.data();
    return technicalChapterNumbers(data, 'print', Boolean(data.disinfectionKinetics?.includiNelReport));
  });

  number(id: ReportSectionId): number | undefined {
    return this.numbers().get(id);
  }

  readonly reportActions = computed(() => reportCorrectiveActions(this.vracuService.reportData()));
  mitigating(action: SelectedCorrectiveAction): boolean {
    return isMitigating(action, this.vracuService.finalReview().findings);
  }
  readonly reportActionFindingText = reportActionFindingText;

  readonly inReports = computed(() => resultsInReports(this.vracuService.data()));
  readonly reportsText = computed(() => labReportsText(this.vracuService.data()));
  readonly legionellaSamples = computed(() => this.vracuService.data().legionellaRows.filter(isDocumentedLegionellaSample));
  readonly leadSamples = computed(() => (this.vracuService.data().leadRows ?? []).filter(isDocumentedLeadSample));

  readonly schema = VRACU_SCHEMA;
  readonly defaultTexts = REPORT_DEFAULT_TEXTS;
  readonly Math = Math;

  readonly zoomLevel = signal<number>(1.0);
  readonly editMode = signal<boolean>(false);

  readonly customOverrideCount = computed<number>(() =>
    countReportTextOverrides(this.vracuService.data().reportTextOverrides, 'report')
  );

  toggleEditMode(): void {
    this.editMode.update((v) => !v);
  }

  getReportText(key: string, fallback = ''): string {
    return resolveReportText(this.vracuService.data().reportTextOverrides, 'report', key, fallback);
  }

  isOverridden(key: string): boolean {
    return hasReportTextOverride(this.vracuService.data().reportTextOverrides, 'report', key);
  }

  updateReportText(key: string, value: string, defaultText?: string): void {
    this.vracuService.setReportTextOverride('report', key, value, defaultText);
  }

  resetReportText(key: string): void {
    this.vracuService.resetReportTextOverride('report', key);
  }

  resetAllReportTexts(): void {
    this.vracuService.resetAllReportTextOverrides('report');
  }

  getSez9DefaultStatoDiFatto(compId: string): string {
    const st = this.vracuService.data().sez9Components?.[compId];
    if (st?.statoDiFatto) return st.statoDiFatto;
    return st?.esito === 'rilevato'
      ? 'Rilievo conforme agli standard prescritti.'
      : 'Stato di fatto non ancora compilato.';
  }

  getSez9StatoDiFatto(compId: string): string {
    return this.getReportText('sez9.statoDiFatto.' + compId, this.getSez9DefaultStatoDiFatto(compId));
  }

  hasAnnotazioniToShow(): boolean {
    const text = this.getReportText('sez10.annotazioni', this.vracuService.data().annotazioniLibere || '');
    return text.trim().length > 0;
  }

  increaseZoom(): void {
    if (this.zoomLevel() < 1.3) {
      this.zoomLevel.update((z) => Math.round((z + 0.1) * 10) / 10);
    }
  }

  decreaseZoom(): void {
    if (this.zoomLevel() > 0.7) {
      this.zoomLevel.update((z) => Math.round((z - 0.1) * 10) / 10);
    }
  }

  resetZoom(): void {
    this.zoomLevel.set(1.0);
  }

  printDocument(): void {
    this.vracuService.printReport();
  }

  readonly allegato12SummaryRows = computed(() => [
    { title: 'Acqua Fredda Sanitaria (FR.AF)', eval: this.vracuService.riskAf() },
    { title: 'Acqua Calda Sanitaria (FR.AC)', eval: this.vracuService.riskAc() },
    { title: 'Torri Evaporative (FR.TC)', eval: this.vracuService.riskTc() },
    { title: 'Impianti Aeraulici - UTA (FR.IA)', eval: this.vracuService.riskIa() },
    { title: 'Altri Impianti Idrici (FR.ALTRI)', eval: this.vracuService.riskAltri() }
  ]);

  readonly matrixReason = computed(() => {
    const d = this.vracuService.data();
    return matrixWaived(d) ? matrixReason(d) : '';
  });

  readonly realThreeStageNodes = computed(() =>
    (this.vracuService.data().threeStageRiskNodes || []).filter((n) => !n?.isExample)
  );

  formatState(val: unknown, naKey?: string): string {
    const motivo = naKey ? this.vracuService.data().naMotivi?.[naKey] : undefined;
    return formatFourStateLabel(val, motivo);
  }

  getControlEffLabel(eff: ControlMeasureEffectiveness | null | undefined): string {
    return formatControlEffectivenessLabel(eff);
  }

  getIstisanLevelShort(level: IstisanRiskLevel): string {
    return getIstisanLevelShortCode(level);
  }

  formatNodeEvidences(nodo: { evidenzaDocumentaleMisura?: string; evidenzaStrumentaleMisura?: string }): string {
    return [nodo.evidenzaDocumentaleMisura, nodo.evidenzaStrumentaleMisura]
      .map((s) => (s || '').trim())
      .filter((s) => s.length > 0)
      .join(' · ');
  }

  getIstisanTextClass(level: IstisanRiskLevel): string {
    if (level === 'ELEVATO') return 'text-red-700';
    if (level === 'ALTO') return 'text-orange-700';
    if (level === 'MEDIO') return 'text-amber-700';
    if (level === 'BASSO') return 'text-emerald-700';
    return 'text-slate-600';
  }
}

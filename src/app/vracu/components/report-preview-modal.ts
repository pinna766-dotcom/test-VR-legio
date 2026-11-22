import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { VRACU_SCHEMA } from '../vracu.constants';
import {
  formatControlEffectivenessLabel,
  formatFourStateLabel,
  getIstisanLevelShortCode
} from '../vracu.logic';
import { ControlMeasureEffectiveness, IstisanRiskLevel } from '../vracu.types';

@Component({
  selector: 'app-report-preview-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-50 flex flex-col bg-stone-950/85 backdrop-blur-md animate-fade-in print:bg-white print:p-0">
      <!-- Top Action Bar (hidden when printing) -->
      <header class="flex-shrink-0 bg-stone-900 border-b border-stone-800 text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg print:hidden">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-400">
            <mat-icon>menu_book</mat-icon>
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-xs uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Anteprima Report Finale
              </span>
              <span class="text-xs text-stone-400 hidden sm:inline">A4 Document Simulation</span>
            </div>
            <h2 class="text-base sm:text-lg font-bold text-white tracking-tight truncate max-w-md">
              {{ vracuService.data().general.denominazione || 'Sopralluogo Tecnico VRACU' }}
            </h2>
          </div>
        </div>

        <!-- Controls & Export Actions -->
        <div class="flex items-center gap-2 flex-wrap">
          <!-- Zoom Controls -->
          <div class="hidden md:flex items-center bg-stone-800/80 rounded-lg p-0.5 border border-stone-700 text-xs">
            <button
              type="button"
              (click)="decreaseZoom()"
              [disabled]="zoomLevel() <= 0.75"
              class="px-2 py-1 text-stone-300 hover:text-white disabled:opacity-40"
              title="Riduci zoom"
            >
              <mat-icon class="text-sm leading-none">remove</mat-icon>
            </button>
            <span class="px-2 font-mono text-stone-300 font-medium">{{ Math.round(zoomLevel() * 100) }}%</span>
            <button
              type="button"
              (click)="increaseZoom()"
              [disabled]="zoomLevel() >= 1.3"
              class="px-2 py-1 text-stone-300 hover:text-white disabled:opacity-40"
              title="Aumenta zoom"
            >
              <mat-icon class="text-sm leading-none">add</mat-icon>
            </button>
            <button
              type="button"
              (click)="resetZoom()"
              class="px-2 py-1 text-stone-400 hover:text-white border-l border-stone-700"
              title="Reimposta 100%"
            >
              100%
            </button>
          </div>

          <!-- Stampa Diretta (window.print) -->
          <button
            type="button"
            (click)="printDocument()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all"
            title="Stampa su carta o salva come PDF dal browser"
          >
            <mat-icon class="text-base sm:text-lg">print</mat-icon>
            <span>Stampa / PDF</span>
          </button>

          <!-- Scarica PDF Ufficiale JS -->
          <button
            type="button"
            (click)="vracuService.exportPdf()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs sm:text-sm font-medium transition-all"
            title="Genera file PDF impaginato"
          >
            <mat-icon class="text-base sm:text-lg text-red-400">picture_as_pdf</mat-icon>
            <span class="hidden sm:inline">Scarica PDF</span>
          </button>

          <!-- HTML Autonomo -->
          <button
            type="button"
            (click)="vracuService.exportStandaloneHtml()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs sm:text-sm font-medium transition-all"
            title="Esporta file HTML autonomo consultabile offline su qualsiasi PC"
          >
            <mat-icon class="text-base sm:text-lg text-emerald-400">html</mat-icon>
            <span class="hidden md:inline">Report HTML</span>
          </button>

          <!-- Close Modal -->
          <button
            type="button"
            (click)="closeModal.emit()"
            class="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors ml-1"
            title="Chiudi anteprima"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </header>

      <!-- Main Scrollable Body containing A4 Sheet -->
      <div class="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-stone-900/50 print:p-0 print:overflow-visible print:bg-white">
        <article
          class="bg-white text-stone-900 w-full max-w-[210mm] shadow-2xl p-8 sm:p-12 print:shadow-none print:p-6 print:max-w-none print:w-full transition-transform origin-top"
          [style.transform]="'scale(' + zoomLevel() + ')'"
        >
          <!-- Document Header -->
          <header class="border-b-2 border-stone-900 pb-5 mb-6">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div class="text-[11px] font-mono tracking-widest text-blue-900 font-bold uppercase mb-1">
                  CONSORZIO IMPRESA S.R.L. · PESCHIERA BORROMEO (MI)
                </div>
                <h1 class="text-2xl sm:text-3xl font-black text-stone-950 tracking-tight leading-none mb-2">
                  CHECK LIST DI SOPRALLUOGO — VRACU
                </h1>
                <p class="text-xs sm:text-sm font-medium text-stone-700 leading-snug">
                  Raccolta dati per la Valutazione del Rischio per le Acque destinate al Consumo Umano e del rischio legionellosi
                </p>
              </div>
              <div class="text-right text-xs space-y-1 font-mono text-stone-600 border-l border-stone-300 pl-4">
                <div><strong>Data:</strong> {{ vracuService.data().general.dataSopralluogo || '—' }}</div>
                <div><strong>Inizio/Fine:</strong> {{ vracuService.data().general.oraInizio || '—' }} / {{ vracuService.data().general.oraFine || '—' }}</div>
                <div class="text-[10px] text-stone-500">ID: {{ vracuService.data().surveyId }}</div>
              </div>
            </div>

            <!-- Regulatory references banner -->
            <div class="mt-4 p-2.5 bg-stone-100 rounded border border-stone-300 text-[11px] leading-relaxed text-stone-800">
              <strong>Quadro normativo applicato:</strong>
              D.Lgs. 23 febbraio 2023 n. 18 & <strong>D.Lgs. 19 giugno 2025 n. 102</strong> (sicurezza e potabilità dell'acqua destinata al consumo umano, obblighi GIDI, All. VIII) ·
              Rapporti ISTISAN 22/32 (Linee guida per la valutazione e gestione del rischio) ·
              Accordo Stato-Regioni 7 maggio 2015 e Allegato 12 (fattori di rischio Legionella).
            </div>
          </header>

          <!-- SEZIONE 1: Dati Generali, Committente, Sopralluogo & GIDI -->
          <section class="mb-6 pb-5 border-b border-stone-200">
            <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-3 flex items-center gap-1.5">
              <span>SEZIONE 1 · Dati generali, committente, sopralluogo e identificazione GIDI</span>
            </h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div>
                <span class="text-stone-500 font-medium">Struttura:</span>
                <span class="font-bold text-stone-900 ml-1.5">{{ vracuService.data().general.denominazione || '—' }}</span>
              </div>
              <div>
                <span class="text-stone-500 font-medium">Indirizzo:</span>
                <span class="font-semibold text-stone-900 ml-1.5">{{ vracuService.data().general.indirizzoCompleto || '—' }}</span>
              </div>
              <div>
                <span class="text-stone-500 font-medium">Committente:</span>
                <span class="font-semibold text-stone-900 ml-1.5">{{ vracuService.data().general.committente || '—' }}</span>
              </div>
              <div>
                <span class="text-stone-500 font-medium">Referente in sito:</span>
                <span class="font-semibold text-stone-900 ml-1.5">{{ vracuService.data().general.referente || '—' }}</span>
              </div>
              <div>
                <span class="text-stone-500 font-medium">Tecnico incaricato:</span>
                <span class="font-bold text-stone-900 ml-1.5">{{ vracuService.data().general.tecnico || '—' }}</span>
              </div>
              <div>
                <span class="text-stone-500 font-medium">Circuito valutato:</span>
                <span class="font-semibold text-stone-900 ml-1.5 uppercase">{{ vracuService.data().general.circuitoValutazione }} ({{ vracuService.data().general.circuitoSpecificare || '—' }})</span>
              </div>
            </div>

            <!-- GIDI Highlight Box -->
            <div class="mt-3 p-3 bg-blue-50/70 border border-blue-200 rounded text-xs">
              <div class="font-bold text-blue-950 flex items-center gap-1.5 mb-1">
                <mat-icon class="text-sm">badge</mat-icon>
                <span>Gestore della Distribuzione Idrica Interna (GIDI - D.Lgs. 18/2023 - 102/2025):</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-stone-800">
                <div><strong>Nominativo:</strong> {{ vracuService.data().general.gidi.denominazioneReferente || 'Non designato' }}</div>
                <div><strong>Recapiti:</strong> {{ vracuService.data().general.gidi.recapito || '—' }}</div>
                <div><strong>Ruolo / Nomina:</strong> {{ vracuService.data().general.gidi.ruoloNomina || '—' }} ({{ vracuService.data().general.gidi.attoNomina || '—' }})</div>
              </div>
            </div>
          </section>

          <!-- SEZIONE 2: Identificazione Struttura & Classificazione -->
          @let pInfo = vracuService.priorityClassification();
          <section class="mb-6 pb-5 border-b border-stone-200">
            <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-3">
              SEZIONE 2 · Identificazione della struttura (rif. § 4.4 VRACU · All. VIII D.Lgs. 18/2023 mod. D.Lgs. 102/2025)
            </h2>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
              <div class="p-2 bg-stone-50 border border-stone-200 rounded">
                <div class="text-[10px] text-stone-500 font-medium uppercase">Tipologia</div>
                <div class="font-bold text-stone-900">{{ pInfo.tipologiaStrutturaLabel }}</div>
              </div>
              <div class="p-2 bg-stone-50 border border-stone-200 rounded">
                <div class="text-[10px] text-stone-500 font-medium uppercase">Classe Normativa (All. VIII)</div>
                <div class="font-bold text-blue-900">{{ pInfo.classeLabel }}</div>
                <div class="text-[10px] text-stone-500">{{ pInfo.confermataDaTecnico ? 'Confermata dal tecnico' : 'Da confermare' }}</div>
              </div>
              <div class="p-2 bg-stone-50 border border-stone-200 rounded">
                <div class="text-[10px] text-stone-500 font-medium uppercase">Tabella di Riferimento</div>
                <div class="font-bold text-stone-900">{{ vracuService.data().structure.tabellaRiferimento || 'Non definita' }}</div>
              </div>
              <div class="p-2 bg-stone-50 border border-stone-200 rounded">
                <div class="text-[10px] text-stone-500 font-medium uppercase">Esercizio</div>
                <div class="font-bold text-stone-900 capitalize">{{ vracuService.data().structure.periodoEsercizio === 'annuale' ? 'Annuale' : vracuService.data().structure.periodoEsercizio === 'stagionale' ? 'Stagionale' : formatState(vracuService.data().structure.periodoEsercizio, 'periodoEsercizio') }}</div>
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
              @if (pInfo.motivazioneRegistrata) {
                <div><strong>Motivazione classificazione:</strong> {{ pInfo.motivazioneRegistrata }}</div>
              }
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-stone-700 bg-stone-50 p-2.5 rounded border border-stone-200">
              <div><strong>Locali prioritari:</strong> {{ formatState(vracuService.data().structure.localiPrioritari, 'localiPrioritari') }} ({{ vracuService.data().structure.localiPrioritariQuali || '—' }})</div>
              <div><strong>Utenza fragile:</strong> {{ formatState(vracuService.data().structure.utenzaFragile, 'utenzaFragile') }} ({{ vracuService.data().structure.utenzaFragileQuale || '—' }})</div>
              <div><strong>ReMaF & DM 174/2004:</strong> {{ formatState(vracuService.data().structure.remfa?.conformitaDm174, 'conformitaDm174') }} (Archivio 5 anni: {{ formatState(vracuService.data().structure.remfa?.archiviazione5Anni, 'archiviazione5Anni') }})</div>
            </div>
          </section>

          <!-- SEZIONE 6 & 5: Esito Rischio Allegato 12 LG 7 Maggio 2015 -->
          <section class="mb-6 pb-5 border-b border-stone-200">
            <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-2">
              SEZIONE 6 · Sintesi Esiti Fattori di Rischio (Allegato 12 LG 7 Maggio 2015)
            </h2>
            <p class="text-[11px] text-stone-600 mb-3 italic">
              Il livello si attribuisce separatamente per ciascun impianto; non si effettua la media né la somma tra impianti differenti.
            </p>

            <table class="w-full text-[11px] border border-stone-300 border-collapse mb-4">
              <thead>
                <tr class="bg-stone-100 border-b border-stone-300 text-stone-700 text-left">
                  <th class="p-2 border-r border-stone-300">Impianto Idrico</th>
                  <th class="p-2 text-center border-r border-stone-300">SI</th>
                  <th class="p-2 text-center border-r border-stone-300">NO (+1)</th>
                  <th class="p-2 text-center border-r border-stone-300">N.A.</th>
                  <th class="p-2 text-center border-r border-stone-300">Non verif.</th>
                  <th class="p-2 text-center border-r border-stone-300">Compl.</th>
                  <th class="p-2 border-r border-stone-300">Codici NO</th>
                  <th class="p-2 text-center">Livello / Stato</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-200 text-stone-900">
                @for (row of allegato12SummaryRows(); track row.title) {
                  <tr>
                    <td class="p-2 font-bold border-r border-stone-300">{{ row.title }}</td>
                    <td class="p-2 text-center border-r border-stone-300">{{ row.eval.siCount }}</td>
                    <td class="p-2 text-center font-bold border-r border-stone-300 text-red-600">{{ row.eval.noCount }}</td>
                    <td class="p-2 text-center border-r border-stone-300">{{ row.eval.naCount }}</td>
                    <td class="p-2 text-center font-semibold border-r border-stone-300" [class]="row.eval.nonVerificatoCount > 0 ? 'text-amber-800 bg-amber-50/70' : 'text-stone-500'">{{ row.eval.nonVerificatoCount }}</td>
                    <td class="p-2 text-center font-mono border-r border-stone-300">{{ row.eval.completionPercentage }}%</td>
                    <td class="p-2 border-r border-stone-300 font-mono text-[10px]">{{ row.eval.noCodes.join(', ') || (row.eval.nonVerificatoCount > 0 ? 'Verifica incompleta' : 'Nessuno') }}</td>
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

          <!-- MATRICE DEL RISCHIO A 3 STADI (PSA / ISTISAN 22/32) -->
          <section class="mb-6 pb-5 border-b border-stone-200">
            <div class="flex items-center justify-between mb-2">
              <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900">
                VALUTAZIONE DEL RISCHIO A 3 STADI · PIANO DI SICUREZZA DELLE ACQUE (PSA)
              </h2>
              <span class="text-[11px] font-semibold text-stone-600">Rapporti ISTISAN 22/32 · D.Lgs. 18/2023 - 102/2025</span>
            </div>
            <p class="text-[11px] text-stone-600 mb-3">
              Valutazione per evento pericoloso: Fase 1 Rischio Iniziale (R₀ = P₀ × G₀), Fase 2 Verifica Misure Esistenti con evidenze, Fase 3A Rivalutazione Manuale (R_riv = P_riv × G_riv, senza abbattimenti automatici) e Fase 3B Rischio Atteso Previsionale post-intervento (R_att).
            </p>

            @if (realThreeStageNodes().length === 0) {
              <div class="p-3 bg-stone-50 border border-stone-200 rounded text-xs text-stone-600 italic">
                Nessun evento pericoloso ancora censito nella valutazione a tre stadi. Gli esempi dimostrativi non vengono inclusi nel report reale.
              </div>
            } @else {
              <table class="w-full text-[11px] border border-stone-300 border-collapse mb-3">
                <thead>
                  <tr class="bg-stone-100 border-b border-stone-300 text-stone-800 text-left">
                    <th class="p-2 border-r border-stone-300">Evento / Sistema</th>
                    <th class="p-2 text-center border-r border-stone-300">R₀ (Iniziale)</th>
                    <th class="p-2 border-r border-stone-300">Misure &amp; Validazione (Fase 2)</th>
                    <th class="p-2 text-center border-r border-stone-300">R_riv (Rivalutato)</th>
                    <th class="p-2 border-r border-stone-300">Azione di Miglioramento</th>
                    <th class="p-2 text-center">R_att (Previsionale)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-stone-200 text-stone-900">
                  @for (nodo of realThreeStageNodes(); track nodo.nodoId) {
                    <tr>
                      <td class="p-2 border-r border-stone-300">
                        <div class="font-bold text-stone-900">{{ nodo.nomeNodo || 'Evento pericoloso' }}</div>
                        <div class="text-[10px] text-stone-600">{{ nodo.eventoPericoloso || nodo.descrizionePericolo || 'Da definire' }}</div>
                      </td>
                      <td class="p-2 text-center border-r border-stone-300 font-mono font-bold">
                        <span [class]="getIstisanTextClass(nodo.livelloIniziale)">
                          {{ nodo.rischioIniziale !== null ? nodo.rischioIniziale + '/25 (' + getIstisanLevelShort(nodo.livelloIniziale) + ')' : 'Incompleto' }}
                        </span>
                        @if (nodo.probabilitaIniziale && nodo.gravitaIniziale) {
                          <div class="text-[10px] font-normal text-stone-500">
                            {{ nodo.probabilitaIniziale }} × {{ nodo.gravitaIniziale }}
                          </div>
                        }
                      </td>
                      <td class="p-2 border-r border-stone-300 text-[10px] text-stone-700">
                        <div class="font-semibold text-stone-900">{{ getControlEffLabel(nodo.giudizioEfficaciaMisura) }}</div>
                        <div>{{ nodo.misuraControllo || 'Nessuna misura dichiarata' }}</div>
                        @if (formatNodeEvidences(nodo)) {
                          <div class="text-stone-500 mt-0.5">Evidenze: {{ formatNodeEvidences(nodo) }}</div>
                        }
                      </td>
                      <td class="p-2 text-center border-r border-stone-300 font-mono font-bold">
                        <span [class]="getIstisanTextClass(nodo.livelloResiduo)">
                          {{ nodo.rischioResiduo !== null ? nodo.rischioResiduo + '/25 (' + getIstisanLevelShort(nodo.livelloResiduo) + ')' : 'Incompleto' }}
                        </span>
                        @if (nodo.probabilitaRivalutata && nodo.gravitaRivalutata) {
                          <div class="text-[10px] font-normal text-stone-500">
                            {{ nodo.probabilitaRivalutata }} × {{ nodo.gravitaRivalutata }}
                          </div>
                        }
                      </td>
                      <td class="p-2 border-r border-stone-300 text-[10px] text-stone-700">
                        {{ nodo.azioneMiglioramento || 'Da pianificare' }}
                      </td>
                      <td class="p-2 text-center font-mono font-bold">
                        <span [class]="getIstisanTextClass(nodo.livelloPostIntervento)">
                          {{ nodo.rischioPostIntervento !== null ? nodo.rischioPostIntervento + '/25 (' + getIstisanLevelShort(nodo.livelloPostIntervento) + ')' : 'Da pianificare' }}
                        </span>
                        @if (nodo.probabilitaPostIntervento && nodo.gravitaPostIntervento) {
                          <div class="text-[10px] font-normal text-stone-500">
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
          </section>

          <!-- SEZIONE 8.4: CINETICA DI DISINFEZIONE (se inclusa) -->
          @if (vracuService.data().disinfectionKinetics?.includiNelReport) {
            <section class="mb-6 pb-5 border-b border-stone-200">
              <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-2">
                RILIEVO CINETICA DI DISINFEZIONE (c × t) E PARAMETRI CHIMICO-FISICI (Sez. 8.4)
              </h2>
              <div class="p-3 bg-stone-50 border border-stone-200 rounded text-xs">
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-2 font-mono text-[11px]">
                  <div><strong>Agente:</strong> {{ vracuService.data().disinfectionKinetics?.agenteDisinfettante }}</div>
                  <div><strong>Concentrazione c:</strong> {{ vracuService.data().disinfectionKinetics?.concentrazioneResiduo }} mg/L</div>
                  <div><strong>Tempo contatto t:</strong> {{ vracuService.data().disinfectionKinetics?.tempoContattoMinuti }} min</div>
                  <div><strong>Prodotto c × t:</strong> {{ vracuService.data().disinfectionKinetics?.prodottoCt }} mg·min/L</div>
                  <div><strong>pH rilevato:</strong> {{ vracuService.data().disinfectionKinetics?.phRilevato }}</div>
                  <div><strong>Temperatura acqua:</strong> {{ vracuService.data().disinfectionKinetics?.temperaturaAcqua }} °C</div>
                  <div><strong>Frazione attiva (HClO):</strong> {{ vracuService.data().disinfectionKinetics?.frazioneAcidoIpoclorosoPercentuale }}%</div>
                  <div><strong>Efficacia:</strong> {{ vracuService.data().disinfectionKinetics?.condizioneInefficaciaRilevata ? 'NON IDONEA' : 'CONFORME' }}</div>
                </div>

                @if (vracuService.data().disinfectionKinetics?.condizioneInefficaciaRilevata) {
                  <div class="p-2 bg-red-50 border border-red-300 rounded text-red-800 text-[11px] mb-1 font-semibold">
                    {{ vracuService.data().disinfectionKinetics?.motivazioneInefficacia }}
                  </div>
                }
                <div class="text-[11px] text-stone-700 italic">
                  <strong>Raccomandazione tecnica:</strong> {{ vracuService.data().disinfectionKinetics?.raccomandazioneAzione }}
                </div>
              </div>
            </section>
          }

          <!-- SEZIONE 8.8: PREVALENZA DEL LOTTO & CAMPIONAMENTO -->
          <section class="mb-6 pb-5 border-b border-stone-200">
            <div class="flex items-center justify-between mb-2">
              <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900">
                SEZIONE 8.8 · PUNTI DI PRELIEVO E PREVALENZA DEL LOTTO
              </h2>
              <span class="text-[11px] font-bold" [class]="vracuService.lotPrevalence().sogliaSuperata ? 'text-red-600' : 'text-emerald-700'">
                {{ vracuService.lotPrevalence().giudizioPrevalenza }}
              </span>
            </div>

            <!-- Prevalenza Summary Badge -->
            <div class="p-2.5 bg-stone-100 rounded border border-stone-300 text-xs flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <strong>Lotto analitico:</strong> {{ vracuService.lotPrevalence().totaleCampioni }} punti campionati |
                <strong>Positivi:</strong> {{ vracuService.lotPrevalence().positiviConta }} |
                <strong>Prevalenza rilevata:</strong> <span class="font-bold">{{ vracuService.lotPrevalence().percentualePositivi }}%</span>
              </div>
              <div>
                <strong>Soglia di allarme applicata:</strong>
                <span class="font-bold font-mono">≥ {{ vracuService.lotPrevalence().sogliaAttivazione }}%</span> ({{ vracuService.data().structure.tabellaRiferimento }})
              </div>
            </div>

            <!-- Sampling table -->
            <table class="w-full text-xs border border-stone-300 border-collapse mb-3">
              <thead>
                <tr class="bg-stone-50 border-b border-stone-300 text-stone-700 text-left">
                  <th class="p-1.5 border-r border-stone-300">Punto di prelievo</th>
                  <th class="p-1.5 text-center border-r border-stone-300">Circuito</th>
                  <th class="p-1.5 border-r border-stone-300">Parametro</th>
                  <th class="p-1.5 border-r border-stone-300">Valore</th>
                  <th class="p-1.5 border-r border-stone-300">Limite</th>
                  <th class="p-1.5 text-center">Esito</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-200 text-stone-900">
                @for (row of vracuService.data().legionellaRows; track row.id) {
                  @if (row.puntoPrelievo && row.puntoPrelievo.trim() !== '') {
                    <tr>
                      <td class="p-1.5 border-r border-stone-300 font-medium">{{ row.puntoPrelievo }}</td>
                      <td class="p-1.5 text-center border-r border-stone-300 uppercase">{{ row.circuito }}</td>
                      <td class="p-1.5 border-r border-stone-300 font-mono text-[11px]">{{ row.parametroRicercato }}</td>
                      <td class="p-1.5 border-r border-stone-300 font-bold">{{ row.valoreRilevato || 'In analisi' }}</td>
                      <td class="p-1.5 border-r border-stone-300 text-[11px] text-stone-600">{{ row.limiteRiferimento || '—' }}</td>
                      <td class="p-1.5 text-center font-bold text-[11px]"
                          [class]="row.esitoConformita === 'superamento' ? 'text-red-600' : row.esitoConformita === 'conforme' ? 'text-emerald-700' : row.esitoConformita === 'verifica_manuale' ? 'text-amber-700' : 'text-stone-500'">
                        {{ row.esitoConformita === 'verifica_manuale' ? 'VERIFICA MANUALE' : row.esitoConformita ? row.esitoConformita : 'IN ATTESA' }}
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>

            @let leadList = vracuService.data().leadRows;
            @let leadEval = vracuService.leadAssessment();
            @if (leadList && leadList.length > 0) {
              <div class="mt-4 pt-3 border-t border-stone-200">
                <div class="flex items-center justify-between mb-2">
                  <div class="font-bold text-[11px] text-amber-950 uppercase flex items-center gap-1.5">
                    <mat-icon class="text-xs! text-amber-700">water_drop</mat-icon>
                    <span>8.8.B · Campionamento Piombo (Pb) a primo getto ({{ leadEval.criterioNormativo.versione }})</span>
                  </div>
                  <span class="text-[10px] font-bold font-mono px-2 py-0.5 rounded border"
                        [class]="leadEval.esitoGlobale === 'SUPERAMENTO' ? 'bg-red-100 text-red-800 border-red-300' : leadEval.esitoGlobale === 'CONFORME' ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : leadEval.esitoGlobale === 'VERIFICA_MANUALE' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-stone-100 text-stone-600 border-stone-200'">
                    {{ leadEval.esitoGlobale === 'SUPERAMENTO' ? 'SUPERAMENTO PIOMBO' : leadEval.esitoGlobale === 'CONFORME' ? 'PIOMBO CONFORME (' + leadEval.criterioNormativo.etichettaLimite + ')' : leadEval.esitoGlobale === 'VERIFICA_MANUALE' ? 'VERIFICA MANUALE' : 'IN ATTESA' }}
                  </span>
                </div>
                <table class="w-full border-collapse border border-stone-300 text-[10.5px]">
                  <thead>
                    <tr class="bg-amber-50/70 border-b border-stone-300 text-stone-700 text-left">
                      <th class="p-1.5 border-r border-stone-300">Punto di prelievo</th>
                      <th class="p-1.5 text-center border-r border-stone-300 w-16">Circuito</th>
                      <th class="p-1.5 border-r border-stone-300 w-28">Tempo ristagno</th>
                      <th class="p-1.5 border-r border-stone-300 w-28">Valore <span class="normal-case">(µg/L)</span></th>
                      <th class="p-1.5 border-r border-stone-300 w-24">Limite di legge</th>
                      <th class="p-1.5 text-center w-24">Conformità</th>
                      <th class="p-1.5">Note / Azioni</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-stone-200 text-stone-900">
                    @for (row of vracuService.data().leadRows; track row.id) {
                      @if (row.puntoPrelievo && row.puntoPrelievo.trim() !== '') {
                        <tr>
                          <td class="p-1.5 border-r border-stone-300 font-medium">{{ row.puntoPrelievo }}</td>
                          <td class="p-1.5 text-center border-r border-stone-300 uppercase font-mono">{{ row.circuito }}</td>
                          <td class="p-1.5 border-r border-stone-300">{{ row.tempoRistagnoOre || 'notturno' }}</td>
                          <td class="p-1.5 border-r border-stone-300 font-bold" [class.text-red-600]="row.esitoConformita === 'superamento'">{{ row.valoreRilevatoUgL ? row.valoreRilevatoUgL + ' µg/L' : 'In attesa' }}</td>
                          <td class="p-1.5 border-r border-stone-300 text-stone-600">{{ row.limiteUgL || leadEval.criterioNormativo.etichettaLimite }}</td>
                          <td class="p-1.5 text-center font-bold text-[10px]"
                              [class]="row.esitoConformita === 'superamento' ? 'text-red-600' : row.esitoConformita === 'conforme' ? 'text-emerald-700' : row.esitoConformita === 'verifica_manuale' ? 'text-amber-700' : 'text-stone-500'">
                            {{ row.esitoConformita === 'superamento' ? 'SUPERAMENTO' : row.esitoConformita === 'conforme' ? 'CONFORME' : row.esitoConformita === 'verifica_manuale' ? 'VERIFICA MANUALE' : 'IN ATTESA' }}
                          </td>
                          <td class="p-1.5 text-stone-600 italic">{{ row.noteAzioni || '—' }}</td>
                        </tr>
                      }
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>

          <!-- SEZIONE 9: Sintesi per componente (Stato Corretto vs Stato di Fatto) -->
          <section class="mb-6 pb-5 border-b border-stone-200">
            <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-3">
              SEZIONE 9 · Sintesi per componente (Stato di fatto vs Stato corretto — Cap. 8 VRACU)
            </h2>
            <div class="space-y-3">
              @for (comp of schema.section9; track comp.id) {
                @let st = vracuService.data().sez9Components[comp.id];
                @if (st && st.esito && st.esito !== 'non_presente') {
                  <div class="p-3 bg-stone-50 border border-stone-200 rounded text-xs">
                    <div class="flex items-center justify-between mb-1">
                      <strong class="text-stone-950 font-bold uppercase">{{ comp.title }}</strong>
                      <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-stone-200 text-stone-800">
                        {{ st.esito }}
                      </span>
                    </div>
                    <div class="text-[11px] text-stone-600 mb-1.5 italic">
                      <strong>Stato corretto:</strong> {{ comp.statoCorretto }}
                    </div>
                    <div class="text-xs text-stone-900 bg-white p-2 rounded border border-stone-200 font-medium">
                      <strong>Stato di fatto rilevato:</strong> {{ st.statoDiFatto || (st.esito === 'rilevato' ? 'Rilievo conforme agli standard prescritti.' : 'Stato di fatto non ancora compilato.') }}
                    </div>
                  </div>
                }
              }
            </div>
          </section>

          <!-- AZIONI CORRETTIVE SELEZIONATE PER IL PIANO D'INTERVENTO -->
          <section class="mb-6 pb-5 border-b border-stone-200">
            <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-3">
              PIANO D'INTERVENTO · Azioni Correttive Selezionate ({{ (vracuService.data().selectedCorrectiveActions || []).length }})
            </h2>
            @let selectedActions = vracuService.data().selectedCorrectiveActions || [];
            @if (selectedActions.length > 0) {
              <div class="border border-stone-300 rounded overflow-hidden">
                <table class="w-full text-[11px] border-collapse">
                  <thead class="bg-stone-100 text-stone-700 font-bold uppercase text-[10px]">
                    <tr>
                      <th class="p-2 border-b border-r border-stone-300 text-left w-24">Codice</th>
                      <th class="p-2 border-b border-r border-stone-300 text-left">Azione Correttiva / Dettaglio</th>
                      <th class="p-2 border-b border-r border-stone-300 text-left w-28">Priorità</th>
                      <th class="p-2 border-b border-r border-stone-300 text-left w-36">Responsabile</th>
                      <th class="p-2 border-b border-stone-300 text-left w-28">Scadenza</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (act of selectedActions; track act.id) {
                      <tr class="border-t border-stone-200 odd:bg-white even:bg-stone-50/70">
                        <td class="p-2 border-r border-stone-200 font-mono font-bold text-slate-900 align-top">{{ act.id }}</td>
                        <td class="p-2 border-r border-stone-200 align-top">
                          <div class="font-bold text-slate-900">{{ act.title }}</div>
                          @if (act.description && act.description !== act.title) {
                            <div class="text-[10px] text-stone-600 mt-0.5">{{ act.description }}</div>
                          }
                        </td>
                        <td class="p-2 border-r border-stone-200 align-top font-semibold text-stone-800">{{ act.priorita }}</td>
                        <td class="p-2 border-r border-stone-200 align-top text-stone-700">{{ act.responsabile }}</td>
                        <td class="p-2 align-top text-stone-700">{{ act.scadenza }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <div class="p-3 bg-stone-50 border border-stone-200 rounded text-xs text-stone-600 italic">
                Nessuna azione correttiva selezionata nella sezione dedicata; il report riporta esclusivamente le azioni effettivamente spuntate dal tecnico.
              </div>
            }
          </section>

          <!-- SEZIONE 10: Firme e Chiusura Sopralluogo -->
          <section class="mb-4">
            <h2 class="text-xs font-bold font-mono uppercase tracking-wider text-blue-900 mb-3">
              SEZIONE 10 · Chiusura, sottoscrizione e validazione formale del sopralluogo
            </h2>

            @if (vracuService.data().annotazioniLibere) {
              <div class="mb-4 p-3 bg-stone-50 border border-stone-200 rounded text-xs">
                <strong>Annotazioni conclusive del valutatore:</strong>
                <p class="mt-1 text-stone-800 whitespace-pre-line">{{ vracuService.data().annotazioniLibere }}</p>
              </div>
            }

            <!-- Firme digitali -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-4 pt-4 border-t border-stone-300">
              <!-- Firma Tecnico -->
              <div class="p-3 bg-stone-50 border border-stone-200 rounded text-xs">
                <div class="text-[10px] uppercase font-bold text-stone-500 mb-1">Il Tecnico Incaricato (Valutatore)</div>
                <div class="font-bold text-stone-900">{{ vracuService.data().firme.tecnicoNome || vracuService.data().general.tecnico || '—' }}</div>
                <div class="text-[11px] text-stone-600">Data: {{ vracuService.data().firme.tecnicoData || vracuService.data().general.dataSopralluogo || '—' }}</div>
                @if (vracuService.data().firme.tecnicoFirmaDataUrl) {
                  <div class="mt-2 h-14 border border-stone-300 rounded bg-white flex items-center justify-center p-1">
                    <img [src]="vracuService.data().firme.tecnicoFirmaDataUrl" alt="Firma Tecnico" class="max-h-full max-w-full" referrerpolicy="no-referrer" />
                  </div>
                }
              </div>

              <!-- Firma Referente -->
              <div class="p-3 bg-stone-50 border border-stone-200 rounded text-xs">
                <div class="text-[10px] uppercase font-bold text-stone-500 mb-1">Il Referente in Sito / GIDI (Presa d'atto)</div>
                <div class="font-bold text-stone-900">{{ vracuService.data().firme.referenteNome || vracuService.data().general.referente || '—' }}</div>
                <div class="text-[11px] text-stone-600">Data: {{ vracuService.data().firme.referenteData || vracuService.data().general.dataSopralluogo || '—' }}</div>
                @if (vracuService.data().firme.referenteFirmaDataUrl) {
                  <div class="mt-2 h-14 border border-stone-300 rounded bg-white flex items-center justify-center p-1">
                    <img [src]="vracuService.data().firme.referenteFirmaDataUrl" alt="Firma Referente" class="max-h-full max-w-full" referrerpolicy="no-referrer" />
                  </div>
                }
              </div>
            </div>
          </section>

          <!-- Document Footer -->
          <footer class="mt-8 pt-4 border-t border-stone-300 text-center text-[10px] text-stone-500 font-mono">
            Documento generato con Sistema VRACU · Consorzio Impresa S.r.l. — Peschiera Borromeo (MI) · Copia conforme ai fini della redazione del Documento di Valutazione del Rischio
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

  readonly schema = VRACU_SCHEMA;
  readonly Math = Math;

  readonly zoomLevel = signal<number>(1.0);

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
    window.print();
  }

  readonly allegato12SummaryRows = computed(() => [
    { title: 'Acqua Fredda Sanitaria (FR.AF)', eval: this.vracuService.riskAf() },
    { title: 'Acqua Calda Sanitaria (FR.AC)', eval: this.vracuService.riskAc() },
    { title: 'Torri Evaporative (FR.TC)', eval: this.vracuService.riskTc() },
    { title: 'Impianti Aeraulici - UTA (FR.IA)', eval: this.vracuService.riskIa() },
    { title: 'Altri Impianti Idrici (FR.ALTRI)', eval: this.vracuService.riskAltri() }
  ]);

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

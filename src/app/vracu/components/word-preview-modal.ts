import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { buildWordReportModel, WordReportModel } from '../vracu.word-model';

@Component({
  selector: 'app-word-preview-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm print:static print:bg-white print:p-0">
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
              <span class="text-[11px] text-slate-400 hidden sm:inline font-mono">
                Modello 11 Capitoli · A4
              </span>
            </div>
            <h2 class="text-sm sm:text-base font-bold text-white tracking-tight truncate max-w-md">
              {{ vracuService.data().general.denominazione || 'Valutazione e gestione del rischio Legionella' }}
            </h2>
          </div>
        </div>

        <!-- Controls & Export Actions -->
        <div class="flex items-center gap-2 flex-wrap">
          <!-- Zoom Controls -->
          <div class="hidden md:flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
            <button
              type="button"
              (click)="decreaseZoom()"
              [disabled]="zoomLevel() <= 0.75"
              class="px-2 py-1 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              title="Riduci zoom"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">remove</mat-icon>
            </button>
            <span class="px-2 font-mono text-slate-200 font-medium tabular-nums">{{ zoomPercent() }}%</span>
            <button
              type="button"
              (click)="increaseZoom()"
              [disabled]="zoomLevel() >= 1.25"
              class="px-2 py-1 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              title="Aumenta zoom"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">add</mat-icon>
            </button>
            <button
              type="button"
              (click)="resetZoom()"
              class="px-2 py-1 text-slate-400 hover:text-white border-l border-slate-700 cursor-pointer"
              title="Reimposta 100%"
            >
              100%
            </button>
          </div>

          <!-- Stampa / PDF Browser -->
          <button
            type="button"
            (click)="printDocument()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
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
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer text-xs font-medium"
            title="Chiudi anteprima"
          >
            <mat-icon class="text-lg! w-5! h-5!">close</mat-icon>
            <span class="hidden sm:inline">Chiudi</span>
          </button>
        </div>
      </header>

      <!-- Chapter Quick-Navigation Strip (hidden on print) -->
      <nav class="shrink-0 bg-brand-900/95 border-b border-brand-800 px-4 py-2 flex items-center gap-1.5 overflow-x-auto print:hidden">
        <span class="text-[11px] font-semibold text-sky-200/80 uppercase tracking-wider mr-1 shrink-0">Capitoli:</span>
        @for (nav of chapterLinks; track nav.id) {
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

      <!-- Scrollable A4 Document Canvas -->
      <div class="flex-1 overflow-y-auto p-4 sm:p-8 flex items-start justify-center bg-slate-900/60 print:p-0 print:overflow-visible print:bg-white">
        @let m = model();
        <article
          class="bg-white text-slate-800 w-full max-w-[210mm] h-fit shadow-xl rounded-sm p-6 sm:p-12 print:shadow-none print:p-6 print:max-w-none print:w-full transition-transform origin-top space-y-8"
          [style.transform]="'scale(' + zoomLevel() + ')'"
        >
          <!-- Running Header Simulation -->
          <div class="flex items-center justify-between text-[11px] text-[#0F4C5C] font-semibold border-b border-slate-200 pb-2">
            <span>VRACU · DOCUMENTO TECNICO</span>
            <span>RELAZIONE TECNICA LEGIONELLA — {{ vracuService.data().general.denominazione || 'Struttura in esame' }}</span>
          </div>

          <!-- COPERTINA -->
          <section id="doc-cover" class="space-y-5">
            <div>
              <div class="text-xs font-bold tracking-widest uppercase text-[#0F4C5C] mb-1">
                VRACU / DOCUMENTO TECNICO
              </div>
              <h1 class="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight border-b-2 border-[#0F4C5C] pb-3">
                Valutazione e gestione del rischio Legionella
              </h1>
              <div class="mt-2 text-lg font-medium text-slate-500">Relazione tecnica</div>
              <p class="mt-1 text-sm italic text-[#0F4C5C]">
                Documento tecnico redatto dai rilievi di sopralluogo VRACU · struttura standard in 11 capitoli
              </p>
            </div>

            <!-- Cover Metadata Table -->
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-3 py-2 font-semibold w-[36%] border-r border-slate-700">Dato Identificativo</th>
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
            <div class="p-3.5 bg-sky-50 border border-sky-200 rounded text-xs leading-relaxed text-slate-800">
              <strong class="text-[#0F4C5C]">Natura del documento:</strong>
              Relazione tecnica di valutazione e gestione del rischio Legionella. Non costituisce, da sola, il Documento di Valutazione dei Rischi (DVR) del datore di lavoro ai sensi del D.Lgs. 81/2008.
            </div>
          </section>

          <hr class="border-dashed border-slate-300 print:break-before-page" />

          <!-- INDICE -->
          <section id="doc-indice" class="space-y-4">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">Indice</h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              @for (item of indexEntries; track item.id) {
                <button
                  type="button"
                  (click)="scrollToChapter(item.id)"
                  class="text-left px-2.5 py-1.5 rounded hover:bg-slate-100 text-slate-800 font-medium flex items-center justify-between transition cursor-pointer"
                >
                  <span>{{ item.title }}</span>
                  <mat-icon class="text-sm! w-4! h-4! text-slate-400 print:hidden">arrow_forward</mat-icon>
                </button>
              }
            </div>
            <div class="p-3.5 bg-sky-50 border border-sky-200 rounded text-xs leading-relaxed text-slate-800">
              <strong class="text-[#0F4C5C]">Nota metodologica:</strong>
              I campi e le tabelle della presente relazione sono popolati dinamicamente dai dati verificati in sede di sopralluogo VRACU. Le checklist di campo supportano la raccolta dati ma non sostituiscono il giudizio tecnico del professionista incaricato.
            </div>
          </section>

          <hr class="border-dashed border-slate-300 print:break-before-page" />

          <!-- CAPITOLO 1 -->
          <section id="doc-cap-1" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">1. Premessa e finalità</h2>

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C]">1.1 Premessa</h3>
              <p>La presente relazione documenta l’attività di valutazione e gestione del rischio di esposizione a Legionella associato ai sistemi e alle apparecchiature presenti nella struttura. Il documento organizza le informazioni disponibili, le osservazioni effettuate e le misure di prevenzione e controllo pertinenti, con l’obiettivo di sostenere una gestione consapevole e verificabile.</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">1.2 Scopo della valutazione</h3>
              <p>La valutazione considera le condizioni che possono favorire la presenza e la moltiplicazione di Legionella e la sua diffusione attraverso aerosol o altre modalità pertinenti ai sistemi esaminati. Le conclusioni sono riferite alle evidenze raccolte alla data indicata e alla metodologia esplicitata nel capitolo 6.</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">1.3 Campo di applicazione</h3>
              <p>{{ m.cap1.campoApplicazione }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">1.4 Obiettivi</h3>
              <p>Gli obiettivi sono descrivere i sistemi rilevanti, individuare pericoli ed eventi pericolosi, valutare le misure di controllo, definire priorità e azioni gestionali e indicare le condizioni che rendono necessario aggiornare la valutazione.</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">1.5 Destinatari e responsabilità</h3>
              <p>{{ m.cap1.destinatariResponsabilita }}</p>
            </div>

            <div class="p-3.5 bg-sky-50 border border-sky-200 rounded text-xs leading-relaxed text-slate-800">
              <strong class="text-[#0F4C5C]">Distinzione dal DVR:</strong>
              Questa relazione riguarda la gestione del rischio Legionella della struttura e dei suoi impianti. Il DVR previsto dal D.Lgs. 81/2008 è un documento distinto, la cui elaborazione compete al datore di lavoro e che deve valutare i rischi per la salute e sicurezza dei lavoratori, compresi quelli biologici quando pertinenti.
            </div>
          </section>

          <!-- CAPITOLO 2 -->
          <section id="doc-cap-2" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">2. Riferimenti normativi e documentali</h2>
            <p class="text-xs leading-relaxed text-slate-700">
              I riferimenti seguenti costituiscono la base generale della valutazione. Le disposizioni applicabili sono state verificate rispetto alla specifica struttura e classificazione.
            </p>

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C]">2.1 Riferimenti normativi nazionali</h3>
              <ul class="list-disc pl-5 space-y-1">
                <li>Accordo tra Governo, Regioni e Province autonome del 7 maggio 2015, “Linee guida per la prevenzione ed il controllo della legionellosi”.</li>
                <li>D.Lgs. 9 aprile 2008, n. 81, in particolare gli obblighi generali di valutazione dei rischi e il Titolo X relativo agli agenti biologici.</li>
                <li>D.Lgs. 23 febbraio 2023, n. 18, concernente la qualità delle acque destinate al consumo umano, come modificato e integrato dal D.Lgs. 19 giugno 2025, n. 102.</li>
              </ul>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">2.2 Linee guida e documenti tecnici</h3>
              <ul class="list-disc pl-5 space-y-1">
                <li>Istituto Superiore di Sanità, Rapporti ISTISAN 22/32, linee guida per valutazione e gestione del rischio per la sicurezza dell’acqua nei sistemi di distribuzione idrici interni.</li>
                <li>Disposizioni tecniche regionali e locali applicabili alla tipologia di impianto e attività.</li>
              </ul>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">2.3 Norme tecniche applicabili</h3>
              <p>{{ m.cap2.normeTecnicheApplicabili }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">2.4 Documentazione esaminata</h3>
            </div>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Documento / fonte</th>
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Data o revisione</th>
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

            <div class="p-3.5 bg-sky-50 border border-sky-200 rounded text-xs leading-relaxed text-slate-800">
              <strong class="text-[#0F4C5C]">Applicabilità:</strong>
              La valutazione per la sicurezza dell’acqua ai sensi del D.Lgs. 18/2023 (ISTISAN 22/32) e la valutazione della legionellosi hanno ambiti connessi ma non automaticamente coincidenti: i relativi adempimenti sono trattati in modo distinto e complementare.
            </div>
          </section>

          <!-- CAPITOLO 3 -->
          <section id="doc-cap-3" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">3. Identificazione e descrizione della struttura</h2>

            <h3 class="text-sm font-bold text-[#0F4C5C]">3.1 Dati identificativi</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-3 py-2 font-semibold w-[36%] border-r border-slate-700">Dato</th>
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

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">3.2–3.3 Attività, destinazione d’uso e caratteristiche dell’edificio</h3>
              <p>{{ m.cap3.attivitaEdificio }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">3.4 Utenti e potenziale vulnerabilità</h3>
              <p>{{ m.cap3.utentiVulnerabilita }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">3.5 Modalità e periodo di utilizzo</h3>
              <p>{{ m.cap3.modalitaUtilizzo }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">3.6 Organizzazione e responsabilità</h3>
            </div>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Funzione / ruolo</th>
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Responsabile</th>
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Compito / delega</th>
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
          </section>

          <!-- CAPITOLO 4 -->
          <section id="doc-cap-4" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">4. Descrizione degli impianti idrici e tecnologici</h2>
            <p class="text-xs leading-relaxed text-slate-700">
              La descrizione seguente dettaglia origine, trattamento, produzione, accumulo, distribuzione e punti d’uso dell’acqua nonché gli impianti tecnologici pertinenti.
            </p>
            <div class="p-3.5 bg-sky-50 border border-sky-200 rounded text-xs leading-relaxed text-slate-800">
              <strong class="text-[#0F4C5C]">Regola per sistemi assenti:</strong>
              {{ m.cap4.regolaSistemiAssentiNote }}
            </div>

            <div class="space-y-3">
              @for (sys of m.cap4.sistemi; track sys.code) {
                <div class="p-3 rounded border border-slate-200 bg-slate-50/50 space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="text-sm font-bold text-[#0F4C5C]">{{ sys.title }}</h3>
                    <span [class]="sys.status === 'presente'
                      ? 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800'
                      : sys.status === 'assente'
                      ? 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200 text-slate-700'
                      : 'text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800'">
                      {{ sys.status === 'presente' ? 'Presente' : sys.status === 'assente' ? 'Non applicabile' : 'Da verificare' }}
                    </span>
                  </div>
                  <p class="text-[11px] italic text-slate-500">{{ sys.intro }}</p>
                  <p class="text-xs leading-relaxed text-slate-700">{{ sys.content }}</p>
                </div>
              }
            </div>
          </section>

          <!-- CAPITOLO 5 -->
          <section id="doc-cap-5" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">5. Sopralluogo e acquisizione delle informazioni</h2>

            <h3 class="text-sm font-bold text-[#0F4C5C]">5.1 Data e modalità</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-3 py-2 font-semibold w-[32%] border-r border-slate-700">Aspetto</th>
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

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">5.2 Documentazione acquisita</h3>
              <p>{{ m.cap5.documentazioneAcquisita }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">5.3 Verifiche visive e impiantistiche</h3>
              <p>{{ m.cap5.verificheVisiveImpiantistiche }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">5.4 Rilievi strumentali e misurazioni</h3>
            </div>

            @if (m.cap5.rilieviStrumentali.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse tabular-nums">
                  <thead>
                    <tr class="bg-[#0F293A] text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">ID punto</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Sistema / ubicazione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Parametro</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Valore e unità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Data / ora</th>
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
              <p class="text-xs text-slate-600 italic">Nessuna misura strumentale registrata in Sezione 8 al momento della generazione.</p>
            }

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">5.5 Condizioni di esercizio</h3>
              <p>{{ m.cap5.condizioniEsercizio }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">5.6 Evidenze fotografiche</h3>
              <p>{{ m.cap5.evidenzeFotografiche }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">5.7 Criticità riscontrate</h3>
            </div>

            @if (m.cap5.criticitaRiscontrate.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="bg-[#0F293A] text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">ID</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Evidenza / criticità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Fonte</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Possibile rilevanza</th>
                      <th class="px-2.5 py-2 font-semibold">Approfondimento richiesto</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of m.cap5.criticitaRiscontrate; track $index; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200">{{ c.id }}</td>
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
              <p class="text-xs text-slate-600 italic">Nessuna criticità bloccante o non conformità rilevata nelle sezioni 5, 7 e 8.5.</p>
            }
          </section>

          <!-- CAPITOLO 6 -->
          <section id="doc-cap-6" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">6. Identificazione dei pericoli e valutazione del rischio</h2>

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C]">6.1 Inquadramento del pericolo</h3>
              <p>Legionella può moltiplicarsi in sistemi idrici in condizioni favorevoli (25–42 °C, stasi idrica, presenza di biofilm/sedimenti) e raggiungere le persone soprattutto tramite inalazione di aerosol contaminato.</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">6.2 Sistemi e punti potenzialmente a rischio</h3>
              <p>{{ m.cap6.sistemiPuntiRischio }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">6.3 Fattori di rischio (Allegato 12 LG 7 maggio 2015)</h3>
            </div>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-[11px] border-collapse tabular-nums">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-2 py-2 font-semibold border-r border-slate-700">Impianto</th>
                    <th class="px-2 py-2 font-semibold border-r border-slate-700 text-center">SI</th>
                    <th class="px-2 py-2 font-semibold border-r border-slate-700 text-center">NO (+1)</th>
                    <th class="px-2 py-2 font-semibold border-r border-slate-700 text-center">N.A.</th>
                    <th class="px-2 py-2 font-semibold border-r border-slate-700 text-center">Non verif.</th>
                    <th class="px-2 py-2 font-semibold border-r border-slate-700 text-center">Compl.</th>
                    <th class="px-2 py-2 font-semibold border-r border-slate-700">Codici NO</th>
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
                      <td class="px-2 py-1.5 text-center font-mono text-slate-700 border-r border-slate-200">{{ f.completamentoPercentuale }}%</td>
                      <td class="px-2 py-1.5 font-mono text-slate-700 border-r border-slate-200">{{ f.codiciNo }}</td>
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

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">6.4 Misure preventive esistenti</h3>
              <p>{{ m.cap6.misurePreventiveEsistenti }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">6.5 Metodo e risultato della valutazione</h3>
              <p>{{ m.cap6.metodoRisultatoIntro }}</p>
            </div>

            <!-- Summary ISTISAN Box -->
            <div class="p-3.5 rounded border border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
              <div class="space-y-1 flex-1 min-w-0">
                <div class="font-bold text-slate-900">Sintesi ISTISAN 22/32 · Tabella 6 (Supporto Tecnico)</div>
                <div class="text-slate-700">{{ m.cap6.istisanSummary.worstEventSummary }}</div>
                <div class="text-slate-700">{{ m.cap6.istisanSummary.giudizioSintetico }}</div>
                @if (m.cap6.istisanSummary.isIncompleta) {
                  <div class="p-2 rounded bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold">
                    {{ m.cap6.istisanSummary.livelloLabel }} — {{ m.cap6.istisanSummary.motiviIncompletezza.join(' · ') }}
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
                    <div class="px-3 py-2 bg-[#0F293A] text-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span class="font-bold">{{ idx + 1 }}. {{ row.sistemaComponente }}</span>
                      <span class="px-2 py-0.5 rounded bg-white/15 font-mono text-[10px]">{{ row.statoCompletezza }}</span>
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
                          <td class="px-2.5 py-1.5 text-slate-900 font-mono border-r border-slate-200">P iniziale: {{ row.pIniziale }} · G iniziale: {{ row.gIniziale }}</td>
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
                          <td class="px-2.5 py-1.5 text-slate-900 font-mono border-r border-slate-200">P rivalutata: {{ row.pRivalutata }} · G rivalutata: {{ row.gRivalutata }}</td>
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

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">6.6 Criticità e priorità</h3>
              <p>{{ m.cap6.criticitaPriorita }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">6.7 Rischio residuo e ruolo professionale</h3>
              <p>{{ m.cap6.rischioResiduo }}</p>
            </div>

            <div class="p-3.5 bg-sky-50 border border-sky-200 rounded text-xs leading-relaxed text-slate-800">
              <strong class="text-[#0F4C5C]">Supporto tecnico e responsabilità professionale:</strong>
              {{ m.cap6.istisanSummary.notaMetodologicaIstisan }} L’esito automatico non certifica autonomamente la sicurezza dell’impianto e deve essere verificato dal professionista incaricato.
            </div>
          </section>

          <!-- CAPITOLO 7 -->
          <section id="doc-cap-7" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">7. Indagini analitiche e monitoraggio microbiologico</h2>

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C]">7.1 Finalità</h3>
              <p>Le indagini analitiche integrano la valutazione del rischio e verificano l’efficacia delle misure di controllo; il campionamento non sostituisce la conoscenza dell’impianto né il piano di autocontrollo.</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">7.2–7.4 Piano, punti e modalità di campionamento</h3>
              <p class="p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-800">{{ m.cap7.dimensionamentoCampionamento }}</p>
            </div>

            @if (m.cap7.pianoCampionamento.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="bg-[#0F293A] text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">ID campione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Punto / sistema</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Data e modalità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Analisi richiesta</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Laboratorio</th>
                      <th class="px-2.5 py-2 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of m.cap7.pianoCampionamento; track p.idCampione; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200">{{ p.idCampione }}</td>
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
              <p class="text-xs text-slate-600 italic">Nessun punto di campionamento analitico inserito nel presente verbale.</p>
            }

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">7.5 Metodo analitico</h3>
              <p>{{ m.cap7.metodoAnalitico }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">7.6 Risultati</h3>
            </div>

            @if (m.cap7.risultati.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse tabular-nums">
                  <thead>
                    <tr class="bg-[#0F293A] text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">ID campione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Parametro / metodo</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Risultato e unità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Data rapporto</th>
                      <th class="px-2.5 py-2 font-semibold">Rapporto / Esito</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of m.cap7.risultati; track r.idCampione; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200">{{ r.idCampione }}</td>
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
              <p class="text-xs text-slate-600 italic">Nessun rapporto di prova inserito nella tabella analitica.</p>
            }

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">7.7–7.8 Interpretazione ed esito del monitoraggio</h3>
              <p>{{ m.cap7.interpretazioneEsito }}</p>
            </div>

            @if (m.cap7.assenzaDatiAnalitici) {
              <div class="p-3.5 bg-amber-50 border border-amber-200 rounded text-xs leading-relaxed text-slate-800">
                <strong class="text-amber-900">Assenza di dati analitici:</strong>
                Non sono disponibili risultati analitici riferibili al periodo della presente valutazione. L’assenza di referti non costituisce prova di assenza di Legionella.
              </div>
            }
          </section>

          <!-- CAPITOLO 8 -->
          <section id="doc-cap-8" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">8. Misure di prevenzione e controllo</h2>
            <p class="text-xs leading-relaxed text-slate-700">
              Le misure sono definite in rapporto ai sistemi presenti, allo Stato di Fatto rilevato in Sezione 9 e alla valutazione motivata.
            </p>
            <div class="space-y-3">
              @for (mis of m.cap8.misure; track mis.code) {
                <div class="p-3 rounded border border-slate-200 bg-slate-50/40 space-y-1">
                  <h3 class="text-sm font-bold text-[#0F4C5C]">{{ mis.title }}</h3>
                  <p class="text-[11px] italic text-slate-500">{{ mis.intro }}</p>
                  <p class="text-xs leading-relaxed text-slate-700">{{ mis.description }}</p>
                  <p class="text-[11px] font-medium text-slate-600 pt-0.5">{{ mis.applicabileText }}</p>
                </div>
              }
            </div>
          </section>

          <!-- CAPITOLO 9 -->
          <section id="doc-cap-9" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">9. Piano di gestione e programma degli interventi</h2>

            <h3 class="text-sm font-bold text-[#0F4C5C]">9.1 Misure correttive e preventive</h3>
            @if (m.cap9.misureCorrettive.length > 0) {
              <div class="overflow-x-auto border border-slate-300 rounded">
                <table class="w-full text-[11px] border-collapse">
                  <thead>
                    <tr class="bg-[#0F293A] text-white text-left">
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">ID</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Azione / motivazione</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Priorità</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Responsabile</th>
                      <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Scadenza</th>
                      <th class="px-2.5 py-2 font-semibold">Evidenza di chiusura</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of m.cap9.misureCorrettive; track c.id; let odd = $odd) {
                      <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                        <td class="px-2.5 py-1.5 font-mono font-semibold text-slate-900 border-r border-slate-200">{{ c.id }}</td>
                        <td class="px-2.5 py-1.5 text-slate-800 border-r border-slate-200">{{ c.azioneMotivazione }}</td>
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
              <p class="text-xs text-slate-600 italic">Nessuna azione correttiva selezionata nella checklist delle azioni correttive; mantenere programma ordinario.</p>
            }

            <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">9.2–9.4 Manutenzione, monitoraggio, frequenze</h3>
            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Attività / parametro</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Punto / sistema</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Frequenza e criterio</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700">Responsabile</th>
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

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">9.5–9.6 Anomalie, non conformità e risultati analitici</h3>
              <p>{{ m.cap9.gestioneAnomalie }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">9.7 Responsabilità</h3>
              <p>{{ m.cap9.responsabilita }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">9.8 Registrazioni e conservazione</h3>
              <p>{{ m.cap9.registrazioniConservazione }}</p>
            </div>
          </section>

          <!-- CAPITOLO 10 -->
          <section id="doc-cap-10" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">10. Conclusioni</h2>

            <div class="space-y-2 text-xs leading-relaxed text-slate-700">
              <h3 class="text-sm font-bold text-[#0F4C5C]">10.1 Sintesi delle evidenze</h3>
              <p>{{ m.cap10.sintesiEvidenze }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">10.2 Esito della valutazione</h3>
              <p>{{ m.cap10.esitoValutazione }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">10.3–10.4 Criticità e interventi prioritari</h3>
              <p>{{ m.cap10.criticitaInterventiPrioritari }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">10.5 Aggiornamento della valutazione</h3>
              <p>{{ m.cap10.aggiornamentoValutazione }}</p>

              <h3 class="text-sm font-bold text-[#0F4C5C] pt-1">Approvazione e sottoscrizioni</h3>
            </div>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Ruolo</th>
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Nominativo</th>
                    <th class="px-3 py-2 font-semibold border-r border-slate-700">Data</th>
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
          </section>

          <!-- CAPITOLO 11 -->
          <section id="doc-cap-11" class="space-y-3">
            <h2 class="text-lg font-bold text-[#0F4C5C] border-b border-[#0F4C5C] pb-1.5">11. Allegati</h2>
            <p class="text-xs leading-relaxed text-slate-700">
              Elenco degli allegati disponibili e richiamati nella presente relazione tecnica:
            </p>

            <div class="overflow-x-auto border border-slate-300 rounded">
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr class="bg-[#0F293A] text-white text-left">
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700 w-[12%]">Lettera / ID</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700 w-[34%]">Allegato</th>
                    <th class="px-2.5 py-2 font-semibold border-r border-slate-700 w-[28%]">Riferimento / data</th>
                    <th class="px-2.5 py-2 font-semibold">Stato</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of m.cap11.allegati; track a.lettera; let odd = $odd) {
                    <tr [class]="odd ? 'bg-slate-50 border-t border-slate-200' : 'bg-white border-t border-slate-200'">
                      <td class="px-2.5 py-1.5 font-mono font-bold text-slate-900 border-r border-slate-200">{{ a.lettera }}</td>
                      <td class="px-2.5 py-1.5 font-medium text-slate-800 border-r border-slate-200">{{ a.allegato }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">{{ a.riferimentoData }}</td>
                      <td class="px-2.5 py-1.5 text-slate-700">{{ a.stato }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="space-y-1.5 text-xs text-slate-700 pt-1">
              <h3 class="text-sm font-bold text-[#0F4C5C]">Riferimenti consultati</h3>
              <ul class="list-disc pl-5 space-y-1">
                <li>Ministero della Salute, Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015).</li>
                <li>Istituto Superiore di Sanità, Rapporti ISTISAN 22/32.</li>
                <li>D.Lgs. 23 febbraio 2023, n. 18, D.Lgs. 19 giugno 2025, n. 102 e D.Lgs. 9 aprile 2008, n. 81.</li>
              </ul>
            </div>
          </section>

          <!-- Document Footer Simulation -->
          <footer class="pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
            Relazione tecnica Legionella • {{ m.codiceRevisione }} · Struttura standard in 11 capitoli autopopolata da sopralluogo VRACU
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
export class WordPreviewModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  readonly model = computed<WordReportModel>(() => buildWordReportModel(this.vracuService.data()));
  readonly zoomLevel = signal<number>(1.0);
  readonly zoomPercent = computed(() => Math.round(this.zoomLevel() * 100));
  readonly activeChapter = signal<string>('doc-cover');

  readonly chapterLinks = [
    { id: 'doc-cover', label: 'Copertina' },
    { id: 'doc-indice', label: 'Indice' },
    { id: 'doc-cap-1', label: '1. Premessa' },
    { id: 'doc-cap-2', label: '2. Normativa' },
    { id: 'doc-cap-3', label: '3. Struttura' },
    { id: 'doc-cap-4', label: '4. Impianti' },
    { id: 'doc-cap-5', label: '5. Sopralluogo' },
    { id: 'doc-cap-6', label: '6. Rischi' },
    { id: 'doc-cap-7', label: '7. Analisi' },
    { id: 'doc-cap-8', label: '8. Misure' },
    { id: 'doc-cap-9', label: '9. Piano' },
    { id: 'doc-cap-10', label: '10. Conclusioni' },
    { id: 'doc-cap-11', label: '11. Allegati' }
  ];

  readonly indexEntries = [
    { id: 'doc-cap-1', title: '1. Premessa e finalità' },
    { id: 'doc-cap-2', title: '2. Riferimenti normativi e documentali' },
    { id: 'doc-cap-3', title: '3. Identificazione e descrizione della struttura' },
    { id: 'doc-cap-4', title: '4. Descrizione degli impianti idrici e tecnologici' },
    { id: 'doc-cap-5', title: '5. Sopralluogo e acquisizione delle informazioni' },
    { id: 'doc-cap-6', title: '6. Identificazione dei pericoli e valutazione del rischio' },
    { id: 'doc-cap-7', title: '7. Indagini analitiche e monitoraggio microbiologico' },
    { id: 'doc-cap-8', title: '8. Misure di prevenzione e controllo' },
    { id: 'doc-cap-9', title: '9. Piano di gestione e programma degli interventi' },
    { id: 'doc-cap-10', title: '10. Conclusioni' },
    { id: 'doc-cap-11', title: '11. Allegati' }
  ];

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
    window.print();
  }
}

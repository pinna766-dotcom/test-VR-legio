import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-universal-pc-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-brand-950 text-white px-6 py-4 flex items-center justify-between border-b border-brand-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-sky-500/20 text-sky-300 rounded-xl">
              <mat-icon class="leading-none!">devices</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Utilizza VRACU su qualsiasi PC</h2>
              <p class="text-xs text-sky-200/80">Accesso web universale, installazione Desktop nativa e funzionamento 100% offline</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Chiudi guida PC"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Body -->
        <div class="p-6 overflow-y-auto space-y-6 text-sm text-stone-700 leading-relaxed">
          
          <!-- Banner: Compatibilità Universale -->
          <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
            <mat-icon class="text-emerald-600 mt-0.5">verified_user</mat-icon>
            <div class="text-xs text-emerald-950">
              <div class="font-bold text-emerald-900 uppercase tracking-wider text-[11px] mb-1">
                Zero Configurazione · Compatibilità 100% Cross-Platform
              </div>
              <p>
                VRACU è progettata come Progressive Web App (PWA) moderna. Non richiede installazione di server locali, Python o Node.js:
                è subito pronta e utilizzabile su <strong>Windows 10/11, macOS, Linux, ChromeOS, tablet Surface e iPad</strong> tramite qualsiasi browser standard (Edge, Chrome, Safari, Firefox).
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            <!-- Box 1: Installa come App Desktop su PC -->
            <div class="border border-stone-200 rounded-xl p-4 bg-stone-50/70 hover:bg-stone-50 transition-colors flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-2">
                  <div class="flex items-center gap-2">
                    <span class="p-1.5 bg-blue-100 text-blue-700 rounded-md">
                      <mat-icon class="text-base! leading-none!">desktop_windows</mat-icon>
                    </span>
                    <h3 class="font-bold text-slate-900 text-sm">App Desktop per PC</h3>
                  </div>
                  @if (isPwaInstalled()) {
                    <span class="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-bold">Installata</span>
                  }
                </div>
                <p class="text-xs text-stone-600 mb-3">
                  Installa VRACU sul tuo computer per avere l'icona sul desktop, nel menu Start o nel Dock. Si apre in finestra autonoma a schermo intero.
                </p>
              </div>

              <div>
                @if (canInstallDirectly()) {
                  <button
                    type="button"
                    (click)="triggerInstall()"
                    class="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-sm transition-all cursor-pointer"
                  >
                    <mat-icon class="text-base! leading-none!">install_desktop</mat-icon>
                    Installa Ora su questo PC
                  </button>
                } @else {
                  <div class="p-2.5 bg-white border border-stone-200 rounded-lg text-[11px] text-stone-600">
                    <p class="font-semibold text-slate-800 mb-1">Come installarla dal tuo browser:</p>
                    <ol class="list-decimal ml-4 space-y-0.5">
                      <li>Su <strong>Edge o Chrome</strong>: clicca sull'icona <em>"Installa VRACU"</em> nella barra degli indirizzi in alto a destra.</li>
                      <li>Oppure dal menu del browser (3 puntini): seleziona <em>"App" &rarr; "Installa questo sito come app"</em>.</li>
                    </ol>
                  </div>
                }
              </div>
            </div>

            <!-- Box 2: Accesso Web Immediato & Segnalibro -->
            <div class="border border-stone-200 rounded-xl p-4 bg-stone-50/70 hover:bg-stone-50 transition-colors flex flex-col justify-between">
              <div>
                <div class="flex items-center gap-2 mb-2">
                  <span class="p-1.5 bg-amber-100 text-amber-800 rounded-md">
                    <mat-icon class="text-base! leading-none!">public</mat-icon>
                  </span>
                  <h3 class="font-bold text-slate-900 text-sm">Accesso Diretto via Web</h3>
                </div>
                <p class="text-xs text-stone-600 mb-3">
                  Apri l'app su qualsiasi PC o tablet senza installare nulla digitando l'indirizzo nel browser. Salvalo nei preferiti per ritrovarlo subito.
                </p>
              </div>

              <div>
                <div class="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    readonly
                    [value]="currentUrl()"
                    class="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-md text-[11px] font-mono text-stone-800 select-all"
                  />
                  <button
                    type="button"
                    (click)="copyLink()"
                    class="shrink-0 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <mat-icon class="text-sm! leading-none!">{{ copiedLink() ? 'check' : 'content_copy' }}</mat-icon>
                    {{ copiedLink() ? 'Copiato' : 'Copia' }}
                  </button>
                </div>
                <p class="text-[10px] text-stone-500">
                  Scorciatoia segnalibri: premi <strong>Ctrl + D</strong> (Windows/Linux) o <strong>Cmd + D</strong> (Mac).
                </p>
              </div>
            </div>

            <!-- Box 3: Funzionamento 100% Offline -->
            <div class="border border-stone-200 rounded-xl p-4 bg-stone-50/70 hover:bg-stone-50 transition-colors">
              <div class="flex items-center justify-between mb-2">
                <div class="flex items-center gap-2">
                  <span class="p-1.5 bg-emerald-100 text-emerald-800 rounded-md">
                    <mat-icon class="text-base! leading-none!">wifi_off</mat-icon>
                  </span>
                  <h3 class="font-bold text-slate-900 text-sm">Funziona 100% Offline</h3>
                </div>
                <span
                  class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                  [class]="vracuService.isOnline() ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'"
                >
                  {{ vracuService.isOnline() ? 'Online' : 'Offline' }}
                </span>
              </div>
              <p class="text-xs text-stone-600">
                Nei locali caldaia, vani interrati, cantine o siti senza segnale cellulare, VRACU continua a funzionare perfettamente:
                calcolo dei fattori di rischio, controlli di congruenza, foto e firme vengono salvati in sicurezza nella memoria locale del PC.
              </p>
            </div>

            <!-- Box 4: Passaggio Dati tra PC da Campo e PC Ufficio -->
            <div class="border border-stone-200 rounded-xl p-4 bg-stone-50/70 hover:bg-stone-50 transition-colors">
              <div class="flex items-center gap-2 mb-2">
                <span class="p-1.5 bg-indigo-100 text-indigo-800 rounded-md">
                  <mat-icon class="text-base! leading-none!">sync_alt</mat-icon>
                </span>
                <h3 class="font-bold text-slate-900 text-sm">Trasferimento tra PC</h3>
              </div>
              <p class="text-xs text-stone-600 mb-2">
                Vuoi compilare sul portatile in campo e finalizzare o stampare sul PC fisso dell'ufficio?
              </p>
              <div class="space-y-1 text-[11px] text-stone-700">
                <p><strong>1. Sul PC da campo:</strong> clicca <em>"Esporta JSON"</em> per scaricare il file del sopralluogo.</p>
                <p><strong>2. Trasferimento:</strong> invia il file via email o salvalo su chiavetta USB.</p>
                <p><strong>3. Sul PC dell'ufficio:</strong> apri VRACU e clicca <em>"Importa JSON"</em> per caricare l'intero fascicolo.</p>
              </div>
            </div>

          </div>

          <!-- Azioni Rapide di Esportazione Portabile -->
          <div class="border border-stone-200 rounded-xl p-4 bg-stone-100/60">
            <div class="font-bold text-slate-900 text-xs uppercase tracking-wider mb-3 flex items-center gap-2">
              <mat-icon class="text-base! text-slate-700">folder_zip</mat-icon>
              Esportazioni Autonome per qualsiasi Computer
            </div>
            <div class="flex flex-wrap items-center gap-3">
              <button
                type="button"
                (click)="exportJsonFile()"
                class="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                <mat-icon class="text-sm! leading-none!">download</mat-icon>
                Esporta Fascicolo JSON (.json)
              </button>

              <button
                type="button"
                (click)="exportHtmlFile()"
                class="flex items-center gap-2 px-3.5 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                <mat-icon class="text-sm! leading-none!">html</mat-icon>
                Esporta Report HTML Autonomo (.html)
              </button>

              <button
                type="button"
                (click)="exportPdfFile()"
                class="flex items-center gap-2 px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold transition cursor-pointer"
              >
                <mat-icon class="text-sm! leading-none!">picture_as_pdf</mat-icon>
                Esporta Documento PDF Ufficiale
              </button>
            </div>
          </div>

        </div>

        <!-- Footer -->
        <div class="bg-stone-100 px-6 py-3 border-t border-stone-200 flex justify-between items-center text-xs text-stone-600">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full" [class]="vracuService.isOnline() ? 'bg-emerald-500' : 'bg-amber-500'"></span>
            <span>Stato: {{ vracuService.isOnline() ? 'Connesso alla rete' : 'Modalità Offline attiva' }}</span>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-xs transition cursor-pointer"
          >
            Chiudi
          </button>
        </div>

      </div>
    </div>
  `
})
export class UniversalPcModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  readonly copiedLink = signal<boolean>(false);

  readonly currentUrl = computed<string>(() => {
    if (typeof window !== 'undefined') {
      return window.location.href.split('#')[0];
    }
    return '';
  });

  readonly isPwaInstalled = computed<boolean>(() => {
    return this.vracuService.isPwaInstalled();
  });

  readonly canInstallDirectly = computed<boolean>(() => {
    return this.vracuService.canInstallPwa();
  });

  triggerInstall(): void {
    this.vracuService.promptPwaInstall();
  }

  copyLink(): void {
    const url = this.currentUrl();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        this.copiedLink.set(true);
        setTimeout(() => this.copiedLink.set(false), 2500);
      }).catch(() => {/* Ignore */});
    }
  }

  exportJsonFile(): void {
    this.vracuService.exportDataAsJson();
  }

  exportHtmlFile(): void {
    this.vracuService.exportStandaloneHtml();
  }

  exportPdfFile(): void {
    this.vracuService.exportPdf();
  }
}

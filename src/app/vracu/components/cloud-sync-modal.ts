import { ChangeDetectionStrategy, Component, inject, OnInit, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-cloud-sync-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
        
        <!-- Header -->
        <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <mat-icon class="leading-none!">cloud_sync</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Sincronizzazione & Backup Cloud Multi-Dispositivo</h2>
              <p class="text-xs text-slate-300">Archiviazione remota, backup Google Drive e condivisione sopralluoghi con l'ufficio</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Chiudi finestra sincronizzazione cloud"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Navigation Tabs -->
        <div class="bg-slate-100 border-b border-stone-200 px-6 flex items-center gap-4 text-xs font-semibold">
          <button
            type="button"
            (click)="activeTab.set('cloud_server')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer"
            [class.border-emerald-600]="activeTab() === 'cloud_server'"
            [class.text-emerald-800]="activeTab() === 'cloud_server'"
            [class.border-transparent]="activeTab() !== 'cloud_server'"
            [class.text-stone-600]="activeTab() !== 'cloud_server'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">dns</mat-icon>
            <span>Cloud Server VRACU (Multi-Dispositivo)</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('google_drive')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer"
            [class.border-emerald-600]="activeTab() === 'google_drive'"
            [class.text-emerald-800]="activeTab() === 'google_drive'"
            [class.border-transparent]="activeTab() !== 'google_drive'"
            [class.text-stone-600]="activeTab() !== 'google_drive'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">add_to_drive</mat-icon>
            <span>Google Drive & Cloud Storage</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('backup_json')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer"
            [class.border-emerald-600]="activeTab() === 'backup_json'"
            [class.text-emerald-800]="activeTab() === 'backup_json'"
            [class.border-transparent]="activeTab() !== 'backup_json'"
            [class.text-stone-600]="activeTab() !== 'backup_json'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">file_download</mat-icon>
            <span>Esportazione & Backup File</span>
          </button>
        </div>

        <!-- Tab Body -->
        <div class="p-6 overflow-y-auto flex-1 space-y-6 text-sm text-stone-700 bg-stone-50/40">

          <!-- TAB 1: CLOUD SERVER (Express REST multi-device) -->
          @if (activeTab() === 'cloud_server') {
            <!-- Status Card -->
            <div class="bg-white border border-stone-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full"
                        [class.bg-emerald-500]="vracuService.isOnline()"
                        [class.bg-amber-500]="!vracuService.isOnline()"></span>
                  <h3 class="font-bold text-slate-900 text-sm">
                    Stato Connessione: {{ vracuService.isOnline() ? 'Online · Server Cloud Connesso' : 'Dispositivo Offline' }}
                  </h3>
                </div>
                <p class="text-xs text-stone-500">
                  Permette di sincronizzare i sopralluoghi compilati in campo su tablet e ritrovarli istantaneamente sul PC dell'ufficio per la redazione della relazione tecnica VRACU.
                </p>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="onSyncCurrent()"
                  [disabled]="vracuService.isCloudSyncing() || !vracuService.isOnline()"
                  class="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold rounded-xl text-xs flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!" [class.animate-spin]="vracuService.isCloudSyncing()">
                    {{ vracuService.isCloudSyncing() ? 'refresh' : 'cloud_upload' }}
                  </mat-icon>
                  <span>{{ vracuService.isCloudSyncing() ? 'Sincronizzazione...' : 'Sincronizza Sopralluogo Attuale' }}</span>
                </button>

                <button
                  type="button"
                  (click)="vracuService.fetchCloudSurveys()"
                  class="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl transition-colors cursor-pointer"
                  title="Aggiorna lista dal cloud"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">sync</mat-icon>
                </button>
              </div>
            </div>

            <!-- Cloud Repository List -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h4 class="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                  <mat-icon class="text-sm! w-4! h-4! leading-none! text-emerald-600">folder_shared</mat-icon>
                  Archivio Sopralluoghi Disponibili nel Cloud ({{ vracuService.cloudSurveys().length }})
                </h4>
                <span class="text-[11px] text-stone-400">Condivisi tra tutti i dispositivi</span>
              </div>

              @if (vracuService.cloudSurveys().length === 0) {
                <div class="text-center py-10 px-4 bg-white rounded-xl border border-dashed border-stone-300">
                  <mat-icon class="text-stone-300 text-4xl! w-10! h-10! mb-2">cloud_queue</mat-icon>
                  <p class="text-xs font-semibold text-slate-700">Nessun sopralluogo attualmente archiviato nel Cloud Server</p>
                  <p class="text-xs text-stone-500 mt-1">Clicca su "Sincronizza Sopralluogo Attuale" per caricare la prima valutazione.</p>
                </div>
              } @else {
                <div class="grid grid-cols-1 gap-3">
                  @for (s of vracuService.cloudSurveys(); track s.id) {
                    <div class="bg-white rounded-xl border border-stone-200 p-4 shadow-xs hover:border-emerald-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div class="space-y-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="text-sm font-bold text-slate-900 truncate">{{ s.denominazione }}</span>
                          <span class="text-xs text-stone-400">·</span>
                          <span class="text-xs text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            {{ s.dataSopralluogo || 'Data n.d.' }}
                          </span>
                        </div>
                        <div class="text-xs text-stone-600 flex items-center gap-3 flex-wrap">
                          @if (s.committente) {
                            <span><strong>Committente:</strong> {{ s.committente }}</span>
                          }
                          @if (s.tecnico) {
                            <span><strong>Tecnico:</strong> {{ s.tecnico }}</span>
                          }
                          @if (s.indirizzoCompleto) {
                            <span class="text-stone-500 truncate">{{ s.indirizzoCompleto }}</span>
                          }
                        </div>
                        <p class="text-[11px] text-stone-400">
                          Ultimo aggiornamento cloud: {{ formatTimestamp(s.lastSavedTimestamp) }}
                        </p>
                      </div>

                      <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          (click)="vracuService.loadFromCloud(s.id)"
                          class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                          title="Scarica e apri questo sopralluogo"
                        >
                          <mat-icon class="text-sm! w-4! h-4! leading-none!">cloud_download</mat-icon>
                          <span>Carica</span>
                        </button>

                        <button
                          type="button"
                          (click)="vracuService.deleteFromCloud(s.id)"
                          class="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Elimina dal cloud"
                        >
                          <mat-icon class="text-sm! w-4! h-4! leading-none!">delete</mat-icon>
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- TAB 2: GOOGLE DRIVE & CLOUD STORAGE -->
          @if (activeTab() === 'google_drive') {
            <div class="space-y-5">
              <div class="bg-blue-50/80 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
                <div class="p-2 bg-blue-100 text-blue-700 rounded-lg shrink-0">
                  <mat-icon class="leading-none!">cloud_upload</mat-icon>
                </div>
                <div class="text-xs text-blue-950 space-y-1">
                  <h4 class="font-bold text-blue-900 text-sm">Archiviazione su Google Drive & Servizi Cloud Esterni</h4>
                  <p>
                    Il sistema genera un pacchetto strutturato conforme agli standard di archiviazione documentale VRACU contenente tutti i dati grezzi, le firme digitali dei tecnici, i metadati e la tracciabilità delle revisioni secondo i Rapporti ISTISAN 22/32.
                  </p>
                </div>
              </div>

              <!-- Options Grid -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Package Download -->
                <div class="bg-white border border-stone-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <div class="flex items-center gap-2">
                    <mat-icon class="text-emerald-600">inventory</mat-icon>
                    <h4 class="font-bold text-slate-900 text-sm">1. Pacchetto Google Drive</h4>
                  </div>
                  <p class="text-xs text-stone-600 leading-relaxed">
                    Scarica un file JSON completo con manifest di compatibilità per Google Drive, Google Workspace e cartelle condivise aziendali.
                  </p>
                  <button
                    type="button"
                    (click)="vracuService.exportGoogleDrivePackage()"
                    class="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">download</mat-icon>
                    <span>Scarica Pacchetto per Google Drive</span>
                  </button>
                </div>

                <!-- Direct Drive Access -->
                <div class="bg-white border border-stone-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <div class="flex items-center gap-2">
                    <mat-icon class="text-blue-600">open_in_new</mat-icon>
                    <h4 class="font-bold text-slate-900 text-sm">2. Carica su Google Drive</h4>
                  </div>
                  <p class="text-xs text-stone-600 leading-relaxed">
                    Apri direttamente la cartella Google Drive nel tuo browser e trascina il file di backup appena generato per la condivisione istantanea.
                  </p>
                  <a
                    href="https://drive.google.com/drive/u/0/my-drive"
                    target="_blank"
                    rel="noopener noreferrer"
                    (click)="vracuService.notifyGoogleDriveReady()"
                    class="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer no-underline"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">open_in_new</mat-icon>
                    <span>Apri Google Drive nel Browser</span>
                  </a>
                </div>
              </div>

              <!-- Practical instructions for Dropbox / OneDrive -->
              <div class="bg-white border border-stone-200 rounded-xl p-4 text-xs space-y-2 text-stone-600">
                <h5 class="font-bold text-slate-900 flex items-center gap-1.5">
                  <mat-icon class="text-sm! w-4! h-4! leading-none! text-stone-500">info</mat-icon>
                  Integrazione con Dropbox, OneDrive o Cloud Aziendale
                </h5>
                <p>
                  Il file JSON generato è standardizzato e compatibile con qualsiasi cartella sincronizzata desktop (es. Dropbox, Google Drive per desktop, OneDrive, Nextcloud). È sufficiente salvare il file all'interno della cartella cliente per averlo sempre archiviato e protetto da backup periodico.
                </p>
              </div>
            </div>
          }

          <!-- TAB 3: LOCAL FILE BACKUP -->
          @if (activeTab() === 'backup_json') {
            <div class="space-y-4">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Direct Export -->
                <div class="bg-white border border-stone-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <h4 class="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <mat-icon class="text-emerald-600">file_download</mat-icon>
                    Esportazione JSON Istantanea
                  </h4>
                  <p class="text-xs text-stone-600">
                    Scarica una copia esatta dell'intero sopralluogo in formato JSON nativo VRACU da salvare su chiavetta USB o inviare per email.
                  </p>
                  <button
                    type="button"
                    (click)="vracuService.exportJson()"
                    class="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">download</mat-icon>
                    <span>Esporta File JSON</span>
                  </button>
                </div>

                <!-- Snapshot History trigger -->
                <div class="bg-white border border-stone-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <h4 class="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <mat-icon class="text-indigo-600">history</mat-icon>
                    Storico Snapshot Locali
                  </h4>
                  <p class="text-xs text-stone-600">
                    Visualizza i punti di ripristino automatici salvati nella memoria cache del tuo dispositivo ({{ vracuService.snapshots().length }} salvataggi).
                  </p>
                  <button
                    type="button"
                    (click)="openSnapshotModal()"
                    class="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">restore</mat-icon>
                    <span>Apri Gestione Snapshot</span>
                  </button>
                </div>

                <!-- Excel / OpenDocument Export Card -->
                <div class="bg-white border border-stone-200 rounded-xl p-5 space-y-3 shadow-xs md:col-span-2">
                  <div class="flex items-center gap-2">
                    <mat-icon class="text-emerald-600">table_view</mat-icon>
                    <h4 class="font-bold text-slate-900 text-sm">Modello & Esportazione Excel / OpenDocument (.xlsx / .ods)</h4>
                  </div>
                  <p class="text-xs text-stone-600">
                    Scarica il modello vuoto ufficiale con caselle [ ] e formule per la compilazione sul campo con tablet/PC, oppure esporta tutti i dati del sopralluogo attuale formattati per Microsoft Excel e LibreOffice Calc.
                  </p>
                  <div class="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      (click)="openExcelModal()"
                      class="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                    >
                      <mat-icon class="text-sm! w-4! h-4! leading-none!">table_view</mat-icon>
                      <span>Configura & Scarica Modello / Dati</span>
                    </button>
                    <button
                      type="button"
                      (click)="vracuService.exportExcel({ asTemplate: true, format: 'xlsx' })"
                      class="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <mat-icon class="text-sm! w-4! h-4! leading-none!">download</mat-icon>
                      <span>Modello Vuoto (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      (click)="vracuService.exportExcel({ asTemplate: true, format: 'ods' })"
                      class="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <mat-icon class="text-sm! w-4! h-4! leading-none!">download</mat-icon>
                      <span>Modello Vuoto (.ods)</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }

        </div>

        <!-- Footer -->
        <div class="bg-stone-100 px-6 py-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Autosalvataggio attivo: ultimo salvataggio locale alle {{ vracuService.lastSavedFormatted() }}</span>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>

      </div>
    </div>
  `
})
export class CloudSyncModal implements OnInit {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  readonly activeTab = signal<'cloud_server' | 'google_drive' | 'backup_json'>('cloud_server');

  ngOnInit(): void {
    // Refresh cloud surveys list when opening modal
    this.vracuService.fetchCloudSurveys();
  }

  async onSyncCurrent(): Promise<void> {
    await this.vracuService.syncToCloud();
  }

  openSnapshotModal(): void {
    this.closeModal.emit();
    this.vracuService.isSnapshotModalOpen.set(true);
  }

  openExcelModal(): void {
    this.closeModal.emit();
    this.vracuService.isExcelModalOpen.set(true);
  }

  formatTimestamp(iso: string): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return `${d.toLocaleDateString('it-IT')} ${d.toLocaleTimeString('it-IT')}`;
    } catch {
      return iso;
    }
  }
}

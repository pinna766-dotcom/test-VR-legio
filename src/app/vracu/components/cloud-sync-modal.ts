import { ChangeDetectionStrategy, Component, inject, OnInit, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-cloud-sync-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div class="bg-white rounded-2xl max-w-4xl w-full max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-fade-in">

        <!-- Header -->
        <div class="bg-brand-950 text-white px-3 sm:px-6 py-3 sm:py-4 flex items-center justify-between border-b border-brand-800">
          <div class="flex items-center gap-3">
            <span class="p-2 bg-sky-500/20 text-sky-300 rounded-xl">
              <mat-icon class="leading-none!">{{ vracuService.isOnline() ? 'cloud_sync' : 'cloud_off' }}</mat-icon>
            </span>
            <div>
              <h2 class="text-base font-bold tracking-tight">Persistenza Offline (IndexedDB) &amp; Sincronizzazione Cloud</h2>
              <p class="hidden sm:block text-xs text-sky-200/80">Salvataggio locale affidabile di schede, fotografie e firme canvas con coda di sincronizzazione automatica</p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="min-w-11 min-h-11 shrink-0 text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Chiudi finestra sincronizzazione offline e cloud"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Navigation Tabs -->
        <div class="bg-slate-100 border-b border-slate-200 px-3 sm:px-6 flex items-center gap-4 shrink-0 text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            (click)="activeTab.set('offline_cache')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            [class.border-brand-700]="activeTab() === 'offline_cache'"
            [class.text-brand-900]="activeTab() === 'offline_cache'"
            [class.border-transparent]="activeTab() !== 'offline_cache'"
            [class.text-slate-600]="activeTab() !== 'offline_cache'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">storage</mat-icon>
            <span>Cache Offline (IndexedDB)</span>
            @if (vracuService.pendingSyncCount() > 0) {
              <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold tabular-nums">
                {{ vracuService.pendingSyncCount() }}
              </span>
            }
          </button>

          <button
            type="button"
            (click)="activeTab.set('cloud_server')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            [class.border-brand-700]="activeTab() === 'cloud_server'"
            [class.text-brand-900]="activeTab() === 'cloud_server'"
            [class.border-transparent]="activeTab() !== 'cloud_server'"
            [class.text-slate-600]="activeTab() !== 'cloud_server'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">dns</mat-icon>
            <span>Cloud Server VRACU ({{ vracuService.cloudSurveys().length }})</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('google_drive')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            [class.border-brand-700]="activeTab() === 'google_drive'"
            [class.text-brand-900]="activeTab() === 'google_drive'"
            [class.border-transparent]="activeTab() !== 'google_drive'"
            [class.text-slate-600]="activeTab() !== 'google_drive'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">add_to_drive</mat-icon>
            <span>Google Drive &amp; Cloud Storage</span>
          </button>

          <button
            type="button"
            (click)="activeTab.set('backup_json')"
            class="py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            [class.border-brand-700]="activeTab() === 'backup_json'"
            [class.text-brand-900]="activeTab() === 'backup_json'"
            [class.border-transparent]="activeTab() !== 'backup_json'"
            [class.text-slate-600]="activeTab() !== 'backup_json'"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">file_download</mat-icon>
            <span>Esportazione &amp; Backup File</span>
          </button>
        </div>

        <!-- Tab Body -->
        <div class="p-3 sm:p-6 overflow-y-auto overscroll-contain flex-1 space-y-5 text-sm text-slate-700 bg-slate-50/70">

          <!-- TAB 0: OFFLINE INDEXEDDB STORAGE & SYNC QUEUE -->
          @if (activeTab() === 'offline_cache') {
            <!-- Connectivity & Sync Action Header Card -->
            <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div class="space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0"
                    [class.bg-emerald-500]="vracuService.isOnline()"
                    [class.bg-amber-500]="!vracuService.isOnline()"
                  ></span>
                  <h3 class="font-bold text-slate-900 text-sm m-0">
                    {{ vracuService.isOnline() ? 'Dispositivo Online · Database IndexedDB Attivo' : 'Modalità Offline Attiva · Salvataggio Locale in IndexedDB' }}
                  </h3>
                </div>
                <p class="text-xs text-slate-500 leading-relaxed">
                  Tutti i campi della valutazione VRACU, gli allegati fotografici e le firme su canvas vengono salvati come dati strutturati e blob binari in IndexedDB, al sicuro anche senza connessione di rete o oltre il limite di 5 MB del browser.
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="onSyncPendingQueue()"
                  [disabled]="!vracuService.serverCloudAvailable || vracuService.isCloudSyncing() || !vracuService.isOnline()"
                  class="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!" [class.animate-spin]="vracuService.isCloudSyncing()">
                    {{ vracuService.isCloudSyncing() ? 'refresh' : 'cloud_upload' }}
                  </mat-icon>
                  <span>
                    {{ vracuService.isCloudSyncing() ? 'Sincronizzazione...' : 'Sincronizza Coda Ora' }}
                  </span>
                </button>

                <button
                  type="button"
                  (click)="vracuService.exportOfflinePackage()"
                  class="px-3.5 py-2 bg-brand-800 hover:bg-brand-700 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  title="Esporta l'intero archivio locale IndexedDB con foto e firme incluse"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">archive</mat-icon>
                  <span>Esporta Pacchetto Offline</span>
                </button>
              </div>
            </div>

            <!-- IndexedDB Cache Metrics Grid -->
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <span>Valutazioni</span>
                  <mat-icon class="text-sm! w-4! h-4! text-brand-700">assignment</mat-icon>
                </div>
                <div class="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                  {{ vracuService.storageStats().assessmentsCount }}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {{ vracuService.storageStats().snapshotsCount }} snapshot locali
                </div>
              </div>

              <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <span>Foto (Blob)</span>
                  <mat-icon class="text-sm! w-4! h-4! text-sky-600">photo_library</mat-icon>
                </div>
                <div class="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                  {{ vracuService.storageStats().photosCount }}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {{ formatBytes(vracuService.storageStats().mediaTotalBytes) }} media
                </div>
              </div>

              <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <span>Firme Canvas</span>
                  <mat-icon class="text-sm! w-4! h-4! text-emerald-600">draw</mat-icon>
                </div>
                <div class="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                  {{ vracuService.storageStats().signaturesCount }}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  PNG binarie in cache
                </div>
              </div>

              <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
                <div class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <span>In Coda Sync</span>
                  <mat-icon
                    class="text-sm! w-4! h-4!"
                    [class.text-amber-600]="vracuService.pendingSyncCount() > 0"
                    [class.text-emerald-600]="vracuService.pendingSyncCount() === 0"
                  >
                    {{ vracuService.pendingSyncCount() > 0 ? 'sync_problem' : 'cloud_done' }}
                  </mat-icon>
                </div>
                <div
                  class="mt-1.5 text-xl font-extrabold tabular-nums"
                  [class.text-amber-700]="vracuService.pendingSyncCount() > 0"
                  [class.text-emerald-700]="vracuService.pendingSyncCount() === 0"
                >
                  {{ vracuService.pendingSyncCount() }}
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {{ formatQuotaSummary() }}
                </div>
              </div>
            </div>

            <!-- Auto-Sync on Reconnect Preference -->
            <div class="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-start gap-2.5">
                <mat-icon class="text-brand-700 text-lg! w-5! h-5! mt-0.5">autorenew</mat-icon>
                <div>
                  <div class="text-xs font-bold text-slate-900">Sincronizzazione automatica al ritorno online</div>
                  <p class="text-[11px] text-slate-500 m-0">
                    Quando il dispositivo rientra in copertura di rete, invia automaticamente al server le valutazioni, foto e firme modificate offline.
                  </p>
                </div>
              </div>
              <label class="inline-flex items-center gap-2 cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  [disabled]="!vracuService.serverCloudAvailable"
                  [checked]="vracuService.serverCloudAvailable && vracuService.autoSyncOnReconnect()"
                  (change)="onToggleAutoSync($event)"
                  class="w-4 h-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600 cursor-pointer"
                />
                <span class="text-xs font-semibold text-slate-700">
                  {{ !vracuService.serverCloudAvailable ? 'Non disponibile' : vracuService.autoSyncOnReconnect() ? 'Attiva' : 'Manuale' }}
                </span>
              </label>
            </div>

            <!-- Error Banner if any -->
            @if (vracuService.cloudSyncError()) {
              <div class="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-xs flex items-start gap-2">
                <mat-icon class="text-rose-600 text-base! w-4! h-4! mt-0.5 shrink-0">error_outline</mat-icon>
                <span>{{ vracuService.cloudSyncError() }}</span>
              </div>
            }

            <!-- Offline Sync Queue List -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between">
                <h4 class="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 m-0">
                  <mat-icon class="text-sm! w-4! h-4! leading-none! text-brand-700">queue</mat-icon>
                  Coda di Sincronizzazione Locale ({{ vracuService.pendingSyncCount() }})
                </h4>
                @if (vracuService.lastCloudSyncTimestamp()) {
                  <span class="text-[11px] text-slate-500 tabular-nums">
                    Ultima sync riuscita: {{ formatTimestamp(vracuService.lastCloudSyncTimestamp()) }}
                  </span>
                }
              </div>

              @if (vracuService.pendingSyncQueue().length === 0) {
                <div class="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 text-center space-y-1">
                  <mat-icon class="text-emerald-600 text-3xl! w-8! h-8!">cloud_done</mat-icon>
                  <p class="text-xs font-bold text-emerald-900 m-0">Nessuna modifica in attesa di sincronizzazione</p>
                  <p class="text-[11px] text-emerald-800/80 m-0">
                    Tutte le valutazioni presenti in IndexedDB sono allineate oppure pronte per l'esportazione locale.
                  </p>
                </div>
              } @else {
                <div class="space-y-2">
                  @for (item of vracuService.pendingSyncQueue(); track item.id) {
                    <div class="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div class="min-w-0 space-y-1">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="text-xs font-bold text-slate-900 truncate">{{ item.denominazione }}</span>
                          <span
                            class="px-2 py-0.5 rounded text-[10px] font-bold border"
                            [class.bg-amber-50]="item.status === 'pending'"
                            [class.text-amber-800]="item.status === 'pending'"
                            [class.border-amber-200]="item.status === 'pending'"
                            [class.bg-sky-50]="item.status === 'syncing'"
                            [class.text-sky-800]="item.status === 'syncing'"
                            [class.border-sky-200]="item.status === 'syncing'"
                            [class.bg-rose-50]="item.status === 'error'"
                            [class.text-rose-800]="item.status === 'error'"
                            [class.border-rose-200]="item.status === 'error'"
                          >
                            {{ item.status === 'conflict' ? 'Conflitto di revisione' : item.status === 'error' ? 'Errore (ritenta)' : item.status === 'syncing' ? 'Invio...' : 'In attesa' }}
                          </span>
                        </div>
                        <div class="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap tabular-nums">
                          <span>Aggiornato: {{ formatTimestamp(item.updatedAt) }}</span>
                          <span>· {{ item.photosCount }} foto</span>
                          <span>· {{ item.signaturesCount }} firme</span>
                          @if (item.attempts > 0) {
                            <span>· Tentativi: {{ item.attempts }}</span>
                          }
                        </div>
                        @if (item.status === 'conflict') {
                          <button type="button"
                            (click)="vracuService.resolveCloudConflict(item.surveyId)"
                            [disabled]="vracuService.isCloudSyncing() || !vracuService.isOnline()"
                            class="min-h-11 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-bold text-amber-900 disabled:opacity-50">
                            Conserva entrambe le versioni
                          </button>
                        }
                        @if (item.lastError) {
                          <div class="text-[11px] text-rose-700 font-medium">
                            Dettaglio errore: {{ item.lastError }}
                          </div>
                        }
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
                        <span class="text-[11px] font-mono text-slate-400 tabular-nums">{{ item.operation === 'delete_survey' ? 'DELETE' : 'UPSERT' }}</span>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- TAB 1: CLOUD SERVER (Express REST multi-device) -->
          @if (activeTab() === 'cloud_server') {
            @if (vracuService.cloudSyncError()) {
              <p role="alert" class="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                {{ vracuService.cloudSyncError() }}
              </p>
            }
            @if (!vracuService.cloudAccount()) {
              <form class="space-y-3 rounded-xl border border-slate-200 bg-white p-4" (submit)="signIn($event, cloudUser.value, cloudPassword)">
                <h3 class="font-bold text-slate-900">Accedi all’archivio cloud</h3>
                <p class="text-sm text-slate-600">Usa lo stesso account sul telefono e sul computer. Questo profilo del browser verrà associato a quell’account.</p>
                <label class="block text-xs font-semibold" for="vracu-cloud-user">Account</label>
                <input #cloudUser id="vracu-cloud-user" autocomplete="username" maxlength="100" required
                  class="w-full rounded-lg border border-slate-300 px-3 py-2" />
                <label class="block text-xs font-semibold" for="vracu-cloud-password">Password</label>
                <input #cloudPassword id="vracu-cloud-password" type="password" autocomplete="current-password" maxlength="256" required
                  class="w-full rounded-lg border border-slate-300 px-3 py-2" />
                <button type="submit" [disabled]="vracuService.isCloudSyncing() || !vracuService.isOnline()"
                  class="min-h-11 rounded-xl bg-brand-700 px-4 font-bold text-white disabled:opacity-50">Accedi</button>
              </form>
            } @else {
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-sm font-semibold">Account {{ vracuService.cloudAccount() }}</span>
              <button type="button" class="min-h-11 rounded-lg border border-slate-300 px-3 text-sm" [disabled]="vracuService.isCloudSyncing()"
                (click)="vracuService.signOutOfCloud()">Esci dal cloud</button>
            </div>
            <!-- Status Card -->
            <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <span
                    class="w-2.5 h-2.5 rounded-full"
                    [class.bg-emerald-500]="vracuService.isOnline()"
                    [class.bg-amber-500]="!vracuService.isOnline()"
                  ></span>
                  <h3 class="font-bold text-slate-900 text-sm m-0">
                    Stato Connessione: {{ !vracuService.serverCloudAvailable ? 'Sincronizzazione cloud disattivata' : vracuService.isOnline() ? 'Dispositivo Online' : 'Dispositivo Offline' }}
                  </h3>
                </div>
                <p class="text-xs text-slate-500">
                  I fascicoli restano nel browser. Per trasferirli su un altro dispositivo, esporta e importa un pacchetto offline.
                </p>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="onSyncCurrent()"
                  [disabled]="!vracuService.serverCloudAvailable || vracuService.isCloudSyncing() || !vracuService.isOnline()"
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
                  [disabled]="!vracuService.serverCloudAvailable"
                  class="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
                  title="Aggiorna lista dal cloud"
                  aria-label="Aggiorna lista dal cloud"
                >
                  <mat-icon class="text-sm! w-4! h-4! leading-none!">sync</mat-icon>
                </button>
              </div>
            </div>

            <!-- Cloud Repository List -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h4 class="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <mat-icon class="text-sm! w-4! h-4! leading-none! text-emerald-600">folder_shared</mat-icon>
                  Archivio Sopralluoghi Disponibili nel Cloud ({{ vracuService.cloudSurveys().length }})
                </h4>
                <span class="text-[11px] text-slate-400">Condivisi tra tutti i dispositivi</span>
              </div>

              @if (vracuService.cloudSurveys().length === 0) {
                <div class="text-center py-10 px-4 bg-white rounded-xl border border-dashed border-slate-300">
                  <mat-icon class="text-slate-300 text-4xl! w-10! h-10! mb-2">cloud_queue</mat-icon>
                  <p class="text-xs font-semibold text-slate-700">Nessun sopralluogo attualmente archiviato nel Cloud Server</p>
                  <p class="text-xs text-slate-500 mt-1">Clicca su "Sincronizza Sopralluogo Attuale" per caricare la prima valutazione.</p>
                </div>
              } @else {
                <div class="grid grid-cols-1 gap-3">
                  @for (s of vracuService.cloudSurveys(); track s.id) {
                    <div class="bg-white rounded-xl border border-slate-200 p-4 shadow-xs hover:border-emerald-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div class="space-y-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="text-sm font-bold text-slate-900 truncate">{{ s.denominazione }}</span>
                          <span class="text-xs text-slate-400">·</span>
                          <span class="text-xs text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 tabular-nums">
                            {{ s.dataSopralluogo || 'Data n.d.' }}
                          </span>
                        </div>
                        <div class="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                          @if (s.committente) {
                            <span><strong>Committente:</strong> {{ s.committente }}</span>
                          }
                          @if (s.tecnico) {
                            <span><strong>Tecnico:</strong> {{ s.tecnico }}</span>
                          }
                          @if (s.indirizzoCompleto) {
                            <span class="text-slate-500 truncate">{{ s.indirizzoCompleto }}</span>
                          }
                        </div>
                        <p class="text-[11px] text-slate-400 tabular-nums">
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
                          class="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Elimina dal cloud"
                          aria-label="Elimina dal cloud"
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
          }

          <!-- TAB 2: GOOGLE DRIVE & CLOUD STORAGE -->
          @if (activeTab() === 'google_drive') {
            <div class="space-y-5">
              <div class="bg-sky-50/80 border border-sky-200 rounded-xl p-4 flex items-start gap-3">
                <div class="p-2 bg-sky-100 text-brand-700 rounded-lg shrink-0">
                  <mat-icon class="leading-none!">cloud_upload</mat-icon>
                </div>
                <div class="text-xs text-slate-800 space-y-1">
                  <h4 class="font-bold text-brand-900 text-sm">Archiviazione su Google Drive &amp; Servizi Cloud Esterni</h4>
                  <p>
                    Il sistema genera un pacchetto strutturato conforme agli standard di archiviazione documentale VRACU contenente tutti i dati grezzi, le immagini fotografiche, le firme digitali dei tecnici e la tracciabilità delle revisioni secondo i Rapporti ISTISAN 22/32.
                  </p>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <div class="flex items-center gap-2">
                    <mat-icon class="text-emerald-600">inventory</mat-icon>
                    <h4 class="font-bold text-slate-900 text-sm">1. Pacchetto Google Drive</h4>
                  </div>
                  <p class="text-xs text-slate-600 leading-relaxed">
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

                <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <div class="flex items-center gap-2">
                    <mat-icon class="text-brand-700">open_in_new</mat-icon>
                    <h4 class="font-bold text-slate-900 text-sm">2. Carica su Google Drive</h4>
                  </div>
                  <p class="text-xs text-slate-600 leading-relaxed">
                    Apri direttamente la cartella Google Drive nel tuo browser e trascina il file di backup appena generato per la condivisione istantanea.
                  </p>
                  <a
                    href="https://drive.google.com/drive/u/0/my-drive"
                    target="_blank"
                    rel="noopener noreferrer"
                    (click)="vracuService.notifyGoogleDriveReady()"
                    class="w-full py-2.5 px-4 bg-brand-700 hover:bg-brand-600 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer no-underline"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">open_in_new</mat-icon>
                    <span>Apri Google Drive nel Browser</span>
                  </a>
                </div>
              </div>

              <div class="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-2 text-slate-600">
                <h5 class="font-bold text-slate-900 flex items-center gap-1.5">
                  <mat-icon class="text-sm! w-4! h-4! leading-none! text-slate-500">info</mat-icon>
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
                <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <h4 class="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <mat-icon class="text-emerald-600">file_download</mat-icon>
                    Esportazione JSON Istantanea
                  </h4>
                  <p class="text-xs text-slate-600">
                    Scarica una copia esatta dell'intero sopralluogo (inclusi allegati foto e firme canvas) in formato JSON nativo VRACU.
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

                <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
                  <h4 class="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <mat-icon class="text-brand-700">history</mat-icon>
                    Storico Snapshot Locali
                  </h4>
                  <p class="text-xs text-slate-600 tabular-nums">
                    Visualizza i punti di ripristino automatici salvati in IndexedDB ({{ vracuService.snapshots().length }} salvataggi).
                  </p>
                  <button
                    type="button"
                    (click)="openSnapshotModal()"
                    class="w-full py-2 bg-brand-700 hover:bg-brand-600 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <mat-icon class="text-sm! w-4! h-4! leading-none!">restore</mat-icon>
                    <span>Apri Gestione Snapshot</span>
                  </button>
                </div>

                <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs md:col-span-2">
                  <div class="flex items-center gap-2">
                    <mat-icon class="text-emerald-600">table_view</mat-icon>
                    <h4 class="font-bold text-slate-900 text-sm">Modello &amp; Esportazione Excel / OpenDocument (.xlsx / .ods)</h4>
                  </div>
                  <p class="text-xs text-slate-600">
                    Scarica il modello vuoto ufficiale con caselle [ ] e formule per la compilazione sul campo con tablet/PC, oppure esporta tutti i dati del sopralluogo attuale formattati per Microsoft Excel e LibreOffice Calc.
                  </p>
                  <div class="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      (click)="openExcelModal()"
                      class="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                    >
                      <mat-icon class="text-sm! w-4! h-4! leading-none!">table_view</mat-icon>
                      <span>Configura &amp; Scarica Modello / Dati</span>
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
                      class="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-brand-800 border border-sky-300 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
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
        <div class="bg-slate-100 px-6 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 gap-3 flex-wrap">
          <div class="flex items-center gap-2 tabular-nums">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>IndexedDB attivo · Ultimo salvataggio locale: {{ vracuService.lastSavedFormatted() }}</span>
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

  readonly activeTab = signal<'offline_cache' | 'cloud_server' | 'google_drive' | 'backup_json'>('offline_cache');

  ngOnInit(): void {
    void this.vracuService.refreshOfflineStorageStats(false);
    if (this.vracuService.isOnline()) {
      void this.vracuService.fetchCloudSurveys();
    }
  }

  async signIn(event: Event, account: string, passwordInput: HTMLInputElement): Promise<void> {
    event.preventDefault();
    const password = passwordInput.value;
    passwordInput.value = '';
    await this.vracuService.signInToCloud(account.trim(), password);
  }

  async onSyncCurrent(): Promise<void> {
    await this.vracuService.syncToCloud();
  }

  async onSyncPendingQueue(): Promise<void> {
    await this.vracuService.syncPendingQueueNow(false);
  }

  onToggleAutoSync(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    void this.vracuService.setAutoSyncOnReconnect(checked);
  }

  openSnapshotModal(): void {
    this.closeModal.emit();
    this.vracuService.isSnapshotModalOpen.set(true);
  }

  openExcelModal(): void {
    this.closeModal.emit();
    this.vracuService.isExcelModalOpen.set(true);
  }

  formatBytes(bytes: number | null | undefined): string {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  formatQuotaSummary(): string {
    const stats = this.vracuService.storageStats();
    if (stats.estimatedUsageBytes !== null && stats.estimatedQuotaBytes !== null && stats.estimatedQuotaBytes > 0) {
      return `${this.formatBytes(stats.estimatedUsageBytes)} usati`;
    }
    return stats.persistedGranted ? 'Archivio persistente' : 'Cache locale pronta';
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

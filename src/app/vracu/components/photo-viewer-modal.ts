import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-photo-viewer-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (vracuService.activePhoto(); as photo) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
        <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-fade-in">
          
          <!-- Header -->
          <div class="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
            <div class="flex items-center gap-3">
              <span class="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
                <mat-icon class="leading-none!">photo_camera</mat-icon>
              </span>
              <div>
                <h2 class="text-base font-bold tracking-tight">Rilievo Fotografico in Sito</h2>
                <p class="text-xs text-slate-300">Acquisita {{ photo.timestamp }}</p>
              </div>
            </div>
            <button
              type="button"
              (click)="closeModal.emit()"
              class="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Chiudi visualizzatore"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <!-- Content -->
          <div class="p-6 overflow-y-auto flex-1 flex flex-col md:flex-row gap-6">
            <!-- Image Frame -->
            <div class="flex-1 bg-stone-900 rounded-xl overflow-hidden flex items-center justify-center min-h-[280px]">
              <img
                [src]="photo.dataUrl"
                alt="Rilievo fotografico"
                class="max-w-full max-h-[450px] object-contain"
                referrerpolicy="no-referrer"
              />
            </div>

            <!-- Details & Caption Editor -->
            <div class="w-full md:w-80 flex flex-col justify-between">
              <div class="space-y-4 text-xs">
                <div>
                  <label class="block font-bold text-slate-800 uppercase tracking-wider mb-1 text-[11px]">
                    Componente o Riferimento
                  </label>
                  <input
                    type="text"
                    [value]="photo.componentLabel"
                    (input)="onUpdateComponent($event, photo.id)"
                    placeholder="Es. Bollitore ACS 1, Fondo accumulo, Rompigetto doccia"
                    class="w-full p-2.5 border border-stone-300 rounded-lg text-slate-900 bg-stone-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label class="block font-bold text-slate-800 uppercase tracking-wider mb-1 text-[11px]">
                    Sezione Associata
                  </label>
                  <select
                    [value]="photo.sectionRef"
                    (change)="onUpdateSection($event, photo.id)"
                    class="w-full p-2.5 border border-stone-300 rounded-lg text-slate-900 bg-stone-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="generale">Generale / Inquadramento</option>
                    <option value="sez1">Sez. 1 · Dati generali e sopralluogo</option>
                    <option value="sez7_A">Sez. 7.A · Consegna e rete AFS</option>
                    <option value="sez7_B">Sez. 7.B · Produzione e ricircolo ACS</option>
                    <option value="sez7_C">Sez. 7.C · Trattamento filtri e addolcitori</option>
                    <option value="sez7_D">Sez. 7.D · Terminali e docce</option>
                    <option value="sez7_E">Sez. 7.E · UTA e torri evaporative</option>
                    <option value="sez7_F">Sez. 7.F · Gestione e registri</option>
                    <option value="sez9">Sez. 9 · Stato di fatto componenti</option>
                  </select>
                </div>

                <div>
                  <label class="block font-bold text-slate-800 uppercase tracking-wider mb-1 text-[11px]">
                    Didascalia / Stato Rilevato
                  </label>
                  <textarea
                    rows="4"
                    [value]="photo.caption"
                    (input)="onUpdateCaption($event, photo.id)"
                    placeholder="Descrivi l'anomalia o lo stato conforme osservato in sito..."
                    class="w-full p-2.5 border border-stone-300 rounded-lg text-slate-900 bg-stone-50 focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs"
                  ></textarea>
                </div>
              </div>

              <!-- Delete Button -->
              <div class="pt-4 border-t border-stone-200 mt-4">
                <button
                  type="button"
                  (click)="deletePhoto(photo.id)"
                  class="w-full py-2 px-3 text-red-600 hover:bg-red-50 border border-red-200 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <mat-icon class="text-sm! w-4! h-4!">delete</mat-icon>
                  <span>Elimina questa foto</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="bg-slate-50 border-t border-stone-200 px-6 py-3 flex items-center justify-end">
            <button
              type="button"
              (click)="closeModal.emit()"
              class="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-lg text-xs transition-colors cursor-pointer"
            >
              Chiudi e Salva
            </button>
          </div>

        </div>
      </div>
    }
  `
})
export class PhotoViewerModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();

  onUpdateCaption(event: Event, id: string): void {
    const val = (event.target as HTMLTextAreaElement).value;
    this.vracuService.updatePhotoCaption(id, val);
  }

  onUpdateComponent(event: Event, id: string): void {
    const val = (event.target as HTMLInputElement).value;
    const current = this.vracuService.activePhoto();
    this.vracuService.updatePhotoCaption(id, current?.caption || '', current?.sectionRef, val);
  }

  onUpdateSection(event: Event, id: string): void {
    const val = (event.target as HTMLSelectElement).value;
    const current = this.vracuService.activePhoto();
    this.vracuService.updatePhotoCaption(id, current?.caption || '', val, current?.componentLabel);
  }

  deletePhoto(id: string): void {
    this.vracuService.openConfirmModal({
      title: 'Elimina Fotografia',
      message: 'Sei sicuro di voler eliminare questa fotografia dal fascicolo?',
      confirmLabel: 'Elimina Foto',
      isDanger: true,
      onConfirm: () => {
        this.vracuService.removePhoto(id);
        this.closeModal.emit();
      }
    });
  }
}

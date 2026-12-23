import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import type { FourState, WorkerExposure, WorkerJob } from '../vracu.types';
import { emptyJob, workerExposure } from '../vracu.workers';

type TextKey = 'datoreLavoro' | 'rspp' | 'medicoCompetente' | 'rls' | 'dvrRiferimento';

/** Sez. 2 · dati forniti dal datore di lavoro (D.Lgs. 81/2008, art. 271). Alimenta il § 8.5; nulla è precompilato. */
@Component({
  selector: 'app-worker-exposure-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <details id="field-lavoratori" class="rounded-xl border border-slate-200 bg-slate-50 text-xs">
      <summary class="cursor-pointer px-4 py-3 font-bold text-slate-900 text-sm">Lavoratori esposti (D.Lgs. 81/2008, Titolo X)</summary>
      <div class="px-4 pb-4 space-y-4">
        <p class="text-stone-600 max-w-3xl">
          Riporta solo dati forniti dal datore di lavoro. Entrano nel § 8.5 della relazione e non sostituiscono il DVR.
          Se la scheda resta vuota, la relazione dice che i dati non sono stati forniti.
        </p>
        <div class="grid sm:grid-cols-2 gap-3">
          @for (f of fields; track f.key) {
            <label class="block space-y-0.5">
              <span class="text-stone-600">{{ f.label }}</span>
              <input type="text" [id]="'workers-' + f.key" [value]="exposure()[f.key]" (input)="patch(f.key, value($event))"
                     class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg" />
            </label>
          }
          <label class="block space-y-0.5">
            <span class="text-stone-600">Data del DVR</span>
            <input type="date" [value]="exposure().dvrData" (input)="patch('dvrData', value($event))"
                   class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg" />
          </label>
          @for (f of flags; track f.key) {
            <label class="block space-y-0.5">
              <span class="text-stone-600">{{ f.label }}</span>
              <select [id]="'workers-' + f.key" (change)="patch(f.key, four($event))"
                      class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg">
                @for (o of options; track o.value) {
                  <option [value]="o.value" [selected]="o.value === exposure()[f.key]">{{ o.label }}</option>
                }
              </select>
            </label>
          }
        </div>

        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="font-semibold text-stone-800">Mansioni esposte</div>
            <button type="button" id="btn-add-worker-job" (click)="addJob()"
                    class="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-300 bg-white font-semibold cursor-pointer">
              <mat-icon class="!text-base !w-4 !h-4">add</mat-icon> Aggiungi mansione
            </button>
          </div>
          @for (job of exposure().mansioni; track job.id) {
            <div class="p-3 rounded-lg border border-stone-200 bg-white grid sm:grid-cols-2 gap-2">
              @for (f of jobFields; track f.key) {
                <label class="block space-y-0.5">
                  <span class="text-stone-600">{{ f.label }}</span>
                  <input type="text" [attr.inputmode]="f.key === 'addetti' ? 'numeric' : null" [value]="job[f.key]"
                         [placeholder]="f.hint" (input)="patchJob(job.id, f.key, value($event))"
                         class="w-full px-2 py-1.5 border border-stone-300 rounded-lg" />
                </label>
              }
              <button type="button" (click)="removeJob(job.id)" [attr.aria-label]="'Elimina mansione ' + job.mansione"
                      class="justify-self-start inline-flex items-center gap-1 px-2 py-2 text-red-700 font-semibold cursor-pointer">
                <mat-icon class="!text-base !w-4 !h-4">delete</mat-icon> Elimina
              </button>
            </div>
          }
        </div>

        <label class="block space-y-0.5">
          <span class="text-stone-600">Note</span>
          <textarea rows="2" [value]="exposure().note" (input)="patch('note', value($event))"
                    class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg"></textarea>
        </label>
      </div>
    </details>
  `
})
export class WorkerExposureSection {
  private readonly vracuService = inject(VracuService);
  readonly exposure = computed(() => workerExposure(this.vracuService.data()));

  readonly fields: { key: TextKey; label: string }[] = [
    { key: 'datoreLavoro', label: 'Datore di lavoro' },
    { key: 'rspp', label: 'RSPP' },
    { key: 'medicoCompetente', label: 'Medico competente' },
    { key: 'rls', label: 'RLS' },
    { key: 'dvrRiferimento', label: 'Riferimento del DVR (titolo, revisione)' }
  ];
  readonly flags: { key: 'dvrLegionella' | 'formazione'; label: string }[] = [
    { key: 'dvrLegionella', label: 'Il DVR valuta il rischio Legionella?' },
    { key: 'formazione', label: 'Gli addetti sono formati sul rischio Legionella?' }
  ];
  readonly options: { value: FourState; label: string }[] = [
    { value: 'NON_VERIFICATO', label: 'Non verificato' }, { value: 'SI', label: 'Sì' },
    { value: 'NO', label: 'No' }, { value: 'NA', label: 'N.A.' }
  ];
  readonly jobFields: { key: Exclude<keyof WorkerJob, 'id'>; label: string; hint: string }[] = [
    { key: 'mansione', label: 'Mansione', hint: 'Es. manutentore, addetto alle pulizie' },
    { key: 'addetti', label: 'Numero di addetti', hint: '' },
    { key: 'attivita', label: 'Attività con possibile esposizione ad aerosol', hint: 'Es. pulizia dei soffioni, spurgo dei bollitori' },
    { key: 'misure', label: 'Misure e DPI indicati dal datore di lavoro', hint: '' }
  ];

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  four(event: Event): FourState {
    return this.value(event) as FourState;
  }

  patch<K extends keyof WorkerExposure>(key: K, value: WorkerExposure[K]): void {
    this.vracuService.updateWorkerExposure({ [key]: value });
  }

  addJob(): void {
    this.patch('mansioni', [...this.exposure().mansioni, emptyJob('mansione-' + Date.now().toString(36))]);
  }

  patchJob(id: string, key: Exclude<keyof WorkerJob, 'id'>, value: string): void {
    this.patch('mansioni', this.exposure().mansioni.map((job) => (job.id === id ? { ...job, [key]: value } : job)));
  }

  removeJob(id: string): void {
    this.patch('mansioni', this.exposure().mansioni.filter((job) => job.id !== id));
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { previewLabImport } from '../vracu-lab-import';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-lab-import-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
      <summary class="cursor-pointer text-sm font-bold text-slate-900">Importa risultati dal laboratorio</summary>
      <p class="my-2">Usa un CSV UTF‑8 con le intestazioni indicate. Abbina il codice punto a una riga di questo fascicolo.</p>
      <code class="block overflow-x-auto">codice_punto;id_campione;rapporto;risultato;unita;lod;loq</code>
      <p>Colonna facoltativa: <code>data_rapporto</code> (AAAA-MM-GG, data effettiva del referto).</p>
      <label class="mt-3 block">File CSV
        <input type="file" accept=".csv,text/csv" class="block mt-1 max-w-full" (change)="readFile($event)">
      </label>
      @if (message()) {
        <p role="status" class="mt-2 font-semibold">{{ message() }}</p>
      }
      @if (preview(); as result) {
        @if (result.error) {
          <p role="alert" class="mt-2 text-red-800">{{ result.error }}</p>
        }
        @if (result.rows.length) {
          <p class="my-2">{{ readyCount() }} abbinamenti pronti su {{ result.rows.length }}.</p>
          <div class="max-h-60 overflow-auto">
            <table class="w-full text-left">
              <thead><tr><th>Punto</th><th>Campione</th><th>Risultato</th><th>Verifica</th></tr></thead>
              <tbody>
                @for (row of result.rows; track row.csvRow) {
                  <tr class="border-t border-slate-200">
                    <td class="py-1">{{ row.pointCode }}</td><td>{{ row.source.sampleId }}</td>
                    <td>{{ row.source.result }} {{ row.source.unit }}</td><td>{{ row.issues.join(' · ') || 'Pronto' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <button type="button" class="mt-3 rounded bg-slate-800 px-3 py-2 font-bold text-white disabled:opacity-50"
            [disabled]="!readyCount()" (click)="confirm()">Importa solo gli abbinamenti pronti</button>
        }
      }
    </details>
  `
})
export class LabImportSection {
  private readonly service = inject(VracuService);
  private readonly file = signal<{ text: string; surveyId: string | undefined } | null>(null);
  private readSequence = 0;
  readonly message = signal('');
  readonly preview = computed(() => {
    const file = this.file();
    const survey = this.service.data();
    if (!file || file.surveyId !== survey.surveyId) return null;
    try {
      return { rows: previewLabImport(file.text, survey.legionellaRows), error: '' };
    } catch (error) {
      return { rows: [], error: error instanceof Error ? error.message : 'CSV non leggibile.' };
    }
  });
  readonly readyCount = computed(() => this.preview()?.rows.filter(row => !row.issues.length).length ?? 0);

  async readFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const surveyId = this.service.data().surveyId;
    const sequence = ++this.readSequence;
    input.value = '';
    this.file.set(null);
    this.message.set('');
    if (!file) return;
    if (file.size > 2_000_000) {
      this.message.set('Dimensione massima del CSV: 2 MB.');
      return;
    }
    try {
      const text = await file.text();
      if (sequence === this.readSequence) this.file.set({ text, surveyId });
    } catch {
      if (sequence === this.readSequence) this.message.set('Impossibile leggere il file.');
    }
  }

  confirm(): void {
    const file = this.file();
    if (!file || file.surveyId !== this.service.data().surveyId) return;
    const count = this.service.importConfirmedLabResults(file.text);
    this.file.set(null);
    this.message.set(`Importati ${count} risultati.`);
  }
}

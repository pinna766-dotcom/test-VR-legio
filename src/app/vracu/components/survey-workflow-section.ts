import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { samplingPointCode } from '../vracu-workflow';
import { VracuService } from '../vracu.service';

@Component({
  selector: 'app-survey-workflow-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rounded-xl border border-slate-200 bg-white p-4 text-sm">
      <h3 class="font-bold text-slate-900">Revisione del fascicolo</h3>
      <p class="mt-1">Stato: <strong>{{ service.surveyWorkflowState() }}</strong></p>
      <div class="mt-3 flex flex-wrap gap-2">
        @if (service.surveyWorkflowState() === 'Bozza') {
          <button type="button" class="rounded bg-slate-800 px-3 py-2 text-white" (click)="service.requestSurveyReview()">Passa in revisione</button>
        }
        @if (service.surveyWorkflowState() === 'In revisione') {
          <button type="button" class="rounded bg-emerald-800 px-3 py-2 text-white disabled:opacity-50"
            [disabled]="service.issuingRevision() || service.hasDeliveryBlockers()" (click)="service.issueSurveyRevision()">Emetti e archivia Word e PDF</button>
          <button type="button" class="rounded border px-3 py-2" [disabled]="service.issuingRevision()"
            (click)="service.returnSurveyToDraft()">Torna alla bozza</button>
        }
        <button type="button" class="rounded border px-3 py-2" [disabled]="service.issuingRevision() || !service.data().general.denominazione.trim()"
          (click)="service.startFollowUpSurvey()">Avvia sopralluogo successivo</button>
      </div>
      @if (previousSamples().length) {
        <details class="mt-3 text-xs">
          <summary class="cursor-pointer">Confronta i risultati con il sopralluogo precedente</summary>
          <table class="mt-2 w-full text-left">
            <thead><tr><th>Punto</th><th>Risultato precedente</th><th>Risultato attuale</th></tr></thead>
            <tbody>
              @for (sample of previousSamples(); track sample.id) {
                <tr class="border-t border-slate-200"><td>{{ sample.point }}</td><td>{{ sample.previous }}</td><td>{{ sample.current }}</td></tr>
              }
            </tbody>
          </table>
        </details>
      }
      @if (service.data().issuedRevisions?.length) {
        <ul class="mt-3 space-y-1">
          @for (revision of service.data().issuedRevisions; track revision.id) {
            <li>
              <button type="button" class="text-left text-sky-800 underline" (click)="service.downloadIssuedWord(revision)">
                Scarica Word della revisione {{ revision.number }}
              </button>
              <button type="button" class="ml-3 text-left text-sky-800 underline" (click)="service.downloadIssuedPdf(revision)">
                {{ revision.pdfBase64 ? 'Scarica PDF della revisione' : 'Rigenera PDF della revisione' }} {{ revision.number }}
              </button>
              <span class="ml-2 text-xs text-slate-600">{{ revision.issuedAt.slice(0, 10) }} · {{ revision.technician }}</span>
              @if (revision.pdfSha256) {
                <div class="mt-0.5 break-all font-mono text-[11px] text-slate-600" [title]="'Impronta SHA-256 del PDF emesso'">
                  SHA-256 PDF: {{ revision.pdfSha256 }}
                </div>
              }
            </li>
          }
        </ul>
        <div class="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <label class="font-semibold text-slate-800" for="verify-issued-file">Verifica un file ricevuto</label>
          <p class="mt-0.5 text-slate-600">Scegli un Word o PDF: l'app controlla se è identico a una revisione emessa (confronto SHA-256, offline).</p>
          <input id="verify-issued-file" type="file" accept=".pdf,.docx,application/pdf" class="mt-2 block max-w-full"
            (change)="verifyFile($event)" />
          @if (verification(); as result) {
            <p class="mt-2 font-semibold" [class.text-emerald-800]="result.ok" [class.text-red-700]="!result.ok" role="status">{{ result.message }}</p>
            <p class="break-all font-mono text-[11px] text-slate-600">SHA-256: {{ result.hash }}</p>
          }
        </div>
      }
    </div>
  `
})
export class SurveyWorkflowSection {
  readonly service = inject(VracuService);
  readonly verification = signal<{ ok: boolean; message: string; hash: string } | null>(null);

  async verifyFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.verification.set(await this.service.verifyIssuedFile(file));
    } catch {
      this.verification.set({ ok: false, message: 'Impossibile leggere il file scelto.', hash: '' });
    }
  }
  readonly previousSamples = computed(() => {
    this.service.archiveRevision();
    const current = this.service.data();
    const previous = current.previousSurveyId ? this.service.getSurveyById(current.previousSurveyId) : null;
    const readings = new Map((previous?.legionellaRows ?? []).map(row => [samplingPointCode(row), row.valoreRilevato]));
    return current.legionellaRows.filter(row => readings.has(samplingPointCode(row))).map(row => ({
      id: row.id,
      point: row.puntoPrelievo,
      previous: readings.get(samplingPointCode(row)) || 'Dato assente',
      current: row.valoreRilevato || 'Da verificare'
    }));
  });
}

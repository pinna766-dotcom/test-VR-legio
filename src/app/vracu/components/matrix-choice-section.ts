import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { normalizePriorityClass } from '../vracu.logic';
import { isClassD, matrixChoice, matrixReason, standardMatrixReason } from '../vracu.matrix-choice';
import { VracuService } from '../vracu.service';

/** Sez. 6 · matrice P × G non applicata: si motiva in relazione oppure si omette il riquadro. */
@Component({
  selector: 'app-matrix-choice-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset id="field-matrice-istisan" tabindex="-1" class="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2 text-xs">
      <legend class="float-left w-full mb-2 font-semibold text-stone-700">Se non compili la matrice P × G, in relazione:</legend>
      <div class="clear-both flex flex-col gap-1">
        @for (o of options; track o.label) {
          <label class="flex items-start gap-2 py-1.5 cursor-pointer">
            <input type="radio" name="matriceIstisan" class="mt-0.5" [checked]="choice() === o.value" (change)="choose(o.value)" />
            <span>{{ o.label }}</span>
          </label>
        }
      </div>
      @if (choice() && classA()) {
        <p role="status" class="m-0 p-2 rounded bg-amber-50 border border-amber-300 text-amber-900">
          In Classe A il Piano di Sicurezza dell’Acqua richiede una valutazione del rischio: motiva indicando quale metodo hai usato al posto della matrice.
        </p>
      }
      @if (choice() === 'omessa') {
        <p class="m-0 text-stone-600">Il riquadro non compare e la relazione non lo segnala. Le segnalazioni emerse dal sopralluogo restano.</p>
      }
      @if (choice() === 'motivata') {
        <label class="block space-y-1">
          <span class="text-stone-600">Motivazione per la relazione{{ classD() ? ' (modificabile; se la svuoti torna il testo standard)' : ' (il testo standard esiste solo per la Classe D)' }}</span>
          <textarea id="matrix-reason" rows="6" [value]="reason()" (change)="edit($any($event.target))"
                    class="w-full px-2 py-1.5 bg-white border border-stone-300 rounded-lg"></textarea>
        </label>
        @if (!reason()) {
          <p role="status" class="m-0 p-2 rounded bg-amber-50 border border-amber-300 text-amber-900">Senza motivazione la relazione resta in bozza.</p>
        }
      }
    </fieldset>
  `
})
export class MatrixChoiceSection {
  private readonly service = inject(VracuService);
  readonly options: { value: 'motivata' | 'omessa' | undefined; label: string }[] = [
    { value: undefined, label: 'Dichiara che non è stata compilata' },
    { value: 'motivata', label: 'Motiva la scelta di non applicarla' },
    { value: 'omessa', label: 'Ometti il riquadro' }
  ];
  readonly choice = computed(() => matrixChoice(this.service.data()));
  readonly reason = computed(() => matrixReason(this.service.data()));
  readonly classD = computed(() => isClassD(this.service.data()));
  readonly classA = computed(() => normalizePriorityClass(this.service.data().structure?.classePriorita) === 'CLASSE_A');

  choose(scelta: 'motivata' | 'omessa' | undefined): void {
    this.service.updateMatrixChoice({ ...this.service.data().matriceIstisan, scelta });
  }

  edit(field: HTMLTextAreaElement): void {
    const text = field.value.trim();
    const motivazione = text === standardMatrixReason(this.service.data()) ? '' : text;
    this.service.updateMatrixChoice({ scelta: 'motivata', ...(motivazione ? { motivazione } : {}) });
    field.value = this.reason();
  }
}

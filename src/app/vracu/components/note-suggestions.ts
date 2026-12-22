import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { hasNotePhrase, type NoteTarget } from '../vracu.note-suggestions';
import { VracuService } from '../vracu.service';

/**
 * Suggerimenti sotto la nota di una risposta «No» o «N.A.». Compaiono da soli finché la nota è vuota,
 * poi si riaprono con un tocco. Nella nota entra solo ciò che il tecnico sceglie.
 */
@Component({
  selector: 'app-note-suggestions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      @let s = suggestions();
      @if (open() || !note().trim()) {
        <div role="group" [attr.aria-label]="'Suggerimenti per la nota di ' + code()"
             class="mt-2 px-3 py-2.5 rounded-lg border border-sky-200 bg-sky-50/70 text-xs text-slate-800 space-y-2">
          @if (s.avviso) { <p class="m-0 text-amber-900"><strong>Attenzione.</strong> {{ s.avviso }}</p> }
          @if (s.dati.length) {
            <p class="m-0 font-semibold">Dai dati già inseriti:</p>
            <div class="flex flex-wrap gap-2">
              @for (text of s.dati; track text) {
                <button type="button" (click)="toggle(text)" [attr.aria-pressed]="has(text)" [class]="style(has(text))">{{ has(text) ? '✓ ' : '+ ' }}{{ text }}</button>
              }
            </div>
          }
          @if (s.frasi.length) {
            <p class="m-0 font-semibold">Tocca solo ciò che hai accertato:</p>
            <div class="flex flex-wrap gap-2">
              @for (text of s.frasi; track text) {
                <button type="button" (click)="toggle(text)" [attr.aria-pressed]="has(text)" [class]="style(has(text))">{{ has(text) ? '✓ ' : '+ ' }}{{ text }}</button>
              }
            </div>
          }
          @if (s.precisa) { <p class="m-0"><strong>Da precisare nella nota:</strong> {{ s.precisa }}.</p> }
          @if (note().trim()) {
            <button type="button" (click)="open.set(false)" class="min-h-9 px-1 font-semibold text-sky-900 underline cursor-pointer">Chiudi suggerimenti</button>
          }
        </div>
      } @else {
        <button type="button" (click)="open.set(true)" [attr.aria-label]="'Suggerimenti per la nota di ' + code()"
                class="mt-1 min-h-9 px-1 text-xs font-semibold text-sky-900 underline cursor-pointer">Suggerimenti per la nota</button>
      }
    }
  `
})
export class NoteSuggestionsBox {
  private readonly vracu = inject(VracuService);
  readonly code = input.required<string>();
  readonly target = input.required<NoteTarget>();
  readonly note = input.required<string>();
  readonly answer = input.required<string | undefined>();
  readonly open = signal(false);
  readonly suggestions = computed(() => this.vracu.noteSuggestionsFor(this.target(), this.code(), this.answer()));
  readonly visible = computed(() => {
    const s = this.suggestions();
    return !!(s.dati.length || s.frasi.length || s.precisa || s.avviso);
  });

  has(text: string): boolean {
    return hasNotePhrase(this.note(), text);
  }

  style(on: boolean): string {
    return 'min-h-10 max-w-full px-3 py-1.5 rounded-lg border text-left font-medium cursor-pointer ' +
      (on ? 'bg-sky-800 border-sky-900 text-white' : 'bg-white border-sky-300 text-slate-900 hover:bg-sky-100');
  }

  toggle(text: string): void {
    this.open.set(true); // resta aperto: spesso serve più di una frase
    this.vracu.toggleNoteSuggestion(this.target(), this.code(), text);
  }
}

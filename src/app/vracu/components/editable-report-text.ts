import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { splitReportBulletLines } from '../vracu.report-text';

@Component({
  selector: 'app-editable-report-text',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isEditing()) {
      <div class="group relative rounded-lg transition-all print:contents">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1 print:hidden">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-[10px] font-semibold uppercase tracking-wide text-brand-700 truncate">
              {{ label() }}
            </span>
            @if (isCustomized()) {
              <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-brand-100 text-brand-800 border border-brand-200 text-[9px] font-bold uppercase shrink-0">
                Modificato
              </span>
            }
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            @if (isCustomized()) {
              <button
                type="button"
                (click)="onResetClick()"
                [attr.aria-label]="'Ripristina testo automatico per ' + label()"
                class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold text-brand-700 hover:bg-brand-100 border border-brand-200 transition cursor-pointer"
                title="Ripristina il testo generato automaticamente dal sopralluogo"
              >
                <mat-icon class="text-[12px]! w-3! h-3! leading-none!">restart_alt</mat-icon>
                <span>Ripristina</span>
              </button>
            }
            @if (localEditing() && !editMode()) {
              <button
                type="button"
                (click)="cancelLocalEdit()"
                [attr.aria-label]="'Annulla modifica per ' + label()"
                class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-600 hover:bg-slate-100 border border-slate-200 transition cursor-pointer"
                title="Annulla le modifiche di questa sessione (Esc)"
              >
                <span>Annulla</span>
              </button>
              <button
                type="button"
                (click)="finishLocalEdit()"
                [attr.aria-label]="'Conferma modifica per ' + label()"
                class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-semibold text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer"
                title="Conferma modifica in-place (Ctrl+Invio)"
              >
                <mat-icon class="text-[12px]! w-3! h-3! leading-none!">check</mat-icon>
                <span>Fatto</span>
              </button>
            }
          </div>
        </div>

        <textarea
          #editorTextarea
          [value]="value()"
          (input)="onInput($event)"
          (keydown)="onKeydown($event)"
          [rows]="computedRows()"
          [attr.aria-label]="'Modifica ' + label()"
          [placeholder]="placeholder()"
          [class]="'w-full rounded-lg border px-2.5 py-1.5 transition focus:outline-none focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-200 resize-y leading-relaxed print:hidden ' + (isCustomized() ? 'border-brand-400 bg-brand-50/60 ' : 'border-brand-200 bg-brand-50/25 ') + inputClass()"
        ></textarea>

        @if (localEditing() && !editMode()) {
          <div class="mt-0.5 flex items-center justify-between text-[10px] text-slate-400 print:hidden">
            <span>
              @if (displayAsBullets()) {
                Una voce per riga · Ctrl+Invio conferma · Esc annulla
              } @else if (!multiline()) {
                Invio conferma · Esc annulla
              } @else {
                Ctrl+Invio conferma · Esc annulla
              }
            </span>
            <span class="tabular-nums">{{ charCount() }} car.</span>
          </div>
        }

        @if (displayAsBullets()) {
          <ul [class]="'hidden print:block list-disc pl-5 space-y-1 ' + textClass()">
            @for (item of bulletItems(); track $index) {
              <li>{{ item }}</li>
            }
          </ul>
        } @else if (!hideEmptyInPrint() || hasContent()) {
          <div [class]="'hidden print:block whitespace-pre-line ' + textClass()">{{ value() }}</div>
        }
      </div>
    } @else {
      <button
        type="button"
        (click)="startLocalEdit()"
        [attr.aria-label]="'Modifica in-place: ' + label()"
        [title]="'Clicca per modificare: ' + label()"
        [class]="'group/edit relative block w-full text-left transition-colors cursor-text hover:bg-sky-50/80 hover:ring-1 hover:ring-sky-300/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 print:cursor-auto print:hover:bg-transparent print:hover:ring-0 ' + (isCustomized() ? 'rounded-r-md rounded-l-none border-l-2 border-brand-400 pl-2 -ml-2 print:border-l-0 print:pl-0 print:ml-0 ' : 'rounded-md ') + (hideEmptyInPrint() && !hasContent() ? 'print:hidden ' : '')"
      >
        <span
          aria-hidden="true"
          class="pointer-events-none absolute -top-2.5 right-1 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-brand-800 text-white text-[9px] font-semibold tracking-wide shadow-sm opacity-0 group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 transition-opacity print:hidden"
        >
          <mat-icon class="text-[11px]! w-3! h-3! leading-none!">edit</mat-icon>
          <span>{{ isCustomized() ? 'Modificato · Modifica' : 'Modifica' }}</span>
        </span>

        @if (displayAsBullets()) {
          @if (bulletItems().length > 0) {
            <ul [class]="'list-disc pl-5 space-y-1 ' + textClass()">
              @for (item of bulletItems(); track $index) {
                <li>{{ item }}</li>
              }
            </ul>
          } @else {
            <span class="text-xs italic text-slate-400 print:hidden">{{ emptyFallback() || placeholder() }}</span>
          }
        } @else if (hasContent()) {
          @if (inline()) {
            <span [class]="'whitespace-pre-line ' + textClass()">{{ value() }}</span>
          } @else {
            <p [class]="'whitespace-pre-line m-0 ' + textClass()">{{ value() }}</p>
          }
        } @else {
          <span class="text-xs italic text-slate-400 print:hidden">{{ emptyFallback() || placeholder() }}</span>
        }
      </button>
    }
  `
})
export class EditableReportText {
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly editMode = input<boolean>(false);
  readonly isCustomized = input<boolean>(false);
  readonly multiline = input<boolean>(true);
  readonly inline = input<boolean>(false);
  readonly displayAsBullets = input<boolean>(false);
  readonly hideEmptyInPrint = input<boolean>(false);
  readonly minRows = input<number>(2);
  readonly textClass = input<string>('');
  readonly inputClass = input<string>('text-xs text-slate-800');
  readonly placeholder = input<string>('Clicca per inserire o modificare il testo...');
  readonly emptyFallback = input<string>('');

  readonly valueChange = output<string>();
  readonly resetValue = output<void>();

  readonly localEditing = signal<boolean>(false);
  private snapshotBeforeEdit = '';
  private wasCustomizedBeforeEdit = false;

  readonly editorTextarea = viewChild<ElementRef<HTMLTextAreaElement>>('editorTextarea');

  readonly isEditing = computed<boolean>(() => this.editMode() || this.localEditing());
  readonly hasContent = computed<boolean>(() => (this.value() || '').trim().length > 0);
  readonly charCount = computed<number>(() => (this.value() || '').length);
  readonly bulletItems = computed<string[]>(() => splitReportBulletLines(this.value() || ''));

  readonly computedRows = computed(() => {
    const text = this.value() || '';
    const min = this.multiline() ? this.minRows() : 1;
    const explicitLines = text.split(/\r?\n/).length;
    const charsPerLine = this.multiline() ? 92 : 70;
    const estimatedWrapped = Math.max(1, Math.ceil(text.length / charsPerLine));
    return Math.max(min, Math.min(14, Math.max(explicitLines, estimatedWrapped)));
  });

  constructor() {
    effect(() => {
      const textareaRef = this.editorTextarea();
      if (this.localEditing() && textareaRef) {
        const el = textareaRef.nativeElement;
        queueMicrotask(() => {
          el.focus();
          const len = el.value.length;
          el.setSelectionRange(len, len);
          this.autoResize(el);
        });
      }
    });

    effect(() => {
      if (this.editMode()) {
        this.localEditing.set(false);
      }
    });
  }

  startLocalEdit(): void {
    this.snapshotBeforeEdit = this.value();
    this.wasCustomizedBeforeEdit = this.isCustomized();
    this.localEditing.set(true);
  }

  finishLocalEdit(): void {
    this.localEditing.set(false);
  }

  cancelLocalEdit(): void {
    if (!this.wasCustomizedBeforeEdit && this.isCustomized()) {
      this.resetValue.emit();
    } else if (this.value() !== this.snapshotBeforeEdit) {
      this.valueChange.emit(this.snapshotBeforeEdit);
    }
    this.localEditing.set(false);
  }

  onResetClick(): void {
    this.resetValue.emit();
  }

  onInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement | null;
    if (target) {
      const nextVal = this.multiline() ? target.value : target.value.replace(/\r?\n/g, ' ');
      this.valueChange.emit(nextVal);
      this.autoResize(target);
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.localEditing() && !this.editMode()) {
      event.preventDefault();
      this.cancelLocalEdit();
      return;
    }
    if (event.key === 'Enter' && this.localEditing() && !this.editMode()) {
      if (!this.multiline() && !event.shiftKey) {
        event.preventDefault();
        this.finishLocalEdit();
      } else if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        this.finishLocalEdit();
      }
    }
  }

  private autoResize(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 34)}px`;
  }
}

import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef,
  inject, Injector, OnDestroy, output, signal, viewChild
} from '@angular/core';
import type { FinalReport } from '../vracu.final-report';
import type { PrintPage } from '../vracu.print-model';
import { hasReportTextOverride } from '../vracu.report-text';
import { VracuService } from '../vracu.service';
import { PrintPageView } from './print-page';
import { ReportSections } from './report-sections';

interface EditField { key: string; label: string; value: string; scope: 'report' | 'word' }

@Component({
  selector: 'app-word-preview-modal',
  imports: [PrintPageView, ReportSections],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './word-preview-modal.html',
  styleUrl: './word-preview-modal.css'
})
export class WordPreviewModal implements OnDestroy {
  readonly closeModal = output<void>();
  readonly s = inject(VracuService);
  private readonly injector = inject(Injector);
  private readonly rendered = signal<{ report: FinalReport; pages: PrintPage[] } | null>(null);
  readonly pages = computed(() => {
    const current = this.rendered();
    return current?.report === this.s.finalReport() ? current.pages : [];
  });
  readonly failed = signal(false);
  readonly zoom = signal(100);
  private readonly editor = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  private readonly textarea = viewChild.required<ElementRef<HTMLTextAreaElement>>('textarea');
  readonly field = signal<EditField | null>(null);
  readonly fields = computed(() => {
    const r = this.s.finalReport();
    const entries: EditField[] = [
      { key: 'header.title', label: 'Titolo', value: r.title, scope: 'report' },
      { key: 'header.subtitle', label: 'Sottotitolo', value: r.subtitle, scope: 'report' },
      { key: 'header.tagline', label: 'Descrizione', value: r.tagline, scope: 'report' },
      { key: 'footer.text', label: 'Piè di pagina', value: r.footer, scope: 'report' }
    ];
    let section = '';
    for (const b of r.blocks) {
      if (b.kind === 'heading') section = b.text;
      if (b.kind === 'editorial') entries.push({
        key: b.key, label: section + (b.legacy ? ' · Testo precedente' : ' · Integrazione'),
        value: b.text, scope: b.legacy ? 'word' : 'report'
      });
    }
    return entries;
  });

  constructor() {
    effect(onCleanup => {
      const layout = this.s.finalLayout();
      let active = true;
      onCleanup(() => { active = false; });
      this.failed.set(false);
      layout.then(result => {
        if (active) this.rendered.set(result);
      }).catch(() => {
        if (!active) return;
        this.failed.set(true);
        this.s.printPending.set(null);
      });
    });

    effect(onCleanup => {
      const request = this.s.printPending();
      if (!request) return;
      if (request !== this.s.finalReport()) {
        this.s.printPending.set(null);
        return;
      }
      const pages = this.pages();
      if (!pages.length) return;
      // The final check can change the document. Wait until Angular has
      // actually drawn that revision, including the last photo and the fonts.
      const ref = afterNextRender(() => this.printWhenReady(request), { injector: this.injector });
      onCleanup(() => ref.destroy());
    });
  }

  private async printWhenReady(request: FinalReport) {
    const pictures = Array.from(document.querySelectorAll('app-print-page image'), element => {
      const image = new Image();
      image.src = element.getAttribute('href') || '';
      return image.decode?.();
    });
    try {
      await Promise.all([document.fonts?.ready, ...pictures]);
      if (this.s.printPending() === request && this.s.finalReport() === request &&
          this.s.isWordPreviewModalOpen() && !this.s.hasDeliveryBlockers()) window.print();
    } catch {
      this.s.showSaveNotification('Stampa sospesa. Verifica le immagini del sopralluogo e riprova.', 'error');
    } finally {
      if (this.s.printPending() === request) this.s.printPending.set(null);
    }
  }

  ngOnDestroy() { this.s.printPending.set(null); }

  jump(id: string) {
    document.getElementById(id === 'indice' ? 'doc-indice' : 'doc-cap-' + id)?.scrollIntoView({ block: 'start' });
  }

  edit(key: string) {
    const field = this.fields().find(entry => entry.key === key);
    if (!field) return;
    this.field.set(field);
    this.textarea().nativeElement.value = field.value;
    if (!this.editor().nativeElement.open) this.editor().nativeElement.showModal();
    this.textarea().nativeElement.focus();
  }

  customized(field: EditField) {
    return hasReportTextOverride(this.s.data().reportTextOverrides, field.scope, field.key);
  }

  save(reset = false) {
    const field = this.field();
    if (!field) return;
    const value = this.textarea().nativeElement.value;
    if (reset) this.s.resetReportTextOverride(field.scope, field.key);
    else if (value !== field.value) this.s.setReportTextOverride(field.scope, field.key, value);
    this.s.flushAutoSave();
    this.editor().nativeElement.close();
  }
}

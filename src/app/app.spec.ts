import {TestBed} from '@angular/core/testing';
import {App} from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});

describe('Relazione finale', () => {
  it('sincronizza selezione nel sopralluogo, sommario e anteprima Word e PDF', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    const service = fixture.componentInstance.vracuService;
    const root: HTMLElement = fixture.nativeElement;
    service.setSections([]);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('#survey-report button[aria-expanded]')!.click();
    fixture.detectChanges();
    const inputs = root.querySelectorAll<HTMLInputElement>('#survey-report input[type="checkbox"]');
    expect(inputs.length).toBe(service.sectionItems().length);
    expect(service.sectionCount()).toBe(14);
    root.querySelector<HTMLInputElement>('#survey-report [data-section="8.3"]')!.click();
    fixture.detectChanges();
    expect(service.sectionPartial('8')).toBe(true);
    expect(service.data().pdfExcluded).toContain('8.3');
    const renderPages = async () => {
      fixture.detectChanges();
      await service.finalLayout();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    service.isWordPreviewModalOpen.set(true);
    await renderPages();
    expect(root.querySelector('#doc-cap-8')).toBeTruthy();
    expect(root.querySelector('[id="doc-cap-8.3"]')).toBeNull();
    expect(root.querySelectorAll('#doc-indice [data-toc]').length).toBe(root.querySelectorAll('[id^="doc-cap-"]').length);
    root.querySelector<HTMLButtonElement>('app-word-preview-modal button[aria-expanded]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLInputElement>('app-word-preview-modal [data-section="8.3"]')!.click();
    await renderPages();
    expect(root.querySelector('[id="doc-cap-8.3"]')).toBeTruthy();
    service.setReportTextOverride('report', 'header.title', 'Titolo verificato per la stampa');
    service.setReportTextOverride('report', 'final.8.3', 'Nota di verifica 83');
    await renderPages();
    const pages = (await service.finalLayout()).pages;
    expect(root.querySelectorAll('app-print-page')).toHaveLength(pages.length);
    expect(root.querySelector('#doc-cover')?.textContent).toContain('Titolo verificato per la stampa');
    expect(root.querySelector('[data-edit="final.8.3"]')?.closest('app-print-page')?.textContent).toContain('Nota di verifica 83');
    expect(root.querySelector('#doc-indice [data-toc="8.3"]')?.textContent).toContain('Analisi storica');
    root.querySelector<HTMLButtonElement>('app-word-preview-modal header button:nth-child(3)')!.click();
    fixture.detectChanges();
    expect(service.reviewRequest()).toBe('Stampa');
    expect(service.isReportPreviewModalOpen()).toBe(false);
    expect(root.querySelector('[data-format="Stampa"]')).toBeTruthy();
    service.reviewRequest.set(null);
    expect(root.querySelector<HTMLInputElement>('#survey-report [data-section="8.3"]')!.checked).toBe(true);
    service.clearSections();
    fixture.detectChanges();
    expect(service.sectionCount()).toBe(0);
    expect(root.querySelectorAll('#survey-report button:disabled').length).toBe(2);
    service.setSections([]);
  }, 30000);
});

describe('Verifica prima della consegna', () => {
  it('corregge le motivazioni direttamente nel sopralluogo e protegge le due esportazioni', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    const service = fixture.componentInstance.vracuService;
    const root: HTMLElement = fixture.nativeElement;
    service.setSections([]);
    service.updateGeneral('fotoEseguita', 'NA');
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('#survey-report [data-review]')!.click();
    fixture.detectChanges();
    expect(service.reviewRequest()).toBe('review');
    const why = root.querySelector<HTMLTextAreaElement>('[data-reason="fotoEseguita"]')!;
    why.value = 'Fotografie non autorizzate';
    why.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(service.data().naMotivi?.['fotoEseguita']).toBe(why.value);
    expect(service.finalReview().responses.find(r => r.id === 'fotoEseguita')?.reason).toBe(why.value);
    service.clearSections();
    fixture.detectChanges();
    expect(root.querySelectorAll('app-final-report-check button[data-format]:disabled').length).toBe(2);
    service.setSections([]);
    service.exportPdf();
    fixture.detectChanges();
    expect(service.reviewRequest()).toBe('PDF');
    service.exportWordDocx();
    fixture.detectChanges();
    expect(service.reviewRequest()).toBe('Word');
    expect(root.querySelectorAll('app-final-report-check').length).toBe(1);
    root.querySelector<HTMLButtonElement>('app-final-report-check header button')!.click();
    fixture.detectChanges();
    expect(service.reviewRequest()).toBeNull();
  }, 30000);
});

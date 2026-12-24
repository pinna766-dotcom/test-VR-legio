import { createInitialChecklistData } from './vracu/vracu.logic';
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
    service.isWordPreviewModalOpen.set(true);
    fixture.detectChanges();
    expect(root.querySelector('#doc-cap-8')).toBeTruthy();
    expect(root.querySelector('[id="doc-cap-8.3"]')).toBeNull();
    expect(root.querySelectorAll('#doc-indice button').length).toBe(root.querySelectorAll('[id^="doc-cap-"]').length);
    root.querySelector<HTMLButtonElement>('app-word-preview-modal app-report-sections button[aria-expanded]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLInputElement>('app-word-preview-modal [data-section="8.3"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[id="doc-cap-8.3"]')).toBeTruthy();
    expect(root.querySelector<HTMLInputElement>('#survey-report [data-section="8.3"]')!.checked).toBe(true);
    root.querySelector<HTMLButtonElement>('app-word-preview-modal [data-view]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelectorAll('app-print-page').length).toBeGreaterThan(10);
    }, 10000);
    expect(root.querySelector('app-print-page [data-toc="8.3"]')?.textContent).toMatch(/\d+/);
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

  it('la verifica finale vede le prescrizioni del registro NC che rendono la relazione una bozza', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    const service = fixture.componentInstance.vracuService;
    service.loadDemo();
    service.data.update(d => ({ ...d, surveyId: 'qa-bozza', selectedCorrectiveActions: [] }));
    const text = 'Sostituire il miscelatore del bagno 208';
    service.connectReportFindings(() => [{
      ncKey: 'qa-nc', surveyId: 'qa-bozza', code: 'QA-1', title: 'Miscelatore guasto', sourceLabel: 'Sopralluogo',
      severity: 'ALTA', assignedTo: 'Manutentore', targetDate: '2027-01-31', prescribedAction: text
    } as never]);
    const id = 'NC-QA-1';
    // The report becomes a draft, and the final check must say why.
    expect(service.finalReview().draft).toBe(true);
    expect(service.finalReview().actions.find(a => a.action.id === id)?.missing).toEqual(['evidenza di chiusura', 'verifica dell’efficacia']);
    service.updateSelectedCorrectiveAction(id, { evidenzaChiusura: 'Rapporto di intervento', verificaEfficacia: 'Nuova misura della temperatura miscelata' });
    expect(service.finalReview().incompleteActions).toBe(0);
    const actions = service.reportData().reportCorrectiveActions!;
    expect(actions.length).toBe(1);
    expect(actions[0].findingRefs?.map(ref => ref.code)).toEqual(['QA-1']);
    // A new title must not split the register prescription from the edited one.
    service.updateSelectedCorrectiveAction(id, { title: 'Miscelatore bagno 208' });
    expect(service.reportData().reportCorrectiveActions!.length).toBe(1);
  }, 30000);

  it('ogni dato mancante porta a un campo che esiste, anche dalle anteprime', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    const service = app.vracuService;
    const root: HTMLElement = fixture.nativeElement;
    service.loadDemo();
    fixture.detectChanges();
    expect(root.querySelector('app-missing-data-alert section')).toBeNull();

    service.data.set(createInitialChecklistData());
    app.setWorkspaceMode('all');
    service.expandAllSections();
    fixture.detectChanges();
    const reasons = service.finalReview().reasons;
    expect(reasons.length).toBeGreaterThan(20);
    for (const reason of reasons.filter(r => !r.include && !r.review)) {
      expect(root.querySelector(`[id="${reason.targetId}"]`), reason.message).toBeTruthy();
    }

    service.isWordPreviewModalOpen.set(true);
    fixture.detectChanges();
    const entry = [...root.querySelectorAll<HTMLButtonElement>('app-word-preview-modal [data-missing]')]
      .find(button => button.textContent?.includes('FR.AF.1:'))!;
    entry.click();
    fixture.detectChanges();
    expect(service.isWordPreviewModalOpen()).toBe(false);
    expect(service.activeSection()).toBe('sec-5');
  }, 30000);
});

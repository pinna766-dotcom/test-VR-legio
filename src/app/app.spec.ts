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
    root.querySelector<HTMLButtonElement>('app-word-preview-modal button[aria-expanded]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLInputElement>('app-word-preview-modal [data-section="8.3"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[id="doc-cap-8.3"]')).toBeTruthy();
    expect(root.querySelector<HTMLInputElement>('#survey-report [data-section="8.3"]')!.checked).toBe(true);
    service.clearSections();
    fixture.detectChanges();
    expect(service.sectionCount()).toBe(0);
    expect(root.querySelectorAll('#survey-report button:disabled').length).toBe(2);
    service.setSections([]);
  }, 30000);
});

import { AfterViewInit, ChangeDetectionStrategy, Component, computed, ElementRef, inject, output, viewChild } from '@angular/core';
import { isMitigating } from '../vracu.findings';
import { actionFrequency, effectivenessCheck } from '../vracu.prescriptions';
import { describeChange } from '../vracu.quality-fixes';
import { VracuService } from '../vracu.service';
import { SelectedCorrectiveAction } from '../vracu.types';
import { UncoveredFindings } from './uncovered-findings';

@Component({
  selector: 'app-final-report-check',
  imports: [UncoveredFindings],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './final-report-check.html',
  styles: [`
    dialog::backdrop { background: rgb(15 23 42 / 65%) }
    button, summary { cursor: pointer }
    button:disabled { cursor: default; opacity: .5 }
    summary { font-weight: 650; padding-block: .7rem }
    label { display: block; font-size: .8rem; font-weight: 600 }
    input, select, textarea {
      display: block; width: 100%; margin-top: .25rem; padding: .5rem;
      background: white; border: 1px solid #94a3b8; border-radius: .5rem;
      font-size: 1rem; line-height: 1.4; font-weight: normal;
    }
    input[aria-invalid=true], textarea[aria-invalid=true] { border-color: #b45309 }
    .link { text-align: left; text-decoration: underline; text-underline-offset: .15em; font-weight: 600; padding-block: .4rem }
    .section { border-top: 1px solid #cbd5e1; padding-block: .8rem }
    .callout { padding: .6rem .8rem; border-radius: .6rem; color: #854d0e; background: #fffbeb }
  `]
})
export class FinalReportCheck implements AfterViewInit {
  readonly s = inject(VracuService);
  readonly formats = ['Word', 'PDF'] as const;
  readonly describe = describeChange;
  readonly effectivenessCheck = effectivenessCheck;
  readonly actionFrequency = actionFrequency;
  readonly goTo = output<{ sectionId: string; targetId?: string }>();
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('panel');

  readonly pendingMitigations = computed(() => this.s.finalReview().mitigations.filter((m) => m.daApprovare.length).length);

  mitigating(action: SelectedCorrectiveAction): boolean {
    return isMitigating(action, this.s.finalReview().findings);
  }

  ngAfterViewInit(): void {
    const panel = this.dialog().nativeElement;
    if (panel.showModal) panel.showModal();
    else panel.open = true;
    const focus = this.s.reviewFocus();
    if (!focus) return;
    this.s.reviewFocus.set(null);
    const entry = [...panel.querySelectorAll<HTMLElement>('[data-reason], [data-action]')]
      .find(el => el.dataset['reason'] === focus || el.dataset['action'] === focus);
    if (!entry) return;
    // Per un'azione si apre sul primo campo vuoto.
    const field = entry.matches('textarea') ? entry
      : [...entry.querySelectorAll<HTMLInputElement>('input')].find(input => !input.value.trim()) ?? entry.querySelector<HTMLElement>('input');
    entry.scrollIntoView?.({ block: 'center' });
    field?.focus();
  }

  close(): void {
    this.dialog().nativeElement.close?.();
    this.s.reviewRequest.set(null);
    this.s.flushAutoSave();
  }

  visit(sectionId: string, targetId?: string): void {
    this.close();
    this.s.isWordPreviewModalOpen.set(false);
    this.s.isReportPreviewModalOpen.set(false);
    this.s.isUniversalPcModalOpen.set(false);
    this.goTo.emit({ sectionId, targetId });
  }
}

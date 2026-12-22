import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { DEFAULT_ALERT_THRESHOLDS } from '../vracu.constants';

function thresholdCrossValidator(group: AbstractControl): ValidationErrors | null {
  const afsMax = Number(group.get('afsMaxC')?.value);
  const acsMin = Number(group.get('acsErogazioneMinC')?.value);
  const legOrd = Number(group.get('legionellaOrdinarioUfcL')?.value);
  const legCrit = Number(group.get('legionellaCriticoUfcL')?.value);

  const errors: ValidationErrors = {};
  if (Number.isFinite(afsMax) && Number.isFinite(acsMin) && afsMax >= acsMin) {
    errors['afsNotBelowAcs'] = true;
  }
  if (Number.isFinite(legCrit) && Number.isFinite(legOrd) && legCrit > legOrd) {
    errors['critGreaterThanOrd'] = true;
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

@Component({
  selector: 'app-settings-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule],
  template: `
    <div
      class="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-in print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] border border-slate-200 flex flex-col overflow-hidden">
        <!-- Modal Header -->
        <div class="bg-brand-950 text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0 border-b border-brand-800">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0">
              <mat-icon class="text-xl! leading-none!">tune</mat-icon>
            </span>
            <div class="min-w-0">
              <h2 id="settings-modal-title" class="font-semibold text-sm sm:text-base text-white m-0 leading-snug">
                Impostazioni &amp; Soglie di Allerta
              </h2>
              <p class="text-[11px] sm:text-xs text-slate-300 mt-0.5 leading-snug">
                Personalizzazione limiti di temperatura (ACS/AFS) e concentrazioni di Legionella
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Chiudi impostazioni"
            title="Chiudi finestra"
          >
            <mat-icon class="text-lg! leading-none!">close</mat-icon>
          </button>
        </div>

        <!-- Modal Form: Scrollable Body + Pinned Footer -->
        <form [formGroup]="settingsForm" (ngSubmit)="saveSettings()" class="flex-1 min-h-0 flex flex-col">
          <div class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs text-slate-700">
          <!-- Status / Preset Bar -->
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-0.5">
              <span class="font-semibold text-slate-900 block">Profili normativi rapidi</span>
              <span class="text-[11px] text-slate-500 block">
                Applica un set preconfigurato o personalizza i singoli parametri qui sotto.
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                (click)="applyPreset('normativo')"
                class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition"
              >
                <mat-icon class="text-xs! w-3.5! h-3.5! text-emerald-600">verified</mat-icon>
                <span>Standard LG 2015</span>
              </button>
              <button
                type="button"
                (click)="applyPreset('restrittivo')"
                class="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition"
              >
                <mat-icon class="text-xs! w-3.5! h-3.5! text-indigo-600">local_hospital</mat-icon>
                <span>Restrittivo Sanitario</span>
              </button>
            </div>
          </div>

          <!-- Section 1: Temperature Alert Thresholds -->
          <div class="space-y-3">
            <div class="flex items-center justify-between border-b border-slate-200 pb-2">
              <div class="flex items-center gap-2">
                <mat-icon class="text-orange-600 text-lg!">device_thermostat</mat-icon>
                <h3 class="font-bold text-sm text-slate-900 m-0">Soglie di Allerta Termiche (°C)</h3>
              </div>
              <span class="text-[11px] text-slate-500 font-medium">Sez. 4, Sez. 8.1, Sez. 8.6 e calcolo ISTISAN</span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div class="p-3.5 rounded-xl border border-rose-200/80 bg-rose-50/40 space-y-1.5">
                <label for="threshold-acs-erogazione" class="font-semibold text-slate-900 block">
                  Limite min erogazione ACS (°C)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="threshold-acs-erogazione"
                    type="number"
                    step="0.5"
                    formControlName="acsErogazioneMinC"
                    class="no-pro-chrome w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span class="text-xs font-bold text-rose-700 shrink-0">°C</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  Predefinito: {{ defaults.acsErogazioneMinC }} °C. Regola solo le allerte: B6 e FR.AC.6 usano i 50 °C scritti nella domanda.
                </p>
              </div>

              <div class="p-3.5 rounded-xl border border-amber-200/80 bg-amber-50/40 space-y-1.5">
                <label for="threshold-acs-ricircolo" class="font-semibold text-slate-900 block">
                  Limite min ritorno ricircolo ACS (°C)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="threshold-acs-ricircolo"
                    type="number"
                    step="0.5"
                    formControlName="acsRicircoloMinC"
                    class="no-pro-chrome w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span class="text-xs font-bold text-amber-800 shrink-0">°C</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  Predefinito: {{ defaults.acsRicircoloMinC }} °C. Regola solo le allerte: B8 usa i 50 °C scritti nella domanda.
                </p>
              </div>

              <div class="p-3.5 rounded-xl border border-orange-200/80 bg-orange-50/40 space-y-1.5">
                <label for="threshold-acs-accumulo" class="font-semibold text-slate-900 block">
                  Limite min accumulo / bollitore (°C)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="threshold-acs-accumulo"
                    type="number"
                    step="0.5"
                    formControlName="acsAccumuloMinC"
                    class="no-pro-chrome w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span class="text-xs font-bold text-orange-800 shrink-0">°C</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  Predefinito: {{ defaults.acsAccumuloMinC }} °C al punto più freddo dell'accumulo (B5 / FR.AC.7).
                </p>
              </div>

              <div class="p-3.5 rounded-xl border border-sky-200/80 bg-sky-50/40 space-y-1.5">
                <label for="threshold-afs-max" class="font-semibold text-slate-900 block">
                  Limite max acqua fredda AFS (°C)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="threshold-afs-max"
                    type="number"
                    step="0.5"
                    formControlName="afsMaxC"
                    class="no-pro-chrome w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span class="text-xs font-bold text-sky-800 shrink-0">°C</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  Predefinito: {{ defaults.afsMaxC }} °C. Temperature superiori attivano allerta FR.AF.5.
                </p>
              </div>
            </div>

            @if (settingsForm.hasError('afsNotBelowAcs')) {
              <div class="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-[11px] font-medium flex items-center gap-1.5">
                <mat-icon class="text-sm! w-4! h-4! text-red-600 shrink-0">error_outline</mat-icon>
                <span>Il limite massimo AFS deve essere strettamente inferiore al limite minimo di erogazione ACS.</span>
              </div>
            }
          </div>

          <!-- Section 2: Legionella Internal Alert Thresholds (Level C) -->
          <div class="space-y-3">
            <div class="flex items-center justify-between border-b border-slate-200 pb-2">
              <div class="flex items-center gap-2">
                <mat-icon class="text-purple-600 text-lg!">science</mat-icon>
                <h3 class="font-bold text-sm text-slate-900 m-0">Soglie Interne di Allerta Legionella (UFC/L)</h3>
              </div>
              <span class="text-[11px] text-slate-500 font-medium">Livello C · Avvisi gestionali separati</span>
            </div>

            <div class="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-[11px] text-indigo-950 leading-relaxed">
              <strong>Separazione normativa (Livelli A / B / C):</strong> queste soglie generano esclusivamente <em>avvisi interni di allerta gestionale</em> per il professionista. La modifica non altera i dati originali di laboratorio, né la classificazione delle Tabelle 6, 7, 8 e 11 LG 2015, i reparti critici (&lt; LoD), la prevalenza del lotto o i limiti normativi del Piombo (D.Lgs. 18/2023).
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div class="p-3.5 rounded-xl border border-purple-200/80 bg-purple-50/35 space-y-1.5">
                <label for="threshold-legionella-ordinario" class="font-semibold text-slate-900 block">
                  Soglia interna di allerta — strutture ordinarie (UFC/L)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="threshold-legionella-ordinario"
                    type="number"
                    step="10"
                    formControlName="legionellaOrdinarioUfcL"
                    class="no-pro-chrome w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <span class="text-[11px] font-bold text-purple-800 shrink-0">UFC/L</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  Predefinito: {{ defaults.legionellaOrdinarioUfcL }} UFC/L. Genera avviso interno gestionale senza modificare Tab. 6 / Tab. 11 LG 2015.
                </p>
              </div>

              <div class="p-3.5 rounded-xl border border-fuchsia-200/80 bg-fuchsia-50/35 space-y-1.5">
                <label for="threshold-legionella-critico" class="font-semibold text-slate-900 block">
                  Soglia interna di allerta — reparti critici / spa (UFC/L)
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="threshold-legionella-critico"
                    type="number"
                    step="10"
                    formControlName="legionellaCriticoUfcL"
                    class="no-pro-chrome w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <span class="text-[11px] font-bold text-fuchsia-800 shrink-0">UFC/L</span>
                </div>
                <p class="text-[11px] text-slate-500">
                  Predefinito: {{ defaults.legionellaCriticoUfcL }} UFC/L. Avviso interno gestionale (non sostituisce il criterio &lt; LoD né Tab. 8).
                </p>
              </div>
            </div>

            @if (settingsForm.hasError('critGreaterThanOrd')) {
              <div class="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-[11px] font-medium flex items-center gap-1.5">
                <mat-icon class="text-sm! w-4! h-4! text-red-600 shrink-0">error_outline</mat-icon>
                <span>La soglia per reparti critici non può essere superiore alla soglia ordinaria.</span>
              </div>
            }
          </div>

          @if (settingsForm.invalid && !settingsForm.hasError('afsNotBelowAcs') && !settingsForm.hasError('critGreaterThanOrd')) {
            <div class="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800 text-[11px] font-medium flex items-center gap-1.5">
              <mat-icon class="text-sm! w-4! h-4! text-red-600 shrink-0">error_outline</mat-icon>
              <span>Inserire valori numerici validi compresi negli intervalli tecnici consentiti (es. ACS 25–85 °C, AFS 5–40 °C, Legionella ≥ 1 UFC/L).</span>
            </div>
          }

          <!-- Apply to active survey toggle -->
          <label class="flex items-start gap-2.5 p-3.5 bg-blue-50/60 hover:bg-blue-50 border border-blue-200 rounded-xl cursor-pointer transition-colors">
            <input
              type="checkbox"
              formControlName="applyToCurrentSurvey"
              class="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div class="space-y-0.5">
              <span class="font-semibold text-slate-900 block">
                Applica subito e ricalcola i rilievi già presenti nel sopralluogo corrente
              </span>
              <span class="text-[11px] text-slate-600 block">
                Aggiorna gli esiti termici (Sez. 8.1 e 8.6), gli hook su Sez. 5/7 e ricalcola gli avvisi interni di allerta (i criteri tecnici LG 2015 e i limiti normativi restano invariati).
              </span>
            </div>
          </label>

          <!-- Section 3: Auto-save interval preferences -->
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <mat-icon class="text-emerald-600 text-base! w-4! h-4!">save</mat-icon>
                <span class="font-bold text-slate-900">Salvataggio Automatico Locale</span>
              </div>
              <button
                type="button"
                (click)="vracuService.toggleAutoSave(!vracuService.isAutoSaveActive())"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition"
                [class.bg-emerald-50]="vracuService.isAutoSaveActive()"
                [class.text-emerald-800]="vracuService.isAutoSaveActive()"
                [class.border-emerald-300]="vracuService.isAutoSaveActive()"
                [class.bg-stone-100]="!vracuService.isAutoSaveActive()"
                [class.text-stone-700]="!vracuService.isAutoSaveActive()"
                [class.border-stone-300]="!vracuService.isAutoSaveActive()"
              >
                {{ vracuService.isAutoSaveActive() ? 'Attivo' : 'Sospeso' }}
              </button>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>Frequenza creazione snapshot di sicurezza:</span>
              <div class="inline-flex items-center gap-1.5">
                @for (sec of [15, 30, 60]; track sec) {
                  <button
                    type="button"
                    (click)="vracuService.setAutoSaveInterval(sec)"
                    class="px-2.5 py-1 rounded-lg font-semibold border cursor-pointer transition"
                    [class.bg-brand-800]="vracuService.autoSaveIntervalSec() === sec"
                    [class.text-white]="vracuService.autoSaveIntervalSec() === sec"
                    [class.border-brand-800]="vracuService.autoSaveIntervalSec() === sec"
                    [class.bg-white]="vracuService.autoSaveIntervalSec() !== sec"
                    [class.text-slate-700]="vracuService.autoSaveIntervalSec() !== sec"
                    [class.border-slate-300]="vracuService.autoSaveIntervalSec() !== sec"
                  >
                    {{ sec }}s
                  </button>
                }
              </div>
            </div>
          </div>
          </div>

          <!-- Pinned Modal Footer -->
          <div class="shrink-0 bg-slate-50 px-4 sm:px-6 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              (click)="resetToDefaults()"
              class="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <mat-icon class="text-sm! w-4! h-4! leading-none!">restart_alt</mat-icon>
              <span>Ripristina Predefiniti</span>
            </button>

            <div class="flex items-center gap-2 ml-auto">
              <button
                type="button"
                (click)="closeModal.emit()"
                class="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <mat-icon class="text-sm! w-4! h-4! leading-none!">close</mat-icon>
                <span>Annulla</span>
              </button>
              <button
                type="submit"
                [disabled]="settingsForm.invalid"
                class="px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer whitespace-nowrap"
              >
                <mat-icon class="text-sm! w-4! h-4! leading-none!">save</mat-icon>
                <span>Salva Soglie</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `
})
export class SettingsModal {
  readonly vracuService = inject(VracuService);
  readonly closeModal = output<void>();
  readonly defaults = DEFAULT_ALERT_THRESHOLDS;

  readonly settingsForm = new FormGroup(
    {
      acsErogazioneMinC: new FormControl<number>(this.vracuService.alertThresholds().acsErogazioneMinC, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(25), Validators.max(85)]
      }),
      acsRicircoloMinC: new FormControl<number>(this.vracuService.alertThresholds().acsRicircoloMinC, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(25), Validators.max(85)]
      }),
      acsAccumuloMinC: new FormControl<number>(this.vracuService.alertThresholds().acsAccumuloMinC, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(35), Validators.max(95)]
      }),
      afsMaxC: new FormControl<number>(this.vracuService.alertThresholds().afsMaxC, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(5), Validators.max(40)]
      }),
      legionellaOrdinarioUfcL: new FormControl<number>(this.vracuService.alertThresholds().legionellaOrdinarioUfcL, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(1), Validators.max(1000000)]
      }),
      legionellaCriticoUfcL: new FormControl<number>(this.vracuService.alertThresholds().legionellaCriticoUfcL, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(1), Validators.max(1000000)]
      }),
      applyToCurrentSurvey: new FormControl<boolean>(true, { nonNullable: true })
    },
    { validators: thresholdCrossValidator }
  );

  applyPreset(preset: 'normativo' | 'restrittivo'): void {
    if (preset === 'normativo') {
      this.settingsForm.patchValue({
        acsErogazioneMinC: DEFAULT_ALERT_THRESHOLDS.acsErogazioneMinC,
        acsRicircoloMinC: DEFAULT_ALERT_THRESHOLDS.acsRicircoloMinC,
        acsAccumuloMinC: DEFAULT_ALERT_THRESHOLDS.acsAccumuloMinC,
        afsMaxC: DEFAULT_ALERT_THRESHOLDS.afsMaxC,
        legionellaOrdinarioUfcL: DEFAULT_ALERT_THRESHOLDS.legionellaOrdinarioUfcL,
        legionellaCriticoUfcL: DEFAULT_ALERT_THRESHOLDS.legionellaCriticoUfcL
      });
    } else {
      this.settingsForm.patchValue({
        acsErogazioneMinC: 55,
        acsRicircoloMinC: 55,
        acsAccumuloMinC: 60,
        afsMaxC: 18,
        legionellaOrdinarioUfcL: 100,
        legionellaCriticoUfcL: 50
      });
    }
  }

  resetToDefaults(): void {
    const applyToSurvey = this.settingsForm.controls.applyToCurrentSurvey.value;
    const restored = this.vracuService.resetAlertThresholds(applyToSurvey);
    this.settingsForm.patchValue({
      acsErogazioneMinC: restored.acsErogazioneMinC,
      acsRicircoloMinC: restored.acsRicircoloMinC,
      acsAccumuloMinC: restored.acsAccumuloMinC,
      afsMaxC: restored.afsMaxC,
      legionellaOrdinarioUfcL: restored.legionellaOrdinarioUfcL,
      legionellaCriticoUfcL: restored.legionellaCriticoUfcL
    });
  }

  saveSettings(): void {
    if (this.settingsForm.invalid) {
      this.settingsForm.markAllAsTouched();
      return;
    }
    const raw = this.settingsForm.getRawValue();
    this.vracuService.updateAlertThresholds(
      {
        acsErogazioneMinC: Number(raw.acsErogazioneMinC),
        acsRicircoloMinC: Number(raw.acsRicircoloMinC),
        acsAccumuloMinC: Number(raw.acsAccumuloMinC),
        afsMaxC: Number(raw.afsMaxC),
        legionellaOrdinarioUfcL: Number(raw.legionellaOrdinarioUfcL),
        legionellaCriticoUfcL: Number(raw.legionellaCriticoUfcL)
      },
      { applyToCurrentSurvey: raw.applyToCurrentSurvey }
    );
    this.closeModal.emit();
  }
}

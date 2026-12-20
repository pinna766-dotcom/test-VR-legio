import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { VracuService } from '../vracu.service';
import { VracuManagementService } from './vracu-management.service';
import {
  ClientEntity,
  ClientSummaryReport,
  CorrectiveActionRegisterItem,
  CorrectiveActionTrackingStatus,
  DeadlineUrgency,
  DvrRevisionStatus,
  FacilityPlantEntity,
  MaintenanceInterventionType,
  MaintenanceStatus,
  ManagementAuditCategory,
  SamplingReminderStatus,
  SurveyComparisonDelta
} from './vracu-management.types';
import { computeNextDvrRevisionCode, correctiveActionVerificationError, formatIsoDate, MAINTENANCE_TYPE_LABELS } from './vracu-management.logic';
import { NonConformitiesRegister } from './non-conformities-register';
import { buildDeadlinesIcs } from './vracu-management.ics';

export type ManagementHubTab =
  | 'dashboard'
  | 'clients'
  | 'comparison'
  | 'nc_actions'
  | 'maintenance_dvr'
  | 'audit_export';

@Component({
  selector: 'app-vracu-management-hub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule, NonConformitiesRegister],
  templateUrl: './vracu-management-hub.html'
})
export class VracuManagementHub {
  readonly vracuService = inject(VracuService);
  readonly mgmt = inject(VracuManagementService);

  readonly returnToSurvey = output<void>();

  readonly activeTab = signal<ManagementHubTab>('dashboard');
  readonly selectedClientFilter = signal<string>('');
  readonly selectedFacilityFilter = signal<string>('');
  readonly searchQuery = signal<string>('');

  // Sub-filters per tab
  readonly deadlineViewMode = signal<'list' | 'calendar'>('list');
  readonly caStatusFilter = signal<'all' | CorrectiveActionTrackingStatus>('all');
  readonly analyticalParamFilter = signal<'all' | 'LEGIONELLA' | 'PIOMBO'>('all');
  readonly analyticalOutcomeFilter = signal<'all' | 'superamento' | 'conforme' | 'in_attesa'>('all');
  readonly auditCategoryFilter = signal<'all' | ManagementAuditCategory>('all');

  // Comparison state (#4)
  readonly compareOlderId = signal<string>('');
  readonly compareNewerId = signal<string>('');

  // Client / Facility edit panels & Client Summary Report panel (#2, #13)
  readonly editingClientId = signal<string | null>(null);
  readonly editingFacilityId = signal<string | null>(null);
  readonly activeClientReportId = signal<string | null>(null);

  // Inline note editing state for CA
  readonly editingCaKey = signal<string | null>(null);

  // Multi-select deletion state for Dashboard surveys table
  private readonly rawSelectedSurveyIds = signal<Set<string>>(new Set());

  readonly tabs: { id: ManagementHubTab; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Dashboard & Scadenze', icon: 'dashboard' },
    { id: 'clients', label: 'Clienti & Strutture', icon: 'domain' },
    { id: 'comparison', label: 'Confronto & Analisi', icon: 'compare_arrows' },
    { id: 'nc_actions', label: 'NC & Azioni Correttive', icon: 'assignment_late' },
    { id: 'maintenance_dvr', label: 'Manutenzioni & DVR', icon: 'build_circle' },
    { id: 'audit_export', label: 'Cronologia & Export', icon: 'history' }
  ];

  readonly maintenanceTypeOptions: { value: MaintenanceInterventionType; label: string }[] = (
    Object.entries(MAINTENANCE_TYPE_LABELS) as [MaintenanceInterventionType, string][]
  ).map(([value, label]) => ({ value, label }));

  // --- REACTIVE FORMS ---
  readonly clientEditForm = new FormGroup({
    ragioneSociale: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    cfPiva: new FormControl('', { nonNullable: true }),
    referente: new FormControl('', { nonNullable: true }),
    emailPec: new FormControl('', { nonNullable: true }),
    recapito: new FormControl('', { nonNullable: true }),
    indirizzoSedeLegale: new FormControl('', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true })
  });

  readonly facilityEditForm = new FormGroup({
    denominazione: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    indirizzo: new FormControl('', { nonNullable: true }),
    gidiReferente: new FormControl('', { nonNullable: true }),
    frequenzaCampionamentoMesi: new FormControl<string>('', { nonNullable: true }),
    prossimoRiesameDvr: new FormControl('', { nonNullable: true }),
    noteImpianto: new FormControl('', { nonNullable: true })
  });

  readonly caUpdateForm = new FormGroup({
    status: new FormControl<CorrectiveActionTrackingStatus>('da_avviare', { nonNullable: true }),
    responsabileOverride: new FormControl('', { nonNullable: true }),
    dueDateIso: new FormControl('', { nonNullable: true }),
    completedDateIso: new FormControl('', { nonNullable: true }),
    verificationNote: new FormControl('', { nonNullable: true })
  });

  readonly maintenanceForm = new FormGroup({
    facilityId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    dataIntervento: new FormControl(formatIsoDate(new Date()), { nonNullable: true, validators: [Validators.required] }),
    tipo: new FormControl<MaintenanceInterventionType>('pulizia_serbatoi', { nonNullable: true }),
    descrizione: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(4)] }),
    esecutore: new FormControl('', { nonNullable: true }),
    esito: new FormControl<MaintenanceStatus>('eseguita', { nonNullable: true }),
    prossimaScadenza: new FormControl('', { nonNullable: true }),
    riferimentoVerbale: new FormControl('', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true })
  });

  readonly dvrRevisionForm = new FormGroup({
    facilityId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    surveyId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    revisionCode: new FormControl('', { nonNullable: true }),
    dataEmissione: new FormControl(formatIsoDate(new Date()), { nonNullable: true, validators: [Validators.required] }),
    redattore: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    approvatoreGidi: new FormControl('', { nonNullable: true }),
    motivoRevisione: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(4)] }),
    stato: new FormControl<DvrRevisionStatus>('emesso', { nonNullable: true }),
    dataProssimoRiesame: new FormControl('', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true })
  });

  readonly maintenanceFormSubmitted = signal<boolean>(false);
  readonly dvrFormSubmitted = signal<boolean>(false);

  // --- FILTERED COMPUTEDS ---
  readonly effectiveClientFilter = computed<string>(() => {
    const cid = this.selectedClientFilter();
    if (!cid) return '';
    return this.mgmt.clients().some((c) => c.clientId === cid) ? cid : '';
  });

  readonly effectiveFacilityFilter = computed<string>(() => {
    const fid = this.selectedFacilityFilter();
    if (!fid) return '';
    return this.mgmt.facilities().some((f) => f.facilityId === fid) ? fid : '';
  });

  readonly facilitiesForSelectedClient = computed(() => {
    const cid = this.effectiveClientFilter();
    const list = this.mgmt.facilities();
    return cid ? list.filter((f) => f.clientId === cid) : list;
  });

  readonly ambiguousFacilities = computed(() => {
    const fid = this.effectiveFacilityFilter();
    return this.facilitiesForSelectedClient().filter((f) =>
      (!fid || f.facilityId === fid) && f.indirizziSopralluoghi.length > 1
    );
  });

  readonly surveyAddresses = computed(() => new Map(
    this.mgmt.surveyIndex().map((s) => [s.surveyId, s.indirizzoSopralluogo] as const)
  ));

  private matchesGlobalFilters(item: { clientId?: string; facilityId?: string }, searchableText: string): boolean {
    const cid = this.effectiveClientFilter();
    const fid = this.effectiveFacilityFilter();
    const q = this.searchQuery().trim().toLowerCase();
    if (cid && item.clientId !== cid) return false;
    if (fid && item.facilityId !== fid) return false;
    if (q && !searchableText.toLowerCase().includes(q)) return false;
    return true;
  }

  readonly filteredClients = computed(() => {
    const cid = this.effectiveClientFilter();
    const q = this.searchQuery().trim().toLowerCase();
    return this.mgmt.clients().filter((c) => {
      if (cid && c.clientId !== cid) return false;
      if (!q) return true;
      return (
        c.ragioneSociale.toLowerCase().includes(q) ||
        c.cfPiva.toLowerCase().includes(q) ||
        c.referente.toLowerCase().includes(q)
      );
    });
  });

  readonly filteredSurveys = computed(() =>
    this.mgmt
      .surveyIndex()
      .filter((s) =>
        this.matchesGlobalFilters(
          s,
          `${s.clientName} ${s.facilityName} ${s.indirizzoSopralluogo} ${s.tecnico} ${s.dataSopralluogo} ${s.classePrioritaLabel}`
        )
      )
  );

  readonly validSelectedSurveyIds = computed<Set<string>>(() => {
    const visible = new Set(this.filteredSurveys().map((s) => s.surveyId));
    const next = new Set<string>();
    for (const id of this.rawSelectedSurveyIds()) {
      if (visible.has(id)) next.add(id);
    }
    return next;
  });

  readonly selectedSurveyCount = computed<number>(() => this.validSelectedSurveyIds().size);

  readonly allFilteredSurveysSelected = computed<boolean>(() => {
    const total = this.filteredSurveys().length;
    return total > 0 && this.selectedSurveyCount() === total;
  });

  readonly filteredDeadlines = computed(() =>
    this.mgmt
      .deadlines()
      .filter((d) =>
        this.matchesGlobalFilters(d, `${d.clientName} ${d.facilityName} ${d.title} ${d.categoryLabel} ${d.description}`)
      )
  );

  /** Scarica le scadenze visibili (filtri applicati) come file .ics per il calendario. */
  exportDeadlinesIcs(): void {
    const ics = buildDeadlinesIcs(this.filteredDeadlines());
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `scadenze-vr-legio-${new Date().toISOString().slice(0, 10)}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  readonly filteredCalendarGroups = computed(() => {
    const allowedIds = new Set(this.filteredDeadlines().map((d) => d.id));
    return this.mgmt
      .calendarGroups()
      .map((g) => ({
        ...g,
        items: g.items.filter((i) => allowedIds.has(i.id))
      }))
      .filter((g) => g.items.length > 0);
  });

  readonly filteredSamplingReminders = computed(() =>
    this.mgmt
      .samplingReminders()
      .filter((r) =>
        this.matchesGlobalFilters(r, `${r.clientName} ${r.facilityName} ${r.classePrioritaLabel} ${r.intervalLabel}`)
      )
  );

  readonly filteredNonConformities = computed(() =>
    this.mgmt.nonConformities().filter((nc) =>
      this.matchesGlobalFilters(
        nc,
        `${nc.clientName} ${nc.facilityName} ${nc.code} ${nc.title} ${nc.detail} ${nc.sourceLabel}`
      )
    )
  );

  readonly filteredCorrectiveActions = computed(() => {
    const st = this.caStatusFilter();
    return this.mgmt.correctiveActions().filter((ca) => {
      if (st !== 'all' && ca.status !== st) return false;
      return this.matchesGlobalFilters(
        ca,
        `${ca.clientName} ${ca.facilityName} ${this.surveyAddresses().get(ca.surveyId) || ''} ${ca.title} ${ca.responsabile} ${ca.priorita}`
      );
    });
  });

  readonly filteredAnalyticalRows = computed(() => {
    const param = this.analyticalParamFilter();
    const outcome = this.analyticalOutcomeFilter();
    return this.mgmt.analyticalHistory().filter((r) => {
      if (param !== 'all' && r.parameterGroup !== param) return false;
      if (outcome !== 'all' && (r.esitoConformita || 'in_attesa') !== outcome) return false;
      return this.matchesGlobalFilters(
        r,
        `${r.clientName} ${r.facilityName} ${r.puntoPrelievo} ${r.parameterLabel} ${r.valoreRilevato} ${r.laboratorio}`
      );
    });
  });

  readonly filteredMaintenance = computed(() =>
    this.mgmt
      .maintenanceRegister()
      .filter((m) =>
        this.matchesGlobalFilters(
          m,
          `${m.clientName} ${m.facilityName} ${m.tipoLabel} ${m.descrizione} ${m.esecutore} ${m.riferimentoVerbale}`
        )
      )
  );

  readonly filteredDvrRevisions = computed(() =>
    this.mgmt
      .dvrRevisions()
      .filter((r) =>
        this.matchesGlobalFilters(
          r,
          `${r.clientName} ${r.facilityName} ${r.revisionCode} ${r.redattore} ${r.motivoRevisione}`
        )
      )
  );

  readonly filteredAuditLog = computed(() => {
    const cat = this.auditCategoryFilter();
    return this.mgmt.auditLog().filter((a) => {
      if (cat !== 'all' && a.category !== cat) return false;
      return this.matchesGlobalFilters(a, `${a.action} ${a.summary} ${a.actor} ${a.category}`);
    });
  });

  /** Confronto automatico o selezionato tra due sopralluoghi (#4) */
  readonly effectiveComparePair = computed<{ olderId: string; newerId: string }>(() => {
    const explicitOld = this.compareOlderId();
    const explicitNew = this.compareNewerId();
    if (explicitOld && explicitNew && explicitOld !== explicitNew) {
      return { olderId: explicitOld, newerId: explicitNew };
    }
    // Seleziona di default i 2 sopralluoghi più recenti della prima struttura che ne possiede almeno 2
    const multiFac = this.mgmt.facilities().find((f) => f.surveyIds.length >= 2);
    if (multiFac) {
      return { olderId: multiFac.surveyIds[1], newerId: multiFac.surveyIds[0] };
    }
    const all = this.mgmt.surveyIndex();
    if (all.length >= 2) {
      return { olderId: all[1].surveyId, newerId: all[0].surveyId };
    }
    return { olderId: '', newerId: '' };
  });

  readonly comparisonDelta = computed<SurveyComparisonDelta | null>(() => {
    const pair = this.effectiveComparePair();
    if (!pair.olderId || !pair.newerId) return null;
    return this.mgmt.compareSurveys(pair.olderId, pair.newerId);
  });

  readonly activeClientReport = computed<ClientSummaryReport | null>(() => {
    const cid = this.activeClientReportId();
    if (!cid) return null;
    return this.mgmt.buildClientReport(cid);
  });

  readonly surveysForDvrSelectedFacility = computed(() => {
    const fid = this.dvrRevisionForm.controls.facilityId.value;
    const all = this.mgmt.surveyIndex();
    return fid ? all.filter((s) => s.facilityId === fid) : all;
  });

  // --- NAVIGATION & FILTERS ---
  setTab(tab: ManagementHubTab): void {
    this.activeTab.set(tab);
    if (tab === 'maintenance_dvr') {
      this.prefillFormsIfEmpty();
    }
  }

  onClientFilterChange(clientId: string): void {
    this.selectedClientFilter.set(clientId);
    this.selectedFacilityFilter.set('');
  }

  onFacilityFilterChange(facilityId: string): void {
    this.selectedFacilityFilter.set(facilityId);
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
  }

  clearFilters(): void {
    this.selectedClientFilter.set('');
    this.selectedFacilityFilter.set('');
    this.searchQuery.set('');
  }

  // --- CLIENT & FACILITY HELPERS ---
  getFacilitiesForClient(clientId: string): FacilityPlantEntity[] {
    return this.mgmt.facilities().filter((f) => f.clientId === clientId);
  }

  getSurveysForFacility(facilityId: string) {
    return this.mgmt.surveyIndex().filter((s) => s.facilityId === facilityId);
  }

  startEditClient(client: ClientEntity): void {
    this.editingClientId.set(client.clientId);
    this.editingFacilityId.set(null);
    this.clientEditForm.setValue({
      ragioneSociale: client.ragioneSociale,
      cfPiva: client.cfPiva,
      referente: client.referente,
      emailPec: client.emailPec,
      recapito: client.recapito,
      indirizzoSedeLegale: client.indirizzoSedeLegale,
      note: client.note
    });
  }

  saveClientEdit(): void {
    const cid = this.editingClientId();
    if (!cid || this.clientEditForm.invalid) return;
    this.mgmt.updateClientMetadata(cid, this.clientEditForm.getRawValue());
    this.editingClientId.set(null);
  }

  startEditFacility(fac: FacilityPlantEntity): void {
    this.editingFacilityId.set(fac.facilityId);
    this.editingClientId.set(null);
    this.facilityEditForm.setValue({
      denominazione: fac.denominazione,
      indirizzo: fac.indirizzo,
      gidiReferente: fac.gidiReferente,
      frequenzaCampionamentoMesi:
        fac.frequenzaCampionamentoMesi !== null ? String(fac.frequenzaCampionamentoMesi) : '',
      prossimoRiesameDvr: fac.prossimoRiesameDvr,
      noteImpianto: fac.noteImpianto
    });
  }

  saveFacilityEdit(clientId: string): void {
    const fid = this.editingFacilityId();
    if (!fid || this.facilityEditForm.invalid) return;
    const raw = this.facilityEditForm.getRawValue();
    const parsedMonths = raw.frequenzaCampionamentoMesi.trim()
      ? Number(raw.frequenzaCampionamentoMesi.trim())
      : null;
    this.mgmt.updateFacilityMetadata(fid, {
      clientId,
      denominazione: raw.denominazione,
      indirizzo: raw.indirizzo,
      gidiReferente: raw.gidiReferente,
      frequenzaCampionamentoMesi:
        parsedMonths !== null && Number.isFinite(parsedMonths) && parsedMonths > 0 ? parsedMonths : null,
      prossimoRiesameDvr: raw.prossimoRiesameDvr,
      noteImpianto: raw.noteImpianto
    });
    this.editingFacilityId.set(null);
  }

  openClientReport(clientId: string): void {
    this.activeClientReportId.set(clientId);
  }

  closeClientReport(): void {
    this.activeClientReportId.set(null);
  }

  openSurvey(surveyId: string): void {
    if (this.mgmt.openSurveyInEditor(surveyId)) {
      this.returnToSurvey.emit();
    }
  }

  startFollowUpSurvey(sourceSurveyId: string): void {
    const createdId = this.mgmt.createFollowUpSurvey(sourceSurveyId);
    if (createdId) {
      this.returnToSurvey.emit();
    }
  }

  compareFacilityLatestTwo(fac: FacilityPlantEntity): void {
    if (fac.surveyIds.length >= 2) {
      this.compareOlderId.set(fac.surveyIds[1]);
      this.compareNewerId.set(fac.surveyIds[0]);
      this.activeTab.set('comparison');
    }
  }

  // --- ARCHIVE DELETION CONTROLS (SYNCHRONIZED WITH SURVEY ARCHIVE MODAL) ---
  isSurveySelected(surveyId: string): boolean {
    return this.validSelectedSurveyIds().has(surveyId);
  }

  toggleSurveySelect(surveyId: string): void {
    this.rawSelectedSurveyIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(surveyId)) {
        next.delete(surveyId);
      } else {
        next.add(surveyId);
      }
      return next;
    });
  }

  toggleSelectAllFilteredSurveys(): void {
    if (this.allFilteredSurveysSelected()) {
      this.rawSelectedSurveyIds.set(new Set());
    } else {
      this.rawSelectedSurveyIds.set(new Set(this.filteredSurveys().map((s) => s.surveyId)));
    }
  }

  clearSurveySelection(): void {
    this.rawSelectedSurveyIds.set(new Set());
  }

  deleteSingleSurvey(surveyId: string): void {
    this.mgmt.requestDeleteSingleSurvey(surveyId);
  }

  deleteSelectedSurveys(): void {
    const ids = Array.from(this.validSelectedSurveyIds());
    if (ids.length === 0) return;
    this.mgmt.requestDeleteMultipleSurveys(ids);
  }

  deleteFacilitySurveys(fac: FacilityPlantEntity): void {
    if (!fac.surveyIds || fac.surveyIds.length === 0) return;
    this.mgmt.requestDeleteMultipleSurveys(fac.surveyIds);
  }

  clearAllArchive(): void {
    this.mgmt.requestClearAllArchive();
  }

  // --- CA UPDATES ---
  startEditCa(ca: CorrectiveActionRegisterItem, forClosure = false): void {
    this.editingCaKey.set(ca.actionKey);
    this.caUpdateForm.setValue({
      status: forClosure ? 'verificata_chiusa' : ca.status,
      responsabileOverride: ca.responsabile,
      dueDateIso: ca.dueDateIso,
      completedDateIso: ca.prescriptionChanged ? '' : ca.completedDateIso,
      verificationNote: ca.prescriptionChanged ? '' : ca.verificationNote
    });
  }

  caVerificationError(): string {
    return correctiveActionVerificationError(this.caUpdateForm.getRawValue());
  }

  saveCaUpdate(ca: CorrectiveActionRegisterItem): void {
    if (this.mgmt.updateCorrectiveActionOverlay(ca, this.caUpdateForm.getRawValue())) {
      this.editingCaKey.set(null);
    }
  }

  startCa(ca: CorrectiveActionRegisterItem): void {
    if (ca.status === 'da_avviare') this.mgmt.updateCorrectiveActionOverlay(ca, { status: 'in_corso' });
  }

  // --- MAINTENANCE & DVR FORMS ---
  private prefillFormsIfEmpty(): void {
    const firstFac = this.mgmt.facilities()[0];
    if (firstFac) {
      if (!this.maintenanceForm.controls.facilityId.value) {
        this.maintenanceForm.controls.facilityId.setValue(firstFac.facilityId);
      }
      if (!this.dvrRevisionForm.controls.facilityId.value) {
        this.onDvrFacilityChange(firstFac.facilityId);
      }
    }
    const defaultTech = this.vracuService.data().general?.tecnico || '';
    if (defaultTech && !this.dvrRevisionForm.controls.redattore.value) {
      this.dvrRevisionForm.controls.redattore.setValue(defaultTech);
    }
  }

  onDvrFacilityChange(facilityId: string): void {
    const fac = this.mgmt.facilities().find((f) => f.facilityId === facilityId);
    const nextCode = facilityId
      ? computeNextDvrRevisionCode(facilityId, this.mgmt.dvrRevisions())
      : 'Rev. 00';
    this.dvrRevisionForm.patchValue({
      facilityId,
      surveyId: fac?.latestSurveyId || '',
      revisionCode: nextCode,
      approvatoreGidi: fac?.gidiReferente || ''
    });
  }

  submitMaintenanceEntry(): void {
    this.maintenanceFormSubmitted.set(true);
    if (this.maintenanceForm.invalid) return;
    const val = this.maintenanceForm.getRawValue();
    this.mgmt.addMaintenanceEntry(val);
    this.maintenanceFormSubmitted.set(false);
    this.maintenanceForm.patchValue({
      descrizione: '',
      riferimentoVerbale: '',
      note: '',
      prossimaScadenza: ''
    });
  }

  submitDvrRevision(): void {
    this.dvrFormSubmitted.set(true);
    if (this.dvrRevisionForm.invalid) return;
    const val = this.dvrRevisionForm.getRawValue();
    const created = this.mgmt.addDvrRevision(val);
    this.dvrFormSubmitted.set(false);
    if (created) {
      const nextCode = computeNextDvrRevisionCode(created.facilityId, this.mgmt.dvrRevisions());
      this.dvrRevisionForm.patchValue({
        revisionCode: nextCode,
        motivoRevisione: '',
        note: ''
      });
    }
  }

  // --- FORMATTING / STYLING HELPERS ---
  getUrgencyBadgeClass(urgency: DeadlineUrgency): string {
    switch (urgency) {
      case 'scaduta':
        return 'bg-rose-100 text-rose-900 border-rose-300';
      case 'in_scadenza':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'programmata':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'completata':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  }

  getUrgencyLabel(urgency: DeadlineUrgency, daysRemaining: number | null): string {
    if (urgency === 'scaduta') {
      return daysRemaining !== null ? `Scaduta da ${Math.abs(daysRemaining)} gg` : 'Scaduta';
    }
    if (urgency === 'in_scadenza') {
      return daysRemaining !== null ? `Scade tra ${daysRemaining} gg` : 'In scadenza';
    }
    if (urgency === 'programmata') {
      return daysRemaining !== null ? `Tra ${daysRemaining} gg` : 'Programmata';
    }
    if (urgency === 'completata') return 'Completata';
    return 'Data da definire';
  }

  getSamplingStatusClass(status: SamplingReminderStatus): string {
    switch (status) {
      case 'scaduto':
        return 'bg-rose-100 text-rose-900 border-rose-300';
      case 'in_scadenza':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'programmato':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  }

  getSamplingStatusLabel(status: SamplingReminderStatus): string {
    switch (status) {
      case 'scaduto':
        return 'Scaduto';
      case 'in_scadenza':
        return 'In scadenza (≤30 gg)';
      case 'programmato':
        return 'Programmato';
      default:
        return 'Da pianificare';
    }
  }

  getDeltaBadgeClass(delta: number): string {
    if (delta < 0) return 'bg-emerald-100 text-emerald-900 border-emerald-300';
    if (delta > 0) return 'bg-rose-100 text-rose-900 border-rose-300';
    return 'bg-slate-100 text-slate-700 border-slate-300';
  }

  formatSignedDelta(delta: number | null): string {
    if (delta === null) return 'n.d.';
    if (delta > 0) return `+${delta}`;
    return String(delta);
  }

  formatTimestamp(iso: string): string {
    if (!iso) return '—';
    return iso.replace('T', ' ').slice(0, 16);
  }
}

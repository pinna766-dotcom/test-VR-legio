import { computed, inject, Injectable, signal } from '@angular/core';
import { VracuService } from '../vracu.service';
import { createDemoChecklistData } from '../vracu.logic';
import { VracuChecklistData } from '../vracu.types';
import {
  appendNonConformityProgressNoteToStore,
  cardClosureError,
  closureNote,
  extractNonConformitiesRegister,
  registerCards,
  type CardClosure,
  type RegisterCard,
  buildClientAndFacilityRegistry,
  buildClientSummaryReport,
  compareConsecutiveSurveys,
  computeArchiveDeletionImpact,
  computeNextDvrRevisionCode,
  correctiveActionPrescription,
  correctiveActionVerificationError,
  createAuditEntry,
  createEmptyManagementStore,
  deriveClientId,
  deriveFacilityId,
  formatIsoDate,
  MAINTENANCE_TYPE_LABELS,
  pruneManagementStoreForDeletedSurveys,
  removeNonConformityProgressNoteFromStore,
  sanitizeManagementStore
} from './vracu-management.logic';
import {
  ArchiveDeletionImpact,
  ClientMetadataOverride,
  ClientSummaryReport,
  CorrectiveActionOverlay,
  CorrectiveActionRegisterItem,
  DvrRevisionRecord,
  DvrRevisionStatus,
  FacilityMetadataOverride,
  MaintenanceInterventionType,
  MaintenanceLogEntry,
  MaintenanceStatus,
  ManagementAuditCategory,
  ManagementOverlayStore,
  NonConformityOverlay,
  NonConformityProgressNote,
  NonConformityRecord,
  NonConformityStatus,
  SurveyComparisonDelta
} from './vracu-management.types';

const MANAGEMENT_STORE_KEY = 'vracu_management_store_v1';
const MAX_AUDIT_ENTRIES = 300;


@Injectable({
  providedIn: 'root'
})
export class VracuManagementService {
  private readonly vracuService = inject(VracuService);

  readonly store = signal<ManagementOverlayStore>(this.loadStore());
  readonly referenceDateIso = signal<string>(formatIsoDate(new Date()));

  /** Stato del modale di conferma cancellazione fascicoli (singola, multipla o svuota archivio) */
  readonly pendingArchiveDeletion = signal<ArchiveDeletionImpact | null>(null);
  /** Nome file dell'ultimo backup JSON scaricato prima di confermare la cancellazione */
  readonly lastDeletionBackupFilename = signal<string | null>(null);
  readonly preparingDeletionBackup = signal(false);

  /** Sorgente unica dei sopralluoghi (senza duplicazione): legge attivo + archivio di VracuService */
  readonly allSurveys = computed<VracuChecklistData[]>(() => {
    // Dipendenze reattive su stato attivo e archivio
    this.vracuService.data();
    this.vracuService.archivedSurveys();
    this.vracuService.archiveRevision();
    return this.vracuService.getAllStoredSurveys();
  });

  /** Registro completo derivato deterministicamente */
  readonly registry = computed(() => {
    const surveys = this.allSurveys();
    const currentStore = this.store();
    const activeId = this.vracuService.data().surveyId;
    const refDate = this.referenceDateIso();
    const thresholds = this.vracuService.alertThresholds();
    return buildClientAndFacilityRegistry(surveys, currentStore, activeId, refDate, thresholds);
  });

  readonly dashboardMetrics = computed(() => this.registry().dashboardMetrics);
  readonly clients = computed(() => this.registry().clients);
  readonly facilities = computed(() => this.registry().facilities);
  readonly surveyIndex = computed(() => this.registry().surveyIndex);
  readonly nonConformities = computed(() => this.registry().nonConformities);
  readonly correctiveActions = computed(() => this.registry().correctiveActions);
  readonly samplingReminders = computed(() => this.registry().samplingReminders);
  readonly analyticalHistory = computed(() => this.registry().analyticalHistory);
  readonly maintenanceRegister = computed(() => this.registry().maintenanceRegister);
  readonly deadlines = computed(() => this.registry().deadlines);
  readonly calendarGroups = computed(() => this.registry().calendarGroups);
  readonly dvrRevisions = computed(() =>
    [...this.store().dvrRevisions].sort((a, b) => (b.dataEmissione || '').localeCompare(a.dataEmissione || ''))
  );
  readonly auditLog = computed(() =>
    [...this.store().auditLog].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
  );

  readonly urgentDeadlinesBadgeCount = computed<number>(
    () => this.dashboardMetrics().overdueDeadlines + this.dashboardMetrics().dueSoonDeadlines
  );

  /** Non conformità riferite esclusivamente al sopralluogo attualmente aperto in editor */
  readonly activeSurveyNonConformities = computed<NonConformityRecord[]>(() => {
    const activeId = this.vracuService.data().surveyId;
    if (!activeId) return [];
    return this.nonConformities().filter((nc) => nc.surveyId === activeId);
  });

  /** Criticità del sopralluogo aperto, con lo stato di attuazione. */
  readonly activeSurveyCards = computed(() => registerCards(this.activeSurveyNonConformities()));

  readonly activeSurveyOpenNcCount = computed<number>(
    () => this.activeSurveyCards().filter((c) => c.status !== 'chiusa').length
  );

  constructor() {
    this.vracuService.connectReportFindings(data => {
      const store = this.store();
      if (!data.surveyId || !Object.keys(store.nonConformityOverlays)
        .some(key => key.startsWith(`${data.surveyId}::`) && store.nonConformityOverlays[key].prescribedAction)) return [];
      return extractNonConformitiesRegister([data], store, this.vracuService.alertThresholds());
    });
    if (typeof window !== 'undefined' && this.vracuService.offlineRepo.isSupported) {
      void this.hydrateStoreFromIndexedDb();
    }
  }

  private async hydrateStoreFromIndexedDb(): Promise<void> {
    try {
      await this.vracuService.offlineRepo.init();
      const stored = await this.vracuService.offlineRepo.loadManagementStore();
      if (stored) {
        this.store.set(sanitizeManagementStore(stored));
      } else {
        const local = this.store();
        if (
          Object.keys(local.clientOverrides).length > 0 ||
          Object.keys(local.facilityOverrides).length > 0 ||
          Object.keys(local.nonConformityOverlays).length > 0 ||
          Object.keys(local.correctiveActionOverlays).length > 0 ||
          local.maintenanceEntries.length > 0 ||
          local.dvrRevisions.length > 0 ||
          local.auditLog.length > 0
        ) {
          await this.vracuService.offlineRepo.saveManagementStore(local);
        }
      }
    } catch (err) {
      console.warn('IndexedDB management store hydration error:', err);
    }
  }

  private loadStore(): ManagementOverlayStore {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createEmptyManagementStore();
    }
    try {
      const raw = window.localStorage.getItem(MANAGEMENT_STORE_KEY);
      if (!raw) return createEmptyManagementStore();
      return sanitizeManagementStore(JSON.parse(raw));
    } catch {
      return createEmptyManagementStore();
    }
  }

  private persistStore(next: ManagementOverlayStore): void {
    this.store.set(next);
    this.vracuService.noteManagementChanged();
    if (typeof window !== 'undefined') {
      if (this.vracuService.offlineRepo.isSupported) {
        void this.vracuService.offlineRepo.saveManagementStore(next).catch((err) => {
          console.warn('Errore salvataggio IndexedDB store gestionale VRACU:', err);
        });
      }
      if (window.localStorage) {
        try {
          window.localStorage.setItem(MANAGEMENT_STORE_KEY, JSON.stringify(next));
        } catch (err) {
          console.warn('Errore salvataggio store gestionale VRACU:', err);
        }
      }
    }
  }

  private getCurrentActor(): string {
    return this.vracuService.data().general?.tecnico?.trim() || 'Tecnico / Operatore VRACU';
  }

  recordAudit(input: {
    category: ManagementAuditCategory;
    action: string;
    summary: string;
    actor?: string;
    clientId?: string;
    facilityId?: string;
    surveyId?: string;
  }): void {
    const entry = createAuditEntry({
      ...input,
      actor: input.actor || this.getCurrentActor()
    });
    const prev = this.store();
    const next: ManagementOverlayStore = {
      ...prev,
      auditLog: [entry, ...prev.auditLog].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
  }

  updateClientMetadata(
    clientId: string,
    patch: Omit<ClientMetadataOverride, 'clientId' | 'updatedAt'>
  ): void {
    const prev = this.store();
    const existing = prev.clientOverrides[clientId];
    const updated: ClientMetadataOverride = {
      ...existing,
      ...patch,
      clientId,
      updatedAt: new Date().toISOString()
    };
    const next: ManagementOverlayStore = {
      ...prev,
      clientOverrides: {
        ...prev.clientOverrides,
        [clientId]: updated
      },
      auditLog: [
        createAuditEntry({
          category: 'CLIENTE',
          action: 'Aggiornamento anagrafica cliente',
          summary: `Aggiornati dati anagrafici per "${updated.ragioneSociale || clientId}".`,
          actor: this.getCurrentActor(),
          clientId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification('Anagrafica cliente aggiornata (separata dai dati impianto).');
  }

  updateFacilityMetadata(
    facilityId: string,
    patch: Omit<FacilityMetadataOverride, 'facilityId' | 'updatedAt'>
  ): void {
    const prev = this.store();
    const existing = prev.facilityOverrides[facilityId];
    const updated: FacilityMetadataOverride = {
      ...existing,
      ...patch,
      facilityId,
      updatedAt: new Date().toISOString()
    };
    const next: ManagementOverlayStore = {
      ...prev,
      facilityOverrides: {
        ...prev.facilityOverrides,
        [facilityId]: updated
      },
      auditLog: [
        createAuditEntry({
          category: 'IMPIANTO',
          action: 'Aggiornamento scheda impianto/struttura',
          summary: `Aggiornati parametri gestionali impianto "${updated.denominazione || facilityId}".`,
          actor: this.getCurrentActor(),
          clientId: updated.clientId,
          facilityId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification('Scheda impianto / struttura aggiornata.');
  }

  updateNonConformityOverlay(
    ncKey: string,
    patch: Omit<NonConformityOverlay, 'ncKey' | 'updatedAt'>,
    context?: { title?: string; clientId?: string; facilityId?: string; surveyId?: string }
  ): void {
    const prev = this.store();
    const existing = prev.nonConformityOverlays[ncKey];
    if (patch.status === 'chiusa' && existing?.status !== 'chiusa' && !(patch.closedAt && patch.resolutionNote?.trim())) {
      this.vracuService.showSaveNotification('Per chiudere servono la data e la prova della verifica.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const closedAt =
      patch.status === 'chiusa'
        ? patch.closedAt || existing?.closedAt || nowIso.slice(0, 10)
        : '';
    const updated: NonConformityOverlay = {
      ...existing,
      ...patch,
      ncKey,
      closedAt,
      updatedAt: nowIso
    };
    const next: ManagementOverlayStore = {
      ...prev,
      nonConformityOverlays: {
        ...prev.nonConformityOverlays,
        [ncKey]: updated
      },
      auditLog: [
        createAuditEntry({
          category: 'NON_CONFORMITA',
          action: `Stato rilievo: ${updated.status}`,
          summary: `${context?.title || ncKey} → ${updated.status}${updated.resolutionNote ? ` (${updated.resolutionNote})` : ''}`,
          actor: this.getCurrentActor(),
          clientId: context?.clientId,
          facilityId: context?.facilityId,
          surveyId: context?.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification(`Attuazione aggiornata: stato "${updated.status}".`);
  }

  /** Cambia lo stato di tutti i rilievi di una criticità, con una sola scrittura. */
  private updateCard(card: RegisterCard, patch: Pick<NonConformityOverlay, 'status' | 'closedAt' | 'resolutionNote'>, action: string, summary: string,
    actions: (overlays: ManagementOverlayStore['correctiveActionOverlays']) => ManagementOverlayStore['correctiveActionOverlays']): void {
    const prev = this.store();
    const updatedAt = new Date().toISOString();
    const nonConformityOverlays = { ...prev.nonConformityOverlays };
    for (const nc of card.records) nonConformityOverlays[nc.ncKey] = { ...nonConformityOverlays[nc.ncKey], ...patch, ncKey: nc.ncKey, updatedAt };
    this.persistStore({
      ...prev, nonConformityOverlays, correctiveActionOverlays: actions(prev.correctiveActionOverlays),
      auditLog: [
        createAuditEntry({
          category: 'NON_CONFORMITA', action, summary: `${card.main.cardTitle}: ${summary}`, actor: this.getCurrentActor(),
          clientId: card.main.clientId, facilityId: card.main.facilityId, surveyId: card.main.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    });
  }

  startCard(card: RegisterCard): void {
    this.updateCard(card, { status: 'in_gestione', closedAt: '', resolutionNote: card.main.resolutionNote }, 'Criticità in gestione', 'intervento avviato', (o) => o);
    this.vracuService.showSaveNotification('Intervento avviato.');
  }

  /**
   * Chiude la criticità con data, prova ed esito della verifica. Se la verifica non è efficace la criticità resta aperta e
   * l'esito va tra le note. L'azione correttiva si chiude insieme all'ultima criticità che la usa.
   */
  closeCard(card: RegisterCard, closure: CardClosure): boolean {
    const error = cardClosureError(closure);
    if (error) {
      this.vracuService.showSaveNotification(error, 'error');
      return false;
    }
    const note = closureNote(closure);
    if (!closure.efficace) {
      this.startCard(card);
      this.addNonConformityProgressNote(card.main, `Verifica del ${closure.closedAt} non efficace\n${note}`);
      this.vracuService.showSaveNotification('Verifica non efficace: la criticità resta aperta.', 'warning');
      return true;
    }
    const { surveyId } = card.main;
    const others = registerCards(this.nonConformities().filter((nc) => nc.surveyId === surveyId)).filter((c) => c.key !== card.key && c.status !== 'chiusa');
    const done = card.main.interventi.filter((a) => !a.mitigante && !others.some((c) => c.main.interventi.some((x) => x.id === a.id)));
    const items = this.correctiveActions().filter((ca) => ca.surveyId === surveyId && ca.sourceType === 'PIANO_AZIONI_CORRETTIVE' &&
      ca.status !== 'verificata_chiusa' && done.some((a) => a.id === ca.sourceActionId));
    this.updateCard(card, { status: 'chiusa', closedAt: closure.closedAt, resolutionNote: note }, 'Criticità chiusa', `chiusa il ${closure.closedAt} · ${note}`, (overlays) => ({
      ...overlays,
      ...Object.fromEntries(items.map((ca) => [ca.actionKey, {
        ...overlays[ca.actionKey], actionKey: ca.actionKey, status: 'verificata_chiusa' as const, completedDateIso: closure.closedAt,
        verificationNote: note, verifiedPrescription: correctiveActionPrescription(ca), updatedAt: new Date().toISOString()
      }]))
    }));
    this.vracuService.showSaveNotification('Criticità chiusa con la prova della verifica.');
    return true;
  }

  /** Riapre la criticità. La prova precedente resta tra le note e le azioni collegate tornano da verificare. */
  reopenCard(card: RegisterCard): void {
    const before = [card.main.closedAt, card.main.resolutionNote].filter(Boolean).join(' · ');
    const items = this.correctiveActions().filter((ca) => ca.surveyId === card.main.surveyId && ca.status === 'verificata_chiusa' &&
      card.main.interventi.some((a) => a.id === ca.sourceActionId));
    this.updateCard(card, { status: 'aperta', closedAt: '', resolutionNote: '' }, 'Criticità riaperta', before ? `chiusura precedente ${before}` : 'riaperta', (overlays) => ({
      ...overlays, ...Object.fromEntries(items.map((ca) => [ca.actionKey, { ...overlays[ca.actionKey], status: 'da_verificare' as const, updatedAt: new Date().toISOString() }]))
    }));
    if (before) this.addNonConformityProgressNote(card.main, `Riaperta. Chiusura precedente: ${before}`);
  }

  /** Toglie le prescrizioni scritte nel registro: da ora l'intervento si compila solo nella scheda della criticità. */
  clearRegisterPrescriptions(ncKeys: readonly string[]): void {
    const prev = this.store();
    const overlays = { ...prev.nonConformityOverlays };
    const removed = ncKeys.filter((k) => overlays[k]?.prescribedAction);
    if (!removed.length) return;
    for (const k of removed) overlays[k] = { ...overlays[k], prescribedAction: undefined, updatedAt: new Date().toISOString() };
    this.persistStore({
      ...prev, nonConformityOverlays: overlays,
      auditLog: [
        ...removed.map((k) => createAuditEntry({
          category: 'NON_CONFORMITA', action: 'Prescrizione del registro rimossa',
          summary: `${k}: ${prev.nonConformityOverlays[k].prescribedAction}`, actor: this.getCurrentActor()
        })), ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    });
  }

  addNonConformityProgressNote(
    nc: NonConformityRecord,
    text: string,
    nextStatus?: NonConformityStatus,
    authorOverride?: string
  ): NonConformityProgressNote | null {
    if (nextStatus === 'chiusa' && nc.status !== 'chiusa') {
      this.vracuService.showSaveNotification('Una nota non chiude la criticità: registra la data e la prova della verifica.', 'error');
      return null;
    }
    const prev = this.store();
    const author = (authorOverride || '').trim() || this.getCurrentActor();
    const result = appendNonConformityProgressNoteToStore(prev, {
      ncKey: nc.ncKey,
      text,
      author,
      nextStatus
    });
    if (!result) return null;

    const statusChangedText = nextStatus && nextStatus !== nc.status ? ` [stato → ${nextStatus}]` : '';
    const next: ManagementOverlayStore = {
      ...result.store,
      auditLog: [
        createAuditEntry({
          category: 'NON_CONFORMITA',
          action: `Nota di avanzamento${statusChangedText}`,
          summary: `${nc.title}: "${result.note.text}"`,
          actor: author,
          clientId: nc.clientId,
          facilityId: nc.facilityId,
          surveyId: nc.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification('Nota di avanzamento aggiunta.');
    return result.note;
  }

  deleteNonConformityProgressNote(nc: NonConformityRecord, noteId: string): void {
    const prev = this.store();
    const targetNote = nc.progressNotes.find((n) => n.id === noteId);
    const updatedStore = removeNonConformityProgressNoteFromStore(prev, nc.ncKey, noteId);
    if (updatedStore === prev) return;
    const next: ManagementOverlayStore = {
      ...updatedStore,
      auditLog: [
        createAuditEntry({
          category: 'NON_CONFORMITA',
          action: 'Nota di avanzamento rimossa',
          summary: `Rimossa nota su "${nc.title}"${targetNote ? `: "${targetNote.text}"` : ''}.`,
          actor: this.getCurrentActor(),
          clientId: nc.clientId,
          facilityId: nc.facilityId,
          surveyId: nc.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification('Nota di avanzamento rimossa.', 'warning');
  }

  updateCorrectiveActionOverlay(
    item: CorrectiveActionRegisterItem,
    patch: Omit<CorrectiveActionOverlay, 'actionKey' | 'updatedAt' | 'verifiedPrescription'>
  ): boolean {
    const error = correctiveActionVerificationError(patch);
    if (error) {
      this.vracuService.showSaveNotification(error, 'error');
      return false;
    }
    const prev = this.store();
    const existing = prev.correctiveActionOverlays[item.actionKey];
    const verified = patch.status === 'verificata_chiusa';
    const updated: CorrectiveActionOverlay = {
      ...existing,
      ...patch,
      actionKey: item.actionKey,
      completedDateIso: verified ? patch.completedDateIso : '',
      verificationNote: (patch.verificationNote ?? existing?.verificationNote ?? '').trim(),
      verifiedPrescription: verified ? correctiveActionPrescription(item) : undefined,
      updatedAt: new Date().toISOString()
    };
    const previousEvidence = [existing?.completedDateIso, existing?.verificationNote].filter(Boolean).join(' · ');
    const newEvidence = [updated.completedDateIso, updated.verificationNote].filter(Boolean).join(' · ');
    const details = [
      `"${item.title}" (${item.facilityName})`,
      `${item.status.replace('_', ' ')} → ${updated.status.replace('_', ' ')}`,
      previousEvidence && previousEvidence !== newEvidence ? `Prima della modifica → ${previousEvidence}` : '',
      newEvidence
    ].filter(Boolean).join(' · ');
    const next: ManagementOverlayStore = {
      ...prev,
      correctiveActionOverlays: {
        ...prev.correctiveActionOverlays,
        [item.actionKey]: updated
      },
      auditLog: [
        createAuditEntry({
          category: 'AZIONE_CORRETTIVA',
          action: `Stato azione: ${updated.status}`,
          summary: details,
          actor: this.getCurrentActor(),
          clientId: item.clientId,
          facilityId: item.facilityId,
          surveyId: item.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification(
      verified ? 'Verifica registrata e azione chiusa.' : 'Azione correttiva aggiornata.'
    );
    return true;
  }

  addMaintenanceEntry(input: {
    facilityId: string;
    dataIntervento: string;
    tipo: MaintenanceInterventionType;
    descrizione: string;
    esecutore: string;
    esito: MaintenanceStatus;
    prossimaScadenza: string;
    riferimentoVerbale: string;
    note: string;
  }): MaintenanceLogEntry | null {
    const fac = this.facilities().find((f) => f.facilityId === input.facilityId);
    if (!fac) return null;
    const nowIso = new Date().toISOString();
    const entry: MaintenanceLogEntry = {
      id: `mnt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      clientId: fac.clientId,
      clientName: fac.clientName,
      facilityId: fac.facilityId,
      facilityName: fac.denominazione,
      dataIntervento: input.dataIntervento || nowIso.slice(0, 10),
      tipo: input.tipo,
      tipoLabel: MAINTENANCE_TYPE_LABELS[input.tipo],
      descrizione: input.descrizione.trim(),
      esecutore: input.esecutore.trim() || this.getCurrentActor(),
      esito: input.esito,
      prossimaScadenza: input.prossimaScadenza || '',
      riferimentoVerbale: input.riferimentoVerbale.trim(),
      note: input.note.trim(),
      source: 'REGISTRO_MANUALE',
      createdAt: nowIso
    };
    const prev = this.store();
    const next: ManagementOverlayStore = {
      ...prev,
      maintenanceEntries: [entry, ...prev.maintenanceEntries],
      auditLog: [
        createAuditEntry({
          category: 'MANUTENZIONE',
          action: `Registrazione intervento: ${entry.tipoLabel}`,
          summary: `${entry.facilityName} (${entry.dataIntervento}) — ${entry.descrizione} [${entry.esito}]`,
          actor: entry.esecutore,
          clientId: fac.clientId,
          facilityId: fac.facilityId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification(`Intervento di manutenzione registrato per "${fac.denominazione}".`);
    return entry;
  }

  deleteMaintenanceEntry(id: string): void {
    const prev = this.store();
    const target = prev.maintenanceEntries.find((m) => m.id === id);
    if (!target) return;
    const next: ManagementOverlayStore = {
      ...prev,
      maintenanceEntries: prev.maintenanceEntries.filter((m) => m.id !== id),
      auditLog: [
        createAuditEntry({
          category: 'MANUTENZIONE',
          action: 'Rimozione voce manutenzione',
          summary: `Rimossa manutenzione "${target.tipoLabel}" del ${target.dataIntervento} (${target.facilityName}).`,
          actor: this.getCurrentActor(),
          clientId: target.clientId,
          facilityId: target.facilityId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification('Voce rimossa dal registro manutenzioni.', 'warning');
  }

  addDvrRevision(input: {
    facilityId: string;
    surveyId: string;
    revisionCode?: string;
    dataEmissione: string;
    redattore: string;
    approvatoreGidi: string;
    motivoRevisione: string;
    stato: DvrRevisionStatus;
    dataProssimoRiesame: string;
    note: string;
  }): DvrRevisionRecord | null {
    const fac = this.facilities().find((f) => f.facilityId === input.facilityId);
    if (!fac) return null;
    const linkedSurvey = this.surveyIndex().find((s) => s.surveyId === input.surveyId);
    const prev = this.store();
    const nowIso = new Date().toISOString();
    const revisionCode =
      input.revisionCode?.trim() || computeNextDvrRevisionCode(fac.facilityId, prev.dvrRevisions);

    // Se la nuova revisione viene emessa, marca eventuali precedenti revisioni emesse della stessa struttura come 'superato'
    const updatedExisting =
      input.stato === 'emesso'
        ? prev.dvrRevisions.map((r) =>
            r.facilityId === fac.facilityId && r.stato === 'emesso'
              ? { ...r, stato: 'superato' as DvrRevisionStatus, updatedAt: nowIso }
              : r
          )
        : [...prev.dvrRevisions];

    const record: DvrRevisionRecord = {
      id: `dvr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      clientId: fac.clientId,
      clientName: fac.clientName,
      facilityId: fac.facilityId,
      facilityName: fac.denominazione,
      surveyId: input.surveyId || fac.latestSurveyId,
      revisionCode,
      dataEmissione: input.dataEmissione || nowIso.slice(0, 10),
      redattore: input.redattore.trim() || this.getCurrentActor(),
      approvatoreGidi: input.approvatoreGidi.trim() || fac.gidiReferente,
      motivoRevisione: input.motivoRevisione.trim(),
      stato: input.stato,
      dataProssimoRiesame: input.dataProssimoRiesame || '',
      istisanLevelSnapshot: linkedSurvey ? linkedSurvey.istisanLabel : fac.latestIstisanLevel,
      note: input.note.trim(),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    const next: ManagementOverlayStore = {
      ...prev,
      dvrRevisions: [record, ...updatedExisting],
      auditLog: [
        createAuditEntry({
          category: 'REVISIONE_DVR',
          action: `Creazione ${record.revisionCode} (${record.stato})`,
          summary: `${record.facilityName} · ${record.revisionCode} del ${record.dataEmissione} — ${record.motivoRevisione}`,
          actor: record.redattore,
          clientId: fac.clientId,
          facilityId: fac.facilityId,
          surveyId: record.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification(`Revisione DVR "${record.revisionCode}" registrata per ${fac.denominazione}.`);
    return record;
  }

  updateDvrRevisionStatus(id: string, stato: DvrRevisionStatus): void {
    const prev = this.store();
    const target = prev.dvrRevisions.find((r) => r.id === id);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const updatedList = prev.dvrRevisions.map((r) => {
      if (r.id === id) {
        return { ...r, stato, updatedAt: nowIso };
      }
      if (stato === 'emesso' && r.facilityId === target.facilityId && r.stato === 'emesso') {
        return { ...r, stato: 'superato' as DvrRevisionStatus, updatedAt: nowIso };
      }
      return r;
    });
    const next: ManagementOverlayStore = {
      ...prev,
      dvrRevisions: updatedList,
      auditLog: [
        createAuditEntry({
          category: 'REVISIONE_DVR',
          action: `Stato DVR ${target.revisionCode} → ${stato}`,
          summary: `${target.facilityName}: stato revisione ${target.revisionCode} aggiornato a "${stato}".`,
          actor: this.getCurrentActor(),
          clientId: target.clientId,
          facilityId: target.facilityId,
          surveyId: target.surveyId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification(`Revisione ${target.revisionCode} impostata su "${stato}".`);
  }

  deleteDvrRevision(id: string): void {
    const prev = this.store();
    const target = prev.dvrRevisions.find((r) => r.id === id);
    if (!target) return;
    const next: ManagementOverlayStore = {
      ...prev,
      dvrRevisions: prev.dvrRevisions.filter((r) => r.id !== id),
      auditLog: [
        createAuditEntry({
          category: 'REVISIONE_DVR',
          action: `Eliminazione ${target.revisionCode}`,
          summary: `Rimossa revisione ${target.revisionCode} (${target.facilityName}).`,
          actor: this.getCurrentActor(),
          clientId: target.clientId,
          facilityId: target.facilityId
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    };
    this.persistStore(next);
    this.vracuService.showSaveNotification(`Revisione ${target.revisionCode} rimossa.`, 'warning');
  }

  compareSurveys(olderSurveyId: string, newerSurveyId: string): SurveyComparisonDelta | null {
    if (!olderSurveyId || !newerSurveyId || olderSurveyId === newerSurveyId) return null;
    const olderRaw = this.vracuService.getSurveyById(olderSurveyId);
    const newerRaw = this.vracuService.getSurveyById(newerSurveyId);
    if (!olderRaw || !newerRaw) return null;
    return compareConsecutiveSurveys(
      olderRaw,
      newerRaw,
      this.store(),
      this.vracuService.alertThresholds()
    );
  }

  buildClientReport(clientId: string): ClientSummaryReport | null {
    return buildClientSummaryReport(
      clientId,
      this.registry(),
      this.store().dvrRevisions,
      new Date().toISOString()
    );
  }

  openSurveyInEditor(surveyId: string): boolean {
    const ok = this.vracuService.switchArchivedSurvey(surveyId);
    if (ok) {
      const idx = this.surveyIndex().find((s) => s.surveyId === surveyId);
      this.recordAudit({
        category: 'SOPRALLUOGO',
        action: 'Apertura sopralluogo in editor',
        summary: `Caricato fascicolo "${idx?.facilityName || surveyId}" del ${idx?.dataSopralluogo || 'n.d.'}.`,
        clientId: idx?.clientId,
        facilityId: idx?.facilityId,
        surveyId
      });
    }
    return ok;
  }

  createFollowUpSurvey(sourceSurveyId: string): string | null {
    const newId = this.vracuService.createFollowUpSurveyFrom(sourceSurveyId);
    if (newId) {
      const src = this.surveyIndex().find((s) => s.surveyId === sourceSurveyId);
      this.recordAudit({
        category: 'SOPRALLUOGO',
        action: 'Creazione sopralluogo di follow-up',
        summary: `Creato nuovo sopralluogo consecutivo per "${src?.facilityName || sourceSurveyId}" partendo dal rilievo del ${src?.dataSopralluogo || 'n.d.'}.`,
        clientId: src?.clientId,
        facilityId: src?.facilityId,
        surveyId: newId
      });
    }
    return newId;
  }

  // --- CANCELLAZIONE ARCHIVIO FASCICOLI & PULIZIA A CASCATA ---

  requestDeleteSingleSurvey(surveyId: string): void {
    const cleanId = (surveyId || '').trim();
    if (!cleanId) return;
    const impact = computeArchiveDeletionImpact({
      mode: 'single',
      targetSurveyIds: [cleanId],
      allSurveys: this.allSurveys(),
      activeSurveyId: this.vracuService.data().surveyId,
      store: this.store(),
      snapshots: this.vracuService.snapshots()
    });
    if (impact.surveysCount === 0) return;
    this.lastDeletionBackupFilename.set(null);
    this.pendingArchiveDeletion.set(impact);
  }

  requestDeleteMultipleSurveys(surveyIds: string[]): void {
    const uniqueIds = Array.from(new Set((surveyIds || []).map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) return;
    const mode = uniqueIds.length === 1 ? 'single' : 'multiple';
    const impact = computeArchiveDeletionImpact({
      mode,
      targetSurveyIds: uniqueIds,
      allSurveys: this.allSurveys(),
      activeSurveyId: this.vracuService.data().surveyId,
      store: this.store(),
      snapshots: this.vracuService.snapshots()
    });
    if (impact.surveysCount === 0) return;
    this.lastDeletionBackupFilename.set(null);
    this.pendingArchiveDeletion.set(impact);
  }

  requestClearAllArchive(): void {
    const all = this.allSurveys();
    const currentStore = this.store();
    const snapshots = this.vracuService.snapshots();
    const hasManagementData =
      Object.keys(currentStore.nonConformityOverlays).length > 0 ||
      Object.keys(currentStore.correctiveActionOverlays).length > 0 ||
      currentStore.dvrRevisions.length > 0 ||
      currentStore.maintenanceEntries.length > 0 ||
      Object.keys(currentStore.clientOverrides).length > 0 ||
      Object.keys(currentStore.facilityOverrides).length > 0 ||
      snapshots.length > 0;

    if (all.length === 0 && !hasManagementData) {
      this.vracuService.showSaveNotification("L'archivio locale è già vuoto.", 'warning');
      return;
    }

    const impact = computeArchiveDeletionImpact({
      mode: 'clear_all',
      targetSurveyIds: all.map((s) => s.surveyId || '').filter(Boolean),
      allSurveys: all,
      activeSurveyId: this.vracuService.data().surveyId,
      store: currentStore,
      snapshots
    });
    this.lastDeletionBackupFilename.set(null);
    this.pendingArchiveDeletion.set(impact);
  }

  async downloadBackupBeforeDeletion(): Promise<void> {
    const pending = this.pendingArchiveDeletion();
    if (!pending || this.preparingDeletionBackup()) return;
    this.preparingDeletionBackup.set(true);
    this.lastDeletionBackupFilename.set(null);
    try {
      const filename = await this.vracuService.exportArchiveJson(this.store());
      if (this.pendingArchiveDeletion() === pending) this.lastDeletionBackupFilename.set(filename);
    } finally {
      this.preparingDeletionBackup.set(false);
    }
  }

  cancelArchiveDeletion(): void {
    this.pendingArchiveDeletion.set(null);
    this.lastDeletionBackupFilename.set(null);
  }

  confirmArchiveDeletion(): void {
    const impact = this.pendingArchiveDeletion();
    if (!impact || this.preparingDeletionBackup()) return;

    const all = this.allSurveys();
    const prunedStore = pruneManagementStoreForDeletedSurveys({
      mode: impact.mode,
      targetSurveyIds: impact.targetSurveyIds,
      targetSurveyLabels: impact.targetSurveyLabels,
      allSurveys: all,
      store: this.store(),
      actor: this.getCurrentActor(),
      maxAuditEntries: MAX_AUDIT_ENTRIES
    });

    const isCompleteWipe = impact.mode === 'clear_all' || impact.remainingSurveysCount === 0;
    if (isCompleteWipe) {
      this.store.set(createEmptyManagementStore());
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(MANAGEMENT_STORE_KEY);
        } catch (err) {
          console.warn('Errore rimozione store gestionale VRACU:', err);
        }
      }
    } else {
      this.persistStore(prunedStore);
    }

    this.vracuService.removeSurveysFromLocalStorage(impact.targetSurveyIds, {
      clearAll: isCompleteWipe
    });

    this.pendingArchiveDeletion.set(null);
    this.lastDeletionBackupFilename.set(null);

    if (isCompleteWipe) {
      this.vracuService.showSaveNotification(
        `Archivio svuotato completamente (${impact.surveysCount} fascicoli e dati gestionali collegati eliminati).`,
        'warning'
      );
    } else if (impact.surveysCount === 1) {
      const title = impact.targetSurveyLabels[0]?.title || 'Fascicolo';
      this.vracuService.showSaveNotification(
        `Fascicolo "${title}" e dati gestionali collegati eliminati definitivamente.`,
        'warning'
      );
    } else {
      this.vracuService.showSaveNotification(
        `${impact.surveysCount} fascicoli e relativi dati gestionali eliminati definitivamente.`,
        'warning'
      );
    }
  }

  importFullArchiveJson(jsonString: string): Promise<boolean> {
    return this.vracuService.importArchiveJson(jsonString, (store) => this.store.set(store));
  }

  async exportAllHistoryExcel(): Promise<void> {
    try {
      const { exportManagementHistoryToExcel } = await import('./vracu-management.excel');
      const filename = await exportManagementHistoryToExcel({
        generatedAtIso: new Date().toISOString(),
        metrics: this.dashboardMetrics(),
        clients: this.clients(),
        facilities: this.facilities(),
        surveys: this.surveyIndex(),
        nonConformities: this.nonConformities(),
        correctiveActions: this.correctiveActions(),
        deadlines: this.deadlines(),
        samplingReminders: this.samplingReminders(),
        analyticalHistory: this.analyticalHistory(),
        maintenanceRegister: this.maintenanceRegister(),
        dvrRevisions: this.dvrRevisions(),
        auditLog: this.auditLog()
      });
      this.recordAudit({
        category: 'ESPORTAZIONE',
        action: 'Esportazione storico gestionale Excel',
        summary: `Generato file multi-foglio "${filename}" con ${this.surveyIndex().length} sopralluoghi e ${this.analyticalHistory().length} risultati analitici.`
      });
      this.vracuService.showSaveNotification(`Storico gestionale esportato in Excel: ${filename}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.vracuService.showSaveNotification(`Errore esportazione Excel gestionale: ${msg}`, 'error');
    }
  }

  async exportClientExcel(clientId: string): Promise<void> {
    const report = this.buildClientReport(clientId);
    if (!report) return;
    try {
      const { exportClientSummaryToExcel } = await import('./vracu-management.excel');
      const filename = await exportClientSummaryToExcel(report);
      this.recordAudit({
        category: 'ESPORTAZIONE',
        action: 'Report cliente Excel',
        summary: `Esportato report riepilogativo Excel per "${report.client.ragioneSociale}" (${filename}).`,
        clientId
      });
      this.vracuService.showSaveNotification(`Report riepilogativo cliente esportato: ${filename}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.vracuService.showSaveNotification(`Errore esportazione report cliente: ${msg}`, 'error');
    }
  }

  async exportClientHtml(clientId: string): Promise<void> {
    const report = this.buildClientReport(clientId);
    if (!report) return;
    try {
      const { exportClientSummaryToHtml } = await import('./vracu-management.excel');
      const filename = exportClientSummaryToHtml(report);
      this.recordAudit({
        category: 'ESPORTAZIONE',
        action: 'Report cliente HTML stampabile',
        summary: `Generato report HTML stampabile per "${report.client.ragioneSociale}" (${filename}).`,
        clientId
      });
      this.vracuService.showSaveNotification(`Report cliente HTML generato: ${filename}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.vracuService.showSaveNotification(`Errore esportazione report HTML: ${msg}`, 'error');
    }
  }

  /**
   * Popola su richiesta esplicita dell'utente un portafoglio dimostrativo coerente (2 sopralluoghi consecutivi
   * sulla stessa RSA + 1 Hotel, manutenzioni e revisione DVR) salvato nello storage canonico senza duplicazioni.
   */
  seedDemoHistoricalPortfolio(): void {
    const today = new Date();
    const sixMonthsAgo = new Date(today.getFullYear(), today.getMonth() - 6, 12);
    const twoWeeksAgo = new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - 14));
    const dateOld = formatIsoDate(sixMonthsAgo);
    const dateNew = formatIsoDate(twoWeeksAgo);

    // Sopralluogo 1 (6 mesi fa — RSA Villa Serena, con alcune criticità iniziali poi risolte nel T2)
    const surveyOld = createDemoChecklistData();
    surveyOld.surveyId = 'demo-rsa-serena-t1';
    surveyOld.general.committente = 'Gruppo Sanitario Serena S.r.l.';
    surveyOld.general.denominazione = 'RSA Villa Serena — Padiglione Nord';
    surveyOld.general.dataSopralluogo = dateOld;
    surveyOld.general.tecnico = 'Ing. Marco Ferri';
    surveyOld.legionellaHeader.dataConsegna = dateOld;
    surveyOld.lastSavedTimestamp = `${dateOld}T16:30:00.000Z`;
    surveyOld.frAnswers['FR.AF.1'] = {
      risposta: 'NO',
      note: 'Pulizia annuale del serbatoio AFS non eseguita (sedimenti sul fondo) e nessuna azione di controllo alternativa documentata.'
    };
    surveyOld.frAnswers['FR.AC.6'] = {
      risposta: 'NO',
      note: 'Erogazione ACS a 44,5 °C al terminale distale: colonna di ricircolo ala est sbilanciata.'
    };
    if (surveyOld.temperatureRows && surveyOld.temperatureRows.length > 0) {
      surveyOld.temperatureRows = surveyOld.temperatureRows.map((row, idx) =>
        idx === 0
          ? { ...row, tempAcs: '44.5', acsConforme: false, note: 'Temperatura ACS inferiore a 50 °C al terminale distale.' }
          : row
      );
    }
    if (surveyOld.legionellaRows && surveyOld.legionellaRows.length > 0) {
      surveyOld.legionellaRows = surveyOld.legionellaRows.map((row, idx) =>
        idx === 0
          ? {
              ...row,
              valoreRilevato: '1800',
              esitoConformita: 'superamento',
              note: 'Positività L. pneumophila sg 2-14 su terminale distale ala est.'
            }
          : row
      );
    }

    // Sopralluogo 2 (recente — stessa RSA Villa Serena, miglioramento dopo interventi)
    const surveyNew = JSON.parse(JSON.stringify(surveyOld)) as VracuChecklistData;
    surveyNew.surveyId = 'demo-rsa-serena-t2';
    surveyNew.general.dataSopralluogo = dateNew;
    surveyNew.legionellaHeader.dataConsegna = dateNew;
    surveyNew.lastSavedTimestamp = `${dateNew}T15:45:00.000Z`;
    // Simula risoluzione dei 2 FR NO e ripristino temperature / analitica nel follow-up
    surveyNew.frAnswers['FR.AF.1'] = { risposta: 'SI', note: 'Pulizia serbatoio eseguita e verbalizzata.' };
    surveyNew.frAnswers['FR.AC.6'] = { risposta: 'SI', note: 'Colonne ribilanciate: erogazione ACS sopra i 50 °C a tutti i terminali provati.' };
    surveyNew.temperatureRows = (surveyNew.temperatureRows || []).map((row, idx) =>
      idx === 0
        ? { ...row, tempAcs: '53.2', acsConforme: true, note: 'Temperatura ACS ripristinata dopo bilanciamento.' }
        : row
    );
    surveyNew.legionellaRows = (surveyNew.legionellaRows || []).map((row) => ({
      ...row,
      valoreRilevato: '< 100',
      esitoConformita: 'conforme',
      note: 'Esito conforme al controllo post-intervento.'
    }));

    // Sopralluogo 3 — Seconda struttura (Hotel Belvedere, Cliente diverso)
    const surveyHotel = createDemoChecklistData();
    surveyHotel.surveyId = 'demo-hotel-belvedere-t1';
    surveyHotel.general.committente = 'Ospitalità Adriatica S.p.A.';
    surveyHotel.general.denominazione = 'Grand Hotel Belvedere';
    surveyHotel.general.indirizzoCompleto = 'Viale Lungomare 42, Rimini';
    surveyHotel.general.dataSopralluogo = dateOld;
    surveyHotel.general.tecnico = 'Dr.ssa Elena Conti';
    surveyHotel.structure.tipologia = 'recettivo';
    surveyHotel.structure.sottotipoPrioritario = 'ricettiva_alberghiera';
    surveyHotel.structure.classePriorita = 'CLASSE_C';
    surveyHotel.legionellaHeader.dataConsegna = dateOld;
    surveyHotel.lastSavedTimestamp = `${dateOld}T11:20:00.000Z`;

    this.vracuService.saveSurveyToArchive(surveyOld);
    this.vracuService.saveSurveyToArchive(surveyNew);
    this.vracuService.saveSurveyToArchive(surveyHotel);

    const rsaClientId = deriveClientId(surveyNew);
    const rsaFacId = deriveFacilityId(surveyNew, rsaClientId);
    const revDate = dateNew;
    const nextReviewDate = formatIsoDate(new Date(today.getFullYear() + 1, today.getMonth(), today.getDate()));

    // Registra una revisione DVR e una manutenzione iniziale se non già presenti
    const prev = this.store();
    const hasDemoRev = prev.dvrRevisions.some((r) => r.facilityId === rsaFacId);
    const hasDemoMaint = prev.maintenanceEntries.some((m) => m.facilityId === rsaFacId);

    const nextRevisions = hasDemoRev
      ? prev.dvrRevisions
      : [
          {
            id: `dvr_demo_${Date.now()}`,
            clientId: rsaClientId,
            clientName: surveyNew.general.committente,
            facilityId: rsaFacId,
            facilityName: surveyNew.general.denominazione,
            surveyId: surveyNew.surveyId!,
            revisionCode: 'Rev. 01',
            dataEmissione: revDate,
            redattore: 'Ing. Marco Ferri',
            approvatoreGidi: surveyNew.general.gidi.denominazioneReferente || 'GIDI Struttura',
            motivoRevisione: 'Aggiornamento DVR post-interventi di bilanciamento ricircolo e pulizia serbatoi',
            stato: 'emesso' as DvrRevisionStatus,
            dataProssimoRiesame: nextReviewDate,
            istisanLevelSnapshot: 'Valutazione aggiornata al follow-up',
            note: 'Emesso dopo verifica di conformità analitica.',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
          ...prev.dvrRevisions
        ];

    const nextMaint = hasDemoMaint
      ? prev.maintenanceEntries
      : [
          {
            id: `mnt_demo_${Date.now()}`,
            clientId: rsaClientId,
            clientName: surveyNew.general.committente,
            facilityId: rsaFacId,
            facilityName: surveyNew.general.denominazione,
            dataIntervento: dateNew,
            tipo: 'disinfezione_bollitori' as MaintenanceInterventionType,
            tipoLabel: MAINTENANCE_TYPE_LABELS.disinfezione_bollitori,
            descrizione: 'Decalcificazione e disinfezione termico-chimica bollitori ACS B1-B2.',
            esecutore: 'Termoidraulica Certificata S.r.l.',
            esito: 'eseguita' as MaintenanceStatus,
            prossimaScadenza: formatIsoDate(new Date(today.getFullYear(), today.getMonth() + 6, 15)),
            riferimentoVerbale: 'VERB-2026-041',
            note: 'Verificato ripristino temperatura accumulo > 60 °C.',
            source: 'REGISTRO_MANUALE' as const,
            createdAt: new Date().toISOString()
          },
          ...prev.maintenanceEntries
        ];

    this.persistStore({
      ...prev,
      dvrRevisions: nextRevisions,
      maintenanceEntries: nextMaint,
      auditLog: [
        createAuditEntry({
          category: 'SOPRALLUOGO',
          action: 'Caricamento portafoglio demo storico',
          summary: 'Inseriti 3 sopralluoghi dimostrativi (2 consecutivi su RSA Villa Serena + 1 su Grand Hotel Belvedere) nell\'archivio canonico.',
          actor: this.getCurrentActor()
        }),
        ...prev.auditLog
      ].slice(0, MAX_AUDIT_ENTRIES)
    });

    this.vracuService.showSaveNotification(
      'Portafoglio demo storico caricato (2 sopralluoghi consecutivi RSA + 1 Hotel, manutenzioni e revisione DVR).'
    );
  }
}

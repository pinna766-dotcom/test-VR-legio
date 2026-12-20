import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createDemoChecklistData, createInitialChecklistData } from '../vracu.logic';
import type { VracuChecklistData, VracuSnapshot } from '../vracu.types';
import {
  appendNonConformityProgressNoteToStore,
  buildAnalyticalResultsHistory,
  buildClientAndFacilityRegistry,
  buildClientSummaryReport,
  buildMaintenanceRegister,
  compareConsecutiveSurveys,
  computeArchiveDeletionImpact,
  computeNextDvrRevisionCode,
  correctiveActionPrescription,
  correctiveActionVerificationError,
  createAuditEntry,
  createEmptyManagementStore,
  deduplicateSurveys,
  deriveClientId,
  deriveFacilityId,
  extractCorrectiveActionsRegister,
  extractNonConformitiesRegister,
  pruneManagementStoreForDeletedSurveys,
  removeNonConformityProgressNoteFromStore,
  resolveDeadlineIsoFromText,
  sanitizeManagementStore
} from './vracu-management.logic';
import { DvrRevisionRecord } from './vracu-management.types';

function makeTwoConsecutiveSurveys(): { older: VracuChecklistData; newer: VracuChecklistData } {
  const older = createDemoChecklistData();
  older.surveyId = 'surv-rsa-1';
  older.general.committente = 'Gruppo Sanitario Alfa S.r.l.';
  older.general.denominazione = 'RSA Villa Alfa';
  older.general.dataSopralluogo = '2026-01-10';
  older.legionellaHeader.dataConsegna = '2026-01-12';
  older.frAnswers['FR.AF.3'] = { risposta: 'NO', note: 'Serbatoio non pulito' };
  older.frAnswers['FR.AC.5'] = { risposta: 'NO', note: 'Ricircolo squilibrato' };
  older.temperatureRows = [
    {
      id: 't1',
      puntoControllo: 'Camera 101',
      tempAcs: '44.5',
      tempAfs: '22.5',
      tempoScorrimento: '60s',
      oraRilievo: '10:00',
      acsConforme: false,
      afsConforme: false
    }
  ];
  older.legionellaRows = [
    {
      id: 'l1',
      puntoPrelievo: 'Camera 101 Doccia',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '44.5',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '2500',
      limiteRiferimento: '≤ 100 UFC/L',
      esitoConformita: 'superamento'
    }
  ];
  older.leadRows = [
    {
      id: 'pb1',
      puntoPrelievo: 'Cucina Rubinetto',
      circuito: 'AFS',
      tempoRistagnoOre: '8h',
      valoreRilevatoUgL: '14',
      limiteUgL: '10 µg/L',
      esitoConformita: 'superamento',
      noteAzioni: 'Sostituire rubinetteria'
    }
  ];
  older.selectedCorrectiveActions = [
    {
      id: 'ca-1',
      category: 'acs',
      title: 'Bilanciamento colonne ricircolo',
      description: 'Taratura valvole termostatiche di bilanciamento',
      priorita: 'Alta / Urgente',
      responsabile: 'GIDI Alfa',
      scadenza: 'Entro 30 giorni',
      evidenzaChiusura: 'Rilievo temperature ≥ 50°C'
    }
  ];

  const newer = JSON.parse(JSON.stringify(older)) as VracuChecklistData;
  newer.surveyId = 'surv-rsa-2';
  newer.general.dataSopralluogo = '2026-07-10';
  newer.legionellaHeader.dataConsegna = '2026-07-12';
  newer.frAnswers['FR.AF.3'] = { risposta: 'SI', note: 'Pulizia eseguita' };
  newer.frAnswers['FR.AC.5'] = { risposta: 'SI', note: 'Ricircolo bilanciato' };
  newer.temperatureRows = [
    {
      id: 't1',
      puntoControllo: 'Camera 101',
      tempAcs: '53.0',
      tempAfs: '18.2',
      tempoScorrimento: '60s',
      oraRilievo: '10:00',
      acsConforme: true,
      afsConforme: true
    }
  ];
  newer.legionellaRows = [
    {
      id: 'l1',
      puntoPrelievo: 'Camera 101 Doccia',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '53.0',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_spp',
      valoreRilevato: '< 100',
      limiteRiferimento: '≤ 100 UFC/L',
      esitoConformita: 'conforme'
    }
  ];
  newer.leadRows = [
    {
      id: 'pb1',
      puntoPrelievo: 'Cucina Rubinetto',
      circuito: 'AFS',
      tempoRistagnoOre: '8h',
      valoreRilevatoUgL: '4',
      limiteUgL: '10 µg/L',
      esitoConformita: 'conforme',
      noteAzioni: ''
    }
  ];

  return { older, newer };
}

test('3-tier separation: Client -> Facility -> Surveys without duplicating survey payloads', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  const secondFacility = createInitialChecklistData();
  secondFacility.surveyId = 'surv-hotel-1';
  secondFacility.general.committente = 'Gruppo Sanitario Alfa S.r.l.'; // stesso cliente
  secondFacility.general.denominazione = 'Residenza Beta'; // seconda struttura
  secondFacility.general.dataSopralluogo = '2026-05-01';

  // Passa anche un duplicato con stesso surveyId per verificare deduplicazione
  const deduped = deduplicateSurveys([older, newer, older, secondFacility]);
  assert.equal(deduped.length, 3);

  const store = createEmptyManagementStore();
  const reg = buildClientAndFacilityRegistry([older, newer, secondFacility], store, newer.surveyId, '2026-08-01');

  assert.equal(reg.clients.length, 1);
  assert.equal(reg.facilities.length, 2);
  assert.equal(reg.surveyIndex.length, 3);
  assert.equal(reg.clients[0].facilityIds.length, 2);
  assert.equal(reg.clients[0].surveyIds.length, 3);

  const rsaFac = reg.facilities.find((f) => f.denominazione === 'RSA Villa Alfa');
  assert.ok(rsaFac);
  assert.equal(rsaFac.surveyIds.length, 2);
  assert.equal(rsaFac.latestSurveyId, 'surv-rsa-2');
});

test('Backward compatibility: legacy minimal survey without committente or dates is safely indexed', () => {
  const legacy = createInitialChecklistData();
  legacy.surveyId = 'legacy-001';
  legacy.general.committente = '';
  legacy.general.denominazione = '';
  legacy.general.dataSopralluogo = '';

  const store = createEmptyManagementStore();
  const reg = buildClientAndFacilityRegistry([legacy], store, legacy.surveyId, '2026-08-01');

  assert.equal(reg.clients.length, 1);
  assert.equal(reg.facilities.length, 1);
  assert.equal(reg.surveyIndex.length, 1);
  assert.equal(reg.dashboardMetrics.totalSurveys, 1);
});

test('Non-conformities register extracts FR, thermal, Legionella and Lead issues and honors overlay status', () => {
  const { older } = makeTwoConsecutiveSurveys();
  const store = createEmptyManagementStore();

  const initialNcs = extractNonConformitiesRegister([older], store);
  assert.ok(initialNcs.some((nc) => nc.source === 'FR_ALLEGATO_12' && nc.code === 'FR.AF.3'));
  assert.ok(initialNcs.some((nc) => nc.source === 'TEMPERATURE_SEZ_8_1'));
  assert.ok(initialNcs.some((nc) => nc.source === 'ANALITICA_LEGIONELLA'));
  assert.ok(initialNcs.some((nc) => nc.source === 'ANALITICA_PIOMBO' && nc.severity === 'CRITICA'));

  const targetNc = initialNcs.find((nc) => nc.code === 'FR.AF.3')!;
  store.nonConformityOverlays[targetNc.ncKey] = {
    ncKey: targetNc.ncKey,
    status: 'chiusa',
    resolutionNote: 'Pulizia certificata eseguita',
    closedAt: '2026-02-01',
    updatedAt: '2026-02-01T10:00:00Z'
  };

  const updatedNcs = extractNonConformitiesRegister([older], store);
  const closed = updatedNcs.find((nc) => nc.ncKey === targetNc.ncKey)!;
  assert.equal(closed.status, 'chiusa');
  assert.equal(closed.resolutionNote, 'Pulizia certificata eseguita');
});

test('Corrective actions register parses relative deadlines, flags overdue, and excludes didactic example nodes', () => {
  const { older } = makeTwoConsecutiveSurveys();
  older.threeStageRiskNodes = [
    {
      nodoId: 'EX-1',
      nomeNodo: 'Esempio didattico',
      descrizionePericolo: 'Test',
      probabilitaIniziale: 3,
      gravitaIniziale: 4,
      rischioIniziale: 12,
      livelloIniziale: 'ALTO',
      misuraControllo: 'Test',
      rischioResiduo: null,
      livelloResiduo: 'INCOMPLETO',
      azioneMiglioramento: 'NON DEVE APPARIRE',
      rischioPostIntervento: null,
      livelloPostIntervento: 'INCOMPLETO',
      isExample: true
    }
  ];

  assert.equal(resolveDeadlineIsoFromText('Entro 30 giorni', '2026-01-10'), '2026-02-09');
  assert.equal(resolveDeadlineIsoFromText('Immediata (entro 48 ore)', '2026-01-10'), '2026-01-12');
  assert.equal(resolveDeadlineIsoFromText('2026-09-15', '2026-01-10'), '2026-09-15');

  const store = createEmptyManagementStore();
  const actions = extractCorrectiveActionsRegister([older], store, '2026-03-01');
  assert.equal(actions.length, 1);
  assert.equal(actions[0].dueDateIso, '2026-02-09');
  assert.equal(actions[0].isOverdue, true);
  assert.equal(actions[0].daysRemaining, -20);

  older.threeStageRiskNodes[0].isExample = false;
  older.threeStageRiskNodes[0].statoAttuazioneMiglioramento = 'REALIZZATA_VERIFICATA';
  const nodeAction = extractCorrectiveActionsRegister([older], store, '2026-03-01')
    .find((item) => item.sourceType === 'NODO_ISTISAN_3_STADI');
  assert.equal(nodeAction?.status, 'da_verificare');
});

test('Verified closures require an explicit valid date and a note or proof reference', () => {
  const valid = { status: 'verificata_chiusa' as const, completedDateIso: '2026-03-01', verificationNote: 'Verbale n. 12' };
  const today = '2026-03-01';
  assert.equal(correctiveActionVerificationError(valid, today), '');
  for (const completedDateIso of ['', '2026-02-29', '2026-03-02', '2026-02-28abc']) {
    assert.ok(correctiveActionVerificationError({ ...valid, completedDateIso }, today));
  }
  assert.ok(correctiveActionVerificationError({ ...valid, verificationNote: '   ' }, today));
  assert.equal(correctiveActionVerificationError({ status: 'in_corso' }, today), '');
});

test('Pending evidence stays visible in deadlines and a changed prescription requires a new verification', () => {
  const { older } = makeTwoConsecutiveSurveys();
  // Isolate this prescription from the improvement actions in the demo PSA.
  older.threeStageRiskNodes = [];
  const store = createEmptyManagementStore();
  const registry = () => buildClientAndFacilityRegistry([older], store, older.surveyId, '2026-03-01');
  const actionKey = 'surv-rsa-1::CA::ca-1';
  store.correctiveActionOverlays[actionKey] = {
    actionKey, status: 'verificata_chiusa', completedDateIso: '2026-02-11', updatedAt: '2026-02-12T08:00:00Z'
  };
  const original = JSON.stringify(store);
  const pending = registry();
  assert.deepEqual(pending.correctiveActions.map((a) => a.actionKey), [actionKey]);
  assert.equal(pending.correctiveActions[0].status, 'da_verificare');
  assert.equal(pending.correctiveActions[0].isOverdue, true);
  assert.equal(pending.facilities[0].openCorrectiveActionsCount, 1);
  assert.ok(pending.deadlines.some((item) => item.category === 'AZIONE_CORRETTIVA'));
  assert.equal(JSON.stringify(store), original);

  const saved = store.correctiveActionOverlays[actionKey];
  saved.verificationNote = 'Verbale n. 12';
  const historical = registry();
  assert.equal(historical.correctiveActions[0].status, 'verificata_chiusa');
  assert.equal(historical.facilities[0].openCorrectiveActionsCount, 0);
  assert.ok(!historical.deadlines.some((item) => item.category === 'AZIONE_CORRETTIVA'));

  saved.verifiedPrescription = correctiveActionPrescription(historical.correctiveActions[0]);
  assert.equal(registry().correctiveActions[0].status, 'verificata_chiusa');
  assert.ok(older.selectedCorrectiveActions?.[0]);
  older.selectedCorrectiveActions[0].description = 'Nuova prescrizione sullo stesso impianto';
  const changed = registry().correctiveActions[0];
  assert.equal(changed.status, 'da_verificare');
  assert.equal(changed.prescriptionChanged, true);
  assert.equal(changed.verificationNote, 'Verbale n. 12');
});

test('Same-name facilities reveal distinct original addresses without breaking prior links', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  older.general.indirizzoCompleto = 'Via Roma 1';
  newer.general.indirizzoCompleto = 'Via Milano 2';
  const store = createEmptyManagementStore();
  const clientId = deriveClientId(older);
  const facilityId = deriveFacilityId(older, clientId);
  store.facilityOverrides[facilityId] = {
    facilityId, clientId, indirizzo: 'Via Uffici 3', updatedAt: '2026-01-15T10:00:00Z'
  };
  const registry = () => buildClientAndFacilityRegistry([older, newer], store, newer.surveyId, '2026-08-01');
  const reg = registry();
  assert.equal(reg.facilities.length, 1);
  assert.equal(reg.facilities[0].facilityId, facilityId);
  assert.equal(reg.facilities[0].indirizzo, 'Via Uffici 3');
  assert.deepEqual(reg.facilities[0].indirizziSopralluoghi, ['Via Milano 2', 'Via Roma 1']);
  assert.equal(reg.surveyIndex.find((s) => s.surveyId === older.surveyId)?.indirizzoSopralluogo, 'Via Roma 1');
  newer.general.indirizzoCompleto = ' via   ROMA 1 ';
  assert.equal(registry().facilities[0].indirizziSopralluoghi.length, 1);
});

test('Consecutive survey comparison accurately calculates deltas and resolved/new FR codes', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  const store = createEmptyManagementStore();

  const cmp = compareConsecutiveSurveys(older, newer, store);
  assert.equal(cmp.daysBetween, 181);
  assert.equal(cmp.deltaFrAfNo, -1);
  assert.equal(cmp.deltaFrAcNo, -1);
  assert.equal(cmp.deltaTempOutOfRange, -1);
  assert.equal(cmp.deltaLegionellaPositives, -1);
  assert.equal(cmp.deltaLeadExceedances, -1);
  assert.ok(cmp.resolvedFrCodes.includes('FR.AF.3'));
  assert.ok(cmp.resolvedFrCodes.includes('FR.AC.5'));
  assert.equal(cmp.newFrCodes.length, 0);
  assert.ok(cmp.deltaNcCount < 0);
});

test('Sampling reminders & deadlines calendar respect custom facility interval and classify overdue/due-soon', () => {
  const { older } = makeTwoConsecutiveSurveys();
  const store = createEmptyManagementStore();
  const cid = deriveClientId(older);
  const fid = deriveFacilityId(older, cid);

  store.facilityOverrides[fid] = {
    facilityId: fid,
    clientId: cid,
    frequenzaCampionamentoMesi: 6,
    updatedAt: '2026-01-15T10:00:00Z'
  };

  // Ultima consegna campioni: 2026-01-12 + 6 mesi = 2026-07-12
  // Con referenceDate = 2026-07-01 -> mancano 11 giorni -> in_scadenza
  const regDueSoon = buildClientAndFacilityRegistry([older], store, older.surveyId, '2026-07-01');
  assert.equal(regDueSoon.samplingReminders.length, 1);
  assert.equal(regDueSoon.samplingReminders[0].nextDueDateIso, '2026-07-12');
  assert.equal(regDueSoon.samplingReminders[0].status, 'in_scadenza');
  assert.ok(regDueSoon.calendarGroups.length >= 1);

  // Con referenceDate = 2026-08-01 -> scaduto
  const regOverdue = buildClientAndFacilityRegistry([older], store, older.surveyId, '2026-08-01');
  assert.equal(regOverdue.samplingReminders[0].status, 'scaduto');
});

test('Analytical history aggregates Legionella and Lead across multiple surveys chronologically', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  const store = createEmptyManagementStore();
  const history = buildAnalyticalResultsHistory([older, newer], store);

  assert.equal(history.length, 4);
  assert.equal(history[0].sampleDate, '2026-07-12');
  assert.equal(history.filter((r) => r.parameterGroup === 'LEGIONELLA').length, 2);
  assert.equal(history.filter((r) => r.parameterGroup === 'PIOMBO').length, 2);
});

test('Maintenance register merges manual entries with survey-derived maintenance records', () => {
  const { newer } = makeTwoConsecutiveSurveys();
  newer.coldWater.serbatoiRaccolta = 'SI_PREFABBRICATI';
  newer.coldWater.puliziaAnnuale = 'SI';

  const store = createEmptyManagementStore();
  const cid = deriveClientId(newer);
  const fid = deriveFacilityId(newer, cid);
  store.maintenanceEntries.push({
    id: 'mnt-1',
    clientId: cid,
    clientName: newer.general.committente,
    facilityId: fid,
    facilityName: newer.general.denominazione,
    dataIntervento: '2026-07-15',
    tipo: 'manutenzione_tmv',
    tipoLabel: 'Taratura, fail-safe e filtri TMV / miscelatori',
    descrizione: 'Pulizia filtri e taratura TMV piano terra',
    esecutore: 'Ditta Manutenzione',
    esito: 'eseguita',
    prossimaScadenza: '2027-01-15',
    riferimentoVerbale: 'V-2026-01',
    note: '',
    source: 'REGISTRO_MANUALE',
    createdAt: '2026-07-15T09:00:00Z'
  });

  const register = buildMaintenanceRegister([newer], store);
  assert.ok(register.some((m) => m.source === 'REGISTRO_MANUALE' && m.id === 'mnt-1'));
  assert.ok(register.some((m) => m.source === 'RILEVATO_DA_SOPRALLUOGO' && m.tipo === 'pulizia_serbatoi'));
});

test('DVR revision progressive numbering, client summary report, and audit entry creation', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  const store = createEmptyManagementStore();
  const cid = deriveClientId(newer);
  const fid = deriveFacilityId(newer, cid);

  assert.equal(computeNextDvrRevisionCode(fid, []), 'Rev. 00');

  const rev0: DvrRevisionRecord = {
    id: 'rev-0',
    clientId: cid,
    clientName: newer.general.committente,
    facilityId: fid,
    facilityName: newer.general.denominazione,
    surveyId: older.surveyId!,
    revisionCode: 'Rev. 00',
    dataEmissione: '2026-01-20',
    redattore: 'Ing. Rossi',
    approvatoreGidi: 'GIDI Alfa',
    motivoRevisione: 'Prima emissione',
    stato: 'emesso',
    dataProssimoRiesame: '2027-01-20',
    istisanLevelSnapshot: 'ALTO',
    note: '',
    createdAt: '2026-01-20T10:00:00Z',
    updatedAt: '2026-01-20T10:00:00Z'
  };
  store.dvrRevisions.push(rev0);
  assert.equal(computeNextDvrRevisionCode(fid, store.dvrRevisions), 'Rev. 01');

  const reg = buildClientAndFacilityRegistry([older, newer], store, newer.surveyId, '2026-08-01');
  const report = buildClientSummaryReport(cid, reg, store.dvrRevisions, '2026-08-01T12:00:00Z');
  assert.ok(report);
  assert.equal(report.kpis.totalFacilities, 1);
  assert.equal(report.kpis.totalSurveys, 2);
  assert.equal(report.kpis.activeDvrIssuedCount, 1);

  const audit = createAuditEntry({
    category: 'REVISIONE_DVR',
    action: 'Emissione Rev. 00',
    summary: 'DVR emesso',
    actor: 'Ing. Rossi'
  });
  assert.ok(audit.id.startsWith('aud_'));
  assert.equal(audit.actor, 'Ing. Rossi');
});

test('Non-conformities register aggregates all 12 critical/non-conforming survey sources and excludes didactic examples', () => {
  const s = createInitialChecklistData();
  s.surveyId = 'surv-all-12-nc';
  s.general.committente = 'Azienda Ospedaliera Test';
  s.general.denominazione = 'Presidio Centrale';
  s.general.dataSopralluogo = '2026-09-10';

  // 1. FR Allegato 12
  s.frAnswers['FR.AF.1'] = { risposta: 'NO', note: 'Accumulo non coibentato' };

  // 2. Sez. 7 Rilievi (incluso F6 critico + A1 non critico)
  s.sez7Answers['A1'] = { risposta: 'NO', rilievoStatoDiFatto: 'Contatore illeggibile' };
  s.sez7Answers['F6'] = { risposta: 'NO', rilievoStatoDiFatto: 'Scarico diretto senza disconnettore' };

  // 3. Sez. 8.1 Temperature terminali
  s.temperatureRows = [
    {
      id: 't-nc-1',
      puntoControllo: 'Amb. 2',
      tempAcs: '43.0',
      tempAfs: '21.8',
      tempoScorrimento: '60s',
      oraRilievo: '09:30',
      acsConforme: false,
      afsConforme: false
    }
  ];

  // 4. Sez. 8.3 Filtri e trattamenti
  s.filtriRows = [
    {
      id: 'flt-1',
      componenteUbicazione: 'Addolcitore centrale',
      tipo: 'addolcitore',
      deltaP: '1.4 bar',
      statoElemento: 'da_sostituire',
      manutenzioneDocumentata: 'NO',
      durezzaValle: '18 °F',
      noteAddolcitore: 'Resine esaurite'
    }
  ];

  // 5. Sez. 8.4 Cinetica disinfezione
  assert.ok(s.disinfectionKinetics);
  s.disinfectionKinetics = {
    ...s.disinfectionKinetics,
    agenteDisinfettante: 'biossido_cloro',
    concentrazioneResiduo: 0.05,
    phRilevato: 7.4,
    temperaturaAcqua: 52,
    prodottoCt: 1.2,
    condizioneInefficaciaRilevata: true,
    motivazioneInefficacia: 'Residuo < 0,1 mg/L ai terminali distali'
  };

  // 6. Sez. 8.6 Ricircolo ACS (ritorno critico + pompa ferma)
  s.ricircoloNonPresente = false;
  s.hotWater.reteRicircoloPresente = 'SI';
  s.ricircoloFooter = {
    ...s.ricircoloFooter,
    pompaRicircolo: 'ferma'
  };
  s.ricircoloRows = [
    {
      id: 'rec-1',
      colonnaMontante: 'Colonna Nord',
      tempMandata: '60',
      tempRitorno: '44',
      deltaMandataRitorno: '16',
      esito: 'CRITICO_LT_50'
    }
  ];

  // 7. Sez. 8.5 Rami morti
  s.ramiMortiRows = [
    {
      id: 'rm-1',
      ubicazione: 'Piano 2 Locale Tecnico',
      linea: 'ACS',
      condizione: 'ramo_morto',
      intercettabileMonte: 'NO'
    }
  ];

  // 8. Sez. 8-ter TMV (dispositivo critico + check-list NO)
  s.tmvAudit = {
    ...s.tmvAudit,
    presente: 'SI',
    devices: [
      {
        id: 'tmv-1',
        ubicazione: 'Degenza 3 — Bagno Assistito',
        tipologia: 'gruppo_termostatico_reparto',
        tempAcsMonteC: '58',
        tempAfsMonteC: '17',
        tempMiscelataC: '40',
        lunghezzaTrattoValleM: '',
        valvoleRitegno: 'NON_VERIFICATO',
        testFailSafe: 'NO',
        puliziaFiltri: 'NO',
        dataUltimaManutenzione: '2024-01-10',
        note: 'Fail-safe bloccato'
      }
    ],
    checklist: {
      ...(s.tmvAudit?.checklist || {}),
      'TMV-1': { id: 'TMV-1', risposta: 'NO', note: 'Nessun censimento TMV disponibile' }
    }
  };

  // 9. Sez. 8.8 Analitica Legionella
  s.legionellaRows = [
    {
      id: 'leg-1',
      puntoPrelievo: 'Camera 302',
      circuito: 'ACS',
      tipologiaPrelievo: 'dopo_scorrimento',
      tempPrelievo: '46',
      configurazione: 'con_terminale',
      parametroRicercato: 'legionella_pneumophila_sg1',
      valoreRilevato: '12000',
      limiteRiferimento: '≤ 100 UFC/L',
      esitoConformita: 'superamento'
    }
  ];

  // 10. Sez. 8.8 Analitica Piombo
  s.leadRows = [
    {
      id: 'pb-1',
      puntoPrelievo: 'Mensetta Piano 1',
      circuito: 'AFS',
      tempoRistagnoOre: '12h',
      valoreRilevatoUgL: '16',
      limiteUgL: '10 µg/L',
      esitoConformita: 'superamento',
      noteAzioni: 'Sostituzione raccordi'
    }
  ];

  // 11. Sez. 2 Documentali / ReMaF
  s.structure.pianoGestione = 'NO';
  s.structure.registroIgiene = 'NO';
  assert.ok(s.structure.remfa);
  s.structure.remfa.conformitaDm174 = 'NO';
  s.structure.remfa.archiviazione5Anni = 'NO';

  // 12. Sez. 6 Nodi ISTISAN (1 reale critico + 1 esempio didattico da escludere)
  s.threeStageRiskNodes = [
    {
      nodoId: 'N-REAL-1',
      nomeNodo: 'Serbatoio accumulo ACS',
      descrizionePericolo: 'Proliferazione Legionella per stratificazione termica',
      probabilitaIniziale: 4,
      gravitaIniziale: 5,
      rischioIniziale: 20,
      livelloIniziale: 'ELEVATO',
      misuraControllo: 'Spurgo saltuario non documentato',
      giudizioEfficaciaMisura: 'INEFFICACE',
      rischioResiduo: 20,
      livelloResiduo: 'ELEVATO',
      azioneMiglioramento: 'Installazione miscelatore anti-stratificazione e spurgo programmato',
      rischioPostIntervento: 6,
      livelloPostIntervento: 'MEDIO',
      isExample: false
    },
    {
      nodoId: 'N-EXAMPLE-1',
      nomeNodo: 'Nodo dimostrativo didattico',
      descrizionePericolo: 'Esempio',
      probabilitaIniziale: 5,
      gravitaIniziale: 5,
      rischioIniziale: 25,
      livelloIniziale: 'ELEVATO',
      misuraControllo: 'Nessuna',
      giudizioEfficaciaMisura: 'INEFFICACE',
      rischioResiduo: 25,
      livelloResiduo: 'ELEVATO',
      azioneMiglioramento: 'Test',
      rischioPostIntervento: 4,
      livelloPostIntervento: 'BASSO',
      isExample: true
    }
  ];

  const store = createEmptyManagementStore();
  const ncs = extractNonConformitiesRegister([s], store);

  const expectedSources = [
    'FR_ALLEGATO_12',
    'RILIEVI_SEZ_7',
    'TEMPERATURE_SEZ_8_1',
    'FILTRI_TRATTAMENTI_SEZ_8_3',
    'CINETICA_DISINFEZIONE_SEZ_8_4',
    'RICIRCOLO_SEZ_8_6',
    'RAMI_MORTI_SEZ_8_5',
    'TMV_SEZ_8_TER',
    'ANALITICA_LEGIONELLA',
    'ANALITICA_PIOMBO',
    'REQUISITI_DOCUMENTALI_SEZ_2',
    'RISCHIO_ISTISAN_SEZ_6'
  ] as const;

  for (const src of expectedSources) {
    assert.ok(
      ncs.some((nc) => nc.source === src),
      `Expected NC source ${src} to be aggregated`
    );
  }

  assert.ok(ncs.every(nc => nc.suggestedAction.trim() && !nc.prescribedAction));
  const pump = ncs.find(nc => nc.code === 'REC-POMPA-FERMA')!;
  const lead = ncs.find(nc => nc.source === 'ANALITICA_PIOMBO')!;
  const realEvent = ncs.find(nc => nc.code === 'ISTISAN-N-REAL-1')!;
  assert.match(pump.suggestedAction, /arresto della pompa/);
  assert.match(lead.suggestedAction, /fonte di cessione/);
  assert.equal(realEvent.suggestedAction, s.threeStageRiskNodes[0].azioneMiglioramento);

  store.nonConformityOverlays[pump.ncKey] = {
    ncKey: pump.ncKey,
    status: 'aperta',
    prescribedAction: '  Verifica del tecnico incaricato e rilievi documentati.  ',
    updatedAt: '2026-01-15T10:00:00Z'
  };
  const cleanStore = sanitizeManagementStore(JSON.parse(JSON.stringify(store)));
  const prescribed = extractNonConformitiesRegister([s], cleanStore).find(nc => nc.ncKey === pump.ncKey)!;
  assert.equal(prescribed.prescribedAction, 'Verifica del tecnico incaricato e rilievi documentati.');
  assert.equal(prescribed.suggestedAction, pump.suggestedAction);
  assert.equal(prescribed.status, 'aperta');

  // Verifica gravità specifica per F6 (casi associati) e pompa ricircolo ferma
  const f6 = ncs.find((nc) => nc.source === 'RILIEVI_SEZ_7' && nc.code === 'SEZ7-F6');
  assert.ok(f6);
  assert.equal(f6.severity, 'CRITICA');
  assert.equal(f6.sourceSectionId, 'sec-7');
  assert.equal(f6.sourceTargetId, 'sez7-F6');

  assert.ok(ncs.some((nc) => nc.source === 'RICIRCOLO_SEZ_8_6' && nc.code === 'REC-POMPA-FERMA'));
  assert.ok(ncs.some((nc) => nc.code === 'TMV-tmv-1' && nc.severity === 'CRITICA'));
  assert.ok(ncs.some((nc) => nc.source === 'TMV_SEZ_8_TER' && nc.code === 'TMV-CHK-TMV-1'));
  assert.ok(ncs.some((nc) => nc.source === 'REQUISITI_DOCUMENTALI_SEZ_2' && nc.code === 'REMAF-DM174'));

  // Esclusione tassativa dei nodi didattici (isExample: true)
  assert.ok(ncs.some((nc) => nc.source === 'RISCHIO_ISTISAN_SEZ_6' && nc.code === 'ISTISAN-N-REAL-1'));
  assert.ok(!ncs.some((nc) => nc.code === 'ISTISAN-N-EXAMPLE-1'));
});

test('Progress notes: append, status transition, remove, and legacy overlay sanitization', () => {
  const { older } = makeTwoConsecutiveSurveys();
  let store = createEmptyManagementStore();

  const initialNcs = extractNonConformitiesRegister([older], store);
  const target = initialNcs.find((nc) => nc.code === 'FR.AF.3')!;
  assert.equal(target.progressNotes.length, 0);

  // Nota vuota rifiutata
  assert.equal(
    appendNonConformityProgressNoteToStore(store, {
      ncKey: target.ncKey,
      text: '   ',
      author: 'Ing. Verdi'
    }),
    null
  );

  // Prima nota: passa in gestione
  const r1 = appendNonConformityProgressNoteToStore(store, {
    ncKey: target.ncKey,
    text: 'Richiesto preventivo impresa idraulica per lavaggio accumuli',
    author: 'Ing. Verdi',
    nextStatus: 'in_gestione',
    timestampIso: '2026-02-10T09:00:00Z',
    noteId: 'note-1'
  });
  assert.ok(r1);
  store = r1.store;

  // Seconda nota: chiusura con verbale
  const r2 = appendNonConformityProgressNoteToStore(store, {
    ncKey: target.ncKey,
    text: 'Lavaggio e disinfezione completati con verbale n. 42/2026',
    author: 'Ing. Verdi',
    nextStatus: 'chiusa',
    timestampIso: '2026-02-20T15:30:00Z',
    noteId: 'note-2'
  });
  assert.ok(r2);
  store = r2.store;

  const afterNotes = extractNonConformitiesRegister([older], store).find((nc) => nc.ncKey === target.ncKey)!;
  assert.equal(afterNotes.status, 'chiusa');
  assert.equal(afterNotes.closedAt, '2026-02-20');
  assert.equal(afterNotes.progressNotes.length, 2);
  // Ordine cronologico inverso (più recente prima)
  assert.equal(afterNotes.progressNotes[0].id, 'note-2');
  assert.equal(afterNotes.progressNotes[0].statusAtNote, 'chiusa');
  assert.equal(afterNotes.progressNotes[1].id, 'note-1');
  assert.equal(afterNotes.progressNotes[1].statusAtNote, 'in_gestione');

  // Rimozione di una singola nota mantiene intatti stato e restante cronologia
  store = removeNonConformityProgressNoteFromStore(store, target.ncKey, 'note-1', '2026-02-21T08:00:00Z');
  const afterRemove = extractNonConformitiesRegister([older], store).find((nc) => nc.ncKey === target.ncKey)!;
  assert.equal(afterRemove.progressNotes.length, 1);
  assert.equal(afterRemove.progressNotes[0].id, 'note-2');
  assert.equal(afterRemove.status, 'chiusa');

  // Retrocompatibilità sanitizeManagementStore con overlay legacy privo di progressNotes
  const legacyRaw = {
    schemaVersion: 1,
    nonConformityOverlays: {
      [target.ncKey]: {
        ncKey: target.ncKey,
        status: 'in_gestione',
        resolutionNote: 'Legacy note',
        updatedAt: '2026-01-15T10:00:00Z'
      }
    }
  };
  const sanitized = sanitizeManagementStore(legacyRaw);
  assert.ok(Array.isArray(sanitized.nonConformityOverlays[target.ncKey].progressNotes));
  assert.equal(sanitized.nonConformityOverlays[target.ncKey].progressNotes!.length, 0);
  assert.equal(sanitized.nonConformityOverlays[target.ncKey].resolutionNote, 'Legacy note');
});

test('computeArchiveDeletionImpact accurately counts linked NC/CA overlays, notes, DVR revisions, orphans and snapshots across modes', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  const hotel = createDemoChecklistData();
  hotel.surveyId = 'surv-hotel-99';
  hotel.general.committente = 'Ospitalità Beta S.p.A.';
  hotel.general.denominazione = 'Hotel Beta';
  hotel.general.dataSopralluogo = '2026-04-01';

  const rsaClientId = deriveClientId(older);
  const rsaFacilityId = deriveFacilityId(older, rsaClientId);
  const hotelClientId = deriveClientId(hotel);
  const hotelFacilityId = deriveFacilityId(hotel, hotelClientId);

  const store = createEmptyManagementStore();
  store.clientOverrides[rsaClientId] = {
    clientId: rsaClientId,
    ragioneSociale: older.general.committente,
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.clientOverrides[hotelClientId] = {
    clientId: hotelClientId,
    ragioneSociale: hotel.general.committente,
    updatedAt: '2026-04-02T10:00:00Z'
  };
  store.facilityOverrides[rsaFacilityId] = {
    facilityId: rsaFacilityId,
    clientId: rsaClientId,
    denominazione: older.general.denominazione,
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.facilityOverrides[hotelFacilityId] = {
    facilityId: hotelFacilityId,
    clientId: hotelClientId,
    denominazione: hotel.general.denominazione,
    updatedAt: '2026-04-02T10:00:00Z'
  };
  store.nonConformityOverlays['surv-rsa-1::FR::FR.AF.3'] = {
    ncKey: 'surv-rsa-1::FR::FR.AF.3',
    status: 'in_gestione',
    resolutionNote: 'In corso',
    progressNotes: [
      { id: 'n1', statusAtNote: 'in_gestione', timestamp: '2026-02-01T10:00:00Z', author: 'Ing. Rossi', text: 'Nota 1' },
      { id: 'n2', statusAtNote: 'in_gestione', timestamp: '2026-02-02T10:00:00Z', author: 'Ing. Rossi', text: 'Nota 2' }
    ],
    updatedAt: '2026-02-02T10:00:00Z'
  };
  store.nonConformityOverlays['surv-rsa-2::FR::FR.AF.1'] = {
    ncKey: 'surv-rsa-2::FR::FR.AF.1',
    status: 'aperta',
    resolutionNote: '',
    progressNotes: [{ id: 'n3', statusAtNote: 'aperta', timestamp: '2026-07-15T10:00:00Z', author: 'Ing. Rossi', text: 'Nota 3' }],
    updatedAt: '2026-07-15T10:00:00Z'
  };
  store.correctiveActionOverlays['surv-rsa-1::CA::ca-1'] = {
    actionKey: 'surv-rsa-1::CA::ca-1',
    status: 'in_corso',
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.dvrRevisions.push(
    {
      id: 'dvr-1',
      clientId: rsaClientId,
      clientName: older.general.committente,
      facilityId: rsaFacilityId,
      facilityName: older.general.denominazione,
      surveyId: 'surv-rsa-1',
      revisionCode: 'Rev. 00',
      dataEmissione: '2026-01-20',
      redattore: 'Ing. Rossi',
      approvatoreGidi: 'GIDI',
      motivoRevisione: 'Prima emissione',
      stato: 'superato',
      dataProssimoRiesame: '2027-01-20',
      istisanLevelSnapshot: 'ALTO',
      note: '',
      createdAt: '2026-01-20T10:00:00Z',
      updatedAt: '2026-01-20T10:00:00Z'
    },
    {
      id: 'dvr-hotel',
      clientId: hotelClientId,
      clientName: hotel.general.committente,
      facilityId: hotelFacilityId,
      facilityName: hotel.general.denominazione,
      surveyId: 'surv-hotel-99',
      revisionCode: 'Rev. 00',
      dataEmissione: '2026-04-10',
      redattore: 'Ing. Rossi',
      approvatoreGidi: 'GIDI',
      motivoRevisione: 'Prima emissione hotel',
      stato: 'emesso',
      dataProssimoRiesame: '2027-04-10',
      istisanLevelSnapshot: 'MEDIO',
      note: '',
      createdAt: '2026-04-10T10:00:00Z',
      updatedAt: '2026-04-10T10:00:00Z'
    }
  );
  store.maintenanceEntries.push(
    {
      id: 'mnt-rsa',
      clientId: rsaClientId,
      clientName: older.general.committente,
      facilityId: rsaFacilityId,
      facilityName: older.general.denominazione,
      dataIntervento: '2026-03-01',
      tipo: 'flussaggio',
      tipoLabel: 'Flussaggio',
      descrizione: 'Flussaggio ala nord',
      esecutore: 'Manutentore',
      esito: 'eseguita',
      prossimaScadenza: '',
      riferimentoVerbale: '',
      note: '',
      source: 'REGISTRO_MANUALE',
      createdAt: '2026-03-01T10:00:00Z'
    },
    {
      id: 'mnt-hotel',
      clientId: hotelClientId,
      clientName: hotel.general.committente,
      facilityId: hotelFacilityId,
      facilityName: hotel.general.denominazione,
      dataIntervento: '2026-04-05',
      tipo: 'pulizia_serbatoi',
      tipoLabel: 'Pulizia serbatoi',
      descrizione: 'Pulizia serbatoio hotel',
      esecutore: 'Manutentore',
      esito: 'eseguita',
      prossimaScadenza: '',
      riferimentoVerbale: '',
      note: '',
      source: 'REGISTRO_MANUALE',
      createdAt: '2026-04-05T10:00:00Z'
    }
  );

  function snapshot(id: string, timestamp: string, data: VracuChecklistData): VracuSnapshot {
    const { denominazione, committente, tecnico, dataSopralluogo } = data.general;
    return {
      id, timestamp, formattedTime: timestamp.slice(11, 19), denominazione, committente,
      tecnico, dataSopralluogo, data, sizeKb: Math.ceil(JSON.stringify(data).length / 1024), trigger: 'manuale'
    };
  }
  const snapshots = [
    snapshot('snap-1', '2026-01-10T12:00:00Z', older),
    snapshot('snap-2', '2026-04-01T12:00:00Z', hotel)
  ];

  // 1) Singola cancellazione di surv-rsa-1: surv-rsa-2 resta -> RSA client/facility/maintenance NON orfani
  const singleImpact = computeArchiveDeletionImpact({
    mode: 'single',
    targetSurveyIds: ['surv-rsa-1'],
    allSurveys: [older, newer, hotel],
    activeSurveyId: 'surv-rsa-1',
    store,
    snapshots
  });
  assert.equal(singleImpact.surveysCount, 1);
  assert.equal(singleImpact.remainingSurveysCount, 2);
  assert.equal(singleImpact.affectsActiveSurvey, true);
  assert.equal(singleImpact.ncOverlaysCount, 1);
  assert.equal(singleImpact.ncProgressNotesCount, 2);
  assert.equal(singleImpact.correctiveActionOverlaysCount, 1);
  assert.equal(singleImpact.dvrRevisionsCount, 1);
  assert.equal(singleImpact.orphanedFacilitiesCount, 0);
  assert.equal(singleImpact.orphanedClientsCount, 0);
  assert.equal(singleImpact.orphanedMaintenanceCount, 0);
  assert.equal(singleImpact.snapshotsCount, 1);

  // 2) Cancellazione multipla di surv-rsa-1 + surv-hotel-99: hotel diventa orfano (client + facility + manutenzione)
  const multiImpact = computeArchiveDeletionImpact({
    mode: 'multiple',
    targetSurveyIds: ['surv-rsa-1', 'surv-hotel-99'],
    allSurveys: [older, newer, hotel],
    activeSurveyId: 'surv-rsa-2',
    store,
    snapshots
  });
  assert.equal(multiImpact.surveysCount, 2);
  assert.equal(multiImpact.remainingSurveysCount, 1);
  assert.equal(multiImpact.affectsActiveSurvey, false);
  assert.equal(multiImpact.dvrRevisionsCount, 2);
  assert.equal(multiImpact.orphanedFacilitiesCount, 1);
  assert.equal(multiImpact.orphanedClientsCount, 1);
  assert.equal(multiImpact.orphanedMaintenanceCount, 1);
  assert.equal(multiImpact.snapshotsCount, 2);

  // 3) Svuota archivio completo
  const clearImpact = computeArchiveDeletionImpact({
    mode: 'clear_all',
    targetSurveyIds: ['surv-rsa-1', 'surv-rsa-2', 'surv-hotel-99'],
    allSurveys: [older, newer, hotel],
    activeSurveyId: 'surv-rsa-2',
    store,
    snapshots
  });
  assert.equal(clearImpact.surveysCount, 3);
  assert.equal(clearImpact.remainingSurveysCount, 0);
  assert.equal(clearImpact.ncOverlaysCount, 2);
  assert.equal(clearImpact.ncProgressNotesCount, 3);
  assert.equal(clearImpact.dvrRevisionsCount, 2);
  assert.equal(clearImpact.orphanedMaintenanceCount, 2);
  assert.equal(clearImpact.orphanedFacilitiesCount, 2);
  assert.equal(clearImpact.orphanedClientsCount, 2);
  assert.equal(clearImpact.snapshotsCount, 2);
});

test('pruneManagementStoreForDeletedSurveys removes cascade records while preserving shared metadata and wipes cleanly on clear_all', () => {
  const { older, newer } = makeTwoConsecutiveSurveys();
  const hotel = createDemoChecklistData();
  hotel.surveyId = 'surv-hotel-99';
  hotel.general.committente = 'Ospitalità Beta S.p.A.';
  hotel.general.denominazione = 'Hotel Beta';
  hotel.general.dataSopralluogo = '2026-04-01';

  const rsaClientId = deriveClientId(older);
  const rsaFacilityId = deriveFacilityId(older, rsaClientId);
  const hotelClientId = deriveClientId(hotel);
  const hotelFacilityId = deriveFacilityId(hotel, hotelClientId);

  const store = createEmptyManagementStore();
  store.clientOverrides[rsaClientId] = {
    clientId: rsaClientId,
    ragioneSociale: 'Gruppo Alfa Override',
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.clientOverrides[hotelClientId] = {
    clientId: hotelClientId,
    ragioneSociale: 'Ospitalità Beta Override',
    updatedAt: '2026-04-02T10:00:00Z'
  };
  store.facilityOverrides[rsaFacilityId] = {
    facilityId: rsaFacilityId,
    clientId: rsaClientId,
    denominazione: older.general.denominazione,
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.facilityOverrides[hotelFacilityId] = {
    facilityId: hotelFacilityId,
    clientId: hotelClientId,
    denominazione: hotel.general.denominazione,
    updatedAt: '2026-04-02T10:00:00Z'
  };
  store.nonConformityOverlays['surv-rsa-1::FR::FR.AF.3'] = {
    ncKey: 'surv-rsa-1::FR::FR.AF.3',
    status: 'chiusa',
    resolutionNote: 'Chiusa',
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.nonConformityOverlays['surv-rsa-2::FR::FR.AF.1'] = {
    ncKey: 'surv-rsa-2::FR::FR.AF.1',
    status: 'aperta',
    resolutionNote: '',
    updatedAt: '2026-07-15T10:00:00Z'
  };
  store.correctiveActionOverlays['surv-rsa-1::CA::ca-1'] = {
    actionKey: 'surv-rsa-1::CA::ca-1',
    status: 'in_corso',
    updatedAt: '2026-02-01T10:00:00Z'
  };
  store.dvrRevisions.push(
    {
      id: 'dvr-rsa-1',
      clientId: rsaClientId,
      clientName: older.general.committente,
      facilityId: rsaFacilityId,
      facilityName: older.general.denominazione,
      surveyId: 'surv-rsa-1',
      revisionCode: 'Rev. 00',
      dataEmissione: '2026-01-20',
      redattore: 'Ing. Rossi',
      approvatoreGidi: 'GIDI',
      motivoRevisione: 'Prima emissione',
      stato: 'superato',
      dataProssimoRiesame: '2027-01-20',
      istisanLevelSnapshot: 'ALTO',
      note: '',
      createdAt: '2026-01-20T10:00:00Z',
      updatedAt: '2026-01-20T10:00:00Z'
    },
    {
      id: 'dvr-rsa-2',
      clientId: rsaClientId,
      clientName: newer.general.committente,
      facilityId: rsaFacilityId,
      facilityName: newer.general.denominazione,
      surveyId: 'surv-rsa-2',
      revisionCode: 'Rev. 01',
      dataEmissione: '2026-07-20',
      redattore: 'Ing. Rossi',
      approvatoreGidi: 'GIDI',
      motivoRevisione: 'Aggiornamento',
      stato: 'emesso',
      dataProssimoRiesame: '2027-07-20',
      istisanLevelSnapshot: 'MEDIO',
      note: '',
      createdAt: '2026-07-20T10:00:00Z',
      updatedAt: '2026-07-20T10:00:00Z'
    }
  );
  store.maintenanceEntries.push(
    {
      id: 'mnt-rsa',
      clientId: rsaClientId,
      clientName: older.general.committente,
      facilityId: rsaFacilityId,
      facilityName: older.general.denominazione,
      dataIntervento: '2026-03-01',
      tipo: 'flussaggio',
      tipoLabel: 'Flussaggio',
      descrizione: 'Flussaggio ala nord',
      esecutore: 'Manutentore',
      esito: 'eseguita',
      prossimaScadenza: '',
      riferimentoVerbale: '',
      note: '',
      source: 'REGISTRO_MANUALE',
      createdAt: '2026-03-01T10:00:00Z'
    },
    {
      id: 'mnt-hotel',
      clientId: hotelClientId,
      clientName: hotel.general.committente,
      facilityId: hotelFacilityId,
      facilityName: hotel.general.denominazione,
      dataIntervento: '2026-04-05',
      tipo: 'pulizia_serbatoi',
      tipoLabel: 'Pulizia serbatoi',
      descrizione: 'Pulizia serbatoio hotel',
      esecutore: 'Manutentore',
      esito: 'eseguita',
      prossimaScadenza: '',
      riferimentoVerbale: '',
      note: '',
      source: 'REGISTRO_MANUALE',
      createdAt: '2026-04-05T10:00:00Z'
    }
  );

  // Eliminazione parziale di surv-rsa-1 + surv-hotel-99 (surv-rsa-2 rimane)
  const prunedPartial = pruneManagementStoreForDeletedSurveys({
    mode: 'multiple',
    targetSurveyIds: ['surv-rsa-1', 'surv-hotel-99'],
    allSurveys: [older, newer, hotel],
    store,
    actor: 'Ing. Rossi',
    timestampIso: '2026-08-01T10:00:00Z'
  });

  // surv-rsa-1 overlays & DVR rimossi; surv-rsa-2 e metadati RSA conservati
  assert.equal(prunedPartial.nonConformityOverlays['surv-rsa-1::FR::FR.AF.3'], undefined);
  assert.ok(prunedPartial.nonConformityOverlays['surv-rsa-2::FR::FR.AF.1']);
  assert.equal(prunedPartial.correctiveActionOverlays['surv-rsa-1::CA::ca-1'], undefined);
  assert.deepEqual(
    prunedPartial.dvrRevisions.map((r) => r.id),
    ['dvr-rsa-2']
  );
  assert.ok(prunedPartial.clientOverrides[rsaClientId]);
  assert.ok(prunedPartial.facilityOverrides[rsaFacilityId]);
  // Hotel divenuto orfano: rimossi override cliente, struttura e manutenzione
  assert.equal(prunedPartial.clientOverrides[hotelClientId], undefined);
  assert.equal(prunedPartial.facilityOverrides[hotelFacilityId], undefined);
  assert.deepEqual(
    prunedPartial.maintenanceEntries.map((m) => m.id),
    ['mnt-rsa']
  );
  assert.equal(prunedPartial.auditLog.length, 1);
  assert.equal(prunedPartial.auditLog[0].category, 'SOPRALLUOGO');

  // Eliminazione dell'ultimo sopralluogo residuo -> store completamente vuoto
  const prunedLast = pruneManagementStoreForDeletedSurveys({
    mode: 'single',
    targetSurveyIds: ['surv-rsa-2'],
    allSurveys: [newer],
    store: prunedPartial,
    actor: 'Ing. Rossi'
  });
  assert.deepEqual(prunedLast, createEmptyManagementStore());

  // Svuota tutto -> store completamente vuoto
  const prunedAll = pruneManagementStoreForDeletedSurveys({
    mode: 'clear_all',
    targetSurveyIds: ['surv-rsa-1', 'surv-rsa-2', 'surv-hotel-99'],
    allSurveys: [older, newer, hotel],
    store
  });
  assert.deepEqual(prunedAll, createEmptyManagementStore());
});


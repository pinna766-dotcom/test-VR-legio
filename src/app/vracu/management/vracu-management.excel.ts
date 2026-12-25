import ExcelJS from 'exceljs';
import {
  AnalyticalHistoryRow,
  ClientEntity,
  ClientSummaryReport,
  CorrectiveActionRegisterItem,
  DeadlineMonitorItem,
  DvrRevisionRecord,
  FacilityPlantEntity,
  MaintenanceLogEntry,
  ManagementAuditEntry,
  ManagementDashboardMetrics,
  NonConformityRecord,
  SamplingReminderItem,
  SurveyIndexItem
} from './vracu-management.types';

const MGMT_PALETTE = {
  headerBg: 'FF0F172A',
  subHeaderBg: 'FF1E293B',
  sectionBg: 'FF065F46',
  tableHeaderBg: 'FF334155',
  zebraEven: 'FFF8FAFC',
  zebraOdd: 'FFFFFFFF',
  borderColor: 'FFCBD5E1',
  textDark: 'FF0F172A',
  textWhite: 'FFFFFFFF',
  alertRedBg: 'FFFEE2E2',
  alertRedText: 'FF991B1B',
  alertAmberBg: 'FFFEF3C7',
  alertAmberText: 'FF92400E',
  alertGreenBg: 'FFDCFCE7',
  alertGreenText: 'FF166534'
};

function styleTitleBanner(ws: ExcelJS.Worksheet, title: string, subtitle: string, colCount: number): void {
  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: MGMT_PALETTE.textWhite } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MGMT_PALETTE.headerBg } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;

  ws.mergeCells(2, 1, 2, colCount);
  const subCell = ws.getCell(2, 1);
  subCell.value = subtitle;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: MGMT_PALETTE.textWhite } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MGMT_PALETTE.subHeaderBg } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;
}

function addStyledTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  headers: string[],
  rows: (string | number)[][],
  colWidths: number[]
): number {
  const headerRow = ws.getRow(startRow);
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: MGMT_PALETTE.textWhite } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MGMT_PALETTE.tableHeaderBg } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } },
      bottom: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } },
      left: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } },
      right: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } }
    };
  });
  headerRow.height = 24;

  let currentRow = startRow + 1;
  rows.forEach((r, rIdx) => {
    const row = ws.getRow(currentRow);
    const bg = rIdx % 2 === 0 ? MGMT_PALETTE.zebraOdd : MGMT_PALETTE.zebraEven;
    r.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, color: { argb: MGMT_PALETTE.textDark } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } },
        bottom: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } },
        left: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } },
        right: { style: 'thin', color: { argb: MGMT_PALETTE.borderColor } }
      };
    });
    currentRow++;
  });

  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  ws.views = [{ state: 'frozen', ySplit: startRow }];
  return currentRow;
}

async function triggerWorkbookDownload(workbook: ExcelJS.Workbook, filename: string): Promise<string> {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

/** Responsabile e termine degli interventi della scheda; senza interventi, quelli registrati in passato sul rilievo. */
const registerAssignment = (nc: NonConformityRecord) => nc.interventi.length
  ? [...new Set(nc.interventi.map((a) => [a.responsabile, a.scadenza].filter(Boolean).join(' · ')))].filter(Boolean).join('\n')
  : [nc.assignedTo, nc.targetDate].filter(Boolean).join(' · ');

export interface ManagementHistoryExportPayload {
  generatedAtIso: string;
  metrics: ManagementDashboardMetrics;
  clients: ClientEntity[];
  facilities: FacilityPlantEntity[];
  surveys: SurveyIndexItem[];
  nonConformities: NonConformityRecord[];
  correctiveActions: CorrectiveActionRegisterItem[];
  deadlines: DeadlineMonitorItem[];
  samplingReminders: SamplingReminderItem[];
  analyticalHistory: AnalyticalHistoryRow[];
  maintenanceRegister: MaintenanceLogEntry[];
  dvrRevisions: DvrRevisionRecord[];
  auditLog: ManagementAuditEntry[];
}

export async function exportManagementHistoryToExcel(
  payload: ManagementHistoryExportPayload
): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VRACU Gestionale';
  wb.created = new Date();
  const subtitle = `Esportato il ${payload.generatedAtIso.slice(0, 10)} · Supporto tecnico gestionale VRACU / DVR Legionella (non sostitutivo della valutazione del professionista)`;

  // 1. Dashboard KPI
  const wsDash = wb.addWorksheet('1_Dashboard');
  styleTitleBanner(wsDash, 'VRACU — DASHBOARD GENERALE SOPRALLUOGHI E GESTIONE', subtitle, 3);
  addStyledTable(
    wsDash,
    4,
    ['Indicatore Gestionale', 'Valore', 'Note'],
    [
      ['Clienti registrati', payload.metrics.totalClients, 'Anagrafiche committenti separate dagli impianti'],
      ['Strutture / Impianti', payload.metrics.totalFacilities, 'Impianti associati ai clienti'],
      ['Sopralluoghi archiviati', payload.metrics.totalSurveys, 'Sorgente unica senza duplicazioni'],
      ['Criticità aperte / in gestione', payload.metrics.openNonConformities, `Di cui di gravità alta: ${payload.metrics.criticalNonConformities}`],
      ['Azioni correttive aperte', payload.metrics.openCorrectiveActions, `Di cui scadute: ${payload.metrics.overdueCorrectiveActions}`],
      ['Scadenze scadute / in scadenza (30 gg)', `${payload.metrics.overdueDeadlines} / ${payload.metrics.dueSoonDeadlines}`, 'Azioni, campionamenti, manutenzioni e riesami DVR'],
      ['Promemoria campionamenti scaduti / imminenti', `${payload.metrics.overdueSamplingReminders} / ${payload.metrics.dueSoonSamplingReminders}`, 'Basati su ultimo prelievo e cadenza impianto'],
      ['Campioni analitici storici (superamenti)', `${payload.metrics.analyticalSamplesTotal} (${payload.metrics.analyticalPositivesTotal})`, 'Legionella spp. e Piombo (Pb)'],
      ['Interventi di manutenzione registrati', payload.metrics.maintenanceEntriesCount, 'Manuali + evidenze da sopralluoghi'],
      ['Revisioni DVR in stato Emesso', payload.metrics.issuedDvrCount, 'Controllo documentale DVR'],
      ['Distribuzione ISTISAN (Basso / Medio / Alto / Elevato / Incompleto)', `${payload.metrics.surveysByIstisanLevel.BASSO} / ${payload.metrics.surveysByIstisanLevel.MEDIO} / ${payload.metrics.surveysByIstisanLevel.ALTO} / ${payload.metrics.surveysByIstisanLevel.ELEVATO} / ${payload.metrics.surveysByIstisanLevel.INCOMPLETO}`, 'Esiti da motore ISTISAN 22/32 invariato']
    ],
    [48, 22, 56]
  );

  // 2. Clienti & Strutture
  const wsCli = wb.addWorksheet('2_Clienti_Strutture');
  styleTitleBanner(wsCli, 'ARCHIVIO CLIENTI E STRUTTURE / IMPIANTI', subtitle, 10);
  addStyledTable(
    wsCli,
    4,
    [
      'Cliente / Committente',
      'CF / P.IVA',
      'Referente / PEC',
      'Struttura / Impianto',
      'Indirizzo',
      'Classe Priorità All. VIII',
      'GIDI',
      'Impianti Attivi',
      'N. Sopralluoghi',
      'Ultimo Sopralluogo / ISTISAN'
    ],
    payload.facilities.map((f) => {
      const cli = payload.clients.find((c) => c.clientId === f.clientId);
      return [
        f.clientName,
        cli?.cfPiva || '—',
        [cli?.referente, cli?.emailPec].filter(Boolean).join(' · ') || '—',
        f.denominazione,
        f.indirizzo || '—',
        f.classePrioritaLabel,
        f.gidiReferente,
        f.impiantiAttivi.join(', '),
        f.surveyIds.length,
        `${f.latestSurveyDate || 'n.d.'} · ${f.latestIstisanLevel}`
      ];
    }),
    [26, 16, 28, 28, 28, 22, 20, 32, 14, 24]
  );

  // 3. Storico Sopralluoghi
  const wsSurv = wb.addWorksheet('3_Storico_Sopralluoghi');
  styleTitleBanner(wsSurv, 'STORICO VALUTAZIONI E SOPRALLUOGHI', subtitle, 12);
  addStyledTable(
    wsSurv,
    4,
    [
      'Data',
      'Cliente',
      'Struttura / Impianto',
      'Tecnico',
      'Classe All. VIII',
      'All. 12 AFS',
      'All. 12 ACS',
      'ISTISAN 22/32',
      'T° Fuori Soglia',
      'Positivi Leg. / Max UFC/L',
      'Criticità Rilevate',
      'Azioni Correttive'
    ],
    payload.surveys.map((s) => [
      s.dataSopralluogo || 'n.d.',
      s.clientName,
      s.facilityName,
      s.tecnico,
      s.classePrioritaLabel,
      `${s.afLevelLabel} (${s.afNoCount} NO)`,
      `${s.acLevelLabel} (${s.acNoCount} NO)`,
      `${s.istisanLabel}${s.istisanScore !== null ? ` (R=${s.istisanScore})` : ''}`,
      `${s.tempOutOfRangeCount}/${s.tempTotalCount}`,
      `${s.legionellaPositivesCount}/${s.legionellaSamplesCount} · ${s.legionellaMaxUfcL ?? 'n.d.'}`,
      s.ncCount,
      s.correctiveActionsCount
    ]),
    [13, 24, 26, 18, 20, 18, 18, 22, 14, 22, 12, 15]
  );

  // 4. Attuazione delle criticità
  const wsNc = wb.addWorksheet('4_Attuazione_Criticita');
  styleTitleBanner(wsNc, 'ATTUAZIONE DELLE CRITICITÀ · un rigo per rilievo', subtitle, 12);
  addStyledTable(
    wsNc,
    4,
    [
      'Data Rilievo',
      'Cliente',
      'Struttura',
      'Origine',
      'Gravità',
      'Stato',
      'Scheda / Rilievo',
      'Dettaglio Evidenza',
      'Intervento prescritto',
      'Responsabile / Scadenza',
      'Note di Avanzamento',
      'Note Chiusura / Riferimento'
    ],
    payload.nonConformities.map((nc) => [
      nc.surveyDate || 'n.d.',
      nc.clientName,
      nc.facilityName,
      nc.sourceLabel,
      nc.severity,
      nc.status,
      [nc.cardId, nc.title].filter(Boolean).join(' · '),
      nc.detail,
      nc.interventi.map((a) => `${a.id} · ${a.title}${a.mitigante ? ' (mitigante)' : ''}`).join('\n') || (nc.superato ? 'Non risulta più tra le criticità' : 'Nessun intervento prescritto'),
      registerAssignment(nc) || '—',
      nc.progressNotes.length > 0
        ? nc.progressNotes
            .map((n) => `[${n.timestamp.slice(0, 10)} · ${n.author}] ${n.text}`)
            .join(' || ')
        : '—',
      [nc.resolutionNote, nc.normativeOrTechnicalBasis].filter(Boolean).join(' | ')
    ]),
    [13, 22, 24, 24, 12, 13, 34, 34, 55, 22, 40, 34]
  );

  // 5. Registro Azioni Correttive
  const wsCa = wb.addWorksheet('5_Azioni_Correttive');
  styleTitleBanner(wsCa, 'REGISTRO DELLE AZIONI CORRETTIVE', subtitle, 10);
  addStyledTable(
    wsCa,
    4,
    [
      'Data Sopralluogo',
      'Cliente',
      'Struttura',
      'Origine',
      'Azione Correttiva',
      'Priorità',
      'Responsabile',
      'Scadenza (ISO)',
      'Stato',
      'Evidenza / Verifica'
    ],
    payload.correctiveActions.map((ca) => [
      ca.surveyDate || 'n.d.',
      ca.clientName,
      ca.facilityName,
      ca.sourceType === 'PIANO_AZIONI_CORRETTIVE' ? 'Piano Azioni' : 'Nodo PSA 3 Stadi',
      ca.title,
      ca.priorita,
      ca.responsabile,
      ca.dueDateIso || ca.scadenzaOriginale,
      ca.status,
      [ca.evidenzaChiusura, ca.verificationNote].filter(Boolean).join(' · ')
    ]),
    [14, 22, 24, 16, 36, 15, 20, 16, 16, 34]
  );

  // 6. Scadenze e Promemoria Campionamenti
  const wsDl = wb.addWorksheet('6_Scadenze_Campionamenti');
  styleTitleBanner(wsDl, 'MONITORAGGIO SCADENZE E PROMEMORIA CAMPIONAMENTI', subtitle, 9);
  addStyledTable(
    wsDl,
    4,
    [
      'Urgenza',
      'Data Scadenza',
      'Giorni Residui',
      'Categoria',
      'Cliente',
      'Struttura',
      'Attività / Verifica',
      'Natura Criterio',
      'Riferimento'
    ],
    payload.deadlines.map((d) => [
      d.urgency.toUpperCase(),
      d.dueDateIso || 'Da definire',
      d.daysRemaining !== null ? d.daysRemaining : '—',
      d.categoryLabel,
      d.clientName,
      d.facilityName,
      `${d.title} — ${d.description}`,
      d.basisType,
      d.basisReference
    ]),
    [14, 14, 13, 24, 22, 24, 40, 22, 34]
  );

  // 7. Storico Analitico
  const wsAna = wb.addWorksheet('7_Storico_Analitico');
  styleTitleBanner(wsAna, 'STORICO RISULTATI ANALITICI (LEGIONELLA & PIOMBO)', subtitle, 11);
  addStyledTable(
    wsAna,
    4,
    [
      'Data',
      'Cliente',
      'Struttura',
      'Parametro',
      'Punto Prelievo',
      'Circuito',
      'Temp. / Ristagno',
      'Valore Rilevato',
      'Limite Rif.',
      'Esito',
      'Laboratorio / Impianto'
    ],
    payload.analyticalHistory.map((r) => [
      r.sampleDate || 'n.d.',
      r.clientName,
      r.facilityName,
      r.parameterLabel,
      r.puntoPrelievo,
      r.circuito,
      r.tempPrelievo,
      r.valoreRilevato,
      r.limiteRiferimento,
      r.esitoConformita || 'in_attesa',
      `${r.laboratorio} (${r.impiantoAssociato})`
    ]),
    [13, 22, 24, 20, 28, 11, 16, 16, 16, 14, 26]
  );

  // 8. Registro Manutenzioni
  const wsMaint = wb.addWorksheet('8_Manutenzioni');
  styleTitleBanner(wsMaint, 'REGISTRO DELLE MANUTENZIONI PER IMPIANTO', subtitle, 10);
  addStyledTable(
    wsMaint,
    4,
    [
      'Data Intervento',
      'Cliente',
      'Struttura',
      'Tipologia',
      'Descrizione',
      'Esecutore',
      'Esito',
      'Prossima Scadenza',
      'Origine',
      'Verbale / Note'
    ],
    payload.maintenanceRegister.map((m) => [
      m.dataIntervento || 'n.d.',
      m.clientName,
      m.facilityName,
      m.tipoLabel,
      m.descrizione,
      m.esecutore,
      m.esito,
      m.prossimaScadenza || '—',
      m.source === 'REGISTRO_MANUALE' ? 'Registro Manuale' : 'Da Sopralluogo',
      [m.riferimentoVerbale, m.note].filter(Boolean).join(' · ')
    ]),
    [14, 22, 24, 26, 36, 18, 14, 16, 16, 30]
  );

  // 9. Revisioni DVR
  const wsDvr = wb.addWorksheet('9_Revisioni_DVR');
  styleTitleBanner(wsDvr, 'GESTIONE REVISIONI DVR / VRACU', subtitle, 10);
  addStyledTable(
    wsDvr,
    4,
    [
      'Revisione',
      'Stato',
      'Data Emissione',
      'Cliente',
      'Struttura',
      'Redattore',
      'Approvatore GIDI',
      'Motivo Revisione',
      'Prossimo Riesame',
      'Livello ISTISAN / Note'
    ],
    payload.dvrRevisions.map((r) => [
      r.revisionCode,
      r.stato.toUpperCase(),
      r.dataEmissione || 'n.d.',
      r.clientName,
      r.facilityName,
      r.redattore,
      r.approvatoreGidi || '—',
      r.motivoRevisione,
      r.dataProssimoRiesame || '—',
      [r.istisanLevelSnapshot, r.note].filter(Boolean).join(' · ')
    ]),
    [12, 13, 14, 22, 24, 20, 20, 32, 16, 28]
  );

  // 10. Cronologia Modifiche e Interventi
  const wsAud = wb.addWorksheet('10_Cronologia_Modifiche');
  styleTitleBanner(wsAud, 'CRONOLOGIA MODIFICHE E INTERVENTI (AUDIT LOG)', subtitle, 5);
  addStyledTable(
    wsAud,
    4,
    ['Data / Ora', 'Categoria', 'Azione', 'Dettaglio', 'Operatore'],
    payload.auditLog.map((a) => [
      a.timestamp.replace('T', ' ').slice(0, 19),
      a.category,
      a.action,
      a.summary,
      a.actor
    ]),
    [20, 18, 26, 56, 22]
  );

  const dateSlug = payload.generatedAtIso.slice(0, 10);
  return triggerWorkbookDownload(wb, `VRACU_Storico_Gestionale_${dateSlug}.xlsx`);
}

export async function exportClientSummaryToExcel(report: ClientSummaryReport): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VRACU Gestionale';
  wb.created = new Date();
  const safeClient = report.client.ragioneSociale.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'Cliente';
  const subtitle = `Report riepilogativo cliente generato il ${report.generatedAt.slice(0, 10)} · Supporto tecnico VRACU / DVR Legionella`;

  const wsSum = wb.addWorksheet('1_Sintesi_Cliente');
  styleTitleBanner(wsSum, `REPORT RIEPILOGATIVO CLIENTE: ${report.client.ragioneSociale}`, subtitle, 3);
  addStyledTable(
    wsSum,
    4,
    ['Campo / Indicatore', 'Valore', 'Dettaglio'],
    [
      ['Ragione Sociale', report.client.ragioneSociale, report.client.indirizzoSedeLegale || '—'],
      ['CF / P.IVA', report.client.cfPiva || '—', `Referente: ${report.client.referente || '—'}`],
      ['Email / PEC · Recapito', report.client.emailPec || '—', report.client.recapito || '—'],
      ['Strutture / Impianti gestiti', report.kpis.totalFacilities, `Sopralluoghi archiviati: ${report.kpis.totalSurveys}`],
      ['Criticità aperte', report.kpis.openNcCount, `Di gravità alta: ${report.kpis.criticalNcCount}`],
      ['Azioni correttive aperte', report.kpis.openActionsCount, `Scadute: ${report.kpis.overdueActionsCount}`],
      ['Scadenze complessive scadute', report.kpis.overdueDeadlinesCount, `Promemoria campionamenti: ${report.samplingReminders.length}`],
      ['Campioni Legionella (positivi)', `${report.kpis.legionellaSamplesTotal} (${report.kpis.legionellaPositivesTotal})`, `Campioni Piombo (superamenti): ${report.kpis.leadSamplesTotal} (${report.kpis.leadExceedancesTotal})`],
      ['Revisioni DVR in vigore (Emesse)', report.kpis.activeDvrIssuedCount, `Totale revisioni registrate: ${report.latestDvrRevisions.length}`]
    ],
    [34, 28, 48]
  );

  const wsFac = wb.addWorksheet('2_Strutture_Sopralluoghi');
  styleTitleBanner(wsFac, `STRUTTURE E SOPRALLUOGHI — ${report.client.ragioneSociale}`, subtitle, 8);
  addStyledTable(
    wsFac,
    4,
    ['Struttura', 'Indirizzo', 'Classe All. VIII', 'GIDI', 'Ultimo Sopralluogo', 'ISTISAN', 'Criticità Aperte', 'Azioni Aperte'],
    report.facilities.map((f) => [
      f.denominazione,
      f.indirizzo || '—',
      f.classePrioritaLabel,
      f.gidiReferente,
      f.latestSurveyDate || 'n.d.',
      f.latestIstisanLevel,
      f.openNonConformitiesCount,
      f.openCorrectiveActionsCount
    ]),
    [28, 28, 22, 22, 16, 16, 12, 14]
  );

  const wsNcCa = wb.addWorksheet('3_Criticita_Azioni_Scadenze');
  styleTitleBanner(wsNcCa, `CRITICITÀ APERTE E AZIONI CORRETTIVE — ${report.client.ragioneSociale}`, subtitle, 7);
  addStyledTable(
    wsNcCa,
    4,
    ['Tipo', 'Struttura', 'Priorità / Gravità', 'Titolo', 'Responsabile', 'Scadenza', 'Stato'],
    [
      ...report.openNonConformities.map((nc) => [
        'Rilievo di criticità',
        nc.facilityName,
        nc.severity,
        [nc.cardId, nc.title].filter(Boolean).join(' · '),
        [...new Set(nc.interventi.map((a) => a.responsabile))].filter(Boolean).join('\n') || nc.assignedTo,
        [...new Set(nc.interventi.map((a) => a.scadenza))].filter(Boolean).join('\n') || nc.targetDate || 'Da definire',
        nc.status
      ]),
      ...report.openCorrectiveActions.map((ca) => [
        'Azione Correttiva',
        ca.facilityName,
        ca.priorita,
        ca.title,
        ca.responsabile,
        ca.dueDateIso || ca.scadenzaOriginale,
        ca.status
      ])
    ],
    [18, 24, 18, 42, 22, 16, 16]
  );

  const wsAna = wb.addWorksheet('4_Analitica_Manutenzioni');
  styleTitleBanner(wsAna, `RISULTATI ANALITICI E MANUTENZIONI — ${report.client.ragioneSociale}`, subtitle, 7);
  addStyledTable(
    wsAna,
    4,
    ['Data', 'Struttura', 'Ambito', 'Voce / Punto', 'Valore / Esito', 'Limite / Scadenza', 'Dettaglio'],
    [
      ...report.recentAnalyticalRows.map((a) => [
        a.sampleDate || 'n.d.',
        a.facilityName,
        `Analisi ${a.parameterLabel}`,
        `${a.puntoPrelievo} (${a.circuito})`,
        `${a.valoreRilevato} — ${a.esitoConformita || 'in_attesa'}`,
        a.limiteRiferimento,
        a.laboratorio
      ]),
      ...report.recentMaintenanceEntries.map((m) => [
        m.dataIntervento || 'n.d.',
        m.facilityName,
        `Manutenzione: ${m.tipoLabel}`,
        m.descrizione,
        m.esito,
        m.prossimaScadenza || '—',
        m.esecutore
      ])
    ],
    [13, 24, 24, 34, 22, 18, 24]
  );

  return triggerWorkbookDownload(
    wb,
    `VRACU_Report_Cliente_${safeClient}_${report.generatedAt.slice(0, 10)}.xlsx`
  );
}

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportClientSummaryToHtml(report: ClientSummaryReport): string {
  const safeClient = report.client.ragioneSociale.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'Cliente';
  const filename = `VRACU_Report_Cliente_${safeClient}_${report.generatedAt.slice(0, 10)}.html`;

  const facilitiesRows = report.facilities
    .map(
      (f) => `<tr>
        <td><strong>${escapeHtml(f.denominazione)}</strong><br/><small>${escapeHtml(f.indirizzo || '—')}</small></td>
        <td>${escapeHtml(f.classePrioritaLabel)}</td>
        <td>${escapeHtml(f.gidiReferente)}</td>
        <td>${escapeHtml(f.latestSurveyDate || 'n.d.')}</td>
        <td><strong>${escapeHtml(f.latestIstisanLevel)}</strong></td>
        <td>${f.openNonConformitiesCount}</td>
        <td>${f.openCorrectiveActionsCount}</td>
      </tr>`
    )
    .join('');

  const ncRows = report.openNonConformities
    .map(
      (nc) => `<tr>
        <td>${escapeHtml(nc.surveyDate || 'n.d.')}</td>
        <td>${escapeHtml(nc.facilityName)}</td>
        <td><strong>${escapeHtml(nc.severity)}</strong></td>
        <td>${escapeHtml([nc.cardId, nc.title].filter(Boolean).join(' · '))}</td>
        <td>${escapeHtml(nc.status)}</td>
      </tr>`
    )
    .join('');

  const caRows = report.openCorrectiveActions
    .map(
      (ca) => `<tr>
        <td>${escapeHtml(ca.facilityName)}</td>
        <td>${escapeHtml(ca.title)}</td>
        <td>${escapeHtml(ca.priorita)}</td>
        <td>${escapeHtml(ca.responsabile)}</td>
        <td>${escapeHtml(ca.dueDateIso || ca.scadenzaOriginale)}</td>
        <td>${escapeHtml(ca.status)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Report Riepilogativo Cliente — ${escapeHtml(report.client.ragioneSociale)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 28px; line-height: 1.45; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    h2 { font-size: 15px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #0f172a; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0 20px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .kpi .label { font-size: 11px; color: #475569; text-transform: uppercase; }
    .kpi .val { font-size: 20px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #1e293b; color: #ffffff; }
    .disclaimer { margin-top: 24px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fcd34d; border-radius: 6px; font-size: 11px; color: #78350f; }
  </style>
</head>
<body>
  <h1>Report Riepilogativo Cliente: ${escapeHtml(report.client.ragioneSociale)}</h1>
  <div class="meta">
    CF/P.IVA: ${escapeHtml(report.client.cfPiva || '—')} · Referente: ${escapeHtml(report.client.referente || '—')} · PEC/Email: ${escapeHtml(report.client.emailPec || '—')} · Generato il: ${escapeHtml(report.generatedAt.slice(0, 10))}
  </div>
  <div class="kpis">
    <div class="kpi"><div class="label">Strutture / Impianti</div><div class="val">${report.kpis.totalFacilities}</div></div>
    <div class="kpi"><div class="label">Sopralluoghi</div><div class="val">${report.kpis.totalSurveys}</div></div>
    <div class="kpi"><div class="label">Criticità aperte (gravità alta)</div><div class="val">${report.kpis.openNcCount} (${report.kpis.criticalNcCount})</div></div>
    <div class="kpi"><div class="label">Azioni Aperte (Scadute)</div><div class="val">${report.kpis.openActionsCount} (${report.kpis.overdueActionsCount})</div></div>
  </div>
  <h2>1. Strutture e Impianti del Cliente</h2>
  <table>
    <thead><tr><th>Struttura</th><th>Classe All. VIII</th><th>GIDI</th><th>Ultimo Sopralluogo</th><th>Livello ISTISAN</th><th>Criticità aperte</th><th>Azioni Aperte</th></tr></thead>
    <tbody>${facilitiesRows || '<tr><td colspan="7">Nessuna struttura registrata.</td></tr>'}</tbody>
  </table>
  <h2>2. Criticità aperte / in gestione, per rilievo</h2>
  <table>
    <thead><tr><th>Data</th><th>Struttura</th><th>Severità</th><th>Descrizione</th><th>Stato</th></tr></thead>
    <tbody>${ncRows || '<tr><td colspan="5">Nessuna criticità aperta.</td></tr>'}</tbody>
  </table>
  <h2>3. Azioni Correttive Aperte</h2>
  <table>
    <thead><tr><th>Struttura</th><th>Azione</th><th>Priorità</th><th>Responsabile</th><th>Scadenza</th><th>Stato</th></tr></thead>
    <tbody>${caRows || '<tr><td colspan="6">Nessuna azione correttiva aperta.</td></tr>'}</tbody>
  </table>
  <div class="disclaimer">
    <strong>Avvertenza tecnica:</strong> il presente riepilogo gestionale aggrega i dati già raccolti nei sopralluoghi VRACU e nei registri impianto. Non costituisce certificazione automatica di sicurezza dell'impianto e non sostituisce la valutazione tecnico-professionale del redattore DVR e del GIDI ai sensi del D.Lgs. 18/2023 e delle Linee Guida 2015.
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

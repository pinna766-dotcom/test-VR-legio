import { labReportsText, resultsInReports } from './vracu.lab-reports';
import { samplingHistoryLabel } from './vracu.sampling-history';
import ExcelJS from 'exceljs';
import {
  ColdWaterSystem,
  HotWaterSystem,
  IstisanRiskAssessment,
  RiskEvaluation,
  VracuChecklistData
} from './vracu.types';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import {
  calculateIstisanRisk,
  calculateLeadAssessment,
  calculatePlantRisk,
  evaluateAnalyticalResultsForSurvey,
  evaluateSampleConformity,
  evaluateStructurePriorityClassification,
  evaluateTmvMaintenance,
  formatLeadPipeLabel,
  getDefaultLegionellaLimit,
  isUnverifiedState
  ,evaluateCrossConsistencyChecks, evaluateSection11MatrixRow
} from './vracu.logic';
import { formatFourStateLabel } from './vracu.labels';
import { rowOutOfAlert } from './vracu.readings';

export interface ExcelExportOptions {
  /**
   * Se true, genera un modello vuoto pulito pronto per la compilazione sul campo o per la stampa,
   * con caselle [ ], righe libere e formule Excel preimpostate.
   * Se false, popola il foglio con tutti i dati correnti del sopralluogo effettuato.
   */
  asTemplate?: boolean;

  /**
   * Formato file: 'xlsx' (Microsoft Excel 2007+, LibreOffice Calc)
   * o 'ods' (OpenDocument Spreadsheet).
   */
  format?: 'xlsx' | 'ods';

  /**
   * Struttura del foglio:
   * 'multi_sheet': 6 schede tematiche (Dati & Sintesi, Fattori FR, Rilievi Sez 7, Misure Sez 8, Stato Corretto Sez 9, Note & Matrice)
   * 'single_sheet': Un unico foglio continuo sequenziale identico alla check list a video e cartacea
   * 'both': Include sia le schede tematiche che il foglio continuo
   */
  layout?: 'multi_sheet' | 'single_sheet' | 'both';
}

// -----------------------------------------------------------------------------------------
// COLOR PALETTE COERENTE AL 100% CON L'APPLICAZIONE VRACU
// -----------------------------------------------------------------------------------------
const PALETTE = {
  headerBg: 'FF0F172A',         // Slate 900 (Titolo principale)
  headerSubBg: 'FF1E293B',      // Slate 800 (Sottotitolo e riferimenti)
  sectionBg: 'FF065F46',        // Emerald 800 (Intestazioni di Sezione)
  sectionSubBg: 'FF0F766E',     // Teal 700 (Sotto-sezioni)
  plantHeaderBg: 'FF1E293B',    // Slate 800 (Intestazione Impianti)
  tableHeaderBg: 'FF334155',    // Slate 700 (Colonne tabelle)
  tableHeaderGreen: 'FF047857', // Emerald 700 (Tabelle Sezione 6 e 9)
  zebraEven: 'FFF8FAFC',        // Slate 50 (Righe pari)
  zebraOdd: 'FFFFFFFF',         // Bianco (Righe dispari)
  borderColor: 'FFCBD5E1',      // Slate 300 (Bordi celle)
  borderDark: 'FF94A3B8',       // Slate 400 (Bordi marcati)
  textDark: 'FF0F172A',         // Slate 900
  textMuted: 'FF475569',        // Slate 600
  textWhite: 'FFFFFFFF',        // Bianco

  // Livelli di Rischio Sezione 6 e ISTISAN
  riskGreenBg: 'FFDCFCE7',      // Emerald 100
  riskGreenText: 'FF166534',    // Emerald 800
  riskYellowBg: 'FFFEF9C3',     // Amber 100
  riskYellowText: 'FF854D0E',   // Amber 800
  riskRedBg: 'FFFEE2E2',        // Red 100
  riskRedText: 'FF991B1B',      // Red 800

  // Badge Risposte (SI / NO / N.A.)
  badgeSiBg: 'FFDCFCE7',
  badgeSiText: 'FF15803D',
  badgeNoBg: 'FFFEE2E2',
  badgeNoText: 'FFB91C1C',
  badgeNaBg: 'FFF1F5F9',
  badgeNaText: 'FF64748B',

  // Box Avviso (ASSENZA di...)
  warnBg: 'FFFEF3C7',           // Amber 100
  warnText: 'FF92400E',         // Amber 800
  warnBorder: 'FFF59E0B'        // Amber 500
};

// -----------------------------------------------------------------------------------------
// STYLING HELPERS
// -----------------------------------------------------------------------------------------
function thinBorder(color = PALETTE.borderColor): Partial<ExcelJS.Borders> {
  return {
    top: { style: 'thin', color: { argb: color } },
    bottom: { style: 'thin', color: { argb: color } },
    left: { style: 'thin', color: { argb: color } },
    right: { style: 'thin', color: { argb: color } }
  };
}

function mediumBorder(color = PALETTE.borderDark): Partial<ExcelJS.Borders> {
  return {
    top: { style: 'medium', color: { argb: color } },
    bottom: { style: 'medium', color: { argb: color } },
    left: { style: 'medium', color: { argb: color } },
    right: { style: 'medium', color: { argb: color } }
  };
}

function styleCell(
  cell: ExcelJS.Cell,
  options: {
    bg?: string;
    fg?: string;
    fontSize?: number;
    bold?: boolean;
    italic?: boolean;
    align?: 'left' | 'center' | 'right';
    vertical?: 'top' | 'middle' | 'bottom';
    wrapText?: boolean;
    border?: Partial<ExcelJS.Borders>;
  }
) {
  if (options.bg) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options.bg }
    };
  }
  cell.font = {
    name: 'Calibri',
    size: options.fontSize ?? 10,
    bold: options.bold ?? false,
    italic: options.italic ?? false,
    color: { argb: options.fg ?? PALETTE.textDark }
  };
  cell.alignment = {
    horizontal: options.align ?? 'left',
    vertical: options.vertical ?? 'middle',
    wrapText: options.wrapText ?? false
  };
  if (options.border) {
    cell.border = options.border;
  }
}

function applyBadgeStyle(cell: ExcelJS.Cell, val: string) {
  const normalized = (val || '').trim().toUpperCase();
  if (normalized === 'SI' || normalized === 'SÌ') {
    styleCell(cell, {
      bg: PALETTE.badgeSiBg,
      fg: PALETTE.badgeSiText,
      bold: true,
      align: 'center',
      border: thinBorder()
    });
  } else if (normalized === 'NO') {
    styleCell(cell, {
      bg: PALETTE.badgeNoBg,
      fg: PALETTE.badgeNoText,
      bold: true,
      align: 'center',
      border: thinBorder()
    });
  } else if (normalized === 'NA' || normalized === 'N.A.') {
    styleCell(cell, {
      bg: PALETTE.warnBg,
      fg: PALETTE.warnText,
      bold: true,
      align: 'center',
      border: thinBorder()
    });
  } else if (normalized.includes('NON VERIF') || normalized === 'NON_VERIFICATO') {
    styleCell(cell, {
      bg: PALETTE.badgeNaBg,
      fg: PALETTE.badgeNaText,
      bold: false,
      align: 'center',
      border: thinBorder()
    });
  } else {
    styleCell(cell, {
      align: 'center',
      border: thinBorder()
    });
  }
}

function applyRiskLevelStyle(cell: ExcelJS.Cell, levelText: string) {
  const text = (levelText || '').toLowerCase();
  if (text.includes('incompleto') || text.includes('incompleta') || text.includes('non verificato') || text.includes('non applicabile') || text.includes('non presente') || text === '—') {
    styleCell(cell, {
      bg: PALETTE.badgeNaBg,
      fg: PALETTE.badgeNaText,
      align: 'center',
      wrapText: true,
      border: thinBorder()
    });
  } else if (text.includes('verde') || text.includes('1/3') || text.includes('1 / 3') || text.includes('basso')) {
    styleCell(cell, {
      bg: PALETTE.riskGreenBg,
      fg: PALETTE.riskGreenText,
      bold: true,
      align: 'center',
      wrapText: true,
      border: thinBorder(PALETTE.riskGreenText)
    });
  } else if (text.includes('giallo') || text.includes('2/3') || text.includes('2 / 3') || text.includes('medio')) {
    styleCell(cell, {
      bg: PALETTE.riskYellowBg,
      fg: PALETTE.riskYellowText,
      bold: true,
      align: 'center',
      wrapText: true,
      border: thinBorder(PALETTE.riskYellowText)
    });
  } else if (text.includes('rosso') || text.includes('3/3') || text.includes('3 / 3') || text.includes('alto') || text.includes('elevato') || text.includes('critico')) {
    styleCell(cell, {
      bg: PALETTE.riskRedBg,
      fg: PALETTE.riskRedText,
      bold: true,
      align: 'center',
      wrapText: true,
      border: thinBorder(PALETTE.riskRedText)
    });
  } else {
    styleCell(cell, {
      bg: PALETTE.badgeNaBg,
      fg: PALETTE.badgeNaText,
      align: 'center',
      wrapText: true,
      border: thinBorder()
    });
  }
}

function addAppHeaderBanner(ws: ExcelJS.Worksheet, maxCols = 6): number {
  // Riga 1: Titolo Top App Bar
  const r1 = ws.addRow(['CHECK LIST DI SOPRALLUOGO — VRACU']);
  r1.height = 32;
  ws.mergeCells(1, 1, 1, maxCols);
  styleCell(r1.getCell(1), {
    bg: PALETTE.headerBg,
    fg: PALETTE.textWhite,
    fontSize: 14,
    bold: true,
    align: 'center'
  });

  // Riga 2: Sottotitolo
  const r2 = ws.addRow(['Raccolta dati per la Valutazione del Rischio per le Acque destinate al Consumo Umano e del rischio legionellosi']);
  r2.height = 22;
  ws.mergeCells(2, 1, 2, maxCols);
  styleCell(r2.getCell(1), {
    bg: PALETTE.headerSubBg,
    fg: 'FFCBD5E1',
    fontSize: 10,
    bold: false,
    align: 'center'
  });

  // Riga 3: Riferimenti normativi e modello
  const r3 = ws.addRow(['Valutazione del Rischio Acque e Legionellosi · D.Lgs. 18/2023 · D.Lgs. 19 giugno 2025 n. 102 · All. 12 LG 7 maggio 2015 · Rapporti ISTISAN 22/32']);
  r3.height = 20;
  ws.mergeCells(3, 1, 3, maxCols);
  styleCell(r3.getCell(1), {
    bg: 'FF334155',
    fg: 'FF94A3B8',
    fontSize: 9,
    italic: true,
    align: 'center'
  });

  ws.addRow([]); // riga vuota distanziatore
  return 5;
}

function addSectionTitle(ws: ExcelJS.Worksheet, title: string, maxCols = 6, bg = PALETTE.sectionBg): ExcelJS.Row {
  const row = ws.addRow([title]);
  row.height = 26;
  const rowNum = row.number;
  ws.mergeCells(rowNum, 1, rowNum, maxCols);
  styleCell(row.getCell(1), {
    bg,
    fg: PALETTE.textWhite,
    fontSize: 11,
    bold: true,
    align: 'left',
    border: mediumBorder(PALETTE.borderDark)
  });
  return row;
}

function addSubSectionTitle(ws: ExcelJS.Worksheet, title: string, maxCols = 6): ExcelJS.Row {
  const row = ws.addRow([title]);
  row.height = 22;
  const rowNum = row.number;
  ws.mergeCells(rowNum, 1, rowNum, maxCols);
  styleCell(row.getCell(1), {
    bg: PALETTE.sectionSubBg,
    fg: PALETTE.textWhite,
    fontSize: 10,
    bold: true,
    align: 'left'
  });
  return row;
}

function addWarningCallout(ws: ExcelJS.Worksheet, text: string, maxCols = 6): void {
  const row = ws.addRow([text]);
  row.height = 24;
  const rowNum = row.number;
  ws.mergeCells(rowNum, 1, rowNum, maxCols);
  styleCell(row.getCell(1), {
    bg: PALETTE.warnBg,
    fg: PALETTE.warnText,
    fontSize: 9.5,
    italic: true,
    bold: true,
    align: 'left',
    border: thinBorder(PALETTE.warnBorder)
  });
}

function addTableHeader(ws: ExcelJS.Worksheet, headers: string[], bg = PALETTE.tableHeaderBg): ExcelJS.Row {
  const row = ws.addRow(headers);
  row.height = 24;
  row.eachCell({ includeEmpty: true }, (cell) => {
    styleCell(cell, {
      bg,
      fg: PALETTE.textWhite,
      fontSize: 9.5,
      bold: true,
      align: 'center',
      wrapText: true,
      border: thinBorder('FF64748B')
    });
  });
  return row;
}

function formatMaterials(m: ColdWaterSystem['materialeCondutture'] | HotWaterSystem['materialeCondutture']): string {
  const list: string[] = [];
  if (m.acciaioZincato) list.push('Acciaio zincato');
  if (m.rame) list.push('Rame');
  if (m.multistrato) list.push('Multistrato');
  if (m.pePpr) list.push('PE / PP-R');
  if (m.altro) {
    list.push(m.altroSpecificare ? `Altro: ${m.altroSpecificare}` : 'Altro');
  }
  return list.length ? list.join(' · ') : 'Non specificato';
}

function formatSerbatoiRaccolta(cw: ColdWaterSystem, naMotivi?: Record<string, string>): string {
  if (isUnverifiedState(cw.serbatoiRaccolta)) return 'Non verificato';
  if (cw.serbatoiRaccolta === 'NO') return 'No (assenti)';
  if (cw.serbatoiRaccolta === 'NA') return formatFourStateLabel('NA', naMotivi?.['cw_serbatoiRaccolta']);
  if (cw.serbatoiRaccolta === 'SI_MURATURA') return 'Sì: in muratura';
  if (cw.serbatoiRaccolta === 'SI_PREFABBRICATI') return 'Sì: prefabbricati';
  if (cw.serbatoiRaccolta === 'SI_CEMENTO') return 'Sì: in cemento armato';
  if (cw.serbatoiRaccolta === 'SI_ALTRO') {
    return cw.serbatoiRaccoltaAltroSpecificare ? `Sì: Altro (${cw.serbatoiRaccoltaAltroSpecificare})` : 'Sì: Altro';
  }
  return cw.serbatoiRaccolta || 'Non verificato';
}

// -----------------------------------------------------------------------------------------
// EXPORT ENTRY POINT
// -----------------------------------------------------------------------------------------
export async function generateVracuExcel(data: VracuChecklistData, options: ExcelExportOptions = {}): Promise<{ blob: Blob; filename: string }> {
  const isTemplate = !!options.asTemplate;
  const layout = options.layout || 'multi_sheet';

  const wb = new ExcelJS.Workbook();
  wb.creator = 'VRACU System Engine';
  wb.lastModifiedBy = data.general.tecnico || 'Tecnico Valutatore';
  wb.created = new Date();
  wb.modified = new Date();

  // Calcolo rischi per la popolazione dei dati
  const riskAf = calculatePlantRisk('FR_AF', data.frAnswers, true);
  const riskAc = calculatePlantRisk('FR_AC', data.frAnswers, true);
  const riskTc = calculatePlantRisk('FR_TC', data.frAnswers, data.coolingTowers.presente || 'NON_VERIFICATO');
  const riskIa = calculatePlantRisk('FR_IA', data.frAnswers, data.aeraulic.presente || 'NON_VERIFICATO');
  const p = data.otherPlantsPresence;
  const otherVals = [p.riuniti, p.piscine, p.vasche, p.irrigazione, p.fontane];
  const otherPresence = otherVals.some((v) => v === 'presente')
    ? 'presente'
    : otherVals.some((v) => isUnverifiedState(v))
      ? 'non_verificato'
      : otherVals.every((v) => v === 'na')
        ? 'na'
        : 'assente';
  const riskAltri = calculatePlantRisk('FR_ALTRI', data.frAnswers, otherPresence);
  const istisan = calculateIstisanRisk(data);

  // 1. Multi-Sheet
  if (layout === 'multi_sheet' || layout === 'both') {
    buildSheet1DatiSintesi(wb, data, isTemplate, riskAf, riskAc, riskTc, riskIa, riskAltri, istisan);
    buildSheet2FattoriRischio(wb, data, isTemplate);
    buildSheet3RilieviSez7(wb, data, isTemplate);
    buildSheet4MisureCampo(wb, data, isTemplate);
    buildSheet5StatoCorretto(wb, data, isTemplate);
    buildSheet6NoteMatrice(wb, data, isTemplate);
  }

  // 2. Single Continuous Sheet
  if (layout === 'single_sheet' || layout === 'both') {
    buildSingleContinuousSheet(wb, data, isTemplate, riskAf, riskAc, riskTc, riskIa, riskAltri, istisan);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

  const safeName = isTemplate
    ? 'MODELLO_VUOTO'
    : (data.general.denominazione ? data.general.denominazione.replace(/[^a-zA-Z0-9]/g, '_') : 'SOPRALLUOGO');
  const safeDate = isTemplate ? 'TEMPLATE' : (data.general.dataSopralluogo || '2026');
  const filename = `VRACU_${safeName}_${safeDate}.xlsx`;

  return { blob, filename };
}

export async function downloadVracuExcel(data: VracuChecklistData, options: ExcelExportOptions = {}): Promise<string> {
  const { blob, filename } = await generateVracuExcel(data, options);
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

// -----------------------------------------------------------------------------------------
// SHEET BUILDERS (EXCELJS CON STYLING APPLICATO)
// -----------------------------------------------------------------------------------------

function buildSheet1DatiSintesi(
  wb: ExcelJS.Workbook,
  data: VracuChecklistData,
  isTemplate: boolean,
  riskAf: RiskEvaluation,
  riskAc: RiskEvaluation,
  riskTc: RiskEvaluation,
  riskIa: RiskEvaluation,
  riskAltri: RiskEvaluation,
  istisan: IstisanRiskAssessment
): void {
  const ws = wb.addWorksheet('1_Dati_e_Sintesi', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 32 }, // Col 1: Label 1
    { width: 34 }, // Col 2: Valore 1
    { width: 30 }, // Col 3: Label 2
    { width: 34 }, // Col 4: Valore 2
    { width: 20 }, // Col 5: Extra
    { width: 22 }  // Col 6: Extra
  ];

  addAppHeaderBanner(ws, 6);

  // SEZIONE 1
  addSectionTitle(ws, 'SEZIONE 1 · DATI GENERALI, COMMITTENTE E SOPRALLUOGO', 6);
  const g = data.general;

  const gidiText = g.gidi?.denominazioneReferente
    ? `${g.gidi.denominazioneReferente} (${g.gidi.ruoloNominaAltro || g.gidi.ruoloNomina || 'GIDI'}) · Tel/PEC: ${g.gidi.recapito || '—'} / ${g.gidi.emailPec || '—'}`
    : 'Non nominato / In fase di identificazione';

  const s1Rows = [
    ['Denominazione struttura:', isTemplate ? '________________________' : g.denominazione, 'Data del sopralluogo:', isTemplate ? '____ / ____ / ________' : g.dataSopralluogo],
    ['Indirizzo completo:', isTemplate ? '________________________' : g.indirizzoCompleto, 'Orario (inizio - fine):', isTemplate ? 'Dalle: ____ : ____   Alle: ____ : ____' : `${g.oraInizio || '—'} - ${g.oraFine || '—'}`],
    ['Committente (ragione sociale):', isTemplate ? '________________________' : g.committente, 'Tecnico incaricato:', isTemplate ? '________________________' : g.tecnico],
    ['Referente in sito e recapito:', isTemplate ? '________________________' : g.referente, 'Temperatura esterna (°C):', isTemplate ? '________ °C' : `${g.condizioni.temperaturaEsterna || '—'} °C`],
    ['Gestore Distr. Idrica (GIDI):', isTemplate ? 'Nome: ________________________' : gidiText, 'Atto di nomina / CF-PIVA:', isTemplate ? 'Atto: ________ · CF: ________' : (g.gidi?.attoNomina ? `${g.gidi.attoNomina} · CF/P.IVA: ${g.gidi.cfPiva || '—'}` : (g.gidi?.cfPiva || '—'))],
    [
      'Condizioni del sopralluogo:',
      isTemplate ? '[ ] Esercizio  [ ] Fermo  [ ] Occupata  [ ] Chiusa' : [g.condizioni.impiantoEsercizio ? '[X] Esercizio' : '[ ] Esercizio', g.condizioni.impiantoFermo ? '[X] Fermo' : '[ ] Fermo', g.condizioni.strutturaOccupata ? '[X] Occupata' : '[ ] Occupata', g.condizioni.strutturaChiusa ? '[X] Chiusa' : '[ ] Chiusa'].join('  '),
      'Documentazione fotografica:',
      isTemplate ? '[ ] SI   [ ] NO   [ ] N.A. (N. scatti: ____)' : (g.fotoEseguita === 'SI' ? `Sì (${g.fotoScatti || '0'} scatti)` : formatFourStateLabel(g.fotoEseguita, data.naMotivi?.['fotoEseguita']))
    ],
    [
      'Circuito oggetto valutazione:',
      isTemplate ? '[ ] Acquedotto  [ ] Pozzo  [ ] Misto' : `${g.circuitoValutazione} ${g.circuitoSpecificare ? `(${g.circuitoSpecificare})` : ''}`,
      'Altri circuiti nel complesso:',
      isTemplate ? '________________________' : (g.altriCircuiti || 'Nessuno')
    ]
  ];

  for (const r of s1Rows) {
    const row = ws.addRow(r);
    row.height = 20;
    styleCell(row.getCell(1), { bold: true, fg: PALETTE.textDark, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(3), { bold: true, fg: PALETTE.textDark, border: thinBorder() });
    styleCell(row.getCell(4), { border: thinBorder() });
  }

  ws.addRow([]);

  // SEZIONE 2
  addSectionTitle(ws, 'SEZIONE 2 · IDENTIFICAZIONE DELLA STRUTTURA (D.Lgs. 18/2023 - 102/2025 · § 4.4 VRACU)', 6);
  const s = data.structure;

  const na = data.naMotivi || {};
  const remfaStatus = `DM 174: ${formatFourStateLabel(s.remfa?.conformitaDm174, na['conformitaDm174'])} · Archivio 5 anni: ${formatFourStateLabel(s.remfa?.archiviazione5Anni, na['archiviazione5Anni'])}`;
  const priorityInfo = evaluateStructurePriorityClassification(data);
  const excelClassLabel = isTemplate
    ? '[ ] A  [ ] B  [ ] C  [ ] D  [ ] Non prioritario (stato interno)'
    : `${priorityInfo.classeLabel}${priorityInfo.confermataDaTecnico ? ' (Verificata)' : ' (Da confermare)'}`;
  const excelObblighiLabel = isTemplate
    ? 'PSA (A) / Autocontrollo (B-C) / Verifica igienico-sanitaria (D; autocontrollo racc.) · GIDI (A-D)'
    : `Obblighi: ${priorityInfo.obblighiApplicabili.join('; ') || 'Verifica ordinaria'}${priorityInfo.raccomandazioni.length > 0 ? ' | Raccomandazioni: ' + priorityInfo.raccomandazioni.join('; ') : ''}`;

  const analyticalPreview = evaluateAnalyticalResultsForSurvey(data);
  const s2Rows = [
    ['Tipologia struttura:', isTemplate ? '[ ] Collettivo  [ ] Sanitaria  [ ] Recettivo  [ ] Termale' : priorityInfo.tipologiaStrutturaLabel, 'Regola tabella LG 2015:', isTemplate ? 'Tab. 6 idrici | Tab. 7 torri | Tab. 8 vasche | Tab. 11 sanitarie | < LoD critici' : analyticalPreview.valutazionePrincipale.tabellaTitolo],
    ['Classe Priorità Edificio (All. VIII):', excelClassLabel, 'Obblighi, raccomandazioni & rif. normativo:', excelObblighiLabel],
    ['Motivazione & Condizioni All. VIII:', isTemplate ? '________________________' : `${priorityInfo.motivazioneRegistrata || '—'}${priorityInfo.condizioniParticolari.length > 0 ? ' · Condizioni: ' + priorityInfo.condizioniParticolari.join(' ') : ''}`, 'Riferimento normativo:', priorityInfo.riferimentoNormativo],
    ['Tabella Riferimento & Soglie:', isTemplate ? 'Tab. 6 / 7 / 8 / 11 / Escl. < LoD' : (s.tabellaRiferimento || 'Determinata da impianto'), 'ReMaF & Conformità Materiali:', isTemplate ? '[ ] DM 174/2004  [ ] PT4/PT5  [ ] 5 anni' : remfaStatus],
    ['Locali sanitari in immobile non sanitario:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : (s.localiSanitariInImmobile === 'SI' ? `Sì (${s.localiSanitariQuali || '—'})` : formatFourStateLabel(s.localiSanitariInImmobile, na['localiSanitariInImmobile'])), 'Confine fisico rete:', isTemplate ? '________________________' : (s.confineFisicoRete || '—')],
    ['Periodo di esercizio:', isTemplate ? '[ ] Annuale   [ ] Stagionale   [ ] N.A.' : (s.periodoEsercizio === 'stagionale' ? `Stagionale (${s.stagionaleDa || '—'} - ${s.stagionaleA || '—'})` : s.periodoEsercizio === 'annuale' ? 'Annuale' : formatFourStateLabel(s.periodoEsercizio, na['periodoEsercizio'])), 'Valutazione rischio già effettuata:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : (s.valutazioneEffettuata === 'SI' ? `Sì (${s.dataUltimoDVRL || 'data n.d.'})` : formatFourStateLabel(s.valutazioneEffettuata, na['valutazioneEffettuata']))],
    ['Piano gestione rischio implementato:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(s.pianoGestione, na['pianoGestione']), 'Campionamenti Legionella eseguiti:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : samplingHistoryLabel(data, na['campionamentiEffettuati'])],
    ['Registro igiene e manutenzione presente:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(s.registroIgiene, na['registroIgiene']), 'Locali prioritari (D.Lgs. 18/2023):', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : (s.localiPrioritari === 'SI' ? `Sì (${s.localiPrioritariQuali || '—'})` : formatFourStateLabel(s.localiPrioritari, na['localiPrioritari']))],
    ['Presenza utenza fragile / a rischio:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : (s.utenzaFragile === 'SI' ? `Sì (${s.utenzaFragileQuale || '—'})` : formatFourStateLabel(s.utenzaFragile, na['utenzaFragile'])), 'Sistema di disinfezione potabile:', isTemplate ? '[ ] SI (Dosaggio: [ ] Auto [ ] Man)   [ ] NO   [ ] N.A.' : (s.sistemaDisinfezione === 'SI' ? `Sì (${s.dosaggioDisinfezione === 'automatico' ? 'Automatico' : s.dosaggioDisinfezione === 'manuale' ? 'Manuale' : formatFourStateLabel(s.dosaggioDisinfezione, na['dosaggioDisinfezione'])})` : formatFourStateLabel(s.sistemaDisinfezione, na['sistemaDisinfezione']))]
  ];

  for (const r of s2Rows) {
    const row = ws.addRow(r);
    row.height = 20;
    styleCell(row.getCell(1), { bold: true, fg: PALETTE.textDark, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(3), { bold: true, fg: PALETTE.textDark, border: thinBorder() });
    styleCell(row.getCell(4), { border: thinBorder() });
  }

  ws.addRow([]);

  // SEZIONE 3
  addSectionTitle(ws, 'SEZIONE 3 · DATI IDENTIFICATIVI DEGLI IMPIANTI (rif. § 4.5 – 4.7 e cap. 5 VRACU)', 6);
  const cw = data.coldWater;
  const hw = data.hotWater;
  const ct = data.coolingTowers;
  const aer = data.aeraulic;

  addSubSectionTitle(ws, '3.1 · Impianto di Acqua Fredda Sanitaria (AFS)', 6);
  const s31Rows = [
    ['Fonte approvvigionamento AFS:', isTemplate ? '[ ] Rete municipale  [ ] Pozzo  [ ] Mista' : (cw.fonte || 'Non verificato'), 'Materiale condutture AFS:', isTemplate ? '[ ] Acciaio  [ ] Rame  [ ] Multistrato  [ ] PE' : formatMaterials(cw.materialeCondutture)],
    ['Epoca costruzione edificio:', isTemplate ? '[ ] Ante-1970  [ ] 1970-1999  [ ] Post-2000' : (cw.epocaCostruzioneEdificio ? `${cw.epocaCostruzioneEdificio} (${cw.descrizionePiombo || '—'})` : 'Non verificata'), 'Verifica tubazioni in Piombo (Pb):', isTemplate ? '[ ] Esclusa  [ ] Accertata  [ ] Sospetta  [ ] N.A.' : formatLeadPipeLabel(cw.presenzaTubazioniPiombo, na['cw_piombo'])],
    ['Serbatoi di raccolta AFS:', isTemplate ? '[ ] NO   [ ] SI muratura   [ ] SI prefabbricati   [ ] N.A.' : formatSerbatoiRaccolta(cw, na), 'Isolamento serbatoi prefabbricati:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(cw.prefabbricatiIsolati, na['cw_prefabbricatiIsolati'])],
    ['Numero e capacità serbatoi AFS:', isTemplate ? 'N. ____ · Tot: ________ L' : `N: ${cw.numeroSerbatoi || '—'} · Tot: ${cw.capacitaTotale || '—'} L`, 'Svuotamento/pulizia annuale:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(cw.puliziaAnnuale, na['cw_puliziaAnnuale'])]
  ];
  for (const r of s31Rows) {
    const row = ws.addRow(r);
    row.height = 20;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(3), { bold: true, border: thinBorder() });
    styleCell(row.getCell(4), { border: thinBorder() });
  }

  addSubSectionTitle(ws, '3.2 · Impianto di Acqua Calda Sanitaria (ACS)', 6);
  const s32Rows = [
    ['Fonte approvvigionamento ACS:', isTemplate ? '[ ] Rete municipale  [ ] Pozzo  [ ] Mista' : (hw.fonte || 'Non verificato'), 'Materiale condutture ACS:', isTemplate ? '[ ] Acciaio  [ ] Rame  [ ] Multistrato  [ ] PE' : formatMaterials(hw.materialeCondutture)],
    ['Condutture in Piombo ACS:', isTemplate ? '[ ] Esclusa  [ ] Accertata  [ ] Sospetta  [ ] N.A.' : formatLeadPipeLabel(hw.presenzaTubazioniPiombo, na['hw_piombo']), 'Terminali privi di ACS:', isTemplate ? '[ ] Nessuno   [ ] Presenti   [ ] N.A.' : formatFourStateLabel(hw.terminaliPriviACS, na['hw_terminaliPriviACS'])],
    ['Modalità di produzione ACS:', isTemplate ? '[ ] Scambiatore  [ ] Accumulo  [ ] Boiler  [ ] PdC  [ ] Istantanea' : (hw.modalitaProduzione === 'NA' ? formatFourStateLabel('NA', na['hw_modalitaProduzione']) : (hw.modalitaProduzione || 'Non verificato')), 'Bollitori / Accumuli ACS:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(hw.bollitoriAccumuloPresenti, na['hw_bollitoriAccumuloPresenti'])],
    ['Portata e Capacità Boiler:', isTemplate ? 'Portata: ____ l/min · Capacità: ____ L' : `Portata: ${hw.portataBollitori || '—'} l/min · Capacità: ${hw.capacitaTotale || '—'} L`, 'Disinfezione semestrale accumuli:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(hw.disinfezioneSemestraleBollitori, na['hw_disinfezioneSemestraleBollitori'])],
    ['Rete di ricircolo ACS:', isTemplate ? '[ ] SI (in funzione: [ ] SI [ ] NO)   [ ] NO   [ ] N.A.' : (hw.reteRicircoloPresente === 'SI' ? `Sì (In funzione: ${formatFourStateLabel(hw.ricircoloInFunzione, na['hw_ricircoloInFunzione'])})` : formatFourStateLabel(hw.reteRicircoloPresente, na['hw_reteRicircoloPresente'])), '', '']
  ];
  for (const r of s32Rows) {
    const row = ws.addRow(r);
    row.height = 20;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(3), { bold: true, border: thinBorder() });
    styleCell(row.getCell(4), { border: thinBorder() });
  }

  addSubSectionTitle(ws, '3.3 · Torri Evaporative e Impianti Aeraulici (UTA)', 6);
  const s33Rows = [
    ['Torri di raffreddamento:', isTemplate ? '[ ] SI (n. ____)   [ ] NO   [ ] N.A.' : (ct.presente === 'SI' ? `Sì (n. ${ct.numeroTorri || '—'})` : formatFourStateLabel(ct.presente, na['ct_presente'])), 'Impianti aeraulici (UTA):', isTemplate ? '[ ] SI (n. UTA: ____)   [ ] NO   [ ] N.A.' : (aer.presente === 'SI' ? `Sì (n. UTA: ${aer.numeroUta || '—'})` : formatFourStateLabel(aer.presente, na['uta_presente']))],
    ['Catasto regionale torri:', isTemplate ? '[ ] SI   [ ] NO   [ ] N.A.' : formatFourStateLabel(ct.catastoRegionale, na['ct_catastoRegionale']), 'Umidificazione ad acqua liquida:', isTemplate ? '[ ] SI (funzione: [ ] SI [ ] NO)   [ ] NO   [ ] N.A.' : (aer.umidificazioneAcquaLiquida === 'SI' ? `Sì (${aer.statoUmidificazione || '—'})` : formatFourStateLabel(aer.umidificazioneAcquaLiquida, na['uta_umidificazioneAcquaLiquida']))]
  ];
  for (const r of s33Rows) {
    const row = ws.addRow(r);
    row.height = 20;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(3), { bold: true, border: thinBorder() });
    styleCell(row.getCell(4), { border: thinBorder() });
  }

  ws.addRow([]);

  // SEZIONE 6 - RIEPILOGO LIVELLI DI RISCHIO
  addSectionTitle(ws, 'SEZIONE 6 · RIEPILOGO ESITI E ATTRIBUZIONE LIVELLO DI RISCHIO (Allegato 12 LG 7 maggio 2015)', 6, PALETTE.tableHeaderGreen);
  addTableHeader(ws, ['Impianto Valutato', 'Totale Voci', 'Risposte SI', 'Criticità (NO)', 'Voci N.A.', 'Livello di Rischio Attribuito'], PALETTE.tableHeaderGreen);

  const formatExcelRiskStatus = (ev: RiskEvaluation): string => {
    if (ev.definitiveLevelImpossible) {
      const prov = ev.provisionalLevelLabel ? ` · Provvisorio: ${ev.provisionalLevelLabel}` : '';
      return `${ev.levelLabel} (${ev.completionPercentage}%, Non verif.: ${ev.nonVerificatoCount})${prov}`;
    }
    return `${ev.levelLabel} (${ev.completionPercentage}%)`;
  };

  const riskTableData = [
    { name: 'Acqua Fredda Sanitaria (FR.AF)', total: 6, si: riskAf.siCount, no: riskAf.noCount, na: riskAf.naCount, nonVerif: riskAf.nonVerificatoCount, label: formatExcelRiskStatus(riskAf), formula: '=COUNTIF(\'2_Fattori_Rischio_FR\'!D6:D11, "NO")' },
    { name: 'Acqua Calda Sanitaria (FR.AC)', total: 7, si: riskAc.siCount, no: riskAc.noCount, na: riskAc.naCount, nonVerif: riskAc.nonVerificatoCount, label: formatExcelRiskStatus(riskAc), formula: '=COUNTIF(\'2_Fattori_Rischio_FR\'!D13:D19, "NO")' },
    { name: 'Torri Evaporative (FR.TC)', total: 3, si: riskTc.siCount, no: riskTc.noCount, na: riskTc.naCount, nonVerif: riskTc.nonVerificatoCount, label: formatExcelRiskStatus(riskTc), formula: '=COUNTIF(\'2_Fattori_Rischio_FR\'!D21:D23, "NO")' },
    { name: 'Impianti Aeraulici (FR.IA)', total: 2, si: riskIa.siCount, no: riskIa.noCount, na: riskIa.naCount, nonVerif: riskIa.nonVerificatoCount, label: formatExcelRiskStatus(riskIa), formula: '=COUNTIF(\'2_Fattori_Rischio_FR\'!D25:D26, "NO")' },
    { name: 'Altri Impianti Idrici (FR.ALTRI)', total: 5, si: riskAltri.siCount, no: riskAltri.noCount, na: riskAltri.naCount, nonVerif: riskAltri.nonVerificatoCount, label: formatExcelRiskStatus(riskAltri), formula: '=COUNTIF(\'2_Fattori_Rischio_FR\'!D28:D32, "NO")' }
  ];

  for (const item of riskTableData) {
    const row = ws.addRow([
      item.name,
      item.total,
      isTemplate ? '' : item.si,
      isTemplate ? { formula: item.formula } : item.no,
      isTemplate ? '' : `${item.na} (Non verif.: ${item.nonVerif})`,
      isTemplate ? 'Fino a 1 NO: Verde 1/3 | 2-4 NO: Giallo 2/3 | >=5 NO: Rosso 3/3' : item.label
    ]);
    row.height = 28;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(3), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(4), { align: 'center', bold: true, fg: PALETTE.riskRedText, border: thinBorder() });
    styleCell(row.getCell(5), { align: 'center', border: thinBorder() });
    applyRiskLevelStyle(row.getCell(6), String(isTemplate ? '' : item.label));
  }

  ws.addRow([]);

  // RIQUADRO ISTISAN 22/32 & D.LGS. 18/2023
  addSectionTitle(ws, 'VALUTAZIONE GLOBALE DEL RISCHIO — RAPPORTI ISTISAN 22/32 & D.Lgs. 18/2023', 6, 'FF1E293B');
  const istisanRows = [
    [
      'Probabilità rappresentativa (P):',
      istisan.probabilitaEffettiva !== null ? `${istisan.probabilitaEffettiva} / 5` : 'Da attribuire',
      'Gravità rappresentativa (G):',
      istisan.gravitaEffettiva !== null ? `${istisan.gravitaEffettiva} / 5` : 'Da attribuire'
    ],
    [
      'Punteggio Matrice (P × G):',
      istisan.punteggioRischio !== null ? `${istisan.punteggioRischio} / 25` : 'Valutazione incompleta',
      'Esito Tabella 6 ISTISAN 22/32:',
      istisan.livelloLabel
    ],
    ['Nota di sintesi:', istisan.giudizioSintetico || istisan.livelloLabel, 'Indicazioni di gestione:', istisan.azioniPrescritte?.join('; ') || 'Completare valutazione']
  ];
  for (const r of istisanRows) {
    const row = ws.addRow(r);
    row.height = 22;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(3), { bold: true, border: thinBorder() });
    if (r[0] === 'Punteggio Matrice (P × G):') {
      applyRiskLevelStyle(row.getCell(4), istisan.livelloLabel);
    } else {
      styleCell(row.getCell(4), { border: thinBorder() });
    }
  }

  ws.addRow([]);
  const tmvEval = evaluateTmvMaintenance(data);
  addSectionTitle(ws, 'SEZIONE 8-TER · EVIDENZE CHECK-LIST TMV E MISCELATORI PER MATRICE DI RISCHIO', 6, PALETTE.sectionSubBg);
  const tmvRow = ws.addRow([
    'Livello Rischio TMV:',
    isTemplate ? '[ ] BASSO  [ ] MEDIO  [ ] ALTO' : tmvEval.rischioTmvLabel,
    'Evidenze TMV Nodo 5:',
    isTemplate ? 'Da compilare' : `${tmvEval.noCount} anomalie check-list · ${tmvEval.criticalDevices} dispositivi critici (da valutare manualmente su Nodo 5)`
  ]);
  tmvRow.height = 24;
  styleCell(tmvRow.getCell(1), { bold: true, border: thinBorder() });
  styleCell(tmvRow.getCell(2), { bold: true, border: thinBorder() });
  styleCell(tmvRow.getCell(3), { bold: true, border: thinBorder() });
  styleCell(tmvRow.getCell(4), { border: thinBorder(), wrapText: true });
}

function buildSheet2FattoriRischio(wb: ExcelJS.Workbook, data: VracuChecklistData, isTemplate: boolean): void {
  const ws = wb.addWorksheet('2_Fattori_Rischio_FR', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 14 }, // Codice FR
    { width: 55 }, // Descrizione fattore
    { width: 22 }, // Riferimento
    { width: 14 }, // Risposta
    { width: 12 }, // Punteggio
    { width: 45 }  // Note obbligatorie
  ];

  addAppHeaderBanner(ws, 6);
  addSectionTitle(ws, 'SEZIONE 5 · LISTA DI CONTROLLO FATTORI DI RISCHIO (Allegato 12 LG 7 maggio 2015)', 6);
  addWarningCallout(ws, 'Attenzione alla formulazione in negativo: diverse domande iniziano con "ASSENZA di...". «SI» = conforme (va tutto bene) · «NO» = presenza criticità (+1 punto). Motivare sempre «NO» e «N.A.».', 6);

  addTableHeader(ws, ['Codice FR', 'Fattore di Rischio (Allegato 12)', 'Riferimento', 'Risposta', 'Punti (+1)', 'Note Obbligatorie / Motivazione'], PALETTE.tableHeaderBg);

  const answers = data.frAnswers;
  let rowIdx = 0;

  for (const section of VRACU_SCHEMA.section5) {
    // Sotto-intestazione Impianto
    const plantRow = ws.addRow([section.title]);
    plantRow.height = 24;
    ws.mergeCells(plantRow.number, 1, plantRow.number, 6);
    styleCell(plantRow.getCell(1), {
      bg: PALETTE.sectionSubBg,
      fg: PALETTE.textWhite,
      fontSize: 10,
      bold: true,
      align: 'left'
    });

    for (const factor of section.factors) {
      rowIdx++;
      const ans = answers[factor.code];
      const rawRisposta = isTemplate ? '' : (ans?.risposta || '');
      const risposta = isTemplate ? '' : (isUnverifiedState(rawRisposta) ? 'Non verificato' : rawRisposta);
      const note = isTemplate ? '' : (ans?.note || '');
      const isNegativeQuestion = factor.negativeFormulation;

      const row = ws.addRow([
        factor.code,
        factor.label,
        'Allegato 12 LG 2015',
        isTemplate ? '[ ] SI  [ ] NO  [ ] NA' : risposta,
        isTemplate ? `=IF(D${ws.lastRow?.number}="NO", 1, 0)` : (risposta === 'NO' ? 1 : 0),
        note
      ]);
      row.height = isNegativeQuestion ? 28 : 24;

      const isEven = rowIdx % 2 === 0;
      const rowBg = isEven ? PALETTE.zebraEven : PALETTE.zebraOdd;

      // Col 1: Codice
      styleCell(row.getCell(1), {
        bg: rowBg,
        bold: true,
        align: 'center',
        fg: isNegativeQuestion ? PALETTE.warnText : PALETTE.textDark,
        border: thinBorder()
      });

      // Col 2: Label
      styleCell(row.getCell(2), {
        bg: isNegativeQuestion ? 'FFFFFBEB' : rowBg,
        fg: isNegativeQuestion ? 'FF78350F' : PALETTE.textDark,
        bold: isNegativeQuestion,
        wrapText: true,
        border: thinBorder()
      });

      // Col 3: Ref
      styleCell(row.getCell(3), {
        bg: rowBg,
        align: 'center',
        fg: PALETTE.textMuted,
        border: thinBorder()
      });

      // Col 4: Risposta con Badge
      if (!isTemplate) {
        applyBadgeStyle(row.getCell(4), risposta);
      } else {
        styleCell(row.getCell(4), { align: 'center', border: thinBorder() });
      }

      // Col 5: Punteggio
      styleCell(row.getCell(5), {
        bg: rowBg,
        align: 'center',
        bold: true,
        fg: risposta === 'NO' ? PALETTE.riskRedText : PALETTE.textMuted,
        border: thinBorder()
      });

      // Col 6: Note
      styleCell(row.getCell(6), {
        bg: rowBg,
        wrapText: true,
        border: thinBorder()
      });
    }
  }
}

function buildSheet3RilieviSez7(wb: ExcelJS.Workbook, data: VracuChecklistData, isTemplate: boolean): void {
  const ws = wb.addWorksheet('3_Rilievi_Sez7', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 10 }, // Cod.
    { width: 60 }, // Domanda
    { width: 16 }, // Metodo
    { width: 14 }, // Esito
    { width: 45 }  // Rilievo / Stato di fatto
  ];

  addAppHeaderBanner(ws, 5);
  addSectionTitle(ws, 'SEZIONE 7 · RILIEVI DI SOPRALLUOGO PER COMPONENTE (§ 8.1 VRACU)', 5);
  addWarningCallout(ws, 'Le voci di accessibilità comandano tutte le altre (A9, B2, B4, B9). Dove il metodo è "Misura", il valore numerico va annotato nella Sezione 8. "SI" = condizione conforme.', 5);

  addTableHeader(ws, ['Cod.', 'Domanda di Rilievo (SI = conforme)', 'Metodo', 'Esito Rilevato', 'Rilievo / Stato di Fatto in Sito'], PALETTE.tableHeaderBg);

  const groups = ['A', 'B', 'C', 'D', 'E', 'F'];
  const answers = data.sez7Answers;
  let rowIdx = 0;

  for (const letter of groups) {
    const items = VRACU_SCHEMA.section7.filter(i => i.sectionLetter === letter);
    if (!items.length) continue;

    const groupTitle = items[0]?.sectionTitle || `SEZIONE ${letter}`;
    const groupRow = ws.addRow([`SEZIONE ${letter} · ${groupTitle}`]);
    groupRow.height = 24;
    ws.mergeCells(groupRow.number, 1, groupRow.number, 5);
    styleCell(groupRow.getCell(1), {
      bg: PALETTE.sectionSubBg,
      fg: PALETTE.textWhite,
      fontSize: 10,
      bold: true,
      align: 'left'
    });

    for (const item of items) {
      rowIdx++;
      const ans = answers[item.cod];
      const rawRisposta = isTemplate ? '' : (ans?.risposta || '');
      const risposta = isTemplate ? '' : (isUnverifiedState(rawRisposta) ? 'Non verificato' : rawRisposta);
      const rilievo = isTemplate ? '' : (ans?.rilievoStatoDiFatto || '');

      const row = ws.addRow([
        item.cod,
        item.domanda,
        item.metodo,
        isTemplate ? '[ ] SI  [ ] NO  [ ] NA' : risposta,
        rilievo
      ]);
      row.height = 24;

      const isEven = rowIdx % 2 === 0;
      const rowBg = isEven ? PALETTE.zebraEven : PALETTE.zebraOdd;

      styleCell(row.getCell(1), { bg: rowBg, bold: true, align: 'center', border: thinBorder() });
      styleCell(row.getCell(2), { bg: rowBg, wrapText: true, border: thinBorder() });
      styleCell(row.getCell(3), { bg: rowBg, align: 'center', fg: PALETTE.textMuted, border: thinBorder() });

      if (!isTemplate) {
        applyBadgeStyle(row.getCell(4), risposta);
      } else {
        styleCell(row.getCell(4), { align: 'center', border: thinBorder() });
      }

      styleCell(row.getCell(5), { bg: rowBg, wrapText: true, border: thinBorder() });
    }
  }
}

function buildSheet4MisureCampo(wb: ExcelJS.Workbook, data: VracuChecklistData, isTemplate: boolean): void {
  const ws = wb.addWorksheet('4_Misure_Campo_Sez8', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 28 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 16 },
    { width: 20 },
    { width: 20 }
  ];

  addAppHeaderBanner(ws, 7);
  addSectionTitle(ws, 'SEZIONE 8 · MISURE DI CAMPO E RILIEVI STRUMENTALI (Capitoli 6 e 8 VRACU)', 7);

  // 8.1 Temperature
  addSubSectionTitle(ws, '8.1 · Temperature ai Punti di Controllo (Bersagli: ACS ≥ 50 °C · Fondo accumulo ≥ 60 °C · AFS ≤ 20 °C)', 7);
  addTableHeader(ws, ['Punto di Controllo (Edificio - Piano - Locale - Terminale)', 'T ACS (°C)', 'T AFS (°C)', 'Tempo Scorr. (s)', 'Ora Rilievo', 'Esito ACS', 'Esito AFS'], PALETTE.tableHeaderBg);

  const temps = data.temperatureRows;
  const tempResult = (row: (typeof temps)[number] | undefined, circuit: 'ACS' | 'AFS'): string => {
    if (!row || !(circuit === 'ACS' ? row.tempAcs : row.tempAfs)?.trim()) return '—';
    const out = rowOutOfAlert(data, row, circuit, DEFAULT_ALERT_THRESHOLDS);
    return out === null ? 'DA VERIFICARE' : out ? (circuit === 'ACS' ? 'SOTTO SOGLIA' : 'SOPRA SOGLIA') : 'CONFORME';
  };
  for (let i = 0; i < Math.max(temps.length, 14); i++) {
    const t = temps[i];
    const row = ws.addRow([
      isTemplate ? (i < 4 ? ['Punto distale ACS', 'Punto prossimale ACS', 'Fondo accumulo ACS', 'Erogatore AFS'][i] : '') : (t?.puntoControllo || ''),
      isTemplate ? '' : (t?.tempAcs || ''),
      isTemplate ? '' : (t?.tempAfs || ''),
      isTemplate ? '' : (t?.tempoScorrimento || ''),
      isTemplate ? '' : (t?.oraRilievo || ''),
      isTemplate ? '[ ] Conforme  [ ] Sotto soglia' : tempResult(t, 'ACS'),
      isTemplate ? '[ ] Conforme  [ ] Sopra soglia' : tempResult(t, 'AFS')
    ]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (c, idx) => {
      styleCell(c, {
        align: idx === 1 ? 'left' : 'center',
        border: thinBorder(),
        wrapText: true
      });
      if (!isTemplate && (idx === 6 || idx === 7)) {
        const text = c.value?.toString() || '';
        if (text.includes('CONFORME')) {
          styleCell(c, { bg: PALETTE.riskGreenBg, fg: PALETTE.riskGreenText, bold: true, align: 'center', border: thinBorder() });
        } else if (text.includes('SOTTO') || text.includes('SOPRA')) {
          styleCell(c, { bg: PALETTE.riskRedBg, fg: PALETTE.riskRedText, bold: true, align: 'center', border: thinBorder() });
        }
      }
    });
  }

  ws.addRow([]);

  // 8.6 Ricircolo ACS
  addSubSectionTitle(ws, '8.6 · Rete di Ricircolo ACS: Temperature di Ritorno per Colonna (Soglia minima ≥ 50 °C)', 7);
  addTableHeader(ws, ['Colonna / Montante (Identificazione univoca)', 'T Mandata (°C)', 'T Ritorno (°C)', 'Δ Mandata-Ritorno', 'Esito (≥ 50 °C)', '', ''], PALETTE.tableHeaderBg);

  const recirc = data.ricircoloRows;
  for (let i = 0; i < Math.max(recirc.length, 6); i++) {
    const r = recirc[i];
    const esitoText = isTemplate ? '[ ] ≥ 50 °C  [ ] < 50 °C' : (
      r?.esito === 'CONFORME_GE_50' ? '≥ 50 °C (Conforme)' : (
        r?.esito === 'CRITICO_LT_50' ? '< 50 °C (Critico)' : (
          r?.esito === 'NON_MISURABILE' ? 'Non misurabile' : '—'
        )
      )
    );
    const row = ws.addRow([
      isTemplate ? `Colonna C${i + 1}` : (r?.colonnaMontante || ''),
      isTemplate ? '' : (r?.tempMandata || ''),
      isTemplate ? '' : (r?.tempRitorno || ''),
      isTemplate ? `=B${ws.lastRow?.number}-C${ws.lastRow?.number}` : (r?.deltaMandataRitorno || ''),
      esitoText,
      '', ''
    ]);
    row.height = 20;
    ws.mergeCells(row.number, 5, row.number, 7);
    styleCell(row.getCell(1), { border: thinBorder() });
    styleCell(row.getCell(2), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(3), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(4), { align: 'center', bold: true, border: thinBorder() });
    styleCell(row.getCell(5), { align: 'center', border: thinBorder() });
  }

  ws.addRow([]);

  // 8.7 Parametri Chimico-Fisici
  addSubSectionTitle(ws, '8.7 · Altre Misure di Campo e Parametri Chimico-Fisici (Rapporti ISTISAN 22/32)', 7);
  addTableHeader(ws, ['Grandezza Misurata', 'Valore Rilevato', 'Punto di Misura e Note', '', '', '', ''], PALETTE.tableHeaderBg);

  const m87 = data.altreMisureRows;
  for (const m of m87) {
    const row = ws.addRow([
      m.grandezza,
      isTemplate ? '' : (m.valoreRilevato || ''),
      isTemplate ? '________________________' : (m.puntoNote || ''),
      '', '', '', ''
    ]);
    row.height = 20;
    ws.mergeCells(row.number, 3, row.number, 7);
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { align: 'center', bold: true, fg: PALETTE.textDark, border: thinBorder() });
    styleCell(row.getCell(3), { border: thinBorder() });
  }

  // 8.8 Campionamenti Legionella e Piombo
  ws.addRow([]);
  addSubSectionTitle(ws, '8.8 · Punti di Prelievo per Ricerca Legionella spp. e Piombo (Pb primo getto - D.Lgs. 18/2023 - 102/2025)', 7);
  addTableHeader(ws, ['Punto di Prelievo (Edificio - Piano - Locale - Terminale)', 'Circuito', 'Parametro Ricercato', 'Tipologia Prelievo', 'Valore Rilevato', 'Limite Rif.', 'Esito Conformità'], PALETTE.tableHeaderBg);

  const samples = data.legionellaRows || [];
  const defaultLegLimit = getDefaultLegionellaLimit(
    data.structure?.tabellaRiferimento || 'TABELLA_6',
    data.structure?.repartiCriticiPartoAcqua,
    undefined,
    data.structure?.legionellaMetodoLoDUfcL ?? null
  );
  const inReports = !isTemplate && resultsInReports(data);
  const formatOutcomeLabel = (outcome: string): string => {
    if (outcome === 'conforme') return 'CONFORME';
    if (outcome === 'superamento') return 'SUPERAMENTO';
    if (outcome === 'verifica_manuale') return 'VERIFICA MANUALE';
    return inReports ? 'Nel referto allegato' : 'In attesa rapporto prova';
  };

  for (let i = 0; i < Math.max(samples.length, 6); i++) {
    const samp = samples[i];
    const rowLimit = samp?.limiteRiferimento || defaultLegLimit;
    const derivedEsito = samp
      ? evaluateSampleConformity(samp.valoreRilevato || '', rowLimit, false, undefined, {
          lod: samp.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
        })
      : '';
    const row = ws.addRow([
      isTemplate ? (i === 0 ? 'Punto distale ACS (es. Doccia 1°P)' : (i === 1 ? 'Punto d\'ingresso AFS (primo getto Pb)' : '')) : (samp?.puntoPrelievo || ''),
      isTemplate ? '[ ] ACS  [ ] AFS' : (samp?.circuito || '—'),
      isTemplate ? 'Legionella / Piombo' : (samp?.parametroRicercato || 'Legionella spp.'),
      isTemplate ? '[ ] Primo getto  [ ] Dopo scorr.' : (samp?.tipologiaPrelievo || '—'),
      isTemplate ? '' : (samp?.valoreRilevato || (inReports && samp?.puntoPrelievo ? 'Nel referto allegato' : '—')),
      isTemplate ? '≤ 100 UFC/L (o < LoD critici; Pb ≤ 10 µg/L fino al 12/01/2036, poi ≤ 5 µg/L)' : rowLimit,
      isTemplate ? '[ ] Conforme  [ ] Superamento  [ ] Verifica manuale' : (inReports && !samp?.puntoPrelievo ? '—' : formatOutcomeLabel(derivedEsito))
    ]);
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (c, idx) => {
      styleCell(c, {
        align: idx === 1 ? 'left' : 'center',
        border: thinBorder(),
        wrapText: true
      });
      if (!isTemplate && idx === 7) {
        const text = c.value?.toString() || '';
        if (text === 'CONFORME') {
          styleCell(c, { bg: PALETTE.riskGreenBg, fg: PALETTE.riskGreenText, bold: true, align: 'center', border: thinBorder() });
        } else if (text === 'SUPERAMENTO' || text.includes('NON') || text.includes('CRITICO')) {
          styleCell(c, { bg: PALETTE.riskRedBg, fg: PALETTE.riskRedText, bold: true, align: 'center', border: thinBorder() });
        } else if (text === 'VERIFICA MANUALE') {
          styleCell(c, { bg: PALETTE.riskYellowBg, fg: PALETTE.riskYellowText, bold: true, align: 'center', border: thinBorder() });
        }
      }
    });
  }

  if (!isTemplate) {
    if (inReports) {
      const note = ws.addRow([labReportsText(data)]);
      ws.mergeCells(note.number, 1, note.number, 7);
      note.height = 34;
      styleCell(note.getCell(1), { bg: PALETTE.zebraEven, fg: PALETTE.textDark, fontSize: 9, wrapText: true, border: thinBorder() });
    }
    const multiEval = evaluateAnalyticalResultsForSurvey(data);
    for (const ev of inReports ? [] : [multiEval.valutazionePrincipale, ...multiEval.valutazioniSecondarie]) {
      const sumRow = ws.addRow([
        `${ev.tabellaTitolo} — ${ev.fasciaLabel}`,
        `${ev.numeroCampioniValidi}/${ev.numeroCampioniTotali} validi`,
        `${ev.numeroCampioniPositivi} pos. (${ev.percentualePositivita.toFixed(1)}%)`,
        `Casi: ${ev.presenzaCasi}`,
        ev.valutazioneProvvisoria ? `PROVVISORIA (${ev.severitaEsito})` : ev.richiedeValutazioneManuale ? 'VALUTAZIONE MANUALE' : ev.severitaEsito,
        ev.valutazioneProvvisoria && ev.datiMancanti.length > 0
          ? `${ev.esitoInterpretazione} [Dati mancanti/non verificati: ${ev.datiMancanti.join(' ')}]`
          : ev.esitoInterpretazione,
        ev.vascaDettaglio
          ? `Sospensione: ${ev.vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio}`
          : (ev.azioniControllo.join(' ') || 'Sorveglianza ordinaria')
      ]);
      sumRow.height = 34;
      sumRow.eachCell({ includeEmpty: true }, (c) => {
        styleCell(c, { bg: PALETTE.zebraEven, fg: PALETTE.textDark, fontSize: 9, wrapText: true, border: thinBorder() });
      });

      const internalAlerts = ev.avvisiSogliaInterna || [];
      if (internalAlerts.length > 0) {
        const alertRow = ws.addRow([
          'AVVISO INTERNO GESTIONALE (Livello C)',
          `${internalAlerts.length} avvisi`,
          'Non modifica classificazione LG 2015',
          '',
          internalAlerts.map((a) => `${a.puntoPrelievo}: ${a.valoreOriginale} (soglia interna ${a.sogliaInternaLabel})`).join('; '),
          '',
          ''
        ]);
        alertRow.height = 24;
        ws.mergeCells(alertRow.number, 5, alertRow.number, 7);
        alertRow.eachCell({ includeEmpty: true }, (c) => {
          styleCell(c, { bg: PALETTE.warnBg, fg: PALETTE.warnText, fontSize: 9, wrapText: true, border: thinBorder() });
        });
      }
    }

    const populatedLead = (data.leadRows || []).filter((r) => r.puntoPrelievo || r.valoreRilevatoUgL);
    if (populatedLead.length > 0) {
      const leadAssessment = calculateLeadAssessment(populatedLead, {
        referenceDate: data.general?.dataSopralluogo
      });
      ws.addRow([]);
      addSubSectionTitle(
        ws,
        `8.8.B · Piombo (Pb) primo getto — ${leadAssessment.criterioNormativo.etichettaLimite} (${leadAssessment.criterioNormativo.versione})`,
        7
      );
      addTableHeader(ws, ['Punto di Prelievo (Pb)', 'Circuito', 'Tempo Ristagno', 'Valore Rilevato (µg/L)', 'Limite Normativo', 'Esito Conformità', 'Note & Azioni'], PALETTE.tableHeaderBg);
      for (const pb of populatedLead) {
        const lim = pb.limiteUgL || `${leadAssessment.criterioNormativo.valoreParametricoUgL} µg/L`;
        const derivedPb = evaluateSampleConformity(pb.valoreRilevatoUgL || '', lim, true, undefined, {
          lod: pb.metodoLoDUgL ?? null,
          loq: pb.metodoLoQUgL ?? null,
          referenceDate: pb.dataPrelievo || data.general?.dataSopralluogo
        });
        const pbRow = ws.addRow([
          pb.puntoPrelievo || '—',
          pb.circuito || 'AFS',
          pb.tempoRistagnoOre || '',
          pb.valoreRilevatoUgL || (inReports ? 'Nel referto allegato' : '—'),
          lim,
          formatOutcomeLabel(derivedPb),
          pb.noteAzioni || '—'
        ]);
        pbRow.height = 20;
        pbRow.eachCell({ includeEmpty: true }, (c, idx) => {
          styleCell(c, { align: idx === 1 || idx === 7 ? 'left' : 'center', border: thinBorder(), wrapText: true });
          if (idx === 6) {
            const text = c.value?.toString() || '';
            if (text === 'CONFORME') {
              styleCell(c, { bg: PALETTE.riskGreenBg, fg: PALETTE.riskGreenText, bold: true, align: 'center', border: thinBorder() });
            } else if (text === 'SUPERAMENTO') {
              styleCell(c, { bg: PALETTE.riskRedBg, fg: PALETTE.riskRedText, bold: true, align: 'center', border: thinBorder() });
            } else if (text === 'VERIFICA MANUALE') {
              styleCell(c, { bg: PALETTE.riskYellowBg, fg: PALETTE.riskYellowText, bold: true, align: 'center', border: thinBorder() });
            }
          }
        });
      }
    }
  }
}

function buildSheet5StatoCorretto(wb: ExcelJS.Workbook, data: VracuChecklistData, isTemplate: boolean): void {
  const ws = wb.addWorksheet('5_StatoCorretto_Sez9', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 28 }, // Componente
    { width: 18 }, // Badge FR
    { width: 18 }, // Esito
    { width: 45 }, // Stato Corretto
    { width: 45 }  // Stato di Fatto
  ];

  addAppHeaderBanner(ws, 5);
  addSectionTitle(ws, 'SEZIONE 9 · SINTESI PER COMPONENTE: STATO CORRETTO E STATO DI FATTO (§ 8.1 VRACU)', 5);
  addWarningCallout(ws, 'Questa sezione compila direttamente il Capitolo 8 (§ 8.1) del documento VRACU. Lo "Stato Corretto" è il testo normativo di riferimento; lo "Stato di Fatto" deve descrivere puntualmente la condizione reale verificata.', 5);

  addTableHeader(ws, ['Componente (§ 8.1 VRACU)', 'Fattori FR Correlati', 'Esito del Rilievo', 'Stato Corretto (Testo Ufficiale)', 'Stato di Fatto Rilevato in Sito'], PALETTE.tableHeaderGreen);

  const sez9 = data.sez9Components;
  let rowIdx = 0;

  for (const comp of VRACU_SCHEMA.section9) {
    rowIdx++;
    const state = sez9[comp.id];
    const esito = isTemplate ? '' : (state?.esito || '');
    const statoDiFatto = isTemplate ? '' : (state?.statoDiFatto || '');

    const esitoLabelMap: Record<string, string> = {
      rilevato: 'RILEVATO',
      rilevato_parte: 'RILEVATO IN PARTE',
      non_rilevabile: 'NON RILEVABILE',
      non_presente: 'NON PRESENTE',
      non_verificato: 'NON VERIFICATO'
    };

    const row = ws.addRow([
      comp.title,
      comp.fattoriFrCorrelati,
      isTemplate ? '[ ] Rilevato  [ ] Non rilevabile  [ ] Non presente' : (esitoLabelMap[esito] || '—'),
      comp.statoCorretto,
      statoDiFatto
    ]);
    row.height = 45;

    const isEven = rowIdx % 2 === 0;
    const rowBg = isEven ? PALETTE.zebraEven : PALETTE.zebraOdd;

    styleCell(row.getCell(1), { bg: rowBg, bold: true, border: thinBorder(), wrapText: true });
    styleCell(row.getCell(2), { bg: 'FFF1F5F9', align: 'center', fg: 'FF334155', bold: true, border: thinBorder() });

    if (!isTemplate && esito) {
      if (esito === 'rilevato') {
        styleCell(row.getCell(3), { bg: PALETTE.riskGreenBg, fg: PALETTE.riskGreenText, bold: true, align: 'center', border: thinBorder() });
      } else if (esito === 'rilevato_parte') {
        styleCell(row.getCell(3), { bg: PALETTE.riskYellowBg, fg: PALETTE.riskYellowText, bold: true, align: 'center', border: thinBorder() });
      } else if (esito === 'non_verificato') {
        styleCell(row.getCell(3), { bg: PALETTE.badgeNaBg, fg: PALETTE.badgeNaText, bold: true, align: 'center', border: thinBorder() });
      } else {
        styleCell(row.getCell(3), { bg: PALETTE.riskRedBg, fg: PALETTE.riskRedText, bold: true, align: 'center', border: thinBorder() });
      }
    } else {
      styleCell(row.getCell(3), { bg: rowBg, align: 'center', border: thinBorder() });
    }

    styleCell(row.getCell(4), { bg: rowBg, fontSize: 9, italic: true, border: thinBorder(), wrapText: true });
    styleCell(row.getCell(5), { bg: rowBg, border: thinBorder(), wrapText: true });
  }
}

function buildSheet6NoteMatrice(wb: ExcelJS.Workbook, data: VracuChecklistData, isTemplate: boolean): void {
  const ws = wb.addWorksheet('6_Note_Matrice_Firme', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 28 },
    { width: 18 },
    { width: 14 },
    { width: 26 },
    { width: 30 },
    { width: 18 }
  ];

  addAppHeaderBanner(ws, 6);

  // SEZIONE 10
  addSectionTitle(ws, 'SEZIONE 10 · NOTE DI RILIEVO E IMPEGNI N.A.', 6);
  const n1 = ws.addRow(['Annotazioni libere di sopralluogo:']);
  n1.height = 20;
  ws.mergeCells(n1.number, 1, n1.number, 6);
  styleCell(n1.getCell(1), { bold: true, bg: PALETTE.zebraEven, border: thinBorder() });

  const n2 = ws.addRow([isTemplate ? '________________________________________________________________________________' : (data.annotazioniLibere || 'Nessuna annotazione particolare registrata.')]);
  n2.height = 40;
  ws.mergeCells(n2.number, 1, n2.number, 6);
  styleCell(n2.getCell(1), { border: thinBorder(), wrapText: true });

  ws.addRow([]);

  // SEZIONE 11 - MATRICE DI CONGRUENZA
  addSectionTitle(ws, 'SEZIONE 11 · MATRICE DI CONGRUENZA (Verifica prima di lasciare il sito)', 6, PALETTE.headerBg);
  addTableHeader(ws, ['Componente (§ 8.1)', 'Voce Rilievo', 'Misura (Sez. 8)', 'Fattori FR Alimentati', 'Piano Autocontrollo', 'Stato Congruenza'], PALETTE.tableHeaderBg);

  const crossReport = evaluateCrossConsistencyChecks(data);
  for (const m of VRACU_SCHEMA.section11) {
    const status = evaluateSection11MatrixRow(data, m, DEFAULT_ALERT_THRESHOLDS, crossReport).status;
    const congruenza = { OK: 'DATI COERENTI', NON_COMPILATO: 'DA VERIFICARE', INCOERENZA: 'DISCORDANZA', DISCORDANZA: 'DISCORDANZA', BLOCCO: 'DISCORDANZA' }[status];
    const [bg, fg] = status === 'OK' ? [PALETTE.riskGreenBg, PALETTE.riskGreenText]
      : status === 'NON_COMPILATO' ? [PALETTE.badgeNaBg, PALETTE.badgeNaText] : [PALETTE.riskRedBg, PALETTE.riskRedText];

    const row = ws.addRow([
      m.componente,
      m.voceRilievoSez7,
      m.misuraSez8,
      m.fattoriFr,
      m.rigaPianoAutocontrollo,
      isTemplate ? '[ ] Conforme  [ ] Da verificare' : congruenza
    ]);
    row.height = 22;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(3), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(4), { align: 'center', fg: 'FF0369A1', bold: true, border: thinBorder() });
    styleCell(row.getCell(5), { border: thinBorder() });
    styleCell(row.getCell(6), { bg: isTemplate ? PALETTE.zebraOdd : bg, fg: isTemplate ? PALETTE.textDark : fg, bold: true, align: 'center', border: thinBorder() });
  }

  ws.addRow([]);

  // FIRME
  addSectionTitle(ws, 'SOTTOSCRIZIONE E PRESA D\'ATTO DEL SOPRALLUOGO', 6, PALETTE.sectionBg);
  const f1 = ws.addRow([
    'Tecnico Incaricato:', isTemplate ? 'Nome: ________________________' : data.general.tecnico,
    'Referente in Sito:', isTemplate ? 'Nome: ________________________' : data.general.referente,
    '', ''
  ]);
  f1.height = 24;
  ws.mergeCells(f1.number, 1, f1.number, 2);
  ws.mergeCells(f1.number, 3, f1.number, 4);
  ws.mergeCells(f1.number, 5, f1.number, 6);
  styleCell(f1.getCell(1), { bold: true, border: thinBorder() });
  styleCell(f1.getCell(3), { bold: true, border: thinBorder() });

  const f2 = ws.addRow([
    'Firma del Tecnico: [ SOTTOSCRITTO IN SITO ]', '',
    'Firma del Referente: [ PRESA D\'ATTO ACQUISITA ]', '',
    '', ''
  ]);
  f2.height = 36;
  ws.mergeCells(f2.number, 1, f2.number, 2);
  ws.mergeCells(f2.number, 3, f2.number, 4);
  ws.mergeCells(f2.number, 5, f2.number, 6);
  styleCell(f2.getCell(1), { bg: PALETTE.zebraEven, align: 'center', border: thinBorder() });
  styleCell(f2.getCell(3), { bg: PALETTE.zebraEven, align: 'center', border: thinBorder() });
}

function buildSingleContinuousSheet(
  wb: ExcelJS.Workbook,
  data: VracuChecklistData,
  isTemplate: boolean,
  riskAf: RiskEvaluation,
  riskAc: RiskEvaluation,
  riskTc: RiskEvaluation,
  riskIa: RiskEvaluation,
  riskAltri: RiskEvaluation,
  istisan: IstisanRiskAssessment
): void {
  const ws = wb.addWorksheet('VRACU_CheckList_Integrale', {
    views: [{ showGridLines: true }]
  });

  ws.columns = [
    { width: 14 },
    { width: 50 },
    { width: 22 },
    { width: 16 },
    { width: 14 },
    { width: 45 }
  ];

  addAppHeaderBanner(ws, 6);

  // Sezione 1
  addSectionTitle(ws, 'SEZIONE 1 · DATI GENERALI, COMMITTENTE E SOPRALLUOGO', 6);
  const g = data.general;
  const s1 = [
    ['Denominazione:', isTemplate ? '________________________' : g.denominazione, 'Data sopralluogo:', isTemplate ? '____/____/________' : g.dataSopralluogo, '', ''],
    ['Committente:', isTemplate ? '________________________' : g.committente, 'Tecnico:', isTemplate ? '________________________' : g.tecnico, '', ''],
    ['Gestore Distr. (GIDI):', isTemplate ? '________________________' : (g.gidi?.denominazioneReferente ? `${g.gidi.denominazioneReferente} (${g.gidi.ruoloNominaAltro || g.gidi.ruoloNomina || 'GIDI'})` : 'In fase di nomina'), 'Atto nomina / CF:', isTemplate ? '________________________' : (g.gidi?.attoNomina ? `${g.gidi.attoNomina} · CF: ${g.gidi.cfPiva || '—'}` : (g.gidi?.cfPiva || '—')), '', '']
  ];
  for (const r of s1) {
    const row = ws.addRow(r);
    row.height = 20;
    ws.mergeCells(row.number, 2, row.number, 3);
    ws.mergeCells(row.number, 4, row.number, 6);
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { border: thinBorder() });
    styleCell(row.getCell(4), { bold: true, border: thinBorder() });
  }

  ws.addRow([]);

  // Sezione 5
  addSectionTitle(ws, 'SEZIONE 5 · LISTA DI CONTROLLO FATTORI DI RISCHIO (Allegato 12 LG 7 maggio 2015)', 6);
  addTableHeader(ws, ['Codice FR', 'Fattore di Rischio (Allegato 12)', 'Riferimento', 'Risposta', 'Punti (+1)', 'Note Obbligatorie / Motivazione'], PALETTE.tableHeaderBg);

  const answers = data.frAnswers;
  for (const section of VRACU_SCHEMA.section5) {
    const plantRow = ws.addRow([section.title]);
    plantRow.height = 22;
    ws.mergeCells(plantRow.number, 1, plantRow.number, 6);
    styleCell(plantRow.getCell(1), { bg: PALETTE.sectionSubBg, fg: PALETTE.textWhite, bold: true });

    for (const factor of section.factors) {
      const ans = answers[factor.code];
      const rawRisposta = isTemplate ? '' : (ans?.risposta || '');
      const risposta = isTemplate ? '' : (isUnverifiedState(rawRisposta) ? 'Non verificato' : rawRisposta);
      const note = isTemplate ? '' : (ans?.note || '');
      const row = ws.addRow([
        factor.code,
        factor.label,
        'Allegato 12 LG 2015',
        isTemplate ? '[ ] SI [ ] NO' : risposta,
        risposta === 'NO' ? 1 : 0,
        note
      ]);
      row.height = 22;
      styleCell(row.getCell(1), { bold: true, align: 'center', border: thinBorder() });
      styleCell(row.getCell(2), { wrapText: true, border: thinBorder() });
      styleCell(row.getCell(3), { align: 'center', border: thinBorder() });
      if (!isTemplate) {
        applyBadgeStyle(row.getCell(4), risposta);
      } else {
        styleCell(row.getCell(4), { align: 'center', border: thinBorder() });
      }
      styleCell(row.getCell(5), { align: 'center', bold: true, border: thinBorder() });
      styleCell(row.getCell(6), { wrapText: true, border: thinBorder() });
    }
  }

  ws.addRow([]);

  // Sezione 6
  addSectionTitle(ws, 'SEZIONE 6 · RIEPILOGO LIVELLI DI RISCHIO (Allegato 12)', 6, PALETTE.tableHeaderGreen);
  addTableHeader(ws, ['Impianto Valutato', 'Totale Voci', 'Risposte SI', 'Criticità (NO)', 'Voci N.A.', 'Livello di Rischio Attribuito'], PALETTE.tableHeaderGreen);
  const formatSingleSheetRisk = (ev: RiskEvaluation): string =>
    ev.definitiveLevelImpossible
      ? `${ev.levelLabel} (${ev.completionPercentage}%, Non verif.: ${ev.nonVerificatoCount})${ev.provisionalLevelLabel ? ' · Provv.: ' + ev.provisionalLevelLabel : ''}`
      : `${ev.levelLabel} (${ev.completionPercentage}%)`;

  const riskRows = [
    ['Acqua Fredda Sanitaria (FR.AF)', 6, isTemplate ? '' : riskAf.siCount, isTemplate ? '' : riskAf.noCount, isTemplate ? '' : `${riskAf.naCount} (Non verif.: ${riskAf.nonVerificatoCount})`, isTemplate ? '' : formatSingleSheetRisk(riskAf)],
    ['Acqua Calda Sanitaria (FR.AC)', 7, isTemplate ? '' : riskAc.siCount, isTemplate ? '' : riskAc.noCount, isTemplate ? '' : `${riskAc.naCount} (Non verif.: ${riskAc.nonVerificatoCount})`, isTemplate ? '' : formatSingleSheetRisk(riskAc)],
    ['Torri Evaporative (FR.TC)', 3, isTemplate ? '' : riskTc.siCount, isTemplate ? '' : riskTc.noCount, isTemplate ? '' : `${riskTc.naCount} (Non verif.: ${riskTc.nonVerificatoCount})`, isTemplate ? '' : formatSingleSheetRisk(riskTc)],
    ['Impianti Aeraulici (FR.IA)', 2, isTemplate ? '' : riskIa.siCount, isTemplate ? '' : riskIa.noCount, isTemplate ? '' : `${riskIa.naCount} (Non verif.: ${riskIa.nonVerificatoCount})`, isTemplate ? '' : formatSingleSheetRisk(riskIa)],
    ['Altri Impianti Idrici (FR.ALTRI)', 5, isTemplate ? '' : riskAltri.siCount, isTemplate ? '' : riskAltri.noCount, isTemplate ? '' : `${riskAltri.naCount} (Non verif.: ${riskAltri.nonVerificatoCount})`, isTemplate ? '' : formatSingleSheetRisk(riskAltri)]
  ];
  for (const r of riskRows) {
    const row = ws.addRow(r);
    row.height = 28;
    styleCell(row.getCell(1), { bold: true, border: thinBorder() });
    styleCell(row.getCell(2), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(3), { align: 'center', border: thinBorder() });
    styleCell(row.getCell(4), { align: 'center', bold: true, border: thinBorder() });
    styleCell(row.getCell(5), { align: 'center', border: thinBorder() });
    applyRiskLevelStyle(row.getCell(6), String(r[5] || ''));
  }

  ws.addRow([]);

  // ISTISAN
  addSectionTitle(ws, 'VALUTAZIONE RISCHIO GLOBALE ISTISAN 22/32 & D.Lgs. 18/2023', 6, 'FF1E293B');
  const istRow = ws.addRow([
    'Rischio P × G:', istisan.punteggioRischio !== null ? `${istisan.punteggioRischio} / 25` : 'Incompleto',
    'Esito ISTISAN:', istisan.livelloLabel,
    'Nota di sintesi:', istisan.giudizioSintetico || istisan.livelloLabel
  ]);
  istRow.height = 24;
  styleCell(istRow.getCell(1), { bold: true, border: thinBorder() });
  styleCell(istRow.getCell(2), { align: 'center', bold: true, border: thinBorder() });
  styleCell(istRow.getCell(3), { bold: true, border: thinBorder() });
  applyRiskLevelStyle(istRow.getCell(4), istisan.livelloLabel);
  styleCell(istRow.getCell(5), { bold: true, border: thinBorder() });
  styleCell(istRow.getCell(6), { border: thinBorder() });
}

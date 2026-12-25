import { labReportsText, resultsInReports } from './vracu.lab-reports';
import { matrixOmitted, matrixReason, matrixWaived } from './vracu.matrix-choice';
import { samplingHistoryLabel } from './vracu.sampling-history';
import { materialsLabel, REMAF_LABEL } from './vracu.norme';
import { criticalityCards, findingCode } from './vracu.cards';
import { isMitigating, reviewFindings } from './vracu.findings';
import { SEVERITY_LABEL } from './vracu.severity';
import { reportActionFindingText, reportCorrectiveActions } from './vracu-report-actions';
import { isDocumentedLeadSample } from './vracu-report-samples';
import { buildCongruenceReportSection, includesReportSection, technicalChapterNumbers, type ReportSectionId } from './vracu-report-sections';
import { VracuChecklistData, RiskEvaluation, DiagnosticIssue } from './vracu.types';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import {
  calculateLeadAssessment,
  calculateSamplingPointsPlan,
  evaluateAnalyticalResultsForSurvey,
  evaluateSampleConformity,
  evaluateStructurePriorityClassification,
  evaluateTmvMaintenance,
  formatLeadPipeLabel,
  getDefaultLegionellaLimit,
  isUnverifiedState
} from './vracu.logic';
import { formatFourStateLabel } from './vracu.labels';
import { rowOutOfAlert } from './vracu.readings';
import {
  escapeHtmlText,
  formatHtmlMultiline,
  REPORT_DEFAULT_TEXTS,
  resolveReportText
} from './vracu.report-text';

// Imported records are runtime data, not trusted HTML, even for enum and numeric fields.
const htmlText = (value: unknown): string =>
  escapeHtmlText(typeof value === 'string' || typeof value === 'number' ? String(value) : '');

const kinetic = (value: number | null, unit: string): string => (value === null ? 'Non misurato' : `${htmlText(value)} ${unit}`.trim());

function embeddedImage(value: unknown): string {
  return typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value
    : '';
}

export function generateStandaloneHtml(
  data: VracuChecklistData,
  riskAf: RiskEvaluation,
  riskAc: RiskEvaluation,
  riskTc: RiskEvaluation,
  riskIa: RiskEvaluation,
  riskOther: RiskEvaluation,
  diagnosticIssues: DiagnosticIssue[],
  thresholds = DEFAULT_ALERT_THRESHOLDS,
  draft = false
): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const na = data.naMotivi || {};
  const actions = reportCorrectiveActions(data);
  const { findings } = reviewFindings(data, thresholds);
  const cards = criticalityCards(data, findings);
  const included = (id: ReportSectionId) => includesReportSection(data, id) && !(id === 'psa' && matrixOmitted(data));
  const numbers = technicalChapterNumbers(data, 'html', Boolean(data.disinfectionKinetics?.includiNelReport));
  const congruence = buildCongruenceReportSection(data, thresholds);
  const priorityInfo = evaluateStructurePriorityClassification(data);
  const rText = (key: string, fallback: string) =>
    resolveReportText(data.reportTextOverrides, 'report', key, fallback);

  const headerOrg = rText('header.org', REPORT_DEFAULT_TEXTS['header.org']);
  const headerTitle = rText('header.title', REPORT_DEFAULT_TEXTS['header.title']);
  const headerSubtitle = rText('header.subtitle', REPORT_DEFAULT_TEXTS['header.subtitle']);
  const headerQuadro = rText('header.quadroNormativo', REPORT_DEFAULT_TEXTS['header.quadroNormativo']);
  const sez1Nota = rText('sez1.notaGenerale', '').trim();
  const sez2Motivazione = rText('sez2.motivazione', priorityInfo.motivazioneRegistrata || '').trim();
  const sez6Nota = rText('sez6.notaMetodologica', REPORT_DEFAULT_TEXTS['sez6.notaMetodologica']);
  const psaIntro = rText('psa.intro', REPORT_DEFAULT_TEXTS['psa.intro']);
  const inReports = resultsInReports(data);
  const sez88Nota = rText('sez88.notaCampionamento', '').trim();
  const azioniNotaVuota = rText('azioni.notaVuota', REPORT_DEFAULT_TEXTS['azioni.notaVuota']);
  const azioniNotaPiano = rText('azioni.notaPiano', '').trim();
  const annotazioniFinali = rText('sez10.annotazioni', data.annotazioniLibere || '');
  const footerText = rText('footer.text', REPORT_DEFAULT_TEXTS['footer.text']);

  const technicianSignature = embeddedImage(data.firme.tecnicoFirmaDataUrl);
  const contactSignature = embeddedImage(data.firme.referenteFirmaDataUrl);

  const getRiskBadge = (r: RiskEvaluation) => {
    if (r.level === 'NON_VALUTABILE') {
      return `<span style="background:#f1f5f9;color:#475569;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">NON VERIFICATO</span>`;
    }
    if (r.level === 'NON_PRESENTE') {
      return `<span style="background:#f1f5f9;color:#475569;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">${htmlText(r.levelLabel.toUpperCase())}</span>`;
    }
    if (r.level === 'VERDE') {
      return `<span style="background:#dcfce7;color:#15803d;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">LIVELLO 1/3 — VERDE (Basso)</span>`;
    }
    if (r.level === 'GIALLO') {
      return `<span style="background:#fef9c3;color:#a16207;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">LIVELLO 2/3 — GIALLO (Medio)</span>`;
    }
    return `<span style="background:#fee2e2;color:#b91c1c;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">LIVELLO 3/3 — ROSSO (Elevato)</span>`;
  };

  type TempRow = VracuChecklistData['temperatureRows'][number];
  const tempLabel = (r: TempRow, circuit: 'ACS' | 'AFS'): string => {
    if (!(circuit === 'ACS' ? r.tempAcs : r.tempAfs)?.trim()) return '—';
    const out = rowOutOfAlert(data, r, circuit, thresholds);
    return out === null ? 'DA VERIFICARE' : out ? 'FUORI SOGLIA' : 'IN SOGLIA';
  };
  const tempColor = (r: TempRow, circuit: 'ACS' | 'AFS'): string =>
    ({ true: '#b91c1c', false: '#15803d', null: '#475569' })[String(rowOutOfAlert(data, r, circuit, thresholds)) as 'true'];

  const getStatusBadge = (val: string) => {
    if (val === 'SI') return `<span style="background:#dcfce7;color:#15803d;padding:2px 8px;border-radius:4px;font-weight:700;font-size:11px;">Sì (Conforme)</span>`;
    if (val === 'NO') return `<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:4px;font-weight:700;font-size:11px;">No (Critico +1)</span>`;
    if (val === 'NA' || val === 'N.A.') return `<span style="background:#fef3c7;color:#b45309;padding:2px 8px;border-radius:4px;font-weight:700;font-size:11px;">N.A.</span>`;
    return `<span style="background:#f1f5f9;color:#475569;padding:2px 8px;border-radius:4px;font-weight:600;font-size:11px;">Non verificato</span>`;
  };

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'sha256-Ly5N7hfg2ILqQD8qjfrNRGdeV9zTxlJEU/jhMitXdoU='; base-uri 'none'; form-action 'none'">
  <title>${draft ? 'BOZZA · ' : ''}Fascicolo VRACU — ${htmlText(data.general.denominazione || 'Sopralluogo Tecnico')}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    :root {
      --primary: #051e30;
      --brand-900: #082f49;
      --brand-800: #0c4a6e;
      --accent: #075985;
      --brand-500: #0284c7;
      --brand-200: #bae0fd;
      --brand-50: #f0f7ff;
      --emerald: #059669;
      --border: #e2e8f0;
      --bg: #f1f5f9;
      --card: #ffffff;
      --text: #1e293b;
      --muted: #64748b;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-variant-numeric: tabular-nums;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding: 24px;
      -webkit-font-smoothing: antialiased;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    .header-box {
      background: var(--primary);
      color: #fff;
      padding: 24px;
      border-radius: 12px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(5,30,48,0.18);
    }
    .header-box h1 { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    .header-box p { color: var(--brand-200); font-size: 13px; margin-top: 4px; }
    .meta-bar {
      margin-top: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(186,224,253,0.18);
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 13px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 24px;
      box-shadow: 0 1px 3px rgba(5,30,48,0.04);
    }
    .card-title {
      font-size: 15px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--brand-900);
      border-bottom: 2px solid var(--brand-50);
      padding-bottom: 8px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
    .info-item { background: #f8fafc; border: 1px solid var(--border); padding: 10px 14px; border-radius: 8px; }
    .info-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; font-weight: 700; color: var(--muted); margin-bottom: 2px; }
    .info-val { font-size: 13px; font-weight: 600; color: var(--text); word-break: break-word; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; font-variant-numeric: tabular-nums; }
    th { background: var(--brand-900); color: #ffffff; font-weight: 700; text-align: left; padding: 10px 12px; border: 1px solid var(--brand-800); }
    td { padding: 9px 12px; border: 1px solid var(--border); vertical-align: top; }
    tr:nth-child(even) { background: #f8fafc; }
    .action-bar {
      position: sticky;
      top: 16px;
      z-index: 100;
      background: rgba(255,255,255,0.94);
      backdrop-filter: blur(8px);
      padding: 12px 18px;
      border-radius: 12px;
      border: 1px solid var(--border);
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 2px 8px rgba(5,30,48,0.06);
    }
    .btn {
      background: var(--accent);
      color: #fff;
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-family: inherit;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    .btn:hover { background: var(--brand-800); }
    .photo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; margin-top: 16px; }
    .photo-card { border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: #fff; }
    .photo-card img { width: 100%; height: 160px; object-fit: cover; display: block; }
    .photo-caption { padding: 10px; font-size: 12px; }
    @media print {
      body { background: #fff; padding: 0; }
      .action-bar { display: none; }
      .card { box-shadow: none; page-break-inside: avoid; margin-bottom: 16px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="action-bar">
      <div>
        <strong>VRACU — Report Autonomo di Sopralluogo</strong>
        <span style="font-size:12px;color:var(--muted);margin-left:8px;">Esportato il ${dateStr} alle ${timeStr}</span>
      </div>
      <div>
        <button class="btn" id="print-report" type="button">Stampa / Salva in PDF</button>
      </div>
    </div>

    <!-- Header Box -->
    ${draft ? '<div style="border:2px solid #b91c1c;color:#b91c1c;background:#fff;padding:8px 12px;border-radius:6px;font-weight:800;margin-bottom:12px;">BOZZA · Documento non definitivo: restano verifiche o contraddizioni aperte.</div>' : ''}
    <div class="header-box">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:var(--brand-200);margin-bottom:4px;">${escapeHtmlText(headerOrg)}</div>
      <h1>${escapeHtmlText(headerTitle)}</h1>
      <p>${formatHtmlMultiline(headerSubtitle)}</p>
      <p style="font-size:11px;opacity:0.85;margin-top:6px;">${formatHtmlMultiline(headerQuadro)}</p>
      <div class="meta-bar">
        <div><strong>Struttura:</strong> ${escapeHtmlText(data.general.denominazione || 'Non specificata')}</div>
        <div><strong>Comune:</strong> ${escapeHtmlText(data.general.indirizzoCompleto || 'Non specificato')}</div>
        <div><strong>Committente:</strong> ${escapeHtmlText(data.general.committente || 'Non specificato')}</div>
        <div><strong>Data Sopralluogo:</strong> ${escapeHtmlText(data.general.dataSopralluogo || 'Non specificata')}</div>
        <div><strong>Tecnico:</strong> ${escapeHtmlText(data.general.tecnico || 'Non specificato')}</div>
      </div>
    </div>

${included('general') ? `
    <!-- Sezione 1 - GIDI (Gestore Distribuzione Idrica Interna) -->
    <div class="card" style="border-left: 4px solid var(--accent);">
      <div class="card-title">
        <span>${numbers.get('general')}. Dati generali del sopralluogo</span>
        <span style="font-size:11px;background:var(--brand-50);color:var(--accent);border:1px solid var(--brand-200);padding:2px 8px;border-radius:4px;font-weight:700;">Art. 9 D.Lgs. 18/2023</span>
      </div>
      ${included('general-gidi') ? `
      <h3>Soggetto responsabile: GIDI</h3>
      <div class="grid-3">
        <div class="info-item"><div class="info-label">Referente GIDI Designato</div><div class="info-val">${htmlText(data.general.gidi?.denominazioneReferente || 'Non formalizzato')}</div></div>
        <div class="info-item"><div class="info-label">Recapito Telefonico</div><div class="info-val">${htmlText(data.general.gidi?.recapito || '-')}</div></div>
        <div class="info-item"><div class="info-label">Email / PEC</div><div class="info-val">${htmlText(data.general.gidi?.emailPec || '-')}</div></div>
        <div class="info-item"><div class="info-label">Codice Fiscale / P.IVA</div><div class="info-val">${htmlText(data.general.gidi?.cfPiva || '-')}</div></div>
        <div class="info-item"><div class="info-label">Ruolo Formale</div><div class="info-val">${htmlText(data.general.gidi?.ruoloNomina || '-')}</div></div>
        <div class="info-item"><div class="info-label">Estremi Atto di Nomina</div><div class="info-val">${htmlText(data.general.gidi?.attoNomina || '-')}</div></div>
      </div>
      ` : ''}
      ${included('general-note') && sez1Nota ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Nota integrativa sul sopralluogo</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(sez1Nota)}</div></div>` : ''}
    </div>
    ` : ''}

${included('risk-summary') ? `
    <!-- Sezione 6 - Livelli di Rischio Sintesi -->
    <div class="card">
      <div class="card-title">
        <span>${numbers.get('risk-summary')}. Sintesi dei Livelli di Rischio Impiantistici (Allegato 12 LG 7/5/2015)</span>
      </div>
      <div style="background:var(--brand-50);border:1px solid var(--brand-200);padding:10px 14px;border-radius:8px;font-size:11px;color:var(--brand-900);margin-bottom:10px;">
        <strong>Scorporo Normativo:</strong> Il PSA Potabilità (D.Lgs. 18/2023 - 102/2025) si applica esclusivamente ad AFS e ACS. Gli impianti tecnici non potabili (Torri, UTA, Idromassaggi, Irrigazione, Fontane) sono scorporati dalla potabilità e valutati per la legionellosi (LG 2015 Tab. 6, 7, 8, 11).
      </div>
      <div style="font-size:11px;color:var(--muted);font-style:italic;margin-bottom:14px;">
        ${formatHtmlMultiline(sez6Nota)}
      </div>
      <div class="grid-3">
        ${[
          { title: 'Acqua Fredda Sanitaria (AF) [PSA Potabile]', ev: riskAf },
          { title: 'Acqua Calda Sanitaria (AC) [PSA Potabile]', ev: riskAc },
          { title: 'Torri Evaporative (TC) [Tabella 7 LG 2015]', ev: riskTc },
          { title: 'Impianti Aeraulici (IA) [Escluso PSA Potabile]', ev: riskIa },
          { title: 'Altri Impianti (Idromassaggi Tab. 8)', ev: riskOther }
        ]
          .map(
            (item) => `
        <div class="info-item">
          <div class="info-label">${item.title}</div>
          <div style="margin-top:4px;">${getRiskBadge(item.ev)}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:6px;">
            SI: ${item.ev.siCount} · NO: ${item.ev.noCount} · N.A.: ${item.ev.naCount} · Non verif.: ${item.ev.nonVerificatoCount} · Compl.: <strong>${item.ev.completionPercentage}%</strong>
          </div>
          <div style="font-size:10px;color:#475569;margin-top:3px;">
            Codici NO: [${htmlText(item.ev.noCodes.join(', ') || 'Nessuno')}]
          </div>
          ${
            item.ev.provisionalLevelLabel
              ? `<div style="font-size:10px;color:#92400e;margin-top:3px;"><strong>Livello provvisorio:</strong> ${htmlText(item.ev.provisionalLevelLabel)}</div>`
              : ''
          }
          ${
            item.ev.definitiveLevelImpossible && item.ev.definitiveLevelImpossibleReason
              ? `<div style="font-size:10px;color:#334155;margin-top:3px;">${htmlText(item.ev.definitiveLevelImpossibleReason)}</div>`
              : ''
          }
        </div>`
          )
          .join('')}
${included('congruence') ? `
        <div class="info-item">
          <div class="info-label">Diagnostica Congruenza</div>
          <div style="margin-top:4px;font-weight:700;color:${diagnosticIssues.some((i) => i.severity === 'ERROR') ? '#b91c1c' : '#15803d'};">
            ${diagnosticIssues.some((i) => i.severity === 'ERROR') ? 'Rilevate incongruenze da sanare' : 'Tutti i controlli superati'}
          </div>
          <div style="font-size:11px;color:var(--muted);margin-top:6px;">${diagnosticIssues.length} segnalazioni registrate</div>
        </div>
    ` : ''}


      </div>
    </div>
    ` : ''}

${included('structure') ? `
    <!-- Sezione 1 & 2 Dati Generali e Struttura -->
    <div class="card">
      <div class="card-title">${numbers.get('structure')}. Dati Descrittivi della Struttura, Materiali e ReMaF</div>
      <div class="grid-3">
        <div class="info-item"><div class="info-label">Tipologia Struttura</div><div class="info-val">${htmlText(priorityInfo.tipologiaStrutturaLabel)}</div></div>
        <div class="info-item"><div class="info-label">Classe Normativa (All. VIII)</div><div class="info-val">${htmlText(priorityInfo.classeLabel)} · ${priorityInfo.confermataDaTecnico ? 'Verificata' : 'Da confermare'}</div></div>
        <div class="info-item"><div class="info-label">Riferimento & Obblighi</div><div class="info-val">${htmlText(priorityInfo.riferimentoNormativo)}<br/><span style="font-size:11px;font-weight:500;">Obblighi: ${htmlText(priorityInfo.obblighiApplicabili.join('; ') || '—')}${htmlText(priorityInfo.raccomandazioni.length > 0 ? ' · Raccomandazioni: ' + priorityInfo.raccomandazioni.join('; ') : '')}${htmlText(priorityInfo.condizioniParticolari.length > 0 ? ' · Condizioni particolari: ' + priorityInfo.condizioniParticolari.join(' ') : '')}</span></div></div>
        <div class="info-item"><div class="info-label">Tabella / Ambito LG 2015</div><div class="info-val">${htmlText(data.structure.tabellaRiferimento || 'Determinata da impianto')}</div></div>
        <div class="info-item"><div class="info-label">Locali Sanitari in non Sanitario</div><div class="info-val">${htmlText(data.structure.localiSanitariInImmobile === 'SI' ? 'Sì: ' + (data.structure.localiSanitariQuali || '—') : formatFourStateLabel(data.structure.localiSanitariInImmobile, na['localiSanitariInImmobile']))}</div></div>
        <div class="info-item"><div class="info-label">Periodo di Esercizio</div><div class="info-val">${htmlText(data.structure.periodoEsercizio === 'annuale' ? 'Annuale' : data.structure.periodoEsercizio === 'stagionale' ? `Stagionale (${data.structure.stagionaleDa || '—'} - ${data.structure.stagionaleA || '—'})` : formatFourStateLabel(data.structure.periodoEsercizio, na['periodoEsercizio']))}</div></div>
        <div class="info-item"><div class="info-label">Valutazione Rischio Precedente</div><div class="info-val">${htmlText(formatFourStateLabel(data.structure.valutazioneEffettuata, na['valutazioneEffettuata']))} ${htmlText(data.structure.dataUltimoDVRL ? '(' + data.structure.dataUltimoDVRL + ')' : '')}</div></div>
        <div class="info-item"><div class="info-label">Piano Gestione Rischio</div><div class="info-val">${htmlText(formatFourStateLabel(data.structure.pianoGestione, na['pianoGestione']))}</div></div>
        <div class="info-item"><div class="info-label">Referti delle Analisi per Legionella</div><div class="info-val">${htmlText(samplingHistoryLabel(data, na['campionamentiEffettuati']))}</div></div>
        <div class="info-item"><div class="info-label">Registro d'Igiene Presente</div><div class="info-val">${htmlText(formatFourStateLabel(data.structure.registroIgiene, na['registroIgiene']))}</div></div>
        <div class="info-item"><div class="info-label">Locali Prioritari (D.Lgs. 18/2023)</div><div class="info-val">${htmlText(data.structure.localiPrioritari === 'SI' ? 'Sì: ' + (data.structure.localiPrioritariQuali || '—') : formatFourStateLabel(data.structure.localiPrioritari, na['localiPrioritari']))}</div></div>
        <div class="info-item"><div class="info-label">Utenza Fragile</div><div class="info-val">${htmlText(data.structure.utenzaFragile === 'SI' ? 'Sì: ' + (data.structure.utenzaFragileQuale || '—') : formatFourStateLabel(data.structure.utenzaFragile, na['utenzaFragile']))}</div></div>
        <div class="info-item"><div class="info-label">Sistema di Disinfezione</div><div class="info-val">${htmlText(formatFourStateLabel(data.structure.sistemaDisinfezione, na['sistemaDisinfezione']))}${htmlText(data.structure.sistemaDisinfezione === 'SI' ? ` (Dosaggio: ${data.structure.dosaggioDisinfezione === 'automatico' ? 'Automatico' : data.structure.dosaggioDisinfezione === 'manuale' ? 'Manuale' : formatFourStateLabel(data.structure.dosaggioDisinfezione, na['dosaggioDisinfezione'])})` : '')}</div></div>
        ${included('structure-remaf') ? `
        <div class="info-item"><div class="info-label">${htmlText(materialsLabel(data.general?.dataSopralluogo))}</div><div class="info-val">${htmlText(data.structure.remfa?.conformitaDm174 === 'SI' ? 'Sì (conformi)' : data.structure.remfa?.conformitaDm174 === 'NO' ? 'No (non conformi)' : formatFourStateLabel(data.structure.remfa?.conformitaDm174, na['conformitaDm174']))}</div></div>
        <div class="info-item"><div class="info-label">${htmlText(REMAF_LABEL)} / Archivio 5 anni</div><div class="info-val">${htmlText(data.structure.remfa?.tipoBiocida || '—')} · Archivio: ${htmlText(formatFourStateLabel(data.structure.remfa?.archiviazione5Anni, na['archiviazione5Anni']))}</div></div>
        ` : ''}
        <div class="info-item"><div class="info-label">Verifica Piombo (Pb) AFS/ACS</div><div class="info-val">AFS: ${htmlText(formatLeadPipeLabel(data.coldWater.presenzaTubazioniPiombo, na['cw_piombo']))} · ACS: ${htmlText(formatLeadPipeLabel(data.hotWater.presenzaTubazioniPiombo, na['hw_piombo']))} (Epoca: ${htmlText(data.coldWater.epocaCostruzioneEdificio || 'Non verificata')})</div></div>
      </div>
      ${sez2Motivazione ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Motivazione Classificazione / Note Struttura</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(sez2Motivazione)}</div></div>` : ''}
    </div>
    ` : ''}

${included('factors') ? `
    <!-- Sezione 5 - Fattori di Rischio Completi -->
    <div class="card">
      <div class="card-title">${numbers.get('factors')}. Lista di Controllo Fattori di Rischio (Allegato 12 LG 2015)</div>
      <table>
        <thead>
          <tr>
            <th style="width:85px;">Codice</th>
            <th>Fattore di Rischio (Allegato 12)</th>
            <th style="width:110px;text-align:center;">Esito</th>
            <th style="width:300px;">Note / Rilievo Motivazionale</th>
          </tr>
        </thead>
        <tbody>
          ${VRACU_SCHEMA.section5.map((group) => `
            <tr style="background:#e0effe;font-weight:700;"><td colspan="4" style="color:var(--brand-900);">${group.title}</td></tr>
            ${group.factors.map((item) => {
              const ans = data.frAnswers[item.code] || { risposta: 'NON_VERIFICATO', note: '' };
              const noteDisplay = ans.note || ((ans.risposta === 'NO' || ans.risposta === 'NA') ? 'Motivazione mancante' : (isUnverifiedState(ans.risposta) ? 'In attesa di verifica' : '—'));
              return `<tr>
                <td style="font-weight:700;color:var(--accent);">${item.code}</td>
                <td>${item.label}</td>
                <td style="text-align:center;">${getStatusBadge(ans.risposta || 'NON_VERIFICATO')}</td>
                <td style="font-size:11px;color:${ans.risposta === 'NO' ? '#b91c1c' : 'inherit'};">${formatHtmlMultiline(noteDisplay)}</td>
              </tr>`;
            }).join('')}
          `).join('')}
        </tbody>
      </table>
    </div>
    ` : ''}

${included('psa') ? `
    <!-- Valutazione del Rischio per Evento Pericoloso (ISTISAN 22/32 Tabella 6) -->
    <div class="card">
      <div class="card-title">${numbers.get('psa')}. VALUTAZIONE DEL RISCHIO PER EVENTO PERICOLOSO · ISTISAN 22/32 (TABELLA 6)</div>
      <div style="font-size:11px;color:var(--muted);margin-bottom:10px;">${formatHtmlMultiline(psaIntro)}</div>
      ${included('psa-details') ? `
      <table>
        <thead>
          <tr>
            <th>Sistema / Componente &amp; Pericolo</th>
            <th style="width:115px;text-align:center;">R Iniziale</th>
            <th>Misure Esistenti &amp; Validazione</th>
            <th style="width:115px;text-align:center;">R Rivalutato</th>
            <th>Azioni / Responsabile / Scadenza</th>
            <th style="width:125px;text-align:center;">Rischio Atteso</th>
          </tr>
        </thead>
        <tbody>
          ${(() => {
            const realNodes = (data.threeStageRiskNodes || []).filter((n) => !n?.isExample);
            if (realNodes.length === 0) {
              return `<tr><td colspan="6" style="text-align:center;color:var(--muted);font-style:italic;padding:14px;">${formatHtmlMultiline((matrixWaived(data) && matrixReason(data)) || rText('psa.notaVuota', REPORT_DEFAULT_TEXTS['psa.notaVuota']))}</td></tr>`;
            }
            return realNodes
              .map((n) => {
                const colorFor = (lvl: string) =>
                  lvl === 'ELEVATO' ? '#b91c1c' : lvl === 'ALTO' ? '#c2410c' : lvl === 'MEDIO' ? '#b45309' : lvl === 'BASSO' ? '#15803d' : '#475569';
                const c0 = colorFor(n.livelloIniziale);
                const cRes = colorFor(n.livelloRivalutato || n.livelloResiduo);
                const cPost = colorFor(n.livelloPostIntervento);
                const rRiv = n.rischioRivalutato !== undefined ? n.rischioRivalutato : n.rischioResiduo;
                const lvlRiv = n.livelloRivalutato || n.livelloResiduo;
                return `
            <tr>
              <td><strong>${htmlText(n.sistemaInteressato || n.nomeNodo)}</strong>${htmlText(n.componente ? ' · ' + n.componente : '')}<br><span style="font-size:10px;color:var(--muted);">${htmlText(n.pericolo ? n.pericolo + ' — ' : '')}${htmlText(n.eventoPericoloso || n.descrizionePericolo)}</span><br><span style="font-size:10px;color:#475569;">Evidenza: ${htmlText(n.evidenzaIniziale || 'Da integrare')}</span></td>
              <td style="text-align:center;font-weight:700;color:${c0};">${n.rischioIniziale !== null ? `${htmlText(n.rischioIniziale)}/25 (${htmlText(n.livelloIniziale)})` : 'Incompleto'}<br><span style="font-size:10px;font-weight:400;color:var(--muted);">${htmlText(n.probabilitaIniziale ?? '—')}×${htmlText(n.gravitaIniziale ?? '—')}</span></td>
              <td style="font-size:10px;"><strong>${htmlText(n.misuraControllo || '—')}</strong><br>Giudizio: ${htmlText(n.giudizioEfficaciaMisura || 'NON_VERIFICATA')} (${htmlText(n.ultimaVerificaMisura || 'data n.d.')})</td>
              <td style="text-align:center;font-weight:700;color:${cRes};">${rRiv !== null ? `${htmlText(rRiv)}/25 (${htmlText(lvlRiv)})` : 'Incompleto'}<br><span style="font-size:10px;font-weight:400;color:var(--muted);">${htmlText(n.probabilitaRivalutata ?? '—')}×${htmlText(n.gravitaRivalutata ?? '—')}</span></td>
              <td style="font-size:10px;">${htmlText(n.azioneMiglioramento || '—')}<br><span style="color:var(--muted);">Resp.: ${htmlText(n.responsabileMiglioramento || '—')} · Scad.: ${htmlText(n.scadenzaMiglioramento || '—')}</span></td>
              <td style="text-align:center;font-weight:700;color:${cPost};">${n.rischioPostIntervento !== null ? `${htmlText(n.rischioPostIntervento)}/25 (${htmlText(n.livelloPostIntervento)})` : '—'}<br><span style="font-size:9px;font-weight:400;color:var(--muted);">${n.rischioAttesoNonAncoraRaggiunto && n.rischioPostIntervento !== null ? 'Previsione non raggiunta' : ''}</span></td>
            </tr>
          `;
              })
              .join('');
          })()}
        </tbody>
      </table>
      ` : ''}
    </div>
    ` : ''}

${included('tmv') ? `
    <!-- Sezione 8-ter - Check-list Manutenzione TMV e Miscelatori -->
    ${(() => {
      const tmvEval = evaluateTmvMaintenance(data, thresholds);
      const tmvColor = tmvEval.rischioTmvLivello === 'ALTO' ? '#b91c1c' : tmvEval.rischioTmvLivello === 'MEDIO' ? '#b45309' : '#15803d';
      const tmvChecklist = data.tmvAudit?.checklist || {};
      const tmvDevices = data.tmvAudit?.devices || [];
      return `
    <div class="card">
      <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>${numbers.get('tmv')}. Check-list Manutenzione Valvole Termostatiche (TMV) e Miscelatori</span>
        <span style="color:${tmvColor};font-size:12px;">${tmvEval.rischioTmvLivello} · ${tmvEval.noCount} NO · ${tmvEval.criticalDevices} crit.</span>
      </div>
      <div style="font-size:11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;color:#1e293b;">
        <strong>Evidenze TMV per valutazione evento Terminali:</strong> ${htmlText(tmvEval.correlationSummary)}
      </div>
      ${tmvEval.presente === 'SI' ? `
      <table>
        <thead>
          <tr>
            <th style="width:70px;">Codice</th>
            <th>Verifica Manutentiva TMV / Miscelatori</th>
            <th style="width:90px;text-align:center;">Esito</th>
            <th>Note / Evidenze</th>
          </tr>
        </thead>
        <tbody>
          ${VRACU_SCHEMA.tmvChecklist.map((def) => {
            const st = tmvChecklist[def.id];
            const ans = st?.risposta || 'NON_VERIFICATO';
            return `<tr>
              <td style="font-weight:700;font-variant-numeric:tabular-nums;">${def.code}</td>
              <td><strong>${def.title}</strong></td>
              <td style="text-align:center;font-weight:700;color:${ans === 'NO' ? '#b91c1c' : ans === 'SI' ? '#15803d' : '#475569'};">${htmlText(ans)}</td>
              <td style="font-size:11px;color:var(--muted);">${htmlText(st?.note || '-')}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      ${tmvDevices.length > 0 ? `
      <div style="margin-top:12px;">
        <div style="font-weight:700;font-size:11px;margin-bottom:6px;">Dispositivi TMV Censiti (${tmvDevices.length}):</div>
        <table>
          <thead>
            <tr>
              <th>Ubicazione</th>
              <th style="width:70px;">T ACS</th>
              <th style="width:70px;">T AFS</th>
              <th style="width:80px;">T Misc.</th>
              <th style="width:80px;">Tratto valle</th>
              <th style="width:90px;text-align:center;">Esito</th>
            </tr>
          </thead>
          <tbody>
            ${tmvDevices.map((d, i) => {
              const ev = tmvEval.deviceEvaluations[i];
              return `<tr>
                <td style="font-weight:600;">${htmlText(d.ubicazione || '-')}</td>
                <td>${htmlText(d.tempAcsMonteC ? d.tempAcsMonteC + ' °C' : '-')}</td>
                <td>${htmlText(d.tempAfsMonteC ? d.tempAfsMonteC + ' °C' : '-')}</td>
                <td>${htmlText(d.tempMiscelataC ? d.tempMiscelataC + ' °C' : '-')}</td>
                <td>${htmlText(d.lunghezzaTrattoValleM ? d.lunghezzaTrattoValleM + ' m' : '-')}</td>
                <td style="text-align:center;font-weight:700;">${htmlText(ev?.esito || '-')}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : ''}
      ` : `<div style="font-size:11px;color:var(--muted);font-style:italic;">Stato TMV: ${htmlText(tmvEval.rischioTmvLabel)}${htmlText(data.tmvAudit?.naMotivo ? ' — ' + data.tmvAudit.naMotivo : '')}</div>`}
    </div>`;
    })()}
    ` : ''}

${included('temperatures') ? `
    <!-- Sezione 8.1 - Misure Temperature -->
    <div class="card">
      <div class="card-title">${numbers.get('temperatures')}. Rilievi Termici ai Punti di Controllo</div>
      <table>
        <thead>
          <tr>
            <th>Punto di Controllo (Edificio - Piano - Locale - Terminale)</th>
            <th style="width:80px;">T ACS (°C)</th>
            <th style="width:80px;">T AFS (°C)</th>
            <th style="width:90px;">Tempo Scorr.</th>
            <th style="width:70px;">Ora</th>
            <th style="width:90px;">Esito ACS</th>
            <th style="width:90px;">Esito AFS</th>
          </tr>
        </thead>
        <tbody>
          ${data.temperatureRows.filter((r) => r.puntoControllo || r.tempAcs || r.tempAfs).map((r) => `
            <tr>
              <td style="font-weight:600;">${htmlText(r.puntoControllo || '-')}</td>
              <td style="font-weight:700;color:${tempColor(r, 'ACS')};">${htmlText(r.tempAcs ? r.tempAcs + ' °C' : '-')}</td>
              <td style="font-weight:700;color:${tempColor(r, 'AFS')};">${htmlText(r.tempAfs ? r.tempAfs + ' °C' : '-')}</td>
              <td>${htmlText(r.tempoScorrimento || '-')}</td>
              <td>${htmlText(r.oraRilievo || '-')}</td>
              <td>${tempLabel(r, 'ACS')}</td>
              <td>${tempLabel(r, 'AFS')}</td>
            </tr>
          `).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Nessuna misura termica registrata</td></tr>'}
        </tbody>
      </table>
    </div>
    ` : ''}

${included('disinfection') ? `
    <!-- Sezione 8.4 Cinetica di Disinfezione (se inclusa) -->
    ${data.disinfectionKinetics?.includiNelReport ? `
    <div class="card">
      <div class="card-title">${numbers.get('disinfection')}. CINETICA DI DISINFEZIONE (c × t) E PARAMETRI CHIMICO-FISICI</div>
      <div class="grid-3" style="margin-bottom:12px;">
        <div class="info-item"><div class="info-label">Agente Disinfettante</div><div class="info-val">${htmlText(data.disinfectionKinetics.agenteDisinfettante)}</div></div>
        <div class="info-item"><div class="info-label">Concentrazione Residuo c</div><div class="info-val">${kinetic(data.disinfectionKinetics.concentrazioneResiduo, 'mg/L')}</div></div>
        <div class="info-item"><div class="info-label">Tempo di Contatto t</div><div class="info-val">${kinetic(data.disinfectionKinetics.tempoContattoMinuti, 'min')}</div></div>
        <div class="info-item"><div class="info-label">Prodotto c × t</div><div class="info-val font-bold">${data.disinfectionKinetics.datiMancanti ? 'Non determinabile' : `${htmlText(data.disinfectionKinetics.prodottoCt)} mg·min/L`}</div></div>
        <div class="info-item"><div class="info-label">pH Rilevato</div><div class="info-val">${kinetic(data.disinfectionKinetics.phRilevato, '')}</div></div>
        <div class="info-item"><div class="info-label">Temperatura Acqua</div><div class="info-val">${kinetic(data.disinfectionKinetics.temperaturaAcqua, '°C')}</div></div>
        <div class="info-item"><div class="info-label">Frazione Attiva HClO</div><div class="info-val font-bold">${data.disinfectionKinetics.datiMancanti ? 'Non determinabile' : `${htmlText(data.disinfectionKinetics.frazioneAcidoIpoclorosoPercentuale)}%`}</div></div>
        <div class="info-item"><div class="info-label">Stato Efficacia Trattamento</div><div class="info-val" style="color:${data.disinfectionKinetics.datiMancanti ? '#475569' : data.disinfectionKinetics.condizioneInefficaciaRilevata ? '#b91c1c' : '#15803d'};font-weight:700;">${data.disinfectionKinetics.datiMancanti ? 'NON DETERMINABILE' : data.disinfectionKinetics.condizioneInefficaciaRilevata ? 'NON IDONEO / CRITICO' : 'CONFORME'}</div></div>
      </div>
      ${data.disinfectionKinetics.condizioneInefficaciaRilevata ? `
        <div style="background:#fee2e2;border:1px solid #f87171;color:#991b1b;padding:8px 12px;border-radius:6px;font-size:11px;margin-bottom:8px;">
          <strong>Segnalazione Inefficacia:</strong> ${htmlText(data.disinfectionKinetics.motivazioneInefficacia)}
        </div>
      ` : ''}
      <div style="font-size:11px;color:var(--muted);font-style:italic;"><strong>Raccomandazione:</strong> ${formatHtmlMultiline(rText('sez84.raccomandazione', data.disinfectionKinetics.raccomandazioneAzione || ''))}</div>
    </div>` : ''}
    ` : ''}

${included('sampling') ? `
    <!-- Campionamenti Legionella, Prevalenza del Lotto e Piombo -->
    <div class="card">
      <div class="card-title">${numbers.get('sampling')}. ${inReports ? 'Punti di Prelievo e Referti' : 'Punti di Prelievo e Prevalenza del Lotto'}</div>
      ${inReports ? `<p style="font-size:11px;margin:0 0 10px;">${htmlText(labReportsText(data))}</p>` : ''}
      ${included('sampling-plan') ? `
      ${(() => {
        const sp = calculateSamplingPointsPlan(data, thresholds);
        if (sp.configurazioneIncompleta) {
          return `<div style="font-size:11px;background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:8px 10px;margin-bottom:10px;color:#78350f;">
            <strong>Piano di campionamento incompleto:</strong> configurazione impiantistica Sez. 3 non confermata (${htmlText(sp.campiConfigurazioneIncompleti.join('; '))}). Nessun minimo forzato automaticamente.
          </div>`;
        }
        return `<div style="font-size:11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;color:#1e293b;">
          <strong>Piano di campionamento (distinto dai prelievi eseguiti):</strong> Minimo da fonte <strong>${sp.totaleMinimoNormativo}</strong> · Raccomandati LG <strong>${sp.totaleRaccomandatoAggiuntivo}</strong> · Aggiuntivi tecnico <strong>${sp.totaleAggiuntiviTecnico}</strong>${sp.totaleEsclusi > 0 ? ` · Esclusi motivati <strong>${sp.totaleEsclusi}</strong>` : ''} · Piano attivo <strong>${sp.totalePianificatiAttivi}</strong> punti (ACS: ${sp.totaleAcs}, AFS: ${sp.totaleAfs}, Speciali: ${sp.totaleImpiantiSpeciali}) · Campioni realmente prelevati: <strong>${sp.campioniRealmentePrelevati}</strong> · Frequenza indicativa: <strong>${htmlText(sp.frequenzaMonitoraggio)}</strong>${sp.puntiPiomboConsigliati > 0 ? ` · Piombo (Pb) indicativo: <strong>${sp.puntiPiomboConsigliati}</strong> punti` : ''}
        </div>`;
      })()}
      ` : ''}
      ${included('sampling-points') ? `
      <div style="font-size:11px;color:var(--muted);margin-bottom:10px;">
        Laboratorio incaricato: <strong>${htmlText(data.legionellaHeader?.laboratorio || 'Non indicato')}</strong> · Data consegna: <strong>${htmlText(data.legionellaHeader?.dataConsegna || '-')}</strong> · Rapporti attesi: <strong>${htmlText(data.legionellaHeader?.rapportiAttesiEntro || '-')}</strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>Punto di Prelievo (Edificio - Piano - Locale - Terminale)</th>
            <th style="width:70px;">Circuito</th>
            <th style="width:110px;">Prelievo</th>
            <th style="width:160px;">Parametro Ricercato</th>
            ${inReports ? '' : `<th style="width:110px;">Valore Rilevato</th>
            <th style="width:110px;">Limite Rif.</th>
            <th style="width:100px;text-align:center;">Esito</th>`}
          </tr>
        </thead>
        <tbody>
          ${(() => {
            const defaultLegLim = getDefaultLegionellaLimit(
              data.structure?.tabellaRiferimento || 'TABELLA_6',
              data.structure?.repartiCriticiPartoAcqua,
              undefined,
              data.structure?.legionellaMetodoLoDUfcL ?? null
            );
            const rows = data.legionellaRows.filter((r) => r.puntoPrelievo);
            if (rows.length === 0) {
              return `<tr><td colspan="${inReports ? 4 : 7}" style="text-align:center;color:var(--muted);">Nessun punto di prelievo registrato</td></tr>`;
            }
            return rows.map((r) => {
              const lim = r.limiteRiferimento || defaultLegLim;
              const derived = evaluateSampleConformity(r.valoreRilevato || '', lim, false, undefined, {
                lod: r.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
              });
              const bg = derived === 'conforme' ? '#dcfce7' : derived === 'superamento' ? '#fee2e2' : derived === 'verifica_manuale' ? '#fef3c7' : '#f1f5f9';
              const fg = derived === 'conforme' ? '#15803d' : derived === 'superamento' ? '#b91c1c' : derived === 'verifica_manuale' ? '#92400e' : '#475569';
              const lbl = derived === 'conforme' ? 'CONFORME' : derived === 'superamento' ? 'SUPERAMENTO' : derived === 'verifica_manuale' ? 'VERIFICA MANUALE' : 'IN ATTESA';
              return `
                <tr>
                  <td style="font-weight:600;">${htmlText(r.puntoPrelievo)}</td>
                  <td>${htmlText(r.circuito || '-')}</td>
                  <td>${htmlText(r.tipologiaPrelievo || '-')}</td>
                  <td style="font-weight:600;color:var(--accent);">${htmlText(r.parametroRicercato || 'L_PNEUMOPHILA_SG1')}</td>
                  ${inReports ? '' : `<td style="font-weight:700;font-variant-numeric:tabular-nums;">${htmlText(r.valoreRilevato || 'In analisi')}</td>
                  <td>${htmlText(lim)}</td>
                  <td style="text-align:center;">
                    <span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${bg};color:${fg};">
                      ${lbl}
                    </span>
                  </td>`}
                </tr>
              `;
            }).join('');
          })()}
        </tbody>
      </table>
      ` : ''}
      ${included('sampling-interpretation') && !inReports ? `
      ${(() => {
        const multiEval = evaluateAnalyticalResultsForSurvey(data, thresholds);
        const allEvals = [multiEval.valutazionePrincipale, ...multiEval.valutazioniSecondarie];
        return allEvals.map((ev) => {
          const badgeBg = ev.severitaEsito === 'CRITICO' ? '#fee2e2' : ev.severitaEsito === 'VALUTAZIONE_MANUALE' ? '#fef3c7' : ev.severitaEsito === 'AZIONE_RICHIESTA' || ev.severitaEsito === 'ATTENZIONE' ? '#ffedd5' : ev.severitaEsito === 'CONFORME' ? '#dcfce7' : '#f1f5f9';
          const badgeFg = ev.severitaEsito === 'CRITICO' ? '#b91c1c' : ev.severitaEsito === 'VALUTAZIONE_MANUALE' ? '#92400e' : ev.severitaEsito === 'AZIONE_RICHIESTA' || ev.severitaEsito === 'ATTENZIONE' ? '#c2410c' : ev.severitaEsito === 'CONFORME' ? '#15803d' : '#475569';
          return `<div style="margin-top:12px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
              <strong>${htmlText(ev.tabellaTitolo)} · ${htmlText(ev.fasciaLabel)}</strong>
              <span style="padding:2px 8px;border-radius:4px;font-weight:700;background:${badgeBg};color:${badgeFg};">${ev.severitaEsito}</span>
            </div>
            <div style="margin-bottom:6px;">
              Validi: <strong>${ev.numeroCampioniValidi}/${ev.numeroCampioniTotali}</strong> · Positivi: <strong>${ev.numeroCampioniPositivi} (${ev.percentualePositivita.toFixed(1)}%)</strong> · Casi: <strong>${htmlText(ev.presenzaCasi)}</strong> · Conferma: <strong>${htmlText(ev.confermaRisultato)}</strong>
            </div>
            <div style="margin-bottom:6px;">${htmlText(ev.esitoInterpretazione)}</div>
            ${ev.valutazioneProvvisoria && ev.datiMancanti.length > 0 ? `<div style="background:#fffbeb;border:1px solid #f59e0b;color:#78350f;padding:6px 8px;border-radius:4px;margin-bottom:6px;"><strong>Valutazione provvisoria (${ev.statoValutazione}) — dati mancanti o non verificati:</strong> ${htmlText(ev.datiMancanti.join(' · '))}</div>` : ''}
            ${ev.richiedeValutazioneManuale && ev.motivoValutazioneManuale ? `<div style="background:#fef3c7;border:1px solid #f59e0b;color:#92400e;padding:6px 8px;border-radius:4px;margin-bottom:6px;"><strong>Valutazione manuale richiesta:</strong> ${htmlText(ev.motivoValutazioneManuale)}</div>` : ''}
            ${ev.vascaDettaglio ? `
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;">
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>1. Verifica misure di controllo:</strong> ${htmlText(ev.vascaDettaglio.verificaMisureControllo.join(' '))}</div>
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>2. Necessità ricampionamento:</strong> ${htmlText(ev.vascaDettaglio.necessitaRicampionamento.dettaglio)}</div>
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>3. Revisione valutazione:</strong> ${htmlText(ev.vascaDettaglio.necessitaRevisioneValutazione.dettaglio)}</div>
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>4. Sospensione e gestione qualificata:</strong> ${htmlText(ev.vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio)}</div>
              </div>
            ` : (ev.azioniControllo.length > 0 ? `<ul style="margin:4px 0 4px 16px;">${ev.azioniControllo.map((a) => `<li>${htmlText(a)}</li>`).join('')}</ul>` : '')}
            ${(ev.avvisiSogliaInterna?.length ?? 0) > 0 ? `<div style="background:var(--brand-50);border:1px solid var(--brand-200);color:var(--brand-900);padding:6px 8px;border-radius:6px;margin-top:6px;"><strong>Avvisi interni di allerta gestionale (Livello C · non modificano la classificazione LG 2015):</strong> ${(ev.avvisiSogliaInterna || []).map((a) => `${htmlText(a.puntoPrelievo)}: ${htmlText(a.valoreOriginale)} (soglia interna ${htmlText(a.sogliaInternaLabel)})`).join('; ')}</div>` : ''}
            ${ev.avvertenze.length > 0 ? `<div style="color:#92400e;margin-top:4px;"><strong>Avvertenze:</strong> ${htmlText(ev.avvertenze.join(' · '))}</div>` : ''}
            <div style="color:var(--muted);margin-top:4px;font-size:10px;">${htmlText(ev.riferimentoNormativo)}</div>
          </div>`;
        }).join('');
      })()}
      ` : ''}

    </div>
    ` : ''}

${included('lead') ? `
      ${(() => {
        const populatedLead = (data.leadRows || []).filter(isDocumentedLeadSample);
        if (populatedLead.length === 0) return '';
        const leadAssessment = calculateLeadAssessment(populatedLead, {
          referenceDate: data.general?.dataSopralluogo
        });
        return `
      <div class="card">
        <div style="font-weight:700;font-size:12px;color:#78350f;margin-bottom:4px;text-transform:uppercase;">
          ${numbers.get('lead')}. Campionamento Piombo (Pb) a Primo Getto (${leadAssessment.criterioNormativo.versione})
        </div>
        <div style="font-size:11px;color:#78350f;margin-bottom:8px;">
          Criterio normativo applicabile: <strong>${leadAssessment.criterioNormativo.etichettaLimite}</strong> (${leadAssessment.criterioNormativo.periodoApplicabilita} · ${leadAssessment.criterioNormativo.fonte})
        </div>
        <table>
          <thead>
            <tr>
              <th style="background:#92400e;border-color:#78350f;">Punto di Prelievo (Edificio - Piano - Locale - Rubinetto)</th>
              <th style="width:70px;background:#92400e;border-color:#78350f;">Circuito</th>
              <th style="width:110px;background:#92400e;border-color:#78350f;">Ristagno</th>
              <th style="width:120px;background:#92400e;border-color:#78350f;">Valore (µg/L)</th>
              <th style="width:100px;background:#92400e;border-color:#78350f;">Limite</th>
              <th style="width:110px;text-align:center;background:#92400e;border-color:#78350f;">Conformità</th>
              <th style="background:#92400e;border-color:#78350f;">Note & Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${populatedLead.map((r) => {
              const lim = r.limiteUgL || `${leadAssessment.criterioNormativo.valoreParametricoUgL} µg/L`;
              const derivedPb = evaluateSampleConformity(r.valoreRilevatoUgL || '', lim, true, undefined, {
                lod: r.metodoLoDUgL ?? null,
                loq: r.metodoLoQUgL ?? null,
                referenceDate: r.dataPrelievo || data.general?.dataSopralluogo
              });
              const bg = derivedPb === 'conforme' ? '#dcfce7' : derivedPb === 'superamento' ? '#fee2e2' : derivedPb === 'verifica_manuale' ? '#fef3c7' : '#f1f5f9';
              const fg = derivedPb === 'conforme' ? '#15803d' : derivedPb === 'superamento' ? '#b91c1c' : derivedPb === 'verifica_manuale' ? '#92400e' : '#475569';
              const lbl = inReports ? 'VEDI REFERTO' : derivedPb === 'conforme' ? 'CONFORME' : derivedPb === 'superamento' ? 'SUPERAMENTO' : derivedPb === 'verifica_manuale' ? 'VERIFICA MANUALE' : 'IN ATTESA';
              return `
              <tr>
                <td style="font-weight:600;">${htmlText(r.puntoPrelievo || '-')}</td>
                <td>${htmlText(r.circuito || 'AFS')}</td>
                <td>${htmlText(r.tempoRistagnoOre || '—')}</td>
                <td style="font-weight:700;color:${fg};">${htmlText(r.valoreRilevatoUgL || (inReports ? 'Nel referto allegato' : 'In attesa'))}</td>
                <td>${htmlText(lim)}</td>
                <td style="text-align:center;">
                  <span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${bg};color:${fg};">
                    ${lbl}
                  </span>
                </td>
                <td style="font-size:11px;color:var(--muted);">${htmlText(r.noteAzioni || '-')}</td>
              </tr>
              `;
            }).join('')}
          </tbody>
        </table>
        ${leadAssessment.avvertenze.length > 0 ? `<div style="font-size:11px;color:#92400e;margin-top:6px;"><strong>Avvertenze Piombo:</strong> ${htmlText(leadAssessment.avvertenze.join(' · '))}</div>` : ''}
      </div>
      `;
      })()}
    ` : ''}

${(numbers.has('sampling') || numbers.has('lead')) && !!sez88Nota ? `
      ${sez88Nota ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Nota Integrativa Campionamento</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(sez88Nota)}</div></div>` : ''}
    ` : ''}

${included('photos') ? `
    <!-- Documentazione Fotografica -->
    ${data.photos && data.photos.length > 0 ? `
    <div class="card">
      <div class="card-title">${numbers.get('photos')}. DOCUMENTAZIONE FOTOGRAFICA DI SOPRALLUOGO (${data.photos.length} Scatti)</div>
      <div class="photo-grid">
        ${data.photos.map((p) => {
          const photoSrc = embeddedImage(p.dataUrl);
          return `
          <div class="photo-card">
            ${photoSrc ? `<img src="${photoSrc}" alt="${htmlText(p.caption || 'Foto rilievo')}">` : '<div class="photo-caption">Immagine non disponibile</div>'}
            <div class="photo-caption">
              <div style="font-weight:700;color:var(--primary);margin-bottom:2px;">${htmlText(p.componentLabel || 'Rilievo')}</div>
              <div>${htmlText(p.caption || 'Nessuna didascalia')}</div>
              <div style="font-size:10px;color:var(--muted);margin-top:4px;">${htmlText(p.timestamp || '')}</div>
            </div>
          </div>
        `;
        }).join('')}
      </div>
    </div>` : ''}
    ` : ''}

${included('actions') ? `
    <!-- Azioni Correttive Selezionate -->
    <div class="card">
      <div class="card-title">${numbers.get('actions')}. CRITICITÀ E PIANO DI INTERVENTO</div>
      ${cards.length ? `
      <table style="margin-bottom:14px;">
        <thead><tr><th style="width:60px;">Scheda</th><th>Criticità</th><th style="width:90px;">Gravità</th><th style="width:170px;">Gestione</th></tr></thead>
        <tbody>${cards.map((c) => `
          <tr><td style="font-weight:700;">${c.id}</td>
            <td><div style="font-weight:700;">${htmlText(c.titolo)}</div><div style="font-size:11px;color:var(--muted);">${htmlText(c.rilievi.map((f) => findingCode(f) || f.label.match(/\((Sez\. [^)]+)\)$/)?.[1] || '').filter(Boolean).join(' · '))}</div></td>
            <td>${SEVERITY_LABEL[c.gravita]}</td>
            <td>${htmlText([...c.azioni.map((a) => a.id), ...c.mitigate.map((a) => a.id + ' (mitigante)'), ...(c.gestita ? [] : ['Da gestire'])].join(' · '))}</td></tr>`).join('')}
        </tbody>
      </table>` : ''}
      ${actions.length > 0 ? `
      <table>
        <thead>
          <tr>
            <th style="width:100px;">Codice</th>
            <th>Azione Correttiva / Motivazione</th>
            <th style="width:110px;">Priorità</th>
            <th style="width:150px;">Responsabile</th>
            <th style="width:120px;">Scadenza</th>
          </tr>
        </thead>
        <tbody>
          ${actions.map((act) => `
            <tr>
              <td style="font-weight:700;font-variant-numeric:tabular-nums;">${htmlText(act.id)}</td>
              <td>
                <div style="font-weight:700;">${isMitigating(act, findings) ? 'Misura mitigante · ' : ''}${htmlText(act.title)}</div>
                ${act.description && act.description !== act.title ? `<div style="font-size:11px;color:var(--muted);margin-top:2px;">${htmlText(act.description)}</div>` : ''}
                ${act.findingRefs?.length ? `<div style="font-size:11px;margin-top:4px;">${formatHtmlMultiline(reportActionFindingText(act))}</div>` : ''}
              </td>
              <td style="font-weight:600;">${htmlText(act.priorita)}</td>
              <td>${htmlText((act.responsabile || '-'))}</td>
              <td>${htmlText((act.scadenza || '-'))}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      ${azioniNotaPiano ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Nota Integrativa Piano d'Intervento</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(azioniNotaPiano)}</div></div>` : ''}` : `
      <div style="font-size:12px;color:var(--muted);font-style:italic;padding:8px 0;">
        ${formatHtmlMultiline(azioniNotaVuota)}
      </div>`}
    </div>
    ` : ''}

${included('components') ? `
    <!-- Sezione 9 - Sintesi per Componente -->
    ${(() => {
      const visibleSez9 = VRACU_SCHEMA.section9.filter((comp) => {
        const st = data.sez9Components?.[comp.id];
        return st && st.esito && st.esito !== 'non_presente';
      });
      if (visibleSez9.length === 0) return '';
      return `
    <div class="card">
      <div class="card-title">${numbers.get('components')}. Sintesi per Componente (Stato di fatto vs Stato corretto — Cap. 8 VRACU)</div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${visibleSez9
          .map((comp) => {
            const st = data.sez9Components[comp.id];
            const fallbackStato =
              st.statoDiFatto ||
              (st.esito === 'rilevato'
                ? 'Rilievo conforme agli standard prescritti.'
                : 'Stato di fatto non ancora compilato.');
            const statoText = rText(`sez9.statoDiFatto.${comp.id}`, fallbackStato);
            return `
          <div class="info-item">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
              <strong style="font-size:12px;color:var(--primary);text-transform:uppercase;">${escapeHtmlText(comp.title)}</strong>
              <span style="font-size:10px;font-weight:700;text-transform:uppercase;background:#e2e8f0;color:#1e293b;padding:2px 6px;border-radius:4px;">${escapeHtmlText(st.esito)}</span>
            </div>
            <div style="font-size:11px;color:var(--muted);font-style:italic;margin-bottom:6px;"><strong>Stato corretto:</strong> ${escapeHtmlText(comp.statoCorretto)}</div>
            <div style="font-size:12px;color:var(--text);background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;"><strong>Stato di fatto rilevato:</strong> ${formatHtmlMultiline(statoText)}</div>
          </div>`;
          })
          .join('')}
      </div>
    </div>`;
    })()}
    ` : ''}

${included('closure') ? `
    <!-- Sezione 10 - Firme -->
    <div class="card">
      <div class="card-title">${numbers.get('closure')}. Chiusura, Firme e Presa d'Atto</div>
      ${
        included('closure-notes') && annotazioniFinali.trim()
          ? `<div class="info-item" style="margin-bottom:14px;">
              <div class="info-label">Annotazioni Conclusive del Valutatore</div>
              <div class="info-val" style="font-weight:500;margin-top:4px;">${formatHtmlMultiline(annotazioniFinali)}</div>
            </div>`
          : ''
      }
      ${included('closure-signatures') ? `
      <div class="grid-2">
        <div class="info-item">
          <div class="info-label">Tecnico Incaricato</div>
          <div class="info-val">${escapeHtmlText(data.firme.tecnicoNome || data.general.tecnico || '-')}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:4px;">Data: ${escapeHtmlText(data.firme.tecnicoData || '-')}</div>
          ${technicianSignature ? `<div style="margin-top:8px;"><img src="${technicianSignature}" style="max-height:60px;border:1px solid #ccc;border-radius:4px;background:#fff;" alt="Firma Tecnico"></div>` : ''}
        </div>
        <div class="info-item">
          <div class="info-label">Referente in Sito (Presa d'Atto)</div>
          <div class="info-val">${escapeHtmlText(data.firme.referenteNome || data.general.referente || '-')}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:4px;">Data: ${escapeHtmlText(data.firme.referenteData || '-')}</div>
          ${contactSignature ? `<div style="margin-top:8px;"><img src="${contactSignature}" style="max-height:60px;border:1px solid #ccc;border-radius:4px;background:#fff;" alt="Firma Referente"></div>` : ''}
        </div>
      </div>
      ` : ''}
    </div>
    ` : ''}

    ${congruence ? `
    <div class="card" id="report-congruence">
      <div class="card-title">${numbers.get('congruence')}. ${htmlText(congruence.title)}</div>
      ${included('congruence-table') ? `
      <table>
        <thead><tr>${congruence.headers.map(text => `<th>${htmlText(text)}</th>`).join('')}</tr></thead>
        <tbody>${congruence.rows.map(row => `<tr>${row.map(text => `<td>${htmlText(text)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
      ` : ''}
      ${included('congruence-trace') ? `
      <h3>Tracciabilità dei controlli automatici</h3>
      <p>Regole ${htmlText(congruence.ruleset)}</p>
      <ul>${congruence.checks.map(text => `<li>${htmlText(text)}</li>`).join('')}</ul>
      ` : ''}
    </div>` : ''}

    <div style="text-align:center;font-size:11px;color:var(--muted);padding:12px 0 24px;">
      ${formatHtmlMultiline(footerText)}
    </div>
  </div>
  <script>document.getElementById('print-report').addEventListener('click', () => window.print());</script>
</body>
</html>`;
}

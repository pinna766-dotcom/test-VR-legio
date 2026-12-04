import { VracuChecklistData, RiskEvaluation, DiagnosticIssue } from './vracu.types';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import {
  calculateLeadAssessment,
  calculateSamplingPointsPlan,
  evaluateAnalyticalResultsForSurvey,
  evaluateSampleConformity,
  evaluateStructurePriorityClassification,
  evaluateTmvMaintenance,
  formatFourStateLabel,
  formatLeadPipeLabel,
  getDefaultLegionellaLimit,
  isUnverifiedState
} from './vracu.logic';
import {
  escapeHtmlText,
  formatHtmlMultiline,
  REPORT_DEFAULT_TEXTS,
  resolveReportText
} from './vracu.report-text';

export function generateStandaloneHtml(
  data: VracuChecklistData,
  riskAf: RiskEvaluation,
  riskAc: RiskEvaluation,
  riskTc: RiskEvaluation,
  riskIa: RiskEvaluation,
  riskOther: RiskEvaluation,
  diagnosticIssues: DiagnosticIssue[],
  thresholds = DEFAULT_ALERT_THRESHOLDS
): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const na = data.naMotivi || {};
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
  const sez88Nota = rText('sez88.notaCampionamento', '').trim();
  const azioniNotaVuota = rText('azioni.notaVuota', REPORT_DEFAULT_TEXTS['azioni.notaVuota']);
  const azioniNotaPiano = rText('azioni.notaPiano', '').trim();
  const annotazioniFinali = rText('sez10.annotazioni', data.annotazioniLibere || '');
  const footerText = rText('footer.text', REPORT_DEFAULT_TEXTS['footer.text']);

  const getRiskBadge = (r: RiskEvaluation) => {
    if (r.level === 'NON_VALUTABILE') {
      return `<span style="background:#f1f5f9;color:#475569;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">NON VERIFICATO</span>`;
    }
    if (r.level === 'NON_PRESENTE') {
      return `<span style="background:#f1f5f9;color:#475569;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">${r.levelLabel.toUpperCase()}</span>`;
    }
    if (r.level === 'VERDE') {
      return `<span style="background:#dcfce7;color:#15803d;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">LIVELLO 1/3 — VERDE (Basso)</span>`;
    }
    if (r.level === 'GIALLO') {
      return `<span style="background:#fef9c3;color:#a16207;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">LIVELLO 2/3 — GIALLO (Medio)</span>`;
    }
    return `<span style="background:#fee2e2;color:#b91c1c;padding:4px 8px;border-radius:6px;font-weight:700;font-size:12px;">LIVELLO 3/3 — ROSSO (Elevato)</span>`;
  };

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
  <title>Fascicolo VRACU — ${data.general.denominazione || 'Sopralluogo Tecnico'}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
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
        <button class="btn" onclick="window.print()">Stampa / Salva in PDF</button>
      </div>
    </div>

    <!-- Header Box -->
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

    <!-- Sezione 1 - GIDI (Gestore Distribuzione Idrica Interna) -->
    <div class="card" style="border-left: 4px solid var(--accent);">
      <div class="card-title">
        <span>SOGGETTO RESPONSABILE: GIDI (D.Lgs. 18/2023 e D.Lgs. 102/2025)</span>
        <span style="font-size:11px;background:var(--brand-50);color:var(--accent);border:1px solid var(--brand-200);padding:2px 8px;border-radius:4px;font-weight:700;">Art. 9 D.Lgs. 18/2023</span>
      </div>
      <div class="grid-3">
        <div class="info-item"><div class="info-label">Referente GIDI Designato</div><div class="info-val">${data.general.gidi?.denominazioneReferente || 'Non formalizzato'}</div></div>
        <div class="info-item"><div class="info-label">Recapito Telefonico</div><div class="info-val">${data.general.gidi?.recapito || '-'}</div></div>
        <div class="info-item"><div class="info-label">Email / PEC</div><div class="info-val">${data.general.gidi?.emailPec || '-'}</div></div>
        <div class="info-item"><div class="info-label">Codice Fiscale / P.IVA</div><div class="info-val">${data.general.gidi?.cfPiva || '-'}</div></div>
        <div class="info-item"><div class="info-label">Ruolo Formale</div><div class="info-val">${data.general.gidi?.ruoloNomina || '-'}</div></div>
        <div class="info-item"><div class="info-label">Estremi Atto di Nomina</div><div class="info-val">${data.general.gidi?.attoNomina || '-'}</div></div>
      </div>
      ${sez1Nota ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Nota Integrativa Sezione 1</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(sez1Nota)}</div></div>` : ''}
    </div>

    <!-- Sezione 6 - Livelli di Rischio Sintesi -->
    <div class="card">
      <div class="card-title">
        <span>SEZIONE 6 · Sintesi dei Livelli di Rischio Impiantistici (Allegato 12 LG 7/5/2015)</span>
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
            Codici NO: [${item.ev.noCodes.join(', ') || 'Nessuno'}]
          </div>
          ${
            item.ev.provisionalLevelLabel
              ? `<div style="font-size:10px;color:#92400e;margin-top:3px;"><strong>Livello provvisorio:</strong> ${item.ev.provisionalLevelLabel}</div>`
              : ''
          }
          ${
            item.ev.definitiveLevelImpossible && item.ev.definitiveLevelImpossibleReason
              ? `<div style="font-size:10px;color:#334155;margin-top:3px;">${item.ev.definitiveLevelImpossibleReason}</div>`
              : ''
          }
        </div>`
          )
          .join('')}
        <div class="info-item">
          <div class="info-label">Diagnostica Congruenza</div>
          <div style="margin-top:4px;font-weight:700;color:${diagnosticIssues.some((i) => i.severity === 'ERROR') ? '#b91c1c' : '#15803d'};">
            ${diagnosticIssues.some((i) => i.severity === 'ERROR') ? 'Rilevate incongruenze da sanare' : 'Tutti i controlli superati'}
          </div>
          <div style="font-size:11px;color:var(--muted);margin-top:6px;">${diagnosticIssues.length} segnalazioni registrate</div>
        </div>
      </div>
    </div>

    <!-- Sezione 1 & 2 Dati Generali e Struttura -->
    <div class="card">
      <div class="card-title">SEZIONI 1 & 2 · Dati Descrittivi della Struttura e ReMaF</div>
      <div class="grid-3">
        <div class="info-item"><div class="info-label">Tipologia Struttura</div><div class="info-val">${priorityInfo.tipologiaStrutturaLabel}</div></div>
        <div class="info-item"><div class="info-label">Classe Normativa (All. VIII)</div><div class="info-val">${priorityInfo.classeLabel} · ${priorityInfo.confermataDaTecnico ? 'Verificata' : 'Da confermare'}</div></div>
        <div class="info-item"><div class="info-label">Riferimento & Obblighi</div><div class="info-val">${priorityInfo.riferimentoNormativo}<br/><span style="font-size:11px;font-weight:500;">Obblighi: ${priorityInfo.obblighiApplicabili.join('; ') || '—'}${priorityInfo.raccomandazioni.length > 0 ? ' · Raccomandazioni: ' + priorityInfo.raccomandazioni.join('; ') : ''}${priorityInfo.condizioniParticolari.length > 0 ? ' · Condizioni particolari: ' + priorityInfo.condizioniParticolari.join(' ') : ''}</span></div></div>
        <div class="info-item"><div class="info-label">Tabella / Ambito LG 2015</div><div class="info-val">${data.structure.tabellaRiferimento || 'Determinata da impianto'}</div></div>
        <div class="info-item"><div class="info-label">Locali Sanitari in non Sanitario</div><div class="info-val">${data.structure.localiSanitariInImmobile === 'SI' ? 'Sì: ' + (data.structure.localiSanitariQuali || '—') : formatFourStateLabel(data.structure.localiSanitariInImmobile, na['localiSanitariInImmobile'])}</div></div>
        <div class="info-item"><div class="info-label">Periodo di Esercizio</div><div class="info-val">${data.structure.periodoEsercizio === 'annuale' ? 'Annuale' : data.structure.periodoEsercizio === 'stagionale' ? `Stagionale (${data.structure.stagionaleDa || '—'} - ${data.structure.stagionaleA || '—'})` : formatFourStateLabel(data.structure.periodoEsercizio, na['periodoEsercizio'])}</div></div>
        <div class="info-item"><div class="info-label">Valutazione Rischio Precedente</div><div class="info-val">${formatFourStateLabel(data.structure.valutazioneEffettuata, na['valutazioneEffettuata'])} ${data.structure.dataUltimoDVRL ? '(' + data.structure.dataUltimoDVRL + ')' : ''}</div></div>
        <div class="info-item"><div class="info-label">Piano Gestione Rischio</div><div class="info-val">${formatFourStateLabel(data.structure.pianoGestione, na['pianoGestione'])}</div></div>
        <div class="info-item"><div class="info-label">Campionamenti Legionella Effettuati</div><div class="info-val">${formatFourStateLabel(data.structure.campionamentiEffettuati, na['campionamentiEffettuati'])}</div></div>
        <div class="info-item"><div class="info-label">Registro d'Igiene Presente</div><div class="info-val">${formatFourStateLabel(data.structure.registroIgiene, na['registroIgiene'])}</div></div>
        <div class="info-item"><div class="info-label">Locali Prioritari (D.Lgs. 18/2023)</div><div class="info-val">${data.structure.localiPrioritari === 'SI' ? 'Sì: ' + (data.structure.localiPrioritariQuali || '—') : formatFourStateLabel(data.structure.localiPrioritari, na['localiPrioritari'])}</div></div>
        <div class="info-item"><div class="info-label">Utenza Fragile</div><div class="info-val">${data.structure.utenzaFragile === 'SI' ? 'Sì: ' + (data.structure.utenzaFragileQuale || '—') : formatFourStateLabel(data.structure.utenzaFragile, na['utenzaFragile'])}</div></div>
        <div class="info-item"><div class="info-label">Sistema di Disinfezione</div><div class="info-val">${formatFourStateLabel(data.structure.sistemaDisinfezione, na['sistemaDisinfezione'])}${data.structure.sistemaDisinfezione === 'SI' ? ` (Dosaggio: ${data.structure.dosaggioDisinfezione === 'automatico' ? 'Automatico' : data.structure.dosaggioDisinfezione === 'manuale' ? 'Manuale' : formatFourStateLabel(data.structure.dosaggioDisinfezione, na['dosaggioDisinfezione'])})` : ''}</div></div>
        <div class="info-item"><div class="info-label">ReMaF: D.M. 174/2004</div><div class="info-val">${data.structure.remfa?.conformitaDm174 === 'SI' ? 'Sì (Conforme DM 174/2004)' : data.structure.remfa?.conformitaDm174 === 'NO' ? 'No (Non conforme)' : formatFourStateLabel(data.structure.remfa?.conformitaDm174, na['conformitaDm174'])}</div></div>
        <div class="info-item"><div class="info-label">ReMaF: Biocida / Conservazione 5a</div><div class="info-val">${data.structure.remfa?.tipoBiocida || '—'} · Archivio: ${formatFourStateLabel(data.structure.remfa?.archiviazione5Anni, na['archiviazione5Anni'])}</div></div>
        <div class="info-item"><div class="info-label">Verifica Piombo (Pb) AFS/ACS</div><div class="info-val">AFS: ${formatLeadPipeLabel(data.coldWater.presenzaTubazioniPiombo, na['cw_piombo'])} · ACS: ${formatLeadPipeLabel(data.hotWater.presenzaTubazioniPiombo, na['hw_piombo'])} (Epoca: ${data.coldWater.epocaCostruzioneEdificio || 'Non verificata'})</div></div>
      </div>
      ${sez2Motivazione ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Motivazione Classificazione / Note Struttura</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(sez2Motivazione)}</div></div>` : ''}
    </div>

    <!-- Sezione 5 - Fattori di Rischio Completi -->
    <div class="card">
      <div class="card-title">SEZIONE 5 · Lista di Controllo Fattori di Rischio (Allegato 12 LG 2015)</div>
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
                <td style="font-size:11px;color:${ans.risposta === 'NO' ? '#b91c1c' : 'inherit'};">${noteDisplay}</td>
              </tr>`;
            }).join('')}
          `).join('')}
        </tbody>
      </table>
    </div>

    <!-- Valutazione del Rischio per Evento Pericoloso (ISTISAN 22/32 Tabella 6) -->
    <div class="card">
      <div class="card-title">VALUTAZIONE DEL RISCHIO PER EVENTO PERICOLOSO · ISTISAN 22/32 (TABELLA 6)</div>
      <div style="font-size:11px;color:var(--muted);margin-bottom:10px;">${formatHtmlMultiline(psaIntro)}</div>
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
              return `<tr><td colspan="6" style="text-align:center;color:var(--muted);font-style:italic;padding:14px;">${formatHtmlMultiline(rText('psa.notaVuota', REPORT_DEFAULT_TEXTS['psa.notaVuota']))}</td></tr>`;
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
              <td><strong>${n.sistemaInteressato || n.nomeNodo}</strong>${n.componente ? ' · ' + n.componente : ''}<br><span style="font-size:10px;color:var(--muted);">${n.pericolo ? n.pericolo + ' — ' : ''}${n.eventoPericoloso || n.descrizionePericolo}</span><br><span style="font-size:10px;color:#475569;">Evidenza: ${n.evidenzaIniziale || 'Da integrare'}</span></td>
              <td style="text-align:center;font-weight:700;color:${c0};">${n.rischioIniziale !== null ? `${n.rischioIniziale}/25 (${n.livelloIniziale})` : 'Incompleto'}<br><span style="font-size:10px;font-weight:400;color:var(--muted);">${n.probabilitaIniziale ?? '—'}×${n.gravitaIniziale ?? '—'}</span></td>
              <td style="font-size:10px;"><strong>${n.misuraControllo || '—'}</strong><br>Giudizio: ${n.giudizioEfficaciaMisura || 'NON_VERIFICATA'} (${n.ultimaVerificaMisura || 'data n.d.'})</td>
              <td style="text-align:center;font-weight:700;color:${cRes};">${rRiv !== null ? `${rRiv}/25 (${lvlRiv})` : 'Incompleto'}<br><span style="font-size:10px;font-weight:400;color:var(--muted);">${n.probabilitaRivalutata ?? '—'}×${n.gravitaRivalutata ?? '—'}</span></td>
              <td style="font-size:10px;">${n.azioneMiglioramento || '—'}<br><span style="color:var(--muted);">Resp.: ${n.responsabileMiglioramento || '—'} · Scad.: ${n.scadenzaMiglioramento || '—'}</span></td>
              <td style="text-align:center;font-weight:700;color:${cPost};">${n.rischioPostIntervento !== null ? `${n.rischioPostIntervento}/25 (${n.livelloPostIntervento})` : '—'}<br><span style="font-size:9px;font-weight:400;color:var(--muted);">${n.rischioAttesoNonAncoraRaggiunto && n.rischioPostIntervento !== null ? 'Previsione non raggiunta' : ''}</span></td>
            </tr>
          `;
              })
              .join('');
          })()}
        </tbody>
      </table>
    </div>

    <!-- Sezione 8-ter - Check-list Manutenzione TMV e Miscelatori -->
    ${(() => {
      const tmvEval = evaluateTmvMaintenance(data, thresholds);
      const tmvColor = tmvEval.rischioTmvLivello === 'ALTO' ? '#b91c1c' : tmvEval.rischioTmvLivello === 'MEDIO' ? '#b45309' : '#15803d';
      const tmvChecklist = data.tmvAudit?.checklist || {};
      const tmvDevices = data.tmvAudit?.devices || [];
      return `
    <div class="card">
      <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>SEZIONE 8-TER · Check-list Manutenzione Valvole Termostatiche (TMV) e Miscelatori</span>
        <span style="color:${tmvColor};font-size:12px;">${tmvEval.rischioTmvLivello} · ${tmvEval.noCount} NO · ${tmvEval.criticalDevices} crit.</span>
      </div>
      <div style="font-size:11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;color:#1e293b;">
        <strong>Evidenze TMV per valutazione evento Terminali:</strong> ${tmvEval.correlationSummary}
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
              <td style="text-align:center;font-weight:700;color:${ans === 'NO' ? '#b91c1c' : ans === 'SI' ? '#15803d' : '#475569'};">${ans}</td>
              <td style="font-size:11px;color:var(--muted);">${st?.note || '-'}</td>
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
                <td style="font-weight:600;">${d.ubicazione || '-'}</td>
                <td>${d.tempAcsMonteC ? d.tempAcsMonteC + ' °C' : '-'}</td>
                <td>${d.tempAfsMonteC ? d.tempAfsMonteC + ' °C' : '-'}</td>
                <td>${d.tempMiscelataC ? d.tempMiscelataC + ' °C' : '-'}</td>
                <td>${d.lunghezzaTrattoValleM ? d.lunghezzaTrattoValleM + ' m' : '-'}</td>
                <td style="text-align:center;font-weight:700;">${ev?.esito || '-'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : ''}
      ` : `<div style="font-size:11px;color:var(--muted);font-style:italic;">Stato TMV: ${tmvEval.rischioTmvLabel}${data.tmvAudit?.naMotivo ? ' — ' + data.tmvAudit.naMotivo : ''}</div>`}
    </div>`;
    })()}

    <!-- Sezione 8.1 - Misure Temperature -->
    <div class="card">
      <div class="card-title">SEZIONE 8.1 · Rilievi Termici ai Punti di Controllo</div>
      <table>
        <thead>
          <tr>
            <th>Punto di Controllo (Edificio - Piano - Locale - Terminale)</th>
            <th style="width:80px;">T ACS (°C)</th>
            <th style="width:80px;">T AFS (°C)</th>
            <th style="width:90px;">Tempo Scorr.</th>
            <th style="width:70px;">Ora</th>
            <th style="width:90px;">ACS ≥ 50°C</th>
            <th style="width:90px;">AFS ≤ 20°C</th>
          </tr>
        </thead>
        <tbody>
          ${data.temperatureRows.filter((r) => r.puntoControllo || r.tempAcs || r.tempAfs).map((r) => `
            <tr>
              <td style="font-weight:600;">${r.puntoControllo || '-'}</td>
              <td style="font-weight:700;color:${r.tempAcs && Number(r.tempAcs) < 50 ? '#b91c1c' : '#15803d'};">${r.tempAcs ? r.tempAcs + ' °C' : '-'}</td>
              <td style="font-weight:700;color:${r.tempAfs && Number(r.tempAfs) > 20 ? '#b91c1c' : '#15803d'};">${r.tempAfs ? r.tempAfs + ' °C' : '-'}</td>
              <td>${r.tempoScorrimento || '-'}</td>
              <td>${r.oraRilievo || '-'}</td>
              <td>${r.tempAcs ? (r.acsConforme ? 'CONFORME' : 'NON CONF.') : '—'}</td>
              <td>${r.tempAfs ? (r.afsConforme ? 'CONFORME' : 'NON CONF.') : '—'}</td>
            </tr>
          `).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Nessuna misura termica registrata</td></tr>'}
        </tbody>
      </table>
    </div>

    <!-- Sezione 8.4 Cinetica di Disinfezione (se inclusa) -->
    ${data.disinfectionKinetics?.includiNelReport ? `
    <div class="card">
      <div class="card-title">SEZIONE 8.4 · CINETICA DI DISINFEZIONE (c × t) E PARAMETRI CHIMICO-FISICI</div>
      <div class="grid-3" style="margin-bottom:12px;">
        <div class="info-item"><div class="info-label">Agente Disinfettante</div><div class="info-val">${data.disinfectionKinetics.agenteDisinfettante}</div></div>
        <div class="info-item"><div class="info-label">Concentrazione Residuo c</div><div class="info-val">${data.disinfectionKinetics.concentrazioneResiduo} mg/L</div></div>
        <div class="info-item"><div class="info-label">Tempo di Contatto t</div><div class="info-val">${data.disinfectionKinetics.tempoContattoMinuti} min</div></div>
        <div class="info-item"><div class="info-label">Prodotto c × t</div><div class="info-val font-bold">${data.disinfectionKinetics.prodottoCt} mg·min/L</div></div>
        <div class="info-item"><div class="info-label">pH Rilevato</div><div class="info-val">${data.disinfectionKinetics.phRilevato}</div></div>
        <div class="info-item"><div class="info-label">Temperatura Acqua</div><div class="info-val">${data.disinfectionKinetics.temperaturaAcqua} °C</div></div>
        <div class="info-item"><div class="info-label">Frazione Attiva HClO</div><div class="info-val font-bold">${data.disinfectionKinetics.frazioneAcidoIpoclorosoPercentuale}%</div></div>
        <div class="info-item"><div class="info-label">Stato Efficacia Trattamento</div><div class="info-val" style="color:${data.disinfectionKinetics.condizioneInefficaciaRilevata ? '#b91c1c' : '#15803d'};font-weight:700;">${data.disinfectionKinetics.condizioneInefficaciaRilevata ? 'NON IDONEO / CRITICO' : 'CONFORME'}</div></div>
      </div>
      ${data.disinfectionKinetics.condizioneInefficaciaRilevata ? `
        <div style="background:#fee2e2;border:1px solid #f87171;color:#991b1b;padding:8px 12px;border-radius:6px;font-size:11px;margin-bottom:8px;">
          <strong>Segnalazione Inefficacia:</strong> ${data.disinfectionKinetics.motivazioneInefficacia}
        </div>
      ` : ''}
      <div style="font-size:11px;color:var(--muted);font-style:italic;"><strong>Raccomandazione:</strong> ${formatHtmlMultiline(rText('sez84.raccomandazione', data.disinfectionKinetics.raccomandazioneAzione || ''))}</div>
    </div>` : ''}

    <!-- Sezione 8.8 - Campionamenti Legionella, Prevalenza del Lotto e Piombo -->
    <div class="card">
      <div class="card-title">SEZIONE 8.8 · Punti di Prelievo, Prevalenza del Lotto e Piombo (Pb)</div>
      ${(() => {
        const sp = calculateSamplingPointsPlan(data, thresholds);
        if (sp.configurazioneIncompleta) {
          return `<div style="font-size:11px;background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;padding:8px 10px;margin-bottom:10px;color:#78350f;">
            <strong>Piano di campionamento incompleto:</strong> configurazione impiantistica Sez. 3 non confermata (${sp.campiConfigurazioneIncompleti.join('; ')}). Nessun minimo forzato automaticamente.
          </div>`;
        }
        return `<div style="font-size:11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;color:#1e293b;">
          <strong>Piano di campionamento (distinto dai prelievi eseguiti):</strong> Minimo da fonte <strong>${sp.totaleMinimoNormativo}</strong> · Raccomandati LG <strong>${sp.totaleRaccomandatoAggiuntivo}</strong> · Aggiuntivi tecnico <strong>${sp.totaleAggiuntiviTecnico}</strong>${sp.totaleEsclusi > 0 ? ` · Esclusi motivati <strong>${sp.totaleEsclusi}</strong>` : ''} · Piano attivo <strong>${sp.totalePianificatiAttivi}</strong> punti (ACS: ${sp.totaleAcs}, AFS: ${sp.totaleAfs}, Speciali: ${sp.totaleImpiantiSpeciali}) · Campioni realmente prelevati in Sez. 8.8: <strong>${sp.campioniRealmentePrelevati}</strong> · Frequenza indicativa: <strong>${sp.frequenzaMonitoraggio}</strong>${sp.puntiPiomboConsigliati > 0 ? ` · Piombo (Pb) indicativo: <strong>${sp.puntiPiomboConsigliati}</strong> punti` : ''}
        </div>`;
      })()}
      <div style="font-size:11px;color:var(--muted);margin-bottom:10px;">
        Laboratorio incaricato: <strong>${data.legionellaHeader?.laboratorio || 'Non indicato'}</strong> · Data consegna: <strong>${data.legionellaHeader?.dataConsegna || '-'}</strong> · Rapporti attesi: <strong>${data.legionellaHeader?.rapportiAttesiEntro || '-'}</strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>Punto di Prelievo (Edificio - Piano - Locale - Terminale)</th>
            <th style="width:70px;">Circuito</th>
            <th style="width:110px;">Prelievo</th>
            <th style="width:160px;">Parametro Ricercato</th>
            <th style="width:110px;">Valore Rilevato</th>
            <th style="width:110px;">Limite Rif.</th>
            <th style="width:100px;text-align:center;">Esito</th>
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
              return '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Nessun punto di prelievo registrato</td></tr>';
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
                  <td style="font-weight:600;">${r.puntoPrelievo}</td>
                  <td>${r.circuito || '-'}</td>
                  <td>${r.tipologiaPrelievo || '-'}</td>
                  <td style="font-weight:600;color:var(--accent);">${r.parametroRicercato || 'L_PNEUMOPHILA_SG1'}</td>
                  <td style="font-weight:700;font-variant-numeric:tabular-nums;">${r.valoreRilevato || 'In analisi'}</td>
                  <td>${lim}</td>
                  <td style="text-align:center;">
                    <span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${bg};color:${fg};">
                      ${lbl}
                    </span>
                  </td>
                </tr>
              `;
            }).join('');
          })()}
        </tbody>
      </table>
      ${(() => {
        const multiEval = evaluateAnalyticalResultsForSurvey(data, thresholds);
        const allEvals = [multiEval.valutazionePrincipale, ...multiEval.valutazioniSecondarie];
        return allEvals.map((ev) => {
          const badgeBg = ev.severitaEsito === 'CRITICO' ? '#fee2e2' : ev.severitaEsito === 'VALUTAZIONE_MANUALE' ? '#fef3c7' : ev.severitaEsito === 'AZIONE_RICHIESTA' || ev.severitaEsito === 'ATTENZIONE' ? '#ffedd5' : ev.severitaEsito === 'CONFORME' ? '#dcfce7' : '#f1f5f9';
          const badgeFg = ev.severitaEsito === 'CRITICO' ? '#b91c1c' : ev.severitaEsito === 'VALUTAZIONE_MANUALE' ? '#92400e' : ev.severitaEsito === 'AZIONE_RICHIESTA' || ev.severitaEsito === 'ATTENZIONE' ? '#c2410c' : ev.severitaEsito === 'CONFORME' ? '#15803d' : '#475569';
          return `<div style="margin-top:12px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
              <strong>${ev.tabellaTitolo} · ${ev.fasciaLabel}</strong>
              <span style="padding:2px 8px;border-radius:4px;font-weight:700;background:${badgeBg};color:${badgeFg};">${ev.severitaEsito}</span>
            </div>
            <div style="margin-bottom:6px;">
              Validi: <strong>${ev.numeroCampioniValidi}/${ev.numeroCampioniTotali}</strong> · Positivi: <strong>${ev.numeroCampioniPositivi} (${ev.percentualePositivita.toFixed(1)}%)</strong> · Casi: <strong>${ev.presenzaCasi}</strong> · Conferma: <strong>${ev.confermaRisultato}</strong>
            </div>
            <div style="margin-bottom:6px;">${ev.esitoInterpretazione}</div>
            ${ev.valutazioneProvvisoria && ev.datiMancanti.length > 0 ? `<div style="background:#fffbeb;border:1px solid #f59e0b;color:#78350f;padding:6px 8px;border-radius:4px;margin-bottom:6px;"><strong>Valutazione provvisoria (${ev.statoValutazione}) — dati mancanti o non verificati:</strong> ${ev.datiMancanti.join(' · ')}</div>` : ''}
            ${ev.richiedeValutazioneManuale && ev.motivoValutazioneManuale ? `<div style="background:#fef3c7;border:1px solid #f59e0b;color:#92400e;padding:6px 8px;border-radius:4px;margin-bottom:6px;"><strong>Valutazione manuale richiesta:</strong> ${ev.motivoValutazioneManuale}</div>` : ''}
            ${ev.vascaDettaglio ? `
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;">
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>1. Verifica misure di controllo:</strong> ${ev.vascaDettaglio.verificaMisureControllo.join(' ')}</div>
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>2. Necessità ricampionamento:</strong> ${ev.vascaDettaglio.necessitaRicampionamento.dettaglio}</div>
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>3. Revisione valutazione:</strong> ${ev.vascaDettaglio.necessitaRevisioneValutazione.dettaglio}</div>
                <div style="background:#fff;border:1px solid #e2e8f0;padding:6px;border-radius:4px;"><strong>4. Sospensione e gestione qualificata:</strong> ${ev.vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio}</div>
              </div>
            ` : (ev.azioniControllo.length > 0 ? `<ul style="margin:4px 0 4px 16px;">${ev.azioniControllo.map((a) => `<li>${a}</li>`).join('')}</ul>` : '')}
            ${(ev.avvisiSogliaInterna?.length ?? 0) > 0 ? `<div style="background:var(--brand-50);border:1px solid var(--brand-200);color:var(--brand-900);padding:6px 8px;border-radius:6px;margin-top:6px;"><strong>Avvisi interni di allerta gestionale (Livello C · non modificano la classificazione LG 2015):</strong> ${(ev.avvisiSogliaInterna || []).map((a) => `${a.puntoPrelievo}: ${a.valoreOriginale} (soglia interna ${a.sogliaInternaLabel})`).join('; ')}</div>` : ''}
            ${ev.avvertenze.length > 0 ? `<div style="color:#92400e;margin-top:4px;"><strong>Avvertenze:</strong> ${ev.avvertenze.join(' · ')}</div>` : ''}
            <div style="color:var(--muted);margin-top:4px;font-size:10px;">${ev.riferimentoNormativo}</div>
          </div>`;
        }).join('');
      })()}

      ${(() => {
        const populatedLead = (data.leadRows || []).filter((r) => r.puntoPrelievo || r.valoreRilevatoUgL);
        if (populatedLead.length === 0) return '';
        const leadAssessment = calculateLeadAssessment(populatedLead, {
          referenceDate: data.general?.dataSopralluogo
        });
        return `
      <div style="margin-top:16px;padding-top:12px;border-top:1px dashed var(--border);">
        <div style="font-weight:700;font-size:12px;color:#78350f;margin-bottom:4px;text-transform:uppercase;">
          8.8.B · Campionamento Piombo (Pb) a Primo Getto (${leadAssessment.criterioNormativo.versione})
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
              const lbl = derivedPb === 'conforme' ? 'CONFORME' : derivedPb === 'superamento' ? 'SUPERAMENTO' : derivedPb === 'verifica_manuale' ? 'VERIFICA MANUALE' : 'IN ATTESA';
              return `
              <tr>
                <td style="font-weight:600;">${r.puntoPrelievo || '-'}</td>
                <td>${r.circuito || 'AFS'}</td>
                <td>${r.tempoRistagnoOre || 'notturno'}</td>
                <td style="font-weight:700;color:${fg};">${r.valoreRilevatoUgL || 'In attesa'}</td>
                <td>${lim}</td>
                <td style="text-align:center;">
                  <span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;background:${bg};color:${fg};">
                    ${lbl}
                  </span>
                </td>
                <td style="font-size:11px;color:var(--muted);">${r.noteAzioni || '-'}</td>
              </tr>
              `;
            }).join('')}
          </tbody>
        </table>
        ${leadAssessment.avvertenze.length > 0 ? `<div style="font-size:11px;color:#92400e;margin-top:6px;"><strong>Avvertenze Piombo:</strong> ${leadAssessment.avvertenze.join(' · ')}</div>` : ''}
      </div>
      `;
      })()}
      ${sez88Nota ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Nota Integrativa Campionamento (Sez. 8.8)</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(sez88Nota)}</div></div>` : ''}
    </div>

    <!-- Documentazione Fotografica -->
    ${data.photos && data.photos.length > 0 ? `
    <div class="card">
      <div class="card-title">DOCUMENTAZIONE FOTOGRAFICA DI SOPRALLUOGO (${data.photos.length} Scatti)</div>
      <div class="photo-grid">
        ${data.photos.map((p) => `
          <div class="photo-card">
            <img src="${p.dataUrl}" alt="${p.caption || 'Foto rilievo'}">
            <div class="photo-caption">
              <div style="font-weight:700;color:var(--primary);margin-bottom:2px;">${p.componentLabel || 'Rilievo'}</div>
              <div>${p.caption || 'Nessuna didascalia'}</div>
              <div style="font-size:10px;color:var(--muted);margin-top:4px;">${p.timestamp || ''}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>` : ''}

    <!-- Azioni Correttive Selezionate -->
    <div class="card">
      <div class="card-title">AZIONI CORRETTIVE SELEZIONATE PER IL PIANO D'INTERVENTO (${(data.selectedCorrectiveActions || []).length})</div>
      ${(data.selectedCorrectiveActions && data.selectedCorrectiveActions.length > 0) ? `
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
          ${data.selectedCorrectiveActions.map((act) => `
            <tr>
              <td style="font-weight:700;font-variant-numeric:tabular-nums;">${act.id.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>
              <td>
                <div style="font-weight:700;">${act.title.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
                ${act.description && act.description !== act.title ? `<div style="font-size:11px;color:var(--muted);margin-top:2px;">${act.description.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>` : ''}
              </td>
              <td style="font-weight:600;">${act.priorita.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>
              <td>${(act.responsabile || '-').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>
              <td>${(act.scadenza || '-').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      ${azioniNotaPiano ? `<div class="info-item" style="margin-top:12px;"><div class="info-label">Nota Integrativa Piano d'Intervento</div><div class="info-val" style="font-weight:500;">${formatHtmlMultiline(azioniNotaPiano)}</div></div>` : ''}` : `
      <div style="font-size:12px;color:var(--muted);font-style:italic;padding:8px 0;">
        ${formatHtmlMultiline(azioniNotaVuota)}
      </div>`}
    </div>

    <!-- Sezione 9 - Sintesi per Componente -->
    ${(() => {
      const visibleSez9 = VRACU_SCHEMA.section9.filter((comp) => {
        const st = data.sez9Components?.[comp.id];
        return st && st.esito && st.esito !== 'non_presente';
      });
      if (visibleSez9.length === 0) return '';
      return `
    <div class="card">
      <div class="card-title">SEZIONE 9 · Sintesi per Componente (Stato di fatto vs Stato corretto — Cap. 8 VRACU)</div>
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

    <!-- Sezione 10 - Firme -->
    <div class="card">
      <div class="card-title">SEZIONE 10 · Chiusura, Firme e Presa d'Atto</div>
      ${
        annotazioniFinali.trim()
          ? `<div class="info-item" style="margin-bottom:14px;">
              <div class="info-label">Annotazioni Conclusive del Valutatore</div>
              <div class="info-val" style="font-weight:500;margin-top:4px;">${formatHtmlMultiline(annotazioniFinali)}</div>
            </div>`
          : ''
      }
      <div class="grid-2">
        <div class="info-item">
          <div class="info-label">Tecnico Incaricato</div>
          <div class="info-val">${escapeHtmlText(data.firme.tecnicoNome || data.general.tecnico || '-')}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:4px;">Data: ${escapeHtmlText(data.firme.tecnicoData || '-')}</div>
          ${data.firme.tecnicoFirmaDataUrl ? `<div style="margin-top:8px;"><img src="${data.firme.tecnicoFirmaDataUrl}" style="max-height:60px;border:1px solid #ccc;border-radius:4px;background:#fff;" alt="Firma Tecnico"></div>` : ''}
        </div>
        <div class="info-item">
          <div class="info-label">Referente in Sito (Presa d'Atto)</div>
          <div class="info-val">${escapeHtmlText(data.firme.referenteNome || data.general.referente || '-')}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:4px;">Data: ${escapeHtmlText(data.firme.referenteData || '-')}</div>
          ${data.firme.referenteFirmaDataUrl ? `<div style="margin-top:8px;"><img src="${data.firme.referenteFirmaDataUrl}" style="max-height:60px;border:1px solid #ccc;border-radius:4px;background:#fff;" alt="Firma Referente"></div>` : ''}
        </div>
      </div>
    </div>

    <div style="text-align:center;font-size:11px;color:var(--muted);padding:12px 0 24px;">
      ${formatHtmlMultiline(footerText)}
    </div>
  </div>
</body>
</html>`;
}

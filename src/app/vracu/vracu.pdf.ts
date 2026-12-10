import { reportActionFindingText, reportCorrectiveActions } from './vracu-report-actions';
import { buildCongruenceReportSection, includesReportSection, technicalChapterNumbers, type ReportSectionId } from './vracu-report-sections';
import { jsPDF } from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import { VracuChecklistData } from './vracu.types';
import { DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import {
  calculateIstisanRisk,
  calculateLeadAssessment,
  calculatePlantRisk,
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

import { registerInterPdfFont } from './vracu.pdf-fonts';
import { isDocumentedLeadSample, isDocumentedLegionellaSample } from './vracu-report-samples';
import { reportRevisionLabel, type SurveyIssueMetadata } from './vracu-workflow';
import { REPORT_DEFAULT_TEXTS, resolveReportText } from './vracu.report-text';

type PdfTableCell = string | { content: string; colSpan?: number; rowSpan?: number; styles?: Record<string, unknown> };

export async function generateVracuPdf(
  data: VracuChecklistData, thresholds = DEFAULT_ALERT_THRESHOLDS, issue?: SurveyIssueMetadata, reconstructed = false
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pdfFont = await registerInterPdfFont(doc);

  const revisionLabel = reportRevisionLabel(data, issue);
  const pdfStatus = reconstructed ? 'COPIA PDF RIGENERATA' : issue ? 'REVISIONE EMESSA' : 'BOZZA - DATI CORRENTI';
  doc.setProperties({ title: `${revisionLabel} - ${pdfStatus}` });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const na = data.naMotivi || {};
  const included = (id: ReportSectionId) => includesReportSection(data, id);
  const numbers = technicalChapterNumbers(data, 'pdf', false);
  const title = (id: ReportSectionId, label: string) => `${numbers.get(id)}. ${label}`;

  const brand950: [number, number, number] = [5, 30, 48];
  const headerBgColor: [number, number, number] = [8, 47, 73];
  const subHeaderBgColor: [number, number, number] = [12, 74, 110];
  const accentHeaderBgColor: [number, number, number] = [7, 89, 133];
  const groupRowBgColor: [number, number, number] = [224, 239, 254];
  const calloutBgColor: [number, number, number] = [240, 247, 255];
  const calloutBorderColor: [number, number, number] = [186, 224, 253];

  const riskAf = calculatePlantRisk('FR_AF', data.frAnswers, true);
  const riskAc = calculatePlantRisk('FR_AC', data.frAnswers, true);
  const riskTc = calculatePlantRisk('FR_TC', data.frAnswers, data.coolingTowers.presente || 'NON_VERIFICATO');
  const riskIa = calculatePlantRisk('FR_IA', data.frAnswers, data.aeraulic.presente || 'NON_VERIFICATO');
  const p = data.otherPlantsPresence;
  const otherValues = [p.riuniti, p.piscine, p.vasche, p.irrigazione, p.fontane];
  const otherPresence = otherValues.some((v) => v === 'presente')
    ? 'presente'
    : otherValues.some((v) => isUnverifiedState(v))
      ? 'non_verificato'
      : otherValues.every((v) => v === 'na')
        ? 'na'
        : 'assente';
  const riskAltri = calculatePlantRisk('FR_ALTRI', data.frAnswers, otherPresence);

  // --- COVER / HEADER BANNER ---
  const reportTitle = resolveReportText(
    data.reportTextOverrides,
    'report',
    'header.title',
    REPORT_DEFAULT_TEXTS['header.title']
  );
  const reportSubtitle = resolveReportText(
    data.reportTextOverrides,
    'report',
    'header.subtitle',
    REPORT_DEFAULT_TEXTS['header.subtitle']
  );
  const reportQuadro = resolveReportText(
    data.reportTextOverrides,
    'report',
    'header.quadroNormativo',
    'Protocollo Operativo — D.Lgs. 18/2023 · D.Lgs. 19 giugno 2025 n. 102 · All. 12 LG 7 maggio 2015 · Rapporti ISTISAN 22/32'
  );

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(reportTitle, contentWidth - 8);
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  const subtitleLines = doc.splitTextToSize(reportSubtitle, contentWidth - 8);
  doc.setFontSize(7.5);
  const quadroLines = doc.splitTextToSize(reportQuadro, contentWidth - 8);

  const bannerHeight = Math.max(
    24,
    8 + titleLines.length * 5.6 + subtitleLines.length * 4 + quadroLines.length * 3.5 + 3
  );

  doc.setFillColor(...brand950);
  doc.rect(margin, 12, contentWidth, bannerHeight, 'F');

  let bannerY = 19;
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(titleLines, margin + 4, bannerY);
  bannerY += titleLines.length * 5.6 + 1;

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...calloutBorderColor);
  doc.text(subtitleLines, margin + 4, bannerY);
  bannerY += subtitleLines.length * 4 + 0.5;

  doc.setFontSize(7.5);
  doc.text(quadroLines, margin + 4, bannerY);

  let currentY = 12 + bannerHeight + 4;
  doc.setTextColor(...brand950);
  doc.setFont(pdfFont, 'bold');
  doc.text(`${pdfStatus} · ${revisionLabel}`, margin, currentY + 1);
  currentY += 6;
  doc.setFontSize(8);
  const facilityLines = doc.splitTextToSize(data.general.denominazione || 'Struttura non indicata', contentWidth);
  doc.text(facilityLines, margin, currentY);
  currentY += facilityLines.length * 3.5 + 3.5;

  if (included('risk-summary')) {
  // --- SYNOPTIC RISK BADGE STRIP ---
  doc.setFillColor(...calloutBgColor);
  doc.setDrawColor(...calloutBorderColor);
  doc.roundedRect(margin, currentY, contentWidth, 14, 2, 2, 'FD');
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...headerBgColor);
  doc.text('ESITO VALUTAZIONE RISCHIO (Allegato 12 LG 2015):', margin + 3, currentY + 5);

  doc.setFont(pdfFont, 'normal');
  doc.setTextColor(30, 41, 59);
  const riskBadges = [
    `AFS: ${riskAf.levelLabel} (NO: ${riskAf.noCount})`,
    `ACS: ${riskAc.levelLabel} (NO: ${riskAc.noCount})`,
    `Torri: ${data.coolingTowers.presente === 'SI' ? `${riskTc.levelLabel} (NO: ${riskTc.noCount})` : riskTc.levelLabel}`,
    `UTA: ${data.aeraulic.presente === 'SI' ? `${riskIa.levelLabel} (NO: ${riskIa.noCount})` : riskIa.levelLabel}`,
    `Altri: ${otherPresence === 'presente' ? `${riskAltri.levelLabel} (NO: ${riskAltri.noCount})` : riskAltri.levelLabel}`
  ];
  doc.setFontSize(7);
  doc.text(riskBadges.join('   |   '), margin + 3, currentY + 10.5);

  currentY += 18;
  }

  if (included('general')) {
  // --- SEZIONE 1: DATI GENERALI ---
  autoTable(doc, {
    startY: currentY,
    head: [[{ content: title('general', 'DATI GENERALI, COMMITTENTE, GIDI E SOPRALLUOGO'), colSpan: 4 }]],
    body: [
      [
        { content: 'Denominazione struttura:', styles: { fontStyle: 'bold', cellWidth: 40 } },
        { content: data.general.denominazione || '—', styles: { cellWidth: 55 } },
        { content: 'Data e orari sopralluogo:', styles: { fontStyle: 'bold', cellWidth: 40 } },
        { content: `${data.general.dataSopralluogo || '—'} (dalle ${data.general.oraInizio || '—'} alle ${data.general.oraFine || '—'})`, styles: { cellWidth: 47 } }
      ],
      [
        { content: 'Indirizzo completo:', styles: { fontStyle: 'bold' } },
        { content: data.general.indirizzoCompleto || '—' },
        { content: 'Tecnico incaricato:', styles: { fontStyle: 'bold' } },
        { content: data.general.tecnico || '—' }
      ],
      [
        { content: 'Committente (ragione soc.):', styles: { fontStyle: 'bold' } },
        { content: data.general.committente || '—' },
        { content: 'Referente in sito e recapito:', styles: { fontStyle: 'bold' } },
        { content: data.general.referente || '—' }
      ],
      ...(included('general-gidi') ? [
      [
        { content: 'GIDI (Gestore Rete Idrica Interna):', styles: { fontStyle: 'bold' as const, fillColor: calloutBgColor, textColor: headerBgColor } },
        {
          colSpan: 3,
          content: `${data.general.gidi?.denominazioneReferente || 'Non formalizzato'} — Tel: ${data.general.gidi?.recapito || '—'} — PEC: ${data.general.gidi?.emailPec || '—'} — CF/P.IVA: ${data.general.gidi?.cfPiva || '—'} (Atto: ${data.general.gidi?.attoNomina || '—'})`,
          styles: { fontStyle: 'bold' as const, fillColor: calloutBgColor, textColor: brand950 }
        }
      ]
      ] : []),
      [
        { content: 'Condizioni del sopralluogo:', styles: { fontStyle: 'bold' } },
        {
          content: [
            data.general.condizioni.impiantoEsercizio ? '[X] In esercizio' : '[ ] In esercizio',
            data.general.condizioni.impiantoFermo ? '[X] Fermo' : '[ ] Fermo',
            data.general.condizioni.strutturaOccupata ? '[X] Occupata' : '[ ] Occupata',
            data.general.condizioni.strutturaChiusa ? '[X] Chiusa' : '[ ] Chiusa',
            data.general.condizioni.temperaturaEsterna ? `T est: ${data.general.condizioni.temperaturaEsterna} °C` : ''
          ].filter(Boolean).join(' · ')
        },
        { content: 'Documentazione fotografica:', styles: { fontStyle: 'bold' } },
        {
          content: data.general.fotoEseguita === 'SI'
            ? `Sì (${data.general.fotoScatti || '0'} scatti)`
            : formatFourStateLabel(data.general.fotoEseguita, na['fotoEseguita'])
        }
      ],
      [
        { content: 'Circuito oggetto valutazione:', styles: { fontStyle: 'bold' } },
        { content: `${data.general.circuitoValutazione || '—'} ${data.general.circuitoSpecificare ? `(${data.general.circuitoSpecificare})` : ''}` },
        { content: 'Altri circuiti nel complesso:', styles: { fontStyle: 'bold' } },
        { content: data.general.altriCircuiti || 'Nessuno' }
      ],
      [
        { content: 'Documentazione consegnata in sito:', styles: { fontStyle: 'bold' } },
        {
          colSpan: 3,
          content: [
            data.general.documentazioneConsegnata.schemiIdraulici ? '[X] Schemi idraulici' : null,
            data.general.documentazioneConsegnata.registriManutenzione ? '[X] Registri manutenzione' : null,
            data.general.documentazioneConsegnata.rapportiProvaPrecedenti ? '[X] Rapporti prova precedenti' : null,
            data.general.documentazioneConsegnata.precedenteDVR ? '[X] Precedente DVR' : null,
            data.general.documentazioneConsegnata.manualiUsoManutenzione ? '[X] Manuali uso/manutenzione' : null,
            data.general.documentazioneConsegnata.planimetrie ? '[X] Planimetrie' : null
          ].filter(Boolean).join('   |   ') || 'Nessun documento consegnato'
        }
      ]
    ],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 7, cellPadding: 1.5, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 8 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;

  const sez1Nota = resolveReportText(data.reportTextOverrides, 'report', 'sez1.notaGenerale', '').trim();
  if (included('general-note') && sez1Nota) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    const sez1Lines = doc.splitTextToSize(`Nota integrativa sul sopralluogo: ${sez1Nota}`, contentWidth);
    doc.text(sez1Lines, margin, currentY);
    currentY += sez1Lines.length * 3.3 + 2;
  }
  }

  if (included('structure')) {
  // --- SEZIONE 2: IDENTIFICAZIONE DELLA STRUTTURA ---
  const tipologiaLabelMap: Record<string, string> = {
    collettivo: 'Ad uso collettivo',
    industriale: 'Industriale',
    nosocomiale: 'Nosocomiale o sanitaria (ospedale, casa di cura, RSA, ambulatorio)',
    recettivo: 'Recettivo (albergo, campeggio, B&B)',
    termale: 'Termale',
    altro: 'Altro'
  };

  const priorityInfo = evaluateStructurePriorityClassification(data);

  autoTable(doc, {
    startY: currentY,
    head: [[{ content: title('structure', 'IDENTIFICAZIONE DELLA STRUTTURA E REQUISITI ReMaF (D.Lgs. 18/2023 e D.Lgs. 102/2025)'), colSpan: 4 }]],
    body: [
      [
        { content: 'Tipologia di struttura:', styles: { fontStyle: 'bold', cellWidth: 40 } },
        { content: priorityInfo.tipologiaStrutturaLabel || tipologiaLabelMap[data.structure.tipologia] || '—', styles: { cellWidth: 55 } },
        { content: 'Classe Normativa All. VIII:', styles: { fontStyle: 'bold', cellWidth: 40 } },
        { content: `${priorityInfo.classeLabel} (Tab: ${data.structure.tabellaRiferimento || 'Non assegnata'}) · ${priorityInfo.confermataDaTecnico ? 'Confermata' : 'Da confermare'}`, styles: { cellWidth: 47, fontStyle: 'bold' } }
      ],
      [
        { content: 'Obblighi e Raccomandazioni:', styles: { fontStyle: 'bold' } },
        { content: `Obblighi: ${priorityInfo.obblighiApplicabili.join('; ') || '—'}${priorityInfo.raccomandazioni.length > 0 ? ' | Raccomandazioni: ' + priorityInfo.raccomandazioni.join('; ') : ''}`, colSpan: 3 }
      ],
      [
        { content: 'Riferimento / Motivazione:', styles: { fontStyle: 'bold' } },
        {
          content: (() => {
            const resolvedMot = resolveReportText(
              data.reportTextOverrides,
              'report',
              'sez2.motivazione',
              priorityInfo.motivazioneRegistrata || ''
            ).trim();
            return `${priorityInfo.riferimentoNormativo}${resolvedMot ? ' — Motivazione: ' + resolvedMot : ''}${priorityInfo.condizioniParticolari.length > 0 ? ' — Condizioni particolari: ' + priorityInfo.condizioniParticolari.join(' ') : ''}`;
          })(),
          colSpan: 3
        }
      ],
      [
        { content: 'Locali sanitari in immobile non sanitario:', styles: { fontStyle: 'bold' } },
        {
          content: data.structure.localiSanitariInImmobile === 'SI'
            ? `Sì (${data.structure.localiSanitariQuali || '—'}) - Confine: ${data.structure.confineFisicoRete || '—'}`
            : formatFourStateLabel(data.structure.localiSanitariInImmobile, na['localiSanitariInImmobile'])
        },
        { content: 'Periodo di esercizio:', styles: { fontStyle: 'bold' } },
        {
          content: data.structure.periodoEsercizio === 'stagionale'
            ? `Stagionale (${data.structure.stagionaleDa || '—'} - ${data.structure.stagionaleA || '—'})`
            : data.structure.periodoEsercizio === 'annuale'
              ? 'Annuale'
              : formatFourStateLabel(data.structure.periodoEsercizio, na['periodoEsercizio'])
        }
      ],
      ...(included('structure-remaf') ? [
      [
        { content: 'ReMaF (D.M. 174/2004 e Biocidi):', styles: { fontStyle: 'bold' as const } },
        { content: `DM 174: ${formatFourStateLabel(data.structure.remfa?.conformitaDm174, na['conformitaDm174'])} · Tipo: ${data.structure.remfa?.tipoBiocida || '—'}` },
        { content: 'Archiviazione 5 anni ReMaF:', styles: { fontStyle: 'bold' as const } },
        { content: formatFourStateLabel(data.structure.remfa?.archiviazione5Anni, na['archiviazione5Anni']) }
      ]
      ] : []),
      [
        { content: 'Valutazione rischio già effettuata:', styles: { fontStyle: 'bold' } },
        {
          content: data.structure.valutazioneEffettuata === 'SI'
            ? `Sì (data: ${data.structure.dataUltimoDVRL || '—'})`
            : formatFourStateLabel(data.structure.valutazioneEffettuata, na['valutazioneEffettuata'])
        },
        { content: 'Piano gestione implementato:', styles: { fontStyle: 'bold' } },
        { content: formatFourStateLabel(data.structure.pianoGestione, na['pianoGestione']) }
      ],
      [
        { content: 'Campionamenti microbiologici effettuati:', styles: { fontStyle: 'bold' } },
        { content: formatFourStateLabel(data.structure.campionamentiEffettuati, na['campionamentiEffettuati']) },
        { content: 'Registro d\'igiene / manutenzione:', styles: { fontStyle: 'bold' } },
        { content: formatFourStateLabel(data.structure.registroIgiene, na['registroIgiene']) }
      ],
      [
        { content: 'Presenza locali prioritari (D.Lgs. 18/2023):', styles: { fontStyle: 'bold' } },
        {
          content: data.structure.localiPrioritari === 'SI'
            ? `Sì (${data.structure.localiPrioritariQuali || '—'})`
            : formatFourStateLabel(data.structure.localiPrioritari, na['localiPrioritari'])
        },
        { content: 'Presenza utenza fragile o aumentato rischio:', styles: { fontStyle: 'bold' } },
        {
          content: data.structure.utenzaFragile === 'SI'
            ? `Sì (${data.structure.utenzaFragileQuale || '—'})`
            : formatFourStateLabel(data.structure.utenzaFragile, na['utenzaFragile'])
        }
      ],
      [
        { content: 'Sistema disinfezione acqua potabile:', styles: { fontStyle: 'bold' } },
        {
          colSpan: 3,
          content: data.structure.sistemaDisinfezione === 'SI'
            ? `Sì · Scheda sicurezza: ${formatFourStateLabel(data.structure.schedaSicurezzaDisponibile, na['schedaSicurezzaDisponibile'])} · Dosaggio: ${data.structure.dosaggioDisinfezione === 'automatico' ? 'Automatico' : data.structure.dosaggioDisinfezione === 'manuale' ? 'Manuale' : formatFourStateLabel(data.structure.dosaggioDisinfezione, na['dosaggioDisinfezione'])} · Controllo automatico: ${formatFourStateLabel(data.structure.controlloAutomaticoDisinfezione, na['controlloAutomaticoDisinfezione'])}`
            : formatFourStateLabel(data.structure.sistemaDisinfezione, na['sistemaDisinfezione'])
        }
      ]
    ],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 7, cellPadding: 1.5, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 8 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  if (included('plants')) {
  // --- SEZIONE 3: DATI IDENTIFICATIVI IMPIANTI ---
  const materialsAfList = Object.entries(data.coldWater.materialeCondutture)
    .filter(([k, v]) => v && k !== 'altroSpecificare')
    .map(([k]) => {
      if (k === 'altro') {
        return data.coldWater.materialeCondutture.altroSpecificare
          ? `Altro (${data.coldWater.materialeCondutture.altroSpecificare})`
          : 'Altro';
      }
      return k
        .replace('acciaioZincato', 'Acciaio zincato')
        .replace('rame', 'Rame')
        .replace('multistrato', 'Multistrato')
        .replace('pePpr', 'PE/PP-R');
    });
  const materialsAf = materialsAfList.join(', ');

  const materialsAc = Object.entries(data.hotWater.materialeCondutture)
    .filter(([k, v]) => v && k !== 'altroSpecificare')
    .map(([k]) => k.replace('acciaioZincato', 'Acciaio zincato').replace('rame', 'Rame').replace('multistrato', 'Multistrato').replace('pePpr', 'PE/PP-R'))
    .join(', ');

  const serbatoiLabelAf = (() => {
    const sr = data.coldWater.serbatoiRaccolta;
    if (isUnverifiedState(sr)) return 'Non verificato';
    if (sr === 'NO') return 'No (Assenti)';
    if (sr === 'NA') return formatFourStateLabel('NA', na['cw_serbatoiRaccolta']);
    if (sr === 'SI_MURATURA') return 'Sì — In muratura';
    if (sr === 'SI_PREFABBRICATI') return 'Sì — Prefabbricati';
    if (sr === 'SI_CEMENTO') return 'Sì — In cemento armato';
    if (sr === 'SI_ALTRO') return `Sì — Altro (${data.coldWater.serbatoiRaccoltaAltroSpecificare || 'non specificato'})`;
    return sr;
  })();

  autoTable(doc, {
    startY: currentY,
    head: [[{ content: title('plants', 'DATI IDENTIFICATIVI DEGLI IMPIANTI (rif. § 4.5 – 4.7 e cap. 5 VRACU)'), colSpan: 4 }]],
    body: [
      [
        { content: 'Impianto Acqua Fredda Sanitaria (AFS):', colSpan: 4, styles: { fontStyle: 'bold', fillColor: calloutBgColor, textColor: headerBgColor } }
      ],
      [
        { content: 'Fonte approvvigionamento:', styles: { fontStyle: 'bold', cellWidth: 40 } },
        { content: data.coldWater.fonte || 'Non verificato', styles: { cellWidth: 55 } },
        ...(included('plants-afs-materials') ? [
        { content: 'Materiali condutture / Piombo:', styles: { fontStyle: 'bold' as const, cellWidth: 40 } },
        { content: `${materialsAf || 'Non verificato'} · Pb: ${formatLeadPipeLabel(data.coldWater.presenzaTubazioniPiombo, na['cw_piombo'])}`, styles: { cellWidth: 47 } }
        ] : [{ content: '', colSpan: 2 }])
      ],
      [
        { content: 'Serbatoi accumulo AFS:', styles: { fontStyle: 'bold' } },
        { content: data.coldWater.serbatoiRaccolta.startsWith('SI_') ? `${serbatoiLabelAf} (n. ${data.coldWater.numeroSerbatoi || '—'} · tot: ${data.coldWater.capacitaTotale || '—'} L)` : serbatoiLabelAf },
        { content: 'Pulizia annuale serbatoi AFS:', styles: { fontStyle: 'bold' } },
        { content: formatFourStateLabel(data.coldWater.puliziaAnnuale, na['cw_puliziaAnnuale']) }
      ],
      [
        { content: 'Impianto Acqua Calda Sanitaria (ACS):', colSpan: 4, styles: { fontStyle: 'bold', fillColor: calloutBgColor, textColor: headerBgColor } }
      ],
      [
        { content: 'Modalità produzione ACS:', styles: { fontStyle: 'bold' } },
        { content: data.hotWater.modalitaProduzione && !isUnverifiedState(data.hotWater.modalitaProduzione) ? (data.hotWater.modalitaProduzione === 'NA' ? formatFourStateLabel('NA', na['hw_modalitaProduzione']) : data.hotWater.modalitaProduzione) : 'Non verificato' },
        ...(included('plants-acs-materials') ? [
        { content: 'Materiali condutture / Piombo ACS:', styles: { fontStyle: 'bold' as const } },
        { content: `${materialsAc || 'Non verificato'} · Pb: ${formatLeadPipeLabel(data.hotWater.presenzaTubazioniPiombo, na['hw_piombo'])}` }
        ] : [{ content: '', colSpan: 2 }])
      ],
      [
        { content: 'Bollitori / Accumuli ACS:', styles: { fontStyle: 'bold' } },
        {
          content: data.hotWater.bollitoriAccumuloPresenti === 'SI'
            ? `Sì (n. ${data.hotWater.numeroBollitori || '—'} · tot: ${data.hotWater.capacitaTotale || '—'} L${data.hotWater.capacitaParziali ? ` · parz: ${data.hotWater.capacitaParziali}` : ''}${data.hotWater.portataBollitori ? ` · portata: ${data.hotWater.portataBollitori}` : ''} · isolati: ${formatFourStateLabel(data.hotWater.bollitoriIsolati, na['hw_bollitoriIsolati'])})`
            : formatFourStateLabel(data.hotWater.bollitoriAccumuloPresenti, na['hw_bollitoriAccumuloPresenti'])
        },
        { content: 'Rete ricircolo ACS:', styles: { fontStyle: 'bold' } },
        {
          content: data.hotWater.reteRicircoloPresente === 'SI'
            ? `Sì (In funzione: ${formatFourStateLabel(data.hotWater.ricircoloInFunzione, na['hw_ricircoloInFunzione'])})`
            : formatFourStateLabel(data.hotWater.reteRicircoloPresente, na['hw_reteRicircoloPresente'])
        }
      ],
      [
        { content: 'Torri evaporative / UTA / Altri:', colSpan: 4, styles: { fontStyle: 'bold', fillColor: calloutBgColor, textColor: headerBgColor } }
      ],
      [
        { content: 'Torri di raffreddamento:', styles: { fontStyle: 'bold' } },
        {
          content: data.coolingTowers.presente === 'SI'
            ? `Sì (n. ${data.coolingTowers.numeroTorri || '—'} · ${formatFourStateLabel(data.coolingTowers.esercizio, na['ct_esercizio'])})`
            : formatFourStateLabel(data.coolingTowers.presente, na['ct_presente'])
        },
        { content: 'Impianti aeraulici (UTA):', styles: { fontStyle: 'bold' } },
        {
          content: data.aeraulic.presente === 'SI'
            ? `Sì (n. UTA: ${data.aeraulic.numeroUta || '—'} · umidificazione ad acqua: ${formatFourStateLabel(data.aeraulic.umidificazioneAcquaLiquida, na['uta_umidificazioneAcquaLiquida'])})`
            : formatFourStateLabel(data.aeraulic.presente, na['uta_presente'])
        }
      ],
      [
        { content: 'Descrizione libera impianto (cap. 5):', styles: { fontStyle: 'bold' } },
        { colSpan: 3, content: data.descrizioneLiberaImpianto || 'Nessuna descrizione aggiuntiva annotata.' }
      ]
    ],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 7, cellPadding: 1.5, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 8 },
    margin: { left: margin, right: margin }
  });
  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }

  if (included('factors')) {
  // --- NEW PAGE FOR SEZIONE 5: FATTORI DI RISCHIO FR ---
  doc.addPage();
  currentY = 16;

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...brand950);
  doc.text(title('factors', 'LISTA DI CONTROLLO DEI FATTORI DI RISCHIO (Allegato 12 LG 7 maggio 2015)'), margin, currentY);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Tassativo: «SI» = conforme (0 pt) · «NO» = criticità (+1 pt al conteggio) · «N.A.» = non applicabile.', margin, currentY + 4);

  currentY += 8;


  // Build FR table data
  const frTableRows: PdfTableCell[][] = [];

  for (const plant of VRACU_SCHEMA.section5) {
    frTableRows.push([
      {
        content: `${plant.title} (${plant.factors.length} voci)`,
        colSpan: 4,
        styles: { fillColor: groupRowBgColor, fontStyle: 'bold', textColor: headerBgColor }
      }
    ]);

    for (const factor of plant.factors) {
      const state = data.frAnswers[factor.code];
      const rawAns = state?.risposta;
      const isUnver = isUnverifiedState(rawAns);
      const isSi = rawAns === 'SI';
      const isNo = rawAns === 'NO';
      const isNa = rawAns === 'NA';
      const displayAns = isUnver ? 'NON VERIF.' : isNa ? 'N.A.' : isSi ? 'Sì' : isNo ? 'No' : String(rawAns);

      frTableRows.push([
        { content: factor.code, styles: { fontStyle: 'bold', cellWidth: 20 } },
        { content: factor.label, styles: { cellWidth: 85 } },
        {
          content: displayAns,
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            cellWidth: 22,
            fillColor: isNo ? [254, 226, 226] : isNa ? [254, 243, 199] : isSi ? [240, 253, 244] : [241, 245, 249],
            textColor: isNo ? [185, 28, 28] : isNa ? [180, 83, 9] : isSi ? [21, 128, 61] : [71, 85, 105]
          }
        },
        {
          content: state?.note ? state.note : (isNo || isNa ? 'ATTENZIONE: Nota obbligatoria non inserita!' : '—'),
          styles: { cellWidth: 55, textColor: (isNo || isNa) && !state?.note ? [220, 38, 38] : [51, 65, 85] }
        }
      ]);
    }
  }

  autoTable(doc, {
    startY: currentY,
    head: [['Codice', 'Descrizione Fattore di Rischio (Allegato 12)', 'Risposta', 'Note / Motivazione tecnica']],
    body: frTableRows,
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.8, cellPadding: 1.4, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  if (included('risk-summary')) {
  // Check if we need a page break for Sezione 6
  if (currentY > pageHeight - 65) {
    doc.addPage();
    currentY = 16;
  }

  // --- SEZIONE 6: RIEPILOGO ESITI E ATTRIBUZIONE DEL LIVELLO DI RISCHIO ---
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...brand950);
  doc.text(title('risk-summary', 'RIEPILOGO ESITI E ATTRIBUZIONE LIVELLO DI RISCHIO (rif. § 4.9 VRACU)'), margin, currentY);

  currentY += 4;

  const getRiskRowBg = (level: string): [number, number, number] => {
    if (level === 'ROSSO') return [254, 226, 226];
    if (level === 'GIALLO') return [254, 243, 199];
    if (level === 'VERDE') return [236, 253, 245];
    return [241, 245, 249];
  };

  const getRiskRowText = (level: string): [number, number, number] => {
    if (level === 'ROSSO') return [185, 28, 28];
    if (level === 'GIALLO') return [180, 83, 9];
    if (level === 'VERDE') return [4, 120, 87];
    return [71, 85, 105];
  };

  const formatPdfRiskEsito = (ev: typeof riskAf): string => {
    if (ev.definitiveLevelImpossible) {
      return ev.provisionalLevelLabel
        ? `NON ATTRIBUIBILE (${ev.completionPercentage}%)\nProvv.: ${ev.provisionalLevelLabel}`
        : `NON ATTRIBUIBILE (${ev.completionPercentage}%)`;
    }
    return ev.levelLabel;
  };

  const buildPdfRiskRow = (label: string, ev: typeof riskAf) => [
    { content: label, styles: { fontStyle: 'bold' as const } },
    { content: String(ev.siCount), styles: { halign: 'center' as const } },
    { content: String(ev.noCount), styles: { halign: 'center' as const, fontStyle: 'bold' as const, textColor: ev.noCount > 0 ? [185, 28, 28] as [number, number, number] : [30, 41, 59] as [number, number, number] } },
    { content: String(ev.naCount), styles: { halign: 'center' as const } },
    { content: String(ev.nonVerificatoCount), styles: { halign: 'center' as const, fontStyle: ev.nonVerificatoCount > 0 ? 'bold' as const : 'normal' as const, textColor: ev.nonVerificatoCount > 0 ? [180, 83, 9] as [number, number, number] : [71, 85, 105] as [number, number, number] } },
    { content: `${ev.completionPercentage}%`, styles: { halign: 'center' as const } },
    { content: ev.noCodes.length > 0 ? ev.noCodes.join(', ') : (ev.nonVerificatoCount > 0 ? 'Verifica incompleta' : 'Nessuna criticità'), styles: { textColor: ev.noCodes.length > 0 ? [185, 28, 28] as [number, number, number] : [71, 85, 105] as [number, number, number] } },
    { content: formatPdfRiskEsito(ev), styles: { fontStyle: 'bold' as const, halign: 'center' as const, fillColor: getRiskRowBg(ev.level), textColor: getRiskRowText(ev.level) } }
  ];

  autoTable(doc, {
    startY: currentY,
    head: [['Impianto Valutato', 'SI', 'NO (+1)', 'N.A.', 'Non verif.', 'Compl.', 'Codici «NO»', 'Livello Attribuito / Stato']],
    body: [
      buildPdfRiskRow('Acqua fredda sanitaria (FR.AF — 6 voci)', riskAf),
      buildPdfRiskRow('Acqua calda sanitaria (FR.AC — 7 voci)', riskAc),
      buildPdfRiskRow('Torri evaporative (FR.TC — 3 voci)', riskTc),
      buildPdfRiskRow('Impianti aeraulici (FR.IA — 2 voci)', riskIa),
      buildPdfRiskRow('Altri impianti idrici (FR.ALTRI — 5 voci)', riskAltri)
    ],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.6, cellPadding: 1.5, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;

  const sez6Nota = resolveReportText(
    data.reportTextOverrides,
    'report',
    'sez6.notaMetodologica',
    'Nota tassativa Allegato 12 LG 2015: Il livello si attribuisce separatamente per impianto (distinto dalla matrice ISTISAN 22/32). In presenza di voci non verificate non è attribuibile un livello definitivo.'
  );
  doc.setFont(pdfFont, 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  const sez6NotaLines = doc.splitTextToSize(sez6Nota, contentWidth);
  doc.text(sez6NotaLines, margin, currentY);
  currentY += Math.max(0, (sez6NotaLines.length - 1) * 3.2);
  }

  if (included('psa')) {
  if (currentY > pageHeight - 60) {
    doc.addPage();
    currentY = 16;
  }
  // --- VALUTAZIONE DEL RISCHIO RAPPORTI ISTISAN 22/32 · D.LGS. 18/2023 ---
  const istisan = calculateIstisanRisk(data, thresholds);

  currentY += 6;
  if (currentY > pageHeight - 75) {
    doc.addPage();
    currentY = 16;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...brand950);
  doc.text(title('psa', 'VALUTAZIONE DEL RISCHIO DI SISTEMA IDRICO — RAPPORTI ISTISAN 22/32 (D.Lgs. 18/2023)'), margin, currentY);

  currentY += 3;

  if (included('psa-summary')) {
  const istisanBg: [number, number, number] =
    istisan.livelloRischio === 'ELEVATO' ? [254, 226, 226] :
    istisan.livelloRischio === 'ALTO' ? [255, 237, 213] :
    istisan.livelloRischio === 'MEDIO' ? [254, 243, 199] :
    istisan.livelloRischio === 'BASSO' ? [236, 253, 245] : [241, 245, 249];
  const istisanText: [number, number, number] =
    istisan.livelloRischio === 'ELEVATO' ? [185, 28, 28] :
    istisan.livelloRischio === 'ALTO' ? [194, 65, 12] :
    istisan.livelloRischio === 'MEDIO' ? [180, 83, 9] :
    istisan.livelloRischio === 'BASSO' ? [4, 120, 87] : [71, 85, 105];

  autoTable(doc, {
    startY: currentY,
    head: [[
      { content: 'Matrice ISTISAN 22/32 Tabella 6 (Supporto Tecnico): P x G -> Basso / Medio / Alto / Elevato', colSpan: 4 }
    ]],
    body: [
      [
        { content: 'Probabilità (P):', styles: { fontStyle: 'bold', cellWidth: 50 } },
        { content: istisan.probabilitaEffettiva !== null ? `Livello ${istisan.probabilitaEffettiva} / 5 ${istisan.hasOverride ? '(giudizio di sintesi)' : '(da evento più critico)'}` : 'Da attribuire', styles: { cellWidth: 45 } },
        { content: 'Gravità (G):', styles: { fontStyle: 'bold', cellWidth: 45 } },
        { content: istisan.gravitaEffettiva !== null ? `Livello ${istisan.gravitaEffettiva} / 5` : 'Da attribuire', styles: { cellWidth: 42 } }
      ],
      [
        { content: 'Rischio (R = P x G):', styles: { fontStyle: 'bold' } },
        { content: istisan.punteggioRischio !== null ? `${istisan.punteggioRischio} / 25  (P: ${istisan.probabilitaEffettiva} x G: ${istisan.gravitaEffettiva})` : 'Valutazione incompleta', styles: { fontStyle: 'bold' } },
        { content: 'Esito Matrice:', styles: { fontStyle: 'bold' } },
        {
          content: istisan.livelloLabel,
          styles: { fontStyle: 'bold', fillColor: istisanBg, textColor: istisanText, halign: 'center' }
        }
      ],
      [
        { content: 'Nota di sintesi:', styles: { fontStyle: 'bold' } },
        { colSpan: 3, content: `${istisan.worstEventSummary} ${istisan.giudizioSintetico}` }
      ]
    ],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 7, cellPadding: 1.6, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;

  }

  if (included('psa-details')) {
  const hazardRows = istisan.pericoli.map((p) => [
    { content: p.title, styles: { fontStyle: 'bold', cellWidth: 62 } },
    {
      content: `${p.level} (${p.score} rilievi)`,
      styles: {
        halign: 'center',
        fontStyle: 'bold',
        cellWidth: 28,
        fillColor: p.level === 'ELEVATO' ? [254, 226, 226] : p.level === 'ALTO' ? [255, 237, 213] : p.level === 'MEDIO' ? [254, 243, 199] : p.level === 'BASSO' ? [236, 253, 245] : [241, 245, 249],
        textColor: p.level === 'ELEVATO' ? [185, 28, 28] : p.level === 'ALTO' ? [194, 65, 12] : p.level === 'MEDIO' ? [180, 83, 9] : p.level === 'BASSO' ? [4, 120, 87] : [71, 85, 105]
      }
    },
    { content: p.criticalPoints.join('; '), styles: { cellWidth: 92 } }
  ]);

  autoTable(doc, {
    startY: currentY,
    head: [['Dominio di Pericolo (ISTISAN 22/32)', 'Esito', 'Rilievi e Punti Critici Accertati']],
    body: hazardRows as RowInput[],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.8, cellPadding: 1.4, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: accentHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
    margin: { left: margin, right: margin }
  });
  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }

  }

  if (included('inspections')) {
  // --- NEW PAGE FOR SEZIONE 7: RILIEVI DI SOPRALLUOGO ---
  doc.addPage();
  currentY = 16;

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...brand950);
  doc.text(title('inspections', 'RILIEVI DI SOPRALLUOGO PER COMPONENTE (Alimentano il § 8.1 VRACU)'), margin, currentY);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Nota: I rilievi non concorrono al conteggio dei fattori di rischio FR dell\'Allegato 12, ma definiscono lo stato di fatto.', margin, currentY + 4);

  currentY += 8;

  const sez7Rows: PdfTableCell[][] = [];

  for (const group of ['A', 'B', 'C', 'D', 'E', 'F'] as const) {
    const items = VRACU_SCHEMA.section7.filter((i) => i.sectionLetter === group);
    if (items.length > 0) {
      sez7Rows.push([
        {
          content: `${items[0].sectionTitle} (${items.length} voci)`,
          colSpan: 5,
          styles: { fillColor: groupRowBgColor, fontStyle: 'bold', textColor: headerBgColor }
        }
      ]);

      for (const item of items) {
        const state = data.sez7Answers[item.cod];
        const rawAns = state?.risposta;
        const isUnver = isUnverifiedState(rawAns);
        const isSi = rawAns === 'SI';
        const isNo = rawAns === 'NO';
        const isNa = rawAns === 'NA';
        const displayAns = isUnver ? 'NON VERIF.' : isNa ? 'N.A.' : isSi ? 'Sì' : isNo ? 'No' : String(rawAns);

        sez7Rows.push([
          { content: item.cod, styles: { fontStyle: 'bold', cellWidth: 14 } },
          { content: item.domanda, styles: { cellWidth: 88 } },
          { content: item.metodo, styles: { fontStyle: 'italic', cellWidth: 20 } },
          {
            content: displayAns,
            styles: {
              fontStyle: 'bold',
              halign: 'center',
              cellWidth: 18,
              fillColor: isNo ? [254, 226, 226] : isNa ? [254, 243, 199] : isSi ? [240, 253, 244] : [241, 245, 249],
              textColor: isNo ? [185, 28, 28] : isNa ? [180, 83, 9] : isSi ? [21, 128, 61] : [71, 85, 105]
            }
          },
          {
            content: state?.rilievoStatoDiFatto || (isNa ? 'Motivazione N.A. non inserita' : '—'),
            styles: { cellWidth: 42, textColor: isNa && !state?.rilievoStatoDiFatto ? [180, 83, 9] : [51, 65, 85] }
          }
        ]);
      }
    }
  }

  autoTable(doc, {
    startY: currentY,
    head: [['Cod.', 'Domanda di Rilievo (SI = conforme)', 'Metodo', 'Esito', 'Rilievo / Stato di fatto riscontrato']],
    body: sez7Rows,
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.5, cellPadding: 1.3, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7.2 },
    margin: { left: margin, right: margin }
  });
  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }

  if ((['temperatures', 'recirculation', 'field-measurements', 'sampling', 'tmv'] as const).some(included) ||
      (included('lead') && (data.leadRows ?? []).some(isDocumentedLeadSample))) {
  // --- NEW PAGE FOR SEZIONE 8: MISURE DI CAMPO ---
  doc.addPage();
  currentY = 16;

  }

  if (included('temperatures')) {
  // 8.1 Temperature
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...headerBgColor);
  doc.text(title('temperatures', 'Temperature ai punti di controllo (Target: ACS ≥ 50 °C, AFS ≤ 20 °C, Accumulo ≥ 60 °C)'), margin, currentY);

  currentY += 2;

  const tempRows = data.temperatureRows
    .filter((r) => r.puntoControllo || r.tempAcs || r.tempAfs)
    .map((r) => [
      r.puntoControllo || '—',
      r.tempAcs ? `${r.tempAcs} °C` : '—',
      r.tempAfs ? `${r.tempAfs} °C` : '—',
      r.tempoScorrimento || '—',
      r.oraRilievo || '—',
      r.acsConforme ? 'CONFORME (≥50)' : (r.tempAcs ? 'CRITICO (<50)' : '—'),
      r.afsConforme ? 'CONFORME (≤20)' : (r.tempAfs ? 'CRITICO (>20)' : '—')
    ]);

  autoTable(doc, {
    startY: currentY,
    head: [['Punto di controllo (edificio - piano - locale - terminale)', 'T ACS', 'T AFS', 'Tempo scorr.', 'Ora', 'Verifica ACS', 'Verifica AFS']],
    body: tempRows.length > 0 ? tempRows : [['Nessun rilievo di temperatura compilato', '—', '—', '—', '—', '—', '—']],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.5, cellPadding: 1.2, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  if (included('recirculation')) {
  // 8.6 Rete di ricircolo ACS
  if (currentY > pageHeight - 50) {
    doc.addPage();
    currentY = 16;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...headerBgColor);
  doc.text(title('recirculation', 'Rete di ricircolo ACS: temperature di ritorno per colonna'), margin, currentY);

  currentY += 2;

  if (data.ricircoloNonPresente) {
    autoTable(doc, {
      startY: currentY,
      head: [['Stato Impianto di Ricircolo ACS']],
      body: [
        [{ content: 'RETE DI RICIRCOLO ACS NON PRESENTE NELL\'IMMOBILE (nessuna colonna di ritorno da monitorare)', styles: { fontStyle: 'italic', textColor: [100, 116, 139] } }]
      ],
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 7, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
      margin: { left: margin, right: margin }
    });
    currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  } else {
    const ricRows = data.ricircoloRows
      .filter((r) => r.colonnaMontante || r.tempMandata || r.tempRitorno)
      .map((r) => [
        r.colonnaMontante || '—',
        r.tempMandata ? `${r.tempMandata} °C` : '—',
        r.tempRitorno ? `${r.tempRitorno} °C` : '—',
        r.deltaMandataRitorno ? `${r.deltaMandataRitorno} °C` : '—',
        r.esito === 'CONFORME_GE_50' ? '≥ 50 °C (Conforme)' : (r.esito === 'CRITICO_LT_50' ? '< 50 °C (Critico)' : r.esito || '—')
      ]);

    autoTable(doc, {
      startY: currentY,
      head: [['Colonna / Montante', 'T Mandata', 'T Ritorno', 'Δ Mandata-Ritorno', 'Esito rilievo ritorno']],
      body: ricRows.length > 0 ? ricRows : [['Nessuna colonna di ricircolo compilata', '—', '—', '—', '—']],
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 6.5, cellPadding: 1.2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
      margin: { left: margin, right: margin }
    });

    currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;

    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6.8);
    doc.text(`Portata ricircolo complessiva: ${data.ricircoloFooter.portataComplessiva || '—'} l/min · Pompa ricircolo: ${data.ricircoloFooter.pompaRicircolo || '—'} · Valvole bilanciamento: ${data.ricircoloFooter.valvoleBilanciamento || '—'}`, margin, currentY);

    currentY += 5;
  }
  }

  if (included('field-measurements')) {
  // 8.7 Altre misure di campo
  if (currentY > pageHeight - 55) {
    doc.addPage();
    currentY = 16;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...headerBgColor);
  doc.text(title('field-measurements', 'Altre misure di campo e parametri chimico-fisici'), margin, currentY);

  currentY += 2;

  if (data.altreMisureNonPresente) {
    autoTable(doc, {
      startY: currentY,
      head: [['Stato Altre Misure e Parametri']],
      body: [
        [{ content: 'ALTRE MISURE DI CAMPO NON PRESENTI / NON APPLICABILI IN QUESTO SOPRALLUOGO', styles: { fontStyle: 'italic', textColor: [100, 116, 139] } }]
      ],
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 7, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
      margin: { left: margin, right: margin }
    });
  } else {
    const altreMisureRows = data.altreMisureRows.map((r) => [r.grandezza, r.valoreRilevato || '—', r.puntoNote || '—']);

    autoTable(doc, {
      startY: currentY,
      head: [['Grandezza / Parametro', 'Valore rilevato', 'Punto di misura e note']],
      body: altreMisureRows,
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 6.5, cellPadding: 1.2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
      margin: { left: margin, right: margin }
    });
  }

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  const formatOutcomeLabel = (outcome: string): string => {
    if (outcome === 'conforme') return 'CONFORME';
    if (outcome === 'superamento') return 'SUPERAMENTO';
    if (outcome === 'verifica_manuale') return 'VERIFICA MANUALE';
    return 'IN ATTESA';
  };

  if (included('sampling')) {
  // 8.8 Punti di prelievo per la ricerca di Legionella spp.
  if (currentY > pageHeight - 55) {
    doc.addPage();
    currentY = 16;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...headerBgColor);
  doc.text(title('sampling', 'Punti di prelievo per la ricerca di Legionella spp.'), margin, currentY);

  currentY += 4;
  if (included('sampling-plan')) {
  const samplingPlan = calculateSamplingPointsPlan(data, thresholds);
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  const dimText = samplingPlan.configurazioneIncompleta
    ? `Piano di campionamento: configurazione Sez. 3 incompleta (${samplingPlan.campiConfigurazioneIncompleti.length} campi da confermare) — nessun minimo forzato.`
    : samplingPlan.impiantiAssenti
      ? `Piano di campionamento: nessun impianto attivo dichiarato (0 punti pianificati).`
      : `Piano di campionamento: min. fonte ${samplingPlan.totaleMinimoNormativo} · racc. LG ${samplingPlan.totaleRaccomandatoAggiuntivo} · agg. tecnico ${samplingPlan.totaleAggiuntiviTecnico}${samplingPlan.totaleEsclusi > 0 ? ` · esclusi ${samplingPlan.totaleEsclusi}` : ''} · piano attivo ${samplingPlan.totalePianificatiAttivi} p.ti (ACS ${samplingPlan.totaleAcs}, AFS ${samplingPlan.totaleAfs}, Speciali ${samplingPlan.totaleImpiantiSpeciali}) · Prelevati reali: ${samplingPlan.campioniRealmentePrelevati} · Frequenza: ${samplingPlan.frequenzaMonitoraggio}`;
  const dimLines = doc.splitTextToSize(dimText, contentWidth);
  doc.text(dimLines, margin, currentY);
  currentY += dimLines.length * 3.2 + 1.5;

  }

  if (included('sampling-points')) {
  const defaultLegLimit = getDefaultLegionellaLimit(
    data.structure?.tabellaRiferimento || 'TABELLA_6',
    data.structure?.repartiCriticiPartoAcqua,
    undefined,
    data.structure?.legionellaMetodoLoDUfcL ?? null
  );
  const legRows = data.legionellaRows
    .filter(isDocumentedLegionellaSample)
    .map((r) => {
      const rowLimit = r.limiteRiferimento || defaultLegLimit;
      const derivedEsito = evaluateSampleConformity(r.valoreRilevato || '', rowLimit, false, undefined, {
        lod: r.metodoLoDUfcL ?? data.structure?.legionellaMetodoLoDUfcL ?? null
      });
      return [
        r.puntoPrelievo?.trim() || 'Punto da identificare',
        r.circuito || '—',
        r.tipologiaPrelievo || '—',
        r.tempPrelievo ? `${r.tempPrelievo} °C` : '—',
        r.parametroRicercato || 'L_PNEUMOPHILA_SG1',
        r.valoreRilevato || 'In analisi',
        rowLimit,
        formatOutcomeLabel(derivedEsito)
      ];
    });

  autoTable(doc, {
    startY: currentY,
    head: [['Punto di Prelievo (Edificio - Piano - Locale - Terminale)', 'Circuito', 'Tipo Prelievo', 'T (°C)', 'Parametro Ricercato', 'Valore', 'Limite', 'Esito']],
    body: legRows.length > 0 ? legRows : [['Nessun punto di prelievo registrato', '—', '—', '—', '—', '—', '—', '—']],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.2, cellPadding: 1.2, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
  }

  if (included('sampling-interpretation')) {
  const analyticalMulti = evaluateAnalyticalResultsForSurvey(data, thresholds);
  const allAnalytical = [analyticalMulti.valutazionePrincipale, ...analyticalMulti.valutazioniSecondarie];
  for (const ev of allAnalytical) {
    if (currentY > pageHeight - 40) {
      doc.addPage();
      currentY = 16;
    }
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...headerBgColor);
    doc.text(`${ev.tabellaTitolo} — ${ev.fasciaLabel} [${ev.severitaEsito}]`, margin, currentY);
    currentY += 3.5;
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(71, 85, 105);
    const evParts = [
      `Validi: ${ev.numeroCampioniValidi}/${ev.numeroCampioniTotali}, Positivi: ${ev.numeroCampioniPositivi} (${ev.percentualePositivita.toFixed(1)}%), Casi: ${ev.presenzaCasi}, Conferma: ${ev.confermaRisultato}.`,
      ev.esitoInterpretazione,
      ev.valutazioneProvvisoria && ev.datiMancanti.length > 0
        ? `VALUTAZIONE PROVVISORIA (${ev.statoValutazione}): ${ev.datiMancanti.join(' ')}`
        : '',
      ev.richiedeValutazioneManuale && ev.motivoValutazioneManuale ? `VALUTAZIONE MANUALE: ${ev.motivoValutazioneManuale}` : '',
      ev.vascaDettaglio
        ? `Verifica: ${ev.vascaDettaglio.verificaMisureControllo.join(' ')} | Ricampionamento: ${ev.vascaDettaglio.necessitaRicampionamento.dettaglio} | Revisione VR: ${ev.vascaDettaglio.necessitaRevisioneValutazione.dettaglio} | Sospensione/Personale qualificato: ${ev.vascaDettaglio.sospensioneUtilizzoGestioneQualificata.dettaglio}`
        : ev.azioniControllo.length > 0
          ? `Azioni: ${ev.azioniControllo.join(' ')}`
          : '',
      (ev.avvisiSogliaInterna?.length ?? 0) > 0
        ? `AVVISI INTERNI GESTIONALI (Livello C — non modificano classificazione LG 2015): ${(ev.avvisiSogliaInterna || []).map((a) => `${a.puntoPrelievo}: ${a.valoreOriginale} (soglia interna ${a.sogliaInternaLabel})`).join('; ')}.`
        : ''
    ].filter(Boolean).join(' ');
    const evLines = doc.splitTextToSize(evParts, contentWidth);
    doc.text(evLines, margin, currentY);
    currentY += evLines.length * 3.1 + 2;
  }
  }

  }

  if (included('lead')) {
  // 8.8.B Campionamento Piombo (Pb) a primo getto (verifica temporale D.Lgs. 18/2023 - D.Lgs. 102/2025)
  const populatedLeadRows = (data.leadRows || []).filter(isDocumentedLeadSample);
  if (populatedLeadRows.length > 0) {
    if (currentY > pageHeight - 45) {
      doc.addPage();
      currentY = 16;
    }
    const leadAssessment = calculateLeadAssessment(populatedLeadRows, {
      referenceDate: data.general?.dataSopralluogo
    });
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 53, 15);
    doc.text(title('lead', `Piombo (Pb) a primo getto — ${leadAssessment.criterioNormativo.etichettaLimite} (${leadAssessment.criterioNormativo.versione})`), margin, currentY);
    currentY += 3.5;

    const leadBody = populatedLeadRows.map((r) => {
      const lim = r.limiteUgL || `${leadAssessment.criterioNormativo.valoreParametricoUgL} µg/L`;
      const derivedPb = evaluateSampleConformity(r.valoreRilevatoUgL || '', lim, true, undefined, {
        lod: r.metodoLoDUgL ?? null,
        loq: r.metodoLoQUgL ?? null,
        referenceDate: r.dataPrelievo || data.general?.dataSopralluogo
      });
      return [
        r.puntoPrelievo?.trim() || 'Punto da identificare',
        r.circuito || 'AFS',
        r.tempoRistagnoOre || 'notturno',
        r.valoreRilevatoUgL || 'In analisi',
        lim,
        formatOutcomeLabel(derivedPb),
        r.noteAzioni || '—'
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [['Punto di Prelievo (Pb)', 'Circuito', 'Ristagno', 'Valore (µg/L)', 'Limite', 'Esito', 'Note & Azioni']],
      body: leadBody,
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 6.2, cellPadding: 1.2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: [146, 64, 14], textColor: 255, fontStyle: 'bold', fontSize: 6.6 },
      margin: { left: margin, right: margin }
    });
    currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
    if (leadAssessment.avvertenze.length > 0) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(120, 53, 15);
      const pbWarnLines = doc.splitTextToSize(`Avvertenze Piombo: ${leadAssessment.avvertenze.join(' ')}`, contentWidth);
      doc.text(pbWarnLines, margin, currentY);
      currentY += pbWarnLines.length * 3.0 + 2;
    }
  }
  }

  if (numbers.has('sampling') || numbers.has('lead')) {
  const sez88Nota = resolveReportText(data.reportTextOverrides, 'report', 'sez88.notaCampionamento', '').trim();
  if (sez88Nota) {
    if (currentY > pageHeight - 30) {
      doc.addPage();
      currentY = 16;
    }
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    const sez88Lines = doc.splitTextToSize(`Nota integrativa campionamento (Sez. 8.8): ${sez88Nota}`, contentWidth);
    doc.text(sez88Lines, margin, currentY);
    currentY += sez88Lines.length * 3.2 + 2;
  }
  }

  if (included('tmv')) {
  // 8-ter Check-list TMV e Miscelatori
  const tmvEval = evaluateTmvMaintenance(data, thresholds);
  currentY += 3;
  if (currentY > pageHeight - 55) {
    doc.addPage();
    currentY = 16;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...headerBgColor);
  doc.text(title('tmv', 'Check-list Manutenzione Valvole Termostatiche (TMV) e Miscelatori'), margin, currentY);
  currentY += 4;
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  const tmvSumLines = doc.splitTextToSize(`${tmvEval.rischioTmvLabel} — ${tmvEval.correlationSummary}`, contentWidth);
  doc.text(tmvSumLines, margin, currentY);
  currentY += tmvSumLines.length * 3.2 + 1.5;

  if (tmvEval.presente === 'SI') {
    const tmvRows = VRACU_SCHEMA.tmvChecklist.map((def) => {
      const st = data.tmvAudit?.checklist?.[def.id];
      return [
        def.code,
        def.title,
        st?.risposta || 'NON_VERIFICATO',
        st?.note || '—'
      ];
    });
    autoTable(doc, {
      startY: currentY,
      head: [['Cod.', 'Verifica TMV / Miscelatori', 'Esito', 'Note']],
      body: tmvRows,
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 6.2, cellPadding: 1.2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: subHeaderBgColor, textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
      margin: { left: margin, right: margin }
    });
  }
  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }

  if (included('components')) {
  // --- NEW PAGE FOR SEZIONE 9: SINTESI STATO CORRETTO E STATO DI FATTO ---
  doc.addPage();
  currentY = 16;

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...brand950);
  doc.text(title('components', 'SINTESI PER COMPONENTE: STATO CORRETTO E STATO DI FATTO (§ 8.1 VRACU)'), margin, currentY);

  currentY += 6;

  const sez9Rows: PdfTableCell[][] = [];

  for (const comp of VRACU_SCHEMA.section9) {
    const compState = data.sez9Components[comp.id];
    const esitoLabel = compState?.esito?.replace('_', ' ').toUpperCase() || 'NON VERIFICATO';

    sez9Rows.push([
      {
        content: `${comp.title} (Incide su: ${comp.fattoriFrCorrelati}) — Esito: ${esitoLabel}`,
        colSpan: 2,
        styles: { fillColor: groupRowBgColor, fontStyle: 'bold', textColor: headerBgColor }
      }
    ]);

    sez9Rows.push([
      { content: 'Stato Corretto (Riferimento normativo):', styles: { fontStyle: 'bold', cellWidth: 50, fillColor: [248, 250, 252] } },
      { content: comp.statoCorretto, styles: { cellWidth: 132 } }
    ]);

    const resolvedStatoDiFatto = resolveReportText(
      data.reportTextOverrides,
      'report',
      `sez9.statoDiFatto.${comp.id}`,
      compState?.statoDiFatto || 'Stato di fatto non ancora compilato.'
    );
    sez9Rows.push([
      { content: 'Stato di Fatto (Riscontrato in sito):', styles: { fontStyle: 'bold', cellWidth: 50, fillColor: [254, 242, 242] } },
      { content: resolvedStatoDiFatto, styles: { cellWidth: 132, fontStyle: compState?.statoDiFatto || data.reportTextOverrides?.report?.[`sez9.statoDiFatto.${comp.id}`] ? 'normal' : 'italic' } }
    ]);
  }

  autoTable(doc, {
    startY: currentY,
    head: [['Componente / Sezione VRACU', 'Descrizione']],
    body: sez9Rows,
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.2, cellPadding: 1.4, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
    margin: { left: margin, right: margin }
  });
  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }

  if (included('actions')) {
  // --- NEW PAGE FOR AZIONI CORRETTIVE SELEZIONATE, SEZIONE 10 & 11 ---
  doc.addPage();
  currentY = 16;

  const selectedActions = reportCorrectiveActions(data);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...brand950);
  doc.text(title('actions', `PIANO D'INTERVENTO · AZIONI CORRETTIVE SELEZIONATE (${selectedActions.length})`), margin, currentY);
  currentY += 3;

  autoTable(doc, {
    startY: currentY,
    head: [['Codice', 'Azione Correttiva / Dettaglio', 'Priorità', 'Responsabile', 'Scadenza']],
    body:
      selectedActions.length > 0
        ? selectedActions.map((act) => [
            act.id,
            [act.title, act.description !== act.title ? act.description : '', reportActionFindingText(act)].filter(Boolean).join('\n'),
            act.priorita,
            act.responsabile || '—',
            act.scadenza || '—'
          ])
        : [[
            '—',
            resolveReportText(
              data.reportTextOverrides,
              'report',
              'azioni.notaVuota',
              REPORT_DEFAULT_TEXTS['azioni.notaVuota']
            ),
            '—',
            '—',
            '—'
          ]],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 6.5, cellPadding: 1.5, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7 },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      2: { cellWidth: 24 },
      3: { cellWidth: 32 },
      4: { cellWidth: 24 }
    },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  const azioniNota = resolveReportText(data.reportTextOverrides, 'report', 'azioni.notaPiano', '').trim();
  if (azioniNota && selectedActions.length > 0) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    const azLines = doc.splitTextToSize(`Nota integrativa piano d'intervento: ${azioniNota}`, contentWidth);
    doc.text(azLines, margin, currentY);
    currentY += azLines.length * 3.2 + 2;
  }
  }

  if (included('closure')) {
  if (currentY > pageHeight - 60) {
    doc.addPage();
    currentY = 16;
  }
  currentY += 2;

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...brand950);
  doc.text(title('closure', 'ANNOTAZIONI LIBERE, IMPEGNI «N.A.» E FIRME'), margin, currentY);

  currentY += 4;

  if (included('closure-notes')) {
  // Annotazioni
  const resolvedAnnotazioni = resolveReportText(
    data.reportTextOverrides,
    'report',
    'sez10.annotazioni',
    data.annotazioniLibere || 'Nessuna annotazione libera aggiuntiva.'
  );
  autoTable(doc, {
    startY: currentY,
    head: [['Annotazioni libere di sopralluogo']],
    body: [[resolvedAnnotazioni || 'Nessuna annotazione libera aggiuntiva.']],
    theme: 'grid',
    styles: { font: pdfFont, fontSize: 7, cellPadding: 2, textColor: [30, 41, 59] },
    headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
    margin: { left: margin, right: margin }
  });

  currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;

  }

  if (included('closure-signatures')) {
  // Firme con Canvas Image se presente
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...brand950);
  doc.text('Sottoscrizione del sopralluogo tecnico in sito:', margin, currentY);

  currentY += 3;

  const boxWidth = (contentWidth - 6) / 2;
  const boxHeight = 35;

  // Box Tecnico
  doc.setDrawColor(...calloutBorderColor);
  doc.setFillColor(...calloutBgColor);
  doc.roundedRect(margin, currentY, boxWidth, boxHeight, 2, 2, 'FD');
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...headerBgColor);
  doc.text('IL TECNICO INCARICATO', margin + 3, currentY + 5);
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);
  doc.text(`Nome: ${data.firme.tecnicoNome || data.general.tecnico || '—'}`, margin + 3, currentY + 10);
  doc.text(`Data: ${data.firme.tecnicoData || data.general.dataSopralluogo || '—'}`, margin + 3, currentY + 14);

  if (data.firme.tecnicoFirmaDataUrl && data.firme.tecnicoFirmaDataUrl.startsWith('data:image')) {
    try {
      doc.addImage(data.firme.tecnicoFirmaDataUrl, 'PNG', margin + 3, currentY + 16, boxWidth - 6, 16);
    } catch (e) {
      console.warn('Could not render tecnico signature in PDF:', e);
      doc.text('[Firma digitale acquisita]', margin + 3, currentY + 22);
    }
  } else {
    doc.text('(Firma non apposta)', margin + 3, currentY + 24);
  }

  // Box Referente
  const refX = margin + boxWidth + 6;
  doc.setDrawColor(...calloutBorderColor);
  doc.setFillColor(...calloutBgColor);
  doc.roundedRect(refX, currentY, boxWidth, boxHeight, 2, 2, 'FD');
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...headerBgColor);
  doc.text('IL REFERENTE IN SITO (Presa d\'atto)', refX + 3, currentY + 5);
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);
  doc.text(`Nome: ${data.firme.referenteNome || data.general.referente || '—'}`, refX + 3, currentY + 10);
  doc.text(`Data: ${data.firme.referenteData || data.general.dataSopralluogo || '—'}`, refX + 3, currentY + 14);

  if (data.firme.referenteFirmaDataUrl && data.firme.referenteFirmaDataUrl.startsWith('data:image')) {
    try {
      doc.addImage(data.firme.referenteFirmaDataUrl, 'PNG', refX + 3, currentY + 16, boxWidth - 6, 16);
    } catch (e) {
      console.warn('Could not render referente signature in PDF:', e);
      doc.text('[Firma digitale acquisita]', refX + 3, currentY + 22);
    }
  } else {
    doc.text('(Firma non apposta)', refX + 3, currentY + 24);
  }

  currentY += boxHeight + 6;
  }
  }

  const congruence = buildCongruenceReportSection(data, thresholds);
  if (congruence) {
    if (currentY > pageHeight - 36) {
      doc.addPage();
      currentY = 16;
    }
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...brand950);
    doc.text(title('congruence', congruence.title), margin, currentY);
    currentY += 3;
    if (included('congruence-table')) {
    autoTable(doc, {
      startY: currentY + 3,
      head: [congruence.headers],
      body: congruence.rows,
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 6.2, cellPadding: 1.2, textColor: [30, 41, 59] },
      headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold', fontSize: 6.8 },
      margin: { left: margin, right: margin }
    });
      currentY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
    }
    if (included('congruence-trace')) {
    autoTable(doc, {
      startY: currentY,
      head: [[`Tracciabilità dei controlli automatici · ${congruence.ruleset}`]],
      body: congruence.checks.map(text => [text]),
      theme: 'grid',
      styles: { font: pdfFont, fontSize: 6.8, cellPadding: 1.5 },
      headStyles: { font: pdfFont, fillColor: headerBgColor, textColor: 255, fontStyle: 'bold' },
      margin: { left: margin, right: margin }
    });
    }
  }

  // --- PHOTOGRAPHIC DOCUMENTATION ANNEX IN PDF ---
  if (included('photos') && data.photos && data.photos.length > 0) {
    doc.addPage();
    let photoY = 16;
    doc.setFillColor(...headerBgColor);
    doc.rect(margin, photoY, contentWidth, 8, 'F');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(title('photos', `ALLEGATO FOTOGRAFICO DI SOPRALLUOGO (${data.photos.length} RILIEVI)`), margin + 3, photoY + 5.5);

    photoY += 12;
    const imgWidth = (contentWidth - 6) / 2;
    const imgHeight = 50;
    let col = 0;

    for (let idx = 0; idx < data.photos.length; idx++) {
      const photo = data.photos[idx];
      const posX = margin + (col * (imgWidth + 6));

      if (photoY + imgHeight + 14 > pageHeight - 16) {
        doc.addPage();
        photoY = 16;
        col = 0;
      }

      try {
        doc.addImage(photo.dataUrl, 'JPEG', posX, photoY, imgWidth, imgHeight);
        doc.setDrawColor(203, 213, 225);
        doc.rect(posX, photoY, imgWidth, imgHeight);

        // Caption Box
        doc.setFillColor(...calloutBgColor);
        doc.rect(posX, photoY + imgHeight, imgWidth, 10, 'F');
        doc.setDrawColor(203, 213, 225);
        doc.rect(posX, photoY + imgHeight, imgWidth, 10);

        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(...brand950);
        doc.text(`Foto ${idx + 1}: ${photo.componentLabel || 'Rilievo'} (${photo.sectionRef})`, posX + 2, photoY + imgHeight + 4);

        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(6);
        doc.setTextColor(71, 85, 105);
        const captionText = photo.caption ? photo.caption.substring(0, 55) : 'Nessuna didascalia';
        doc.text(captionText, posX + 2, photoY + imgHeight + 8);
      } catch (e) {
        console.warn('Could not add image to PDF:', e);
      }

      col++;
      if (col === 2) {
        col = 0;
        photoY += imgHeight + 14;
      }
    }
  }

  // --- HEADER AND FOOTER ON ALL PAGES ---
  const totalPages = doc.getNumberOfPages();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Header on pages > 1
    if (i > 1) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...accentHeaderBgColor);
      doc.text(`VRACU — Check List di Sopralluogo · ${data.general.denominazione || 'Sopralluogo Tecnico'} (${data.general.dataSopralluogo || ''})`, margin, 9);
      doc.setDrawColor(...calloutBorderColor);
      doc.line(margin, 10.5, pageWidth - margin, 10.5);
    }

    // Footer on all pages
    const resolvedFooter = resolveReportText(
      data.reportTextOverrides,
      'report',
      'footer.text',
      'Valutazione del Rischio Acque e Legionellosi — D.Lgs. 18/2023 · Rapporti ISTISAN 22/32 · Accordo 7 maggio 2015 All. 12'
    ).replace(/\r?\n/g, ' · ');
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

    const footerTrunc = doc.splitTextToSize(`${pdfStatus} · ${revisionLabel} · ${resolvedFooter}`, contentWidth - 26)[0];
    doc.text(footerTrunc, margin, pageHeight - 6);
    doc.text(`Pagina ${i} di ${totalPages}`, pageWidth - margin - 20, pageHeight - 6);
  }

  return doc;
}

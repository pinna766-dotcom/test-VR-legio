import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { evaluateCrossConsistencyChecks } from './vracu.logic';
import { buildCongruenceReportSection, includesReportSection, numberedWordOutline, wordSubId, type ReportSectionId } from './vracu-report-sections';
import { CrossConsistencyCheckResult, VracuChecklistData } from './vracu.types';
import { buildWordReportModel } from './vracu.word-model';
import { splitReportBulletLines } from './vracu.report-text';

const DOC_FONT = 'Inter';
const COLOR_BRAND_950 = '051E30';
const COLOR_BRAND_900 = '082F49';
const COLOR_BRAND_700 = '075985';
const COLOR_TEXT = '1E293B';
const COLOR_MUTED = '64748B';
const COLOR_CALLOUT_BG = 'F0F7FF';
const COLOR_CALLOUT_BORDER = 'BAE0FD';
const COLOR_ALT_ROW = 'F8FAFC';
const COLOR_BORDER = 'CBD5E1';

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
  left: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
  right: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' }
};

const CELL_MARGINS = {
  top: 90,
  bottom: 90,
  left: 120,
  right: 120
};

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    if (!dataUrl || !dataUrl.includes(',')) return null;
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function pHeading1(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 140 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: COLOR_BRAND_700, space: 4 }
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 30,
        color: COLOR_BRAND_900,
        font: DOC_FONT
      })
    ]
  });
}

function pHeading2(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 220, after: 80 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 24,
        color: COLOR_BRAND_700,
        font: DOC_FONT
      })
    ]
  });
}

function pBody(text: string, options: { italic?: boolean; boldPrefix?: string; spaceAfter?: number } = {}): Paragraph {
  const children: TextRun[] = [];
  if (options.boldPrefix) {
    children.push(
      new TextRun({
        text: options.boldPrefix,
        bold: true,
        size: 21,
        color: COLOR_TEXT,
        font: DOC_FONT
      })
    );
  }
  const lines = (text || '').split(/\r?\n/);
  lines.forEach((line, idx) => {
    children.push(
      new TextRun({
        text: line,
        break: idx > 0 ? 1 : undefined,
        italics: !!options.italic,
        size: 21,
        color: options.italic ? COLOR_MUTED : COLOR_TEXT,
        font: DOC_FONT
      })
    );
  });
  return new Paragraph({
    spacing: { after: options.spaceAfter ?? 100, line: 276 },
    children
  });
}

function pBullet(text: string, italic = false): Paragraph {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 70, line: 264 },
    children: [
      new TextRun({
        text,
        italics: italic,
        size: 21,
        color: italic ? COLOR_MUTED : COLOR_TEXT,
        font: DOC_FONT
      })
    ]
  });
}

function pBullets(text: string, options: { italic?: boolean } = {}): Paragraph[] {
  return splitReportBulletLines(text).map((line) => pBullet(line, options.italic));
}

function createCalloutBox(title: string, bodyText: string): Table {
  const lines = (bodyText || '').split(/\r?\n/);
  const runs: TextRun[] = [
    new TextRun({ text: `${title} `, bold: true, size: 20, color: COLOR_BRAND_900, font: DOC_FONT }),
    ...lines.map(
      (line, idx) =>
        new TextRun({
          text: line,
          break: idx > 0 ? 1 : undefined,
          size: 20,
          color: COLOR_TEXT,
          font: DOC_FONT
        })
    )
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_CALLOUT_BORDER },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_CALLOUT_BORDER },
      left: { style: BorderStyle.SINGLE, size: 6, color: COLOR_CALLOUT_BORDER },
      right: { style: BorderStyle.SINGLE, size: 6, color: COLOR_CALLOUT_BORDER }
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: COLOR_CALLOUT_BG, type: ShadingType.CLEAR, color: 'auto' },
            margins: { top: 120, bottom: 120, left: 160, right: 160 },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: runs
              })
            ]
          })
        ]
      })
    ]
  });
}

function createStyledTable(headers: string[], rows: string[][], colWidthsPct?: number[]): Table {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, idx) =>
      new TableCell({
        shading: { fill: COLOR_BRAND_900, type: ShadingType.CLEAR, color: 'auto' },
        margins: CELL_MARGINS,
        width: colWidthsPct && colWidthsPct[idx] ? { size: colWidthsPct[idx], type: WidthType.PERCENTAGE } : undefined,
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: h,
                bold: true,
                size: 19,
                color: 'FFFFFF',
                font: DOC_FONT
              })
            ]
          })
        ]
      })
    )
  });

  const dataRows = rows.map((row, rIdx) =>
    new TableRow({
      children: row.map((cellVal, cIdx) =>
        new TableCell({
          shading: rIdx % 2 === 1 ? { fill: COLOR_ALT_ROW, type: ShadingType.CLEAR, color: 'auto' } : undefined,
          margins: CELL_MARGINS,
          width: colWidthsPct && colWidthsPct[cIdx] ? { size: colWidthsPct[cIdx], type: WidthType.PERCENTAGE } : undefined,
          children: [
            new Paragraph({
              children: (cellVal || '—').split(/\r?\n/).map((line, idx) =>
                new TextRun({
                  text: line,
                  break: idx > 0 ? 1 : undefined,
                  bold: cIdx === 0 && headers.length === 2,
                  size: 19,
                  color: COLOR_TEXT,
                  font: DOC_FONT
                })
              )
            })
          ]
        })
      )
    })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [headerRow, ...dataRows]
  });
}

export async function generateVracuWordDoc(
  data: VracuChecklistData,
  thresholds = DEFAULT_ALERT_THRESHOLDS,
  checks: CrossConsistencyCheckResult[] = evaluateCrossConsistencyChecks(data, thresholds).checks,
  issue?: { number: number; technician: string; issuedAt: string }
): Promise<Blob> {
  const m = buildWordReportModel(data, thresholds, issue);
  const includedChapters = numberedWordOutline(data);
  const outline = new Map(includedChapters.flatMap(chapter =>
    [chapter, ...chapter.children].map(entry => [entry.id, entry.label] as const)
  ));
  const subsection = <T>(id: ReportSectionId, body: () => T[]) => {
    const title = outline.get(id);
    return title ? [pHeading2(title), ...body()] : [];
  };
  const congruence = buildCongruenceReportSection(data, thresholds, { ...evaluateCrossConsistencyChecks(data, thresholds), checks });
  const denominazione = data.general.denominazione || 'Struttura in esame';

  const techSigBytes = dataUrlToUint8Array(m.cap10.approvazione.tecnicoFirmaDataUrl);
  const respSigBytes = dataUrlToUint8Array(m.cap10.approvazione.responsabileFirmaDataUrl);

  const signatureRows = [
    new TableRow({
      children: [
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: 'Tecnico incaricato', bold: true, size: 20, color: COLOR_TEXT, font: DOC_FONT })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.tecnicoNominativo, size: 20, color: COLOR_TEXT, font: DOC_FONT })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.tecnicoData, size: 20, color: COLOR_TEXT, font: DOC_FONT })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [
            techSigBytes
              ? new Paragraph({
                  children: [
                    new ImageRun({
                      data: techSigBytes,
                      transformation: { width: 110, height: 42 },
                      type: 'png'
                    })
                  ]
                })
              : new Paragraph({ children: [new TextRun({ text: '_________________________', size: 18, color: COLOR_MUTED, font: DOC_FONT })] })
          ]
        })
      ]
    }),
    new TableRow({
      children: [
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: 'Responsabile della struttura / gestore', bold: true, size: 20, color: COLOR_TEXT, font: DOC_FONT })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.responsabileNominativo, size: 20, color: COLOR_TEXT, font: DOC_FONT })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.responsabileData, size: 20, color: COLOR_TEXT, font: DOC_FONT })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [
            respSigBytes
              ? new Paragraph({
                  children: [
                    new ImageRun({
                      data: respSigBytes,
                      transformation: { width: 110, height: 42 },
                      type: 'png'
                    })
                  ]
                })
              : new Paragraph({ children: [new TextRun({ text: '_________________________', size: 18, color: COLOR_MUTED, font: DOC_FONT })] })
          ]
        })
      ]
    })
  ];

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: ['Ruolo', 'Nominativo', 'Data', 'Firma'].map(
          (h) =>
            new TableCell({
              shading: { fill: COLOR_BRAND_900, type: ShadingType.CLEAR, color: 'auto' },
              margins: CELL_MARGINS,
              children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 19, color: 'FFFFFF', font: DOC_FONT })] })]
            })
        )
      }),
      ...signatureRows
    ]
  });

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: DOC_FONT,
            size: 21,
            color: COLOR_TEXT
          }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1100, bottom: 1100, left: 1100, right: 1100 }
          }
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `VRACU  |  RELAZIONE TECNICA LEGIONELLA — ${denominazione}`,
                    bold: true,
                    size: 17,
                    color: COLOR_BRAND_700,
                    font: DOC_FONT
                  })
                ]
              })
            ]
          })
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${m.footerText}  |  Pagina `,
                    size: 17,
                    color: COLOR_MUTED,
                    font: DOC_FONT
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 17, color: COLOR_MUTED, font: DOC_FONT }),
                  new TextRun({ text: ' di ', size: 17, color: COLOR_MUTED, font: DOC_FONT }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 17, color: COLOR_MUTED, font: DOC_FONT })
                ]
              })
            ]
          })
        },
        children: [
          // COVER / PAGE 1
          new Paragraph({
            spacing: { before: 200, after: 80 },
            children: [
              new TextRun({
                text: m.cover.eyebrow,
                bold: true,
                size: 20,
                color: COLOR_BRAND_700,
                font: DOC_FONT
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 140 },
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_BRAND_700, space: 6 }
            },
            children: [
              new TextRun({
                text: m.cover.title,
                bold: true,
                size: 46,
                color: COLOR_BRAND_950,
                font: DOC_FONT
              })
            ]
          }),
          new Paragraph({
            spacing: { before: 120, after: 40 },
            children: [
              new TextRun({
                text: m.cover.subtitle,
                size: 28,
                color: COLOR_MUTED,
                font: DOC_FONT
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 280 },
            children: [
              new TextRun({
                text: m.cover.tagline,
                italics: true,
                size: 21,
                color: COLOR_BRAND_700,
                font: DOC_FONT
              })
            ]
          }),

          createStyledTable(
            ['Dato Identificativo', 'Valore Rilevato'],
            m.metadataRows.map((r) => [r.label, r.value]),
            [35, 65]
          ),

          new Paragraph({ text: '', spacing: { after: 220 } }),
          createCalloutBox('Natura del documento:', m.cover.naturaDocumento),

          ...(includedChapters.length || congruence ? [
            new Paragraph({ children: [new PageBreak()] }),
            pHeading1('Indice'),
            ...includedChapters.flatMap(section => [
              pBody(section.label, { spaceAfter: 60 }),
              ...section.children.map(sub => pBody(`    ${sub.label}`, { spaceAfter: 25 }))
            ]),
            ...(congruence ? [pBody(`${includedChapters.length + 1}. ${congruence.title}`, { spaceAfter: 60 })] : []),
            createCalloutBox('Nota metodologica:', m.indice.notaMetodologica),
            new Paragraph({ children: [new PageBreak()] })
          ] : []),

          ...(includesReportSection(data, 'word-1') ? [
          // CAPITOLO 1
          pHeading1(outline.get('word-1')!),
          ...subsection('word-sub-1.1', () => [
            pBody(m.cap1.premessa)
          ]),
          ...subsection('word-sub-1.2', () => [
            pBody(m.cap1.scopo)
          ]),
          ...subsection('word-sub-1.3', () => [
            ...pBullets(m.cap1.campoApplicazione)
          ]),
          ...subsection('word-sub-1.4', () => [
            pBody(m.cap1.obiettivi)
          ]),
          ...subsection('word-sub-1.5', () => [
            ...pBullets(m.cap1.destinatariResponsabilita)
          ]),
          createCalloutBox('Distinzione dal DVR:', m.cap1.distinzioneDvr)
          ] : []),
          ...(includesReportSection(data, 'word-2') ? [
          // CAPITOLO 2
          pHeading1(outline.get('word-2')!),
          pBody(m.cap2.intro),
          ...subsection('word-sub-2.1', () => [
            ...splitReportBulletLines(m.cap2.riferimentiNazionali).map((line) => pBullet(line))
          ]),
          ...subsection('word-sub-2.2', () => [
            ...splitReportBulletLines(m.cap2.lineeGuidaTecniche).map((line) => pBullet(line))
          ]),
          ...subsection('word-sub-2.3', () => [
            ...pBullets(m.cap2.normeTecnicheApplicabili)
          ]),
          ...subsection('word-sub-2.4', () => [
            createStyledTable(
              ['Documento / fonte', 'Data o revisione', 'Esito / riferimento'],
              m.cap2.documentazioneEsaminata.map((d) => [d.documento, d.dataRevisione, d.esitoRiferimento]),
              [40, 25, 35]
            )
          ]),
          new Paragraph({ text: '', spacing: { after: 140 } }),
          createCalloutBox('Applicabilità:', m.cap2.applicabilita)
          ] : []),
          ...(includesReportSection(data, 'word-3') ? [
          // CAPITOLO 3
          pHeading1(outline.get('word-3')!),
          ...subsection('word-sub-3.1', () => [
            createStyledTable(
              ['Dato', 'Informazione'],
              m.cap3.datiIdentificativi.map((d) => [d.label, d.value]),
              [35, 65]
            )
          ]),
          ...subsection('word-sub-3.2', () => [
            ...pBullets(m.cap3.attivitaEdificio)
          ]),
          ...subsection('word-sub-3.4', () => [
            ...pBullets(m.cap3.utentiVulnerabilita)
          ]),
          ...subsection('word-sub-3.5', () => [
            ...pBullets(m.cap3.modalitaUtilizzo)
          ]),
          ...subsection('word-sub-3.6', () => [
            createStyledTable(
              ['Funzione / ruolo', 'Responsabile', 'Compito / delega', 'Recapito o riferimento'],
              m.cap3.organizzazioneResponsabilita.map((o) => [o.funzione, o.responsabile, o.compito, o.recapito]),
              [25, 25, 30, 20]
            )
          ]),
          ] : []),
          ...(includesReportSection(data, 'word-4') ? [
          // CAPITOLO 4
          pHeading1(outline.get('word-4')!),
          pBody(m.cap4.intro),
          createCalloutBox('Regola per sistemi assenti:', m.cap4.regolaSistemiAssentiNote),
          ...m.cap4.sistemi.flatMap((sys) => subsection(wordSubId(sys.code), () => [
            pBody(sys.intro, { italic: true, spaceAfter: 40 }),
            ...pBullets(sys.content)
          ]))
          ] : []),
          ...(includesReportSection(data, 'word-5') ? [
          // CAPITOLO 5
          pHeading1(outline.get('word-5')!),
          ...subsection('word-sub-5.1', () => [
            createStyledTable(
              ['Aspetto', 'Dato'],
              m.cap5.dataModalita.map((r) => [r.label, r.value]),
              [32, 68]
            )
          ]),
          ...subsection('word-sub-5.2', () => [
            ...pBullets(m.cap5.documentazioneAcquisita)
          ]),
          ...subsection('word-sub-5.3', () => [
            ...pBullets(m.cap5.verificheVisiveImpiantistiche)
          ]),
          ...subsection('word-sub-5.4', () => [
            m.cap5.rilieviStrumentali.length > 0
              ? createStyledTable(
                  ['ID punto', 'Sistema / ubicazione', 'Parametro', 'Valore e unità', 'Data / ora', 'Strumento / note'],
                  m.cap5.rilieviStrumentali.map((r) => [r.idPunto, r.sistemaUbicazione, r.parametro, r.valoreUnita, r.dataOra, r.strumentoNote])
                )
              : pBody(m.cap5.rilieviStrumentaliVuoto)
          ]),
          ...subsection('word-sub-5.5', () => [
            ...pBullets(m.cap5.condizioniEsercizio)
          ]),
          ...subsection('word-sub-5.6', () => [
            ...pBullets(m.cap5.evidenzeFotografiche)
          ]),
          ...subsection('word-sub-5.7', () => [
            m.cap5.criticitaRiscontrate.length > 0
              ? createStyledTable(
                  ['ID', 'Evidenza / criticità', 'Fonte', 'Possibile rilevanza', 'Approfondimento richiesto'],
                  m.cap5.criticitaRiscontrate.map((c) => [c.id, c.evidenza, c.fonte, c.rilevanza, c.approfondimento]),
                  [12, 34, 18, 18, 18]
                )
              : pBody(m.cap5.criticitaVuoto)
          ]),
          ] : []),
          ...(includesReportSection(data, 'word-6') ? [
          // CAPITOLO 6
          pHeading1(outline.get('word-6')!),
          ...subsection('word-sub-6.1', () => [
            pBody(m.cap6.inquadramentoPericolo)
          ]),
          ...subsection('word-sub-6.2', () => [
            ...pBullets(m.cap6.sistemiPuntiRischio)
          ]),
          ...subsection('word-sub-6.3', () => [
            createStyledTable(
              ['Impianto', 'SI', 'NO (+1)', 'N.A.', 'Non verif.', 'Compl.', 'Codici NO', 'Esito / Livello'],
              m.cap6.fattoriRischioAllegato12.map((f) => [
                f.impianto,
                String(f.si),
                String(f.no),
                String(f.na),
                String(f.nonVerificato),
                `${f.completamentoPercentuale}%`,
                f.codiciNo,
                f.esito
              ]),
              [22, 6, 8, 6, 9, 8, 17, 24]
            ),
            ...(m.cap6.fattoriRischioAllegato12.some((f) => f.livelloDefinitivoImpossibile)
              ? [
                  createCalloutBox(
                    'Checklist Allegato 12 incompleta:',
                    'Uno o più impianti presentano risposte applicabili in stato «Non verificato». Le risposte mancanti non sono mai considerate Sì e non è attribuito alcun livello definitivo fino al completamento delle verifiche.'
                  )
                ]
              : [])
          ]),
          ...subsection('word-sub-6.4', () => [
            ...pBullets(m.cap6.misurePreventiveEsistenti)
          ]),
          ...subsection('word-sub-6.5', () => [
            ...pBullets(m.cap6.metodoRisultatoIntro),
            ...(m.cap6.istisanSummary.isIncompleta
              ? [
                  createCalloutBox(
                    'Completezza valutazione:',
                    [`${m.cap6.istisanSummary.livelloLabel}.`, ...m.cap6.istisanSummary.motiviIncompletezza].join('\n')
                  )
                ]
              : []),
            pBody(
              m.cap6.istisanSummary.punteggio !== null
                ? `P = ${m.cap6.istisanSummary.probabilita}/5 · G = ${m.cap6.istisanSummary.gravita}/5 · R = ${m.cap6.istisanSummary.punteggio}/25 (${m.cap6.istisanSummary.livelloLabel}).`
                : `${m.cap6.istisanSummary.livelloLabel}.`,
              { boldPrefix: 'Sintesi ISTISAN 22/32: ' }
            ),
            ...pBullets([
              m.cap6.istisanSummary.punteggio !== null ? m.cap6.istisanSummary.worstEventSummary : '',
              m.cap6.istisanSummary.giudizioSintetico
            ].join('\n')),
            ...(m.cap6.tabellaValutazione.length > 0
              ? m.cap6.tabellaValutazione.flatMap((t, idx) => [
                  pBody(`${idx + 1}. ${t.sistemaComponente} — Stato: ${t.statoCompletezza}`, {
                    boldPrefix: 'Evento pericoloso: ',
                    spaceAfter: 40
                  }),
                  createStyledTable(
                    ['Campo valutazione (ISTISAN 22/32)', 'Valore / Evidenza rilevata'],
                    [
                      ['Pericolo', t.pericolo],
                      ['Evento pericoloso', t.eventoPericoloso],
                      ['Evidenza', t.evidenza],
                      ['P iniziale', t.pIniziale],
                      ['G iniziale', t.gIniziale],
                      ['R iniziale', t.rIniziale],
                      ['Misure di controllo', t.misureControllo],
                      ['Validazione', t.validazione],
                      ['P rivalutata', t.pRivalutata],
                      ['G rivalutata', t.gRivalutata],
                      ['R rivalutato', t.rRivalutato],
                      ['Azioni di miglioramento', t.azioniMiglioramento],
                      ['Responsabile', t.responsabile],
                      ['Scadenza', t.scadenza],
                      ['Rischio atteso', t.rischioAtteso]
                    ],
                    [30, 70]
                  ),
                  new Paragraph({ text: '', spacing: { after: 120 } })
                ])
              : [
                  pBody(
                    'Nessun evento pericoloso risulta ancora inserito dal professionista nella tabella di valutazione a tre stadi (ISTISAN 22/32). Gli eventuali esempi dimostrativi dell’applicativo sono esclusi dal presente documento.',
                    { italic: true, spaceAfter: 120 }
                  )
                ])
          ]),
          ...subsection('word-sub-6.6', () => [
            ...pBullets(m.cap6.criticitaPriorita)
          ]),
          ...subsection('word-sub-6.7', () => [
            ...pBullets(m.cap6.rischioResiduo)
          ]),
          createCalloutBox('Supporto tecnico e responsabilità professionale:', m.cap6.supportoTecnicoNote)
          ] : []),
          ...(includesReportSection(data, 'word-7') ? [
          // CAPITOLO 7
          pHeading1(outline.get('word-7')!),
          ...subsection('word-sub-7.1', () => [
            pBody(m.cap7.finalita)
          ]),
          ...subsection('word-sub-7.2', () => [
            ...pBullets(m.cap7.dimensionamentoCampionamento),
            m.cap7.pianoCampionamento.length > 0
              ? createStyledTable(
                  ['ID campione', 'Punto / sistema', 'Data e modalità', 'Analisi richiesta', 'Laboratorio', 'Note'],
                  m.cap7.pianoCampionamento.map((p) => [p.idCampione, p.puntoSistema, p.dataModalita, p.analisiRichiesta, p.laboratorio, p.note])
                )
              : pBody(m.cap7.pianoCampionamentoVuoto)
          ]),
          ...subsection('word-sub-7.5', () => [
            ...pBullets(m.cap7.metodoAnalitico)
          ]),
          ...subsection('word-sub-7.6', () => [
            m.cap7.risultati.length > 0
              ? createStyledTable(
                  ['ID campione', 'Parametro / metodo', 'Risultato e unità', 'Data rapporto', 'Rapporto / Esito'],
                  m.cap7.risultati.map((r) => [r.idCampione, r.parametroMetodo, r.risultatoUnita, r.dataRapporto, r.rapportoProva])
                )
              : pBody(m.cap7.risultatiVuoto),
            ...(m.cap7.refertiAttesiEntro ? [pBody(`Referti attesi entro: ${m.cap7.refertiAttesiEntro}`)] : []),
            pBody(m.cap7.rapportiProvaAllegati)
          ]),
          ...subsection('word-sub-7.7', () => [
            ...pBullets(m.cap7.interpretazioneEsito),
            ...(m.cap7.assenzaDatiAnalitici
              ? [createCalloutBox('Assenza di dati analitici:', m.cap7.assenzaDatiAnaliticiNote)]
              : [])
          ]),
          ] : []),
          ...(includesReportSection(data, 'word-8') ? [
          // CAPITOLO 8
          pHeading1(outline.get('word-8')!),
          pBody(m.cap8.intro),
          ...m.cap8.misure.flatMap((mis) => subsection(wordSubId(mis.code), () => [
            pBody(mis.intro, { italic: true, spaceAfter: 40 }),
            ...pBullets(mis.description),
            ...pBullets(mis.applicabileText, { italic: true })
          ]))
          ] : []),
          ...(includesReportSection(data, 'word-9') ? [
          // CAPITOLO 9
          pHeading1(outline.get('word-9')!),
          ...subsection('word-sub-9.1', () => [
            m.cap9.misureCorrettive.length > 0
              ? createStyledTable(
                  ['ID', 'Azione / motivazione', 'Priorità', 'Responsabile', 'Scadenza', 'Evidenza di chiusura'],
                  m.cap9.misureCorrettive.map((c) => [c.id, c.azioneMotivazione, c.priorita, c.responsabile, c.scadenza, c.evidenzaChiusura])
                )
              : pBody(m.cap9.nessunaAzioneCorrettivaNote)
          ]),
          ...subsection('word-sub-9.2', () => [
            createStyledTable(
              ['Attività / parametro', 'Punto / sistema', 'Frequenza e criterio', 'Responsabile', 'Registrazione'],
              m.cap9.manutenzioneFrequenze.map((mf) => [mf.attivitaParametro, mf.puntoSistema, mf.frequenzaCriterio, mf.responsabile, mf.registrazione])
            )
          ]),
          ...subsection('word-sub-9.5', () => [
            ...pBullets(m.cap9.gestioneAnomalie)
          ]),
          ...subsection('word-sub-9.7', () => [
            ...pBullets(m.cap9.responsabilita)
          ]),
          ...subsection('word-sub-9.8', () => [
            ...pBullets(m.cap9.registrazioniConservazione)
          ]),
          ] : []),
          ...(includesReportSection(data, 'word-10') ? [
          // CAPITOLO 10
          pHeading1(outline.get('word-10')!),
          ...subsection('word-sub-10.1', () => [
            ...pBullets(m.cap10.sintesiEvidenze)
          ]),
          ...subsection('word-sub-10.2', () => [
            ...pBullets(m.cap10.esitoValutazione)
          ]),
          ...subsection('word-sub-10.3', () => [
            ...pBullets(m.cap10.criticitaInterventiPrioritari)
          ]),
          ...subsection('word-sub-10.5', () => [
            ...pBullets(m.cap10.aggiornamentoValutazione)
          ]),
          ...subsection('word-sub-10.6', () => [
            signatureTable
          ]),
          ] : []),
          ...(includesReportSection(data, 'word-11') ? [
          // CAPITOLO 11
          pHeading1(outline.get('word-11')!),
          pBody(m.cap11.intro),
          ...subsection('word-sub-11.1', () => [
            createStyledTable(
              ['Lettera / ID', 'Allegato', 'Riferimento / data', 'Stato'],
              m.cap11.allegati.map((a) => [a.lettera, a.allegato, a.riferimentoData, a.stato]),
              [14, 34, 28, 24]
            )
          ]),
          ...subsection('word-sub-11.2', () => [
            ...splitReportBulletLines(m.cap11.riferimentiConsultati).map((line) => pBullet(line))
          ]),
          ] : []),
          ...(congruence ? [
            pHeading1(`${includedChapters.length + 1}. ${congruence.title}`),
            ...(includesReportSection(data, 'congruence-table') ? [
            createStyledTable(congruence.headers, congruence.rows, [19, 18, 8, 14, 25, 16]),
            ] : []),
            ...(includesReportSection(data, 'congruence-trace') ? [
            pHeading2('Tracciabilità dei controlli automatici'),
            pBody(`Regole ${congruence.ruleset}.`),
            ...congruence.checks.map(text => pBody(text))
            ] : [])
          ] : [])

        ]
      }
    ]
  });

  return await Packer.toBlob(doc);
}

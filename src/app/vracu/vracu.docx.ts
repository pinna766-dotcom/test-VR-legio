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
import { buildCongruenceReportSection, includesReportSection, WORD_REPORT_SECTIONS } from './vracu-report-sections';
import { CrossConsistencyCheckResult, VracuChecklistData } from './vracu.types';
import { buildWordReportModel } from './vracu.word-model';
import { splitReportBulletLines, WORD_SAMPLING_CHAPTER_TITLE } from './vracu.report-text';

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
  const includedChapters = WORD_REPORT_SECTIONS.filter(section => includesReportSection(data, section.id));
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

          ...(includedChapters.length ? [
            new Paragraph({ children: [new PageBreak()] }),
            pHeading1('Indice'),
            ...includedChapters.map(section => pBody(section.label, { spaceAfter: 60 })),
            createCalloutBox('Nota metodologica:', m.indice.notaMetodologica),
            new Paragraph({ children: [new PageBreak()] })
          ] : []),

          ...(includesReportSection(data, 'word-1') ? [
          // CAPITOLO 1
          pHeading1('1. Premessa e finalità'),
          pHeading2('1.1 Premessa'),
          pBody(m.cap1.premessa),
          pHeading2('1.2 Scopo della valutazione'),
          pBody(m.cap1.scopo),
          pHeading2('1.3 Campo di applicazione'),
          ...pBullets(m.cap1.campoApplicazione),
          pHeading2('1.4 Obiettivi'),
          pBody(m.cap1.obiettivi),
          pHeading2('1.5 Destinatari e responsabilità'),
          ...pBullets(m.cap1.destinatariResponsabilita),
          createCalloutBox('Distinzione dal DVR:', m.cap1.distinzioneDvr)
          ] : []),
          ...(includesReportSection(data, 'word-2') ? [
          // CAPITOLO 2
          pHeading1('2. Riferimenti normativi e documentali'),
          pBody(m.cap2.intro),
          pHeading2('2.1 Riferimenti normativi nazionali'),
          ...splitReportBulletLines(m.cap2.riferimentiNazionali).map((line) => pBullet(line)),
          pHeading2('2.2 Linee guida e documenti tecnici'),
          ...splitReportBulletLines(m.cap2.lineeGuidaTecniche).map((line) => pBullet(line)),
          pHeading2('2.3 Norme tecniche applicabili'),
          ...pBullets(m.cap2.normeTecnicheApplicabili),
          pHeading2('2.4 Documentazione esaminata'),
          createStyledTable(
            ['Documento / fonte', 'Data o revisione', 'Esito / riferimento'],
            m.cap2.documentazioneEsaminata.map((d) => [d.documento, d.dataRevisione, d.esitoRiferimento]),
            [40, 25, 35]
          ),
          new Paragraph({ text: '', spacing: { after: 140 } }),
          createCalloutBox('Applicabilità:', m.cap2.applicabilita)
          ] : []),
          ...(includesReportSection(data, 'word-3') ? [
          // CAPITOLO 3
          pHeading1('3. Identificazione e descrizione della struttura'),
          pHeading2('3.1 Dati identificativi'),
          createStyledTable(
            ['Dato', 'Informazione'],
            m.cap3.datiIdentificativi.map((d) => [d.label, d.value]),
            [35, 65]
          ),
          pHeading2('3.2–3.3 Attività, destinazione d’uso e caratteristiche dell’edificio'),
          ...pBullets(m.cap3.attivitaEdificio),
          pHeading2('3.4 Utenti e potenziale vulnerabilità'),
          ...pBullets(m.cap3.utentiVulnerabilita),
          pHeading2('3.5 Modalità e periodo di utilizzo'),
          ...pBullets(m.cap3.modalitaUtilizzo),
          pHeading2('3.6 Organizzazione e responsabilità'),
          createStyledTable(
            ['Funzione / ruolo', 'Responsabile', 'Compito / delega', 'Recapito o riferimento'],
            m.cap3.organizzazioneResponsabilita.map((o) => [o.funzione, o.responsabile, o.compito, o.recapito]),
            [25, 25, 30, 20]
          )
          ] : []),
          ...(includesReportSection(data, 'word-4') ? [
          // CAPITOLO 4
          pHeading1('4. Descrizione degli impianti idrici e tecnologici'),
          pBody(m.cap4.intro),
          createCalloutBox('Regola per sistemi assenti:', m.cap4.regolaSistemiAssentiNote),
          ...m.cap4.sistemi.flatMap((sys) => [
            pHeading2(sys.title),
            pBody(sys.intro, { italic: true, spaceAfter: 40 }),
            ...pBullets(sys.content)
          ])
          ] : []),
          ...(includesReportSection(data, 'word-5') ? [
          // CAPITOLO 5
          pHeading1('5. Sopralluogo e acquisizione delle informazioni'),
          pHeading2('5.1 Data e modalità'),
          createStyledTable(
            ['Aspetto', 'Dato'],
            m.cap5.dataModalita.map((r) => [r.label, r.value]),
            [32, 68]
          ),
          pHeading2('5.2 Documentazione acquisita'),
          ...pBullets(m.cap5.documentazioneAcquisita),
          pHeading2('5.3 Verifiche visive e impiantistiche'),
          ...pBullets(m.cap5.verificheVisiveImpiantistiche),
          pHeading2('5.4 Rilievi strumentali e misurazioni'),
          m.cap5.rilieviStrumentali.length > 0
            ? createStyledTable(
                ['ID punto', 'Sistema / ubicazione', 'Parametro', 'Valore e unità', 'Data / ora', 'Strumento / note'],
                m.cap5.rilieviStrumentali.map((r) => [r.idPunto, r.sistemaUbicazione, r.parametro, r.valoreUnita, r.dataOra, r.strumentoNote])
              )
            : pBody(m.cap5.rilieviStrumentaliVuoto),
          pHeading2('5.5 Condizioni di esercizio'),
          ...pBullets(m.cap5.condizioniEsercizio),
          pHeading2('5.6 Evidenze fotografiche'),
          ...pBullets(m.cap5.evidenzeFotografiche),
          pHeading2('5.7 Criticità riscontrate'),
          m.cap5.criticitaRiscontrate.length > 0
            ? createStyledTable(
                ['ID', 'Evidenza / criticità', 'Fonte', 'Possibile rilevanza', 'Approfondimento richiesto'],
                m.cap5.criticitaRiscontrate.map((c) => [c.id, c.evidenza, c.fonte, c.rilevanza, c.approfondimento]),
                [12, 34, 18, 18, 18]
              )
            : pBody(m.cap5.criticitaVuoto)
          ] : []),
          ...(includesReportSection(data, 'word-6') ? [
          // CAPITOLO 6
          pHeading1('6. Identificazione dei pericoli e valutazione del rischio'),
          pHeading2('6.1 Inquadramento del pericolo'),
          pBody(m.cap6.inquadramentoPericolo),
          pHeading2('6.2 Sistemi e punti potenzialmente a rischio'),
          ...pBullets(m.cap6.sistemiPuntiRischio),
          pHeading2('6.3 Fattori di rischio (Allegato 12 LG 7 maggio 2015 — sistema separato da ISTISAN 22/32)'),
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
            : []),
          pHeading2('6.4 Misure preventive esistenti'),
          ...pBullets(m.cap6.misurePreventiveEsistenti),
          pHeading2('6.5 Metodo e risultato della valutazione'),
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
              ]),
          pHeading2('6.6 Criticità e priorità'),
          ...pBullets(m.cap6.criticitaPriorita),
          pHeading2('6.7 Rischio residuo e ruolo professionale'),
          ...pBullets(m.cap6.rischioResiduo),
          createCalloutBox('Supporto tecnico e responsabilità professionale:', m.cap6.supportoTecnicoNote)
          ] : []),
          ...(includesReportSection(data, 'word-7') ? [
          // CAPITOLO 7
          pHeading1(WORD_SAMPLING_CHAPTER_TITLE),
          pHeading2('7.1 Finalità'),
          pBody(m.cap7.finalita),
          pHeading2('7.2–7.4 Piano, punti e modalità di campionamento'),
          ...pBullets(m.cap7.dimensionamentoCampionamento),
          m.cap7.pianoCampionamento.length > 0
            ? createStyledTable(
                ['ID campione', 'Punto / sistema', 'Data e modalità', 'Analisi richiesta', 'Laboratorio', 'Note'],
                m.cap7.pianoCampionamento.map((p) => [p.idCampione, p.puntoSistema, p.dataModalita, p.analisiRichiesta, p.laboratorio, p.note])
              )
            : pBody(m.cap7.pianoCampionamentoVuoto),
          pHeading2('7.5 Metodo analitico'),
          ...pBullets(m.cap7.metodoAnalitico),
          pHeading2('7.6 Risultati'),
          m.cap7.risultati.length > 0
            ? createStyledTable(
                ['ID campione', 'Parametro / metodo', 'Risultato e unità', 'Data rapporto', 'Rapporto / Esito'],
                m.cap7.risultati.map((r) => [r.idCampione, r.parametroMetodo, r.risultatoUnita, r.dataRapporto, r.rapportoProva])
              )
            : pBody(m.cap7.risultatiVuoto),
          ...(m.cap7.refertiAttesiEntro ? [pBody(`Referti attesi entro: ${m.cap7.refertiAttesiEntro}`)] : []),
          pBody(m.cap7.rapportiProvaAllegati),
          pHeading2('7.7–7.8 Interpretazione ed esito del monitoraggio'),
          ...pBullets(m.cap7.interpretazioneEsito),
          ...(m.cap7.assenzaDatiAnalitici
            ? [createCalloutBox('Assenza di dati analitici:', m.cap7.assenzaDatiAnaliticiNote)]
            : [])
          ] : []),
          ...(includesReportSection(data, 'word-8') ? [
          // CAPITOLO 8
          pHeading1('8. Misure di prevenzione e controllo'),
          pBody(m.cap8.intro),
          ...m.cap8.misure.flatMap((mis) => [
            pHeading2(mis.title),
            pBody(mis.intro, { italic: true, spaceAfter: 40 }),
            ...pBullets(mis.description),
            ...pBullets(mis.applicabileText, { italic: true })
          ])
          ] : []),
          ...(includesReportSection(data, 'word-9') ? [
          // CAPITOLO 9
          pHeading1('9. Piano di gestione e programma degli interventi'),
          pHeading2('9.1 Misure correttive e preventive'),
          m.cap9.misureCorrettive.length > 0
            ? createStyledTable(
                ['ID', 'Azione / motivazione', 'Priorità', 'Responsabile', 'Scadenza', 'Evidenza di chiusura'],
                m.cap9.misureCorrettive.map((c) => [c.id, c.azioneMotivazione, c.priorita, c.responsabile, c.scadenza, c.evidenzaChiusura])
              )
            : pBody(m.cap9.nessunaAzioneCorrettivaNote),
          pHeading2('9.2–9.4 Manutenzione, monitoraggio, frequenze'),
          createStyledTable(
            ['Attività / parametro', 'Punto / sistema', 'Frequenza e criterio', 'Responsabile', 'Registrazione'],
            m.cap9.manutenzioneFrequenze.map((mf) => [mf.attivitaParametro, mf.puntoSistema, mf.frequenzaCriterio, mf.responsabile, mf.registrazione])
          ),
          pHeading2('9.5–9.6 Anomalie, non conformità e risultati analitici'),
          ...pBullets(m.cap9.gestioneAnomalie),
          pHeading2('9.7 Responsabilità'),
          ...pBullets(m.cap9.responsabilita),
          pHeading2('9.8 Registrazioni e conservazione'),
          ...pBullets(m.cap9.registrazioniConservazione)
          ] : []),
          ...(includesReportSection(data, 'word-10') ? [
          // CAPITOLO 10
          pHeading1('10. Conclusioni'),
          pHeading2('10.1 Sintesi delle evidenze'),
          ...pBullets(m.cap10.sintesiEvidenze),
          pHeading2('10.2 Esito della valutazione'),
          ...pBullets(m.cap10.esitoValutazione),
          pHeading2('10.3–10.4 Criticità e interventi prioritari'),
          ...pBullets(m.cap10.criticitaInterventiPrioritari),
          pHeading2('10.5 Aggiornamento della valutazione'),
          ...pBullets(m.cap10.aggiornamentoValutazione),
          pHeading2('Approvazione e sottoscrizioni'),
          signatureTable
          ] : []),
          ...(includesReportSection(data, 'word-11') ? [
          // CAPITOLO 11
          pHeading1('11. Allegati'),
          pBody(m.cap11.intro),
          createStyledTable(
            ['Lettera / ID', 'Allegato', 'Riferimento / data', 'Stato'],
            m.cap11.allegati.map((a) => [a.lettera, a.allegato, a.riferimentoData, a.stato]),
            [14, 34, 28, 24]
          ),
          pHeading2('Riferimenti consultati'),
          ...splitReportBulletLines(m.cap11.riferimentiConsultati).map((line) => pBullet(line))
          ] : []),
          ...(congruence ? [
            pHeading1(congruence.title),
            createStyledTable(congruence.headers, congruence.rows, [19, 18, 8, 14, 25, 16]),
            pHeading2('Tracciabilità dei controlli automatici'),
            pBody(`Regole ${congruence.ruleset}.`),
            ...congruence.checks.map(text => pBody(text))
          ] : [])

        ]
      }
    ]
  });

  return await Packer.toBlob(doc);
}

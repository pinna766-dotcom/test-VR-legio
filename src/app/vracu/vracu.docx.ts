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
import { VracuChecklistData } from './vracu.types';
import { buildWordReportModel } from './vracu.word-model';

const COLOR_TEAL = '0F4C5C';
const COLOR_DARK_HEADER = '0F293A';
const COLOR_TEXT = '1E293B';
const COLOR_MUTED = '64748B';
const COLOR_CALLOUT_BG = 'F0F9FF';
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
      bottom: { style: BorderStyle.SINGLE, size: 8, color: COLOR_TEAL, space: 4 }
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 30,
        color: COLOR_TEAL,
        font: 'Calibri'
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
        color: COLOR_TEAL,
        font: 'Calibri'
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
        font: 'Calibri'
      })
    );
  }
  children.push(
    new TextRun({
      text,
      italics: !!options.italic,
      size: 21,
      color: options.italic ? COLOR_MUTED : COLOR_TEXT,
      font: 'Calibri'
    })
  );
  return new Paragraph({
    spacing: { after: options.spaceAfter ?? 100, line: 276 },
    children
  });
}

function pBullet(text: string): Paragraph {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 70, line: 264 },
    children: [
      new TextRun({
        text,
        size: 21,
        color: COLOR_TEXT,
        font: 'Calibri'
      })
    ]
  });
}

function createCalloutBox(title: string, bodyText: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_TEAL },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_TEAL },
      left: { style: BorderStyle.SINGLE, size: 18, color: COLOR_TEAL },
      right: { style: BorderStyle.SINGLE, size: 6, color: COLOR_TEAL }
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
                children: [
                  new TextRun({ text: `${title} `, bold: true, size: 20, color: COLOR_TEAL, font: 'Calibri' }),
                  new TextRun({ text: bodyText, size: 20, color: COLOR_TEXT, font: 'Calibri' })
                ]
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
        shading: { fill: COLOR_DARK_HEADER, type: ShadingType.CLEAR, color: 'auto' },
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
                font: 'Calibri'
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
              children: [
                new TextRun({
                  text: cellVal || '—',
                  bold: cIdx === 0 && headers.length === 2,
                  size: 19,
                  color: COLOR_TEXT,
                  font: 'Calibri'
                })
              ]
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

export async function generateVracuWordDoc(data: VracuChecklistData): Promise<Blob> {
  const m = buildWordReportModel(data);
  const denominazione = data.general.denominazione || 'Struttura in esame';

  const techSigBytes = dataUrlToUint8Array(m.cap10.approvazione.tecnicoFirmaDataUrl);
  const respSigBytes = dataUrlToUint8Array(m.cap10.approvazione.responsabileFirmaDataUrl);

  const signatureRows = [
    new TableRow({
      children: [
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: 'Tecnico incaricato', bold: true, size: 20, font: 'Calibri' })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.tecnicoNominativo, size: 20, font: 'Calibri' })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.tecnicoData, size: 20, font: 'Calibri' })] })]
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
              : new Paragraph({ children: [new TextRun({ text: '_________________________', size: 18, color: COLOR_MUTED, font: 'Calibri' })] })
          ]
        })
      ]
    }),
    new TableRow({
      children: [
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: 'Responsabile della struttura / gestore', bold: true, size: 20, font: 'Calibri' })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.responsabileNominativo, size: 20, font: 'Calibri' })] })]
        }),
        new TableCell({
          margins: CELL_MARGINS,
          children: [new Paragraph({ children: [new TextRun({ text: m.cap10.approvazione.responsabileData, size: 20, font: 'Calibri' })] })]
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
              : new Paragraph({ children: [new TextRun({ text: '_________________________', size: 18, color: COLOR_MUTED, font: 'Calibri' })] })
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
              shading: { fill: COLOR_DARK_HEADER, type: ShadingType.CLEAR, color: 'auto' },
              margins: CELL_MARGINS,
              children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 19, color: 'FFFFFF', font: 'Calibri' })] })]
            })
        )
      }),
      ...signatureRows
    ]
  });

  const doc = new Document({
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
                    color: COLOR_TEAL,
                    font: 'Calibri'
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
                    text: `Relazione tecnica Legionella • ${m.codiceRevisione}  |  Pagina `,
                    size: 17,
                    color: COLOR_MUTED,
                    font: 'Calibri'
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 17, color: COLOR_MUTED, font: 'Calibri' }),
                  new TextRun({ text: ' di ', size: 17, color: COLOR_MUTED, font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 17, color: COLOR_MUTED, font: 'Calibri' })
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
                text: 'VRACU / DOCUMENTO TECNICO',
                bold: true,
                size: 20,
                color: COLOR_TEAL,
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 140 },
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_TEAL, space: 6 }
            },
            children: [
              new TextRun({
                text: 'Valutazione e gestione del rischio Legionella',
                bold: true,
                size: 46,
                color: '0F172A',
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { before: 120, after: 40 },
            children: [
              new TextRun({
                text: 'Relazione tecnica',
                size: 28,
                color: COLOR_MUTED,
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 280 },
            children: [
              new TextRun({
                text: 'Documento tecnico redatto dai rilievi di sopralluogo VRACU · struttura standard in 11 capitoli',
                italics: true,
                size: 21,
                color: COLOR_TEAL,
                font: 'Calibri'
              })
            ]
          }),

          createStyledTable(
            ['Dato Identificativo', 'Valore Rilevato'],
            m.metadataRows.map((r) => [r.label, r.value]),
            [35, 65]
          ),

          new Paragraph({ text: '', spacing: { after: 220 } }),
          createCalloutBox(
            'Natura del documento:',
            'Relazione tecnica di valutazione e gestione del rischio Legionella. Non costituisce, da sola, il Documento di Valutazione dei Rischi (DVR) del datore di lavoro ai sensi del D.Lgs. 81/2008.'
          ),

          new Paragraph({ children: [new PageBreak()] }),

          // PAGE 2: INDICE
          pHeading1('Indice'),
          pBody('1. Premessa e finalità', { spaceAfter: 60 }),
          pBody('2. Riferimenti normativi e documentali', { spaceAfter: 60 }),
          pBody('3. Identificazione e descrizione della struttura', { spaceAfter: 60 }),
          pBody('4. Descrizione degli impianti idrici e tecnologici', { spaceAfter: 60 }),
          pBody('5. Sopralluogo e acquisizione delle informazioni', { spaceAfter: 60 }),
          pBody('6. Identificazione dei pericoli e valutazione del rischio', { spaceAfter: 60 }),
          pBody('7. Indagini analitiche e monitoraggio microbiologico', { spaceAfter: 60 }),
          pBody('8. Misure di prevenzione e controllo', { spaceAfter: 60 }),
          pBody('9. Piano di gestione e programma degli interventi', { spaceAfter: 60 }),
          pBody('10. Conclusioni', { spaceAfter: 60 }),
          pBody('11. Allegati', { spaceAfter: 180 }),
          createCalloutBox(
            'Nota metodologica:',
            'I campi e le tabelle della presente relazione sono popolati dinamicamente dai dati verificati in sede di sopralluogo VRACU. Le checklist di campo supportano la raccolta dati ma non sostituiscono il giudizio tecnico del professionista incaricato.'
          ),

          new Paragraph({ children: [new PageBreak()] }),

          // CAPITOLO 1
          pHeading1('1. Premessa e finalità'),
          pHeading2('1.1 Premessa'),
          pBody(
            'La presente relazione documenta l’attività di valutazione e gestione del rischio di esposizione a Legionella associato ai sistemi e alle apparecchiature presenti nella struttura. Il documento organizza le informazioni disponibili, le osservazioni effettuate e le misure di prevenzione e controllo pertinenti, con l’obiettivo di sostenere una gestione consapevole e verificabile.'
          ),
          pHeading2('1.2 Scopo della valutazione'),
          pBody(
            'La valutazione considera le condizioni che possono favorire la presenza e la moltiplicazione di Legionella e la sua diffusione attraverso aerosol o altre modalità pertinenti ai sistemi esaminati. Le conclusioni sono riferite alle evidenze raccolte alla data indicata e alla metodologia esplicitata nel capitolo 6.'
          ),
          pHeading2('1.3 Campo di applicazione'),
          pBody(m.cap1.campoApplicazione),
          pHeading2('1.4 Obiettivi'),
          pBody(
            'Gli obiettivi sono descrivere i sistemi rilevanti, individuare pericoli ed eventi pericolosi, valutare le misure di controllo, definire priorità e azioni gestionali e indicare le condizioni che rendono necessario aggiornare la valutazione.'
          ),
          pHeading2('1.5 Destinatari e responsabilità'),
          pBody(m.cap1.destinatariResponsabilita, { spaceAfter: 160 }),
          createCalloutBox(
            'Distinzione dal DVR:',
            'Questa relazione riguarda la gestione del rischio Legionella della struttura e dei suoi impianti. Il DVR previsto dal D.Lgs. 81/2008 è un documento distinto, la cui elaborazione compete al datore di lavoro e che deve valutare i rischi per la salute e sicurezza dei lavoratori, compresi quelli biologici quando pertinenti.'
          ),

          // CAPITOLO 2
          pHeading1('2. Riferimenti normativi e documentali'),
          pBody(
            'I riferimenti seguenti costituiscono la base generale della valutazione. Le disposizioni applicabili sono state verificate rispetto alla specifica struttura e classificazione.'
          ),
          pHeading2('2.1 Riferimenti normativi nazionali'),
          pBullet('Accordo tra Governo, Regioni e Province autonome del 7 maggio 2015, “Linee guida per la prevenzione ed il controllo della legionellosi”.'),
          pBullet('D.Lgs. 9 aprile 2008, n. 81, in particolare gli obblighi generali di valutazione dei rischi e il Titolo X relativo agli agenti biologici.'),
          pBullet('D.Lgs. 23 febbraio 2023, n. 18, concernente la qualità delle acque destinate al consumo umano, come modificato e integrato dal D.Lgs. 19 giugno 2025, n. 102.'),
          pHeading2('2.2 Linee guida e documenti tecnici'),
          pBullet('Istituto Superiore di Sanità, Rapporti ISTISAN 22/32, linee guida per valutazione e gestione del rischio per la sicurezza dell’acqua nei sistemi di distribuzione idrici interni.'),
          pBullet('Disposizioni tecniche regionali e locali applicabili alla tipologia di impianto e attività.'),
          pHeading2('2.3 Norme tecniche applicabili'),
          pBody(m.cap2.normeTecnicheApplicabili),
          pHeading2('2.4 Documentazione esaminata'),
          createStyledTable(
            ['Documento / fonte', 'Data o revisione', 'Esito / riferimento'],
            m.cap2.documentazioneEsaminata.map((d) => [d.documento, d.dataRevisione, d.esitoRiferimento]),
            [40, 25, 35]
          ),
          new Paragraph({ text: '', spacing: { after: 140 } }),
          createCalloutBox(
            'Applicabilità:',
            'La valutazione per la sicurezza dell’acqua ai sensi del D.Lgs. 18/2023 (ISTISAN 22/32) e la valutazione della legionellosi hanno ambiti connessi ma non automaticamente coincidenti: i relativi adempimenti sono trattati in modo distinto e complementare.'
          ),

          // CAPITOLO 3
          pHeading1('3. Identificazione e descrizione della struttura'),
          pHeading2('3.1 Dati identificativi'),
          createStyledTable(
            ['Dato', 'Informazione'],
            m.cap3.datiIdentificativi.map((d) => [d.label, d.value]),
            [35, 65]
          ),
          pHeading2('3.2–3.3 Attività, destinazione d’uso e caratteristiche dell’edificio'),
          pBody(m.cap3.attivitaEdificio),
          pHeading2('3.4 Utenti e potenziale vulnerabilità'),
          pBody(m.cap3.utentiVulnerabilita),
          pHeading2('3.5 Modalità e periodo di utilizzo'),
          pBody(m.cap3.modalitaUtilizzo),
          pHeading2('3.6 Organizzazione e responsabilità'),
          createStyledTable(
            ['Funzione / ruolo', 'Responsabile', 'Compito / delega', 'Recapito o riferimento'],
            m.cap3.organizzazioneResponsabilita.map((o) => [o.funzione, o.responsabile, o.compito, o.recapito]),
            [25, 25, 30, 20]
          ),

          // CAPITOLO 4
          pHeading1('4. Descrizione degli impianti idrici e tecnologici'),
          pBody(
            'La descrizione seguente dettaglia origine, trattamento, produzione, accumulo, distribuzione e punti d’uso dell’acqua nonché gli impianti tecnologici pertinenti.'
          ),
          createCalloutBox('Regola per sistemi assenti:', m.cap4.regolaSistemiAssentiNote),
          ...m.cap4.sistemi.flatMap((sys) => [
            pHeading2(sys.title),
            pBody(sys.intro, { italic: true, spaceAfter: 40 }),
            pBody(sys.content)
          ]),

          // CAPITOLO 5
          pHeading1('5. Sopralluogo e acquisizione delle informazioni'),
          pHeading2('5.1 Data e modalità'),
          createStyledTable(
            ['Aspetto', 'Dato'],
            m.cap5.dataModalita.map((r) => [r.label, r.value]),
            [32, 68]
          ),
          pHeading2('5.2 Documentazione acquisita'),
          pBody(m.cap5.documentazioneAcquisita),
          pHeading2('5.3 Verifiche visive e impiantistiche'),
          pBody(m.cap5.verificheVisiveImpiantistiche),
          pHeading2('5.4 Rilievi strumentali e misurazioni'),
          m.cap5.rilieviStrumentali.length > 0
            ? createStyledTable(
                ['ID punto', 'Sistema / ubicazione', 'Parametro', 'Valore e unità', 'Data / ora', 'Strumento / note'],
                m.cap5.rilieviStrumentali.map((r) => [r.idPunto, r.sistemaUbicazione, r.parametro, r.valoreUnita, r.dataOra, r.strumentoNote])
              )
            : pBody('Nessuna misura strumentale registrata in Sezione 8 al momento della generazione.'),
          pHeading2('5.5 Condizioni di esercizio'),
          pBody(m.cap5.condizioniEsercizio),
          pHeading2('5.6 Evidenze fotografiche'),
          pBody(m.cap5.evidenzeFotografiche),
          pHeading2('5.7 Criticità riscontrate'),
          m.cap5.criticitaRiscontrate.length > 0
            ? createStyledTable(
                ['ID', 'Evidenza / criticità', 'Fonte', 'Possibile rilevanza', 'Approfondimento richiesto'],
                m.cap5.criticitaRiscontrate.map((c) => [c.id, c.evidenza, c.fonte, c.rilevanza, c.approfondimento]),
                [12, 34, 18, 18, 18]
              )
            : pBody('Nessuna criticità bloccante o non conformità rilevata nelle sezioni 5, 7 e 8.5.'),

          // CAPITOLO 6
          pHeading1('6. Identificazione dei pericoli e valutazione del rischio'),
          pHeading2('6.1 Inquadramento del pericolo'),
          pBody(
            'Legionella può moltiplicarsi in sistemi idrici in condizioni favorevoli (25–42 °C, stasi idrica, presenza di biofilm/sedimenti) e raggiungere le persone soprattutto tramite inalazione di aerosol contaminato.'
          ),
          pHeading2('6.2 Sistemi e punti potenzialmente a rischio'),
          pBody(m.cap6.sistemiPuntiRischio),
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
          pBody(m.cap6.misurePreventiveEsistenti),
          pHeading2('6.5 Metodo e risultato della valutazione'),
          pBody(m.cap6.metodoRisultatoIntro),
          ...(m.cap6.istisanSummary.isIncompleta
            ? [
                createCalloutBox(
                  'Completezza valutazione:',
                  `${m.cap6.istisanSummary.livelloLabel}. ${m.cap6.istisanSummary.motiviIncompletezza.join(' ')}`
                )
              ]
            : []),
          pBody(
            m.cap6.istisanSummary.punteggio !== null
              ? `P = ${m.cap6.istisanSummary.probabilita}/5 · G = ${m.cap6.istisanSummary.gravita}/5 · R = ${m.cap6.istisanSummary.punteggio}/25 (${m.cap6.istisanSummary.livelloLabel}). ${m.cap6.istisanSummary.worstEventSummary} ${m.cap6.istisanSummary.giudizioSintetico}`
              : `${m.cap6.istisanSummary.livelloLabel}. ${m.cap6.istisanSummary.giudizioSintetico}`,
            { boldPrefix: 'Sintesi ISTISAN 22/32: ' }
          ),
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
          pBody(m.cap6.criticitaPriorita),
          pHeading2('6.7 Rischio residuo e ruolo professionale'),
          pBody(m.cap6.rischioResiduo, { spaceAfter: 120 }),
          createCalloutBox(
            'Supporto tecnico e responsabilità professionale:',
            `${m.cap6.istisanSummary.notaMetodologicaIstisan} L’esito automatico non certifica autonomamente la sicurezza dell’impianto e deve essere verificato e validato dal professionista incaricato sulla base dell’intero quadro delle evidenze raccolte in sito.`
          ),

          // CAPITOLO 7
          pHeading1('7. Indagini analitiche e monitoraggio microbiologico'),
          pHeading2('7.1 Finalità'),
          pBody(
            'Le indagini analitiche integrano la valutazione del rischio e verificano l’efficacia delle misure di controllo; il campionamento non sostituisce la conoscenza dell’impianto né il piano di autocontrollo.'
          ),
          pHeading2('7.2–7.4 Piano, punti e modalità di campionamento'),
          pBody(m.cap7.dimensionamentoCampionamento),
          m.cap7.pianoCampionamento.length > 0
            ? createStyledTable(
                ['ID campione', 'Punto / sistema', 'Data e modalità', 'Analisi richiesta', 'Laboratorio', 'Note'],
                m.cap7.pianoCampionamento.map((p) => [p.idCampione, p.puntoSistema, p.dataModalita, p.analisiRichiesta, p.laboratorio, p.note])
              )
            : pBody('Nessun punto di campionamento analitico inserito nel presente verbale.'),
          pHeading2('7.5 Metodo analitico'),
          pBody(m.cap7.metodoAnalitico),
          pHeading2('7.6 Risultati'),
          m.cap7.risultati.length > 0
            ? createStyledTable(
                ['ID campione', 'Parametro / metodo', 'Risultato e unità', 'Data rapporto', 'Rapporto / Esito'],
                m.cap7.risultati.map((r) => [r.idCampione, r.parametroMetodo, r.risultatoUnita, r.dataRapporto, r.rapportoProva])
              )
            : pBody('Nessun rapporto di prova inserito nella tabella analitica.'),
          pHeading2('7.7–7.8 Interpretazione ed esito del monitoraggio'),
          pBody(m.cap7.interpretazioneEsito),
          ...(m.cap7.assenzaDatiAnalitici
            ? [
                createCalloutBox(
                  'Assenza di dati analitici:',
                  'Non sono disponibili risultati analitici riferibili al periodo della presente valutazione. L’assenza di referti non costituisce prova di assenza di Legionella.'
                )
              ]
            : []),

          // CAPITOLO 8
          pHeading1('8. Misure di prevenzione e controllo'),
          pBody(
            'Le misure sono definite in rapporto ai sistemi presenti, allo Stato di Fatto rilevato in Sezione 9 e alla valutazione motivata.'
          ),
          ...m.cap8.misure.flatMap((mis) => [
            pHeading2(mis.title),
            pBody(mis.intro, { italic: true, spaceAfter: 40 }),
            pBody(mis.description),
            pBody(mis.applicabileText, { italic: true })
          ]),

          // CAPITOLO 9
          pHeading1('9. Piano di gestione e programma degli interventi'),
          pHeading2('9.1 Misure correttive e preventive'),
          m.cap9.misureCorrettive.length > 0
            ? createStyledTable(
                ['ID', 'Azione / motivazione', 'Priorità', 'Responsabile', 'Scadenza', 'Evidenza di chiusura'],
                m.cap9.misureCorrettive.map((c) => [c.id, c.azioneMotivazione, c.priorita, c.responsabile, c.scadenza, c.evidenzaChiusura])
              )
            : pBody('Nessuna azione correttiva selezionata nella checklist delle azioni correttive; mantenere programma ordinario.'),
          pHeading2('9.2–9.4 Manutenzione, monitoraggio, frequenze'),
          createStyledTable(
            ['Attività / parametro', 'Punto / sistema', 'Frequenza e criterio', 'Responsabile', 'Registrazione'],
            m.cap9.manutenzioneFrequenze.map((mf) => [mf.attivitaParametro, mf.puntoSistema, mf.frequenzaCriterio, mf.responsabile, mf.registrazione])
          ),
          pHeading2('9.5–9.6 Anomalie, non conformità e risultati analitici'),
          pBody(m.cap9.gestioneAnomalie),
          pHeading2('9.7 Responsabilità'),
          pBody(m.cap9.responsabilita),
          pHeading2('9.8 Registrazioni e conservazione'),
          pBody(m.cap9.registrazioniConservazione),

          // CAPITOLO 10
          pHeading1('10. Conclusioni'),
          pHeading2('10.1 Sintesi delle evidenze'),
          pBody(m.cap10.sintesiEvidenze),
          pHeading2('10.2 Esito della valutazione'),
          pBody(m.cap10.esitoValutazione),
          pHeading2('10.3–10.4 Criticità e interventi prioritari'),
          pBody(m.cap10.criticitaInterventiPrioritari),
          pHeading2('10.5 Aggiornamento della valutazione'),
          pBody(m.cap10.aggiornamentoValutazione),
          pHeading2('Approvazione e sottoscrizioni'),
          signatureTable,

          // CAPITOLO 11
          pHeading1('11. Allegati'),
          pBody('Elenco degli allegati disponibili e richiamati nella presente relazione tecnica:'),
          createStyledTable(
            ['Lettera / ID', 'Allegato', 'Riferimento / data', 'Stato'],
            m.cap11.allegati.map((a) => [a.lettera, a.allegato, a.riferimentoData, a.stato]),
            [14, 34, 28, 24]
          ),
          pHeading2('Riferimenti consultati'),
          pBullet('Ministero della Salute, Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015).'),
          pBullet('Istituto Superiore di Sanità, Rapporti ISTISAN 22/32.'),
          pBullet('D.Lgs. 23 febbraio 2023, n. 18, D.Lgs. 19 giugno 2025, n. 102 e D.Lgs. 9 aprile 2008, n. 81.')
        ]
      }
    ]
  });

  return await Packer.toBlob(doc);
}

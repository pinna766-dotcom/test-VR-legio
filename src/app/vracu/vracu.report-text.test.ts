// @vitest-environment node
import { test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { generateVracuPdf } from './vracu.pdf';
import { jsPDF } from 'jspdf';
import { drawReportPages } from './vracu.pdf-writer';
import { layoutReport } from './vracu.print-layout';
import { printGeometry } from './vracu.print-model';
import { registerReportPdfFont } from './vracu.pdf-fonts';
import { reportFont, reportSize, resolveReportStyle } from './vracu.report-style';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import {
  countReportTextOverrides,
  escapeHtmlText,
  formatHtmlMultiline,
  hasReportTextOverride,
  REPORT_DEFAULT_TEXTS,
  resetScopeReportTextOverrides,
  resetSingleReportTextOverride,
  resolveReportText,
  setReportTextOverrideValue,
  splitReportBulletLines
} from './vracu.report-text';
import { calculatePlantRisk, createDemoChecklistData } from './vracu.logic';
import type { ReportTextOverrides } from './vracu.types';
import { buildFinalReport } from './vracu.final-report';
import { generateVracuWordDoc } from './vracu.docx';
import { generateStandaloneHtml } from './vracu.html-export';

/** Minimal pure-Node ZIP entry extractor for verifying word/document.xml inside .docx Blobs */
function extractZipEntryText(zipBuf: Buffer, targetFileName: string): string {
  // Scan End of Central Directory (EOCD) signature 0x06054b50 from end
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65558); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'ZIP EOCD record not found');
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const cdCount = zipBuf.readUInt16LE(eocdOffset + 10);

  let pos = cdOffset;
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBuf.readUInt32LE(pos), 0x02014b50, 'Invalid central directory signature');
    const compressionMethod = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);
    const fileName = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    if (fileName === targetFileName) {
      const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const rawData = zipBuf.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) {
        return rawData.toString('utf8');
      }
      if (compressionMethod === 8) {
        return inflateRawSync(rawData).toString('utf8');
      }
      throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  throw new Error(`Entry ${targetFileName} not found in ZIP archive`);
}

function extractMatchingZipEntriesText(zipBuf: Buffer, prefix: string): string {
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65558); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'ZIP EOCD record not found');
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const cdCount = zipBuf.readUInt16LE(eocdOffset + 10);

  const chunks: string[] = [];
  let pos = cdOffset;
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBuf.readUInt32LE(pos), 0x02014b50, 'Invalid central directory signature');
    const compressionMethod = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);
    const fileName = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    if (fileName.startsWith(prefix)) {
      const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const rawData = zipBuf.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) {
        chunks.push(rawData.toString('utf8'));
      } else if (compressionMethod === 8) {
        chunks.push(inflateRawSync(rawData).toString('utf8'));
      }
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  return chunks.join('\n');
}

test('setReportTextOverrideValue sets, updates, auto-clears matching defaults, and preserves other scope', () => {
  let overrides = setReportTextOverrideValue(undefined, 'word', 'cover.title', 'Titolo Personalizzato');
  assert.equal(countReportTextOverrides(overrides, 'word'), 1);
  assert.equal(countReportTextOverrides(overrides, 'report'), 0);
  assert.equal(hasReportTextOverride(overrides, 'word', 'cover.title'), true);
  assert.equal(resolveReportText(overrides, 'word', 'cover.title', 'Default'), 'Titolo Personalizzato');

  // Adding a report-scope override must preserve word-scope overrides
  overrides = setReportTextOverrideValue(
    overrides,
    'report',
    'header.subtitle',
    'Sottotitolo personalizzato',
    REPORT_DEFAULT_TEXTS['header.subtitle']
  );
  assert.equal(countReportTextOverrides(overrides, 'word'), 1);
  assert.equal(countReportTextOverrides(overrides, 'report'), 1);

  // Setting value back to defaultText removes the key automatically
  overrides = setReportTextOverrideValue(
    overrides,
    'report',
    'header.subtitle',
    REPORT_DEFAULT_TEXTS['header.subtitle'],
    REPORT_DEFAULT_TEXTS['header.subtitle']
  );
  assert.equal(countReportTextOverrides(overrides, 'report'), 0);
  assert.equal(hasReportTextOverride(overrides, 'report', 'header.subtitle'), false);
  assert.equal(countReportTextOverrides(overrides, 'word'), 1);
});

test('resetSingleReportTextOverride and resetScopeReportTextOverrides reset cleanly without side effects', () => {
  let overrides: ReportTextOverrides | undefined = setReportTextOverrideValue(undefined, 'word', 'cover.title', 'Custom 1');
  overrides = setReportTextOverrideValue(overrides, 'word', 'cap1.premessa', 'Custom 2');
  overrides = setReportTextOverrideValue(overrides, 'report', 'footer.text', 'Custom Footer');

  overrides = resetSingleReportTextOverride(overrides, 'word', 'cover.title');
  assert.equal(hasReportTextOverride(overrides, 'word', 'cover.title'), false);
  assert.equal(hasReportTextOverride(overrides, 'word', 'cap1.premessa'), true);
  assert.equal(hasReportTextOverride(overrides, 'report', 'footer.text'), true);

  overrides = resetScopeReportTextOverrides(overrides, 'word');
  assert.equal(countReportTextOverrides(overrides, 'word'), 0);
  assert.equal(countReportTextOverrides(overrides, 'report'), 1);
  assert.equal(resolveReportText(overrides, 'report', 'footer.text', 'Fallback'), 'Custom Footer');
});

test('escapeHtmlText and formatHtmlMultiline prevent HTML injection and convert line breaks', () => {
  const malicious = '<script>alert("xss")</script> & \'test\'\nSeconda riga';
  assert.equal(
    escapeHtmlText(malicious),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;\nSeconda riga'
  );
  assert.equal(
    formatHtmlMultiline(malicious),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;<br>Seconda riga'
  );
});

test('splitReportBulletLines splits lines, trims whitespace, strips bullet prefixes, and drops empty lines', () => {
  const input = '  - Prima norma\r\n\n• Seconda guida\n* Terzo riferimento\n   \nQuarto elemento  ';
  assert.deepEqual(splitReportBulletLines(input), [
    'Prima norma',
    'Seconda guida',
    'Terzo riferimento',
    'Quarto elemento'
  ]);
  assert.deepEqual(splitReportBulletLines('   \n  '), []);
});

test('the Word report propagates text overrides and multiline breaks without altering risk calculations', async () => {
  const baseData = createDemoChecklistData();
  const baseReport = buildFinalReport(baseData);

  const customData = {
    ...baseData,
    reportTextOverrides: {
      word: {
        'cover.title': 'Relazione Tecnica Personalizzata RSA',
        'cap1.premessa': 'Prima riga premessa personalizzata.\nSeconda riga con dettaglio operativo.',
        'cap2.riferimentiNazionali': 'Norma Custom 1\n- Norma Custom 2',
        'cap2.lineeGuidaTecniche': 'Linea Guida Custom A',
        'cap4.sysIntro.4.2': 'Introduzione personalizzata AFS.',
        'cap4.sys.4.2': 'Descrizione personalizzata AFS per edificio B.',
        'cap6.supportoTecnicoNote': 'Nota di supporto tecnico validata dal team.',
        'cap8.misIntro.8.1': 'Introduzione misura temperatura personalizzata.',
        'cap10.sintesiEvidenze': 'Sintesi finale approvata dal tecnico.',
        'cap11.riferimentiConsultati': 'Archivio tecnico interno 2026\nVerbale ispezione locale',
        'footer.text': 'Piè di pagina personalizzato DVR Word'
      }
    }
  };

  const editedReport = buildFinalReport(customData);
  assert.equal(editedReport.title, 'Relazione Tecnica Personalizzata RSA');
  assert.equal(editedReport.footer, 'Piè di pagina personalizzato DVR Word');
  // Normative tables and scores must remain identical to the unedited survey
  const tables = (r: typeof baseReport) => JSON.stringify(r.blocks.filter((block) => block.kind === 'table'));
  assert.equal(tables(editedReport), tables(baseReport));

  // Verify actual .docx XML output contains custom texts, bullets, footer and Word line break tag <w:br/>
  const blob = await generateVracuWordDoc(customData);
  const zipBuf = Buffer.from(await blob.arrayBuffer());
  const docXml = extractZipEntryText(zipBuf, 'word/document.xml');
  const footerXml = extractMatchingZipEntriesText(zipBuf, 'word/footer');

  assert.ok(docXml.includes('Relazione Tecnica Personalizzata RSA'), 'Custom cover title missing in DOCX XML');
  assert.ok(docXml.includes('Prima riga premessa personalizzata.'), 'First line of custom premessa missing');
  assert.ok(docXml.includes('Seconda riga con dettaglio operativo.'), 'Second line of custom premessa missing');
  assert.ok(docXml.includes('<w:br/>'), 'Multiline break <w:br/> missing in DOCX XML');
  assert.ok(docXml.includes('Norma Custom 1') && docXml.includes('Norma Custom 2'), 'Custom Cap 2 bullets missing');
  assert.ok(docXml.includes('Linea Guida Custom A'), 'Custom Cap 2.2 guideline missing');
  assert.ok(docXml.includes('Introduzione personalizzata AFS.'), 'Custom Cap 4 intro missing');
  assert.ok(docXml.includes('Descrizione personalizzata AFS per edificio B.'), 'Custom Cap 4 system text missing');
  assert.ok(docXml.includes('Nota di supporto tecnico validata dal team.'), 'Custom Cap 6 callout missing');
  assert.ok(docXml.includes('Introduzione misura temperatura personalizzata.'), 'Custom Cap 8 intro missing');
  assert.ok(docXml.includes('Sintesi finale approvata dal tecnico.'), 'Custom Cap 10 text missing');
  assert.ok(docXml.includes('Archivio tecnico interno 2026'), 'Custom Cap 11 reference missing');
  assert.ok(footerXml.includes('Piè di pagina personalizzato DVR Word'), 'Custom Word footer missing in footer XML');

  // Resetting word overrides restores exact original texts
  const resetData = {
    ...customData,
    reportTextOverrides: resetScopeReportTextOverrides(customData.reportTextOverrides, 'word')
  };
  const restoredReport = buildFinalReport(resetData);
  assert.equal(restoredReport.title, baseReport.title);
  assert.equal(restoredReport.footer, baseReport.footer);
  assert.equal(JSON.stringify(restoredReport.blocks), JSON.stringify(baseReport.blocks));
});

test('generateStandaloneHtml includes escaped custom report overrides and newly wired editorial notes', () => {
  const data = createDemoChecklistData();
  data.reportTextOverrides = {
    report: {
      'header.title': 'REPORT CUSTOM <SAFE>',
      'header.subtitle': 'Sottotitolo riga 1\nSottotitolo riga 2',
      'sez1.notaGenerale': 'Nota anagrafica personalizzata & verificata.',
      'sez2.motivazione': 'Motivazione sopralluogo integrata per ala nord.',
      'sez88.notaCampionamento': 'Nota piano campionamento <verificata>.',
      'azioni.notaVuota': 'Nessuna azione pendente alla data odierna.',
      'azioni.notaPiano': 'Piano condiviso con manutenzione interna.',
      'sez10.annotazioni': 'Conclusione operativa:\nVerificare ricircolo entro 15 gg.',
      'footer.text': 'Footer personalizzato studio tecnico'
    }
  };

  const riskAf = calculatePlantRisk('FR_AF', data.frAnswers, true);
  const riskAc = calculatePlantRisk('FR_AC', data.frAnswers, true);
  const riskTc = calculatePlantRisk('FR_TC', data.frAnswers, data.coolingTowers.presente);
  const riskIa = calculatePlantRisk('FR_IA', data.frAnswers, data.aeraulic.presente);
  const riskOther = calculatePlantRisk('FR_ALTRI', data.frAnswers, 'assente');

  const html = generateStandaloneHtml(data, riskAf, riskAc, riskTc, riskIa, riskOther, []);

  assert.ok(html.includes('REPORT CUSTOM &lt;SAFE&gt;'), 'Escaped custom report title missing in HTML');
  assert.ok(!html.includes('REPORT CUSTOM <SAFE>'), 'Unescaped angle brackets leaked into HTML');
  assert.ok(html.includes('Sottotitolo riga 1<br>Sottotitolo riga 2'), 'Multiline subtitle missing in HTML');
  assert.ok(html.includes('Nota anagrafica personalizzata &amp; verificata.'), 'Custom Sez. 1 note missing in HTML');
  assert.ok(html.includes('Motivazione sopralluogo integrata per ala nord.'), 'Custom Sez. 2 note missing in HTML');
  assert.ok(html.includes('Nota piano campionamento &lt;verificata&gt;.'), 'Custom Sez. 8.8 note missing in HTML');
  assert.ok(html.includes('Piano condiviso con manutenzione interna.'), 'Custom corrective actions plan note missing');
  assert.ok(
    html.includes('Conclusione operativa:<br>Verificare ricircolo entro 15 gg.'),
    'Custom Sez. 10 annotazioni missing in HTML'
  );
  assert.ok(html.includes('Footer personalizzato studio tecnico'), 'Custom footer missing in HTML');

  // When selectedCorrectiveActions and threeStageRiskNodes are empty, empty-state notes render in HTML
  const emptyActionsData = {
    ...data,
    selectedCorrectiveActions: [],
    threeStageRiskNodes: [],
    reportTextOverrides: {
      report: {
        ...data.reportTextOverrides?.report,
        'psa.notaVuota': 'Nessun nodo PSA registrato per il sito.'
      }
    }
  };
  const htmlEmptyActions = generateStandaloneHtml(emptyActionsData, riskAf, riskAc, riskTc, riskIa, riskOther, []);
  assert.ok(
    htmlEmptyActions.includes('Nessuna azione pendente alla data odierna.'),
    'Custom empty corrective actions note missing when selectedCorrectiveActions is empty'
  );
  assert.ok(
    htmlEmptyActions.includes('Nessun nodo PSA registrato per il sito.'),
    'Custom empty PSA note missing when threeStageRiskNodes is empty'
  );
});

test('Word e PDF incorporano Inter e mantengono lo stile tipografico della relazione', async () => {
  const d = createDemoChecklistData();
  d.pdfExcluded = ['4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'];
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('public' + url)));
  try {
    const pdf = await generateVracuPdf(d);
    const raw = Buffer.from(pdf.output('arraybuffer')).toString('latin1');
    const pdfFonts = [...raw.matchAll(/\/BaseFont \/(\S+)/g)].map(m => m[1]);
    assert.deepEqual([...new Set(pdfFonts)], [reportFont]);
    const zip = Buffer.from(await (await generateVracuWordDoc(d)).arrayBuffer());
    const fonts = extractZipEntryText(zip, 'word/fontTable.xml');
    assert.ok(fonts.includes('w:name="' + reportFont + '"'));
    assert.match(fonts, /w:embedRegular/);
    assert.match(fonts, /w:embedBold/);
    const xml = extractZipEntryText(zip, 'word/document.xml');
    assert.match(xml, /PAGEREF VRACU_1/);
    assert.ok(xml.includes('w:sz w:val="' + reportSize.body * 2 + '"'));
    for (const match of xml.matchAll(/w:color w:val="([A-Fa-f0-9]{6})"/g)) {
      const color = match[1];
      assert.equal(color, color.slice(0, 2).repeat(3));
    }
    assert.doesNotMatch(xml, /Calibri/);
  } finally {
    vi.unstubAllGlobals();
  }
}, 20000);
test('Cap. 7 omette righe precompilate ma mantiene punti in attesa ed esiti senza punto', () => {
  const d = createDemoChecklistData();
  d.legionellaHeader.rapportiAttesiEntro = '2026-11-06';
  d.legionellaRows = [
    { ...d.legionellaRows[0], puntoPrelievo: ' ', valoreRilevato: '' },
    { ...d.legionellaRows[1], puntoPrelievo: 'Terminale in attesa', valoreRilevato: '' },
    { ...d.legionellaRows[2], puntoPrelievo: '', valoreRilevato: '80' },
    { ...d.legionellaRows[2], labResultSource: {
      sampleId: 'DEMO-3', reportId: 'RDP-DEMO', reportDate: '2026-11-04',
      result: '80', unit: 'UFC/L', lod: null, loq: null
    } }
  ];
  d.leadRows = [{ ...d.leadRows![0], puntoPrelievo: '', valoreRilevatoUgL: '' }];
  const r = buildFinalReport(d, undefined, { number: 2, issuedAt: '2026-11-09T12:00:00Z', technician: 'QA' });
  assert.match(r.details[0][1], /Rev\. 2 \(2026-11-09\)/);
  const [legTable] = r.blocks.filter((b): b is Extract<typeof b, { kind: 'table' }> =>
    b.kind === 'table' && b.headers.some((h) => /^Risultato/.test(h)));
  assert.equal(legTable.rows.length, 3);
  const text = JSON.stringify(r.blocks);
  assert.ok(text.includes('Terminale in attesa'));
  assert.ok(text.includes('RDP-DEMO') && text.includes('04/11/2026'));
  assert.ok(text.includes('06/11/2026'));
});

test('Word dichiara l’interlinea proporzionale: il titolo di copertina non si sovrappone in LibreOffice', async () => {
  const blob = await generateVracuWordDoc(createDemoChecklistData());
  const zip = Buffer.from(await blob.arrayBuffer());
  const styles = extractZipEntryText(zip, 'word/styles.xml');
  assert.match(styles, /<w:pPrDefault><w:pPr><w:spacing [^>]*w:line="275" w:lineRule="auto"/);
});
test('PDF · l’intestazione di pagina dice «RELAZIONE TECNICA» come nel Word, mai «SOMMARIO»', async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('public' + url)));
  try {
    const d = createDemoChecklistData();
    const report = buildFinalReport(d);
    const look = resolveReportStyle(d.reportStyle);
    const pages = await layoutReport(report, look);
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const font = await registerReportPdfFont(doc, look.font, look.fontFiles);
    const heads: string[] = [];
    const text = doc.text.bind(doc) as (...a: unknown[]) => jsPDF;
    doc.text = ((value: unknown, x: number, y: number, ...rest: unknown[]) => {
      if (y === printGeometry.headerBaseline && typeof value === 'string' && x > 300) heads.push(value);
      return text(value, x, y, ...rest);
    }) as typeof doc.text;
    drawReportPages(doc, font, pages, look);
    assert.equal(heads.length, doc.getNumberOfPages() - 1);
    assert.deepEqual([...new Set(heads)], ['RELAZIONE TECNICA']);
  } finally {
    vi.unstubAllGlobals();
  }
}, 20000);

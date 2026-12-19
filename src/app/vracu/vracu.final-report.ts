import { included, PDF_TITLES, reportItem, type ReportSection } from './vracu.sections';
import { VRACU_SCHEMA } from './vracu.constants';
import { evaluateCrossConsistencyChecks, evaluateSection11MatrixRow, validateSurveyState } from './vracu.logic';
import { writeAssessment } from './vracu.pdf-assessment';
import { writeIntro } from './vracu.pdf-intro';
import { writePlan, writeRegister } from './vracu.pdf-plan';
import { samplingSummary, writeSampling } from './vracu.pdf-sampling';
import { pdfDate, type PdfWriter } from './vracu.pdf-writer';
import { resolveReportText, splitReportBulletLines, WORD_DEFAULT_TEXTS } from './vracu.report-text';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';


export interface Signer { role: string; name: string; date: string; url: string }
export interface Heading { kind: 'heading'; id: string; text: string; sub: boolean; annex: boolean }
export type ReportBlock =
  | Heading
  | { kind: 'paragraph' | 'note' | 'label'; text: string }
  | { kind: 'editorial'; key: string; text: string; legacy: boolean }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][]; widths?: number[] }
  | { kind: 'ensure'; height: number }
  | { kind: 'signatures'; people: Signer[] }
  | { kind: 'photo'; title: string; number: number; url: string; caption: string };

interface ReportWriter extends PdfWriter {
  include(id: string, title?: string): boolean;
  signatures(people: Signer[]): void;
  annex(n: number, title: string): void;
  photo(number: number, title: string, url: string, caption: string): void;
}

export async function printableImage(url: string): Promise<string> {
  if (!/^data:image\/(svg\+xml|webp)/i.test(url) || typeof Image === 'undefined') return url;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 700;
    canvas.height = Math.min(700, Math.max(1, Math.round(700 * img.height / img.width)));
    const ctx = canvas.getContext('2d');
    if (!ctx) return url;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch { return url; }
}

function closing(w: ReportWriter, data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  const { general: g, firme: signatures, photos = [], legionellaHeader: lab } = data;
  w.chapter(14, PDF_TITLES['14']);
  w.table(['Allegato', 'Contenuto', 'Descrizione'], [
    ['1', 'Registro di autocontrollo', 'Schede per la registrazione dei controlli previsti dal piano di autocontrollo.'],
    ['2', 'Rapporti di prova', 'Elenco dei rapporti di prova. I documenti del laboratorio costituiscono allegati separati.'],
    ['3', 'Matrice di congruenza', 'Verifica della coerenza tra i rilievi, i fattori di rischio e le misure di controllo.'],
    ...(photos.length ? [['4', 'Documentazione fotografica', 'Numero di fotografie allegate · ' + photos.length]] : [])
  ].filter(row => w.include('14.' + row[0])), [14, 33, 53]);
  if (w.include('14.2')) w.paragraph('I rapporti di prova relativi ai campionamenti effettuati saranno allegati alla presente relazione non appena disponibili. Il riepilogo degli esiti analitici non sostituisce i rapporti originali emessi dal laboratorio.');
  w.paragraph('La valutazione richiede un riesame in caso di modifiche agli impianti, alle condizioni di esercizio o alle caratteristiche della popolazione esposta. Il riesame è inoltre previsto dopo interventi di bonifica e in presenza di segnalazioni o nuovi esiti analitici che modificano il quadro di rischio.');
  if (w.include('14.schemi', 'Schemi e planimetrie')) {
    const docs = g.documentazioneConsegnata;
    w.table(['Documentazione tecnica', 'Stato'], [['Schemi e planimetrie',
      docs.schemiIdraulici || docs.planimetrie ? 'Disponibile / in attesa' : 'Disponibilità non documentata']]);
  }
  const annotations = resolveReportText(data.reportTextOverrides, 'report', 'sez10.annotazioni', data.annotazioniLibere || '');
  if (annotations.trim() && w.include('14.note', 'Annotazioni del tecnico')) {
    w.label('Annotazioni del tecnico');
    w.bullets([annotations]);
  }
  const commitments = data.naCommitments.filter(r => r.voceFr || r.condizioneRientro);
  if (commitments.length && w.include('14.na', 'Impegni e condizioni di riesame')) {
    w.table(['Voce non applicabile', 'Condizioni per il riesame'],
      commitments.map(r => [r.voceFr, r.condizioneRientro]), [30, 70]);
  }
  if (w.include('14.firme', 'Firme del sopralluogo')) w.signatures([
    { role: 'Tecnico incaricato', name: signatures.tecnicoNome || g.tecnico, date: signatures.tecnicoData,
      url: signatures.tecnicoFirmaDataUrl },
    { role: 'Referente in sede per presa d’atto', name: signatures.referenteNome || g.referente, date: signatures.referenteData,
      url: signatures.referenteFirmaDataUrl }
  ]);

  if (w.include('14.1')) {
    w.annex(1, 'Registro di autocontrollo');
    writeRegister(w, data);
  }
  if (w.include('14.2')) {
    w.annex(2, 'Rapporti di prova da allegare');
    w.paragraph('Il prospetto associa ciascun rapporto di prova ai campioni e ai relativi punti di prelievo. La verifica documentale riguarda la corrispondenza degli identificativi, il metodo analitico, le unità di misura e gli esiti riportati dal laboratorio.');
    if (lab.laboratorio) w.paragraph('Laboratorio indicato per la ricerca di Legionella · ' + lab.laboratorio);
    w.table(['N. rapporto', 'Data di emissione', 'Punti di prelievo e campioni', 'Parametro', 'Pagine'],
      Array.from({ length: 8 }, () => ['', '', '\n\n', '', '']), [19, 20, 32, 18, 11]);
    w.note('La data di emissione è quella indicata sul rapporto di prova. La data di consegna dei campioni e il termine previsto per gli esiti si riferiscono a fasi distinte.');
  }
  if (w.include('14.3')) {
    w.annex(3, 'Matrice di congruenza');
    w.paragraph('Per ciascun componente la matrice confronta i rilievi e le misure di sopralluogo con i fattori di rischio e i controlli associati. I codici identificano le voci delle schede di sopralluogo.');
    const cross = evaluateCrossConsistencyChecks(data, thresholds);
    const outcomes = {
      OK: 'Dati coerenti', NON_COMPILATO: 'Dati insufficienti', INCOERENZA: 'Incoerenza',
      DISCORDANZA: 'Discordanza', BLOCCO: 'Anomalia bloccante'
    };
    w.table(['Componente', 'Rilievo', 'Misura', 'Fattori di rischio', 'Controllo associato', 'Coerenza'],
      VRACU_SCHEMA.section11.map(r => {
        const result = evaluateSection11MatrixRow(data, r, thresholds, cross);
        return [r.componente, r.voceRilievoSez7, r.misuraSez8, r.fattoriFr, r.rigaPianoAutocontrollo,
          outcomes[result.status]];
      }), [18, 17, 10, 19, 20, 16]);
    w.note('L’esito riguarda esclusivamente la coerenza dei dati registrati. Non costituisce un’attestazione di conformità dell’impianto.' +
      (included(data.pdfExcluded, '8.2') ? ' Il giudizio sul rischio è riportato al § 8.2.' : ''));
  }
  if (photos.length && w.include('14.4')) {
    w.annex(4, 'Documentazione fotografica');
    photos.forEach((p, i) => w.photo(i + 1, [p.componentLabel || 'Rilievo', p.sectionRef].filter(Boolean).join(' · '), p.dataUrl, p.caption));
  }
}

function writeBody(w: ReportWriter, data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  writeIntro(w, data, samplingSummary(data));
  writeSampling(w, data, thresholds);
  writeAssessment(w, data, thresholds);
  writePlan(w, data);
  closing(w, data, thresholds);
}

// Use the actual report writers to discover conditional content, including
// data-dependent component tables, without creating any pages or images.
export function reportOutline(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences): ReportSection[] {
  const items = new Map<string, ReportSection>();
  const add = (id: string, title: string) => {
    items.set(id, reportItem(id, title));
    return true;
  };
  const heading = (number: string | number, title: string) => add(String(number), number + ' · ' + title);
  const skip = () => undefined;

  writeBody({ chapter: heading, section: heading, include: (id, title) => !title || add(id, title),
    annex: (n, title) => add('14.' + n, 'Allegato ' + n + ' · ' + title),
    label: skip, note: skip, paragraph: skip, bullets: skip, table: skip, ensure: skip,
    signatures: skip, photo: skip }, data, thresholds);
  return [...items.values()];
}

// Older surveys stored edited passages by topic in the 11-chapter Word template.
// Keep only explicit edits and attach them to the matching topic, never to the same ordinal.
function previousTopic(key: string): string | undefined {
  if (key.startsWith('cap4.sys')) return /\.4\.[78]$/.test(key) ? '5.2' : '5.1';
  const specific: Record<string, string> = {
    'cap5.evidenzeFotografiche': '14', 'cap5.rilieviStrumentaliVuoto': '6.2',
    'cap6.metodoRisultatoIntro': '4.1', 'cap6.criticitaPriorita': '8.4',
    'cap7.rapportiProvaAllegati': '14.2', 'cap7.interpretazioneEsito': '7',
    'cap7.dimensionamentoCampionamento': '6.3', 'cap7.pianoCampionamentoVuoto': '6.3',
    'cap10.criticitaInterventiPrioritari': '8.4', 'cap10.aggiornamentoValutazione': '14',
    'cap11.riferimentiConsultati': '11', 'indice.notaMetodologica': '1',
    'cover.naturaDocumento': '1'
  };
  const topics = ['', '1', '11', '3', '5', '3', '8', '6.1', '13', '10', '8.2', '14'];
  return specific[key] || topics[Number(key.match(/^cap(\d+)\./)?.[1])];
}

export const draftNotice = 'Documento in bozza. I dati, le valutazioni e le sottoscrizioni sono soggetti alla verifica del tecnico incaricato.';
export const extractNotice = 'Estratto della relazione tecnica. La numerazione e i riferimenti interni corrispondono alla versione integrale.';

export function buildFinalReport(data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  const blocks: ReportBlock[] = [];
  const previous = Object.entries(data.reportTextOverrides?.word || {});
  let visible = false;
  const push = (block: ReportBlock) => { if (visible) blocks.push(block); };
  function heading(id: string, text: string, sub = false, annex = false) {
    visible = included(data.pdfExcluded, id);
    if (!visible) return;
    blocks.push({ kind: 'heading', id, text, sub, annex });
    for (const [key, value] of previous) {
      if (previousTopic(key) === id) push({ kind: 'editorial', key, text: value, legacy: true });
    }
    const key = 'final.' + id;
    push({ kind: 'editorial', key, text: resolveReportText(data.reportTextOverrides, 'report', key, ''), legacy: false });
  }
  writeBody({
    include: id => included(data.pdfExcluded, id),
    chapter: (n, title) => heading(String(n), n + ' · ' + title),
    section: (id, title) => heading(id, id + ' · ' + title, true),
    annex: (n, title) => heading('14.' + n, 'Allegato ' + n + ' · ' + title, false, true),
    label: text => push({ kind: 'label', text }),
    paragraph: text => push({ kind: 'paragraph', text }),
    note: text => push({ kind: 'note', text }),
    bullets: items => push({ kind: 'bullets', items: items.flatMap(splitReportBulletLines) }),
    table: (headers, rows, widths) => { if (rows.length) push({ kind: 'table', headers, rows, widths }); },
    ensure: height => push({ kind: 'ensure', height }),
    signatures: people => push({ kind: 'signatures', people }),
    photo: (number, title, url, caption) => push({ kind: 'photo', number, title, url, caption })
  }, data, thresholds);
  const contents = blocks.filter((b): b is Heading => b.kind === 'heading');
  const g = data.general;
  const text = (key: string, fallback = '') => resolveReportText(data.reportTextOverrides, 'report', key, fallback);
  const cover = (key: string, fallback: string) => text('header.' + key,
    resolveReportText(data.reportTextOverrides, 'word', 'cover.' + key, fallback));
  const title = cover('title', 'Valutazione del rischio per le acque destinate al consumo umano nelle reti interne');
  const subtitle = cover('subtitle', 'Rischio di legionellosi e piano di autocontrollo');
  const structure = g.denominazione.trim() || 'Denominazione non indicata';
  const draft = !g.denominazione.trim() || !g.dataSopralluogo || !data.firme.tecnicoFirmaDataUrl ||
    validateSurveyState(data, thresholds).some(issue => issue.severity === 'ERROR');
  const time = [g.oraInizio && 'dalle ' + g.oraInizio, g.oraFine && 'alle ' + g.oraFine].filter(Boolean).join(' ');
  const details = [
    ['Codice documento', 'VRACU'],
    ['Data e orario del sopralluogo', [pdfDate(g.dataSopralluogo) || 'Data non indicata', time].filter(Boolean).join(' · ')],
    ['Committente', g.committente || 'Non indicato'], ['Tecnico incaricato', g.tecnico || data.firme.tecnicoNome || 'Non indicato'],
    ['Referente in sede', g.referente || data.firme.referenteNome || 'Non indicato']
  ];
  const references = text('header.quadroNormativo', 'D.Lgs. 18/2023 e D.Lgs. 102/2025 · D.Lgs. 81/2008 · Linee guida del 7 maggio 2015 · Rapporti ISTISAN 22/32');
  const footer = text('footer.text', resolveReportText(data.reportTextOverrides, 'word', 'footer.text',
    'VRACU   /   Rischio di legionellosi e piano di autocontrollo'));
  const notices = [references, draft ? draftNotice : '', data.pdfExcluded?.length ? extractNotice : ''].filter(Boolean);
  const tagline = cover('tagline', WORD_DEFAULT_TEXTS['cover.tagline']);
  const surveyDate = pdfDate(g.dataSopralluogo);
  const taglineText = tagline === WORD_DEFAULT_TEXTS['cover.tagline']
    ? (surveyDate ? tagline + surveyDate : tagline.replace(/ · $/, '')) : tagline;
  return { title, subtitle, tagline: taglineText, organization: text('header.org'),
    structure, address: g.indirizzoCompleto, date: g.dataSopralluogo, details, notices, draft, footer, contents, blocks };
}
export type FinalReport = ReturnType<typeof buildFinalReport>;

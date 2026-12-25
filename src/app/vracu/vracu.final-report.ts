import { effectiveExclusions, included, isExtract, PDF_TITLES, reportItem, type ReportSection } from './vracu.sections';
import { reportsAttached } from './vracu.lab-reports';
import { VRACU_SCHEMA } from './vracu.constants';
import { evaluateCrossConsistencyChecks, evaluateSection11MatrixRow } from './vracu.logic';
import { reviewFinalReport } from './vracu.final-check';
import { collectNaResponses } from './vracu.na-review';
import { writeAssessment } from './vracu.pdf-assessment';
import { writeIntro } from './vracu.pdf-intro';
import { writePlan, writeRegister } from './vracu.pdf-plan';
import { samplingSummary, writeSampling } from './vracu.pdf-sampling';
import { reportDate } from './vracu.report-style';
import type { PdfWriter } from './vracu.pdf-writer';
import { resolveReportText, splitReportBulletLines, WORD_DEFAULT_TEXTS } from './vracu.report-text';
import type { AlertThresholdsPreferences, VracuChecklistData } from './vracu.types';
import { reportRevisionLabel, type SurveyIssueMetadata } from './vracu-workflow';
import {
  renumberHeading, renumberText, reorderBlocks, reportNumbering, resolveReportOrder, sec, surveyTableReference,
  translateSurveyReferences, withNumbering
} from './vracu.report-order';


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
  annex(id: string, title: string): void;
  photo(number: number, title: string, url: string, caption: string): void;
}

export async function printableImage(url: string, width = 700, maxHeight = 700): Promise<string> {
  if (!/^data:image\/(svg\+xml|webp)/i.test(url) || typeof Image === 'undefined') return url;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(width / img.width, maxHeight / img.height);
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return url;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch { return url; }
}

function closing(w: ReportWriter, data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  const { general: g, firme: signatures, photos = [] } = data;
  w.chapter(14, PDF_TITLES['14']);
  // Annex IDs are persisted in surveys. Never recycle 14.2 (former lab sheet).
  const annexes = [
    { id: '14.1', title: 'Registro di autocontrollo', description: 'Schede per la registrazione dei controlli previsti dal piano di autocontrollo.' },
    { id: '14.3', title: 'Matrice di congruenza', description: 'Verifica della coerenza tra i rilievi, i fattori di rischio e le misure di controllo.' },
    { id: '14.4', title: 'Documentazione fotografica', description: 'Numero di fotografie allegate · ' + photos.length }
  ];
  // Un allegato escluso non lascia un salto nella numerazione.
  const attached = annexes.filter(({ id }) => (id !== '14.4' || photos.length) && w.include(id));
  const annexNumber = (index: number) => attached.indexOf(annexes[index]) + 1;
  const entries = attached.map(({ title, description }, i) => [String(i + 1), title, description]);
  // I referti si allegano al documento: l'app li elenca in coda, senza una pagina propria.
  if (reportsAttached(data) && included(data.pdfExcluded, '6.1')) {
    entries.push([String(entries.length + 1), 'Referti di laboratorio', 'Rapporti di prova dei campioni prelevati, allegati al documento dal tecnico incaricato.']);
  }
  if (entries.length) w.table(['Allegato', 'Contenuto', 'Descrizione'], entries, [14, 33, 53]);
  const annex = (index: number) => {
    const { id, title } = annexes[index];
    w.annex(id, 'Allegato ' + annexNumber(index) + ' · ' + title);
  };
  w.paragraph('La valutazione richiede un riesame in caso di modifiche agli impianti, alle condizioni di esercizio o alle caratteristiche della popolazione esposta. Il riesame è inoltre previsto dopo interventi di bonifica e in presenza di segnalazioni o nuovi esiti analitici che modificano il quadro di rischio.');
  if (w.include('14.schemi', 'Schemi e planimetrie')) {
    const docs = g.documentazioneConsegnata;
    w.table(['Documentazione tecnica', 'Stato'], [['Schemi e planimetrie',
      docs.schemiIdraulici || docs.planimetrie ? 'Disponibile / in attesa' : 'Disponibilità non documentata']]);
  }
  const annotations = resolveReportText(data.reportTextOverrides, 'report', 'sez10.annotazioni', data.annotazioniLibere || '');
  if (annotations.trim() && w.include('14.note', 'Annotazioni del tecnico')) {
    w.label('Annotazioni del tecnico');
    w.bullets([renumberText(annotations)]);
  }
  const reasons = collectNaResponses(data).filter(item => included(data.pdfExcluded, item.reportId));
  if (reasons.length && w.include('14.motivazioni', 'Motivazioni delle risposte N.A.')) {
    w.label('Motivazioni delle risposte non applicabili (N.A.)');
    w.table(['Voce del sopralluogo', 'Motivazione della non applicabilità'],
      reasons.map(item => [item.label, item.reason.trim() || 'Motivazione da integrare']), [43, 57]);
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
    annex(0);
    writeRegister(w, data);
  }
  if (w.include('14.3')) {
    annex(1);
    w.paragraph('Per ciascun componente la matrice confronta i rilievi e le misure di sopralluogo con i fattori di rischio e i controlli associati. I codici identificano le voci delle schede di sopralluogo.');
    const cross = evaluateCrossConsistencyChecks(data, thresholds);
    const outcomes = {
      OK: 'Dati coerenti', NON_COMPILATO: 'Dati insufficienti', INCOERENZA: 'Incoerenza',
      DISCORDANZA: 'Discordanza', BLOCCO: 'Anomalia bloccante'
    };
    w.table(['Componente', 'Rilievo', 'Misura', 'Fattori di rischio', 'Controllo associato', 'Coerenza'],
      VRACU_SCHEMA.section11.map(r => {
        const result = evaluateSection11MatrixRow(data, r, thresholds, cross);
        return [r.componente, r.voceRilievoSez7, surveyTableReference(r.misuraSez8), r.fattoriFr, r.rigaPianoAutocontrollo,
          outcomes[result.status]];
      }), [18, 17, 10, 19, 20, 16]);
    w.note('L’esito riguarda esclusivamente la coerenza dei dati registrati. Non costituisce un’attestazione di conformità dell’impianto.' +
      (included(data.pdfExcluded, '8.2') ? ' Il giudizio sul rischio è riportato al ' + sec('8.2') + '.' : ''));
  }
  if (photos.length && w.include('14.4')) {
    annex(2);
    photos.forEach((p, i) => w.photo(i + 1, p.componentLabel || 'Rilievo', p.dataUrl, p.caption));
  }
}

function writeBody(w: ReportWriter, data: VracuChecklistData, thresholds?: AlertThresholdsPreferences) {
  writeIntro(w, data, samplingSummary(data));
  writeSampling(w, data, thresholds);
  writeAssessment(w, data, thresholds);
  writePlan(w, data, thresholds);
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
    annex: add,
    label: skip, note: skip, paragraph: skip, bullets: skip, table: skip, ensure: skip,
    signatures: skip, photo: skip }, { ...data, pdfExcluded: [] }, thresholds);
  return [...items.values()];
}

// Older surveys stored edited passages by topic in the 11-chapter Word template.
// Keep only explicit edits and attach them to the matching topic, never to the same ordinal.
function previousTopic(key: string): string | undefined {
  if (key === 'cap7.rapportiProvaAllegati') return undefined;
  if (key.startsWith('cap4.sys')) return /\.4\.[78]$/.test(key) ? '5.2' : '5.1';
  const specific: Record<string, string> = {
    'cap5.evidenzeFotografiche': '14', 'cap5.rilieviStrumentaliVuoto': '6.2',
    'cap6.metodoRisultatoIntro': '4.1', 'cap6.criticitaPriorita': '8.4',
    'cap7.interpretazioneEsito': '7',
    'cap7.dimensionamentoCampionamento': '6.3', 'cap7.pianoCampionamentoVuoto': '6.3',
    'cap10.criticitaInterventiPrioritari': '8.4', 'cap10.aggiornamentoValutazione': '14',
    'cap11.riferimentiConsultati': '11', 'indice.notaMetodologica': '1',
    'cover.naturaDocumento': '1'
  };
  const topics = ['', '1', '11', '3', '5', '3', '8', '6.1', '13', '10', '8.2', '14'];
  return specific[key] || topics[Number(key.match(/^cap(\d+)\./)?.[1])];
}

export const draftNotice = 'Documento in bozza. I dati, le valutazioni e le sottoscrizioni sono soggetti alla verifica del tecnico incaricato.';
/** Un estratto dichiara che cosa manca: la numerazione è continua e da sola non lo rivela. */
export function extractNotice(items: ReportSection[], excluded: readonly string[]): string {
  const out = (id: string) => !included(excluded, id);
  const missing = items.filter(item => out(item.id) && (!item.parent || !out(item.parent)));
  const main = missing.filter(item => /^\d+(\.\d+)?$/.test(item.id)).map(item => item.title.replace(/^(?:Allegato )?[\d.]+ · /, ''));
  const parts = [...main, ...(missing.length > main.length ? ['alcune tabelle di dettaglio'] : [])];
  return 'Estratto della relazione tecnica. Parti non incluse: ' + parts.join('; ') + '.';
}

/**
 * Pass `issue` only for an issued revision: its number and date go into the cover and the running footer.
 * `reconstructed` marks a PDF rebuilt from an archived snapshot instead of the original file.
 */
export function buildFinalReport(
  data: VracuChecklistData, thresholds?: AlertThresholdsPreferences, issue?: SurveyIssueMetadata, reconstructed = false
) {
  const outline = data.pdfExcluded?.length || data.reportOrder ? reportOutline(data, thresholds) : [];
  const pdfExcluded = effectiveExclusions(outline, data.pdfExcluded);
  const numbering = reportNumbering(outline, data.reportOrder, pdfExcluded);
  data = { ...data, pdfExcluded };
  const blocks: ReportBlock[] = [];
  const previous = Object.entries(data.reportTextOverrides?.word || {});
  let visible = false;
  const push = (block: ReportBlock) => { if (visible) blocks.push(block); };
  // I testi del sopralluogo rimandano alle sezioni della scheda: il lettore della relazione vede solo i capitoli.
  const t = translateSurveyReferences;
  function heading(id: string, text: string, sub = false, annex = false) {
    visible = included(data.pdfExcluded, id);
    if (!visible) return;
    blocks.push({ kind: 'heading', id, text: renumberHeading(id, text), sub, annex });
    for (const [key, value] of previous) {
      if (previousTopic(key) === id) push({ kind: 'editorial', key, text: renumberText(value), legacy: true });
    }
    const key = 'final.' + id;
    push({ kind: 'editorial', key, text: renumberText(resolveReportText(data.reportTextOverrides, 'report', key, '')), legacy: false });
  }
  withNumbering(numbering, () => writeBody({
    include: id => included(data.pdfExcluded, id),
    chapter: (n, title) => heading(String(n), n + ' · ' + title),
    section: (id, title) => heading(id, id + ' · ' + title, true),
    annex: (id, title) => heading(id, title, false, true),
    label: text => push({ kind: 'label', text: t(text) }),
    paragraph: text => push({ kind: 'paragraph', text: t(text) }),
    note: text => push({ kind: 'note', text: t(text) }),
    bullets: items => push({ kind: 'bullets', items: items.flatMap(splitReportBulletLines).map(t) }),
    table: (headers, rows, widths) => { if (rows.length) push({ kind: 'table', headers: headers.map(t), rows: rows.map(row => row.map(cell => t(String(cell ?? '')))), widths }); },
    ensure: height => push({ kind: 'ensure', height }),
    signatures: people => push({ kind: 'signatures', people }),
    photo: (number, title, url, caption) => push({ kind: 'photo', number, title: t(title), url, caption: t(caption) })
  }, data, thresholds));
  if (numbering.size) blocks.splice(0, blocks.length, ...reorderBlocks(blocks, resolveReportOrder(outline, data.reportOrder)));
  const contents = blocks.filter((b): b is Heading => b.kind === 'heading');
  const g = data.general;
  const text = (key: string, fallback = '') => resolveReportText(data.reportTextOverrides, 'report', key, fallback);
  const cover = (key: string, fallback: string) => text('header.' + key,
    resolveReportText(data.reportTextOverrides, 'word', 'cover.' + key, fallback));
  const title = cover('title', 'Valutazione del rischio per le acque destinate al consumo umano nelle reti interne');
  const subtitle = cover('subtitle', 'Rischio di legionellosi e piano di autocontrollo');
  const structure = g.denominazione.trim() || 'Denominazione non indicata';
  const { draft } = reviewFinalReport(data, thresholds);
  const time = [g.oraInizio && 'dalle ' + g.oraInizio, g.oraFine && 'alle ' + g.oraFine].filter(Boolean).join(' ');
  const details = [
    ['Codice documento', issue ? reportRevisionLabel(data, issue) : 'VRACU'],
    ['Data e orario del sopralluogo', [reportDate(g.dataSopralluogo) || 'Data non indicata', time].filter(Boolean).join(' · ')],
    ['Committente', g.committente || 'Non indicato'], ['Tecnico incaricato', g.tecnico || data.firme.tecnicoNome || 'Non indicato'],
    ['Referente in sede', g.referente || data.firme.referenteNome || 'Non indicato']
  ];
  const references = text('header.quadroNormativo', 'D.Lgs. 18/2023 e D.Lgs. 102/2025 · D.Lgs. 81/2008 · Linee guida del 7 maggio 2015 · Rapporti ISTISAN 22/32');
  const revision = issue ? (reconstructed ? 'Copia rigenerata · ' : '') + reportRevisionLabel(data, issue) + '   /   ' : '';
  const footer = revision + text('footer.text', resolveReportText(data.reportTextOverrides, 'word', 'footer.text',
    'VRACU   /   Rischio di legionellosi e piano di autocontrollo'));
  const notices = [references, draft ? draftNotice : '', isExtract(outline, pdfExcluded) ? extractNotice(outline, pdfExcluded) : ''].filter(Boolean);
  const tagline = cover('tagline', WORD_DEFAULT_TEXTS['cover.tagline']);
  const surveyDate = reportDate(g.dataSopralluogo);
  const taglineText = tagline === WORD_DEFAULT_TEXTS['cover.tagline']
    ? (surveyDate ? tagline + surveyDate : tagline.replace(/ · $/, '')) : tagline;
  return { title, subtitle, tagline: taglineText, organization: text('header.org'),
    structure, address: g.indirizzoCompleto, date: g.dataSopralluogo, details, notices, draft, footer, contents, blocks };
}
export type FinalReport = ReturnType<typeof buildFinalReport>;

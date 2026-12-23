import { included, PDF_TITLES, type ReportSection } from './vracu.sections';

/**
 * Custom order of the final report, saved in the survey.
 * Chapter 1 (Premessa) stays first and chapter 14 (Allegati) stays last: annexes are numbered on their own
 * and the extract notice relies on a stable frame. Numbering follows the printed content: an excluded chapter or
 * section leaves no gap, because a reader takes «§ 8.2» without «§ 8.1» for a mistake. The cover lists what is left out.
 */
export interface ReportOrder {
  chapters?: string[];
  sections?: Record<string, string[]>;
}

export const FIRST_CHAPTER = '1';
export const LAST_CHAPTER = '14';

const numeric = /^\d+(?:\.\d+)?$/;
const isChapter = (id: string) => /^\d+$/.test(id);
const isSection = (id: string) => /^\d+\.\d+$/.test(id);

/** Chapters that can move, in the default order. */
export function movableChapters(outline: readonly ReportSection[]): string[] {
  return outline.filter(item => isChapter(item.id) && item.id !== FIRST_CHAPTER && item.id !== LAST_CHAPTER).map(item => item.id);
}

/** Numbered sections of a chapter that can move, in the default order. */
export function movableSections(outline: readonly ReportSection[], chapter: string): string[] {
  if (chapter === LAST_CHAPTER) return [];
  return outline.filter(item => item.parent === chapter && isSection(item.id)).map(item => item.id);
}

// Keep the stored ids that still exist, then append what the stored order does not know yet.
function merge(stored: unknown, defaults: string[]): string[] {
  const known = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string' && defaults.includes(id)) : [];
  const unique = [...new Set(known)];
  return [...unique, ...defaults.filter(id => !unique.includes(id))];
}

export interface ResolvedOrder {
  chapters: string[];
  sections: Record<string, string[]>;
}

export function resolveReportOrder(outline: readonly ReportSection[], order?: ReportOrder | null): ResolvedOrder {
  const chapters = merge(order?.chapters, movableChapters(outline));
  const sections: Record<string, string[]> = {};
  for (const chapter of [FIRST_CHAPTER, ...chapters]) {
    const defaults = movableSections(outline, chapter);
    if (defaults.length) sections[chapter] = merge(order?.sections?.[chapter], defaults);
  }
  return { chapters, sections };
}

export function isDefaultReportOrder(outline: readonly ReportSection[], order?: ReportOrder | null): boolean {
  if (!order) return true;
  const resolved = resolveReportOrder(outline, order);
  if (resolved.chapters.join() !== movableChapters(outline).join()) return false;
  return Object.entries(resolved.sections).every(([chapter, ids]) => ids.join() === movableSections(outline, chapter).join());
}

/**
 * Old number → printed number, for the chapters and numbered sections that are printed.
 * Empty when order and content are the default ones. An excluded item has no printed number.
 */
export function reportNumbering(
  outline: readonly ReportSection[], order?: ReportOrder | null, excluded: readonly string[] = []
): Map<string, string> {
  const map = new Map<string, string>();
  const printed = (id: string) => included(excluded, id);
  const complete = outline.every(item => !numeric.test(item.id) || item.id.startsWith(LAST_CHAPTER + '.') || printed(item.id));
  if (complete && isDefaultReportOrder(outline, order)) return map;
  const resolved = resolveReportOrder(outline, order);
  [FIRST_CHAPTER, ...resolved.chapters, LAST_CHAPTER].filter(printed).forEach((chapter, i) => {
    const n = String(i + 1);
    map.set(chapter, n);
    (resolved.sections[chapter] ?? []).filter(printed).forEach((section, j) => map.set(section, n + '.' + (j + 1)));
  });
  return map;
}

/** A chapter or section left out of the report being written: it has a title but no printed number. */
const omitted = (id: string, map: ReadonlyMap<string, string>) => map.size > 0 && !map.has(id) && !!PDF_TITLES[id];
const omittedText = (id: string) => `«${PDF_TITLES[id]}» (non incluso)`;

let active: Map<string, string> | null = null;

/** Printed number of a chapter or section: identical to `id` unless a custom order is being written. */
export function num(id: string): string {
  if (!active?.size || !numeric.test(id)) return id;
  const direct = active.get(id);
  if (direct) return direct;
  const [chapter, section] = id.split('.');
  return section ? (active.get(chapter) ?? chapter) + '.' + section : id;
}

/** "§ 8.2" with the printed number. */
export const sec = (id: string) => '§ ' + num(id);
/** "capitolo 7" with the printed number. */
export const chapterRef = (id: string) => 'capitolo ' + num(id);

/** Run a synchronous report writer with the given numbering, then restore the default. */
export function withNumbering<T>(map: Map<string, string>, write: () => T): T {
  const previous = active;
  active = map;
  try { return write(); } finally { active = previous; }
}

/** Replace the leading number of a heading ("8.2 · Esito") with the printed one. */
export function renumberHeading(id: string, text: string): string {
  if (!numeric.test(id) || !text.startsWith(id + ' · ')) return text;
  if (active && omitted(id, active)) return text.slice(id.length + 3);
  return num(id) + text.slice(id.length);
}

interface Block { kind: string; id?: string; sub?: boolean; annex?: boolean }

/**
 * Reorder written blocks by chapter and by numbered section. A chapter carries every block up to the next
 * chapter heading; a section carries its blocks up to the next section heading of the same chapter.
 */
export function reorderBlocks<T extends Block>(blocks: T[], resolved: ResolvedOrder): T[] {
  const chapters: { id: string; head: T[]; sections: { id: string; blocks: T[] }[] }[] = [];
  const preamble: T[] = [];
  for (const block of blocks) {
    if (block.kind === 'heading' && !block.sub && !block.annex && block.id && isChapter(block.id)) {
      chapters.push({ id: block.id, head: [block], sections: [] });
      continue;
    }
    const chapter = chapters.at(-1);
    if (!chapter) { preamble.push(block); continue; }
    if (block.kind === 'heading' && block.sub && block.id && isSection(block.id) && chapter.id !== LAST_CHAPTER) {
      chapter.sections.push({ id: block.id, blocks: [block] });
      continue;
    }
    const section = chapter.sections.at(-1);
    (section ? section.blocks : chapter.head).push(block);
  }
  const rank = (list: string[] | undefined, id: string) => {
    const i = list?.indexOf(id) ?? -1;
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const chapterOrder = [FIRST_CHAPTER, ...resolved.chapters, LAST_CHAPTER];
  return [
    ...preamble,
    ...chapters
      .map((chapter, i) => ({ chapter, i }))
      .sort((a, b) => rank(chapterOrder, a.chapter.id) - rank(chapterOrder, b.chapter.id) || a.i - b.i)
      .flatMap(({ chapter }) => [
        ...chapter.head,
        ...chapter.sections
          .map((section, i) => ({ section, i }))
          .sort((a, b) => rank(resolved.sections[chapter.id], a.section.id) - rank(resolved.sections[chapter.id], b.section.id) || a.i - b.i)
          .flatMap(({ section }) => section.blocks)
      ])
  ];
}

/** Move a chapter (parent '') or a section of `parent` up (-1) or down (+1). */
export function moveInOrder(outline: readonly ReportSection[], order: ReportOrder | undefined, parent: string, id: string, delta: number): ReportOrder {
  const resolved = resolveReportOrder(outline, order);
  const list = parent ? [...(resolved.sections[parent] ?? [])] : [...resolved.chapters];
  const from = list.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return { chapters: resolved.chapters, sections: resolved.sections };
  [list[from], list[to]] = [list[to], list[from]];
  return parent
    ? { chapters: resolved.chapters, sections: { ...resolved.sections, [parent]: list } }
    : { chapters: list, sections: resolved.sections };
}

/** Outline in printed order with printed numbers, for the selection lists. */
export function orderedOutline(
  outline: readonly ReportSection[], order?: ReportOrder | null, excluded: readonly string[] = []
): ReportSection[] {
  let annex = 0;
  outline = outline.map(item => /^Allegato \d+ · /.test(item.title)
    ? { ...item, title: item.title.replace(/^Allegato \d+ · /, included(excluded, item.id) ? `Allegato ${++annex} · ` : '') } : item);
  const map = reportNumbering(outline, order, excluded);
  if (!map.size) return [...outline];
  const resolved = resolveReportOrder(outline, order);
  const items = outline.map((item, i) => ({ item, i }));
  const key = (id: string) => {
    const [chapter, section] = id.split('.');
    const c = [FIRST_CHAPTER, ...resolved.chapters, LAST_CHAPTER].indexOf(chapter);
    const sid = section != null ? chapter + '.' + section : '';
    const s = sid ? (resolved.sections[chapter]?.indexOf(sid) ?? -1) : -1;
    return [c < 0 ? 999 : c, s];
  };
  return withNumbering(map, () => items
    .sort((a, b) => {
      const [ca, sa] = key(a.item.id), [cb, sb] = key(b.item.id);
      return ca - cb || sa - sb || a.i - b.i;
    })
    .map(({ item }) => ({ ...item, title: renumberHeading(item.id, item.title) })));
}

// A number next to these words points to an external source (Linee guida § 5.5, ISTISAN § 5.4.2, D.Lgs. art. 9…).
const external = /(ISTISAN|Linee guida|\bLG\b|UNI|EN ISO|D\.\s?Lgs|D\.\s?M\.|Decreto|Regolamento|Reg\.|Direttiva|Allegato|All\.|Accordo|Rapport)/i;
const externalAfter = /^[\d.]*\s*(?:delle?|dell[’']|del|degli|dei|di)\s+(?:Linee|Rapport|D\.?\s?Lgs|D\.?\s?M|Allegat|norma|UNI|ISTISAN|Decreto|Reg|Diretti|Accordo)/i;

function isExternal(text: string, start: number, end: number): boolean {
  const sentenceStart = Math.max(text.lastIndexOf('\n', start), text.lastIndexOf('. ', start));
  const before = text.slice(Math.max(sentenceStart, start - 40), start);
  return external.test(before) || externalAfter.test(text.slice(end, end + 40).replace(/^\s+/, ''));
}

/**
 * Rewrite the report's own references (§ 8.2, «capitolo 7», «capitoli 5 e 8») in a text written by the technician.
 * `map` goes from one numbering to another; only ids present in it change, and references to laws,
 * guidelines or ISTISAN reports are left as written. With `titles`, a reference to a part left out of the
 * report becomes its title: its old number would point the reader to another section.
 */
export function mapReferences(text: string, map: ReadonlyMap<string, string>, titles = false): string {
  if (!map.size || !text) return text;
  const gone = (id: string) => titles && omitted(id, map);
  const known = (id: string) => map.has(id) || gone(id);
  const swap = (id: string) => map.get(id) ?? (gone(id) ? omittedText(id) : id);
  // «§ 8.3» → «titolo» (non incluso); per un capitolo resta la parola, così si può tornare al numero.
  const drop = (id: string) => (id.includes('.') ? '' : 'capitolo ') + omittedText(id);
  return text
    .replace(/§\s?(\d+(?:\.\d+)?)(?![\d.]*\d)/g, (match, id: string, offset: number) =>
      known(id) && !isExternal(text, offset, offset + match.length) ? gone(id) ? drop(id) : match.replace(id, swap(id)) : match)
    .replace(/\b([Cc]apitol[oi]\s+)(\d+(?:(?:\s*,\s*|\s+e\s+)\d+)*)(?![.\d]*\d)/g, (match, word: string, list: string, offset: number) => {
      if (isExternal(text, offset, offset + match.length)) return match;
      return word + list.replace(/\d+/g, (n: string) => swap(n));
    });
}

/** Printed numbers in a text written while a custom order is shown → numbers of the default order. */
export function canonicalReferences(text: string, map: ReadonlyMap<string, string>): string {
  const stored = mapReferences(text, new Map([...map].map(([from, to]) => [to, from])));
  return Object.keys(PDF_TITLES).reduce((s, id) => s.replaceAll(omittedText(id), (id.includes('.') ? '§ ' : '') + id), stored);
}

/**
 * Sections of the survey form → place in the report. The form has its own numbering («Sez. 3.2», «tab. 8.1»), which
 * means nothing to the reader of the report and collides with its chapters.
 */
const SURVEY_SECTIONS: Record<string, string> = {
  '1': '3', '2': '3', '3': '5', '3.1': '5.1', '3.2': '5.1', '3.3': '5.2', '3.4': '5.2', '3.5': '5.1', '3.A': '5.1', '3.B': '5.1',
  '4': '8.1', '5': '4', '6': '8.2', '7': '8.1', '8': '6', '8.1': '6.2', '8.2': '6.2', '8.3': '6.2', '8.4': '6.2', '8.5': '6.2', '8.6': '6.2',
  '8.7': '6.2', '8.8': '6.1', '8-bis': '6.2', '8-ter': '6.2', '9': '8.1', '10': '14'
};
const SECTION_ID = String.raw`\d+(?:-(?:bis|ter)|\.(?:\d+|[AB]))?`;
const surveyReference = new RegExp(String.raw`\b[Ss]ez(?:\.|ion[ei])\s?(${SECTION_ID}(?:(?:\s?[/,·]\s?|\s+e\s+)${SECTION_ID})*)(?![\w-]|\.\d)`, 'g');

function reportPlaces(ids: string[]): string | null {
  const places = [...new Set(ids.map((id) => SURVEY_SECTIONS[id]))];
  if (places.some((place) => !place)) return null;
  // The section that holds this data may be left out: the reader is then sent to the survey form.
  const current = active;
  if (current?.size && places.some((place) => omitted(place, current))) return 'scheda di sopralluogo';
  return places.map((id) => (id.includes('.') ? sec(id) : 'cap. ' + num(id))).join(' e ');
}

/** «Sez. 3.2» in a text of the survey → «§ 5.1» of the report. Sections of external sources stay as written. */
export function translateSurveyReferences(text: string): string {
  return text.replace(surveyReference, (match, list: string, offset: number) =>
    isExternal(text, offset, offset + match.length) ? match : reportPlaces(list.match(new RegExp(SECTION_ID, 'g')) ?? []) ?? match);
}

/** Column of survey tables («8.3 · 8.7») → report sections. */
export function surveyTableReference(text: string): string {
  return reportPlaces(text.split('·').map((id) => id.trim())) ?? text;
}

/** Renumber a technician's text with the numbering of the report being written. */
export function renumberText(text: string): string {
  return active?.size ? mapReferences(text, active, true) : text;
}

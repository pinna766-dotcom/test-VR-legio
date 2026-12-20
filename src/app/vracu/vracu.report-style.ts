/** Shared print styles. Measurements are in points. Word uses half-points at the output boundary. */
export const reportFont = 'Inter';
export const reportSize = {
  identity: 15, title: 21, subtitle: 13, structure: 15,
  contents: 17, chapter: 14, section: 11.5, label: 10.5, body: 10.5,
  note: 9, table: 9, compact: 8.5, running: 8, index: 10, subIndex: 9
};
export const reportColor = {
  title: '202020', ink: '292929', muted: '505050', rule: 'AFAFAF',
  head: 'E8E8E8', alternate: 'F7F7F7', paper: 'FFFFFF'
};

export function tableSize(columnCount: number) {
  return columnCount > 5 ? reportSize.compact : reportSize.table;
}

// The assessment remains legible in monochrome and does not rely on cell colour.
export function emphasizedColumn(header: string): boolean {
  return ['Risposta', 'Livello', 'Priorità', 'Coerenza'].includes(header);
}

export function reportDate(date = ''): string {
  return date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
}

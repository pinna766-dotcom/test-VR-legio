export interface ReportSection {
  id: string;
  title: string;
  parent: string;
  depth: number;
}

export const PDF_TITLES: Record<string, string> = {
  '1': 'Premessa',
  '2': 'Impianti, componenti e condizioni di rischio',
  '2.1': 'Fattori generali di rischio legati a impianti e componenti',
  '3': 'Complesso oggetto di valutazione',
  '4': 'Valutazione preliminare con la lista di controllo dell’Allegato 12',
  '4.1': 'Attribuzione del livello di rischio',
  '5': 'Descrizione degli impianti',
  '5.1': 'Impianto idrosanitario',
  '5.2': 'Altri impianti e circuiti',
  '6': 'Campionamento e riscontri analitici',
  '6.1': 'Campionamento Legionella',
  '6.2': 'Temperature e parametri rilevati',
  '6.3': 'Programma di campionamento',
  '7': 'Interventi in funzione delle concentrazioni',
  '8': 'Analisi del rischio',
  '8.1': 'Componenti, stato corretto, stato di fatto e azioni correttive',
  '8.2': 'Esito della valutazione',
  '8.3': 'Analisi storica degli eventi',
  '8.4': 'Azioni da intraprendere e priorità',
  '9': 'Comunicazione del rischio',
  '10': 'Piano di autocontrollo',
  '11': 'Normativa di riferimento',
  '12': 'Legionella, aspetti generali',
  '12.1': 'Il protocollo di controllo del rischio',
  '13': 'Misure generali per componente',
  '14': 'Allegati',
};

export function reportItem(id: string, title: string): ReportSection {
  const path = id.split('.');
  return { id, title, depth: path.length - 1, parent: path.slice(0, -1).join('.') };
}

export function included(excluded: readonly string[] | undefined, id: string): boolean {
  return !excluded?.some(key => id === key || id.startsWith(key + '.'));
}

// Some headings have their own introduction. Removing the last child must
// preserve it. Pure containers instead disappear with their last section.
const containers = ['5', '6.2', '8'];

export function toggleReportItem(items: ReportSection[], before: string[], id: string) {
  const next = new Set(before.filter(key => !key.startsWith(id + '.')));
  const enable = !included(before, id);
  // Expand old exclusions that only store a parent before re-enabling a leaf.
  for (const item of items) {
    if (!included(before, item.id)) next.add(item.id);
    if (item.id === id || item.id.startsWith(id + '.')) {
      if (enable) next.delete(item.id);
      else next.add(item.id);
    }
  }
  let parent = items.find(s => s.id === id)?.parent;
  while (parent) {
    if (enable) next.delete(parent);
    else if (containers.includes(parent) && items.filter(s => s.parent === parent).every(s => next.has(s.id))) {
      next.add(parent);
    }
    parent = items.find(s => s.id === parent)?.parent;
  }
  return [...next];
}

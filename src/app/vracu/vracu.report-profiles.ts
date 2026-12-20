import { normalizeReportStyle, type ReportStyle } from './vracu.report-style';
import type { ReportOrder } from './vracu.report-order';

/**
 * A profile stores the look of the final report and the chapters to include, for a kind of client.
 * Built-in profiles never exclude the corrective actions (§ 8.4) or the signatures: the final check would
 * otherwise mark the document as a draft. The studio logo is not part of a built-in profile.
 */
export interface ReportProfile {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  style: Omit<ReportStyle, 'logo'>;
  excluded: string[];
  order?: ReportOrder;
}

export const BUILT_IN_REPORT_PROFILES: readonly ReportProfile[] = [
  {
    id: 'completa', name: 'Relazione completa', builtIn: true,
    description: 'Tutti i 14 capitoli, grafica monocromatica: adatta a ogni consegna e alla stampa in bianco e nero.',
    style: { palette: 'monocromatico', font: 'inter', density: 'standard', cover: 'essenziale', confidentiality: 'nessuna' },
    excluded: []
  },
  {
    id: 'sanitario', name: 'Strutture sanitarie e RSA', builtIn: true,
    description: 'Tutti i capitoli, copertina istituzionale, dicitura «Riservato al committente».',
    style: { palette: 'verde_sanitario', font: 'inter', density: 'standard', cover: 'istituzionale', confidentiality: 'riservato' },
    excluded: []
  },
  {
    id: 'ricettivo', name: 'Strutture ricettive', builtIn: true,
    description: 'Copertina a fascia; senza il capitolo sugli aspetti generali di Legionella.',
    style: { palette: 'blu_petrolio', font: 'inter', density: 'standard', cover: 'fascia', confidentiality: 'riservato' },
    excluded: ['12']
  },
  {
    id: 'direzione', name: 'Sintesi per la direzione', builtIn: true,
    description: 'Carattere editoriale, impaginazione ariosa; senza i capitoli generali (2, 12, 13) e il registro di autocontrollo.',
    style: { palette: 'bordeaux', font: 'serif', density: 'ariosa', cover: 'fascia', confidentiality: 'riservato' },
    excluded: ['2', '12', '13', '14.1']
  },
  {
    id: 'manutenzione', name: 'Uso operativo (manutenzione)', builtIn: true,
    description: 'Impaginazione compatta per il personale tecnico; senza i capitoli 2, 9 e 12.',
    style: { palette: 'ardesia', font: 'inter', density: 'compatta', cover: 'essenziale', confidentiality: 'uso_interno' },
    excluded: ['2', '9', '12']
  }
];

export const REPORT_PROFILES_STORAGE_KEY = 'vracu-report-profiles';

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 200) : [];

/** Validate profiles read from storage: drop anything malformed. */
export function parseReportProfiles(raw: string | null): ReportProfile[] {
  try {
    const list: unknown = JSON.parse(raw || '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap((item): ReportProfile[] => {
      if (!item || typeof item !== 'object') return [];
      const p = item as Partial<ReportProfile>;
      if (typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name.trim()) return [];
      const style: Omit<ReportStyle, 'logo'> & { logo?: string } = normalizeReportStyle(p.style);
      delete style.logo;
      const order = p.order && typeof p.order === 'object' ? {
        chapters: strings(p.order.chapters),
        sections: Object.fromEntries(Object.entries(p.order.sections ?? {}).map(([k, v]) => [k, strings(v)]))
      } : undefined;
      return [{ id: p.id, name: p.name.trim().slice(0, 80), description: String(p.description ?? '').slice(0, 300),
        style, excluded: strings(p.excluded), ...(order ? { order } : {}) }];
    });
  } catch {
    return [];
  }
}

export function profileFromSurvey(name: string, style: ReportStyle, excluded: string[], order?: ReportOrder): ReportProfile {
  const rest: Omit<ReportStyle, 'logo'> & { logo?: string } = normalizeReportStyle(style);
  delete rest.logo;
  return {
    id: 'utente-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim().slice(0, 80) || 'Profilo personale',
    description: 'Profilo salvato dal tecnico.',
    style: rest, excluded: [...excluded], ...(order ? { order } : {})
  };
}

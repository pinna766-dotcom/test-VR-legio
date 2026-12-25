import { CORRECTIVE_ACTIONS_CATALOG } from './vracu.constants';
import type { FindingSeverity, FindingSeverityChoice } from './vracu.types';

/**
 * Gravità di una criticità e misure che bastano a gestirla.
 *
 * Alta e media: serve l'azione risolutiva; se è media, il termine può essere più lungo e nel frattempo si propone una mitigante. Bassa: basta una misura mitigante
 * approvata dal tecnico, ma solo tra quelle che gestiscono davvero la criticità. Il punto di partenza è la priorità
 * dell'azione risolutiva nel catalogo; la gravità bassa richiede che la fonte ammetta la misura al posto dell'intervento.
 */
export const SEVERITY_LABEL: Record<FindingSeverity, string> = { grave: 'Alta', media: 'Media', bassa: 'Bassa' };

export const SEVERITY_CRITERIA: Record<FindingSeverity, string> = {
  grave: 'Favorisce proliferazione, contaminazione o esposizione, oppure manca un presidio essenziale',
  media: 'Riduce il controllo del rischio, senza una contaminazione accertata',
  bassa: 'Manutenzione ordinaria, senza una contaminazione accertata'
};

interface LowSeverity { criterio: string; bastano: string[] }

const LOW_USE: LowSeverity = {
  criterio: 'La linea funziona ed è poco usata: il flussaggio periodico è una misura correttiva ammessa (Rapporti ISTISAN 22/32, pag. 88)',
  bastano: ['AC-TERM-02']
};
const IRRIGATION: LowSeverity = {
  criterio: 'L’esposizione dipende solo dall’uso dell’impianto: fermandolo cessa',
  bastano: ['AC-GEST-08']
};

/** Criticità di gravità bassa, con le sole misure mitiganti che bastano a gestirle. */
export const LOW_SEVERITY: Record<string, LowSeverity> = {
  'fr:FR.AF.3': LOW_USE, 'fr:FR.AC.4': LOW_USE,
  's7:B13': {
    criterio: 'L’accumulo non apribile si può comunque spurgare e disinfettare per risciacquo dinamico',
    bastano: ['AC-ACS-01']
  },
  's7:D7': { criterio: 'L’apparecchio non è essenziale: mettendolo fuori servizio l’esposizione cessa', bastano: ['AC-GEST-08'] },
  's7:E10': IRRIGATION, 'fr:FR.IR': IRRIGATION
};

/**
 * Pulizia e disinfezione di serbatoi e bollitori: gravità media. Le Linee guida 2015 (pag. 58) ammettono un'attività
 * alternativa solo se la disinfezione non si può applicare e se l'effetto è valutato almeno altrettanto valido.
 * Per scendere a gravità bassa il tecnico scrive entrambe le cose. Vale anche per B12, che chiede la prova della stessa disinfezione.
 */
const compensable = (lettera: string) => ({
  criterio: `Pulizia e disinfezione vanno programmate: un’attività alternativa vale solo se non si possono fare e se l’effetto è valutato almeno altrettanto valido (Linee guida 2015, pag. 58, lett. ${lettera})`,
  bastano: ['AC-DIS-05']
});
export const COMPENSABLE: Record<string, LowSeverity> = {
  'fr:FR.AF.1': compensable('b'), 's7:A10': compensable('b'),
  'fr:FR.AC.2': compensable('c'), 's7:B12': compensable('c')
};
const COLD_TANK = /^(fr:FR\.AF\.1|s7:A10)$/;

/** Il campionamento controlla, non riduce il rischio: non basta mai a gestire una criticità. */
export const MONITORING = new Set(['AC-GEST-03', 'AC-GEST-07']);

const ESTABLISHED = /^(8\.8:|8\.8pb:|2:superamento-referti$|s7:F6$|3\.[12]:piombo$)/;
const CONTAMINATION = /^(8\.8:|2:superamento-referti$|s7:F6$)/;
const DEAD_LEG = /^(fr:FR\.AF\.2$|fr:FR\.AC\.3$|8\.5:)/;

export interface SeverityInput { key: string; label: string; proposte: readonly string[]; mitiganti: readonly string[];
  /** Gravità già stabilita dalla fonte del rilievo (matrice ISTISAN): la sola mitigazione non basta. */
  base?: { gravita: 'grave' | 'media'; criterio: string } }

export interface SeverityResult {
  gravita: FindingSeverity;
  /** Perché ha questa gravità: compare nell'app e nella relazione. */
  criterio: string;
  /** Misure mitiganti che da sole gestiscono la criticità. Vuoto se serve l'azione risolutiva. */
  bastano: string[];
  /** Livelli che il tecnico può scegliere: uno solo se la gravità non è modificabile. */
  livelli: FindingSeverity[];
  /** Per scendere a bassa serve anche il motivo per cui l'effetto dell'alternativa è equivalente. */
  equivalenza: boolean;
  /** La gravità è quella scelta dal tecnico. */
  scelta: boolean;
}

/** Nella pratica c'è un superamento per Legionella o un caso di legionellosi. */
export const hasContamination = (keys: Iterable<string>) => [...keys].some((k) => CONTAMINATION.test(k));

export function severityOf(f: SeverityInput, choice: FindingSeverityChoice | undefined, contaminated: boolean, tankDefects = false): SeverityResult {
  const tank = COMPENSABLE[f.key], equivalenza = !!tank;
  if (ESTABLISHED.test(f.key)) {
    return { gravita: 'grave', criterio: 'Contaminazione, caso di malattia o materiale non ammesso già accertati', bastano: [], livelli: ['grave'], equivalenza, scelta: false };
  }
  const floor = f.base ? f.base.criterio
    : contaminated ? 'In presenza di un superamento per Legionella o di un caso di legionellosi la sola mitigazione non basta'
    : DEAD_LEG.test(f.key) ? 'Linea mai utilizzata o tratto cieco: senza un punto di uscita non si può flussare, va rimosso'
    : tankDefects && COLD_TANK.test(f.key) ? 'Il serbatoio ha depositi, coperture o sfiati da sistemare (A9): la pulizia serve comunque (Linee guida 2015, pag. 58, lett. b)' : '';
  const livelli: FindingSeverity[] = floor ? ['grave', 'media'] : ['grave', 'media', 'bassa'];
  // La scelta del tecnico vale per il rilievo che aveva davanti: se il testo cambia, va rivalutata.
  if (choice?.motivo.trim() && choice.rilievo === f.label && livelli.includes(choice.livello)) {
    const bassa = choice.livello === 'bassa', effetto = choice.equivalenza?.trim();
    if (!bassa || !tank || effetto) {
      return {
        gravita: choice.livello,
        criterio: 'Valutata dal tecnico: ' + (bassa && tank ? `pulizia e disinfezione non applicabili perché: ${choice.motivo.trim()}\nEffetto dell’alternativa almeno equivalente perché: ${effetto}` : choice.motivo.trim()),
        bastano: bassa ? (tank?.bastano ?? f.mitiganti).filter((id) => f.mitiganti.includes(id) && !MONITORING.has(id)) : [], livelli, equivalenza, scelta: true
      };
    }
  }
  if (f.base) return { ...f.base, bastano: [], livelli, equivalenza, scelta: false };
  if (tank) return { gravita: 'media', criterio: floor || tank.criterio, bastano: [], livelli, equivalenza, scelta: false };
  // Una linea stagionale resta ferma per mesi: il flussaggio settimanale non si può dare per eseguito, quindi resta media.
  const low = f.key.startsWith('8.5u:') ? (f.label.startsWith('Linea stagionale') ? undefined : LOW_USE) : LOW_SEVERITY[f.key];
  if (low && !floor) return { gravita: 'bassa', criterio: low.criterio, bastano: low.bastano.filter((id) => f.mitiganti.includes(id)), livelli, equivalenza, scelta: false };
  const priorities = f.proposte.map((id) => CORRECTIVE_ACTIONS_CATALOG.find((a) => a.id === id)?.defaultPriorita);
  const ordinary = !!low || (priorities.length > 0 && priorities.every((p) => p === 'Ordinaria'));
  const gravita: FindingSeverity = priorities.includes('Alta / Urgente') ? 'grave' : ordinary && !floor ? 'bassa' : 'media';
  return { gravita, criterio: floor && (ordinary || DEAD_LEG.test(f.key)) ? floor : SEVERITY_CRITERIA[gravita], bastano: [], livelli, equivalenza, scelta: false };
}

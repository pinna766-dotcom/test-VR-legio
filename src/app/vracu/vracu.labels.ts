/**
 * Etichette leggibili per i valori a scelta degli impianti.
 * Nella relazione non deve mai comparire un codice interno (es. `SI_PREFABBRICATI`),
 * né "Non verificato" per un valore che il tecnico ha invece indicato.
 */
const LABELS = {
  fonte: {
    rete_municipale: 'rete acquedottistica pubblica',
    pozzo: 'pozzo privato',
    mista: 'fonte mista (acquedotto e pozzo)'
  },
  circuito: {
    acquedotto: 'acquedotto',
    pozzo: 'pozzo',
    misto: 'fonte mista (acquedotto e pozzo)'
  },
  epoca: {
    ante_1970: 'anteriore al 1970',
    '1970_1999': 'tra il 1970 e il 1999',
    post_2000: 'successiva al 2000'
  },
  serbatoi: {
    SI_MURATURA: 'presenti, in muratura',
    SI_PREFABBRICATI: 'presenti, prefabbricati',
    SI_CEMENTO: 'presenti, in cemento',
    SI_ALTRO: 'presenti'
  },
  collegamento: {
    SERIE: 'in serie',
    PARALLELO: 'in parallelo'
  },
  produzione: {
    scambiatore: 'scambiatore di calore',
    bollitore_accumulo: 'bollitore ad accumulo',
    boiler_elettrico: 'boiler elettrico',
    pompa_calore: 'pompa di calore',
    istantanea: 'produzione istantanea'
  },
  dosaggio: {
    automatico: 'automatico',
    manuale: 'manuale'
  },
  pompa: {
    continua: 'in funzione continua',
    temporizzata: 'temporizzata',
    ferma: 'ferma'
  },
  valvole: {
    presenti: 'presenti',
    assenti: 'assenti',
    non_regolabili: 'presenti ma non regolabili'
  },
  esercizio: {
    annuale: 'annuale',
    stagionale: 'stagionale'
  },
  umidificazione: {
    in_funzione: 'in funzione',
    non_in_funzione: 'non in funzione',
    dismessa: 'dismessa'
  },
  condizioneTratto: {
    ramo_morto: 'ramo morto',
    limitato_utilizzo: 'tratto a limitato utilizzo',
    linea_stagionale: 'linea a uso stagionale'
  },
  statoFiltro: {
    pulito: 'pulito',
    da_pulire: 'da pulire',
    da_sostituire: 'da sostituire'
  },
  tipoTrattamento: {
    filtro: 'filtro',
    addolcitore: 'addolcitore',
    dosaggio: 'dosaggio'
  },
  esitoPortata: {
    rilevato: 'rilevata',
    non_rilevabile: 'non rilevabile'
  },
  esitoRicircolo: {
    CONFORME_GE_50: 'conforme (≥ 50 °C)',
    CRITICO_LT_50: 'critico (< 50 °C)',
    NON_MISURABILE: 'non misurabile'
  },
  tmv: {
    doccia_miscelatore: 'miscelatore termostatico al punto d’uso',
    sotto_lavabo: 'valvola termostatica sotto lavabo',
    gruppo_termostatico_reparto: 'gruppo termostatico di reparto',
    centralizzato: 'miscelatore termostatico centralizzato',
    altro: 'miscelatore termostatico'
  },
  intercettabile: {
    DA_VERIFICARE: 'da verificare'
  }
} as const satisfies Record<string, Record<string, string>>;

export type PlantLabelKind = keyof typeof LABELS;

/** Etichetta leggibile del valore, oppure undefined per SI/NO/NA/non verificato e vuoto. */
function plantLabelText(kind: PlantLabelKind, value: unknown): string | undefined {
  const map = LABELS[kind] as Record<string, string>;
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(map, value) ? map[value] : undefined;
}

/** Tutti i codici interni che non devono comparire nei testi della relazione. */
export function internalPlantCodes(): string[] {
  return Object.values(LABELS).flatMap(map => Object.keys(map)).filter(code => /[_A-Z]/.test(code) && code.length > 4);
}

/** Valori che indicano "non applicabile" (incluso NON_PREVISTO). */
export function isNaState(val: unknown): boolean {
  return val === 'NA' || val === 'na' || val === 'N.A.' || val === 'NON_PREVISTO';
}

export function formatFourStateLabel(val: unknown, naMotivo?: string): string {
  if (val === 'SI' || val === 'presente') return 'Sì';
  if (val === 'NO' || val === 'assente' || val === 'nessuno') return 'No';
  if (isNaState(val)) {
    if (val === 'NON_PREVISTO') return 'N.A. (Non previsto)';
    return naMotivo?.trim() ? `N.A. (${naMotivo.trim()})` : 'N.A.';
  }
  return 'Non verificato';
}

/** Etichetta leggibile di un valore a scelta degli impianti (mai il codice interno). */
export function plantLabel(kind: PlantLabelKind, value: unknown, naMotivo?: string): string {
  return plantLabelText(kind, value) ?? formatFourStateLabel(value, naMotivo);
}

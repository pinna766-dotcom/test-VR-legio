/**
 * Proposta automatica della valutazione del rischio secondo i Rapporti ISTISAN 22/32.
 *
 * L'app PROPONE eventi pericolosi e punteggi P e G a partire dai dati del sopralluogo;
 * il tecnico li conferma evento per evento (ISTISAN 22/32 pag. 66: la valutazione «non deve
 * essere interamente affidata a strumenti esterni, come ad esempio software, algoritmi»).
 *
 * ISTISAN non fissa regole numeriche dato → punteggio: dà i descrittori della Tabella 6
 * (pag. 65). Le soglie qui sotto sono i CRITERI DI ASSEGNAZIONE adottati dal valutatore,
 * coerenti con quei descrittori, e la relazione li dichiara come tali (pag. 66: criteri
 * condivisi prima della valutazione e registrati).
 */
import { reportedExceedance } from './vracu.lab-reports';
import { parseLegionellaSampleReading, calculateLeadAssessment } from './vracu.analytical';
import { buildComponentStatoDiFattoContext, createEmptyThreeStageNode, normalizeLeadPipeState, recalculateThreeStageNode } from './vracu.logic';
import { formatMeasure, isAbove, isBelow } from './vracu.measure';
import { temperatureReadings, storageUnmeasured } from './vracu.readings';
import type {
  ControlMeasureEffectiveness,
  IstisanAutoProposal,
  LegionellaSamplingRow,
  ThreeStageRiskNode,
  VracuChecklistData
} from './vracu.types';

const REF_TAB6 = 'ISTISAN 22/32, Tab. 6, pag. 65';

/** Testo dei criteri, riportato nella relazione quando almeno un evento nasce da una proposta. */
export const ISTISAN_AUTO_CRITERIA: readonly string[] = [
  'Criteri di assegnazione dei punteggi adottati dal valutatore (ISTISAN 22/32 pag. 66), in applicazione dei descrittori della Tabella 6 (pag. 65). I punteggi sono proposti dall\'applicazione a partire dai dati raccolti e confermati dal tecnico evento per evento.',
  'Gravità G: pericolo microbiologico (Legionella) = 5 «evidenza di effetti sulla salute, in genere correlabile a parametri microbiologici»; pericolo chimico con effetti a lungo termine (piombo, cessione dai materiali a contatto) = 4. La gravità non viene ridotta dalle misure di controllo (Tab. 8, pag. 72).',
  'Probabilità iniziale P0, valutata senza considerare le misure di controllo (pag. 63): 5 se la contaminazione è avvenuta ripetutamente (positività confermata o casi di legionellosi associati); 4 se è avvenuta una volta o se è presente un fattore strutturale che ne rende plausibile il ripetersi (ristagno, accumuli, linee a limitato utilizzo, esercizio stagionale, aerosol, tubazioni in piombo accertate, terminali usurati o corrosi); 3 negli altri casi in cui il componente è presente o non verificato (massima precauzione, pag. 66) e per le carenze di gestione o di documentazione senza storico di contaminazione. Valori 1 e 2 solo per scelta motivata del tecnico.',
  'Efficacia delle misure (pag. 66-67): misura priva di evidenze documentali o strumentali, oppure con sola verifica documentale negativa = inefficace; misura con riscontri strumentali fuori soglia = inefficace; positività in atto sul circuito = al più parzialmente efficace; riscontri strumentali e documentali conformi senza positività = efficace.',
  'Rivalutazione (pag. 67): P rivalutata = P0 se la misura è inefficace o non verificata, P0 − 1 se parzialmente efficace (come nell\'esempio di Tab. 8), P0 − 2 con minimo 2 se efficace; G rivalutata = G0. Il rischio atteso dopo le azioni di miglioramento resta attribuito dal tecnico.'
];

type Circuit = 'ACS' | 'AFS' | 'ANY' | 'TORRE';

interface MeasureCheck {
  /** Riscontri strumentali: 'ok' conformi, 'ko' almeno uno fuori soglia, 'none' assenti. */
  strumentale: 'ok' | 'ko' | 'none';
  documentale: 'ok' | 'ko' | 'none';
  evidenzaStrumentale: string[];
  evidenzaDocumentale: string[];
}

interface EventDef {
  id: string;
  /** Componente di Sez. 9 da cui si legge presenza ed evidenze. */
  componentId: string | null;
  sistema: string;
  componente: string;
  pericolo: string;
  tipo: 'microbiologico' | 'chimico';
  evento: string;
  fonte: string;
  esposizione: string;
  circuito: Circuit;
  misura: string;
  descrizioneMisura: string;
  present: (d: VracuChecklistData) => boolean;
  /** Fattori strutturali che rendono plausibile il ripetersi dell'evento (P0 = 4). */
  structural: (d: VracuChecklistData) => string[];
  measure: (d: VracuChecklistData) => MeasureCheck;
  /** Motivo di P0 = 3 quando l'evento non nasce dalla presenza di un componente. */
  motivoBase?: string;
}

// ---------- lettura dati ----------

function sez7(d: VracuChecklistData, cod: string): string {
  return d.sez7Answers?.[cod]?.risposta || '';
}
function fr(d: VracuChecklistData, code: string): string {
  return d.frAnswers?.[code]?.risposta || '';
}
/** Misure di 8.1 ai punti di erogazione e di rete: accumuli e colonne hanno criteri propri. */
const networkReadings = (d: VracuChecklistData, circuit: 'ACS' | 'AFS') =>
  temperatureReadings(d).filter((r) => r.table === '8.1' && r.circuit === circuit && r.kind !== 'accumulo' && r.kind !== 'ricircolo' && r.measure.value !== null);

function componentPresent(d: VracuChecklistData, componentId: string): boolean {
  const manual = d.sez9Components?.[componentId]?.esito;
  if (manual === 'non_presente') return false;
  if (manual) return true;
  try {
    return buildComponentStatoDiFattoContext(d, componentId).suggestedEsito !== 'non_presente';
  } catch {
    return false;
  }
}

function docCheck(d: VracuChecklistData, codes: string[]): Pick<MeasureCheck, 'documentale' | 'evidenzaDocumentale'> {
  const ev: string[] = [];
  let ok = 0;
  let ko = 0;
  for (const c of codes) {
    const r = sez7(d, c);
    if (r === 'SI') {
      ok++;
      ev.push(`Sez. 7 ${c}: Sì`);
    } else if (r === 'NO') {
      ko++;
      ev.push(`Sez. 7 ${c}: No`);
    }
  }
  return { documentale: ko > 0 ? 'ko' : ok > 0 ? 'ok' : 'none', evidenzaDocumentale: ev };
}

function tempCheck(d: VracuChecklistData, circuit: 'ACS' | 'AFS'): { state: 'ok' | 'ko' | 'none'; text: string } {
  const vals = networkReadings(d, circuit);
  const out = (r: (typeof vals)[number]) => (circuit === 'ACS' ? isBelow(r.measure, 50) : isAbove(r.measure, 20));
  const bad = vals.filter((r) => out(r) === true);
  // «<60» rispetto a 50 non dice da che parte sta la misura: non prova né conformità né superamento.
  if (vals.length === 0 || (!bad.length && vals.some((r) => out(r) === null))) return { state: 'none', text: '' };
  const soglia = circuit === 'ACS' ? '≥ 50 °C' : '≤ 20 °C';
  return bad.length > 0
    ? { state: 'ko', text: `Sez. 8.1 temperature ${circuit}: ${bad.length}/${vals.length} punti fuori soglia ${soglia} (${bad.slice(0, 3).map((x) => `${x.name} ${formatMeasure(x.measure)} °C`).join('; ')})` }
    : { state: 'ok', text: `Sez. 8.1 temperature ${circuit}: ${vals.length}/${vals.length} punti conformi ${soglia}` };
}

function combine(...states: ('ok' | 'ko' | 'none')[]): 'ok' | 'ko' | 'none' {
  if (states.includes('ko')) return 'ko';
  if (states.includes('ok')) return 'ok';
  return 'none';
}

function sez7Strumentale(d: VracuChecklistData, codes: string[]): { state: 'ok' | 'ko' | 'none'; text: string[] } {
  const r = docCheck(d, codes);
  return { state: r.documentale, text: r.evidenzaDocumentale };
}

function legionellaInCircuit(row: LegionellaSamplingRow, c: Circuit): boolean {
  if (c === 'ANY') return row.impiantoAssociato !== 'TORRE_EVAPORATIVA';
  if (c === 'TORRE') return row.impiantoAssociato === 'TORRE_EVAPORATIVA';
  return row.circuito === c && row.impiantoAssociato !== 'TORRE_EVAPORATIVA';
}

export function legionellaPositives(d: VracuChecklistData, c: Circuit): { punto: string; ufc: number }[] {
  const lod = d.structure?.legionellaMetodoLoDUfcL ?? null;
  const out: { punto: string; ufc: number }[] = [];
  for (const row of d.legionellaRows || []) {
    if (!legionellaInCircuit(row, c) || !(row.valoreRilevato || '').trim()) continue;
    const r = parseLegionellaSampleReading(row, { metodoLoDUfcL: lod });
    if (r.effectiveForBandUfcL !== null && r.effectiveForBandUfcL > 0) {
      out.push({ punto: row.puntoPrelievo || 'punto', ufc: r.effectiveForBandUfcL });
    }
  }
  return out;
}

function leadPipes(d: VracuChecklistData): 'accertata' | 'sospetta' | 'no' {
  const states = [d.coldWater?.presenzaTubazioniPiombo, d.hotWater?.presenzaTubazioniPiombo].map(normalizeLeadPipeState);
  return states.includes('accertata') ? 'accertata' : states.includes('sospetta') ? 'sospetta' : 'no';
}

/** Carenze dichiarate su piano, registro e formazione (Sez. 2 e 7). */
function managementGaps(d: VracuChecklistData): string[] {
  return [
    (d.structure?.pianoGestione === 'NO' || sez7(d, 'F1') === 'NO') && 'piano di gestione assente o non applicato',
    (d.structure?.registroIgiene === 'NO' || sez7(d, 'F2') === 'NO') && 'registro degli interventi assente',
    sez7(d, 'F5') === 'NO' && 'personale privo di formazione documentata'
  ].filter((x): x is string => !!x);
}

// ---------- catalogo degli eventi (ISTISAN 22/32 § 5.5.2, pag. 61-63) ----------

const LEGIONELLA = 'Microbiologico: Legionella spp. e biofilm';
const AEROSOL = 'Inalazione di aerosol contaminato all\'erogazione (docce, rubinetti)';

export const ISTISAN_EVENT_CATALOG: readonly EventDef[] = [
  {
    id: 'auto-accumuli-acs',
    componentId: 'accumuli_acs',
    sistema: 'Acqua calda sanitaria',
    componente: 'Accumuli / bollitori ACS',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Stratificazione termica e sedimenti sul fondo dell\'accumulo con temperature favorevoli alla crescita di Legionella (ISTISAN 22/32 § 5.5.2, pag. 62)',
    fonte: 'Zona fredda di fondo e sedimenti dell\'accumulo',
    esposizione: AEROSOL,
    circuito: 'ACS',
    misura: 'Regime termico dell\'accumulo (≥ 60 °C), spurgo e disinfezione periodica',
    descrizioneMisura: 'Mantenimento della temperatura di stoccaggio ≥ 60 °C nel punto più freddo, spurgo dalla valvola di fondo e disinfezione almeno semestrale (LG 2015).',
    present: (d) => componentPresent(d, 'accumuli_acs'),
    structural: () => ['accumulo di acqua calda (ristagno e sedimentazione sul fondo)'],
    measure: (d) => {
      const s = sez7Strumentale(d, ['B5']);
      const frAc7 = fr(d, 'FR.AC.7');
      const frState = frAc7 === 'SI' ? 'ok' : frAc7 === 'NO' ? 'ko' : 'none';
      const doc = docCheck(d, ['B12']);
      // Un «No» dato perché il fondo non si può misurare non prova che la misura di controllo sia inefficace.
      if (storageUnmeasured(d)) return {
        strumentale: 'none', documentale: doc.documentale, evidenzaStrumentale: [], evidenzaDocumentale: doc.evidenzaDocumentale
      };
      return {
        strumentale: combine(s.state, frState),
        documentale: doc.documentale,
        evidenzaStrumentale: [...s.text, ...(frState !== 'none' ? [`FR.AC.7 (stoccaggio > 60 °C): ${frAc7}`] : [])],
        evidenzaDocumentale: doc.evidenzaDocumentale
      };
    }
  },
  {
    id: 'auto-distribuzione-acs',
    componentId: 'ricircolo_acs',
    sistema: 'Acqua calda sanitaria',
    componente: 'Rete di distribuzione e ricircolo ACS',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Temperature di distribuzione e ricircolo inferiori a 50 °C e tratti non ricircolati con ristagno di acqua tiepida (ISTISAN 22/32 § 5.5.2, pag. 62)',
    fonte: 'Colonne montanti, tratti non ricircolati, ritorno del ricircolo',
    esposizione: AEROSOL,
    circuito: 'ACS',
    misura: 'Ricircolo bilanciato e temperatura di erogazione ≥ 50 °C',
    descrizioneMisura: 'Rete di ricircolo in funzione e bilanciata, temperatura ≥ 50 °C alla base delle colonne e ai terminali (LG 2015).',
    present: (d) => componentPresent(d, 'ricircolo_acs') || networkReadings(d, 'ACS').length > 0,
    structural: (d) => {
      const f: string[] = [];
      if (d.ricircoloNonPresente) f.push('rete ACS priva di ricircolo');
      if (sez7(d, 'B11') === 'NO') f.push('tratti non ricircolati di lunghezza significativa (Sez. 7 B11)');
      if (d.ricircoloFooter?.pompaRicircolo === 'temporizzata' || d.ricircoloFooter?.pompaRicircolo === 'ferma') f.push(`pompa di ricircolo ${d.ricircoloFooter.pompaRicircolo}`);
      return f;
    },
    measure: (d) => {
      const t = tempCheck(d, 'ACS');
      const rows = (d.ricircoloRows || []).filter((r) => r.esito === 'CONFORME_GE_50' || r.esito === 'CRITICO_LT_50');
      const ric: 'ok' | 'ko' | 'none' = rows.length === 0 ? 'none' : rows.some((r) => r.esito === 'CRITICO_LT_50') ? 'ko' : 'ok';
      const s = sez7Strumentale(d, ['B6', 'B8']);
      const doc = docCheck(d, ['F4']);
      return {
        strumentale: combine(t.state, ric, s.state),
        documentale: doc.documentale,
        evidenzaStrumentale: [
          ...(t.text ? [t.text] : []),
          ...(ric !== 'none' ? [`Sez. 8.6 ricircolo: ${rows.filter((r) => r.esito === 'CRITICO_LT_50').length}/${rows.length} colonne < 50 °C`] : []),
          ...s.text
        ],
        evidenzaDocumentale: doc.evidenzaDocumentale
      };
    }
  },
  {
    id: 'auto-afs-riscaldamento',
    componentId: 'temperature',
    sistema: 'Acqua fredda sanitaria',
    componente: 'Rete di distribuzione AFS',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Riscaldamento dell\'acqua fredda oltre 20 °C per vicinanza con l\'ACS, scarso isolamento o tratti esposti (ISTISAN 22/32 § 5.5.2, pag. 62)',
    fonte: 'Tubazioni AFS in cavedi e controsoffitti, tratti esterni o non coibentati',
    esposizione: AEROSOL,
    circuito: 'AFS',
    misura: 'Temperatura AFS ≤ 20 °C, separazione e coibentazione dalle tubazioni calde',
    descrizioneMisura: 'Mantenimento della temperatura di erogazione e stoccaggio AFS ≤ 20 °C (LG 2015) e coibentazione delle linee.',
    present: (d) => networkReadings(d, 'AFS').length > 0 || ['A4', 'A5'].some((c) => sez7(d, c) !== '' && sez7(d, c) !== 'NA'),
    structural: (d) => {
      const f: string[] = [];
      if (fr(d, 'FR.AF.4') === 'NO') f.push('linee AFS esterne o scarsamente isolate (FR.AF.4)');
      if (sez7(d, 'A4') === 'NO') f.push('tratti AFS esterni, esposti al sole o non coibentati (Sez. 7 A4)');
      if (sez7(d, 'A5') === 'NO') f.push('tubazioni AFS non separate dalle calde (Sez. 7 A5)');
      return f;
    },
    measure: (d) => {
      const t = tempCheck(d, 'AFS');
      const a = fr(d, 'FR.AF.5');
      const frState = a === 'SI' ? 'ok' : a === 'NO' ? 'ko' : 'none';
      const doc = docCheck(d, ['F4']);
      return {
        strumentale: combine(t.state, frState),
        documentale: doc.documentale,
        evidenzaStrumentale: [...(t.text ? [t.text] : []), ...(frState !== 'none' ? [`FR.AF.5 (erogazione AFS < 20 °C): ${a}`] : [])],
        evidenzaDocumentale: doc.evidenzaDocumentale
      };
    }
  },
  {
    id: 'auto-ristagno',
    componentId: 'rami_morti',
    sistema: 'Rete di distribuzione ACS e AFS',
    componente: 'Rami morti e linee a limitato utilizzo',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Flusso lento e ristagno in rami morti, linee a uso intermittente o periodi di non uso (ISTISAN 22/32 § 5.5.2, pag. 62)',
    fonte: 'Rami morti, terminali a scarso utilizzo, linee stagionali',
    esposizione: AEROSOL,
    circuito: 'ANY',
    misura: 'Eliminazione o intercettazione dei rami morti e flussaggio periodico documentato',
    descrizioneMisura: 'Flussaggio settimanale dei punti poco utilizzati (LG 2015), registrato; eliminazione dei rami morti.',
    present: () => true,
    structural: (d) => {
      const f: string[] = [];
      const rows = (d.ramiMortiRows || []).filter((r) => (r.ubicazione || '').trim() || r.condizione);
      if (rows.length > 0) f.push(`${rows.length} rami morti / linee a limitato utilizzo censiti (Sez. 8.5)`);
      for (const c of ['FR.AF.2', 'FR.AF.3', 'FR.AC.3', 'FR.AC.4']) if (fr(d, c) === 'NO') f.push(`${c}: NO`);
      if (d.structure?.periodoEsercizio === 'stagionale') f.push('esercizio stagionale della struttura');
      return f;
    },
    measure: (d) => {
      const doc = docCheck(d, ['D6']);
      const s = sez7Strumentale(d, ['A6', 'D5']);
      return { strumentale: s.state, documentale: doc.documentale, evidenzaStrumentale: s.text, evidenzaDocumentale: doc.evidenzaDocumentale };
    }
  },
  {
    id: 'auto-terminali',
    componentId: 'terminali',
    sistema: 'Punti d\'uso',
    componente: 'Terminali di erogazione (rompigetto, soffioni, flessibili, miscelatori)',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Accumulo di sedimenti e biofilm in rompigetto, soffioni, filtri e miscelatori termostatici (ISTISAN 22/32 pag. 62 e Tab. 8 pag. 72)',
    fonte: 'Terminali e miscelatori termostatici',
    esposizione: AEROSOL,
    circuito: 'ANY',
    misura: 'Pulizia, decalcificazione e sostituzione periodica dei terminali',
    descrizioneMisura: 'Pulizia trimestrale e sostituzione semestrale di rompigetto e guarnizioni, manutenzione dei miscelatori termostatici.',
    present: () => true,
    structural: (d) => {
      const f: string[] = [];
      if (d.tmvAudit?.presente === 'SI') f.push('miscelatori termostatici presenti (acqua miscelata a 38-43 °C a valle)');
      if (sez7(d, 'D5') === 'NO') f.push('erogatori a scarso utilizzo non censiti (Sez. 7 D5)');
      return f;
    },
    measure: (d) => {
      const s = sez7Strumentale(d, ['D1', 'D2']);
      const doc = docCheck(d, ['D3']);
      return { strumentale: s.state, documentale: doc.documentale, evidenzaStrumentale: s.text, evidenzaDocumentale: doc.evidenzaDocumentale };
    }
  },
  {
    id: 'auto-filtri-addolcitori',
    componentId: 'filtri',
    sistema: 'Trattamenti',
    componente: 'Filtri e addolcitori',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Proliferazione microbica in elementi filtranti e resine non manutenuti (ISTISAN 22/32 § 5.5.2, pag. 63)',
    fonte: 'Elementi filtranti, resine e catino del sale',
    esposizione: AEROSOL,
    circuito: 'ANY',
    misura: 'Pulizia, sostituzione e disinfezione periodica di filtri e addolcitori',
    descrizioneMisura: 'Controllo mensile dei filtri, rigenerazione e autodisinfezione degli addolcitori, interventi registrati.',
    present: (d) => componentPresent(d, 'filtri') || componentPresent(d, 'addolcitori'),
    structural: () => [],
    measure: (d) => {
      const s = sez7Strumentale(d, ['C1', 'C3', 'C4']);
      const filt = (d.filtriRows || []).filter((r) => r.statoElemento);
      const fs: 'ok' | 'ko' | 'none' = filt.length === 0 ? 'none' : filt.some((r) => r.statoElemento !== 'pulito') ? 'ko' : 'ok';
      const doc = docCheck(d, ['C2', 'C5']);
      return {
        strumentale: combine(s.state, fs),
        documentale: doc.documentale,
        evidenzaStrumentale: [...s.text, ...(fs !== 'none' ? [`Sez. 8.3: ${filt.filter((r) => r.statoElemento !== 'pulito').length}/${filt.length} elementi da pulire o sostituire`] : [])],
        evidenzaDocumentale: doc.evidenzaDocumentale
      };
    }
  },
  {
    id: 'auto-uta',
    componentId: 'uta_umidificazione',
    sistema: 'Impianti aeraulici',
    componente: 'UTA e sezione di umidificazione',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Ristagno nella sezione di umidificazione o nella vaschetta condensa e diffusione di aerosol in ambiente',
    fonte: 'Umidificatore ad acqua liquida, vaschetta di raccolta condensa',
    esposizione: 'Inalazione di aerosol immesso negli ambienti dall\'impianto aeraulico',
    circuito: 'ANY',
    misura: 'Disinfezione dell\'umidificazione e programma di ispezione e sanificazione',
    descrizioneMisura: 'Sistema di disinfezione dell\'acqua di umidificazione e programma documentato di ispezione e sanificazione (FR.IA.1, FR.IA.2).',
    present: (d) => componentPresent(d, 'uta_umidificazione'),
    structural: (d) => {
      const f: string[] = [];
      if (sez7(d, 'E1') === 'NO') f.push('umidificazione ad acqua liquida senza disinfezione (Sez. 7 E1)');
      if (sez7(d, 'E4') === 'NO') f.push('acqua stagnante nella vaschetta condensa (Sez. 7 E4)');
      return f;
    },
    measure: (d) => {
      const s = sez7Strumentale(d, ['E3', 'E4']);
      const doc = docCheck(d, ['E6']);
      return { strumentale: s.state, documentale: doc.documentale, evidenzaStrumentale: s.text, evidenzaDocumentale: doc.evidenzaDocumentale };
    }
  },
  {
    id: 'auto-torri',
    componentId: 'torri_evaporative',
    sistema: 'Impianti di raffreddamento',
    componente: 'Torri evaporative / condensatori evaporativi',
    pericolo: LEGIONELLA,
    tipo: 'microbiologico',
    evento: 'Crescita di Legionella nel bacino e diffusione di aerosol all\'esterno (ISTISAN 22/32 § 5.5.2, pag. 63; LG 2015)',
    fonte: 'Bacino, pacchi di scambio, separatori di gocce',
    esposizione: 'Inalazione di aerosol trasportato dal pennacchio della torre',
    circuito: 'TORRE',
    misura: 'Trattamento biocida in continuo, anticorrosivo e pulizia stagionale',
    descrizioneMisura: 'Trattamento biocida e anticorrosivo attivo e documentato, pulizia e disinfezione shock almeno semestrale (FR.TC.1-3).',
    present: (d) => componentPresent(d, 'torri_evaporative'),
    structural: () => ['impianto che produce aerosol per funzionamento (torre evaporativa)'],
    measure: (d) => {
      const s = sez7Strumentale(d, ['E7', 'E8']);
      const doc = docCheck(d, ['E8']);
      return { strumentale: s.state, documentale: doc.documentale, evidenzaStrumentale: s.text, evidenzaDocumentale: doc.evidenzaDocumentale };
    }
  },
  {
    id: 'auto-piombo',
    componentId: null,
    sistema: 'Rete di distribuzione interna',
    componente: 'Tubazioni e componenti metallici',
    pericolo: 'Chimico: piombo',
    tipo: 'chimico',
    evento: 'Cessione di piombo da tubazioni, saldature o raccorderia per ristagno (ISTISAN 22/32 § 5.5.2, pag. 62)',
    fonte: 'Tubazioni o componenti contenenti piombo',
    esposizione: 'Ingestione di acqua al punto d\'uso',
    circuito: 'AFS',
    misura: 'Sostituzione dei componenti in piombo e flussaggio prima dell\'uso',
    descrizioneMisura: 'Individuazione e sostituzione dei tratti in piombo, flussaggio dei punti dopo ristagno.',
    present: (d) => reportedExceedance(d, 'piombo') || (d.leadRows || []).some((r) => (r.valoreRilevatoUgL || '').trim()) || leadPipes(d) !== 'no',
    structural: (d) => (leadPipes(d) === 'accertata' ? ['tubazioni o raccordi in piombo accertati'] : []),
    measure: (d) => {
      if (reportedExceedance(d, 'piombo')) {
        return { strumentale: 'ko', documentale: 'none', evidenzaStrumentale: ['Superamento per piombo riportato nei referti allegati'], evidenzaDocumentale: [] };
      }
      const a = calculateLeadAssessment(d.leadRows || [], { referenceDate: d.general?.dataSopralluogo });
      const st: 'ok' | 'ko' | 'none' = a.esitoGlobale === 'SUPERAMENTO' ? 'ko' : a.esitoGlobale === 'CONFORME' ? 'ok' : 'none';
      return {
        strumentale: st,
        documentale: 'none',
        evidenzaStrumentale: st === 'none' ? [] : [`Campioni piombo: ${a.campioniSuperamento} superamenti su ${a.campioniValidi} validi`],
        evidenzaDocumentale: []
      };
    }
  },
  {
    id: 'auto-cessione',
    componentId: null,
    sistema: 'Rete di distribuzione interna',
    componente: 'Materiali a contatto e terminali',
    pericolo: 'Chimico: cessione di metalli e altre sostanze dai materiali',
    tipo: 'chimico',
    evento: 'Cessione di elementi chimici da materiali a contatto con l\'acqua (ISTISAN 22/32 § 5.5.2, pag. 62)',
    fonte: 'Materiali privi di conformità documentata, terminali usurati o corrosi',
    esposizione: 'Ingestione di acqua al punto d\'uso',
    circuito: 'ANY',
    misura: 'Materiali conformi e documentati, sostituzione dei terminali usurati',
    descrizioneMisura: 'Dichiarazioni di conformità dei materiali a contatto archiviate e sostituzione degli elementi usurati o corrosi.',
    present: (d) => d.structure?.remfa?.conformitaDm174 === 'NO' || sez7(d, 'D9') === 'NO',
    structural: (d) => (sez7(d, 'D9') === 'NO' ? ['segni di usura o corrosione ai terminali'] : []),
    motivoBase: 'conformità dei materiali non documentata, senza superamenti accertati',
    measure: (d) => {
      const s = sez7Strumentale(d, ['D9']);
      const c = d.structure?.remfa?.conformitaDm174;
      return {
        // L'esame visivo dei terminali non sostituisce la conformità mancante dei materiali.
        strumentale: c === 'NO' && s.state === 'ok' ? 'none' : s.state,
        documentale: c === 'SI' ? 'ok' : c === 'NO' ? 'ko' : 'none',
        evidenzaStrumentale: s.text,
        evidenzaDocumentale: c === 'SI' || c === 'NO' ? [`Conformità dei materiali a contatto: ${c}`] : []
      };
    }
  },
  {
    id: 'auto-gestione',
    componentId: null,
    sistema: 'Gestione degli impianti idrici',
    componente: 'Piano di gestione, registro e formazione',
    pericolo: 'Microbiologico, per carenza gestionale: Legionella spp. e biofilm',
    tipo: 'microbiologico',
    evento: 'Cattiva gestione e manutenzione delle reti (ISTISAN 22/32 § 5.5.2, pag. 63)',
    fonte: 'Controlli non pianificati o non registrati',
    esposizione: AEROSOL,
    circuito: 'ANY',
    misura: 'Piano di gestione applicato, registro degli interventi e formazione degli addetti',
    descrizioneMisura: 'Piano adottato e applicato, controlli registrati e personale formato.',
    present: (d) => managementGaps(d).length > 0,
    structural: () => [],
    motivoBase: 'carenza gestionale accertata senza storico di contaminazione',
    measure: (d) => ({ strumentale: 'none', documentale: 'ko', evidenzaStrumentale: [], evidenzaDocumentale: managementGaps(d) })
  }
];

// ---------- regole di punteggio ----------

export interface EventProposal {
  def: EventDef;
  proposal: IstisanAutoProposal;
  evidenzaIniziale: string;
  check: MeasureCheck;
}

export function proposeForEvent(d: VracuChecklistData, def: EventDef, now = new Date()): EventProposal {
  const regole: string[] = [];

  // Gravità G0 — Tab. 6 pag. 65
  const g0 = def.tipo === 'microbiologico' ? 5 : 4;
  regole.push(
    def.tipo === 'microbiologico'
      ? `G0 = 5: pericolo microbiologico, «evidenza di effetti sulla salute, in genere correlabile a parametri microbiologici» (${REF_TAB6}).`
      : `G0 = 4: pericolo chimico, «potenziali effetti sulla salute a lungo termine» (${REF_TAB6}).`
  );

  // Probabilità P0 — senza misure di controllo (pag. 63), descrittori Tab. 6
  const positives = def.tipo === 'microbiologico' ? legionellaPositives(d, def.circuito) : [];
  // I referti allegati non dicono all'app quale circuito è interessato: per prudenza valgono per tutta la rete idrica.
  const reported = def.tipo === 'microbiologico' && def.circuito !== 'TORRE' && reportedExceedance(d, 'legionella');
  const lead = def.id === 'auto-piombo' ? def.measure(d) : null;
  const casi = d.structure?.legionellaCasiSegnalati === 'SI' || sez7(d, 'F6') === 'NO';
  const confermata = d.structure?.legionellaConfermaEsito === 'confermato';
  const structural = def.structural(d);
  let p0: number;
  if (def.tipo === 'microbiologico' && casi) {
    p0 = 5;
    regole.push(`P0 = 5: casi di legionellosi associati alla struttura, «avvenuto ripetutamente in passato» (${REF_TAB6}).`);
  } else if (positives.length > 0 && confermata) {
    p0 = 5;
    regole.push(`P0 = 5: positività confermata (${positives.length} punti, max ${Math.max(...positives.map((p) => p.ufc))} UFC/L), «avvenuto ripetutamente, probabile che si continui a verificare» (${REF_TAB6}).`);
  } else if (positives.length > 0) {
    p0 = 4;
    regole.push(`P0 = 4: Legionella rilevata in ${positives.length} punti (max ${Math.max(...positives.map((p) => p.ufc))} UFC/L), «avvenuto in passato, plausibile che si ripetano le condizioni» (${REF_TAB6}).`);
  } else if (reported) {
    p0 = confermata ? 5 : 4;
    regole.push(`P0 = ${p0}: superamento per Legionella riportato nei referti allegati${confermata ? ' e confermato, «avvenuto ripetutamente, probabile che si continui a verificare»' : ', «avvenuto in passato, plausibile che si ripetano le condizioni»'} (${REF_TAB6}).`);
  } else if (lead?.strumentale === 'ko') {
    p0 = 4;
    regole.push(`P0 = 4: superamento del valore di piombo rilevato, «avvenuto in passato» (${REF_TAB6}).`);
  } else if (structural.length > 0) {
    p0 = 4;
    regole.push(`P0 = 4: fattore strutturale presente (${structural.join('; ')}), «plausibile che si ripetano le condizioni» (${REF_TAB6}).`);
  } else {
    p0 = 3;
    regole.push(`P0 = 3: ${def.motivoBase ?? 'componente presente senza storico di contaminazione né fattori strutturali rilevati'}, «plausibile, soprattutto in certe circostanze»; valori inferiori solo per scelta motivata del tecnico (${REF_TAB6}; massima precauzione, pag. 66).`);
  }
  regole.push('P0 valutata senza considerare le misure di controllo esistenti (ISTISAN 22/32 § 5.6.1, pag. 63).');

  // Efficacia della misura — pag. 66-67
  const check = def.measure(d);
  let giudizio: ControlMeasureEffectiveness;
  if (check.strumentale === 'none' && check.documentale === 'none') {
    giudizio = 'INEFFICACE';
    regole.push('Misura: INEFFICACE perché priva di evidenze documentali o strumentali; «fintanto che dati specifici non ne attestino la validità» (ISTISAN 22/32 pag. 67).');
  } else if (check.strumentale === 'none' && check.documentale === 'ko') {
    giudizio = 'INEFFICACE';
    regole.push('Misura: INEFFICACE perché la verifica documentale è negativa e mancano riscontri strumentali; «fintanto che dati specifici non ne attestino la validità» (ISTISAN 22/32 pag. 67).');
  } else if (check.strumentale === 'ko') {
    giudizio = 'INEFFICACE';
    regole.push('Misura: INEFFICACE per riscontri strumentali fuori soglia (validazione in situ, ISTISAN 22/32 pag. 67).');
  } else if (positives.length > 0 || reported) {
    giudizio = 'PARZIALMENTE_EFFICACE';
    regole.push('Misura: al più PARZIALMENTE EFFICACE perché Legionella è rilevata sul circuito (ISTISAN 22/32 pag. 66-67).');
  } else if (check.strumentale === 'ok' && check.documentale === 'ok') {
    giudizio = 'EFFICACE';
    regole.push('Misura: EFFICACE, riscontri strumentali e documentali conformi senza positività (ISTISAN 22/32 pag. 66-67).');
  } else {
    giudizio = 'PARZIALMENTE_EFFICACE';
    regole.push('Misura: PARZIALMENTE EFFICACE, evidenze incomplete o documentazione carente (ISTISAN 22/32 pag. 66-67).');
  }

  // Rivalutazione — pag. 67, Tab. 8 pag. 72
  const pRiv = giudizio === 'EFFICACE' ? Math.max(2, p0 - 2) : giudizio === 'PARZIALMENTE_EFFICACE' ? Math.max(1, p0 - 1) : p0;
  regole.push(
    giudizio === 'EFFICACE'
      ? `P rivalutata = ${pRiv} (P0 − 2, minimo 2) per misura efficace (criterio del valutatore, ISTISAN 22/32 pag. 67).`
      : giudizio === 'PARZIALMENTE_EFFICACE'
      ? `P rivalutata = ${pRiv} (P0 − 1) per misura parzialmente efficace (criterio del valutatore; cfr. Tab. 8, pag. 72).`
      : `P rivalutata = ${pRiv} (= P0): nessuna riduzione con misura inefficace o non verificata (ISTISAN 22/32 pag. 67).`
  );
  regole.push(`G rivalutata e G attesa = G0 = ${g0}: le misure di controllo agiscono sulla probabilità, non sulla gravità (Tab. 8, pag. 72).`);

  const evid: string[] = [];
  if (positives.length) evid.push(`Legionella rilevata: ${positives.slice(0, 4).map((p) => `${p.punto} ${p.ufc} UFC/L`).join('; ')}`);
  if (reported) evid.push('Superamento per Legionella riportato nei referti allegati');
  if (structural.length) evid.push(`Fattori strutturali: ${structural.join('; ')}`);
  if (casi && def.tipo === 'microbiologico') evid.push('Casi di legionellosi associati alla struttura');
  if (def.componentId) {
    try {
      const ctx = buildComponentStatoDiFattoContext(d, def.componentId);
      if (ctx.sez7NoItems.length) evid.push(`Rilievi Sez. 7 non conformi: ${ctx.sez7NoItems.map((i) => i.cod).join(', ')}`);
      if (ctx.frNoItems.length) evid.push(`Fattori di rischio NO: ${ctx.frNoItems.map((i) => i.code).join(', ')}`);
    } catch {
      /* componente non mappato */
    }
  }
  evid.push(...check.evidenzaStrumentale);
  if (check.documentale === 'ko') evid.push(...check.evidenzaDocumentale);

  return {
    def,
    check,
    evidenzaIniziale: evid.join(' · ') || `Sopralluogo del ${d.general?.dataSopralluogo || '—'}: componente presente`,
    proposal: {
      generataIl: now.toISOString(),
      p0,
      g0,
      giudizioEfficaciaMisura: giudizio,
      pRiv,
      gRiv: g0,
      gAtt: g0,
      regole
    }
  };
}

function hasValidConfirmation(n: ThreeStageRiskNode): boolean {
  return recalculateThreeStageNode(n).statoConfermaProposta === 'CONFERMATA';
}

const ruleTexts = (regole: string[]) => ({
  motivazioneIniziale: regole.slice(0, 3).join(' '),
  motivazioneGiudizioMisura: regole.find((r) => r.startsWith('Misura:')) || '',
  motivazioneRivalutazione: regole.filter((r) => r.startsWith('P rivalutata') || r.startsWith('G rivalutata')).join(' ')
});

/** Tutti i testi che la proposta scrive nell'evento. */
function generatedTexts(d: VracuChecklistData, def: EventDef, pr: EventProposal) {
  const texts = {
    sistemaInteressato: def.sistema,
    componente: def.componente,
    pericolo: def.pericolo,
    eventoPericoloso: def.evento,
    descrizionePericolo: def.evento,
    fontePericolo: def.fonte,
    modalitaEsposizione: def.esposizione,
    evidenzaIniziale: pr.evidenzaIniziale,
    misuraControllo: def.misura,
    descrizioneMisura: def.descrizioneMisura,
    evidenzaDocumentaleMisura: pr.check.evidenzaDocumentale.join('; '),
    evidenzaStrumentaleMisura: pr.check.evidenzaStrumentale.join('; '),
    ultimaVerificaMisura: pr.check.strumentale !== 'none' || pr.check.documentale !== 'none' ? d.general?.dataSopralluogo || '' : '',
    evidenzeRivalutazione: [...pr.check.evidenzaStrumentale, ...pr.check.evidenzaDocumentale].join('; '),
    ...ruleTexts(pr.proposal.regole)
  };
  // I codici interni delle risposte non entrano nella relazione
  for (const k of Object.keys(texts) as (keyof typeof texts)[]) texts[k] = texts[k].replace(/: SI\b/g, ': Sì').replace(/: NO\b/g, ': No');
  return texts;
}

/** Eventi generati per un componente che oggi risulta assente. */
export function eventsWithoutComponent(d: VracuChecklistData): ThreeStageRiskNode[] {
  return (d.threeStageRiskNodes || []).filter((n) => {
    const def = !n.isExample && ISTISAN_EVENT_CATALOG.find((x) => x.id === n.sorgenteAutomatica);
    return !!def && !def.present(d);
  });
}

/**
 * Applica le proposte ai nodi del sopralluogo.
 * - Crea un evento per ciascun componente presente che non lo ha ancora.
 * - Su eventi già proposti e NON confermati aggiorna punteggi e giudizio.
 * - Su eventi confermati aggiorna solo la proposta: se cambia, la differenza va motivata.
 * - I testi generati e mai toccati seguono i dati finché l'evento non è confermato.
 * - I testi già scritti dal tecnico non vengono sovrascritti; gli eventi manuali non vengono toccati.
 */
export function applyIstisanAutoProposals(
  d: VracuChecklistData,
  now = new Date()
): { nodes: ThreeStageRiskNode[]; created: number; updated: number } {
  const nodes = (d.threeStageRiskNodes || []).filter((n) => !n.isExample).map((n) => ({ ...n }));
  let created = 0;
  let updated = 0;

  for (const def of ISTISAN_EVENT_CATALOG) {
    if (!def.present(d)) continue;
    const pr = proposeForEvent(d, def, now);
    let idx = nodes.findIndex((n) => n.sorgenteAutomatica === def.id);
    if (idx < 0) {
      nodes.push({ ...createEmptyThreeStageNode(def.id), sorgenteAutomatica: def.id });
      idx = nodes.length - 1;
      created++;
    } else {
      updated++;
    }
    const n = nodes[idx];
    const confirmed = n.propostaAutomatica ? hasValidConfirmation(n) : false;
    const p = pr.proposal;
    const texts = generatedTexts(d, def, pr);
    const before: Record<string, string> = n.propostaAutomatica?.testi ?? (n.propostaAutomatica ? ruleTexts(n.propostaAutomatica.regole) : {});
    const fill = (key: keyof typeof texts): string => {
      const cur = n[key] || '';
      return !cur.trim() || (!confirmed && cur === before[key]) ? texts[key] : cur;
    };
    const next: ThreeStageRiskNode = {
      ...n,
      sistemaInteressato: fill('sistemaInteressato'),
      componente: fill('componente'),
      nomeNodo: (n.nomeNodo || '').trim() && n.nomeNodo !== 'Evento pericoloso' ? n.nomeNodo : def.componente,
      pericolo: fill('pericolo'),
      eventoPericoloso: fill('eventoPericoloso'),
      descrizionePericolo: fill('descrizionePericolo'),
      fontePericolo: fill('fontePericolo'),
      modalitaEsposizione: fill('modalitaEsposizione'),
      evidenzaIniziale: fill('evidenzaIniziale'),
      motivazioneIniziale: fill('motivazioneIniziale'),
      misuraControllo: fill('misuraControllo'),
      descrizioneMisura: fill('descrizioneMisura'),
      evidenzaDocumentaleMisura: fill('evidenzaDocumentaleMisura'),
      evidenzaStrumentaleMisura: fill('evidenzaStrumentaleMisura'),
      ultimaVerificaMisura: fill('ultimaVerificaMisura'),
      motivazioneGiudizioMisura: fill('motivazioneGiudizioMisura'),
      motivazioneRivalutazione: fill('motivazioneRivalutazione'),
      evidenzeRivalutazione: fill('evidenzeRivalutazione'),
      propostaAutomatica: { ...p, testi: texts }
    };
    if (!confirmed) {
      next.probabilitaIniziale = p.p0;
      next.gravitaIniziale = p.g0;
      next.giudizioEfficaciaMisura = p.giudizioEfficaciaMisura;
      next.probabilitaRivalutata = p.pRiv;
      next.gravitaRivalutata = p.gRiv;
      if (next.gravitaPostIntervento === undefined || next.gravitaPostIntervento === null) next.gravitaPostIntervento = p.gAtt;
    }
    nodes[idx] = recalculateThreeStageNode(next);
  }
  return { nodes, created, updated };
}

/** Conferma del tecnico sui valori attuali dell'evento. */
export function confirmIstisanNode(n: ThreeStageRiskNode, tecnico: string, motivazioneScostamento?: string, now = new Date()): ThreeStageRiskNode {
  return recalculateThreeStageNode({
    ...n,
    confermaTecnico: {
      p0: n.probabilitaIniziale ?? null,
      g0: n.gravitaIniziale ?? null,
      giudizioEfficaciaMisura: n.giudizioEfficaciaMisura || 'NON_VERIFICATA',
      pRiv: n.probabilitaRivalutata ?? null,
      gRiv: n.gravitaRivalutata ?? null,
      confermataIl: now.toISOString(),
      confermataDa: tecnico,
      motivazioneScostamento: motivazioneScostamento ?? n.confermaTecnico?.motivazioneScostamento ?? ''
    }
  });
}

import { reportedExceedance } from './vracu.lab-reports';
import { hasCurrentSamples } from './vracu.sampling-history';
import { calculateLeadAssessment, evaluateSampleConformity, getDefaultLegionellaLimit } from './vracu.analytical';
import { measuredAnswers } from './vracu.answer-rules';
import { CORRECTIVE_ACTIONS_CATALOG, DEFAULT_ALERT_THRESHOLDS, VRACU_SCHEMA } from './vracu.constants';
import { evaluateTmvMaintenance, normalizeLeadPipeState, normalizePriorityClass, sanitizeAlertThresholds } from './vracu.logic';
import { formatMeasure } from './vracu.measure';
import { alertLimit, outOfAlert, storageUnmeasured, temperatureReadings } from './vracu.readings';
import type {
  ActionOrigin, AlertThresholdsPreferences, CorrectiveActionCatalogItem, SelectedCorrectiveAction, VracuChecklistData
} from './vracu.types';

/**
 * Proposte di azione correttiva e loro legame con i rilievi.
 *
 * Ogni proposta porta i rilievi che la giustificano (domanda, misura, campione) con impianto e punto.
 * L'app propone; l'azione diventa prescrizione solo quando il tecnico la conferma. Alla conferma i rilievi
 * d'origine restano scritti nell'azione: se poi cambiano, l'azione non si modifica da sola, va riesaminata.
 */
type Proposals = Map<string, ActionOrigin[]>;

const PLANT_OF: [RegExp, string][] = [
  [/^FR\.AF/, 'Acqua fredda sanitaria'], [/^FR\.AC/, 'Acqua calda sanitaria'],
  [/^FR\.TC/, 'Torri evaporative'], [/^FR\.IA/, 'Impianti aeraulici'], [/^FR\.RO/, 'Riuniti odontoiatrici'],
  [/^FR\.PI/, 'Piscine'], [/^FR\.VI/, 'Vasche idromassaggio'], [/^FR\.IR/, 'Irrigazione'], [/^FR\.FO/, 'Fontane'],
  [/^A/, 'Acqua fredda sanitaria'], [/^B/, 'Acqua calda sanitaria'], [/^C/, 'Trattamenti'], [/^D/, 'Terminali'],
  [/^E(7|8)$/, 'Torri evaporative'], [/^E/, 'Impianti aeraulici'], [/^F/, 'Gestione']
];
const plantOf = (code: string) => PLANT_OF.find(([r]) => r.test(code))?.[1] || '';
const cut = (s: string) => (s.length > 160 ? s.slice(0, 157).trimEnd() + '…' : s);
const question = (code: string) => code.startsWith('FR.')
  ? VRACU_SCHEMA.section5.flatMap((p) => p.factors).find((f) => f.code === code)?.label || ''
  : VRACU_SCHEMA.section7.find((i) => i.cod === code)?.domanda || '';

export function actionProposals(d: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): Proposals {
  const t = sanitizeAlertThresholds(thresholds);
  const out: Proposals = new Map();
  const add = (id: string, ...origins: (ActionOrigin | null | false)[]) => {
    for (const o of origins) {
      if (!o) continue;
      const list = out.get(id) || [];
      if (!list.some((x) => x.key === o.key)) list.push(o);
      out.set(id, list);
    }
  };
  /** Rilievo da una risposta «No» di Sez. 5 o 7. */
  const no = (code: string): ActionOrigin | null => {
    const fr = code.startsWith('FR.');
    const answer = fr ? d.frAnswers?.[code] : d.sez7Answers?.[code];
    if (answer?.risposta !== 'NO') return null;
    const note = (fr ? d.frAnswers[code].note : d.sez7Answers[code].rilievoStatoDiFatto)?.trim();
    return { key: `${fr ? 'fr' : 's7'}:${code}`, impianto: plantOf(code), label: cut(`${code} = No · ${note || question(code)}`) };
  };
  const from = (id: string, ...codes: string[]) => add(id, ...codes.map(no));
  const fact = (key: string, impianto: string, label: string): ActionOrigin => ({ key, impianto, label: cut(label) });
  const s = d.structure, hot = d.hotWater;
  const gone = (v: string | undefined) => v === 'NO' || v === 'NA';
  const hasStorage = !gone(hot?.bollitoriAccumuloPresenti);
  const hasLoop = !d.ricircoloNonPresente && !gone(hot?.reteRicircoloPresente);

  // Temperature fuori soglia, ciascuna con il criterio del proprio tipo di punto
  for (const r of temperatureReadings(d)) {
    if (outOfAlert(r, t) !== true) continue;
    const cold = r.circuit === 'AFS';
    const label = `${r.name}: ${r.circuit} ${formatMeasure(r.measure)} °C, soglia ${cold ? '≤' : '≥'} ${alertLimit(r, t)} °C (Sez. ${r.table})`;
    add(cold ? 'AC-AFS-03' : r.kind === 'ricircolo' ? 'AC-ACS-04' : 'AC-ACS-03',
      fact(`${r.table}:${r.id}:${r.circuit}`, cold ? 'Acqua fredda sanitaria' : 'Acqua calda sanitaria', label));
  }

  // Tratti di 8.5: senza la linea non si sa a quale rete appartengono, quindi non generano proposte
  for (const r of d.ramiMortiRows || []) {
    if (r.condizione !== 'ramo_morto' || !r.ubicazione?.trim() || !r.linea) continue;
    add(r.linea === 'AFS' ? 'AC-AFS-02' : 'AC-ACS-02',
      fact(`8.5:${r.id}`, r.linea === 'AFS' ? 'Acqua fredda sanitaria' : 'Acqua calda sanitaria', `Ramo morto ${r.linea}: ${r.ubicazione.trim()} (Sez. 8.5)`));
  }

  from('AC-AFS-01', 'FR.AF.1', 'A9', 'A10');
  from('AC-AFS-02', 'FR.AF.2');
  from('AC-AFS-03', 'FR.AF.4', 'FR.AF.5', 'FR.AF.6');
  from('AC-AFS-04', 'A11');
  if (hasStorage) from('AC-ACS-01', 'FR.AC.1', 'FR.AC.2', 'B12');
  from('AC-ACS-02', 'FR.AC.3', 'B11');
  // Senza punto di misura e senza alcuna lettura, il «No» sullo stoccaggio dice che la temperatura non è nota, non che è bassa:
  // prima si rende misurabile il fondo dell'accumulo, poi si decide se regolare.
  const unmeasured = storageUnmeasured(d);
  from('AC-ACS-03', 'FR.AC.6', 'B6', ...(hasStorage && !unmeasured ? ['FR.AC.7', 'B5'] : []));
  if (hasStorage) {
    from('AC-ACS-05', 'B4', 'B2', ...(unmeasured ? ['FR.AC.7', 'B5'] : []));
    from('AC-ACS-06', 'B14');
  }
  if (hasLoop) {
    from('AC-ACS-04', 'B7', 'B8');
    if (hot?.ricircoloInFunzione === 'NO') add('AC-ACS-04', fact('3.2:ricircolo', 'Acqua calda sanitaria', 'Ricircolo presente ma non in funzione (Sez. 3.2)'));
    for (const r of d.ricircoloRows || []) {
      if (r.esito === 'CRITICO_LT_50' && !r.tempRitorno?.trim()) add('AC-ACS-04', fact(`8.6:${r.id}:ACS`, 'Acqua calda sanitaria', `${r.colonnaMontante?.trim() || 'Colonna ricircolo'}: esito critico indicato dal tecnico (Sez. 8.6)`));
    }
  }

  // L'usura dei terminali si risolve sui terminali: la sostituzione delle condutture (AC-SPEC-01) è un altro intervento.
  from('AC-TERM-01', 'D1', 'D2', 'D3', 'D9');
  from('AC-TERM-02', 'FR.AF.3', 'FR.AC.4', 'D6');
  from('AC-DIS-01', 'C1', 'C2', 'C4');
  from('AC-DIS-02', 'C7', 'C9');
  if (d.disinfectionKinetics?.condizioneInefficaciaRilevata) {
    add('AC-DIS-02', fact('8-bis:cinetica', 'Trattamenti', 'Cinetica di disinfezione non efficace con i valori inseriti (Sez. 8-bis)'));
  }

  // Esiti analitici: le bonifiche nascono solo da un risultato, mai dal livello di rischio di un altro pericolo
  const limit = getDefaultLegionellaLimit(s?.tabellaRiferimento || 'TABELLA_6', s?.repartiCriticiPartoAcqua, t, s?.legionellaMetodoLoDUfcL);
  const critical = s?.utenzaFragile === 'SI' || s?.repartiCriticiPartoAcqua === 'SI' || normalizePriorityClass(s?.classePriorita) === 'CLASSE_A';
  for (const r of d.legionellaRows || []) {
    const result = evaluateSampleConformity(r.valoreRilevato || '', r.limiteRiferimento || limit, false, t, { lod: r.metodoLoDUfcL ?? s?.legionellaMetodoLoDUfcL ?? null });
    if (result !== 'superamento') continue;
    const o = fact(`8.8:${r.id}`, r.circuito || 'Rete idrica', `Legionella ${(r.valoreRilevato || '').trim()} UFC/L: ${r.puntoPrelievo?.trim() || 'punto non identificato'} (Sez. 8.8)`);
    add('AC-DIS-03', o);
    add('AC-GEST-03', o);
    if (critical) add('AC-TERM-03', o);
  }

  if (reportedExceedance(d, 'legionella')) {
    const o = fact('8.8:referti', 'Rete idrica', 'Superamento per Legionella riportato nei referti allegati (Sez. 8.8)');
    add('AC-DIS-03', o);
    add('AC-GEST-03', o);
    if (critical) add('AC-TERM-03', o);
  }

  // Materiali e piombo
  for (const [key, plant, value] of [['3.1:piombo', 'Acqua fredda sanitaria', d.coldWater?.presenzaTubazioniPiombo], ['3.2:piombo', 'Acqua calda sanitaria', hot?.presenzaTubazioniPiombo]] as const) {
    if (normalizeLeadPipeState(value) === 'accertata') add('AC-SPEC-01', fact(key, plant, 'Tubazioni o raccordi in piombo accertati (Sez. 3)'));
  }
  for (const r of d.leadRows || []) {
    if (calculateLeadAssessment([r], { referenceDate: r.dataPrelievo || d.general?.dataSopralluogo }).campioniSuperamento > 0) {
      const o = fact(`8.8pb:${r.id}`, 'Acqua destinata al consumo', `Piombo ${(r.valoreRilevatoUgL || '').trim()} µg/L: ${r.puntoPrelievo?.trim() || 'punto non identificato'}`);
      add('AC-SPEC-01', o);
      add('AC-GEST-03', o);
    }
  }
  if (reportedExceedance(d, 'piombo')) {
    const o = fact('8.8pb:referti', 'Acqua destinata al consumo', 'Superamento per piombo riportato nei referti allegati (Sez. 8.8)');
    add('AC-SPEC-01', o);
    add('AC-GEST-03', o);
  }
  if (d.coldWater?.materialeCondutture?.acciaioZincato || hot?.materialeCondutture?.acciaioZincato) from('AC-SPEC-01', 'D9');

  // Un'azione per impianto: torri, UTA e altri impianti hanno gestori, tempi e verifiche diversi
  if (!gone(d.coolingTowers?.presente)) from('AC-SPEC-04', 'FR.TC.1', 'FR.TC.2', 'FR.TC.3', 'E7', 'E8');
  if (!gone(d.aeraulic?.presente)) from('AC-SPEC-05', 'FR.IA.1', 'FR.IA.2');
  const other = d.otherPlantsPresence;
  for (const [id, code, presence] of [
    ['AC-SPEC-06', 'FR.RO', other?.riuniti], ['AC-SPEC-07', 'FR.PI', other?.piscine], ['AC-SPEC-08', 'FR.VI', other?.vasche],
    ['AC-SPEC-09', 'FR.IR', other?.irrigazione], ['AC-SPEC-10', 'FR.FO', other?.fontane]
  ] as const) if (presence !== 'assente' && presence !== 'na') from(id, code);

  // Gestione: l'assenza di un nominativo è un dato mancante, non la prova di una nomina mancata
  const cls = normalizePriorityClass(s?.classePriorita);
  if (['CLASSE_A', 'CLASSE_B', 'CLASSE_C', 'CLASSE_D'].includes(cls) && !d.general?.gidi?.denominazioneReferente?.trim()) {
    add('AC-GEST-04', fact('1:gidi', 'Gestione', 'Nominativo del GIDI non registrato in Sez. 1: verificare se è stato individuato'));
  }
  if (s?.pianoGestione === 'NO') add('AC-GEST-05', fact('2:piano', 'Gestione', 'Piano di gestione dichiarato assente (Sez. 2)'));
  from('AC-GEST-05', 'F1');
  if (s?.registroIgiene === 'NO') add('AC-GEST-02', fact('2:registro', 'Gestione', 'Registro d’igiene e manutenzione dichiarato assente (Sez. 2)'));
  if (s?.remfa?.archiviazione5Anni === 'NO') add('AC-GEST-02', fact('2:archivio', 'Gestione', 'Dichiarazioni di conformità non archiviate (Sez. 2)'));
  if (s?.remfa?.conformitaDm174 === 'NO') add('AC-GEST-02', fact('2:materiali', 'Gestione', 'Conformità dei materiali a contatto non documentata (Sez. 2)'));
  from('AC-GEST-02', 'F2');
  if (s?.campionamentiEffettuati === 'NO' && !hasCurrentSamples(d)) add('AC-GEST-03', fact('2:campionamenti', 'Gestione', 'Nessun campionamento precedente (Sez. 2)'));
  from('AC-GEST-06', 'F5');

  // Miscelatori
  const tmv = evaluateTmvMaintenance(d, t);
  if (tmv.recommendedActionIds.length) {
    const audit = d.tmvAudit!;
    const items = (codes: string[]) => codes.filter((c) => audit.checklist?.[c]?.risposta === 'NO')
      .map((c) => fact(`tmv:${c}`, 'Terminali', `${c} = No · ${audit.checklist[c].note?.trim() || VRACU_SCHEMA.tmvChecklist.find((x) => x.id === c)?.title || ''}`));
    const devices = tmv.deviceEvaluations.filter((x) => x.anomalie.length)
      .map((x) => fact(`tmv:${x.id}`, 'Terminali', `${x.ubicazione}: ${x.anomalie.join('; ')}`));
    for (const id of tmv.recommendedActionIds) add(id, ...items(id === 'AC-TERM-TMV-01' ? ['TMV-6', 'TMV-7'] : ['TMV-2', 'TMV-4', 'TMV-5', 'TMV-8']), ...devices);
  }
  // Una risposta «No» ricavata da una misura già elencata non è un secondo rilievo: si rinvia alla misura
  const derived = new Set(measuredAnswers(d).filter((x) => x.esito === 'NO').map((x) => `${x.target === 'fr' ? 'fr' : 's7'}:${x.code}|${x.note}`));
  const note = (key: string) => (key.startsWith('fr:') ? d.frAnswers?.[key.slice(3)]?.note : d.sez7Answers?.[key.slice(3)]?.rilievoStatoDiFatto)?.trim();
  for (const [id, list] of out) {
    if (!list.some((o) => o.key.startsWith('8.'))) continue;
    out.set(id, list.map((o) => derived.has(`${o.key}|${note(o.key)}`) ? { ...o, label: `${o.key.slice(3)} = No, dalle misure di Sez. 8` } : o));
  }
  return out;
}

/** Azioni del catalogo giustificate dai rilievi attuali. */
export function getRecommendedCorrectiveActionIds(data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): string[] {
  return [...actionProposals(data, thresholds).keys()];
}

const idOf = (a: SelectedCorrectiveAction) => a.catalogId || a.id;

/** Un'azione già in piano copre la proposta anche quando viene da una voce unica delle versioni precedenti. */
export function isActionCovered(selected: readonly SelectedCorrectiveAction[], item: CorrectiveActionCatalogItem): boolean {
  return selected.some((a) => idOf(a) === item.id || a.id === item.id || idOf(a) === item.sostituisce);
}

const signature = (origins: readonly ActionOrigin[]) => origins.map((o) => o.key).sort();

/** Una proposta respinta resta tale finché non compare un rilievo che al momento del rifiuto non c'era. */
export function isActionRejected(data: VracuChecklistData, id: string, origins: readonly ActionOrigin[]): boolean {
  const known = data.azioniRespinte?.[id];
  return !!known && signature(origins).every((k) => known.includes(k));
}

/** Proposte ancora da decidere: né in piano né respinte. */
export function openActionProposals(data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): { item: CorrectiveActionCatalogItem; origini: ActionOrigin[] }[] {
  const proposals = actionProposals(data, thresholds);
  const selected = data.selectedCorrectiveActions || [];
  return CORRECTIVE_ACTIONS_CATALOG.flatMap((item) => {
    const origini = proposals.get(item.id);
    return origini && !isActionCovered(selected, item) && !isActionRejected(data, item.id, origini) ? [{ item, origini }] : [];
  });
}

const VERIFICATION_PLAN = 'Piano di verifica igienico-sanitaria degli impianti idrici interni';
const SELF_CONTROL_PLAN = 'Piano di autocontrollo degli impianti idrici interni';

/** Documento chiesto dall'Allegato VIII del D.Lgs. 18/2023 (testo del D.Lgs. 102/2025) per la classe indicata. */
export function requiredPlan(data: VracuChecklistData): { plan: string; description: string } | null {
  const s = data.structure;
  const minimum = 'con il controllo almeno di piombo, Legionella spp. e Legionella pneumophila';
  switch (s?.penitenziarioDerogaClasseD ? 'CLASSE_D' : normalizePriorityClass(s?.classePriorita)) {
    case 'CLASSE_A':
      return { plan: 'Piano di Sicurezza dell’Acqua (PSA) del sistema idrico interno',
        description: 'Redazione, approvazione e applicazione del Piano di Sicurezza dell’Acqua del sistema idrico di distribuzione interno, previsto dall’Allegato VIII del D.Lgs. 18/2023 per la Classe A, con particolare attenzione a piombo e Legionella.' };
    case 'CLASSE_B':
    case 'CLASSE_C':
      return { plan: SELF_CONTROL_PLAN,
        description: `Redazione, approvazione e applicazione del piano di autocontrollo degli impianti idrici interni, previsto dall’Allegato VIII del D.Lgs. 18/2023 per le Classi B e C, ${minimum}.` };
    case 'CLASSE_D':
      return { plan: VERIFICATION_PLAN,
        description: `Redazione e applicazione del piano di verifica igienico-sanitaria degli impianti idrici interni, minimo previsto dall’Allegato VIII del D.Lgs. 18/2023 per la Classe D, ${minimum}. Il piano di autocontrollo è raccomandato. L’eventuale adozione di un Piano di Sicurezza dell’Acqua si valuta in base agli esiti della verifica (Rapporti ISTISAN 22/32).` };
    default:
      return null;
  }
}

/** Azione «nomina GIDI e PSA» delle versioni precedenti, prescritta a una struttura che non è in Classe A. */
export function legacyPsaAction(data: VracuChecklistData): { action: SelectedCorrectiveAction; index: number; required: string } | null {
  const index = (data.selectedCorrectiveActions || []).findIndex((a) => !a.isCustom && idOf(a) === 'AC-GEST-01');
  const required = requiredPlan(data);
  const cls = normalizePriorityClass(data.structure?.classePriorita);
  if (index < 0 || cls === 'CLASSE_A') return null;
  if (!required && cls !== 'NON_PRIORITARIO') return null;
  return { action: data.selectedCorrectiveActions![index], index, required: required?.plan || 'nessun piano obbligatorio ai sensi dell’Allegato VIII' };
}

/**
 * Testi di catalogo che danno per accertato un difetto visibile: si scrive il difetto solo se il sopralluogo l'ha trovato.
 * `difetto` sono le domande a vista che lo accertano; il primo testo vale con almeno un «No», il secondo se tutte sono «Sì»,
 * il terzo se nessuna è stata verificata del tutto.
 */
const DEFECT_TEXTS: Record<string, { difetto: string[]; presente: string; assente: string; aperto: string }> = {
  'AC-TERM-01': {
    difetto: ['D1', 'D2', 'D9'],
    presente: 'Sostituzione dei terminali incrostati, usurati o corrosi e avvio di un programma registrato di pulizia e decalcificazione trimestrale di rompigetto, flessibili e soffioni doccia.',
    assente: 'Programma registrato di pulizia e decalcificazione trimestrale di rompigetto, flessibili e soffioni doccia, con sostituzione semestrale di rompigetto e guarnizioni. Al sopralluogo i terminali risultano puliti e privi di usura: l’azione riguarda la periodicità e la registrazione degli interventi.',
    aperto: 'Programma registrato di pulizia e decalcificazione trimestrale di rompigetto, flessibili e soffioni doccia, con sostituzione semestrale di rompigetto e guarnizioni e dei soli elementi che all’ispezione risultano incrostati o usurati.'
  },
  'AC-AFS-01': {
    difetto: ['A9'],
    presente: 'Ripristino di coperture e sfiati se non integri, svuotamento completo, rimozione dei depositi, pulizia meccanica delle pareti e disinfezione, con verbale di intervento (almeno annuale).',
    assente: 'Svuotamento, pulizia e disinfezione almeno annuali dei serbatoi, con verbale di intervento. Al sopralluogo non risultano depositi visibili: l’azione riguarda la periodicità e la registrazione degli interventi.',
    aperto: 'Ispezione interna, svuotamento, pulizia e disinfezione almeno annuali dei serbatoi, con verbale di intervento.'
  },
  // Linee guida 2015 § 5.2: il secondo rubinetto (almeno a 1/3 dell'altezza) serve solo se quello di base non è adatto alla misura.
  'AC-ACS-05': {
    difetto: ['B2'],
    presente: 'Ripristino della valvola di fondo dell’accumulo oppure installazione alla base di un rubinetto accessibile, idoneo allo spurgo, al prelievo e alla misura. Se il punto alla base non è adatto alla misura, installazione di un secondo rubinetto ad almeno un terzo dell’altezza del serbatoio o di un termometro in pozzetto nella parte bassa. Misura e registrazione della temperatura a regime.',
    assente: 'Misura della temperatura a regime sull’acqua prelevata dalla valvola di fondo esistente, dopo lo scarto del sedimento, e registrazione del valore. Se la valvola non è adatta alla misura, installazione di un rubinetto di prelievo ad almeno un terzo dell’altezza del serbatoio o di un termometro in pozzetto nella parte bassa.',
    aperto: 'Verifica della valvola di fondo dell’accumulo. Se accessibile e manovrabile, misura della temperatura a regime sull’acqua prelevata, dopo lo scarto del sedimento. In caso contrario, installazione alla base di un rubinetto idoneo allo spurgo, al prelievo e alla misura.'
  },
  'AC-DIS-01': {
    difetto: ['C1'],
    presente: 'Pulizia o sostituzione degli elementi filtranti con sedimenti, verifica della perdita di carico ΔP, pulizia del catino del sale e disinfezione delle resine dell’addolcitore, se presente.',
    assente: 'Programma registrato di pulizia o sostituzione degli elementi filtranti, verifica della perdita di carico ΔP, pulizia del catino del sale e disinfezione delle resine dell’addolcitore, se presente. Al sopralluogo i filtri risultano privi di sedimenti visibili.',
    aperto: 'Ispezione dei filtri e programma registrato di pulizia o sostituzione degli elementi filtranti, verifica della perdita di carico ΔP, pulizia del catino del sale e disinfezione delle resine dell’addolcitore, se presente.'
  }
};

function defectText(data: VracuChecklistData, id: string): string | undefined {
  const texts = DEFECT_TEXTS[id];
  if (!texts) return undefined;
  const answers = texts.difetto.map((c) => data.sez7Answers?.[c]?.risposta);
  if (answers.includes('NO')) return texts.presente;
  return answers.includes('SI') && answers.every((a) => a === 'SI' || a === 'NA') ? texts.assente : texts.aperto;
}

/**
 * Azioni in piano con un testo generato che gli esiti attuali smentiscono («sostituzione dei terminali incrostati» con
 * terminali puliti). Un testo scritto o ritoccato dal tecnico non si giudica.
 */
export function deniedActionTexts(data: VracuChecklistData): { action: SelectedCorrectiveAction; index: number; proposed: string }[] {
  return (data.selectedCorrectiveActions || []).flatMap((action, index) => {
    const id = idOf(action), texts = DEFECT_TEXTS[id], proposed = defectText(data, id);
    const current = action.description?.trim();
    if (action.isCustom || !texts || !proposed || !current || current === proposed) return [];
    const catalog = CORRECTIVE_ACTIONS_CATALOG.find((x) => x.id === id)?.description;
    // Il testo di catalogo dichiara il difetto: resta valido quando il difetto c'è.
    const same = current === catalog ? proposed === texts.presente : ![texts.presente, texts.assente, texts.aperto].includes(current);
    return same ? [] : [{ action, index, proposed }];
  });
}

/** Testo dell'azione sul piano, adeguato alla classe della struttura. */
export function planActionTexts(data: VracuChecklistData): Partial<Pick<SelectedCorrectiveAction, 'title' | 'description'>> {
  const required = requiredPlan(data);
  return required ? { title: `Adozione o aggiornamento · ${required.plan}`, description: required.description } : {};
}

export function createSelectedActionFromCatalog(
  item: CorrectiveActionCatalogItem, data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SelectedCorrectiveAction {
  const origini = actionProposals(data, thresholds).get(item.id);
  return {
    id: item.id,
    catalogId: item.id,
    category: item.category,
    title: item.title,
    description: item.description,
    priorita: item.defaultPriorita,
    responsabile: data.general?.gidi?.denominazioneReferente?.trim() || data.general?.referente?.trim() || 'GIDI / Gestore struttura',
    scadenza: item.defaultScadenza,
    evidenzaChiusura: item.defaultEvidenza,
    verificaEfficacia: item.defaultVerifica,
    isCustom: false,
    ...(item.id === 'AC-GEST-05' ? planActionTexts(data) : {}),
    ...(defectText(data, item.id) ? { description: defectText(data, item.id)! } : {}),
    ...(origini?.length ? { origini } : { senzaRilievi: true })
  };
}

export function toggleCorrectiveActionInList(
  current: SelectedCorrectiveAction[], catalogItem: CorrectiveActionCatalogItem, data: VracuChecklistData,
  thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS
): SelectedCorrectiveAction[] {
  const exists = current.some((a) => a.catalogId === catalogItem.id || a.id === catalogItem.id);
  if (exists) return current.filter((a) => a.catalogId !== catalogItem.id && a.id !== catalogItem.id);
  return [...current, createSelectedActionFromCatalog(catalogItem, data, thresholds)];
}

/** Registra che il tecnico ha tolto o respinto una proposta, con i rilievi che aveva davanti. */
export function rejectActionProposal(data: VracuChecklistData, id: string, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): VracuChecklistData {
  const origins = actionProposals(data, thresholds).get(id);
  return origins ? { ...data, azioniRespinte: { ...data.azioniRespinte, [id]: signature(origins) } } : data;
}

export function forgetRejectedAction(data: VracuChecklistData, id: string): VracuChecklistData {
  if (!data.azioniRespinte?.[id]) return data;
  const azioniRespinte = { ...data.azioniRespinte };
  delete azioniRespinte[id];
  return { ...data, azioniRespinte };
}

/** Azioni proposte dai rilievi attuali, senza quelle respinte dal tecnico. */
export function buildRecommendedCorrectiveActions(data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): SelectedCorrectiveAction[] {
  const proposals = actionProposals(data, thresholds);
  return CORRECTIVE_ACTIONS_CATALOG
    .filter((item) => proposals.has(item.id) && !isActionRejected(data, item.id, proposals.get(item.id)!))
    .map((item) => createSelectedActionFromCatalog(item, data, thresholds));
}

export interface ActionReview {
  action: SelectedCorrectiveAction;
  stato: 'rilievo_assente' | 'rilievo_cambiato';
  message: string;
}

/** Azioni sulle temperature e domande che le giustificano quando la risposta è «No». */
const THERMAL_ACTIONS: Record<string, string[]> = {
  'AC-ACS-03': ['B6', 'FR.AC.6', 'B5', 'FR.AC.7'], 'AC-AFS-03': ['FR.AF.5', 'FR.AF.6'], 'AC-ACS-04': ['B8']
};

/** Azioni confermate su rilievi che nel frattempo sono spariti o cambiati. Non si toccano: si segnalano. */
export function actionsToReview(data: VracuChecklistData, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): ActionReview[] {
  const selected = data.selectedCorrectiveActions || [];
  if (!selected.some((a) => a.origini?.length || THERMAL_ACTIONS[idOf(a)])) return [];
  const proposals = actionProposals(data, thresholds);
  return selected.flatMap((action): ActionReview[] => {
    const now = proposals.get(idOf(action)) || [];
    const name = `${action.id} · ${action.title}`;
    if (!action.origini?.length) {
      // Azioni salvate prima che i rilievi d'origine venissero registrati: si segnala solo quella che le risposte attuali smentiscono.
      const answers = (THERMAL_ACTIONS[idOf(action)] || []).filter((c) => (c.startsWith('FR.') ? data.frAnswers?.[c] : data.sez7Answers?.[c])?.risposta === 'SI');
      return !action.isCustom && !action.senzaRilievi && !now.length && answers.length
        ? [{ action, stato: 'rilievo_assente', message: `${name}: nessun rilievo attuale la giustifica (${answers.map((c) => `${c} = Sì`).join(', ')}).` }] : [];
    }
    if (!now.length) return [{ action, stato: 'rilievo_assente', message: `${name}: i rilievi che la giustificavano non risultano più (${action.origini.map((o) => o.label).join('; ')}).` }];
    const lost = action.origini.filter((o) => !now.some((x) => x.key === o.key));
    const fresh = now.filter((o) => !action.origini!.some((x) => x.key === o.key));
    const edited = now.filter((o) => action.origini!.some((x) => x.key === o.key && x.label !== o.label));
    if (!lost.length && !fresh.length && !edited.length) return [];
    const parts = [
      lost.length && `non risultano più: ${lost.map((o) => o.label).join('; ')}`,
      fresh.length && `nuovi: ${fresh.map((o) => o.label).join('; ')}`,
      edited.length && `modificati: ${edited.map((o) => o.label).join('; ')}`
    ].filter(Boolean);
    return [{ action, stato: 'rilievo_cambiato', message: `${name}: rilievi cambiati dopo la conferma (${parts.join(' · ')}).` }];
  });
}

/** Il tecnico conferma l'azione sui rilievi attuali; i suoi testi restano invariati. */
export function reconfirmAction(data: VracuChecklistData, id: string, thresholds: AlertThresholdsPreferences = DEFAULT_ALERT_THRESHOLDS): VracuChecklistData {
  const proposals = actionProposals(data, thresholds);
  return {
    ...data,
    selectedCorrectiveActions: (data.selectedCorrectiveActions || []).map((a) => {
      if (a.id !== id) return a;
      const next = { ...a };
      delete next.origini;
      delete next.senzaRilievi;
      const origini = proposals.get(idOf(a));
      return origini?.length ? { ...next, origini } : { ...next, senzaRilievi: true };
    })
  };
}

import { resultsInReports } from './vracu.lab-reports';
import { matrixReason, matrixWaived } from './vracu.matrix-choice';
import { previousSamples, samplingHistory } from './vracu.sampling-history';
import { measuredAnswers } from './vracu.answer-rules';
import { actionsToReview, deniedActionTexts, legacyPsaAction } from './vracu.actions';
import { declarationConflicts, declaredAnswers } from './vracu.declared-answers';
import { eventsWithoutComponent } from './vracu.istisan-auto';
import { staleStatiDiFatto } from './vracu.logic';
import { isAbove, isBelow, measureProblem, measureValue, readMeasure } from './vracu.measure';
import { readingTarget, temperatureReadings, type TemperatureReading, storageUnmeasured } from './vracu.readings';
import type { AlertThresholdsPreferences, CrossConsistencyCheckResult, ReviewTarget, VracuChecklistData } from './vracu.types';

/**
 * Controlli generali sui dati, uguali per ogni struttura: non conoscono clienti, edifici o singole domande.
 * Compaiono solo quando trovano qualcosa. «BLOCCO» è una contraddizione che cambierebbe un esito della
 * relazione definitiva; il resto si segnala e la bozza resta sempre esportabile.
 */
const target = (sectionId: string, targetId: string, label: string): ReviewTarget => ({ sectionId, targetId, label });
const answerTarget = (t: 'fr' | 'sez7', code: string): ReviewTarget => t === 'fr'
  ? target('sec-5', `fr-${code}`, code) : target('sec-7', `sez7-${code}`, `Rilievo ${code}`);

/** Limiti scritti nelle domande: due letture ai due lati del limite danno risposte opposte. */
const questionLimit = (r: TemperatureReading) => r.circuit === 'AFS' ? 20 : r.kind === 'accumulo' ? 60 : 50;

interface Cell { raw: string | undefined; label: string; target: ReviewTarget; range?: { min: number; max: number; unit: string } }

/** Celle numeriche della pratica. Un testo che non è una misura resta scritto, ma viene segnalato. */
function measureCells(d: VracuChecklistData): Cell[] {
  const cells: Cell[] = [];
  const temp = { min: -5, max: 100, unit: '°C' };
  const add = (raw: string | undefined, label: string, targetId: string, range?: Cell['range']) =>
    cells.push({ raw, label, target: target('sec-8', targetId, label), range });
  for (const r of d.temperatureRows || []) {
    const p = r.puntoControllo?.trim() || 'Punto senza nome';
    add(r.tempAcs, `8.1 · ACS · ${p}`, `cross-temp-acs-${r.id}`, temp);
    add(r.tempAfs, `8.1 · AFS · ${p}`, `cross-temp-afs-${r.id}`, temp);
  }
  for (const r of d.portataRows || []) {
    const p = r.terminale?.trim() || 'Terminale senza nome';
    add(r.portataSingola, `8.2 · Portata · ${p}`, 'sec-8-portata', { min: 0, max: 500, unit: 'L/min' });
    add(r.portataContemporanea, `8.2 · Portata simultanea · ${p}`, 'sec-8-portata', { min: 0, max: 500, unit: 'L/min' });
  }
  for (const r of d.filtriRows || []) {
    const p = r.componenteUbicazione?.trim() || 'Trattamento';
    add(r.deltaP, `8.3 · Δp · ${p}`, 'sec-8-filtri', { min: 0, max: 50, unit: 'bar' });
    add(r.durezzaValle, `8.3 · Durezza · ${p}`, 'sec-8-filtri', { min: 0, max: 200, unit: '°f' });
  }
  for (const r of d.disinfettanteRows || []) {
    const p = r.puntoMisura?.trim() || 'Punto senza nome';
    add(r.disinfettanteResiduo, `8.4 · Residuo · ${p}`, 'sec-8-disinfettante', { min: 0, max: 1000, unit: 'mg/L' });
    add(r.ph, `8.4 · pH · ${p}`, 'sec-8-disinfettante', { min: 0, max: 14, unit: '' });
  }
  if (!d.ricircoloNonPresente) for (const r of d.ricircoloRows || []) {
    const p = r.colonnaMontante?.trim() || 'Colonna';
    add(r.tempMandata, `8.6 · Mandata · ${p}`, 'sec-8-ricircolo', temp);
    add(r.tempRitorno, `8.6 · Ritorno · ${p}`, `cross-ritorno-${r.id}`, temp);
  }
  for (const r of d.legionellaRows || []) add(r.tempPrelievo, `8.8 · T prelievo · ${r.puntoPrelievo?.trim() || 'Punto'}`, `cross-punto-${r.id}`, temp);
  if (d.tmvAudit?.presente === 'SI') for (const r of d.tmvAudit.devices || []) {
    const p = r.ubicazione?.trim() || 'Dispositivo';
    for (const [raw, what] of [[r.tempAcsMonteC, 'ACS a monte'], [r.tempAfsMonteC, 'AFS a monte'], [r.tempMiscelataC, 'Miscelata']] as const)
      cells.push({ raw, label: `8-ter · ${what} · ${p}`, target: target('sec-tmv', 'sec-tmv', `8-ter · ${p}`), range: temp });
  }
  return cells;
}

/** Una nota che rimanda a una verifica ancora da fare; un riesame alla riapertura è invece un N.A. temporaneo motivato. */
const PENDING_NOTE = /\b(da (verificare|accertare|controllare|appurare)|non (è stat[oa] )?verificat[oaie]|non verificabil[ei]|in attesa di (verifica|riscontro))\b/i;
const TEMPORARY_NOTE = /riattiv|riaccens|riavvi|riapertur|stagional/i;

/** «N.A.» usato al posto di «Non verificato»: la domanda si applica, manca la risposta. */
export function pendingNa(d: VracuChecklistData): { target: 'fr' | 'sez7'; code: string; note: string }[] {
  const pending = (note: string | undefined) => !!note && PENDING_NOTE.test(note) && !TEMPORARY_NOTE.test(note);
  return [
    ...Object.entries(d.frAnswers || {}).flatMap(([code, a]) => a?.risposta === 'NA' && pending(a.note) ? [{ target: 'fr' as const, code, note: a.note.trim() }] : []),
    ...Object.entries(d.sez7Answers || {}).flatMap(([code, a]) => a?.risposta === 'NA' && pending(a.rilievoStatoDiFatto) ? [{ target: 'sez7' as const, code, note: a.rilievoStatoDiFatto.trim() }] : [])
  ];
}

/** Voci a misura dichiarate «N.A.» in Sez. 7 con il valore già scritto in Sez. 8. */
export function measuredNa(d: VracuChecklistData): { code: string; text: string }[] {
  const na = (code: string) => d.sez7Answers?.[code]?.risposta === 'NA';
  const out: { code: string; text: string }[] = [];
  const residual = (d.disinfettanteRows || []).filter((r) => measureValue(r.disinfettanteResiduo) !== null);
  if (na('C9') && residual.length) {
    out.push({ code: 'C9', text: `residuo ${residual.map((r) => `${r.puntoMisura?.trim() || 'punto senza nome'}: ${r.disinfettanteResiduo.trim()} mg/L`).join('; ')} (Sez. 8.4)` });
  }
  const hardness = (d.filtriRows || []).filter((r) => measureValue(r.durezzaValle) !== null);
  if (na('C6') && hardness.length) {
    out.push({ code: 'C6', text: `durezza a valle ${hardness.map((r) => `${r.componenteUbicazione?.trim() || 'trattamento'}: ${r.durezzaValle.trim()} °f`).join('; ')} (Sez. 8.3)` });
  }
  const absent = new Set(declaredAnswers(d).filter((x) => x.esito === 'NA').map((x) => x.code));
  for (const code of ['A8', 'B5', 'B6', 'B8']) {
    if (na(code) && !absent.has(code) && measuredAnswers(d).some((x) => x.code === code)) out.push({ code, text: 'misure registrate in Sez. 8' });
  }
  return out;
}

/** Stessa verifica chiesta in Sez. 7 e in Sez. 5. Il valore esatto del limite è l'unico caso in cui possono divergere. */
const TWINS = [['B6', 'FR.AC.6', 'temperatura di erogazione ACS'], ['B5', 'FR.AC.7', 'temperatura di stoccaggio ACS']] as const;

/** Risposte «No» che le misure smentiscono: ogni valore letto rispetta il limite scritto nella domanda. */
export function deniedNo(d: VracuChecklistData): { target: 'fr' | 'sez7'; code: string; proven: boolean; note: string }[] {
  const checked = new Set(['B5', 'B6', 'B8', 'FR.AC.6', 'FR.AC.7', 'FR.AF.5', 'FR.AF.6']);
  return measuredAnswers(d).flatMap((x) => {
    const answer = x.target === 'fr' ? d.frAnswers?.[x.code]?.risposta : d.sez7Answers?.[x.code]?.risposta;
    const text = x.esito === 'SI' ? x.note : x.entroLimiti;
    return checked.has(x.code) && answer === 'NO' && text ? [{ target: x.target, code: x.code, proven: x.esito === 'SI', note: text }] : [];
  });
}

export function integrityChecks(d: VracuChecklistData, thresholds: AlertThresholdsPreferences): CrossConsistencyCheckResult[] {
  const out: CrossConsistencyCheckResult[] = [];
  const push = (code: string, title: string, blocking: boolean, message: string, hint: string, targets: ReviewTarget[], sectionsInvolved: string, matrixComponents: string[] = []) => out.push({
    id: `cross-${code.toLowerCase()}`, code, title, category: 'Integrità dei dati', status: blocking ? 'BLOCCO' : 'INCOERENZA', blocking,
    message: blocking ? `BLOCCO CONSEGNA — ${message}` : message, hint, sectionsInvolved, matrixComponents,
    sectionId: targets[0].sectionId, targetId: targets[0].targetId, reviewTargets: targets
  });

  // 1. Valori scritti che nessun calcolo può leggere
  const bad = measureCells(d).flatMap((c) => {
    const problem = measureProblem(c.raw, c.range);
    return problem ? [{ ...c, problem }] : [];
  });
  if (bad.length) {
    push('MISURA-NON-LEGGIBILE', 'Valori non utilizzabili nei calcoli', false,
      `${bad.length === 1 ? 'Un valore non entra' : `${bad.length} valori non entrano`} nei calcoli: ${bad.map((c) => `${c.label} «${c.raw?.trim()}» (${c.problem})`).join('; ')}.`,
      'Scrivi un solo numero per cella, con virgola o punto. Due letture diverse vanno su due righe. Se la misura non è stata possibile, scrivi «non misurabile».',
      bad.map((c) => c.target), 'Sez. 8 (misure)');
  }

  // 2. Due letture dello stesso punto con esito opposto: restano entrambe, sceglie il tecnico
  const byPoint = new Map<string, TemperatureReading[]>();
  for (const r of temperatureReadings(d)) {
    if (r.measure.value === null || ['Punto non denominato', 'Colonna ricircolo', 'Accumulo'].includes(r.name)) continue;
    const key = [r.circuit, r.kind, r.name.toLowerCase().replace(/\s+/g, ' ')].join('|');
    byPoint.set(key, [...(byPoint.get(key) || []), r]);
  }
  const split = [...byPoint.values()].filter((list) => {
    const results = list.map((r) => (r.circuit === 'AFS' ? isAbove : isBelow)(r.measure, questionLimit(r)));
    return results.includes(true) && results.includes(false);
  });
  if (split.length) {
    push('MISURE-DISCORDANTI', 'Letture discordanti dello stesso punto', false,
      `Lo stesso punto ha letture ai due lati del limite: ${split.map((l) => `${l[0].name} (${l[0].circuit}) ${l.map((r) => `${r.raw} °C`).join(' e ')}`).join('; ')}. Sono conservate entrambe e i calcoli usano la più sfavorevole.`,
      'Verifica se sono misure in momenti o condizioni diverse e annotalo nel nome del punto, oppure correggi quella sbagliata.',
      split.flat().map(readingTarget),
      'Sez. 8 (temperature)', ['Temperature']);
  }

  // 3. Tratto senza linea: non si può attribuire a nessuno dei due circuiti
  const noLine = (d.ramiMortiRows || []).filter((r) => r.condizione && !r.linea);
  if (noLine.length) {
    push('RAMO-SENZA-LINEA', 'Tratto di rete senza circuito', false,
      `Manca la linea (ACS o AFS) per: ${noLine.map((r) => r.ubicazione?.trim() || 'tratto senza ubicazione').join('; ')}. Il tratto non entra nei fattori di rischio, nelle azioni e nel piano dei prelievi.`,
      'Indica la linea in Sezione 8.5.',
      noLine.map((r) => target('sec-8', `cross-ramo-${r.id}`, `8.5 · ${r.ubicazione?.trim() || 'Tratto'}`)),
      'Sez. 8.5 ↔ Sez. 5', ['Rami morti e linee a limitato utilizzo']);
  }

  // 4. Componente dichiarato assente ma valutato o misurato; dichiarazione smentita da una risposta «Sì»
  const answer = (t: string, code: string) => t === 'fr' ? d.frAnswers?.[code]?.risposta : d.sez7Answers?.[code]?.risposta;
  const declared = declaredAnswers(d).filter((x): x is typeof x & { target: 'fr' | 'sez7' } => x.target !== 'sez9');
  // Torri, UTA e altri impianti a fattore FR hanno già il loro controllo (COERENZA-IMPIANTI-ASSENTI).
  const conflicts = declarationConflicts(d)
    .map((x) => ({ ...x, risposte: x.risposte.filter((r) => !/^FR\.(TC|IA)/.test(r.code)) }))
    .filter((x) => x.risposte.length || x.misure.length);
  if (conflicts.length) {
    const blocking = conflicts.some((x) => x.misure.length || x.risposte.some((r) => r.target === 'fr'));
    push('COMPONENTE-ASSENTE', 'Componente dichiarato assente ma valutato o misurato', blocking,
      conflicts.map((x) => `${x.note}, ma ${[
        x.risposte.map((r) => `${r.code} = ${r.risposta === 'SI' ? 'Sì' : 'No'}`).join(', '),
        x.misure.length ? `in Sez. 8 c’è una misura: ${x.misure.map((m) => m.label).join('; ')}` : ''
      ].filter(Boolean).join(' e ')}`).join('; ') + '.',
      'Se il componente non c’è, porta a «N.A.» le voci indicate e togli le misure: passare da «No» a «N.A.» nella dichiarazione non basta. Se c’è, correggi la dichiarazione.',
      conflicts.flatMap((x) => [x.source, ...x.risposte.map((r) => answerTarget(r.target, r.code)), ...x.misure]),
      'Sez. 2, 3 e 8-ter ↔ Sez. 5, 7 e 8', ['Accumuli ACS', 'Serbatoi AFS', 'Rete di ricircolo ACS']);
  }

  const docs = d.general?.documentazioneConsegnata;
  const s = d.structure;
  const statements = declared.filter((x) => x.esito === 'NO' && !x.auto && answer(x.target, x.code) === 'SI')
    .map((x) => ({ text: `${x.code} = Sì, ma altrove è scritto: ${x.note.charAt(0).toLowerCase()}${x.note.slice(1)}`, target: answerTarget(x.target, x.code) }));
  if (docs?.registriManutenzione && s?.registroIgiene === 'NO') statements.push({ text: 'Registri di manutenzione consegnati (Sez. 1), ma registro d’igiene dichiarato assente (Sez. 2)', target: target('sec-2', 'field-structure-registro', 'Registro di igiene') });
  if (docs?.rapportiProvaPrecedenti && s?.campionamentiEffettuati === 'NO') statements.push({ text: 'Rapporti di prova precedenti consegnati (Sez. 1), ma campionamenti dichiarati mai effettuati (Sez. 2)', target: target('sec-2', 'field-structure-campionamenti', 'Campionamenti effettuati') });
  // La nota proposta per F3 resta scritta anche se poi si dichiarano o si registrano dei campionamenti.
  const noSampling = /nessun campionamento/i.test(d.sez7Answers?.['F3']?.rilievoStatoDiFatto || '');
  const results = previousSamples(d).filter((r) => (r.valoreRilevato || '').trim()).length;
  if (noSampling && (s?.campionamentiEffettuati === 'SI' || results)) statements.push({
    text: `F3 riporta «nessun campionamento», ma ${[s?.campionamentiEffettuati === 'SI' ? 'in Sez. 2 i campionamenti sono dichiarati effettuati' : '', results ? `in Sez. 8.8 ci sono risultati di Legionella (${results})` : ''].filter(Boolean).join(' e ')}`,
    target: answerTarget('sez7', 'F3')
  });
  if (s?.refertiCampionamenti === 'visionati' && answer('sez7', 'F3') === 'NO') statements.push({ text: 'Referti dei campionamenti precedenti visionati (Sez. 2), ma F3 = No', target: answerTarget('sez7', 'F3') });
  if (docs?.precedenteDVR && s?.valutazioneEffettuata === 'NO') statements.push({ text: 'Valutazione precedente consegnata (Sez. 1), ma dichiarata non effettuata (Sez. 2)', target: target('sec-2', 'field-structure-valutazione', 'Precedente valutazione') });
  if (statements.length) {
    push('DICHIARAZIONI-DISCORDANTI', 'Dichiarazioni discordanti tra le sezioni', false,
      statements.map((x) => x.text).join('; ') + '.', 'Verifica quale delle due informazioni è corretta. Nessuna viene modificata in automatico.',
      statements.map((x) => x.target), 'Sez. 1, 2 e 3 ↔ Sez. 7');
  }

  // 4b. Campionamenti precedenti: un risultato vale solo se il suo referto è stato visionato
  const history = samplingHistory(d);
  const samplingField = target('sec-2', 'field-structure-campionamenti', 'Campionamenti precedenti');
  const earlier = previousSamples(d);
  const samples = earlier.map((r) => target('sec-8', `cross-punto-${r.id}`, `8.8 · ${r.puntoPrelievo.trim()}`));
  if (docs?.rapportiProvaPrecedenti && history === 'non_disponibili') {
    push('REFERTI-CAMPIONAMENTI', 'Referti consegnati ma dichiarati non disponibili', false,
      'In Sez. 1 i rapporti di prova precedenti risultano consegnati, in Sez. 2 i referti sono indicati come non disponibili.',
      'Correggi la dichiarazione sbagliata.', [samplingField], 'Sez. 1 ↔ Sez. 2');
  } else if (history === 'da_precisare') {
    push('REFERTI-CAMPIONAMENTI', 'Referti dei campionamenti precedenti da precisare', false,
      'I campionamenti precedenti sono dichiarati, ma non è indicato se i referti sono stati visionati.' + (earlier.length ? ` La relazione usa i dati di ${earlier.length} campioni di Sez. 8.8.` : ''),
      'In Sez. 2 scegli «Sì, referti visionati» oppure «Effettuati, referti non disponibili».', [samplingField, ...samples], 'Sez. 2 ↔ Sez. 8.8');
  } else if (history === 'non_disponibili' && earlier.length) {
    push('REFERTI-CAMPIONAMENTI', 'Risultati inseriti senza referto', false,
      `In Sez. 2 i referti non sono disponibili, ma la Sez. 8.8 contiene dati di campioni precedenti: ${earlier.length}. La relazione li userebbe nella valutazione.`,
      'Togli i risultati, oppure procurati i referti e correggi la Sez. 2. Se i campioni sono di questa valutazione, indica la data di prelievo.', [samplingField, ...samples], 'Sez. 2 ↔ Sez. 8.8');
  } else if (s?.refertiCampionamenti === 'visionati' && !resultsInReports(d)) {
    const undated = earlier.filter((r) => !r.dataPrelievo && !d.legionellaHeader?.dataConsegna);
    if (!earlier.length || undated.length) {
      push('REFERTI-DA-RIPORTARE', 'Dati dei referti visionati da completare', false,
        earlier.length ? `Campioni precedenti senza data di prelievo: ${undated.length}.` : 'I referti risultano visionati, ma in Sez. 8.8 non c’è alcun risultato precedente.',
        'Riporta in Sez. 8.8 punto, data di prelievo e risultato di ogni referto.', undated.length ? undated.map((r) => target('sec-8', `cross-data-${r.id}`, `8.8 · ${r.puntoPrelievo.trim()}`)) : [target('sec-8', 'sec-8-legionella', 'Campionamento Legionella')], 'Sez. 2 ↔ Sez. 8.8');
    }
  }

  // 5. Misura che smentisce un «Sì» non coperto dai controlli dedicati (FR.AC.6, FR.AF.5, B6, B8, FR.AC.7, B5, rami morti)
  const dedicated = new Set(['FR.AC.6', 'FR.AF.5', 'B6', 'B8', 'FR.AC.3', 'FR.AF.2', 'FR.AC.4', 'FR.AF.3']);
  const denied = measuredAnswers(d).filter((x) => x.esito === 'NO' && !dedicated.has(x.code) && answer(x.target, x.code) === 'SI' &&
    !(['FR.AC.7', 'B5'].includes(x.code) && (d.altreMisureRows || []).some((r) => /fondo dell.*accumulo/i.test(r.grandezza || '') && isBelow(readMeasure(r.valoreRilevato), 60))));
  if (denied.length) {
    push('RISPOSTA-SMENTITA', 'Risposta «Sì» smentita da un rilievo', true,
      denied.map((x) => `${x.code} = Sì, ma ${x.note.charAt(0).toLowerCase()}${x.note.slice(1)}`).join('; ') + '.',
      'Correggi la risposta o il rilievo. La nota del tecnico resta scritta.', denied.map((x) => answerTarget(x.target, x.code)), 'Sez. 8 ↔ Sez. 5 e 7');
  }

  // 5a. Il caso opposto: un «No» smentito dalle misure diventa un falso allarme e trascina un'azione urgente
  const wrongNo = deniedNo(d);
  if (wrongNo.length) {
    push('NO-SMENTITO', 'Risposta «No» smentita dalle misure', false,
      wrongNo.map((x) => `${x.code} = No, ma le misure rispettano il limite: ${x.note}`).join('; ') + '.',
      wrongNo.every((x) => x.proven) ? 'Correggi la risposta, oppure registra in Sez. 8 la misura fuori limite che giustifica il «No».'
        : 'Annota in Sez. 8.1 il tempo di scorrimento e correggi la risposta, oppure registra la misura fuori limite che giustifica il «No».',
      wrongNo.map((x) => answerTarget(x.target, x.code)), 'Sez. 8 ↔ Sez. 5 e 7', ['Temperature']);
  }

  const atLimit = temperatureReadings(d).some((r) => r.circuit === 'ACS' && r.measure.value === (r.kind === 'accumulo' ? 60 : 50));
  const opposite = TWINS.filter(([s7, fr]) => {
    const a = answer('sez7', s7), b = answer('fr', fr);
    return (a === 'NO' && b === 'SI') || (a === 'SI' && b === 'NO' && !atLimit);
  });
  if (opposite.length) {
    push('RISPOSTE-OPPOSTE', 'Risposte opposte alla stessa verifica', false,
      opposite.map(([s7, fr, what]) => `${what}: ${s7} = ${answer('sez7', s7) === 'SI' ? 'Sì' : 'No'}, ${fr} = ${answer('fr', fr) === 'SI' ? 'Sì' : 'No'}`).join('; ') + '.',
      'Le due domande riguardano lo stesso limite: verifica le misure di Sez. 8 e correggi la risposta sbagliata.',
      opposite.flatMap(([s7, fr]) => [answerTarget('sez7', s7), answerTarget('fr', fr)]), 'Sez. 5 ↔ Sez. 7', ['Temperature']);
  }

  const naMeasured = measuredNa(d);
  if (naMeasured.length) {
    push('NA-MISURATO', 'Voce «N.A.» con una misura registrata', false,
      naMeasured.map((x) => `${x.code} = N.A., ma è registrata la misura: ${x.text}`).join('; ') + '.',
      'Se la misura è stata fatta la voce si applica: valuta il valore e rispondi Sì o No.',
      naMeasured.map((x) => answerTarget('sez7', x.code)), 'Sez. 8 ↔ Sez. 7');
  }

  // L'Allegato 12 ammette N.A. sullo stoccaggio, con accumulo presente, solo se ci sono misure di compenso descritte
  const storageNa = d.frAnswers?.['FR.AC.7'];
  if (storageNa?.risposta === 'NA' && storageUnmeasured(d) && !/compens|disinfe|biocid|cloro/i.test(storageNa.note || '')) {
    push('NA-SENZA-COMPENSO', 'FR.AC.7 = N.A. senza misure di compenso', false,
      'L’accumulo ACS non è misurabile al fondo e FR.AC.7 è N.A., quindi non entra nel livello di rischio. L’Allegato 12 lo ammette solo con misure di compenso già in atto.',
      'Descrivi nella nota la misura di compenso in atto, oppure rispondi No.', [answerTarget('fr', 'FR.AC.7')], 'Sez. 5 ↔ Sez. 7');
  }

  const naPending = pendingNa(d);
  if (naPending.length) {
    push('NA-DA-VERIFICARE', '«N.A.» usato per una verifica non eseguita', false,
      naPending.map((x) => `${x.code} = N.A. con la nota «${x.note}»`).join('; ') + '.',
      '«N.A.» significa che la domanda non riguarda questo impianto. Se la verifica manca, la risposta è «Non verificato».',
      naPending.map((x) => answerTarget(x.target, x.code)), 'Sez. 5 e 7');
  }

  // 5b-bis. Testi di Sez. 9 scritti prima che cambiassero i dati
  const stale = staleStatiDiFatto(d);
  if (stale.length) {
    push('STATO-DI-FATTO-SUPERATO', 'Stato di fatto non aggiornato ai dati', false,
      `Dopo la scrittura del testo sono cambiati i dati di: ${stale.map((x) => x.title.toLocaleLowerCase('it')).join('; ')}.`,
      'Rigenera il testo in Sez. 9 o rileggilo e correggilo a mano.',
      stale.map((x) => target('sec-9', `sez9-${x.id}`, x.title)), 'Sez. 3, 5, 7 e 8 ↔ Sez. 9');
  }

  // 5a-bis. Matrice dichiarata non applicata senza spiegare perché
  if (matrixWaived(d) && !matrixReason(d)) {
    push('MATRICE-DA-MOTIVARE', 'Matrice ISTISAN non applicata senza motivazione', false,
      'In Sez. 6 la matrice P × G risulta non applicata, ma manca la motivazione.',
      'Scrivi la motivazione in Sez. 6, oppure togli la scelta.', [target('sec-6', 'field-matrice-istisan', 'Matrice ISTISAN non applicata')], 'Sez. 2 ↔ Sez. 6');
  }

  // 5b. Eventi della matrice generati per un componente che nel frattempo risulta assente
  const orphan = eventsWithoutComponent(d);
  if (orphan.length) {
    push('EVENTO-SENZA-COMPONENTE', 'Evento della matrice su un componente assente', false,
      `La matrice contiene eventi su componenti che non risultano presenti: ${orphan.map((n) => n.nomeNodo || n.componente).join('; ')}.`,
      'Elimina l’evento dalla matrice o correggi la presenza del componente.', [target('sec-6', 'sec-6', 'Matrice del rischio')], 'Sez. 3, 8 e 9 ↔ Matrice del rischio');
  }

  // 5c. Le pratiche salvate con le versioni precedenti nascevano con una cinetica tipica già scritta (0,2 mg/L, 30 min, pH 7,4, 20 °C)
  const k = d.disinfectionKinetics;
  if (k?.includiNelReport && k.concentrazioneResiduo === 0.2 && k.tempoContattoMinuti === 30 && k.phRilevato === 7.4 && k.temperaturaAcqua === 20
    && !(d.disinfettanteRows || []).some((r) => r.disinfettanteResiduo?.trim() || r.ph?.trim())) {
    push('CINETICA-NON-MISURATA', 'Cinetica di disinfezione senza misure', false,
      'La cinetica contiene i valori tipici proposti dalle versioni precedenti (0,2 mg/L, 30 min, pH 7,4, 20 °C), ma nella Sez. 8.4 non c’è alcuna misura di residuo o pH.',
      'Scrivi i valori misurati oppure svuota i campi della cinetica.', [target('sec-8', 'sec-8-disinfettante', 'Cinetica di disinfezione')], 'Sez. 8.4');
  }

  // 5d. Azione delle versioni precedenti che prescrive un PSA dove l'Allegato VIII non lo chiede
  const psa = legacyPsaAction(d);
  if (psa) {
    push('PIANO-NON-PERTINENTE', 'Piano prescritto non adeguato alla classe', false,
      `${psa.action.id} · ${psa.action.title}: l’Allegato VIII del D.Lgs. 18/2023 prevede il Piano di Sicurezza dell’Acqua per la Classe A. Per la classe indicata il documento richiesto è: ${psa.required}.`,
      'Sostituisci l’azione con quella adeguata alla classe. Se vuoi comunque raccomandare un PSA, scrivilo come azione personalizzata.',
      [target('sec-azioni', `azione-${psa.action.id}`, psa.action.id)], 'Sez. 2 ↔ Piano d’intervento');
  }

  // 5e. Testo standard che prescrive di rimuovere un difetto non trovato
  const deniedTexts = deniedActionTexts(d);
  if (deniedTexts.length) {
    push('AZIONE-TESTO-SMENTITO', 'Testo dell’azione non coerente con gli esiti', false,
      deniedTexts.map((x) => `${x.action.id} · «${x.action.description}»`).join(' ') + ' Gli esiti di Sez. 7 non confermano questo testo.',
      'Applica il testo proposto, che segue gli esiti del sopralluogo, oppure riscrivi la descrizione dell’azione.',
      deniedTexts.map((x) => target('sec-azioni', `azione-${x.action.id}`, x.action.id)), 'Sez. 7 ↔ Piano d’intervento');
  }

  // 6. Azioni confermate su rilievi che non ci sono più
  const review = actionsToReview(d, thresholds);
  if (review.length) {
    push('AZIONE-DA-RIESAMINARE', 'Azioni correttive da riesaminare', false,
      review.map((x) => x.message).join(' '), 'Riconferma l’azione sui rilievi attuali, modificala o toglila dal piano.',
      review.map((x) => target('sec-azioni', `azione-${x.action.id}`, `${x.action.id} · ${x.action.title}`)), 'Sez. 5, 7 e 8 ↔ Piano d’intervento');
  }
  return out;
}

import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createBlankResetChecklistData, createInitialChecklistData, syncPlantPresence } from './vracu.logic';
import { collectNaResponses, updateNaReason } from './vracu.na-review';

test('La scheda vuota, le note residue e i controlli nascosti non generano risposte N.A.', () => {
  const data = createBlankResetChecklistData();
  assert.deepEqual(collectNaResponses(data), []);
  data.naMotivi = { fotoEseguita: 'Precedente motivazione' };
  data.general.fotoEseguita = 'NO';
  data.structure.sistemaDisinfezione = 'NO';
  data.structure.dosaggioDisinfezione = 'NA';
  data.coldWater.serbatoiRaccolta = 'NO';
  data.coldWater.puliziaAnnuale = 'NA';
  data.hotWater.bollitoriIsolati = 'NA';
  data.hotWater.ricircoloInFunzione = 'NA';
  data.coolingTowers.esercizio = 'NA';
  data.aeraulic.umidificazioneAcquaLiquida = 'NA';
  data.tmvAudit!.presente = 'NO';
  data.tmvAudit!.checklist['TMV-1'].risposta = 'NA';
  assert.deepEqual(collectNaResponses(data), []);
  assert.equal(updateNaReason(data, 'fotoEseguita', 'Fuori contesto'), data);
  assert.equal(updateNaReason(data, '__proto__', 'Chiave sconosciuta'), data);
});

test('Le motivazioni dei campi attivi mantengono le chiavi del sopralluogo e il capitolo corretto', () => {
  const data = createInitialChecklistData();
  data.general.fotoEseguita = 'NA';
  data.structure.periodoEsercizio = 'NA';
  data.structure.sistemaDisinfezione = 'SI';
  data.structure.dosaggioDisinfezione = 'NA';
  data.structure.remfa!.archiviazione5Anni = 'NA';
  data.coldWater.serbatoiRaccolta = 'SI_MURATURA';
  data.coldWater.collegamentoIdraulico = 'NA';
  data.hotWater.bollitoriAccumuloPresenti = 'SI';
  data.hotWater.collegamentoBollitori = 'NA';
  data.hotWater.reteRicircoloPresente = 'SI';
  data.hotWater.ricircoloInFunzione = 'NA';
  data.coolingTowers.presente = 'SI';
  data.coolingTowers.catastoRegionale = 'NON_PREVISTO';
  data.aeraulic.presente = 'SI';
  data.aeraulic.umidificazioneAcquaLiquida = 'NA';
  data.naMotivi = { fotoEseguita: '  Area riservata  ', periodoEsercizio: '   ' };
  const entries = collectNaResponses(data);
  assert.deepEqual(entries.map(row => [row.id, row.reportId]), [
    ['fotoEseguita', '3'], ['periodoEsercizio', '3'], ['dosaggioDisinfezione', '5.1'],
    ['archiviazione5Anni', '5.1'], ['cw_collegamentoIdraulico', '5.1'], ['hw_ricircoloInFunzione', '5.1'],
    ['hw_collegamentoBollitori', '5.1'], ['ct_catastoRegionale', '5.2'], ['uta_umidificazioneAcquaLiquida', '5.2']
  ]);
  assert.equal(entries[0].reason, 'Area riservata');
  assert.ok(entries.slice(1).every(row => row.reason === ''));
  const revised = updateNaReason(data, 'cw_collegamentoIdraulico', 'Unico serbatoio');
  assert.equal(revised.naMotivi?.['cw_collegamentoIdraulico'], 'Unico serbatoio');
  assert.equal(data.naMotivi['cw_collegamentoIdraulico'], undefined);
});

test('Le esclusioni di impianto generano un solo motivo e aggiornano le copie automatiche', () => {
  let data = syncPlantPresence(createInitialChecklistData(), 'torri', 'NA');
  data = syncPlantPresence(data, 'aeraulici', 'NO');
  data = syncPlantPresence(data, 'piscine', 'na');
  data = syncPlantPresence(data, 'riuniti', 'assente');
  data.frAnswers['FR.TC.1'].note = 'Annotazione specifica';
  data.naMotivi = { plant_torri: 'Motivo da scheda precedente' };
  assert.deepEqual(collectNaResponses(data).map(row => [row.id, row.reason]), [
    ['ct_presente', 'Motivo da scheda precedente'], ['plant_piscine', '']
  ]);
  const revised = updateNaReason(data, 'ct_presente', 'Circuito a secco');
  assert.equal(revised.naMotivi?.['ct_presente'], 'Circuito a secco');
  assert.equal(revised.naMotivi?.['plant_torri'], 'Circuito a secco');
  assert.equal(revised.frAnswers['FR.TC.1'].note, 'Annotazione specifica');
  assert.equal(revised.frAnswers['FR.TC.2'].note, 'Circuito a secco');
  assert.equal(revised.sez9Components['torri_evaporative'].statoDiFatto, 'Circuito a secco');
  assert.equal(data.naMotivi['plant_torri'], 'Motivo da scheda precedente');
  assert.notEqual(data.frAnswers['FR.TC.2'].note, 'Circuito a secco');
  const cleared = updateNaReason(revised, 'ct_presente', '');
  assert.equal(collectNaResponses(cleared)[0].reason, '');
  assert.equal(cleared.frAnswers['FR.TC.2'].note, '');
});

test('Fattori e rilievi si modificano alla fonte e seguono il sottocapitolo effettivo', () => {
  const data = createInitialChecklistData();
  data.frAnswers['FR.AF.1'] = { risposta: 'NA', note: '', subValue: 'Dettaglio' };
  data.sez7Answers['A1'] = { risposta: 'NA', rilievoStatoDiFatto: 'Verifica non prevista' };
  assert.equal(collectNaResponses(data).find(row => row.id === 'sez7-A1')?.reportId, '8.1.altri');
  data.sez7Answers['A11'].risposta = 'SI';
  const entries = collectNaResponses(data);
  assert.deepEqual(entries.map(row => [row.targetId, row.step, row.reportId, row.reason]), [
    ['sez7-A1', 2, '8.1.consegna', 'Verifica non prevista'], ['fr-FR.AF.1', 3, '4.FR_AF', '']
  ]);
  const revised = updateNaReason(updateNaReason(data, 'sez7-A1', 'Rete privata'), 'fr-FR.AF.1', 'Accumulo assente');
  assert.equal(revised.sez7Answers['A1'].rilievoStatoDiFatto, 'Rete privata');
  assert.deepEqual(revised.frAnswers['FR.AF.1'], { risposta: 'NA', note: 'Accumulo assente', subValue: 'Dettaglio' });
  assert.equal(data.sez7Answers['A1'].rilievoStatoDiFatto, 'Verifica non prevista');
  assert.equal(data.frAnswers['FR.AF.1'].note, '');
});

test('Le motivazioni delle misure restano legate alla riga dopo il riordino', () => {
  const data = createInitialChecklistData();
  data.filtriRows[0].manutenzioneDocumentata = 'NA';
  data.filtriRows[0].noteAddolcitore = 'Nota generica';
  data.filtriRows[1].manutenzioneDocumentata = 'NA';
  data.ramiMortiRows[0].intercettabileMonte = 'NA';
  const rows = collectNaResponses(data);
  assert.deepEqual(rows.map(row => row.reportId), ['6.2.filters', '6.2.filters', '6.2.branches']);
  assert.ok(rows.every(row => !row.reason));
  const revised = updateNaReason(data, rows[0].id, 'Dispositivo dismesso');
  const reordered = { ...revised, filtriRows: revised.filtriRows.slice().reverse() };
  assert.deepEqual(collectNaResponses(reordered).map(row => row.reason), ['', 'Dispositivo dismesso', '']);
  assert.equal(revised.filtriRows[0].noteAddolcitore, 'Nota generica');
});

test('La verifica TMV distingue checklist, dispositivi e motivazione dell’intero impianto', () => {
  const data = createInitialChecklistData();
  const tmv = data.tmvAudit!;
  tmv.presente = 'SI';
  tmv.checklist['TMV-1'].risposta = 'NA';
  tmv.devices = [{
    id: 'dev1', ubicazione: 'Doccia', tipologia: 'doccia_miscelatore',
    tempAcsMonteC: '', tempAfsMonteC: '', tempMiscelataC: '', lunghezzaTrattoValleM: '',
    valvoleRitegno: 'NA', puliziaFiltri: 'NA', testFailSafe: 'NA', dataUltimaManutenzione: '', note: 'Nota generica'
  }];
  const entries = collectNaResponses(data);
  assert.equal(entries.length, 4);
  assert.ok(entries.every(row => row.reportId === '6.2.tmv' && row.reason === ''));
  const revised = entries.reduce((d, row, i) => updateNaReason(d, row.id, 'Motivo ' + i), data);
  assert.equal(revised.tmvAudit?.checklist['TMV-1'].note, 'Motivo 0');
  assert.equal(revised.naMotivi?.['tmv_dev1_testFailSafe'], 'Motivo 3');
  assert.equal(tmv.checklist['TMV-1'].note, '');
  tmv.presente = 'NA';
  data.naMotivi = { tmv_presente: 'Motivo precedente' };
  assert.deepEqual(collectNaResponses(data).map(row => row.reason), ['Motivo precedente']);
  const absent = updateNaReason(data, 'tmv_presente', 'Nessun miscelatore');
  assert.equal(absent.tmvAudit?.naMotivo, 'Nessun miscelatore');
  assert.equal(absent.naMotivi?.['tmv_presente'], 'Nessun miscelatore');
});

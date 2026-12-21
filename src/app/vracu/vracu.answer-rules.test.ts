import { describe, expect, test } from 'vitest';
import { controlPointKind, measuredAnswers } from './vracu.answer-rules';
import { applySection8AutoRules, createBlankResetChecklistData } from './vracu.logic';
import type { TempMeasurementRow, VracuChecklistData } from './vracu.types';

const temp = (puntoControllo: string, tempAcs: string, tempAfs = '', tempoScorrimento = '60'): TempMeasurementRow =>
  ({ id: puntoControllo, puntoControllo, tempAcs, tempAfs, tempoScorrimento, oraRilievo: '', acsConforme: false, afsConforme: false });

function survey(patch: Partial<VracuChecklistData> = {}): VracuChecklistData {
  const d = createBlankResetChecklistData();
  return { ...d, temperatureRows: [], ricircoloRows: [], altreMisureRows: [], portataRows: [], ramiMortiRows: [], ...patch };
}
const esito = (d: VracuChecklistData, code: string) => measuredAnswers(d).find((a) => a.code === code)?.esito;
const back = (name: string, tempRitorno: string) => ({ id: name, colonnaMontante: name, tempMandata: '60', tempRitorno, esito: '' as const });

describe('Ogni misura risponde solo alla propria domanda', () => {
  test('riconosce terminali, accumuli e ricircolo dal nome del punto', () => {
    const kind = (name: string) => controlPointKind(survey(), temp(name, '50'));
    expect(kind('Lavabo camera 2')).toBe('terminale');
    expect(kind('Bagno vicino al bollitore, doccia')).toBe('terminale');
    expect(kind('Fondo bollitore 1')).toBe('accumulo');
    expect(kind('Ritorno ricircolo colonna B')).toBe('ricircolo');
  });

  test('il ritorno del ricircolo risponde a B8, non alle temperature di erogazione', () => {
    const d = survey({ temperatureRows: [temp('Lavabo', '55')], ricircoloRows: [back('C1', '46')], ricircoloFooter: { ...survey().ricircoloFooter, pompaRicircolo: 'continua' } });
    expect(esito(d, 'B8')).toBe('NO');
    expect(esito(d, 'B6')).toBe('SI');
    expect(esito(d, 'FR.AC.6')).toBe('SI');
  });

  test('B8 riguarda ogni colonna, a pompa in funzione', () => {
    const footer = survey().ricircoloFooter;
    const on = { ...footer, pompaRicircolo: 'continua' as const };
    expect(esito(survey({ ricircoloRows: [back('C1', '53')], ricircoloFooter: on }), 'B8')).toBe('SI');
    expect(esito(survey({ ricircoloRows: [back('C1', '53'), back('C2', '')], ricircoloFooter: on }), 'B8')).toBe('SOSPESO');
    const off = survey({ ricircoloRows: [back('C1', '35')], ricircoloFooter: { ...footer, pompaRicircolo: 'ferma' } });
    expect(esito(off, 'B8')).toBe('SOSPESO');
    expect(esito(off, 'B7')).toBe('NO');
  });

  test('50 °C esatti soddisfano B6 («pari o superiore») ma non provano FR.AC.6 («superiori»)', () => {
    const d = survey({ temperatureRows: [temp('Lavabo', '50')] });
    expect(esito(d, 'B6')).toBe('SI');
    expect(esito(d, 'FR.AC.6')).toBe('SOSPESO');
  });

  test('l’acqua fredda si conferma solo nella stagione calda; il superamento vale sempre', () => {
    const at = (date: string, t: string) => {
      const d = survey({ temperatureRows: [temp('Lavabo', '', t)] });
      return esito({ ...d, general: { ...d.general, dataSopralluogo: date } }, 'FR.AF.5');
    };
    expect(at('2026-01-15', '14')).toBe('SOSPESO');
    expect(at('2026-07-15', '18')).toBe('SI');
    expect(at('2026-01-15', '22')).toBe('NO');
  });

  test('l’accumulo si conferma solo se misurato al fondo di tutti quelli dichiarati', () => {
    const d = survey({ altreMisureRows: [{ grandezza: 'Temperatura al fondo dell’accumulo, punto più freddo (°C)', valoreRilevato: '62', puntoNote: 'Bollitore 1' }] });
    expect(esito(d, 'B5')).toBe('SI');
    expect(esito({ ...d, hotWater: { ...d.hotWater, numeroBollitori: '2' } }, 'B5')).toBe('SOSPESO');
    expect(esito(survey({ temperatureRows: [temp('Bollitore 1', '62')] }), 'B5')).toBe('SOSPESO');
  });

  test('A8 chiede anche il prelievo contemporaneo', () => {
    const flow = (portataContemporanea: string) => survey({ portataRows: [{ id: 'f', terminale: 'Lavabo', linea: 'ACS', portataSingola: '7', portataContemporanea, esito: 'rilevato' }] });
    expect(esito(flow(''), 'A8')).toBe('SOSPESO');
    expect(esito(flow('6'), 'A8')).toBe('SI');
  });

  test('un N.A. con misura di compenso descritta dal tecnico non torna a «NO»', () => {
    const d = survey({ ramiMortiRows: [{ id: 'r', ubicazione: 'Stanza 4', linea: 'ACS', condizione: 'limitato_utilizzo', intercettabileMonte: 'SI' }] });
    expect(applySection8AutoRules(d).updatedData.frAnswers['FR.AC.4'].risposta).toBe('NO');
    d.frAnswers['FR.AC.4'] = { risposta: 'NA', note: 'Flussaggio settimanale registrato.' };
    expect(applySection8AutoRules(d).updatedData.frAnswers['FR.AC.4']).toEqual({ risposta: 'NA', note: 'Flussaggio settimanale registrato.' });
  });
});

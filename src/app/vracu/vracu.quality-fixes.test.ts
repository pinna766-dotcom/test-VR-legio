import { describe, expect, test } from 'vitest';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { createDemoChecklistData, evaluateCrossConsistencyChecks } from './vracu.logic';
import { applyQualityFix, describeChange, qualityFixes, undoQualityFix } from './vracu.quality-fixes';
import type { VracuChecklistData } from './vracu.types';

function withColdAcs(): VracuChecklistData {
  const data = createDemoChecklistData();
  const row = { ...data.temperatureRows[0], puntoControllo: 'Lavabo Camera 1', tempAcs: '42' };
  return {
    ...data,
    temperatureRows: [row, ...data.temperatureRows.slice(1)],
    frAnswers: { ...data.frAnswers, 'FR.AC.6': { risposta: 'SI', note: '' } }
  };
}

describe('correzioni guidate prima della consegna', () => {
  test('propone FR.AC.6 = NO quando le temperature ACS misurate lo contraddicono, mostrando prima e dopo', () => {
    const data = withColdAcs();
    const fix = qualityFixes(data, DEFAULT_ALERT_THRESHOLDS).find(f => f.code === 'COERENZA-ACS-FRAC6');
    expect(fix).toBeDefined();
    expect(fix!.blocking).toBe(true);
    expect(fix!.changes.map(describeChange)).toContain('FR.AC.6: SÌ → NO');
  });

  test('la correzione si applica solo su conferma, risolve il blocco e si può annullare', () => {
    const data = withColdAcs();
    const fix = qualityFixes(data, DEFAULT_ALERT_THRESHOLDS).find(f => f.code === 'COERENZA-ACS-FRAC6')!;
    const fixed = applyQualityFix(data, fix);
    expect(data.frAnswers['FR.AC.6'].risposta).toBe('SI');
    expect(fixed.frAnswers['FR.AC.6'].risposta).toBe('NO');
    expect(fixed.frAnswers['FR.AC.6'].note).toMatch(/50 °C/);
    const after = evaluateCrossConsistencyChecks(fixed, DEFAULT_ALERT_THRESHOLDS);
    expect(after.checks.find(c => c.id === 'cross-acs-frac6')?.status).not.toBe('BLOCCO');
    const undone = undoQualityFix(fixed, fix);
    expect(undone.frAnswers['FR.AC.6']).toEqual(data.frAnswers['FR.AC.6']);
  });

  test('l’annullamento non tocca un campo modificato dal tecnico dopo la correzione', () => {
    const data = withColdAcs();
    const fix = qualityFixes(data, DEFAULT_ALERT_THRESHOLDS).find(f => f.code === 'COERENZA-ACS-FRAC6')!;
    const fixed = applyQualityFix(data, fix);
    const edited = { ...fixed, frAnswers: { ...fixed.frAnswers, 'FR.AC.6': { ...fixed.frAnswers['FR.AC.6'], note: 'Nota del tecnico' } } };
    const undone = undoQualityFix(edited, fix);
    expect(undone.frAnswers['FR.AC.6'].risposta).toBe('SI');
    expect(undone.frAnswers['FR.AC.6'].note).toBe('Nota del tecnico');
  });

  test('non inventa dati: nessuna proposta per GIDI, data del sopralluogo o firme mancanti', () => {
    const data = createDemoChecklistData();
    const empty: VracuChecklistData = {
      ...data,
      general: { ...data.general, dataSopralluogo: '', gidi: { ...data.general.gidi, denominazioneReferente: '' } },
      structure: { ...data.structure, classePriorita: 'CLASSE_A' },
      firme: { ...data.firme, tecnicoFirmaDataUrl: '', tecnicoData: '' }
    };
    const fixes = qualityFixes(empty, DEFAULT_ALERT_THRESHOLDS);
    const paths = fixes.flatMap(f => f.changes.map(c => c.path.join('.')));
    expect(paths.some(p => p.includes('gidi'))).toBe(false);
    expect(paths).not.toContain('general.dataSopralluogo');
    expect(paths).not.toContain('firme.tecnicoData');
  });

  test('copia i nominativi nel riquadro firme senza toccare le firme', () => {
    const data = createDemoChecklistData();
    const blank = { ...data, firme: { ...data.firme, tecnicoNome: '' } };
    const fix = qualityFixes(blank).find(f => f.id === 'qc-firma-tecnico')!;
    const fixed = applyQualityFix(blank, fix);
    expect(fixed.firme.tecnicoNome).toBe(data.general.tecnico.trim());
    expect(fixed.firme.tecnicoFirmaDataUrl).toBe(blank.firme.tecnicoFirmaDataUrl);
  });

  test('impianti assenti: i fattori compilati passano a N.A. con motivazione', () => {
    const data = createDemoChecklistData();
    const conflict: VracuChecklistData = {
      ...data,
      coolingTowers: { ...data.coolingTowers, presente: 'NO' },
      frAnswers: { ...data.frAnswers, 'FR.TC.1': { risposta: 'NO', note: '' } }
    };
    const fix = qualityFixes(conflict).find(f => f.code === 'COERENZA-IMPIANTI-ASSENTI');
    expect(fix).toBeDefined();
    const fixed = applyQualityFix(conflict, fix!);
    expect(fixed.frAnswers['FR.TC.1']).toEqual({ risposta: 'NA', note: 'Torri evaporative non presenti (Sez. 3).' });
  });
});

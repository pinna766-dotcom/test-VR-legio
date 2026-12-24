import { expect, test } from 'vitest';
import { DEFAULT_ALERT_THRESHOLDS } from './vracu.constants';
import { createDemoChecklistData } from './vracu.logic';
import { buildFinalReport } from './vracu.final-report';

function fieldTable(data = createDemoChecklistData()) {
  const blocks = JSON.parse(JSON.stringify(buildFinalReport(data, DEFAULT_ALERT_THRESHOLDS))) as unknown;
  const tables: { headers: string[]; rows: string[][] }[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o['kind'] === 'table') tables.push(o as unknown as { headers: string[]; rows: string[][] });
      Object.values(o).forEach(walk);
    }
  };
  walk(blocks);
  return tables.filter(t => t.headers.includes('CE (µS/cm)'));
}

test('misure di campo: una sola tabella con temperature, cloro, pH e CE', () => {
  const tables = fieldTable();
  expect(tables).toHaveLength(1);
  const [table] = tables;
  expect(table.headers).toEqual(['Punto di misura', 'ACS (°C)', 'AFS (°C)', 'Biossido di cloro residuo (mg/L)', 'pH', 'CE (µS/cm)']);
  const names = table.rows.map(r => r[0]);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'it', { numeric: true, sensitivity: 'base' })));
  expect(JSON.stringify(table)).not.toMatch(/limpida|Torbidità|Scorrimento/);
});

test('misure di campo: lo stesso punto nelle due schede occupa una riga', () => {
  const data = createDemoChecklistData();
  data.disinfectionKinetics = { ...data.disinfectionKinetics!, agenteDisinfettante: 'ipoclorito_sodio' };
  const name = data.temperatureRows.find(r => r.puntoControllo)!.puntoControllo;
  data.disinfettanteRows[0].puntoMisura = ` ${name.toUpperCase()} `;
  const [table] = fieldTable(data);
  expect(table.headers[3]).toBe('Cloro residuo (mg/L)');
  const matching = table.rows.filter(r => r[0].toLowerCase() === name.toLowerCase());
  expect(matching).toHaveLength(1);
  expect(matching[0][3]).not.toBe('—');
  expect(matching[0][1]).not.toBe('—');
});

test('interventi: la tabella di riferimento delle Linee guida segnala la fascia riscontrata', () => {
  const blocks = JSON.stringify(buildFinalReport(createDemoChecklistData(), DEFAULT_ALERT_THRESHOLDS));
  expect(blocks).toContain('"headers":["Legionella (UFC/L)","Intervento richiesto"]');
  expect(blocks.match(/Fascia riscontrata/g)).toHaveLength(1);
});

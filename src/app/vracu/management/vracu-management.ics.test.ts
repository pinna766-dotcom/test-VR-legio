import { expect, test } from 'vitest';
import { buildDeadlinesIcs } from './vracu-management.ics';
import type { DeadlineMonitorItem } from './vracu-management.types';

function item(overrides: Partial<DeadlineMonitorItem> = {}): DeadlineMonitorItem {
  return {
    id: 'scad-1',
    category: 'RIESAME_DVR',
    categoryLabel: 'Riesame VR',
    clientId: 'c1',
    clientName: 'Cliente, Srl',
    facilityId: 'f1',
    facilityName: 'RSA; Villa Rosa',
    title: 'Riesame valutazione del rischio',
    description: 'Riga 1\nRiga 2',
    dueDateIso: '2027-03-31',
    urgency: 'programmata',
    daysRemaining: 100,
    basisType: 'OBBLIGO_NORMATIVO',
    basisReference: 'Linee guida 2015',
    ...overrides
  };
}

test('crea un evento di un giorno con promemoria e testo correttamente protetto', () => {
  const ics = buildDeadlinesIcs([item()], '2026-12-20T10:00:00.000Z');
  expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  expect(ics).toContain('DTSTART;VALUE=DATE:20270331');
  expect(ics).toContain('DTEND;VALUE=DATE:20270401');
  expect(ics).toContain('DTSTAMP:20261220T100000Z');
  expect(ics).toContain('TRIGGER:-P7D');
  expect(ics).toContain('RSA\\; Villa Rosa');
  expect(ics.replace(/\r\n /g, '')).toContain('Cliente: Cliente\\, Srl');
  expect(ics.replace(/\r\n /g, '')).toContain('Riga 1\\nRiga 2');
});

test('salta le scadenze senza data e spezza le righe lunghe', () => {
  const ics = buildDeadlinesIcs([item({ dueDateIso: '' }), item({ id: 'scad-2', title: 'x'.repeat(200), dueDateIso: '2027-12-31' })]);
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  expect(buildDeadlinesIcs([item({ urgency: 'completata' })])).not.toContain('BEGIN:VEVENT');
  expect(ics).toContain('DTEND;VALUE=DATE:20280101');
  for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
});

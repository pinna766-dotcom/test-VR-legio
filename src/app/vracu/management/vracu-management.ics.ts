import type { DeadlineMonitorItem } from './vracu-management.types';

/**
 * Esporta le scadenze del gestionale in formato iCalendar (.ics, RFC 5545),
 * importabile nel calendario del telefono, Google Calendar o Outlook senza altri software.
 * Ogni scadenza diventa un evento di un giorno intero con promemoria 7 giorni prima.
 */

function escapeIcsText(value: string): string {
  return (value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Spezza le righe oltre 75 byte come richiesto da RFC 5545 (continuazione con spazio iniziale). */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n ');
}

function icsDate(iso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return match ? `${match[1]}${match[2]}${match[3]}` : null;
}

function nextDay(yyyymmdd: string): string {
  const date = new Date(Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8) + 1));
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

function icsTimestamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d+/, '').replace(/Z?$/, 'Z');
}

export function buildDeadlinesIcs(items: readonly DeadlineMonitorItem[], nowIso = new Date().toISOString()): string {
  const stamp = icsTimestamp(nowIso.slice(0, 19));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VR Legio//Scadenze Legionella//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Scadenze VR Legio'
  ];
  for (const item of items) {
    const start = icsDate(item.dueDateIso);
    if (!start || item.urgency === 'completata') continue; // senza data o già chiuse
    const description = [
      item.description,
      `Cliente: ${item.clientName}`,
      `Struttura: ${item.facilityName}`,
      item.basisReference ? `Riferimento: ${item.basisReference}` : ''
    ].filter(Boolean).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeIcsText(item.id)}@vr-legio`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${nextDay(start)}`,
      `SUMMARY:${escapeIcsText(`${item.categoryLabel}: ${item.title} — ${item.facilityName}`)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `CATEGORIES:${escapeIcsText(item.categoryLabel)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Tra 7 giorni: ${item.title}`)}`,
      'TRIGGER:-P7D',
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

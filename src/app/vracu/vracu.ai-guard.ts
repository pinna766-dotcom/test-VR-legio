/**
 * Regole di protezione per gli endpoint di generazione testi con IA (server Node).
 *
 * 1. Accesso: per impostazione predefinita gli endpoint rispondono con l'IA solo alle richieste
 *    arrivate dallo stesso computer (loopback) e senza proxy davanti. Così, se l'app viene
 *    pubblicata in rete con GEMINI_API_KEY, nessun estraneo può consumare la chiave.
 *    Per consentire l'accesso remoto (es. dietro un proprio login) impostare VRACU_AI_ALLOW_REMOTE=1.
 * 2. Riservatezza: il nome della struttura del cliente non viene inviato al fornitore IA.
 *    Viene sostituito con un segnaposto e reinserito nel testo restituito.
 */

export const STRUCTURE_PLACEHOLDER = '[STRUTTURA]';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export interface AiRequestInfo {
  remoteAddress?: string | null;
  forwardedFor?: string | string[] | null;
  allowRemoteEnv?: string | null;
}

export function isAiRequestAllowed(info: AiRequestInfo): boolean {
  if (info.allowRemoteEnv === '1' || info.allowRemoteEnv === 'true') return true;
  const forwarded = Array.isArray(info.forwardedFor) ? info.forwardedFor.join(',') : info.forwardedFor;
  if (forwarded && forwarded.trim() !== '') return false;
  return !!info.remoteAddress && LOOPBACK.has(info.remoteAddress);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Sostituisce il nome della struttura con il segnaposto in stringhe e array di stringhe. */
export function maskStructureName<T>(value: T, structureName: string): T {
  const name = (structureName || '').trim();
  if (name.length < 2) return value;
  const pattern = new RegExp(escapeRegExp(name), 'gi');
  const mask = (item: unknown): unknown => {
    if (typeof item === 'string') return item.replace(pattern, STRUCTURE_PLACEHOLDER);
    if (Array.isArray(item)) return item.map(mask);
    return item;
  };
  return mask(value) as T;
}

/** Reinserisce il nome della struttura al posto del segnaposto nel testo restituito dall'IA. */
export function unmaskStructureName(text: string, structureName: string): string {
  const name = (structureName || '').trim();
  if (!name) return text.split(STRUCTURE_PLACEHOLDER).join('la struttura in esame');
  return text.split(STRUCTURE_PLACEHOLDER).join(name);
}

/**
 * Regole di protezione per gli endpoint di generazione testi con IA (server Node).
 *
 * 1. Accesso: per impostazione predefinita gli endpoint rispondono con l'IA solo all'app aperta
 *    su questo stesso computer. Servono insieme: connessione loopback, nessuna intestazione da proxy,
 *    indirizzo (Host e Origin) locale e l'intestazione X-VRACU-Request, che una pagina web
 *    di un altro sito non può inviare. Un proxy locale che non aggiunge alcuna intestazione
 *    e riscrive Host non è riconoscibile: dietro un proxy non impostare GEMINI_API_KEY senza un login.
 *    Per consentire l'accesso remoto (es. dietro un proprio login) impostare VRACU_AI_ALLOW_REMOTE=1.
 * 2. Riservatezza: i dati identificativi registrati nel fascicolo (struttura, indirizzo, persone, recapiti)
 *    non vengono inviati al fornitore IA. Sono sostituiti con segnaposto e reinseriti nel testo restituito.
 *    Un nome scritto solo in una nota libera non è riconoscibile e resta nel testo.
 */
import type { VracuChecklistData } from './vracu.types';

export const STRUCTURE_PLACEHOLDER = '[STRUTTURA]';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const PROXY_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'forwarded', 'via'];

export interface AiRequestInfo {
  remoteAddress?: string | null;
  headers: Record<string, string | string[] | undefined>;
  allowRemoteEnv?: string | null;
}

export function isAiRequestAllowed({ remoteAddress, headers, allowRemoteEnv }: AiRequestInfo): boolean {
  // Vale anche con l'accesso remoto: blocca le richieste fatte partire da pagine di altri siti.
  if (headers['x-vracu-request'] !== '1') return false;
  if (allowRemoteEnv === '1' || allowRemoteEnv === 'true') return true;
  if (PROXY_HEADERS.some((name) => headers[name] !== undefined)) return false;
  if (!remoteAddress || !LOOPBACK.has(remoteAddress)) return false;
  if (!LOCAL_HOST.test(String(headers['host'] ?? ''))) return false;
  const origin = headers['origin'];
  return origin === undefined || LOCAL_HOST.test(String(origin).replace(/^https?:\/\//i, ''));
}

/** Un dato del fascicolo da non inviare al fornitore IA e il segnaposto che lo sostituisce. */
export interface PrivateTerm {
  placeholder: string;
  value: string;
}

/** Dati identificativi registrati nel fascicolo. */
export function privateTerms(data: VracuChecklistData): PrivateTerm[] {
  const g = data.general;
  const terms: PrivateTerm[] = [
    { placeholder: STRUCTURE_PLACEHOLDER, value: g.denominazione },
    { placeholder: '[INDIRIZZO]', value: g.indirizzoCompleto },
    { placeholder: '[COMMITTENTE]', value: g.committente },
    { placeholder: '[REFERENTE]', value: g.referente },
    { placeholder: '[TECNICO]', value: g.tecnico },
    { placeholder: '[GIDI]', value: g.gidi?.denominazioneReferente },
    { placeholder: '[RECAPITO]', value: g.gidi?.recapito },
    { placeholder: '[EMAIL]', value: g.gidi?.emailPec },
    { placeholder: '[CODICE_FISCALE]', value: g.gidi?.cfPiva },
    { placeholder: '[FIRMA_TECNICO]', value: data.firme?.tecnicoNome },
    { placeholder: '[FIRMA_REFERENTE]', value: data.firme?.referenteNome }
  ];
  return cleanTerms(terms);
}

/** Tiene solo i termini validi: i dati arrivano al server dal corpo della richiesta. */
export function cleanTerms(raw: unknown): PrivateTerm[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is PrivateTerm => typeof t?.placeholder === 'string' && /^\[[A-Z_]+\]$/.test(t.placeholder) && typeof t.value === 'string')
    .map((t) => ({ placeholder: t.placeholder, value: t.value.trim() }))
    .filter((t) => t.value.length >= 2);
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').toLowerCase();

/** Sostituisce i termini riservati nelle stringhe, anche dentro array e oggetti. */
export function maskPrivateTerms<T>(value: T, terms: PrivateTerm[]): T {
  if (!terms.length) return value;
  const placeholders = new Map<string, string>();
  for (const t of terms) if (!placeholders.has(normalize(t.value))) placeholders.set(normalize(t.value), t.placeholder);
  // Un solo passaggio, dal termine più lungo: un nome contenuto in un altro non lo spezza.
  const alternatives = [...placeholders.keys()]
    .sort((a, b) => b.length - a.length)
    .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const mask = (item: unknown): unknown => {
    if (typeof item === 'string') return item.replace(pattern, (found) => placeholders.get(normalize(found)) ?? STRUCTURE_PLACEHOLDER);
    if (Array.isArray(item)) return item.map(mask);
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([k, v]) => [k, mask(v)]));
    return item;
  };
  return mask(value) as T;
}

/** Reinserisce i dati riservati al posto dei segnaposto nel testo restituito dall'IA. */
export function unmaskPrivateTerms(text: string, terms: PrivateTerm[]): string {
  const values = new Map<string, string>();
  for (const t of terms) if (!values.has(t.placeholder)) values.set(t.placeholder, t.value);
  return text.replace(/\[[A-Z_]+\]/g, (found) =>
    values.get(found) ?? (found === STRUCTURE_PLACEHOLDER ? 'la struttura in esame' : found));
}

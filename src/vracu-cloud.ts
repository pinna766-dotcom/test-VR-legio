import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type * as sqlite from 'node:sqlite';
import { promisify } from 'node:util';
import express, { Request } from 'express';

const deriveKey = promisify(scrypt);
const sessionCookie = '__Host-vracu_session';
const sessionDuration = 7 * 24 * 60 * 60 * 1000;
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'strict' as const, path: '/' };
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

function sessionToken(req: Request): string {
  const match = req.headers.cookie?.match(/(?:^|;\s*)__Host-vracu_session=([a-f0-9]{64})(?=;|$)/);
  return match?.[1] ?? '';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

interface SurveyRow {
  id: string;
  payload: string | null;
  revision: number;
  updated_at: string;
  operation_id: string;
  operation_hash: string;
}

export function createVracuCloudRouter(
  usersJson = process.env['VRACU_CLOUD_USERS'],
  databasePath = process.env['VRACU_DB_PATH']
): express.Router {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  if (!usersJson) {
    router.use((_req, res) => {
      res.status(503).json({ success: false, error: 'Archivio cloud non configurato' });
    });
    return router;
  }

  const configured: unknown = JSON.parse(usersJson);
  if (!isObject(configured) || Object.keys(configured).length === 0 || !databasePath || databasePath === ':memory:') {
    throw new Error('Configura VRACU_CLOUD_USERS e un percorso persistente in VRACU_DB_PATH.');
  }
  const users = new Map<string, { salt: Buffer; key: Buffer }>();
  for (const [account, encoded] of Object.entries(configured)) {
    const credential = typeof encoded === 'string' && /^([a-f0-9]{32}):([a-f0-9]{128})$/.exec(encoded);
    if (!credential || !/^[a-zA-Z0-9_.@-]{1,100}$/.test(account)) {
      throw new Error('Credenziali VRACU non valide. Usa il formato sale:hash scrypt indicato nella guida.');
    }
    users.set(account, { salt: Buffer.from(credential[1], 'hex'), key: Buffer.from(credential[2], 'hex') });
  }

  const path = resolve(databasePath);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  closeSync(openSync(path, 'a', 0o600));
  // Keep the node: prefix through Angular’s server bundler.
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof sqlite;
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS surveys (
      owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT, revision INTEGER NOT NULL,
      updated_at TEXT NOT NULL, operation_id TEXT NOT NULL, operation_hash TEXT NOT NULL,
      PRIMARY KEY (owner, id)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL
    );
  `);

  const getSurvey = db.prepare('SELECT * FROM surveys WHERE owner = ? AND id = ?');
  const listSurveys = db.prepare('SELECT * FROM surveys WHERE owner = ? AND payload IS NOT NULL ORDER BY updated_at DESC');
  const writeSurvey = db.prepare(`
    INSERT INTO surveys (owner, id, payload, revision, updated_at, operation_id, operation_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (owner, id) DO UPDATE SET payload = excluded.payload, revision = excluded.revision,
      updated_at = excluded.updated_at, operation_id = excluded.operation_id, operation_hash = excluded.operation_hash
  `);
  const lookupSession = db.prepare('SELECT owner FROM sessions WHERE token_hash = ? AND expires > ?');
  const removeSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const removeExpiredSessions = db.prepare('DELETE FROM sessions WHERE expires <= ?');
  const insertSession = db.prepare('INSERT INTO sessions (token_hash, owner, expires) VALUES (?, ?, ?)');

  function currentAccount(req: Request): string {
    const token = sessionToken(req);
    const owner = token ? lookupSession.get(digest(token), Date.now())?.['owner'] : '';
    return typeof owner === 'string' && users.has(owner) ? owner : '';
  }

  router.use((req, res, next) => {
    if (['POST', 'PUT', 'DELETE'].includes(req.method) && req.get('X-VRACU-Request') !== '1') {
      res.status(403).json({ success: false, error: 'Richiesta cloud non autorizzata' });
      return;
    }
    next();
  });

  const loginAttempts = new Map<string, { count: number; until: number }>();
  const loginWindow = 15 * 60 * 1000;
  let activeLogins = 0;
  router.get('/session', (req, res) => {
    res.json({ account: currentAccount(req) || null });
  });
  router.post('/session', express.json({ limit: '4kb' }), async (req, res) => {
    const account = text(req.body?.account);
    const password = text(req.body?.password);
    const now = Date.now();
    const ip = req.ip ?? 'unknown';
    for (const [key, attempt] of loginAttempts) {
      if (attempt.until <= now) loginAttempts.delete(key);
    }
    const attempt = loginAttempts.get(ip) ?? { count: 0, until: now + loginWindow };
    if (attempt.count >= 12 || activeLogins >= 4 || loginAttempts.size >= 4096) {
      res.status(429).json({ success: false, error: 'Troppi tentativi. Riprova tra qualche minuto.' });
      return;
    }
    attempt.count++;
    loginAttempts.set(ip, attempt);
    if (!password || password.length > 256) {
      res.status(401).json({ success: false, error: 'Credenziali non valide' });
      return;
    }
    const credential = users.get(account);
    activeLogins++;
    try {
      const provided = await deriveKey(password, credential?.salt ?? Buffer.alloc(16), 64) as Buffer;
      if (!credential || !timingSafeEqual(provided, credential.key)) {
        res.status(401).json({ success: false, error: 'Credenziali non valide' });
        return;
      }
    } finally {
      activeLogins--;
    }

    const token = randomBytes(32).toString('hex');
    const previous = sessionToken(req);
    if (previous) removeSession.run(digest(previous));
    removeExpiredSessions.run(now);
    insertSession.run(digest(token), account, now + sessionDuration);
    loginAttempts.delete(ip);
    res.cookie(sessionCookie, token, { ...cookieOptions, maxAge: sessionDuration }).json({ account });
  });
  router.delete('/session', (req, res) => {
    const token = sessionToken(req);
    if (token) removeSession.run(digest(token));
    res.clearCookie(sessionCookie, cookieOptions).status(204).end();
  });

  router.use('/surveys', (req, res, next) => {
    const account = currentAccount(req);
    if (!account || req.get('X-VRACU-Account') !== account) {
      res.status(401).json({ success: false, error: 'Accedi all’archivio cloud con il tuo account' });
      return;
    }
    res.locals['account'] = account;
    next();
  });

  router.get('/surveys', (_req, res) => {
    const rows = listSurveys.all(res.locals['account']) as unknown as SurveyRow[];
    const surveys = rows.map((row) => {
      const survey = JSON.parse(row.payload!);
      return {
        id: row.id,
        revision: row.revision,
        denominazione: text(survey.general.denominazione) || 'Sopralluogo senza nome',
        indirizzoCompleto: text(survey.general.indirizzoCompleto),
        committente: text(survey.general.committente),
        tecnico: text(survey.general.tecnico),
        dataSopralluogo: text(survey.general.dataSopralluogo),
        lastSavedTimestamp: row.updated_at,
        summary: `AFS: ${text(survey.general.circuitoValutazione) || 'Acquedotto'} · ${text(survey.structure?.tipologia) || 'Struttura'}`
      };
    });
    res.json({ success: true, count: surveys.length, surveys });
  });
  router.get('/surveys/:id', (req, res) => {
    const row = getSurvey.get(res.locals['account'], req.params.id) as SurveyRow | undefined;
    if (!row?.payload) {
      res.status(404).json({ success: false, deleted: !!row, error: 'Sopralluogo non trovato nel cloud' });
      return;
    }
    res.json({ success: true, survey: JSON.parse(row.payload), revision: row.revision });
  });

  function changeSurvey(owner: string, id: string, base: number, operation: string, survey: Record<string, unknown> | null) {
    const hash = digest(JSON.stringify([base, survey]));
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = getSurvey.get(owner, id) as SurveyRow | undefined;
      let result: { revision: number; timestamp: string } | { conflict: true };
      if (current?.operation_id === operation && current.operation_hash === hash) {
        result = { revision: current.revision, timestamp: current.updated_at };
      } else if (base !== (current?.revision ?? 0) || current?.operation_id === operation) {
        result = { conflict: true };
      } else {
        const revision = base + 1;
        const timestamp = new Date().toISOString();
        const payload = survey ? JSON.stringify({ ...survey, id, surveyId: id }) : null;
        writeSurvey.run(owner, id, payload, revision, timestamp, operation, hash);
        result = { revision, timestamp };
      }
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const change: express.RequestHandler<{ id: string }> = (req, res) => {
    const { id } = req.params;
    const baseRevision: unknown = req.body?.baseRevision;
    const operationId = text(req.body?.operationId);
    const survey: unknown = req.method === 'DELETE' ? null : req.body?.survey;
    if (!id || id.length > 200 || typeof baseRevision !== 'number' || !Number.isSafeInteger(baseRevision) ||
        baseRevision < 0 || baseRevision >= Number.MAX_SAFE_INTEGER ||
        !/^[a-zA-Z0-9_-]{1,160}$/.test(operationId) ||
        (req.method !== 'DELETE' && (!isObject(survey) || !isObject(survey['general']) || !isObject(survey['frAnswers'])))) {
      res.status(400).json({ success: false, error: 'Dati del sopralluogo o revisione non validi' });
      return;
    }
    const result = changeSurvey(res.locals['account'], id, baseRevision, operationId, isObject(survey) ? survey : null);
    if ('conflict' in result) {
      res.status(409).json({
        success: false, conflict: true,
        error: 'Il fascicolo cloud è cambiato. La copia locale è conservata. Apri la versione cloud come copia per confrontarle.'
      });
      return;
    }
    res.json({ success: true, id, ...result });
  };
  router.put('/surveys/:id', express.json({ limit: '50mb' }), change);
  router.delete('/surveys/:id', express.json({ limit: '4kb' }), change);
  router.post('/surveys', (_req, res) => {
    res.status(409).json({ success: false, error: 'Aggiorna l’app per sincronizzare con l’archivio cloud.' });
  });

  return router;
}

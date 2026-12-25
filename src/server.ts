import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import {basename, join} from 'node:path';
import {createVracuCloudRouter} from './vracu-cloud';
import { cleanTerms, isAiRequestAllowed, maskPrivateTerms, unmaskPrivateTerms } from './app/vracu/vracu.ai-guard';
import { capitolo5Prompt, statoDiFattoPrompt } from './app/vracu/vracu.ai-prompts';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

const cloud = createVracuCloudRouter();
app.use(/^\/api(?=\/(?:session|surveys)(?:\/|$))/, cloud);
app.use('/api/ai', express.json({ limit: '1mb' }));

/** True se questa richiesta può usare il fornitore IA (vedi vracu.ai-guard.ts). */
function aiAllowed(req: express.Request): boolean {
  return isAiRequestAllowed({
    remoteAddress: req.socket.remoteAddress,
    headers: req.headers,
    allowRemoteEnv: process.env['VRACU_AI_ALLOW_REMOTE']
  });
}

/** Rielabora con l'IA il testo di base contenuto in `field`; senza IA lo restituisce com'è. */
function aiTextHandler(field: string, buildPrompt: (body: Record<string, unknown>) => string): express.RequestHandler {
  return async (req, res) => {
    const { termini, ...body } = (req.body || {}) as Record<string, unknown>;
    const baseText = typeof body[field] === 'string' ? body[field] : '';
    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey || !baseText.trim() || !aiAllowed(req)) {
      res.json({ success: true, text: baseText, source: 'deterministic' });
      return;
    }
    try {
      // I dati identificativi del cliente non vengono inviati al fornitore IA.
      const terms = cleanTerms(termini);
      const response = await new GoogleGenAI({ apiKey }).models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: buildPrompt(maskPrivateTerms(body, terms))
      });
      const aiText = response.text?.trim();
      res.json(aiText
        ? { success: true, text: unmaskPrivateTerms(aiText, terms), source: 'ai' }
        : { success: true, text: baseText, source: 'deterministic' });
    } catch (err: unknown) {
      console.warn(`Gemini ${req.path} fallback to deterministic:`, err);
      res.json({ success: true, text: baseText, source: 'deterministic_fallback' });
    }
  };
}

// --- AI GENERATION ENDPOINTS (@google/genai) FOR § 8.1 STATO DI FATTO AND CAPITOLO 5 ---
app.post('/api/ai/generate-stato-di-fatto', aiTextHandler('deterministicParagraph', statoDiFattoPrompt));
app.post('/api/ai/generate-capitolo-5', aiTextHandler('deterministicText', capitolo5Prompt));

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
    setHeaders: (res, path) => {
      if (['index.html', 'index.csr.html', 'sw.js', 'ngsw-worker.js', 'ngsw.json', 'manifest.webmanifest'].includes(basename(path))) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  const server = app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    const address = server.address();
    console.log(`Node Express server listening on http://localhost:${typeof address === 'object' && address ? address.port : port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);

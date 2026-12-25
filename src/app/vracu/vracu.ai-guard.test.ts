import { expect, test } from 'vitest';
import { cleanTerms, isAiRequestAllowed, maskPrivateTerms, privateTerms, STRUCTURE_PLACEHOLDER, unmaskPrivateTerms } from './vracu.ai-guard';
import { statoDiFattoPrompt } from './vracu.ai-prompts';
import { buildComponentStatoDiFattoContext, createDemoChecklistData } from './vracu.logic';
import { VRACU_SCHEMA } from './vracu.constants';

const local = { host: 'localhost:4000', 'x-vracu-request': '1' };

test('IA consentita solo all’app aperta su questo computer, salvo autorizzazione esplicita', () => {
  const allowed = (remoteAddress: string | undefined, headers = {}, allowRemoteEnv?: string) =>
    isAiRequestAllowed({ remoteAddress, headers: { ...local, ...headers }, allowRemoteEnv });
  expect(allowed('127.0.0.1')).toBe(true);
  expect(allowed('::1', { host: '[::1]:4000', origin: 'http://[::1]:4000' })).toBe(true);
  expect(allowed('127.0.0.1', { origin: 'http://localhost:4000' })).toBe(true);
  expect(allowed('203.0.113.5')).toBe(false);
  expect(allowed(undefined)).toBe(false);
  for (const name of ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'forwarded', 'via']) {
    expect(allowed('127.0.0.1', { [name]: '203.0.113.5' }), name).toBe(false);
  }
  expect(allowed('127.0.0.1', { host: 'vracu.example.org' })).toBe(false);
  expect(allowed('127.0.0.1', { host: 'localhost.example.org' })).toBe(false);
  expect(allowed('127.0.0.1', { origin: 'https://example.org' })).toBe(false);
  expect(allowed('203.0.113.5', { host: 'vracu.example.org' }, '1')).toBe(true);
});

test('una pagina di un altro sito non può far partire richieste IA', () => {
  expect(isAiRequestAllowed({ remoteAddress: '127.0.0.1', headers: { host: 'localhost:4000' } })).toBe(false);
  expect(isAiRequestAllowed({ remoteAddress: '127.0.0.1', headers: { host: 'localhost:4000' }, allowRemoteEnv: '1' })).toBe(false);
});

test('i dati riservati sono mascherati anche dentro oggetti e tornano nel testo', () => {
  const terms = cleanTerms([
    { placeholder: STRUCTURE_PLACEHOLDER, value: 'RSA Villa (Rosa)' },
    { placeholder: '[COMMITTENTE]', value: 'RSA Villa (Rosa) S.r.l.' },
    { placeholder: '[TECNICO]', value: 'Rossi' },
    { placeholder: 'non valido', value: 'x y' }
  ]);
  expect(terms).toHaveLength(3);
  const masked = maskPrivateTerms({ items: [{ note: 'RSA  VILLA (ROSA), sig. Rossi' }], altro: 'RSA Villa (Rosa) S.r.l. e tubi Rossini' }, terms);
  expect(masked).toEqual({ items: [{ note: '[STRUTTURA], sig. [TECNICO]' }], altro: '[COMMITTENTE] e tubi Rossini' });
  expect(unmaskPrivateTerms('Presso [STRUTTURA], [TECNICO] [ALTRO]', terms)).toBe('Presso RSA Villa (Rosa), Rossi [ALTRO]');
  expect(unmaskPrivateTerms('Presso [STRUTTURA]', [])).toBe('Presso la struttura in esame');
});

test('le istruzioni per Gemini contengono i rilievi leggibili e nessun dato identificativo', () => {
  const data = createDemoChecklistData();
  const g = data.general;
  const secret = `${g.denominazione}, ${g.indirizzoCompleto}, ${g.gidi.denominazioneReferente}`;
  for (const a of Object.values(data.frAnswers)) Object.assign(a, { risposta: 'NO', note: `nota FR ${secret}` });
  for (const a of Object.values(data.sez7Answers)) Object.assign(a, { risposta: 'NO', rilievoStatoDiFatto: `rilievo ${secret}` });
  for (const r of data.portataRows) r.terminale = `doccia ${secret}`;
  const terms = privateTerms(data);
  for (const { id } of VRACU_SCHEMA.section9) {
    const ctx = buildComponentStatoDiFattoContext(data, id);
    const prompt = statoDiFattoPrompt(maskPrivateTerms({ ...ctx, esitoLabel: 'rilevato', strutturaTipologia: 'rsa' }, terms));
    expect(prompt).not.toMatch(/\[object Object\]|undefined/);
    expect(prompt).toContain(ctx.fattoriFrCorrelati);
    for (const value of [g.denominazione, g.indirizzoCompleto, g.gidi.denominazioneReferente]) {
      expect(prompt.toLowerCase(), id).not.toContain(value.toLowerCase());
    }
    for (const x of ctx.sez7NoItems) expect(prompt).toContain(`${x.cod} ${x.domanda}: rilievo [STRUTTURA]`);
    for (const x of ctx.frNoItems) expect(prompt).toContain(`${x.code} ${x.label}: nota FR [STRUTTURA]`);
    if (id === 'portata') expect(prompt).toContain('terminale doccia [STRUTTURA]');
  }
});

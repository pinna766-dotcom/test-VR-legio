import { expect, test } from 'vitest';
import { findRevisionByFileHash, sha256Hex, type IssuedSurveyRevision } from './vracu-workflow';

const encoder = new TextEncoder();

function revision(number: number, word: string, pdf: string, withHashes: Partial<IssuedSurveyRevision> = {}): IssuedSurveyRevision {
  return {
    id: `rev-${number}`,
    number,
    issuedAt: `2026-12-0${number}T10:00:00.000Z`,
    technician: 'Tecnico',
    ruleset: 'test',
    thresholds: {} as IssuedSurveyRevision['thresholds'],
    checks: [],
    snapshot: {} as IssuedSurveyRevision['snapshot'],
    wordBase64: btoa(word),
    pdfBase64: btoa(pdf),
    ...withHashes
  };
}

test('sha256Hex calcola l’impronta standard', async () => {
  expect(await sha256Hex(encoder.encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('trova la revisione dal file PDF o Word, anche senza impronte salvate', async () => {
  const revisions = [revision(1, 'word-1', 'pdf-1'), revision(2, 'word-2', 'pdf-2', { pdfSha256: await sha256Hex(encoder.encode('pdf-2')) })];
  const pdfMatch = await findRevisionByFileHash(revisions, await sha256Hex(encoder.encode('pdf-2')));
  expect(pdfMatch?.revision.number).toBe(2);
  expect(pdfMatch?.kind).toBe('PDF');
  const wordMatch = await findRevisionByFileHash(revisions, await sha256Hex(encoder.encode('word-1')));
  expect(wordMatch?.revision.number).toBe(1);
  expect(wordMatch?.kind).toBe('Word');
});

test('un file modificato non corrisponde a nessuna revisione', async () => {
  const revisions = [revision(1, 'word-1', 'pdf-1')];
  expect(await findRevisionByFileHash(revisions, await sha256Hex(encoder.encode('pdf-1 modificato')))).toBeNull();
});

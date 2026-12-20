import { expect, test } from 'vitest';
import { isAiRequestAllowed, maskStructureName, STRUCTURE_PLACEHOLDER, unmaskStructureName } from './vracu.ai-guard';

test('IA consentita solo da questo computer, salvo autorizzazione esplicita', () => {
  expect(isAiRequestAllowed({ remoteAddress: '127.0.0.1' })).toBe(true);
  expect(isAiRequestAllowed({ remoteAddress: '::1' })).toBe(true);
  expect(isAiRequestAllowed({ remoteAddress: '203.0.113.5' })).toBe(false);
  expect(isAiRequestAllowed({ remoteAddress: '127.0.0.1', forwardedFor: '203.0.113.5' })).toBe(false);
  expect(isAiRequestAllowed({ remoteAddress: undefined })).toBe(false);
  expect(isAiRequestAllowed({ remoteAddress: '203.0.113.5', allowRemoteEnv: '1' })).toBe(true);
});

test('il nome della struttura non esce verso il fornitore IA e torna nel testo', () => {
  const name = 'RSA Villa (Rosa)';
  const masked = maskStructureName(['Rubinetto RSA VILLA (ROSA) piano 1', 'altro'], name);
  expect(masked[0]).toBe(`Rubinetto ${STRUCTURE_PLACEHOLDER} piano 1`);
  expect(masked.join(' ')).not.toMatch(/villa/i);
  expect(unmaskStructureName(`Presso ${STRUCTURE_PLACEHOLDER} si rileva`, name)).toBe('Presso RSA Villa (Rosa) si rileva');
  expect(unmaskStructureName(`Presso ${STRUCTURE_PLACEHOLDER}`, '')).toBe('Presso la struttura in esame');
});

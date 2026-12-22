import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Versione dell'app ricavata da Git, senza numeri da aggiornare a mano: «v48-3f2a».
 * - 48 è il numero di modifiche applicate a main. Su un ramo non ancora unito è il numero
 *   che la modifica avrà dopo l'unione.
 * - 3f2a dipende solo dal contenuto dei file: distingue due rami con lo stesso numero.
 * - «+» indica modifiche ai file non ancora registrate in Git.
 */
export function appVersion(cwd = root, now = new Date()) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const attempt = (...args) => { try { return git(...args); } catch { return null; } };
  const italianDate = iso => iso.split('-').reverse().join('/');

  // Uno ZIP del codice estratto dentro un altro repository non deve prenderne la versione.
  const tree = attempt('rev-parse', '--show-prefix') === '' ? attempt('rev-parse', 'HEAD^{tree}') : null;
  if (!tree) {
    const stamp = now.toISOString().slice(0, 16);
    return { label: `build ${stamp.slice(2, 16).replace(/\D/g, '')}`, date: italianDate(stamp.slice(0, 10)) };
  }
  const count = ref => Number(git('rev-list', '--count', '--first-parent', ref));
  let number = null;
  if (git('rev-parse', '--is-shallow-repository') === 'false') {
    const main = ['origin/main', 'main'].find(ref => attempt('rev-parse', '--verify', '--quiet', ref));
    const base = main && attempt('merge-base', 'HEAD', main);
    number = !base || base === git('rev-parse', 'HEAD') ? count('HEAD') : count(base) + 1;
  }
  const code = tree.slice(0, 4);
  const changed = git('status', '--porcelain') ? '+' : '';
  return { label: `${number ? `v${number}-${code}` : `v-${code}`}${changed}`, date: italianDate(git('log', '-1', '--format=%cs')) };
}

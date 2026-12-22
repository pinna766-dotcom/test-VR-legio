import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appVersion } from './app-version.mjs';

const version = appVersion();
console.log(`Versione dell'app: ${version.label} (${version.date})`);
const { status, error } = spawnSync(process.execPath, [
  fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url)), 'build',
  '--define', `APP_VERSION_LABEL=${JSON.stringify(version.label)}`,
  '--define', `APP_VERSION_DATE=${JSON.stringify(version.date)}`,
  ...process.argv.slice(2)
], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'inherit' });
if (error) throw error;
process.exit(status ?? 1);

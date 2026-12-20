import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const browser = new URL('../dist/app/browser/', import.meta.url);
const assets = (await readdir(browser)).filter(file => /\.(?:css|js)$/.test(file) && file !== 'sw.js').sort();
if (!assets.some(file => file.endsWith('.js'))) throw new Error('Bundle browser mancante.');
const filenames = ['index.html', ...assets, 'assets/fonts/Inter-Regular.ttf', 'assets/fonts/Inter-Bold.ttf', 'assets/fonts/Inter-Italic.ttf',
  'assets/fonts/SourceSerif4-Regular.ttf', 'assets/fonts/SourceSerif4-Bold.ttf', 'assets/fonts/SourceSerif4-Italic.ttf',
  'assets/fonts/material-icons.woff2'];
const hash = createHash('sha256');
for (const filename of filenames) hash.update(await readFile(new URL(filename, browser)));
const revision = hash.digest('hex').slice(0, 16);
const worker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
await writeFile(new URL('sw.js', browser),
  worker.replace("'vracu-cache-v2'", JSON.stringify(`vracu-cache-${revision}`))
    .replace('/* build assets */', filenames.slice(1).map(filename => JSON.stringify('/' + filename) + ',').join('\n')));

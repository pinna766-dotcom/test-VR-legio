import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const angularRequire = createRequire(require.resolve('@angular/build/package.json'));
const docxRequire = createRequire(require.resolve('docx'));
const { build } = angularRequire('esbuild');
const { strToU8, zipSync } = docxRequire('fflate');
const browser = new URL('../dist/app/browser/', import.meta.url);
const index = await readFile(new URL('index.csr.html', browser), 'utf8');
const entry = index.match(/<script\b[^>]*\bsrc="(main[^"]*\.js)"[^>]*>/)?.[1];
const stylesheet = index.match(/<link\b[^>]*\bhref="(styles[^"]*\.css)"[^>]*>/)?.[1];

if (!entry || !stylesheet) {
  throw new Error('Il build Angular non contiene gli ingressi JavaScript e CSS attesi.');
}

const fontTypes = new Map([
  ['ttf', 'font/ttf'],
  ['woff', 'font/woff'],
  ['woff2', 'font/woff2']
]);
const dataUrls = new Map();

async function inlineAsset(path, type) {
  const asset = new URL(path.replace(/^\//, ''), browser);
  if (!asset.href.startsWith(browser.href)) {
    throw new Error(`Risorsa non inclusa nel build locale: ${path}`);
  }
  if (!dataUrls.has(asset.href)) {
    const bytes = await readFile(asset);
    dataUrls.set(asset.href, `data:${type};base64,${bytes.toString('base64')}`);
  }
  return dataUrls.get(asset.href);
}

let styles = await readFile(new URL(stylesheet, browser), 'utf8');
const fontUrls = new Map();
for (const match of styles.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/g)) {
  const path = match[1] || match[2] || match[3];
  if (path.startsWith('data:')) continue;
  const type = fontTypes.get(path.split('.').at(-1));
  if (!type) throw new Error(`Risorsa CSS non gestita: ${path}`);
  fontUrls.set(match[0], `url("${await inlineAsset(path, type)}")`);
}
for (const [url, embedded] of fontUrls) {
  styles = styles.replaceAll(url, embedded);
}

const bundle = await build({
  entryPoints: [fileURLToPath(new URL(entry, browser))],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'chrome120',
  minify: true,
  write: false,
  supported: { 'inline-script': true }
});

let script = bundle.outputFiles[0].text;
for (const family of ['Inter', 'SourceSerif4']) {
  for (const face of ['Regular', 'Bold', 'Italic']) {
    const path = `/assets/fonts/${family}-${face}.ttf`;
    script = script.replaceAll(path, await inlineAsset(path, 'font/ttf'));
  }
}
if (/<\/script/i.test(script) || /<\/style/i.test(styles)) {
  throw new Error('Il bundle contiene un tag di chiusura incompatibile con HTML incorporato.');
}

const icon = await inlineAsset('icon.svg', 'image/svg+xml');
const appFile = 'vr-legio.html';
const zipFile = 'vr-legio.zip';
const app = `<!doctype html>
<html lang="it" data-vr-legio-html>
<head>
  <meta charset="utf-8">
  <base href="./">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#051e30">
  <title>VR Legio — Versione HTML</title>
  <link rel="icon" href="${icon}">
  <style>${styles}</style>
</head>
<body>
  <app-root></app-root>
  <noscript>Per avviare VR Legio, attiva JavaScript nel browser.</noscript>
  <script>${script}</script>
</body>
</html>
`;

const instructions = `VR Legio — App HTML offline

1. Estrai tutti i file dello ZIP in una cartella.
2. Apri VR-Legio.html con Chrome.
3. Per provare l’app, scegli Strumenti → Carica Dati Demo (RSA).

Puoi compilare sopralluoghi ed esportare Word, PDF e JSON senza connessione.
L’app salva i dati nel browser. Per una copia di sicurezza, scegli
Strumenti → Esporta JSON. Puoi poi recuperarla con Strumenti → Importa JSON.
`;

const downloadPage = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Scarica VR Legio</title>
  <link rel="icon" href="${icon}">
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.25rem;
      box-sizing: border-box; background: #edf4f8; color: #172a37; font: 1rem/1.6 system-ui, sans-serif; }
    main { background: white; border: 1px solid #cbd9e2; border-radius: 1rem; padding: clamp(1.5rem, 5vw, 3rem);
      box-shadow: 0 1rem 3rem #05283a12; max-width: 32rem; width: 100%; box-sizing: border-box; }
    h1 { margin: 0; font-size: clamp(1.75rem, 6vw, 2.5rem); line-height: 1.15; color: #082f49; }
    a { color: #075985; text-underline-offset: .2em; }
    .download { display: inline-block; background: #075985; color: white; font-weight: 650; text-decoration: none;
      padding: .75rem 1.25rem; border-radius: .5rem; }
    .download:hover { background: #082f49; }
    .downloads { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1rem; }
  </style>
</head>
<body>
  <main>
    <h1>VR Legio offline</h1>
    <p>Apri il file HTML con Chrome per compilare il sopralluogo ed esportare la relazione Word anche senza connessione. Se scarichi lo ZIP, estrailo prima di aprire il file.</p>
    <div class="downloads">
      <a class="download" href="./${zipFile}" download="VR-Legio.zip">Scarica VR Legio ZIP</a>
      <a href="./${appFile}" download="VR-Legio.html">Scarica VR Legio HTML</a>
    </div>
    <p>I sopralluoghi restano nel browser. Usa <strong>Esporta JSON</strong> per conservarne una copia o trasferirli.</p>
    <a href="./">Torna alla demo online</a>
  </main>
</body>
</html>
`;

await writeFile(new URL(appFile, browser), app, 'utf8');
await writeFile(new URL(zipFile, browser), zipSync({
  'VR-Legio.html': strToU8(app),
  'LEGGIMI.txt': strToU8(instructions)
}));
await writeFile(new URL('versione-html.html', browser), downloadPage, 'utf8');
console.log(`Versione HTML e ZIP pronti in ${fileURLToPath(browser)}`);

import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const input = new URL('../dist/app/browser/', import.meta.url);
const output = new URL('../dist/VR-Legio-Offline/', import.meta.url);
const app = new URL('app/', output);
const index = await readFile(new URL('index.csr.html', input), 'utf8');
if (!index.includes('<app-root') || !index.includes("navigator.serviceWorker.register('/sw.js'")) {
  throw new Error('Formato della build non riconosciuto; controlla la pagina Angular prima di creare il pacchetto.');
}
const offlineIndex = index
  .replace(/<html(?=\s|>)/, '<html data-vr-local')
  .replace(/<script>\s*if \('serviceWorker' in navigator\)[\s\S]*?<\/script>/, '')
  .replaceAll(' media="print" onload="this.media=\'all\'"', '');
if (!offlineIndex.includes('data-vr-local') || offlineIndex.includes('navigator.serviceWorker.register') || offlineIndex.includes(' onload=')) {
  throw new Error('Impossibile preparare una pagina locale senza script inline.');
}
await mkdir(app, { recursive: true });
for (const name of await readdir(input)) {
  if (name !== 'sw.js' && /\.(?:js|css|png|ico|svg|webmanifest)$/.test(name)) {
    await cp(new URL(name, input), new URL(name, app));
  }
}
await mkdir(new URL('assets/', app), { recursive: true });
await cp(new URL('assets/fonts/', input), new URL('assets/fonts/', app), { recursive: true });
for (const name of ['avvia.mjs', 'Avvia VR Legio.cmd', 'LEGGIMI.txt']) {
  const source = new URL(`offline-windows/${name}`, import.meta.url);
  const target = new URL(name, output);
  if (name.endsWith('.cmd')) {
    const script = await readFile(source, 'utf8');
    await writeFile(target, script.replace(/\r?\n/g, '\r\n'), 'utf8');
  } else {
    await cp(source, target);
  }
}
await writeFile(new URL('index.html', app), offlineIndex, 'utf8');
console.log('Pronto: dist/VR-Legio-Offline');

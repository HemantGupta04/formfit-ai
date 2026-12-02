// Copies the pdf.js worker into /public so it is served from our own origin
// (no CDN, works offline once cached). Runs automatically after `npm install`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = [
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
];
const src = candidates.map((c) => resolve(root, c)).find(existsSync);
if (!src) {
  console.warn('[formfit] pdf.js worker not found — PDF compression will not work until pdfjs-dist is installed.');
  process.exit(0);
}
mkdirSync(resolve(root, 'public'), { recursive: true });
copyFileSync(src, resolve(root, 'public/pdf.worker.min.mjs'));
console.log('[formfit] copied pdf.js worker to public/pdf.worker.min.mjs');

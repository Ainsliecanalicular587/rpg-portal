// Stamps docs/sw.js with a version derived from the app files' contents.
// Run before every deploy:  node tools/stamp.mjs
// Any change to any app file => new version => phones get the "New version ready" prompt.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const files = ['index.html', 'styles.css', 'app.js', 'core.js', 'sprites.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const h = createHash('sha256');
for (const f of files) h.update(f).update(readFileSync(join(app, f)));
const appVersion = readFileSync(join(app, 'core.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
const version = `${appVersion}-${h.digest('hex').slice(0, 8)}`;
const swPath = join(app, 'sw.js');
const sw = readFileSync(swPath, 'utf8');
const next = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
if (next !== sw) writeFileSync(swPath, next);
console.log(next !== sw ? `Stamped ${version}` : `Unchanged ${version}`);

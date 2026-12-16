import { access, cp, mkdir, readFile, rm } from 'node:fs/promises';
import { Script } from 'node:vm';

const out = 'public';
await rm(out, { recursive: true, force: true });
await mkdir(`${out}/vendor`, { recursive: true });

// Keep every runtime asset referenced by index.html in the production bundle.
for (const file of [
  'index.html',
  'style.css',
  'ui-overrides.css',
  'weather.css',
  'genesis.css',
  'app.js',
  'gps-guard.js',
  'movement-engine.js',
  'mobile-engine.js',
  'radar-visibility.js',
  'hud-toggle.js',
  'signal-polish.js',
  'weather-engine.js',
  'world-events.js',
  'expedition-engine.js',
  'ride-visuals.js',
  'ride-experience.js',
  'anomaly-engine.js',
  'genesis-engine.js',
  'sw.js',
  'manifest.webmanifest'
]) {
  await cp(file, `${out}/${file}`);
}

await cp('node_modules/leaflet/dist/leaflet.js', `${out}/vendor/leaflet.js`);
await cp('node_modules/leaflet/dist/leaflet.css', `${out}/vendor/leaflet.css`);

await cp('node_modules/leaflet/dist/images', `${out}/vendor/images`, { recursive: true });

// Catch missing shell assets before Vercel ships a build that passes but serves 404s.
const [html, worker, leaflet] = await Promise.all([
  readFile(`${out}/index.html`, 'utf8'),
  readFile(`${out}/sw.js`, 'utf8'),
  readFile(`${out}/vendor/leaflet.css`, 'utf8')
]);
const core = worker.match(/^const CORE = \[(.*)\];$/m);
if (!core) throw new Error('Could not read the offline asset list in sw.js');

const paths = new Set([
  'sw.js',
  ...[...html.matchAll(/(?:src|href)=["']\/([^"']+)["']/g)].map(match => match[1]),
  ...[...html.matchAll(/['"]([\w-]+\.js)['"]/g)].map(match => match[1]),
  ...[...core[1].matchAll(/["']\/([^"']+)["']/g)].map(match => match[1]),
  ...[...leaflet.matchAll(/url\((images\/[^)]+)\)/g)].map(match => `vendor/${match[1]}`)
].map(path => path.split(/[?#]/, 1)[0]));

for (const path of paths) {
  try {
    await access(`${out}/${path}`);
  } catch (error) {
    throw new Error(`Missing runtime asset: ${path}`, { cause: error });
  }
  if (path.endsWith('.js')) {
    const code = await readFile(`${out}/${path}`, 'utf8');
    try {
      new Script(code, { filename: path });
    } catch (error) {
      throw new Error(`Invalid runtime JavaScript: ${path}`, { cause: error });
    }
  }
}

console.log('World Explorer build ready:', out);

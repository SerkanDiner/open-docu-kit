// Runs after npm install (and can be run again at any time: node scripts/setup.mjs).
// Copies the MapLibre worker into each film and fills missing photos with neutral placeholders.
// Real photos are never overwritten. public/PLACEHOLDERS always lists the placeholders still in use.
// Problems are reported but do not fail `npm install`; `npm run doctor` reports them as failures.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from './env.mjs';
import {reconcilePlaceholders} from './lib/assets.mjs';
import {listFilms} from './lib/paths.mjs';

const dist = path.join(ROOT, 'node_modules/maplibre-gl/dist');
const workers = fs.existsSync(dist) ? fs.readdirSync(dist).filter((n) => /^maplibre-gl-(worker|shared)\.mjs$/.test(n)) : [];

/** @param {string} a @param {string} b */
const sameFile = (a, b) => fs.existsSync(b) && fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));

let problems = 0;
for (const f of listFilms(ROOT)) {
  const dir = path.join(ROOT, 'films', f);
  const pub = path.join(dir, 'public');
  try {
    fs.mkdirSync(pub, {recursive: true});
    for (const n of workers) if (!sameFile(path.join(dist, n), path.join(pub, n))) fs.copyFileSync(path.join(dist, n), path.join(pub, n));
    const r = reconcilePlaceholders(dir);
    if (r.created.length) console.log(`[${f}] ${r.created.length} placeholder pictures written. The real photos are listed in films/${f}/photos.json`);
    if (r.placeholders.length && !r.created.length)
      console.log(`[${f}] ${r.placeholders.length} of ${r.placeholders.length + r.originals.length} photos are placeholders.`);
  } catch (e) {
    problems++;
    console.warn(`[${f}] setup problem: ${/** @type {Error} */ (e).message}`);
  }
}

// land10.json is shared: keep one copy in the repository
const big = path.join(ROOT, 'films/yusuf/public/land10.json'),
  dst = path.join(ROOT, 'films/apple-50/public/land10.json');
if (fs.existsSync(big) && fs.existsSync(path.dirname(dst)) && !sameFile(big, dst)) fs.copyFileSync(big, dst);
if (problems) console.warn('Setup finished with problems. Run: npm run doctor');

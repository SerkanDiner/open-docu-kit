// Runs after `pnpm install` (and can be run again at any time: node scripts/setup.mjs).
// Copies the MapLibre worker into each film, fills missing photos with neutral placeholders and makes the models
// a film's assets.json says the kit generates.
// Real photos are never overwritten. public/PLACEHOLDERS always lists the placeholders still in use.
// Problems are reported but do not fail the install; `pnpm run doctor` reports them as failures.
import {setupFilms} from '../../assets/setup.ts';
import {ROOT} from '../../config/paths.ts';

export function main(): void {
  const {films, problems} = setupFilms(ROOT);
  for (const r of films) {
    if (r.created.length)
      console.log(`[${r.film}] ${r.created.length} placeholder pictures written. The real photos are listed in films/${r.film}/photos.json`);
    if (r.models.length) console.log(`[${r.film}] made ${r.models.join(', ')} (assets.json)`);
    if (r.placeholders.length && !r.created.length)
      console.log(`[${r.film}] ${r.placeholders.length} of ${r.placeholders.length + r.originals.length} photos are placeholders.`);
  }
  for (const p of problems) console.warn(p);
  if (problems.length) console.warn('Setup finished with problems. Run: pnpm run doctor');
}

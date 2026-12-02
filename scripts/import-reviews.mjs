// One-time importer: turns the Instagram export (scripts/data/instagram-export.json)
// into one Markdown file per review in src/content/reviews/.
// Existing review files are never overwritten, so it is safe to re-run after
// adding new entries to the export. Run with: npm run import-reviews
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {slugify, scoreFromCaption, cleanBody} from './lib/caption.mjs';

const root = new URL('..', import.meta.url);
const {reviews} = JSON.parse(readFileSync(new URL('scripts/data/instagram-export.json', root), 'utf8'));
const outDir = new URL('src/content/reviews/', root);
mkdirSync(outDir, {recursive: true});

const used = new Map();
let written = 0;
for (const r of [...reviews].sort((a, b) => a.date.localeCompare(b.date))) {
  if (r.status !== 'published') continue;
  const base = slugify(r.name.includes(cityName(r.city)) ? r.name : `${r.name} ${cityName(r.city)}`);
  const n = (used.get(base) || 0) + 1;
  used.set(base, n);
  const slug = n === 1 ? base : `${base}-${r.date.slice(0, 4)}${n > 2 ? '-' + n : ''}`;
  const file = new URL(`${slug}.md`, outDir);
  if (existsSync(file)) continue;

  const exact = r.score || scoreFromCaption(r.caption) || null;
  const fm = {
    title: r.name,
    city: r.city,
    date: r.date,
    score: exact,
    categories: r.categories?.length ? r.categories : ['food'],
    images: r.images,
    coords: r.coords,
    approximateLocation: Boolean(r.approximateLocation),
    instagram: r.source,
    video: Boolean(r.video),
  };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  writeFileSync(file, `---\n${yaml}\n---\n\n${cleanBody(r.caption, r.name, exact)}\n`);
  written++;
}
console.log(`Wrote ${written} new review files.`);

function cityName(id) {
  const cities = JSON.parse(readFileSync(new URL('src/data/cities.json', root), 'utf8'));
  return cities.find(c => c.id === id)?.name ?? '';
}

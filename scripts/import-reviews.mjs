// One-time importer: turns the Instagram export (scripts/data/instagram-export.json)
// into one Markdown file per review in src/content/reviews/.
// Existing review files are never overwritten, so it is safe to re-run after
// adding new entries to the export. Run with: npm run import-reviews
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';

const root = new URL('..', import.meta.url);
const {reviews} = JSON.parse(readFileSync(new URL('scripts/data/instagram-export.json', root), 'utf8'));
const outDir = new URL('src/content/reviews/', root);
mkdirSync(outDir, {recursive: true});

const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Pull a score out of the caption when the export did not record one,
// but only when exactly one 0–10 decimal number appears.
function scoreFromCaption(caption) {
  const nums = [...caption.replace(/\b(?:CPD|QPD|VPD)[^.]*?\d+(?:\.\d+)?/gi, '').matchAll(/(?<![\w.])(\d{1,2}\.\d+|10|\d)(?:\s*\/\s*10)?(?![\w.%$])/g)]
    .map(m => m[1]).filter(n => Number(n) >= 0 && Number(n) <= 10 && n.includes('.'));
  return nums.length === 1 ? nums[0] : null;
}

function cleanBody(caption, name, score) {
  let t = caption
    .replace(/\b(?:CPD|QPD|VPD)\s*(?:Rating)?\s*:?\s*\d+(?:\.\d+)?\s*(?:\/?\s*10)?\s*[,.;]?/gi, '')
    .replace(/\(\s*[,.\s]*\)/g, '')
    .replace(/#\w+/g, '')
    .replace(/[ \t]{2,}/g, ' ');
  if (score) {
    const esc = score.replace('.', '\\.');
    t = t.replace(new RegExp(`(?:overall:?\\s*|avg\\s*)?${esc}\\s*(?:\\/\\s*10)?\\s*[.,]?`, 'i'), '');
  }
  // Drop a leading "Place name - " / "place @ city." style prefix.
  const firstWord = slugify(name).split('-').find(w => w.length > 2 && !['the', 'and'].includes(w));
  const m = t.match(/^\s*([^\n]{0,60}?)\s*(?:[-–—:]|\.\s)\s*/);
  if (m && firstWord && slugify(m[1]).replace(/^the-/, '').startsWith(firstWord)) t = t.slice(m[0].length);
  t = t.split('\n').map(l => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  t = t.replace(/^[,.;:\-–—\s]+/, '');
  if (t.length < 3 || slugify(name).includes(slugify(t))) return '';
  return t[0].toUpperCase() + t.slice(1);
}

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
    score: exact === null ? null : Number(Number(exact).toFixed(2)),
    scoreExact: exact,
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

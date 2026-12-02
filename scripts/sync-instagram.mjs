// Checks @rahulfoodpics for new posts and adds each one to the site as a review.
// Runs every few hours from .github/workflows/instagram-sync.yml. Needs IG_TOKEN in the environment.
//
// Caption tips so posts come out right:
//   first line  = the place name, e.g.  "Destapas - 9.001/10"
//   score       = anything like 8.7/10 (or one decimal number)
//   city        = name it anywhere ("SF", "Tokyo", "📍 Oakland"); otherwise San Francisco is assumed
// A post with no place name on the first line is saved as a draft instead of going live.
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {root, cities, slugify, scoreFromCaption, cityFromCaption, cleanBody, titleFromCaption, frontmatter} from './lib/caption.mjs';

const TOKEN = process.env.IG_TOKEN;
if (!TOKEN) { console.log('::warning::IG_TOKEN is not set yet, so Instagram sync is skipped.'); process.exit(0); }
const API = process.env.IG_API ?? 'https://graph.instagram.com';
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}';
const statePath = new URL('scripts/data/instagram-sync.json', root);
const state = JSON.parse(readFileSync(statePath, 'utf8'));
const seen = new Set(state.seen);
const since = new Date(state.since);

async function get(url) {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(`Instagram API ${res.status}: ${body.error?.message ?? 'unknown error'}`);
  return body;
}

// Newest first; stop paging once posts are older than the import cutoff.
async function fetchNew() {
  const out = [];
  let url = `${API}/me/media?fields=${encodeURIComponent(FIELDS)}&limit=50&access_token=${TOKEN}`;
  while (url) {
    const page = await get(url);
    for (const m of page.data) {
      if (new Date(m.timestamp) <= since) return out;
      if (!seen.has(m.id)) out.push(m);
    }
    url = page.paging?.next;
  }
  return out;
}

async function savePhoto(src, key) {
  const name = createHash('sha1').update(key).digest('hex').slice(0, 16);
  const file = new URL(`public/food/${name}.webp`, root);
  if (!existsSync(file)) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`Photo download failed (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    await sharp(buf).rotate().resize({width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true}).webp({quality: 82}).toFile(fileURLToPath(file));
  }
  return `/food/${name}.webp`;
}

function uniqueSlug(base, year) {
  const dir = new URL('src/content/reviews/', root);
  let slug = base, n = 1;
  while (existsSync(new URL(`${slug}.md`, dir))) slug = `${base}-${year}${++n > 2 ? `-${n}` : ''}`;
  return slug;
}

const posts = (await fetchNew()).reverse();
mkdirSync(new URL('public/food/', root), {recursive: true});
let added = 0;
for (const m of posts) {
  const caption = m.caption ?? '';
  const media = m.media_type === 'CAROUSEL_ALBUM' ? (m.children?.data ?? []) : [m];
  const sources = media.map(c => (c.media_type === 'VIDEO' ? c.thumbnail_url : c.media_url)).filter(Boolean);
  const images = [];
  for (const [i, src] of sources.entries()) images.push(await savePhoto(src, `${m.id}-${i}`));

  const score = scoreFromCaption(caption);
  const title = titleFromCaption(caption, score);
  const city = cityFromCaption(caption);
  const c = cities.find(x => x.id === city);
  const date = m.timestamp.slice(0, 10);
  const cityName = c?.name ?? '';
  // "Moegi, Osaka" -> "Moegi" when the city was recognised.
  const name = (title && cityName ? title.replace(new RegExp(`[,\\s]+(?:in\\s+)?${cityName}$`, 'i'), '') : title) || `Untitled ${date}`;
  const slug = uniqueSlug(slugify(name.toLowerCase().includes(cityName.toLowerCase()) ? name : `${name} ${cityName}`), date.slice(0, 4));

  const data = {
    title: name,
    city,
    date,
    score,
    type: /\b(matcha|coffee|latte|cappuccino|cortado|espresso|chai|caf[eé]|caff[eè])\b/i.test(caption) ? 'cafe' : 'food',
    images,
    coords: c ? [c.center[1], c.center[0]] : null,
    approximateLocation: true,
    instagram: m.permalink,
    instagramId: m.id,
    video: media.some(x => x.media_type === 'VIDEO'),
    draft: title ? undefined : true,
  };
  // If the first line was only the name/score/city, leave it out of the review text.
  const lines = caption.split('\n');
  const first = lines.findIndex(l => l.trim());
  const leftover = first < 0 ? '' : [score, title, cityName].filter(Boolean)
    .reduce((t, w) => t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ''), lines[first])
    .replace(/\/\s*10/, '').replace(/[\p{Extended_Pictographic}\uFE0F\s,.\-–—:|@📍]/gu, '');
  const bodySource = first >= 0 && !leftover ? lines.filter((_, i) => i !== first).join('\n') : caption;
  writeFileSync(new URL(`src/content/reviews/${slug}.md`, root), frontmatter(data, cleanBody(bodySource, name, score)));
  seen.add(m.id);
  added++;
  console.log(`${title ? 'Published' : 'Saved as draft'}: ${name} (${city}${score ? `, ${score}` : ''})`);
}

writeFileSync(statePath, JSON.stringify({since: state.since, seen: [...seen]}, null, 2) + '\n');
console.log(added ? `Added ${added} new review${added > 1 ? 's' : ''}.` : 'No new posts.');

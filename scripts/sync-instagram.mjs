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

// Tolerate a secret pasted with spaces, quotes, line breaks or a "Bearer " prefix.
const TOKEN = (process.env.IG_TOKEN ?? '').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
if (!TOKEN) { console.log('::warning::IG_TOKEN is not set yet, so Instagram sync is skipped.'); process.exit(0); }
const IG_API = 'https://graph.instagram.com';
const FB_API = 'https://graph.facebook.com/v23.0';
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}';
const statePath = new URL('scripts/data/instagram-sync.json', root);
const state = JSON.parse(readFileSync(statePath, 'utf8'));
const seen = new Set(state.seen);
const since = new Date(state.since);

async function get(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}: ${body.error?.message ?? 'unknown error'}`);
  return body;
}
const withToken = (url) => `${url}${url.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(TOKEN)}`;

// Meta hands out two kinds of token. Instagram Login tokens (IG…) read graph.instagram.com/me/media.
// Facebook Login tokens (EAA…, from the newer "unified login" setup) read the Instagram account
// through the Facebook Page it's linked to, on graph.facebook.com. Try both and use whichever works.
async function mediaUrl() {
  const kind = TOKEN.startsWith('EAA') ? 'Facebook-style' : TOKEN.startsWith('IG') ? 'Instagram-style' : 'unrecognized';
  console.log(`Token looks ${kind} (${TOKEN.length} characters).`);
  const errors = [];
  // The account's numeric ID (repo variable IG_USER_ID) skips the lookup through Facebook Pages,
  // which needs a Pages permission the unified-login token doesn't carry.
  const id = (process.env.IG_USER_ID ?? '').trim();
  if (id && kind === 'Facebook-style') {
    const ig = await get(withToken(`${FB_API}/${id}?fields=id,username`));
    console.log(`Reading @${ig.username} through Facebook.`);
    return `${FB_API}/${id}/media`;
  }
  if (kind !== 'Facebook-style') {
    try { await get(withToken(`${IG_API}/me?fields=id,username`)); return `${IG_API}/me/media`; }
    catch (e) { errors.push(e.message); }
  }
  try {
    const me = await get(withToken(`${FB_API}/me?fields=instagram_business_account{id,username}`)).catch(() => ({}));
    let ig = me.instagram_business_account;
    if (!ig) {
      const pages = await get(withToken(`${FB_API}/me/accounts?fields=name,instagram_business_account{id,username}&limit=100`));
      const linked = pages.data.filter(p => p.instagram_business_account).map(p => p.instagram_business_account);
      ig = linked.find(a => a.username === 'rahulfoodpics') ?? linked[0];
      if (!ig) throw new Error(`no Instagram account is linked to the ${pages.data.length} Facebook Page(s) this token can see`);
    }
    console.log(`Reading @${ig.username} through Facebook.`);
    return `${FB_API}/${ig.id}/media`;
  } catch (e) {
    errors.push(e.message);
    // Say which permissions the token carries, so it's clear what to tick when making a new one.
    const perms = await get(withToken(`${FB_API}/me/permissions`)).catch(() => null);
    if (perms) {
      const by = s => perms.data.filter(p => p.status === s).map(p => p.permission).join(', ') || 'none';
      if (!id) errors.push('fix: set the repo variable IG_USER_ID to the account\'s numeric Instagram ID');
      errors.push(`token permissions granted: ${by('granted')}; declined: ${by('declined')}`);
    }
  }
  if (kind === 'Facebook-style') errors.unshift('skipped graph.instagram.com for a Facebook-style token');
  throw new Error(`The Instagram token didn't work with either API:\n  - ${errors.join('\n  - ')}`);
}

// Newest first; stop paging once posts are older than the import cutoff.
async function fetchNew() {
  const out = [];
  let url = withToken(`${await mediaUrl()}?fields=${encodeURIComponent(FIELDS)}&limit=50`);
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

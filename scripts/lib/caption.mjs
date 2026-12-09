// Shared helpers for turning an Instagram caption into a review file.
import {readFileSync} from 'node:fs';

export const root = new URL('../../', import.meta.url);
export const cities = JSON.parse(readFileSync(new URL('src/data/cities.json', root), 'utf8')).filter(c => c.id !== 'world');

export const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const SUBSCORES = /\b(?:CPD|QPD|VPD)\s*(?:Rating)?\s*:?\s*\d+(?:\.\d+)?\s*(?:\/?\s*10)?\s*[,.;]?/gi;

// A score is a 0–10 number in the caption. If there's one written as "x/10", that wins;
// otherwise it's used only when exactly one decimal number appears.
export function scoreFromCaption(caption) {
  const text = caption.replace(SUBSCORES, '');
  const outOfTen = [...text.matchAll(/(?<![\w.])(\d{1,2}(?:\.\d+)?)\s*\/\s*10\b/g)].map(m => m[1]).filter(n => +n <= 10);
  if (outOfTen.length) return outOfTen[0];
  const nums = [...text.matchAll(/(?<![\w.$])(\d{1,2}\.\d+)(?![\w.%$])/g)].map(m => m[1]).filter(n => +n <= 10);
  return nums.length === 1 ? nums[0] : null;
}

// Aliases people actually write in captions.
const ALIASES = {sf: 'san-francisco', nyc: 'new-york', 'new york city': 'new-york', la: 'los-angeles', sj: 'south-bay', 'san jose': 'south-bay', sunnyvale: 'south-bay', 'palo alto': 'south-bay', 'santa clara': 'south-bay', oc: 'orange-county', cdmx: 'mexico-city', 'ciudad de mexico': 'mexico-city'};

export function cityFromCaption(caption, fallback = 'san-francisco') {
  const text = ` ${caption.toLowerCase().replace(/[#📍@]/g, ' ')} `;
  const named = [...cities].sort((a, b) => b.name.length - a.name.length).find(c => text.includes(` ${c.name.toLowerCase()}`));
  if (named) return named.id;
  const alias = Object.entries(ALIASES).find(([k]) => new RegExp(`[\\s,.(]${k}[\\s,.)!?]`).test(text));
  return alias ? alias[1] : fallback;
}

export function cleanBody(caption, name, score) {
  let t = caption.replace(SUBSCORES, '').replace(/\(\s*[,.\s]*\)/g, '').replace(/#\w+/g, '').replace(/[ \t]{2,}/g, ' ');
  if (score) {
    const esc = score.replace('.', '\\.');
    t = t.replace(new RegExp(`(?:overall:?\\s*|avg\\s*)?${esc}\\s*(?:\\/\\s*10)?\\s*[.,]?`, 'i'), '');
  }
  // Drop a leading "Place name - " / "place @ city." prefix.
  const firstWord = slugify(name).split('-').find(w => w.length > 2 && !['the', 'and'].includes(w));
  const m = t.match(/^\s*([^\n]{0,60}?)\s*(?:[-–—:]|\.\s)\s*/);
  if (m && firstWord && slugify(m[1]).replace(/^the-/, '').startsWith(firstWord)) t = t.slice(m[0].length);
  t = t.split('\n').map(l => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().replace(/^[,.;:\-–—\s]+/, '');
  if (t.length < 3 || slugify(name).includes(slugify(t))) return '';
  return t[0].toUpperCase() + t.slice(1);
}

// The place name is the first line of the caption, minus the score and any trailing " - notes".
export function titleFromCaption(caption, score) {
  let line = (caption.split('\n').find(l => l.trim()) ?? '').replace(SUBSCORES, '');
  if (score) line = line.replace(new RegExp(`${score.replace('.', '\\.')}\\s*(?:\\/\\s*10)?`), '');
  line = line.replace(/#\w+/g, '').replace(/📍.*$/u, '').split(/\s+[-–—|:]\s+|\s+@\s+|[-–—:]\s*$/)[0];
  line = line.replace(/[\p{Extended_Pictographic}️]/gu, '').replace(/[,.\s]+$/, '').trim();
  return line.length >= 2 && line.length <= 60 && /\p{L}/u.test(line) ? line : null;
}

export function frontmatter(data, body) {
  const yaml = Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  return `---\n${yaml}\n---\n\n${body}\n`;
}

import {getCollection, type CollectionEntry} from 'astro:content';
import cityData from '../data/cities.json';

export const SITE = {
  name: 'moofoodpics',
  author: 'Rahul',
  tagline: 'Honest restaurant reviews from San Francisco and everywhere I eat.',
  description: 'Restaurant reviews, rankings and food writing by Rahul, based in San Francisco: scored out of 10, with photos from every meal.',
  instagram: 'https://www.instagram.com/rahulfoodpics/',
  instagramHandle: '@rahulfoodpics',
  email: 'myrahulmohankumar@gmail.com',
};

export type Review = CollectionEntry<'reviews'>;
export type City = {id: string; name: string; country: string; center: number[]; zoom: number};
export const cities = (cityData as City[]).filter(c => c.id !== 'world');

const live = <T extends {data: {draft: boolean}}>(e: T) => import.meta.env.DEV || !e.data.draft;

export async function getReviews() {
  return (await getCollection('reviews', live)).sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
export async function getPosts() {
  return (await getCollection('posts', live)).sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
export async function getLists() {
  return (await getCollection('lists', live)).sort((a, b) => a.data.order - b.data.order);
}

export const cityOf = (id: string) => cities.find(c => c.id === id) ?? {id, name: id, country: '', center: [0, 0], zoom: 3};
export const placeLabel = (r: Review) => {
  const c = cityOf(r.data.city);
  return c.country && c.country !== 'United States' ? `${c.name}, ${c.country}` : c.name;
};

// Scores are shown as written (Rahul likes his decimals), trimmed in tight spaces.
export const scoreText = (r: Review, max = 6) => {
  const raw = r.data.scoreText;
  if (raw === null) return null;
  return raw.length > max ? raw.slice(0, max) : raw;
};

export const fmtDate = (d: Date, style: 'long' | 'short' | 'num' = 'long') =>
  style === 'num'
    ? `${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`
    : d.toLocaleDateString('en-US', style === 'long' ? {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'} : {month: 'short', year: 'numeric', timeZone: 'UTC'});
export const pad = (n: number, w = 3) => String(n).padStart(w, '0');

export const excerpt = (body = '', len = 150) => {
  const t = body.replace(/[#*_>`[\]]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > len ? t.slice(0, t.lastIndexOf(' ', len)) + '…' : t;
};

export const reviewUrl = (r: Review) => `/reviews/${r.id}/`;
export const TYPES = {
  food: {label: 'Food', one: 'Food', url: '/all/?type=food'},
  cafe: {label: 'Cafés', one: 'Café', url: '/all/?type=cafe'},
} as const;
export type ReviewType = keyof typeof TYPES;

// Entry numbers run separately for food and cafés, oldest = 001, like pages in a diary.
// Built once and shared: pages render in parallel, so every caller awaits the same promise.
let numbers: Promise<Map<string, number>> | undefined;
export async function entryNo(r: Review) {
  numbers ??= getReviews().then(all => {
    const m = new Map<string, number>();
    for (const t of Object.keys(TYPES)) {
      const list = all.filter(x => x.data.type === t);
      list.forEach((x, i) => m.set(x.id, list.length - i));
    }
    return m;
  });
  return (await numbers).get(r.id)!;
}
export const cityUrl = (id: string) => `/places/${id}/`;

// Lists live on /restaurants/, each under its own heading. Café lists are kept but not shown.
export const listUrl = (l: {id: string}) => `/restaurants/#${l.id}`;

// What a blog post is about, shown as a small tag.
export const KINDS = {'set-menu': 'Set menu', michelin: 'Michelin'} as const;

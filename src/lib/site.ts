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

export const fmtScore = (n: number) => (n >= 10 ? '10' : n.toFixed(1));
export const scoreTone = (n: number) => (n >= 9 ? 'top' : n >= 8 ? 'good' : n >= 6.5 ? 'fair' : 'low');
export const scoreWord = (n: number) =>
  n >= 9 ? 'Exceptional' : n >= 8.5 ? 'Excellent' : n >= 8 ? 'Very good' : n >= 7 ? 'Good' : n >= 5 ? 'Mixed' : 'Skip it';

export const fmtDate = (d: Date, style: 'long' | 'short' = 'long') =>
  d.toLocaleDateString('en-US', style === 'long' ? {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'} : {month: 'short', year: 'numeric', timeZone: 'UTC'});

export const excerpt = (body = '', len = 150) => {
  const t = body.replace(/[#*_>`[\]]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > len ? t.slice(0, t.lastIndexOf(' ', len)) + '…' : t;
};

export const reviewUrl = (r: Review) => `/reviews/${r.id}/`;
export const cityUrl = (id: string) => `/places/${id}/`;

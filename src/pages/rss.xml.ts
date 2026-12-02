import rss from '@astrojs/rss';
import type {APIContext} from 'astro';
import {getPosts, getReviews, cityOf, excerpt, SITE} from '../lib/site';

export async function GET(context: APIContext) {
  const posts = (await getPosts()).filter(p => !p.data.draft);
  const reviews = (await getReviews()).filter(r => !r.data.draft).slice(0, 30);
  const items = [
    ...posts.map(p => ({title: p.data.title, description: p.data.description, pubDate: p.data.date, link: `/journal/${p.id}/`})),
    ...reviews.map(r => ({
      title: `${r.data.title}, ${cityOf(r.data.city).name}${r.data.score !== null ? ` (${r.data.score}/10)` : ''}`,
      description: excerpt(r.body, 300),
      pubDate: r.data.date,
      link: `/reviews/${r.id}/`,
    })),
  ].sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
  return rss({title: SITE.name, description: SITE.description, site: context.site!, items});
}

import {defineCollection, reference} from 'astro:content';
import {glob} from 'astro/loaders';
import {z} from 'astro/zod';

// One Markdown file per restaurant visit. The text under the front matter is the write-up.
const reviews = defineCollection({
  loader: glob({pattern: '**/*.md', base: './src/content/reviews'}),
  schema: z.object({
    title: z.string(),
    city: z.string(),
    date: z.coerce.date(),
    // Written exactly as you want it shown, e.g. "8.019191939393390330". Leave empty if unscored.
    score: z.union([z.string(), z.number()]).nullable().default(null),
    // food = restaurants, street food, bakeries. cafe = coffee, matcha, chai.
    type: z.enum(['food', 'cafe']).default('food'),
    images: z.array(z.string()).default([]),
    coords: z.tuple([z.number(), z.number()]).nullable().default(null),
    approximateLocation: z.boolean().default(false),
    instagram: z.url().optional(),
    instagramId: z.string().optional(),
    video: z.boolean().default(false),
    cuisine: z.string().optional(),
    price: z.enum(['$', '$$', '$$$', '$$$$']).optional(),
    dishes: z.array(z.string()).optional(),
    draft: z.boolean().default(false),
  }).transform(d => {
    const text = d.score === null || String(d.score).trim() === '' ? null : String(d.score).trim();
    return {...d, scoreText: text, score: text === null ? null : Number(text)};
  }),
});

// Blog posts: write-ups of set menus and Michelin-starred meals.
const posts = defineCollection({
  loader: glob({pattern: '**/*.md', base: './src/content/posts'}),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    kind: z.enum(['set-menu', 'michelin']).optional(),
    cover: z.string().optional(),
    tags: z.array(z.string()).default([]),
    reviews: z.array(reference('reviews')).default([]),
    draft: z.boolean().default(false),
  }),
});

// Ranked lists, e.g. SF Top 10. Items point at review files by name.
const lists = defineCollection({
  loader: glob({pattern: '**/*.md', base: './src/content/lists'}),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    updated: z.coerce.date(),
    order: z.number().default(99),
    type: z.enum(['food', 'cafe']).default('food'),
    items: z.array(z.object({review: reference('reviews'), note: z.string().optional()})),
    draft: z.boolean().default(false),
  }),
});

export const collections = {reviews, posts, lists};

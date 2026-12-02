# moofoodpics

Rahul's food blog: restaurant reviews, rankings and food writing, built with [Astro](https://astro.build).
It goes live on GitHub Pages every time `main` is updated.

## Run it on your computer

```sh
npm ci
npm run dev        # http://localhost:4321
```

Drafts (`draft: true`) show up while you preview locally, but never on the live site.

## Writing

Everything you write is a Markdown file in `src/content/`. Edit the file, push, and the site updates.

### A review: `src/content/reviews/<name>.md`

```md
---
title: "Marufuku Ramen"
city: "san-francisco"        # an id from src/data/cities.json
date: 2026-12-01
score: 9.5                   # what the site shows (rounded)
scoreExact: "9.5"            # optional, your full-precision score
categories: ["food"]         # food and/or drinks
images: ["/food/abc.webp"]   # put photos in public/food/
coords: [37.785, -122.43]    # [lat, lng], optional
cuisine: "Ramen"             # optional
price: "$$"                  # optional: $, $$, $$$ or $$$$
dishes: ["Hakata tonkotsu"]  # optional
instagram: "https://www.instagram.com/p/..."   # optional
---

Write as much as you like here. Markdown works: **bold**, ## headings, lists, links.
```

### A journal post: `src/content/posts/<name>.md`

```md
---
title: "48 hours eating in Tokyo"
description: "One line that shows up on the journal page and in link previews."
date: 2026-12-01
cover: "/food/abc.webp"      # optional
reviews: ["moegi-osaka"]     # optional: reviews to link at the bottom
draft: true                  # remove when it's ready to publish
---
```

### A ranking: `src/content/lists/<name>.md`

Each item points to a review file by name (without `.md`), and can have a one-line `note`.
The order of the items is the ranking.

### A new city

Add it to `src/data/cities.json`.

## Importing from Instagram

`scripts/data/instagram-export.json` is the original Instagram export. `npm run import-reviews` creates
a review file for any entry that doesn't have one yet. It never overwrites a review you've edited.

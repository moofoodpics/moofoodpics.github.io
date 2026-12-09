# moofoodpics

Rahul's food diary: restaurant reviews, lists and longer writing. Built with [Astro](https://astro.build)
and published on GitHub Pages every time `main` changes.

## Editing (no code)

Use **Pages CMS**: go to <https://app.pagescms.org>, sign in with GitHub, install its GitHub App on
this repository when asked, and open `moofoodpics.github.io`. You'll see three sections:

- **Reviews**: every place, as a sortable list (place, food or café, city, score, date). Open one to change the score,
  write the review, add what you ordered, swap photos, or hide it as a draft.
- **Blog**: write-ups of set menus and Michelin-starred meals. Pick *Set menu* or *Michelin* as the kind. New posts start as drafts. Untick *draft* when it's ready.
- **Lists**: rankings like the SF Top 10. Reorder the places to change the ranking. Only lists with *type* food show on the Restaurants page.

Each save is a commit to `main`, and the site updates about two minutes later.
The editor's setup lives in `.pages.yml`.

## Instagram sync

`.github/workflows/instagram-sync.yml` checks @rahulfoodpics every 3 hours. Each new post becomes a review
page with its photos, caption and score, and the site republishes on its own.

To get the most out of it, write captions like this:

```
Destapas - 9.001/10
the piquillo peppers were unreal...
```

- **First line:** the place name. A post without one is saved as a hidden draft, so name it in the editor.
- **Score:** anything like `8.7/10`.
- **City:** mention it anywhere (`SF`, `Tokyo`, `📍 Oakland`). If there's none, San Francisco is assumed.
- **Food or café:** a caption that mentions coffee, matcha, latte, cappuccino, espresso or chai goes under Cafés. Anything else goes under Food.

### One-time setup

1. **Instagram token.** Create an app at <https://developers.facebook.com/apps> (type *Business*), add the
   **Instagram** product, choose *API setup with Instagram login*, add @rahulfoodpics, and generate an
   access token.
2. In this repo on GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
   Name it `IG_TOKEN` and paste the token.
3. **Automatic token renewal** (tokens expire after 60 days): create a fine-grained token at
   <https://github.com/settings/personal-access-tokens/new> for this repository only, with
   **Secrets: Read and write**. Save it as a second secret called `SECRETS_PAT`.
4. **Actions → Sync Instagram → Run workflow** to test it.

Posts from before 8 September 2026 came from the original export and are skipped
(see `scripts/data/instagram-sync.json`).

## Running it on your computer

```sh
npm ci
npm run dev        # http://localhost:4321. Drafts are visible here, never on the live site.
```

## Files

- `src/content/reviews/*.md`: one file per review. The text below the `---` block is the review.
- `src/content/posts/*.md`: journal posts.
- `src/content/lists/*.md`: rankings. Each item names a review file (without `.md`).
- `src/data/cities.json`: cities. Add one here before using it.
- `public/food/`: photos.

## Re-rating everything

`npm run rate` starts a small local tool at http://localhost:4330. It shows each review's photos, name and current score. Type a new score and an optional review, press Enter, and it moves to the next one. Changes go straight into `src/content/reviews/`, and `scripts/data/rating-progress.json` remembers which ones are done and what the old score was. Nothing goes live until you commit and push.

# alexdrost.com

Personal site for Alex Drost — advisor, speaker, CPA. The narrative property in
the portfolio: drost.us is the directory, alex.drost.us is the card, drost.group
is the firm, this one tells the story.

Static HTML. No framework, no bundler, no build step on the host. Cloudflare
Workers Static Assets serves `public/` as-is.

- **[`DESIGN.md`](DESIGN.md)** — the design system. Read before changing anything visual.
- **[`DEPLOY.md`](DEPLOY.md)** — deploy steps, QA checklists, deviations.
- **[`PHASE-B.md`](PHASE-B.md)** — what ships next and what it needs.

---

## Layout

Everything Cloudflare serves lives in `public/`. Everything else — tooling,
source data, these docs — sits outside it and is never deployed or crawlable.

```
wrangler.jsonc                       Scopes assets to ./public. DO NOT DELETE.

public/                              ← the deployed directory, and nothing else
  index.html          /              Home
  about.html          /about         Bio, credentials ledger, CB reference, richest schema
  bookshelf.html      /bookshelf     Ten curated titles (GENERATED)
  connect.html        /connect       Formspree form, geo signal
  404.html                           Styled, noindex, not in the sitemap
  assets/css/site.css                The whole design system
  assets/fonts/*.woff2               Instrument Serif · Inter Tight · IBM Plex Mono (SIL OFL)
  favicon.svg
  robots.txt
  sitemap.xml                        GENERATED

data/site.json                       Routes → sitemap.xml
data/schema.json                     Canonical Person block → JSON-LD on every page
data/highlights.json                 Bookshelf highlights → tables on / and /bookshelf
data/episodes.json                   Branch Out archive → tables on /podcast

tools/build.mjs                      Regenerates all three
tools/qa.mjs                         Automated QA
```

## Commands

```bash
node tools/build.mjs          # regenerate tables, JSON-LD, sitemap
node tools/build.mjs --sync   # same, plus verify highlights against the live catalog
node tools/qa.mjs             # offline QA
node tools/qa.mjs --links     # QA + live external and sameAs link check
npm run serve                 # preview at http://127.0.0.1:4321
npx wrangler deploy --dry-run # confirm the asset list before pushing
```

The site has no runtime dependencies. Node 18+. `wrangler` is a devDependency,
used only to deploy.

## The three rules

**1. Never hand-edit generated output.** The bookshelf tables in `bookshelf.html`
and `index.html`, the JSON-LD block in every page, and `sitemap.xml` are all
generated. Edit `data/*.json` and run `node tools/build.mjs`.

**2. Read DESIGN.md before adding a component.** The design is a system, not a
palette. Reaching for a card grid means you've stopped designing — the whole
reason this version doesn't look generated is that every list is shaped like its
own content.

**3. Run `node tools/qa.mjs --links` before every push.** Exit code 1 means don't
push. Full list of what it enforces is in DEPLOY.md § 2.

## How the schema stays consistent

`data/schema.json` holds one canonical Person block, transcribed from the Notion
credential note. `tools/build.mjs` injects it into all four pages, so "the
`sameAs` array is identical on every property" is true *by construction*. When
`branchoutpodcast.com` goes live, one edit updates every page.

Claim-bearing fields are gated by page (`pageGated`): `hasCredential`,
`alumniOf` and `worksFor` ship only on `/about`; `address` only on `/about` and
`/connect`. Every page carries the same `@id`, so the graph still resolves to one
entity — the claims just aren't asserted where they aren't shown. QA fails the
build if a gated field leaks or an asserted name isn't in the visible copy.

## How the Bookshelf stays fed from the catalog

`data/highlights.json` keys each highlight by its `id` in the upstream catalog at
`bookshelf.drost.us/books.json`. `--sync` fetches that catalog and warns when an
entry is removed or its author/year drifts. Titles are stored locally because
every upstream `title` field is currently an empty string — DEPLOY.md § 5.

Output is static HTML on purpose. Fetching the catalog client-side would keep the
highlights out of the served markup, which is the entire SEO point of the page.

## Phase status

| Page | Route | Status | Notes |
|---|---|---|---|
| Home | `/` | **live** | — |
| About | `/about` | **live** | Credentials per Notion rev. 2026-11-08 |
| Advising | `/advising` | **live** | Draft copy — Alex to rewrite in his words |
| Built | `/built` | **live** | Fed from vibe.drost.us |
| Podcast | `/podcast` | **live** | Archive generated from `data/episodes.json` |
| Talks | `/talks` | **live** | A record, not a booking page — Alex isn't pursuing speaking |
| Bookshelf | `/bookshelf` | **live** | highlight sign-off |
| Connect | `/connect` | **live** | — |
| Not found | `/404` | **live** | — |
| Thoughts | `/thoughts` | B | 2 written pieces |
| Off the Clock | TBD | B | name + contents |

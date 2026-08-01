# alexdrost.com

Personal site for Alex Drost — advisor, speaker, and CPA. The narrative property in the
portfolio: drost.us is the directory, alex.drost.us is the card, this one tells the story.

Static HTML. No framework, no bundler, no build step on the host. Cloudflare Workers Static
Assets serves `public/` as-is.

**Start with [`DEPLOY.md`](DEPLOY.md).** It has the three required find/replace edits,
the exact deploy steps, and the QA checklists.

---

## Layout

Everything Cloudflare serves lives in `public/`. Everything else — tooling, source data,
these docs — sits outside it and is never deployed or crawlable.

```
wrangler.jsonc                       Scopes assets to ./public. DO NOT DELETE — see below.

public/                              ← the deployed directory, and nothing else
  index.html          /              Home
  about.html          /about         About — richest schema, CB reference
  bookshelf.html      /bookshelf     Curated highlights (GENERATED — do not hand-edit)
  connect.html        /connect       Formspree form, geo signal
  404.html                           Styled not-found page, noindex, not in the sitemap
  alex-drost.jpg                     CANONICAL headshot. Every property's schema
                                     `image` points at this exact URL.
  assets/css/site.css                Everything visual.
  assets/fonts/fraunces-*.woff2      Self-hosted display face (SIL OFL).
  favicon.svg
  robots.txt
  sitemap.xml                        GENERATED — never hand-edit

data/site.json                       Source of truth for routes → sitemap.xml
data/highlights.json                 Source of truth for the Bookshelf highlights
data/schema.json                     Source of truth for the JSON-LD on every page

tools/build.mjs                      Regenerates bookshelf.html, all JSON-LD, sitemap.xml
tools/qa.mjs                         Automated QA against the handoff guardrails
```

**Why `wrangler.jsonc` is committed.** Without it, `wrangler deploy` generates its own with
`"directory": "."` and uploads the whole repo as site assets — including the `node_modules`
it just installed for itself, where `workerd` is 122 MiB against a 25 MiB per-asset ceiling.
The deploy fails before it ever reaches the site. See DEPLOY.md § 1.0.

## Commands

```bash
node tools/build.mjs          # regenerate bookshelf highlights + sitemap
node tools/build.mjs --sync   # same, plus verify highlights against the live catalog
node tools/qa.mjs             # offline QA
node tools/qa.mjs --links     # QA + live external link check
npm run serve                 # preview at http://127.0.0.1:4321
npx wrangler deploy --dry-run # confirm the asset list before pushing
```

The site itself has no dependencies. Node 18+ (uses built-in `fetch`). `wrangler` is a
devDependency, used only to deploy.

## The two rules

**1. Never hand-edit generated output.** The book list in `bookshelf.html`, the
`<script type="application/ld+json">` block in every page, and `sitemap.xml` are all
generated. Edit `data/highlights.json`, `data/schema.json`, or `data/site.json`, then run
`node tools/build.mjs`.

**2. Run `node tools/qa.mjs --links` before every push.** It enforces the handoff's
guardrails mechanically: unique titles and descriptions, correct canonicals, schema that
asserts only what's visible, a sitemap that matches the routes that actually exist, nav
with no dead entries, no prose reused from drost.us, one geo mention per page, 8–12
bookshelf titles, no third-party font requests, no `email`/`telephone` on the Person block,
and a `wrangler.jsonc` that scopes assets to `./public` with nothing private inside it.
Exit code 1 means don't push.

## How the schema stays consistent

`data/schema.json` holds one canonical Person block, transcribed from the Notion credential
note. `tools/build.mjs` injects it into all four pages, so "the sameAs array is identical on
every property" is true *by construction* rather than by discipline — and when `drost.group`
or `branchoutpodcast.com` go live, one edit updates every page.

Claim-bearing fields are gated by page (`pageGated`): `hasCredential`, `alumniOf`, and
`worksFor` ship only on `/about`; `address` ships only on `/about` and `/connect`. Every page
carries the same `@id`, so the graph still resolves to one entity — the claims just aren't
asserted where they aren't shown. `tools/qa.mjs` fails the build if a gated field leaks or if
an asserted name isn't in the visible body copy.

## How the Bookshelf stays fed from the catalog

`data/highlights.json` keys each highlight by its `id` in the upstream catalog at
`bookshelf.drost.us/books.json`. `--sync` fetches that catalog and warns when an entry
has been removed or its author/year has drifted. Titles are stored locally because every
upstream `title` field is currently an empty string — see DEPLOY.md § 5.

The rendered output is static HTML, deliberately. Client-side fetching the catalog would
mean the highlights aren't in the served HTML, which is the whole SEO point of the page.

## Phase status

| Page | Route | Phase | Blocked on |
|---|---|---|---|
| Home | `/` | **A — live** | — |
| About | `/about` | **A — live** | — |
| Bookshelf | `/bookshelf` | **A — live** | highlight sign-off |
| Connect | `/connect` | **A — live** | — |
| Not found | `/404` | **A — live** | — |
| Thoughts | `/thoughts` | B | 2 written pieces |
| Speaking | `/speaking` | B | **unblocked** — topics + venues now supplied |
| Off the Clock | TBD | B | name + contents decision |

See [`PHASE-B.md`](PHASE-B.md).

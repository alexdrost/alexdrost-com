# Phase B — what ships next, and what it needs from you

Phase A is four complete pages plus a 404. That's a legitimate, indexable site
that starts accruing trust on day one. The remaining pages are specified here so
they can be built the moment the content exists — **and not before**. A thin page
is a real negative, not a neutral placeholder.

Nothing here blocks launch.

---

## The publish loop

Identical for every Phase B page and every Thoughts post.

1. Build the page as a complete `public/<name>.html`, using the components in
   [`DESIGN.md`](DESIGN.md). Do not invent a new component.
2. `data/site.json` → move the entry from `phaseB` into `routes`.
3. Add the link to the nav in **every** page — masthead *and* footer. The nav is
   hand-written so it can never drift ahead of what exists.
4. `node tools/build.mjs` — regenerates the sitemap and all schema blocks.
5. `node tools/qa.mjs --links` — must exit 0.
6. Commit and push. Cloudflare deploys automatically.
7. Search Console → resubmit sitemap → URL-inspect the new page → **Request
   Indexing**.

Step 4 is the one people skip. QA fails the build if you do.

---

## Speaking — shipped as `/talks`

Built as a record of the 18 engagements and four topics, with no booking
prompt: per the Notion credential note (2026-11-08), Alex is not pursuing
speaking and "Speaker" is out of every title. Topic descriptions are still
open; the page lists topic names only rather than invent them. The interim
Speaking block on `/about` is gone.

---

## Thoughts — `/thoughts`

**Ships when:** 2 pieces are written. An index with one post looks abandoned;
with two it looks started.

- Index at `/thoughts` — newest first, title, date, one-line excerpt. A ledger.
- Posts at `/thoughts/<slug>` — each its own indexable URL. That's the entire
  point of the section.
- Published via the Markdown → Cowork → GitHub loop. No CMS.

Starter topics already agreed — the reading angle is easiest because the material
is already in your head:

- "Five books that changed how I think about execution"
- "Why I read (and why I keep the list public)"
- "Does listening to an audiobook count as reading?"

**Build note:** posts live in `public/thoughts/`, so this is the one Phase B page
where the route pattern differs. Add each post to `data/site.json` → `routes`
individually — `/thoughts` alone in the sitemap won't get the posts crawled.

---

## Off the Clock — route TBD

**Ships when:** you decide the name and the contents.

**Name.** Recommendation stands: **"Off the Clock."** "Adventures" reads
travel-specific and will box the page in the first time you want to put something
on it that isn't a trip.

**Contents.** Send the raw list — no need to organize it. Light, personal,
low-pressure. Not thought leadership. It pairs naturally with the reading angle
and the vibe-coding projects, and it's the page where personality is the point.

---

## Also outstanding (not a page)

**The portrait.** Installed — the canonical headshot at `/alex-drost.jpg`.

**Credentials once held back are now confirmed** in the Notion note and on
`/about`: Great Lakes Capital Connection (Executive Committee, 2019–2025) and
MICPA Emerging Leader (2018).

**The ~$1B transaction figure.** Confirmed in the Notion note (Aug 2026) and
now on `/` and `/about` as "nearly $1 billion" in transactions led.

**The `businessofaccounting.com` URL** was corrected in the Notion note on 2026-09-14.

**Keep the "Currently" note current.** It's in the hero aside on `/`. A stale one
is worse than none — it's the single most human thing on the site.

The rule for anything added later runs one way only: it appears in the visible
copy **first**, and may then be asserted in `data/schema.json`. Never the
reverse — QA fails the build otherwise.

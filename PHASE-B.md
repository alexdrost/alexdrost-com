# Phase B — what ships next, and what it needs from you

Phase A is four complete pages. That's a legitimate, indexable site that starts accruing
trust on day one. The remaining three pages are specified here so they can be built the
moment the content exists — **and not before**. A thin page is a real negative, not a
neutral placeholder.

Nothing in this file blocks the Phase A launch.

---

## The publish loop (identical for every Phase B page and every Thoughts post)

1. Build the page as a complete `public/<name>.html`.
2. `data/site.json` → move the entry from `phaseB` into `routes`.
3. Add the link to the nav in **every** page — masthead *and* footer. The nav is
   hand-written so it can never drift ahead of what exists.
4. `node tools/build.mjs` — regenerates `sitemap.xml`.
5. `node tools/qa.mjs --links` — must exit 0.
6. Commit and push. Cloudflare deploys automatically.
7. Search Console → resubmit sitemap → URL-inspect the new page → **Request Indexing**.

Step 4 is the one people skip. `tools/qa.mjs` fails the build if you do.

---

## Thoughts — `/thoughts`

**Ships when:** 2 pieces are written. An index with one post looks abandoned; with two it
looks started.

**What you owe:** two finished pieces, in Markdown.

Structure:

- Index page at `/thoughts` — posts newest first, each with title, date, one-line excerpt.
- Individual posts at `/thoughts/<slug>` — each its own indexable URL. That is the entire
  point of the section; the index is not the content.
- Published via the Markdown → Cowork → GitHub loop. No CMS.

Starter topics already agreed — the reading angle is easiest because the material is
already in your head:

- "Five books that changed how I think about execution"
- "Why I read (and why I keep the list public)"
- "Does listening to an audiobook count as reading?"

**Build note:** posts live in `public/thoughts/`, so this is the one Phase B page where the
route pattern differs. Add each post to `data/site.json` → `routes` individually —
`/thoughts` alone in the sitemap won't get the posts crawled.

---

## Speaking — `/speaking`  ·  **UNBLOCKED — build this next**

**Ships when:** you approve the topic descriptions. The blocker is gone.

The Notion credential note (rev. 2026-08-01) supplies both halves the handoff was waiting on.

**Venues — real, named, logged.** 18 engagements 2021–2025 plus a 90-minute AAM Summit 2026
workshop: MICPA (×5), AAM Summit, AAM Growth Council, AAM High Webinar, ACG Boston
Accelerator (×2), BDO Alliance, LEA, Rehmann, Schneider Downs, AON, Winning Ways MPB.

**Topics — four recurring, from the note.**

- Private equity's impact on the accounting profession
- Making the business case for growth
- Business development and intentional networking
- Standing out as a thought leader

That is 4 topics and 12 named organizations — comfortably past the handoff's bar of "3–5
topics, each with a short description" and "venues and audiences spoken to."

**What's still needed from you:** a short description for each of the four topics — what the
room actually gets, in your words. The topic *names* are locked; the descriptions are the one
thing that would otherwise have to be invented, and inventing them is exactly what the
handoff forbids.

The note's own recommended framing: *"Speaks regularly to accounting and advisory audiences —
MICPA, AAM Summit, BDO Alliance, LEA, ACG."* Named organizations beat a raw count, so lead
with the names rather than "18 engagements."

Booking path links to `/connect`.

**When this page ships, delete the interim Speaking section on `/about`.** It exists only to
hold the position until `/speaking` is real, and running both would split the signal.

---

## Off the Clock — route TBD

**Ships when:** you decide the name and the contents.

Two outstanding decisions:

**Name.** Recommendation: **"Off the Clock."** "Adventures" reads travel-specific and will
box the page in the first time you want to put something on it that isn't a trip.

**Contents.** Send the raw list — no need to organize it. Light, personal, low-pressure.
Not thought leadership. It pairs naturally with the reading angle and the vibe-coding
projects, and it's the page where personality is the whole point.

---

## Also outstanding (not a page)

**Two credentials held back pending confirmation.** Both are flagged in the Notion note and
neither is on the site yet:

- **Great Lakes Capital Connection** — Board vs. Executive Committee wording, and dates.
  Omitted entirely until the wording is settled.
- **MICPA Emerging Leader year** — listed on `/about` *without* a year rather than with an
  unconfirmed 2018.

**The ~$1B transaction figure.** The note holds it pending verification and so does the site.
If you can confirm it, it's the strongest concrete credential available and belongs in the
About bio. Until then it stays off.

**Fix the `businessofaccounting.com` URL in the Notion note.** The canonical `sameAs` array
there points at a domain that doesn't resolve. Every future property build will copy that
array. See DEPLOY.md § 4, deviation 1.

The rule for anything added later runs one way only: it appears in the visible credentials
list on `/about` **first**, and may then be asserted in `data/schema.json`. Never the
reverse — `tools/qa.mjs` fails the build otherwise.

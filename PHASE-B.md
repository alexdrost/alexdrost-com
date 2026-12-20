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

## Speaking — `/speaking` · **UNBLOCKED, build this next**

**Ships when:** you approve four topic descriptions. That's the only gap.

The Notion credential note supplies both halves the handoff was waiting on.

**Venues — real, named, logged.** 18 engagements 2021–2025 plus a 90-minute AAM
Summit 2026 workshop: MICPA (×5), AAM Summit, AAM Growth Council, AAM High
Webinar, ACG Boston Accelerator (×2), BDO Alliance, LEA, Rehmann, Schneider
Downs, AON, Winning Ways MPB.

**Topics — four recurring.**

- Private equity's impact on the accounting profession
- Making the business case for growth
- Business development and intentional networking
- Standing out as a thought leader

That's 4 topics and 12 named organizations — past the handoff's bar of "3–5
topics, each with a short description" and "venues and audiences spoken to."

**What's needed from you:** a short description for each of the four — what the
room actually gets, in your words. The topic *names* are locked; the descriptions
are the one thing that would otherwise have to be invented, and inventing them is
exactly what the handoff forbids.

**Design note:** this page is a natural ledger. A venue log — organisation, year,
format — is exactly what `.ledger` is for, and it would be the strongest
credibility artifact on the site. Lead with named organizations, not "18
engagements."

**When it ships, delete the interim Speaking section on `/about`.** It exists
only to hold the position; running both splits the signal.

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

**The portrait.** Currently a placeholder hatch. See DESIGN.md → Portrait — it's
a three-line change once the file exists.

**Two credentials held back pending confirmation.** Both flagged in the Notion
note, neither on the site:

- **Great Lakes Capital Connection** — Board vs. Executive Committee wording and
  dates. Omitted entirely until settled.
- **MICPA Emerging Leader year** — listed *without* a year rather than with an
  unconfirmed 2018.

**The ~$1B transaction figure.** The note holds it pending verification and so
does the site. If you can confirm it, it's the strongest concrete credential
available and belongs in the About bio — and in the `.record` strip, where it
would be the best figure on the page.

**Fix the `businessofaccounting.com` URL in the Notion note.** The canonical
`sameAs` array there points at a domain that doesn't resolve, and every future
property build copies it. DEPLOY.md § 4.

**Keep the "Currently" note current.** It's in the hero aside on `/`. A stale one
is worse than none — it's the single most human thing on the site.

The rule for anything added later runs one way only: it appears in the visible
copy **first**, and may then be asserted in `data/schema.json`. Never the
reverse — QA fails the build otherwise.

# alexdrost.com — Deploy & QA

Phase A: four complete pages (Home, About, Bookshelf, Connect) plus a 404. Static HTML,
shared CSS, self-hosted fonts, generated JSON-LD. No framework, no build step on the host —
Cloudflare serves `./public` as static assets.

`node tools/qa.mjs --links` currently exits **0**. Everything below is exact.

---

## 0. Status — what's done, what's left

| Item | Status |
|---|---|
| Formspree endpoint (`xpqgqryq`) | **Wired.** Needs one live test — step 1.4. |
| Canonical headshot | **Wired** at `/alex-drost.jpg`, 1200×1200, 146 KB. |
| Credentials, bio, schema | **Wired** from the Notion credential note. |
| Fonts | **Self-hosted.** No Google Fonts request on any page. |
| Bookshelf highlights | **Needs your sign-off** — see 0.1. |

### 0.1 Bookshelf highlights — the one remaining required edit

`data/highlights.json` is marked `"status": "DRAFT"`. The ten titles are real books from
your own catalog; the one-line "why" for each was drafted for you. Read them, edit or
swap freely, then:

```
FIND:     "status": "DRAFT — selections and 'why' lines written by Cowork from Alex's own catalog. Real titles, no inventions. Alex to edit or swap before launch.",
REPLACE:  "status": "approved",
```

Then `node tools/build.mjs`. **Never edit the book list inside `bookshelf.html`** — it's
generated and will be overwritten.

### 0.2 If you want a different headshot crop

The image is square, per the Notion rule: *one crop, one file, one address*. To change it,
replace `public/alex-drost.jpg` — same filename, same square aspect. Nothing
else needs touching; `assets/css/site.css` and all four schema blocks already point at
`https://alexdrost.com/alex-drost.jpg`, and every other property's schema `image` should
point at that same URL.

---

## 1. Deploy

> **If you already hit `Asset too large … workerd with a size of 122 MiB`, read § 1.0 first.**
> That's fixed in this version of the repo. Pull it, push, and the deploy goes through.

### 1.0 What went wrong on the first attempt, and what changed

Your Cloudflare project is a **Workers** project (Workers Builds), not Pages — the log line
`Executing user deploy command: npx wrangler deploy` is the tell. That path does something
Pages doesn't:

1. `npx wrangler deploy` finds no `wrangler.jsonc`, so it **generates one** with
   `"assets": { "directory": "." }`.
2. To run at all, it installs itself — creating `node_modules/` at the repo root, which
   contains the `workerd` runtime binary at **122 MiB**.
3. It then uploads *everything* under `.` as static assets. It read **2002 files**.
4. Cloudflare's per-asset ceiling is **25 MiB**. `workerd` is 122 MiB. Deploy dies.

Note it never got as far as your site — it choked on its own tooling.

Three changes fix it, and they're already applied:

| Change | Why |
|---|---|
| All servable files moved into **`public/`** | Scopes the upload. Also stops `DEPLOY.md`, `data/schema.json`, and `tools/qa.mjs` from being served publicly — at repo root they were all fetchable. |
| **`wrangler.jsonc` committed** with `assets.directory: "./public"` | Stops wrangler generating its own config with `"."`. This is the actual fix. |
| `node_modules/` in `.gitignore`; `wrangler` pinned as a devDependency | Belt and braces. `.gitignore` may not have made it into your repo — the log says wrangler *created* one, which means yours wasn't there. Check it's committed. |

Verified locally with the real tool:

```
$ npx wrangler deploy --dry-run
✨ Read 16 files from the assets directory /…/alexdrost-com/public
```

16 files, not 2002. `node tools/qa.mjs` now fails the build if `wrangler.jsonc` goes missing,
points somewhere other than `./public`, or if anything non-public ends up inside `public/`.

**Staying on Workers is the right call** — Cloudflare steers new Git-connected projects there
and Pages is effectively legacy for new work. Nothing about this site needs Pages.

### 1.1 Push the fix

```bash
cd alexdrost-com
git add -A
git commit -m "Scope Workers assets to ./public; commit wrangler.jsonc"
git push
```

If you're starting the repo fresh:

```bash
git init -b main
git add -A          # confirm .gitignore and wrangler.jsonc are staged
git commit -m "alexdrost.com — Phase A"
gh repo create alexdrost-com --private --source=. --push
```

**Check `git status` shows no `node_modules`.** If it does, `.gitignore` didn't make it in.

### 1.2 Cloudflare project settings

Workers & Pages → `alexdrost-com` → **Settings** → **Build**:

| Setting | Value |
|---|---|
| Build command | *(empty)* |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

Leave the deploy command as-is. Everything it needs now comes from the committed
`wrangler.jsonc` — do **not** set an output directory in the dashboard, or it will fight
the config file.

The build will run `bun install` (pulls wrangler from `devDependencies`), then
`npx wrangler deploy`. It should read 16 files and finish in seconds.

### 1.3 Point the domain

Workers project → **Settings** → **Domains & Routes** → **Add** → **Custom domain** →
`alexdrost.com`. Add `www.alexdrost.com` too and redirect it to the apex with a Bulk
Redirect or a Redirect Rule.

Wait for the cert, then confirm in a browser:

- `http://alexdrost.com` → redirects to `https://`
- `https://www.alexdrost.com` → redirects to apex
- `https://alexdrost.com/about` → 200
- `https://alexdrost.com/about.html` → 308 → `/about`
- `https://alexdrost.com/about/` → 308 → `/about`
- `https://alexdrost.com/nope` → styled 404 page, HTTP 404
- `https://alexdrost.com/alex-drost.jpg` → 200 *(other properties reference this URL)*
- `https://alexdrost.com/DEPLOY.md` → **404** *(if this returns 200, the assets directory is
  wrong — the internal docs are being served)*

> `html_handling: "drop-trailing-slash"` in `wrangler.jsonc` is what produces those redirects.
> It's set to match the extensionless, no-trailing-slash canonicals and sitemap entries.
> Changing it to `force-trailing-slash` means regenerating both.

### 1.4 Test the form

Submit the live form at `https://alexdrost.com/connect` with a real message. Formspree
requires confirming the first submission — do it before you announce the site, not after.

### 1.5 Search Console

1. <https://search.google.com/search-console> → Add property → **Domain** → `alexdrost.com`
2. Sitemaps → submit `sitemap.xml`
3. URL Inspection on `https://alexdrost.com/` and `https://alexdrost.com/about` →
   **Request Indexing** on both

### 1.6 Validate schema

Run all four URLs through <https://search.google.com/test/rich-results>. Each should report
a clean `Person`. The `/about` block is the full one — credential, education, employer.

## 2. QA

```bash
node tools/build.mjs --sync    # rebuild highlights, schema, sitemap; verify against the live catalog
node tools/qa.mjs --links      # full check incl. live external and sameAs links
```

Exit 0 means every FAIL-level check passed. Two warnings are expected until you sign off on
the bookshelf and ship `/speaking`.

### QA — content *(human judgement — the script can't do these)*

- [ ] All Phase A copy blocks used verbatim
- [ ] No sentence appears on both this site and drost.us or alex.drost.us
- [ ] CB reference is prose with inline link — no logo or badge
- [ ] Bookshelf shows 8–12 titles, not the full catalog
- [ ] No invented topics, venues, credentials, or dates anywhere
- [ ] Nav contains only pages that exist — no disabled or coming-soon entries
- [ ] Every credential on `/about` is one you're happy to have indexed

### QA — technical *(automated: `node tools/qa.mjs`)*

- [ ] Every page has a unique title tag — *automated*
- [ ] Every page has a unique meta description under ~155 characters — *automated*
- [ ] Canonical tag correct on every page — *automated*
- [ ] All pages render correctly on mobile — **manual: check at 390px**
- [ ] HTTPS active and forced — **manual: step 1.3**
- [ ] robots.txt and sitemap.xml reachable — **manual: hit both URLs**
- [ ] Sitemap lists exactly the routes that exist — *automated*
- [ ] Formspree submission tested and received — **manual: step 1.4**
- [ ] All internal links resolve — *automated*
- [ ] All external links resolve — *automated (`--links`)*
- [ ] No third-party font or script requests — *automated*
- [ ] `wrangler.jsonc` scopes assets to `./public` — *automated*
- [ ] No docs, tooling, or source data inside `public/` — *automated*
- [ ] `/DEPLOY.md` returns 404 on the live site — **manual: step 1.3**

### QA — schema

- [ ] JSON-LD present on every page — *automated*
- [ ] All pages validate clean at Rich Results Test — **manual: step 1.6**
- [ ] `sameAs` byte-identical on all four pages — *automated*
- [ ] Every `sameAs` URL is live — *automated (`--links`)*
- [ ] Schema asserts nothing not visible on the page it's on — *automated*
- [ ] Canonical image URL identical everywhere and the file exists — *automated*
- [ ] No `email` or `telephone` on the Person block — *automated*

### QA — Search Console

- [ ] Property verified
- [ ] Sitemap submitted
- [ ] URL inspection run on Home and About; indexing requested

---

## 3. Do not change

**No prose reuse across properties.** Facts identical, wording distinct. The About bio
carries the same *facts* as the Notion Tier 3 bio but deliberately not the same *words* —
this is a first-person property and reuse would undercut the whole portfolio thesis.
`tools/qa.mjs` checks the known drost.us strings; it can't check phrasing you add later.

**CB reference is prose only.** One sentence with an inline link on `/about`. No logo, no
badge, no card, no section. drost.group remains the one property where Connection Builders
must not appear at all.

**No thin pages at launch.** A page ships complete or it doesn't ship.

**Do not invent content.** If it isn't supplied, it doesn't go on the site.

**Bookshelf is a teaser, not a copy.** 8–12 curated titles, never the 300+ catalog.

**One geo mention per page maximum.** "Detroit" once per page in body copy. Note that
"State of Michigan" and "Michigan Association of CPAs" are organisation and licence names,
not regional framing, and are correctly not counted.

**Schema matches visible content.** Claim-bearing fields are gated in `data/schema.json`
→ `pageGated`. `hasCredential`, `alumniOf`, and `worksFor` ship only on `/about`;
`address` ships only on `/about` and `/connect`. Add a page to a gate only *after* the
content is visible on it.

**Never put `email` or `telephone` on the Person block.** Email lives behind the Formspree
form; the phone number belongs on the drost.group Organization block only.

**One canonical headshot URL.** `https://alexdrost.com/alex-drost.jpg`, everywhere.

**Only servable files go in `public/`.** Build tooling, source JSON, and the internal `.md`
docs stay at the repo root, outside the deployed directory. QA fails the build otherwise.

**Never delete `wrangler.jsonc`.** Without it, `wrangler deploy` generates its own pointing
at `"."` and the deploy fails on the 122 MiB `workerd` binary in `node_modules`.

**Regenerate before every push.** `sitemap.xml` and all four JSON-LD blocks are generated.
`tools/qa.mjs` exits 1 if they've drifted from the JSON.

---

## 4. Deviations — read this

Where the build departs from the two source documents, and why. Six items.

### From the Notion credential note

**1. `businessofaccounting.com` → `thebusinessofaccounting.com`.** The note puts
`https://businessofaccounting.com` in `sameAs` and argues, correctly, that it's the most
valuable node in the array because it's the only one that doesn't read as self-owned.
But that domain is **NXDOMAIN**. The live property is `thebusinessofaccounting.com` —
which is what drost.us links to. The reasoning is right; the URL had a typo. Corrected.
**Fix this in the Notion note**, because every other property will copy the array from there.

**2. `drost.group` held out of `sameAs`.** The note lists it. The domain is **NXDOMAIN** as
of 2026-08-01. The note itself sets the standard — it holds `branchoutpodcast.com` out
"until live," and says "the same weak-node standard… applies here — consistently." Applied
consistently, `drost.group` comes out too. Add it to `data/schema.json` on launch day; one
edit updates all four pages.

**3. `alex.drost.us` kept, but it currently 302-redirects to drost.us.** It's in the
canonical array so it stays, but right now it doesn't serve its own page. Either give it
one or take it out of the portfolio map — a redirect target in `sameAs` is a wasted node.

**4. GLCC and the MICPA year are held out of the visible credentials.** The note flags both
as needing confirmation ("Board vs. Executive Committee wording and dates"; "confirm year:
2018?"). MICPA Emerging Leader is listed *without* a year rather than with an unconfirmed
one; Great Lakes Capital Connection is omitted entirely until the wording is settled. The
~$1B transaction figure is also deliberately absent — the note holds it pending
verification, and an unverified quantitative claim is worse than no claim.

### From the build handoff

**5. `sameAs` now includes `alexdrost.com` itself.** The handoff QA says "sameAs excludes
alexdrost.com itself." The Notion note says the opposite, deliberately: self-references are
ignored by search engines, and one byte-identical array copied everywhere beats nine
hand-maintained variants. **The Notion note wins** — it's newer and designated canonical,
and the reasoning is sound. This QA item is superseded.

**6. Home carries one geo mention, and it's mandated.** The handoff's "geo on Connect and
About only" rule collides with two other mandates in the same document: the Home title tag
is specified as `… — Detroit, MI`, and the Home intro is a verbatim-required copy block
containing "based in Detroit." Verbatim blocks and specified title tags win; `tools/qa.mjs`
counts geo in visible body copy only, and Home has exactly one.

*Also corrected: "The 12 Week Year" is dated 2013, not the 2009 in your catalog.*

---

## 5. Known upstream issues (not this repo)

Found while sourcing the Bookshelf highlights. Both are on bookshelf.drost.us.

**Every `title` field in `books.json` is an empty string** — all 157 entries. Author, ISBN,
year, themes and summaries are populated; titles are blank. That's why `data/highlights.json`
stores titles locally. Fix it upstream and `--sync` will start verifying titles too.

**Two books share one ISBN.** `9781609940652` is attached to both Mo Bunnell (2018) and
Deepak Malhotra (2011). It belongs to Malhotra's *I Moved Your Cheese*; Bunnell's
*The Snowball System* is `9781610399609`.

**Catalog count.** `books.json` returns 151–157 entries against a site claim of "300+ books."
Worth reconciling before the bookshelf page points at it as the full catalog.

---

## 6. Phase B — shipping the next page

Full detail in `PHASE-B.md`. **`/speaking` is now unblocked** — the Notion note supplies
real topics and real venues. The mechanical loop, every time:

1. Build the page as a complete `public/<name>.html`.
2. Add its route to `data/site.json` → `routes`; remove it from `phaseB`.
3. Add it to the nav in **all** pages (masthead + footer). Nav is hand-written on purpose.
4. `node tools/build.mjs` → regenerates sitemap and all schema blocks.
5. `node tools/qa.mjs --links` → must exit 0.
6. Commit, push. Cloudflare deploys on push.
7. Search Console → resubmit sitemap → URL-inspect the new page → Request Indexing.

When `/speaking` ships, **delete the interim Speaking section on `/about`.** Don't run both.

---

## 7. Linking obligations created by this launch

The linking map only works maintained in both directions.

- [ ] **drost.us** — confirm the alexdrost.com directory entry is live and correct
- [ ] **alex.drost.us** — add alexdrost.com to Elsewhere *(and fix the redirect, deviation 3)*
- [ ] **thebusinessofaccounting.com** — add the contextual bio backlink *(highest-value link
      in the portfolio)*
- [ ] **bookshelf.drost.us** — add a return link to alexdrost.com/bookshelf
- [ ] **All properties** — point every schema `image` field at
      `https://alexdrost.com/alex-drost.jpg`
- [ ] **Notion note** — fix the `businessofaccounting.com` URL in the canonical array

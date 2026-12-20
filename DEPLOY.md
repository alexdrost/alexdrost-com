# alexdrost.com — Deploy & QA

Phase A: four complete pages (Home, About, Bookshelf, Connect) plus a 404.
Static HTML, self-hosted fonts, generated JSON-LD. No framework, no build step
on the host — Cloudflare serves `./public` as static assets.

`node tools/qa.mjs --links` exits **0**. Design system is documented in
[`DESIGN.md`](DESIGN.md); read that before changing anything visual.

---

## 0. Status

| Item | Status |
|---|---|
| Design | **Rebuilt** — "Ledger" direction. See DESIGN.md. |
| Formspree (`xpqgqryq`) | Wired. Needs one live test — step 1.4. |
| Credentials, bio, schema | Wired from the Notion credential note. |
| Fonts | Self-hosted, ~95 KB, no third-party requests. |
| `drost.group` | **Now resolves** — added back to `sameAs`. Verify it serves a page (step 2). |
| Portrait | **Placeholder hatch.** See DESIGN.md → Portrait. |
| Bookshelf highlights | **Needs your sign-off** — see 0.1. |

### 0.1 Bookshelf highlights — the one remaining required edit

`data/highlights.json` is marked `"status": "DRAFT"`. The ten titles are real
books from your own catalog; the one-line "why" for each was drafted for you.
Read them, edit or swap freely, then:

```
FIND:     "status": "DRAFT — selections and 'why' lines written by Cowork from Alex's own catalog. Real titles, no inventions. Alex to edit or swap before launch.",
REPLACE:  "status": "approved",
```

Then `node tools/build.mjs`. **Never edit the tables inside `bookshelf.html` or
`index.html`** — both are generated from that one file.

---

## 1. Deploy

### 1.1 Push

```bash
cd alexdrost-com
git init -b main            # or just commit into the existing repo
git add -A                  # confirm .gitignore and wrangler.jsonc are staged
git commit -m "alexdrost.com — Ledger redesign"
git push
```

**Check `git status` shows no `node_modules`.** If it does, `.gitignore` didn't
make it in — that's what caused the first failed deploy.

### 1.2 Cloudflare project settings

Workers & Pages → `alexdrost-com` → **Settings** → **Build**:

| Setting | Value |
|---|---|
| Build command | *(empty)* |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

Everything else comes from the committed `wrangler.jsonc`. Do **not** set an
output directory in the dashboard — it will fight the config file.

> **Why `wrangler.jsonc` is committed.** Without it, `wrangler deploy` generates
> its own with `"directory": "."` and uploads the whole repo as site assets,
> including the `node_modules` it just installed for itself — where `workerd` is
> 122 MiB against a 25 MiB per-asset ceiling. That's the `Asset too large` error
> from the first attempt. Scoping to `./public` also keeps `tools/`, `data/` and
> these `.md` docs off the public internet.

Verify before pushing:

```bash
npx wrangler deploy --dry-run
# ✨ Read 17 files from the assets directory …/public
```

Seventeen, not two thousand.

### 1.3 Point the domain

Workers project → **Settings** → **Domains & Routes** → **Custom domain** →
`alexdrost.com`. Add `www` and redirect it to the apex.

Then confirm in a browser:

- `http://alexdrost.com` → redirects to `https://`
- `https://alexdrost.com/about` → 200
- `https://alexdrost.com/about.html` → 308 → `/about`
- `https://alexdrost.com/about/` → 308 → `/about`
- `https://alexdrost.com/nope` → styled 404, HTTP 404
- `https://alexdrost.com/DEPLOY.md` → **404** *(200 here means the assets
  directory is wrong and the internal docs are being served)*

### 1.4 Test the form

Submit the live form at `/connect`. Formspree requires confirming the first
submission — do it before you announce the site.

### 1.5 Search Console

Add the **Domain** property, submit `sitemap.xml`, URL-inspect Home and About,
request indexing on both.

### 1.6 Validate schema

All four URLs through <https://search.google.com/test/rich-results>. Each should
report a clean `Person`; `/about` carries the full block.

---

## 2. QA

```bash
node tools/build.mjs --sync    # rebuild tables, schema, sitemap; verify against the live catalog
node tools/qa.mjs --links      # full check incl. live external and sameAs links
```

Three warnings are expected until you sign off on the bookshelf, install the
portrait, and ship `/speaking`.

**Watch the `--links` output for `https://drost.group`.** It went from NXDOMAIN
to resolving between builds, so it's back in the canonical `sameAs` array. If it
resolves but doesn't serve a page, pull it back out of `data/schema.json` — a
dead node in the array actively weakens the entity signal.

### QA — content *(human judgement)*

- [ ] All Phase A copy blocks used verbatim
- [ ] No sentence appears on both this site and drost.us or alex.drost.us
- [ ] CB reference is prose with inline link — no logo or badge
- [ ] Bookshelf shows 8–12 titles, not the full catalog
- [ ] No invented topics, venues, credentials, or dates anywhere
- [ ] Nav contains only pages that exist
- [ ] Every credential on `/about` is one you're happy to have indexed
- [ ] The "Currently" note in the hero is actually current

### QA — automated (`node tools/qa.mjs`)

Unique titles and descriptions · canonical correctness · viewport · JSON-LD
parses with one stable `@id` · `sameAs` byte-identical everywhere · schema
asserts only visible content · page-gated claim fields · no `email`/`telephone`
on the Person · sitemap ↔ routes parity · no Phase B routes in the sitemap · nav
has no dead entries · no stub or coming-soon text · internal links resolve ·
external and `sameAs` links live (`--links`) · one geo mention per page · no
prose reused from drost.us · CB prose-only · 8–12 bookshelf titles · design
tokens, mono label system and spine grid intact · no `.eyebrow` pattern · fonts
self-hosted · `wrangler.jsonc` scoped to `./public` · nothing private inside it.

### QA — manual

- [ ] Renders correctly at 390px *(ledger tables become stacked records below 44rem)*
- [ ] HTTPS forced
- [ ] `robots.txt` and `sitemap.xml` reachable
- [ ] Formspree submission tested and received
- [ ] Rich Results Test clean on all four

---

## 3. Do not change

**No prose reuse across properties.** Facts identical, wording distinct. The
About bio carries the same *facts* as the Notion Tier 3 bio but deliberately not
the same *words* — this is the first-person property.

**CB reference is prose only** on `/about`. No logo, badge, card or section.
drost.group remains the one property where Connection Builders must not appear.

**No thin pages.** A page ships complete or it doesn't ship.

**Do not invent content.** If it isn't supplied, it doesn't go on the site.

**Bookshelf is a teaser** — 8–12 titles, never the 300+ catalog.

**One geo mention per page.** Note that "State of Michigan" and "Michigan
Association of CPAs" are organisation and licence names, not regional framing,
and are correctly not counted. The masthead deliberately carries **no** geo — it
would put one on every page.

**Schema matches visible content.** Claim-bearing fields are gated in
`data/schema.json` → `pageGated`. Add a page to a gate only *after* the content
is visible on it.

**Never put `email` or `telephone` on the Person block.**

**One canonical headshot URL:** `https://alexdrost.com/alex-drost.jpg`.

**Never delete `wrangler.jsonc`.**

**Regenerate before every push.** `sitemap.xml`, all four JSON-LD blocks and both
bookshelf tables are generated.

---

## 4. Deviations from the source documents

**1. `businessofaccounting.com` → `thebusinessofaccounting.com`.** The Notion
note's canonical array points at a domain that is NXDOMAIN. The live property is
`thebusinessofaccounting.com`. The note's reasoning for including it is right;
the URL has a typo. **Still needs fixing in the Notion note** — every future
property build copies that array.

**2. `drost.group` is back in.** Held out on 2026-08-01 because it was NXDOMAIN.
It now resolves, so the array matches Notion again. Confirm with `--links`.

**3. `alex.drost.us` 302-redirects to drost.us.** Kept per the canonical array,
but it isn't a distinct property. Either give it its own page or take it out.

**4. `sameAs` includes `alexdrost.com` itself.** The handoff QA says exclude it;
the Notion note deliberately includes it. **Notion wins** — newer, designated
canonical, and the reasoning is sound. That QA item is superseded.

**5. Home carries one geo mention, and it's mandated.** The handoff's "geo on
Connect and About only" rule collides with its own mandated Home title tag
(`— Detroit, MI`) and its verbatim Home intro ("based in Detroit"). Verbatim
blocks and specified title tags win; QA counts visible body copy only.

**6. Held back pending confirmation:** the ~$1B transaction figure, Great Lakes
Capital Connection (board wording unconfirmed), and the MICPA Emerging Leader
year — listed without a year rather than with an unconfirmed 2018.

**7. Nav labels are Index / About / Reading / Connect.** Routes are unchanged
(`/`, `/about`, `/bookshelf`, `/connect`) and so are the title tags. The nav is
the site's own voice; the title tags are the search-facing strings.

---

## 5. Known upstream issues (not this repo)

**Every `title` field in `bookshelf.drost.us/books.json` is an empty string** —
all 157 entries. Author, ISBN, year, themes and summaries are populated. That's
why `data/highlights.json` stores titles locally.

**Two books share one ISBN.** `9781609940652` is on both Mo Bunnell (2018) and
Deepak Malhotra (2011). It belongs to Malhotra's *I Moved Your Cheese*;
Bunnell's *The Snowball System* is `9781610399609`.

**Catalog count.** `books.json` returns 151–157 entries against a site claim of
"300+ books."

---

## 6. Phase B

Full detail in [`PHASE-B.md`](PHASE-B.md). `/speaking` is unblocked — topics and
venues are in hand; only the four topic descriptions are missing.

The loop, every time: build `public/<name>.html` → add the route to
`data/site.json` → add it to the nav in **all** pages → `node tools/build.mjs` →
`node tools/qa.mjs --links` → commit → resubmit the sitemap and request indexing.

When `/speaking` ships, **delete the interim Speaking section on `/about`.**

---

## 7. Linking obligations

- [ ] drost.us — confirm the alexdrost.com directory entry
- [ ] alex.drost.us — add alexdrost.com to Elsewhere, and fix the 302
- [ ] thebusinessofaccounting.com — contextual bio backlink *(highest-value link)*
- [ ] bookshelf.drost.us — return link to alexdrost.com/bookshelf
- [ ] drost.group — cross-link now that it's live
- [ ] All properties — point schema `image` at `https://alexdrost.com/alex-drost.jpg`
- [ ] **Notion note — fix the `businessofaccounting.com` URL**

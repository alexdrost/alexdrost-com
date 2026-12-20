# alexdrost.com — the design system

Read this before changing anything visual. The point of writing it down is that
the site drifts back toward a template the moment someone adds a component that
doesn't belong to the system.

---

## The idea

Alex is numerate and literate at the same time. A CPA and investment banker who
ended up doing narrative work — *"I can see where the numbers and the plan
disagree."*

So the page is set like a well-made financial document: a visible structural
spine, mono metadata, running indices, tabular figures, ruled rows — with warm
first-person prose living inside that frame. **Ledger structure, editorial
voice.**

That tension is the whole design. Everything below serves it.

---

## Why the previous version read as generic

Worth keeping, because these are the failure modes to watch for. The first build
was competent and completely anonymous. Specifically:

| Tell | Fix applied |
|---|---|
| Centred single column, everything max-width'd | Asymmetric spine: a hairline at `--rail` (9.5rem) with labels hanging left and content running right |
| Every section the same weight, same padding, hairline between | Sections still ruled, but the rail carries §-numbered markers so the page reads as an indexed document, not a stack of bands |
| "Big name + tagline + photo right" hero | Name set at up to 9.5rem in Instrument Serif, with a third column carrying the portrait **and a live "Currently" note** |
| Letterspaced small-caps eyebrows (`WHAT I DO`, `ELSEWHERE`) | Killed entirely. All labels are IBM Plex Mono 11px with a red `§` index. `tools/qa.mjs` fails the build if a `.eyebrow` class reappears |
| A 3-up card grid for "What I do" | Numbered hanging entries |
| Generic link lists with right-aligned grey text | Ledger tables — every list is shaped like its own content |
| No density; a person with a real record showing none of it | The `.record` strip: 15 / 100+ / 300+ / 18, tabular figures, real weight |
| Tasteful-default warm paper + serif + system sans | Bone paper `#EEEBE3`, Instrument Serif display, Inter Tight body, Plex Mono data, one ledger red |

The single biggest change is the last row of that table but one: **the site is
now informed**. Alex has 15 years, 100+ episodes, 300+ books, 18 talks and 12
named venues, and the page says so.

---

## Tokens

All in `public/assets/css/site.css` under `:root`. Never hardcode a colour.

```
--paper      #EEEBE3   bone stock, cooler than the usual warm off-white
--paper-2    #E6E2D8   row hover, portrait ground
--ink        #14130F   body and display
--ink-2      #5A554A   secondary prose
--ink-3      #8A8478   labels
--rule       #CFC8B8   hairlines
--rule-hard  #A9A08C   link underlines, portrait border
--red        #A02C1E   ledger red
```

**The red is a mark, never a voice.** It appears on: the masthead dot, `§`
indices, row numbers, the `+` on figures, hover states, and the claim highlight.
It never sets body copy and never fills a large area.

Deliberately distinct from the siblings: drost.us is near-black, drost.group is
light/teal/amber. This is the bone-and-red one.

---

## Type

| Role | Face | Notes |
|---|---|---|
| Display | **Instrument Serif** 400 | `h1`, `.claim`, `.ledger .ttl`, `.fig b`, `.entry h3`. High contrast, slightly quirky, does all the editorial work. Display only — never body. |
| Body | **Inter Tight** variable | Tighter than Inter, less "default web". |
| Data | **IBM Plex Mono** 400/500 | The entire label system, indices, years, domains, form labels. |

All three self-hosted (SIL OFL), ~95 KB total, zero third-party requests.
`tools/qa.mjs` fails if a Google Fonts URL reappears.

**Scale contrast is the point.** `h1` runs to 9.5rem; labels are 11px. Nothing
lives in the safe middle.

---

## Components

Each is shaped like its content. Do not add a generic card.

- **`.row` / `.rail`** — the spine grid. Every section uses it. `.row--aside`
  adds the third column used only in heroes.
- **`.record`** — four tabular figures, ruled. For counts with real weight.
- **`.ledger`** — the workhorse. Bookshelf rows, credentials, link lists, the
  404 index. Same ruled indexed table, different columns per page. Below 44rem
  it stops being a table and becomes stacked records (index hangs top-right).
- **`.entry`** — hanging numbered prose entries. For Practice.
- **`.now`** — the "Currently" list in the hero aside. **Keep this fresh.** A
  stale one is worse than none; it is the single most human thing on the page.
- **`.claim` + `.hl`** — the positioning line with a hand-drawn-feeling
  highlight rather than a coloured word.

---

## Portrait

Currently a low-contrast hatch placeholder, so a missing image reads as
*reserved* rather than *broken*.

To install the real one:

1. Drop the file at `public/alex-drost.jpg` — square, 1200×1200, ~150 KB.
2. In `site.css`: `--portrait: url("/alex-drost.jpg");`
3. Remove `portrait--tbd` from the two `.portrait` divs (`index.html`, `about.html`).

The schema `image` field already points at `https://alexdrost.com/alex-drost.jpg`
on every page. One crop, one file, one address — every other property's schema
`image` should point at that same URL.

---

## Rules that keep it from drifting

1. **No letterspaced small-caps labels.** Ever. Mono, 11px, uppercase, with a
   red index where a marker helps. Enforced.
2. **Every list is shaped like its content.** If you're reaching for a card
   grid, you've stopped designing.
3. **Numbers get weight.** Counts, years, indices are tabular and set in the
   display face. They are content, not decoration.
4. **One red mark per idea.** If two reds compete in a viewport, remove one.
5. **The rail is structure, not decoration.** If a section doesn't need a label,
   leave the rail empty — don't invent one.
6. **Never hand-edit generated output.** The bookshelf tables, every JSON-LD
   block and `sitemap.xml` come from `data/*.json` via `node tools/build.mjs`.

`node tools/qa.mjs` checks 1, 6, the token set and the spine grid on every page,
plus every content and SEO guardrail from the original handoff.

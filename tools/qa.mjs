#!/usr/bin/env node
/**
 * alexdrost.com — automated QA
 *
 *   node tools/qa.mjs            all offline checks
 *   node tools/qa.mjs --links    also request every external + sameAs URL
 *
 * Covers the mechanical half of the handoff's QA checklists, plus the deploy
 * config and the design-system invariants. The judgement half — voice, copy
 * accuracy, "no invented content" — stays a human checklist in DEPLOY.md.
 *
 * Exit code 1 if any FAIL. WARNs do not fail the build.
 */

import { readFile, access, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_LINKS = process.argv.includes('--links');

let fails = 0, warns = 0;
const pass = (m) => console.log(`  \x1b[32mPASS\x1b[0m  ${m}`);
const fail = (m) => { fails++; console.log(`  \x1b[31mFAIL\x1b[0m  ${m}`); };
const warn = (m) => { warns++; console.log(`  \x1b[33mWARN\x1b[0m  ${m}`); };
const note = (m) => console.log(`  \x1b[2mnote\x1b[0m  ${m}`);
const head = (m) => console.log(`\n\x1b[1m${m}\x1b[0m`);
const mark = () => { const n = fails; return () => fails === n; };
const passIf = (m, msg) => { if (m()) pass(msg); };

const read = (p) => readFile(join(ROOT, p), 'utf8');
const exists = (p) => access(join(ROOT, p)).then(() => true, () => false);

// Everything servable lives under public/. tools/, data/ and the internal .md
// docs sit outside it on purpose so they are never deployed or crawlable.
const PUBLIC = 'public';
const pub = (p) => `${PUBLIC}/${p.replace(/^\//, '')}`;

/** Visible body copy only — <head>, comments and scripts removed. */
const bodyText = (html) =>
  html
    .replace(/<head>[\s\S]*?<\/head>/i, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

const pick = (h, re) => (h.match(re) || [])[1];
const all = (h, re) => [...h.matchAll(re)].map((m) => m[1]);

const site = JSON.parse(await read('data/site.json'));
const ORIGIN = site.origin.replace(/\/$/, '');
const CANON = JSON.parse(await read('data/schema.json'));
const highlights = JSON.parse(await read('data/highlights.json'));

const pages = [];
for (const r of site.routes) {
  if (!(await exists(pub(r.file)))) { fail(`route ${r.path} → missing ${pub(r.file)}`); continue; }
  pages.push({ ...r, html: await read(pub(r.file)) });
}

/* ------------------------------------------------------------------- head */
head('Head & meta');

const titles = new Map(), descs = new Map();
let descLenOk = true;

for (const p of pages) {
  const title = pick(p.html, /<title>([\s\S]*?)<\/title>/);
  const desc = pick(p.html, /<meta\s+name="description"\s+content="([^"]*)"/);

  if (!title) fail(`${p.path} — no <title>`);
  else if (titles.has(title)) fail(`${p.path} — duplicate title, shared with ${titles.get(title)}`);
  else titles.set(title, p.path);

  if (!desc) fail(`${p.path} — no meta description`);
  else {
    if (descs.has(desc)) fail(`${p.path} — duplicate description, shared with ${descs.get(desc)}`);
    else descs.set(desc, p.path);
    if (desc.length > 160) { descLenOk = false; fail(`${p.path} — description is ${desc.length} chars (limit ~155)`); }
    else if (desc.length < 70) warn(`${p.path} — description is only ${desc.length} chars`);
  }
}
if (titles.size === pages.length) pass(`${pages.length} unique title tags`);
if (descs.size === pages.length && descLenOk) pass(`${pages.length} unique meta descriptions, all ≤160 chars`);

const canonOk = pages.every((p) => {
  const c = pick(p.html, /<link\s+rel="canonical"\s+href="([^"]*)"/);
  return c === (p.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${p.path}`);
});
if (canonOk) pass('canonical tag correct on every page'); else fail('canonical tag wrong or missing on at least one page');
if (pages.every((p) => /name="viewport"/.test(p.html))) pass('viewport meta on every page');

/* ----------------------------------------------------------------- schema */
head('Schema (JSON-LD)');

const mSchema = mark();
const CANON_SAMEAS = JSON.stringify(CANON.person.sameAs);
const GATED = CANON.pageGated || {};

for (const p of pages) {
  const blocks = all(p.html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
  if (blocks.length !== 1) { fail(`${p.path} — expected exactly 1 JSON-LD block, found ${blocks.length}`); continue; }

  let json;
  try { json = JSON.parse(blocks[0]); }
  catch (e) { fail(`${p.path} — JSON-LD does not parse: ${e.message}`); continue; }

  if (json['@type'] !== 'Person') fail(`${p.path} — @type is "${json['@type']}", expected Person`);

  // The whole point of generating this: one array, byte-identical everywhere.
  if (JSON.stringify(json.sameAs) !== CANON_SAMEAS)
    fail(`${p.path} — sameAs does not match data/schema.json — run \`node tools/build.mjs\``);

  // A single stable @id is what merges the per-page blocks into one entity.
  if (json['@id'] !== CANON.person['@id']) fail(`${p.path} — @id is "${json['@id']}"`);
  if (json.url !== CANON.person.url) fail(`${p.path} — url is "${json.url}"`);
  if (json.image !== CANON.person.image) fail(`${p.path} — image is "${json.image}", expected the canonical one`);

  // Notion guardrails: neither of these ever belongs on a Person.
  for (const banned of ['email', 'telephone'])
    if (json[banned]) fail(`${p.path} — Person must never carry "${banned}" (Organization block only)`);
  if (/synthesist/i.test(json.jobTitle || '')) fail(`${p.path} — "synthesist" must not appear in jobTitle`);

  // Assert only what the page displays.
  const text = bodyText(p.html);
  if (json.address && !/Detroit/.test(text)) fail(`${p.path} — asserts a Detroit address the page does not display`);
  if (json.hasCredential && !/Certified Public Accountant|\bCPA\b/.test(text))
    fail(`${p.path} — asserts hasCredential but the page does not display it`);
  for (const a of json.alumniOf || [])
    if (!text.includes(a.name)) fail(`${p.path} — asserts alumniOf "${a.name}" but the page does not display it`);
  if (json.worksFor && !text.includes(json.worksFor.name))
    fail(`${p.path} — asserts worksFor "${json.worksFor.name}" but the page does not display it`);

  for (const [field, allowed] of Object.entries(GATED))
    if (json[field] && !allowed.includes(p.path))
      fail(`${p.path} — carries "${field}", which is gated to ${allowed.join(', ')}`);
}

for (const u of CANON.person.sameAs)
  if (/^https:\/\/(www\.)?alexdrost\.com\/?$/.test(u))
    note(`sameAs self-reference "${u}" retained per the Notion canonical array (supersedes the handoff QA item)`);

passIf(mSchema, 'JSON-LD generated, single stable @id, canonical sameAs, asserts only visible content');

/* ------------------------------------------------------- robots & sitemap */
head('robots.txt & sitemap.xml');

if (!(await exists(pub('robots.txt')))) fail('robots.txt missing from public/');
else {
  const rb = await read(pub('robots.txt'));
  if (!rb.includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) fail('robots.txt does not point at the sitemap');
  else pass('robots.txt present and references the sitemap');
}

if (!(await exists(pub('sitemap.xml')))) fail('sitemap.xml missing — run `node tools/build.mjs`');
else {
  const locs = all(await read(pub('sitemap.xml')), /<loc>([^<]+)<\/loc>/g);
  const want = site.routes.map((r) => (r.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${r.path}`));
  const missing = want.filter((u) => !locs.includes(u));
  const extra = locs.filter((u) => !want.includes(u));
  if (missing.length) fail(`sitemap missing: ${missing.join(', ')} — run \`node tools/build.mjs\``);
  if (extra.length) fail(`sitemap lists routes that do not exist: ${extra.join(', ')}`);
  if (!missing.length && !extra.length) pass(`sitemap lists exactly the ${locs.length} routes that exist`);
  for (const b of site.phaseB || [])
    if (locs.some((u) => u.endsWith(b.path))) fail(`sitemap lists Phase B route ${b.path}, which has not shipped`);
}

/* -------------------------------------------------------------------- nav */
head('Navigation & thin-page guardrails');

const mNav = mark();
const liveRoutes = new Set(site.routes.map((r) => r.path));

for (const p of pages) {
  const navs = [...p.html.matchAll(/<nav[\s\S]*?<\/nav>/g)].map((m) => m[0]).join('');
  for (const href of all(navs, /href="(\/[^"#]*)"/g))
    if (!liveRoutes.has(href)) fail(`${p.path} — nav links to "${href}", which is not a live route`);
  if (/aria-disabled|class="[^"]*disabled/.test(navs)) fail(`${p.path} — nav contains a disabled entry`);

  const body = bodyText(p.html);
  if (/coming soon/i.test(body)) fail(`${p.path} — visible "coming soon" text`);
  if (/lorem ipsum/i.test(body)) fail(`${p.path} — placeholder lorem text`);
  if (/\bTK\b|\[TBD\]|XXXX|YOUR_[A-Z_]+/.test(body)) fail(`${p.path} — unresolved placeholder in visible content`);
}
passIf(mNav, 'nav contains only live routes; no stubs, disabled entries, or coming-soon text');

/* ------------------------------------------------------------------ links */
head('Links');

const internal = new Set(), external = new Set();
for (const p of pages)
  for (const href of all(p.html, /<a\b[^>]*\bhref="([^"]+)"/g)) {
    if (href.startsWith('#')) continue;
    if (/^https?:\/\//.test(href)) external.add(href);
    else if (href.startsWith('/')) internal.add(href);
  }

let internalOk = true;
for (const href of internal) {
  const clean = href.split(/[?#]/)[0];
  if (!liveRoutes.has(clean) && !(await exists(pub(clean)))) { fail(`internal link "${href}" resolves to nothing`); internalOk = false; }
}
if (internalOk) pass(`${internal.size} internal links all resolve`);

// Every sameAs URL must be live — a dead node actively weakens the entity signal.
for (const u of CANON.person.sameAs)
  if (!/^https:\/\/(www\.)?alexdrost\.com\/?$/.test(u)) external.add(u);

if (CHECK_LINKS) {
  // 401/403/405/429 mean the host answered but doesn't like the client — a live
  // domain behind a bot filter, not a broken link. A dead domain is ENOTFOUND.
  const SOFT = new Set([401, 403, 405, 406, 429, 503]);
  const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
  for (const href of external) {
    try {
      const res = await fetch(href, { redirect: 'follow', headers: { 'user-agent': UA } });
      if (res.ok) pass(`${href} → ${res.status}`);
      else if (SOFT.has(res.status)) warn(`${href} → ${res.status} (host live; bot filter or rate limit — verify in a browser)`);
      else fail(`${href} → ${res.status}`);
    } catch (e) {
      fail(`${href} → unreachable (${e.cause?.code || e.message})`);
    }
  }
} else {
  console.log(`  ${external.size} external + sameAs links found — re-run with --links to verify`);
}

/* --------------------------------------------------------------- content */
head('Content guardrails');

// One geo mention per page, counted in visible BODY copy. Title tags are
// excluded: the handoff mandates "Detroit, MI" in the Home title AND ships a
// verbatim Home intro containing "based in Detroit". Verbatim blocks win.
// "Michigan" inside an organisation or licence name ("State of Michigan",
// "Michigan Association of CPAs") is not regional framing and is not counted.
const mGeo = mark();
for (const p of pages) {
  const geo = (bodyText(p.html).match(/Detroit(?:,\s*(?:Michigan|MI))?/gi) || []).length;
  if (geo > 1) fail(`${p.path} — geo mention appears ${geo}× in visible body copy (limit: 1)`);
}
passIf(mGeo, 'at most one geo mention per page (body copy)');

const SIBLING_PROSE = [
  'Advisor, speaker, and CPA working at the seam where strategy meets execution',
  '300+ books, catalogued',
  'Writing on the accounting profession',
  'Vibe-coding projects and experiments',
  'Community and connection for professionals',
  'Speaking, writing, and the personal side',
];
const mReuse = mark();
for (const p of pages)
  for (const s of SIBLING_PROSE)
    if (p.html.includes(s)) fail(`${p.path} — reuses prose from drost.us: "${s}"`);
passIf(mReuse, 'no sentence reused from drost.us');

// Connection Builders must be prose with an inline link — never a lockup.
const mCb = mark();
for (const p of pages) {
  if (!/Connection Builders/.test(p.html)) continue;
  if (/<img[^>]*[Cc]onnection[ -][Bb]uilders|class="[^"]*cb-(logo|badge|card)/.test(p.html))
    fail(`${p.path} — Connection Builders rendered as a logo/badge/card`);
  if (/<(h1|h2)[^>]*>[^<]*Connection Builders/.test(p.html))
    fail(`${p.path} — Connection Builders has its own heading/section`);
}
passIf(mCb, 'Connection Builders referenced as prose with an inline link only');

const n = highlights.books.length;
if (n < 8 || n > 12) fail(`bookshelf has ${n} highlights — must be 8–12, not the full catalog`);
else pass(`bookshelf shows ${n} curated titles`);

/* -------------------------------------------------------- design system */
head('Design system');

const mDesign = mark();
const css = await read(pub('assets/css/site.css'));

// The label system is mono. Letterspaced small-caps "eyebrows" are the single
// most common tell of a generated site — this keeps the page from drifting back.
if (!/--mono:\s*"Plex Mono"/.test(css)) fail('the mono token is missing from site.css');
for (const p of pages) {
  if (!/class="lab"|class="[^"]*\blab\b/.test(p.html)) fail(`${p.path} — does not use the .lab mono label system`);
  if (/class="[^"]*\beyebrow\b/.test(p.html)) fail(`${p.path} — uses the generic .eyebrow pattern; use .lab`);
  if (!/class="row"|class="row row--aside"/.test(p.html)) fail(`${p.path} — does not use the .row spine grid`);
}
for (const tok of ['--paper', '--ink', '--red', '--rail', '--serif', '--sans'])
  if (!css.includes(tok)) fail(`design token ${tok} missing from site.css`);
passIf(mDesign, 'label system, spine grid and design tokens intact on every page');

/* --------------------------------------------------------------- deploy */
head('Deploy config');

// Without a committed wrangler.jsonc, `wrangler deploy` writes its own with
// "directory": "." and uploads the whole repo — including the node_modules it
// installed for itself, where workerd is 122 MiB against a 25 MiB ceiling.
const mDeploy = mark();
if (!(await exists('wrangler.jsonc'))) {
  fail('wrangler.jsonc missing — wrangler will generate one with directory "." and try to deploy node_modules');
} else {
  const wr = (await read('wrangler.jsonc')).replace(/^\s*\/\/.*$/gm, '');
  let cfg = null;
  try { cfg = JSON.parse(wr); } catch (e) { fail(`wrangler.jsonc does not parse: ${e.message}`); }
  if (cfg) {
    if (cfg.assets?.directory !== `./${PUBLIC}`)
      fail(`wrangler.jsonc assets.directory is "${cfg.assets?.directory}", expected "./${PUBLIC}"`);
    if (cfg.assets?.html_handling !== 'drop-trailing-slash')
      fail(`wrangler.jsonc html_handling is "${cfg.assets?.html_handling}", expected "drop-trailing-slash"`);
    if (cfg.assets?.not_found_handling !== '404-page')
      warn('wrangler.jsonc not_found_handling is not "404-page"');
    if (cfg.main) warn('wrangler.jsonc declares a "main" Worker script; this site is assets-only');
  }
}
if (!(await exists(pub('404.html')))) fail('public/404.html missing — not_found_handling has nothing to serve');

const leaked = [];
async function walk(dir) {
  for (const e of await readdir(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== 'node_modules') await walk(rel); }
    else if (/\.(md|mjs|log)$/.test(e.name) || e.name === 'package.json') leaked.push(rel);
  }
}
await walk(PUBLIC);
if (leaked.length) fail(`these would be publicly served: ${leaked.join(', ')}`);
for (const d of ['tools', 'data'])
  if (await exists(pub(d))) fail(`${PUBLIC}/${d} exists — tooling and source data must stay outside the deployed directory`);

passIf(mDeploy, `deploy config sound — assets scoped to ./${PUBLIC}, tooling and docs excluded`);

/* ------------------------------------------------------- launch blockers */
head('Pre-launch blockers');

const connect = pages.find((p) => p.path === '/connect');
if (/formspree\.io\/f\/[a-z0-9]{6,}/i.test(connect?.html || '')) pass('Formspree endpoint configured — send one live test before announcing');
else fail('Formspree endpoint missing or malformed');

let fontsOk = true;
for (const f of ['assets/fonts/instrument-serif-400.woff2', 'assets/fonts/inter-tight-var.woff2', 'assets/fonts/plex-mono-400.woff2'])
  if (!(await exists(pub(f)))) { fail(`self-hosted font missing: ${f}`); fontsOk = false; }
for (const p of pages)
  if (/fonts\.(googleapis|gstatic)\.com/.test(p.html)) { fail(`${p.path} — loads fonts from Google; they are self-hosted`); fontsOk = false; }
if (fontsOk) pass('fonts self-hosted — no third-party requests on any page');

if (/--portrait:\s*none/.test(css) || pages.some((p) => p.html.includes('portrait--tbd')))
  warn('portrait is still the placeholder hatch — drop public/alex-drost.jpg in, set --portrait, remove portrait--tbd');
else pass('canonical headshot in place');

if (highlights.status?.startsWith('DRAFT')) warn('data/highlights.json is still marked DRAFT — sign off on the picks and lines');
else pass('bookshelf highlights signed off');

const about = pages.find((p) => p.path === '/about');
if (/INTERIM/.test(about?.html || '')) warn('About carries the interim Speaking block — remove it the day /speaking ships');

/* ------------------------------------------------------------------------ */
console.log(`\n${'─'.repeat(62)}`);
console.log(fails ? `\x1b[31m${fails} FAIL\x1b[0m, ${warns} warn` : `\x1b[32mAll checks passed\x1b[0m — ${warns} warn`);
console.log(`${'─'.repeat(62)}\n`);
process.exit(fails ? 1 : 0);

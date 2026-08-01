#!/usr/bin/env node
/**
 * alexdrost.com — automated QA
 *
 *   node tools/qa.mjs            run all offline checks
 *   node tools/qa.mjs --links    also make a live request to every external link
 *
 * This covers the mechanical half of the handoff's QA checklists. The
 * judgement half (voice, copy accuracy, "no invented content") stays in
 * DEPLOY.md as a human checklist — a script can't verify those.
 *
 * Exit code 1 if any FAIL. WARNs do not fail the build.
 */

import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_LINKS = process.argv.includes('--links');

let fails = 0;
let warns = 0;

const pass = (m) => console.log(`  \x1b[32mPASS\x1b[0m  ${m}`);
const fail = (m) => { fails++; console.log(`  \x1b[31mFAIL\x1b[0m  ${m}`); };
const warn = (m) => { warns++; console.log(`  \x1b[33mWARN\x1b[0m  ${m}`); };
const head = (m) => console.log(`\n\x1b[1m${m}\x1b[0m`);

/** Returns a probe that reports whether any check has failed since it was made. */
const mark = () => { const n = fails; return () => fails === n; };
/** PASS only if nothing failed since `m` was taken. */
const passIf = (m, msg) => { if (m()) pass(msg); };

/** Visible body copy only — <head> (title, meta), comments and scripts removed. */
const bodyText = (html) =>
  html
    .replace(/<head>[\s\S]*?<\/head>/i, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

const read = (p) => readFile(join(ROOT, p), 'utf8');
const exists = (p) => access(join(ROOT, p)).then(() => true, () => false);

// Everything servable lives under public/. tools/, data/, and the internal .md
// docs sit outside it on purpose so they are never deployed or crawlable.
const PUBLIC = 'public';
const pub = (p) => `${PUBLIC}/${p.replace(/^\//, '')}`;

const site = JSON.parse(await read('data/site.json'));
const ORIGIN = site.origin.replace(/\/$/, '');

const pages = [];
for (const r of site.routes) {
  if (!(await exists(pub(r.file)))) { fail(`route ${r.path} → missing file ${pub(r.file)}`); continue; }
  pages.push({ ...r, html: await read(pub(r.file)) });
}

const pick = (html, re) => (html.match(re) || [])[1];
const all = (html, re) => [...html.matchAll(re)].map((m) => m[1]);

/* -------------------------------------------------------------------- head */

head('Head & meta');

const mHead = mark();
const mTitle = mark();
const titles = new Map();
const descs = new Map();
let descLenOk = true;

for (const p of pages) {
  const title = pick(p.html, /<title>([\s\S]*?)<\/title>/);
  const desc = pick(p.html, /<meta\s+name="description"\s+content="([^"]*)"/);
  const canon = pick(p.html, /<link\s+rel="canonical"\s+href="([^"]*)"/);
  const vp = /<meta\s+name="viewport"\s+content="width=device-width, initial-scale=1">/.test(p.html);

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

  const want = p.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${p.path}`;
  if (canon !== want) fail(`${p.path} — canonical is "${canon}", expected "${want}"`);

  if (!vp) fail(`${p.path} — viewport meta missing or non-standard`);
}

if (titles.size === pages.length) pass(`${pages.length} unique title tags`);
if (descs.size === pages.length && descLenOk)
  pass(`${pages.length} unique meta descriptions, all ≤160 chars`);
const canonOk = pages.every((p) => {
  const c = pick(p.html, /<link\s+rel="canonical"\s+href="([^"]*)"/);
  return c === (p.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${p.path}`);
});
if (canonOk) pass('canonical tag correct on every page');
if (pages.every((p) => /name="viewport"/.test(p.html))) pass('viewport meta on every page');

/* ------------------------------------------------------------------ schema */

head('Schema (JSON-LD)');

const mSchema = mark();
const CANON = JSON.parse(await read('data/schema.json'));
const CANON_SAMEAS = JSON.stringify(CANON.person.sameAs);
const GATED = CANON.pageGated || {};

for (const p of pages) {
  const blocks = all(p.html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
  if (blocks.length !== 1) { fail(`${p.path} — expected exactly 1 JSON-LD block, found ${blocks.length}`); continue; }

  let json;
  try { json = JSON.parse(blocks[0]); }
  catch (e) { fail(`${p.path} — JSON-LD does not parse: ${e.message}`); continue; }

  if (json['@type'] !== 'Person') fail(`${p.path} — JSON-LD @type is "${json['@type']}", expected Person`);

  // The whole point of generating this: one array, byte-identical everywhere.
  if (JSON.stringify(json.sameAs) !== CANON_SAMEAS)
    fail(`${p.path} — sameAs does not match data/schema.json byte-for-byte — run \`node tools/build.mjs\``);

  // A single stable @id is what merges the per-page blocks into one entity.
  if (json['@id'] !== CANON.person['@id'])
    fail(`${p.path} — @id is "${json['@id']}", expected "${CANON.person['@id']}"`);
  if (json.url !== CANON.person.url)
    fail(`${p.path} — url is "${json.url}", expected "${CANON.person.url}"`);

  // Notion guardrails: neither of these belongs on a Person.
  for (const banned of ['email', 'telephone'])
    if (json[banned]) fail(`${p.path} — Person schema must never carry "${banned}" (Organization block only)`);
  if (/synthesist/i.test(json.jobTitle || ''))
    fail(`${p.path} — "synthesist" must not appear in jobTitle (prose only)`);

  // Assert only what the page displays.
  const text = bodyText(p.html);

  if (json.address && !/Detroit/.test(text))
    fail(`${p.path} — asserts a Detroit address the page does not display`);

  if (json.hasCredential) {
    const n = json.hasCredential.name || json.hasCredential;
    if (!/Certified Public Accountant|\bCPA\b/.test(text))
      fail(`${p.path} — asserts hasCredential "${n}" but the page does not display it`);
  }

  for (const a of json.alumniOf || [])
    if (!text.includes(a.name)) fail(`${p.path} — asserts alumniOf "${a.name}" but the page does not display it`);

  if (json.worksFor && !text.includes(json.worksFor.name))
    fail(`${p.path} — asserts worksFor "${json.worksFor.name}" but the page does not display it`);

  // Claim-bearing fields must not leak onto pages that don't display them.
  for (const [field, allowed] of Object.entries(GATED))
    if (json[field] && !allowed.includes(p.path))
      fail(`${p.path} — carries "${field}", which is gated to ${allowed.join(', ')}`);

  // The canonical image must exist and be the same address everywhere.
  if (json.image !== CANON.person.image)
    fail(`${p.path} — image is "${json.image}", expected the canonical "${CANON.person.image}"`);
}

const imgPath = CANON.person.image.replace(ORIGIN, '');
if (!(await exists(pub(imgPath)))) fail(`canonical image ${CANON.person.image} — file "${imgPath}" is not in the repo`);
else pass(`canonical image present at ${imgPath} and referenced identically on every page`);

for (const u of CANON.person.sameAs)
  if (/^https:\/\/(www\.)?alexdrost\.com/.test(u))
    console.log(`  ${'\x1b[2m'}note${'\x1b[0m'}  sameAs self-reference "${u}" retained per the Notion canonical array (supersedes the handoff QA item)`);

passIf(mSchema, 'JSON-LD generated, single stable @id, canonical sameAs, asserts only visible content');

/* ----------------------------------------------------------------- sitemap */

head('robots.txt & sitemap.xml');

if (!(await exists(pub('robots.txt')))) fail('robots.txt missing from public/');
else {
  const rb = await read(pub('robots.txt'));
  if (!rb.includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) fail('robots.txt does not point at the sitemap');
  else pass('robots.txt present and references the sitemap');
}

if (!(await exists(pub('sitemap.xml')))) fail('sitemap.xml missing from public/ — run `node tools/build.mjs`');
else {
  const sm = await read(pub('sitemap.xml'));
  const locs = all(sm, /<loc>([^<]+)<\/loc>/g);
  const want = site.routes.map((r) => (r.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${r.path}`));

  const missing = want.filter((u) => !locs.includes(u));
  const extra = locs.filter((u) => !want.includes(u));

  if (missing.length) fail(`sitemap is missing: ${missing.join(', ')} — run \`node tools/build.mjs\``);
  if (extra.length) fail(`sitemap lists routes that do not exist: ${extra.join(', ')}`);
  if (!missing.length && !extra.length) pass(`sitemap lists exactly the ${locs.length} routes that exist`);

  for (const b of site.phaseB || [])
    if (locs.some((u) => u.endsWith(b.path))) fail(`sitemap lists Phase B route ${b.path}, which has not shipped`);
}

/* --------------------------------------------------------------------- nav */

head('Navigation & thin-page guardrails');

const mNav = mark();
const liveRoutes = new Set(site.routes.map((r) => r.path));

for (const p of pages) {
  const navHtml = pick(p.html, /<nav class="nav"[\s\S]*?<\/nav>/) ?? p.html.match(/<nav class="nav"[\s\S]*?<\/nav>/)?.[0] ?? '';
  const navLinks = all(navHtml, /href="(\/[^"#]*)"/g);
  for (const href of navLinks)
    if (!liveRoutes.has(href)) fail(`${p.path} — nav links to "${href}", which is not a live route`);

  if (/aria-disabled|class="[^"]*disabled/.test(navHtml)) fail(`${p.path} — nav contains a disabled entry`);

  const body = bodyText(p.html);
  if (/coming soon/i.test(body)) fail(`${p.path} — visible "coming soon" text`);
  if (/lorem ipsum/i.test(body)) fail(`${p.path} — placeholder lorem text`);
  if (/\bTK\b|\[TBD\]|XXXX/.test(body)) fail(`${p.path} — unresolved placeholder in visible content`);
}
passIf(mNav, 'nav contains only live routes; no stubs, disabled entries, or coming-soon text');

/* ------------------------------------------------------------------- links */

head('Links');

const internal = new Set();
const external = new Set();

for (const p of pages) {
  // Only <a href>; canonical / preconnect / stylesheet hrefs are not navigation.
  for (const href of all(p.html, /<a\b[^>]*\bhref="([^"]+)"/g)) {
    if (href.startsWith('#')) continue;
    if (/^https?:\/\//.test(href)) external.add(href);
    else if (href.startsWith('/')) internal.add(href);
  }
}

let internalOk = true;
for (const href of internal) {
  const clean = href.split(/[?#]/)[0];
  const isRoute = liveRoutes.has(clean);
  const isFile = await exists(pub(clean));
  if (!isRoute && !isFile) { fail(`internal link "${href}" resolves to nothing`); internalOk = false; }
}
if (internalOk) pass(`${internal.size} internal links all resolve`);

for (const href of external)
  if (/alexdrost\.com/.test(href)) warn(`absolute self-link "${href}" — prefer a root-relative path`);

// Every sameAs URL must be live — a dead node in the array actively weakens
// the entity signal, which is the whole reason the array exists.
for (const u of CANON.person.sameAs)
  if (!/^https:\/\/(www\.)?alexdrost\.com\/?$/.test(u)) external.add(u);

if (CHECK_LINKS) {
  // 403/405/429 mean the host answered but doesn't like the client — that's a
  // live domain behind a bot filter (LinkedIn and Cloudflare do this), not a
  // broken link. A dead domain surfaces as ENOTFOUND, and a dead path as 404.
  const SOFT = new Set([401, 403, 405, 406, 429, 503]);
  const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
             '(KHTML, like Gecko) Chrome/126 Safari/537.36';
  for (const href of external) {
    try {
      const res = await fetch(href, { redirect: 'follow', headers: { 'user-agent': UA } });
      if (res.ok) pass(`${href} → ${res.status}`);
      else if (SOFT.has(res.status)) warn(`${href} → ${res.status} (host is live; bot filter or rate limit — verify in a browser)`);
      else fail(`${href} → ${res.status}`);
    } catch (e) {
      fail(`${href} → unreachable (${e.cause?.code || e.message})`);
    }
  }
} else {
  console.log(`  ${external.size} external links found — re-run with --links to verify they resolve`);
}

/* ------------------------------------------------------------------ content */

head('Content guardrails');

// One geo mention per page maximum, counted in visible BODY copy.
// Title tags are excluded: the handoff mandates "Detroit, MI" in the Home
// title tag AND ships a Home intro block containing "based in Detroit" as
// verbatim required copy. Both cannot be honoured under a head-inclusive
// count. Verbatim copy blocks win; see DEPLOY.md → Handoff deviations.
const mGeo = mark();
for (const p of pages) {
  // Count the actual geo signal — "Detroit", with any ", Michigan"/", MI"
  // suffix absorbed into the same mention. "Michigan" inside an organization
  // or licence name ("State of Michigan", "Michigan Association of CPAs") is
  // not regional framing and is deliberately not counted.
  const geo = (bodyText(p.html).match(/Detroit(?:,\s*(?:Michigan|MI))?/g) || []).length;
  if (geo > 1) fail(`${p.path} — geo mention appears ${geo}× in visible body copy (limit: 1 per page)`);
}
passIf(mGeo, 'at most one geo mention per page (body copy)');

// No prose reuse with the sibling properties.
const SIBLING_PROSE = [
  'Advisor, speaker, and CPA working at the seam where strategy meets execution',
  '300+ books, catalogued',
  'Writing on the accounting profession',
  'Vibe-coding projects and experiments',
  'Community and connection for professionals',
  'Speaking, writing, and the personal side',
];
let reuse = false;
for (const p of pages)
  for (const s of SIBLING_PROSE)
    if (p.html.includes(s)) { fail(`${p.path} — reuses prose from drost.us: "${s}"`); reuse = true; }
if (!reuse) pass('no sentence reused from drost.us');

// Connection Builders reference must be prose with an inline link — never a
// logo, badge, card, or dedicated section.
const mCb = mark();
for (const p of pages) {
  if (!/Connection Builders/.test(p.html)) continue;
  if (/<img[^>]*[Cc]onnection[ -][Bb]uilders|class="[^"]*cb-(logo|badge|card)/.test(p.html))
    fail(`${p.path} — Connection Builders rendered as a logo/badge/card; must be prose with an inline link`);
  if (/<(h1|h2)[^>]*>[^<]*Connection Builders/.test(p.html))
    fail(`${p.path} — Connection Builders has its own heading/section; must be a prose mention only`);
}
passIf(mCb, 'Connection Builders referenced as prose with an inline link only');

// Bookshelf count.
const highlights = JSON.parse(await read('data/highlights.json'));
const n = highlights.books.length;
if (n < 8 || n > 12) fail(`bookshelf has ${n} highlights — must be 8–12, not the full catalog`);
else pass(`bookshelf shows ${n} curated titles`);

/* ----------------------------------------------------------------- deploy */

head('Deploy config');

// The failure this guards against: without a committed wrangler.jsonc,
// `wrangler deploy` writes its own with `"directory": "."` and tries to upload
// the entire repo as site assets — including the node_modules it installed for
// itself. node_modules/workerd/bin/workerd is 122 MiB against a 25 MiB per-asset
// ceiling, and the deploy dies. Scoping assets to ./public also keeps tools/,
// data/, and the internal .md docs off the public internet.
const mDeploy = mark();

if (!(await exists('wrangler.jsonc'))) {
  fail('wrangler.jsonc missing — wrangler will generate one with directory "." and try to deploy node_modules');
} else {
  const wr = (await read('wrangler.jsonc')).replace(/^\s*\/\/.*$/gm, '');
  let cfg = null;
  try { cfg = JSON.parse(wr); }
  catch (e) { fail(`wrangler.jsonc does not parse once comments are stripped: ${e.message}`); }

  if (cfg) {
    const dir = cfg.assets?.directory;
    if (dir !== `./${PUBLIC}`)
      fail(`wrangler.jsonc assets.directory is "${dir}", expected "./${PUBLIC}" — "." uploads node_modules and the internal docs`);
    if (cfg.assets?.html_handling !== 'drop-trailing-slash')
      fail(`wrangler.jsonc html_handling is "${cfg.assets?.html_handling}", expected "drop-trailing-slash" to match the canonicals and sitemap`);
    if (cfg.assets?.not_found_handling !== '404-page')
      warn('wrangler.jsonc not_found_handling is not "404-page" — unknown paths get a bare Cloudflare error');
    if (cfg.main)
      warn('wrangler.jsonc declares a "main" Worker script; this site is assets-only');
  }
}

if (!(await exists(pub('404.html')))) fail('public/404.html missing — not_found_handling has nothing to serve');

// Nothing that isn't meant to be public may sit inside public/.
const { readdir } = await import('node:fs/promises');
const leaked = [];
async function walkPublic(dir) {
  for (const e of await readdir(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== 'node_modules') await walkPublic(rel); }
    else if (/\.(md|mjs|log)$/.test(e.name) || e.name === 'package.json') leaked.push(rel);
  }
}
await walkPublic(PUBLIC);
if (leaked.length) fail(`these would be publicly served: ${leaked.join(', ')} — move them out of ${PUBLIC}/`);

for (const d of ['tools', 'data'])
  if (await exists(pub(d))) fail(`${PUBLIC}/${d} exists — build tooling and source data must stay outside the deployed directory`);

passIf(mDeploy, `deploy config sound — assets scoped to ./${PUBLIC}, tooling and docs excluded`);


/* ----------------------------------------------------------- launch blockers */

head('Pre-launch blockers');

const connect = pages.find((p) => p.path === '/connect');
if (connect?.html.includes('YOUR_FORM_ID')) fail('Formspree endpoint is still a placeholder');
else if (/formspree\.io\/f\/[a-z0-9]{6,}/i.test(connect?.html || ''))
  pass('Formspree endpoint configured — send one live test submission before announcing');
else fail('Formspree endpoint missing or malformed');

const css = await read(pub('assets/css/site.css'));
if (/--portrait:\s*url\("\/alex-drost\.jpg"\)/.test(css)) pass('portrait points at the canonical headshot');
else fail('--portrait in site.css does not point at /alex-drost.jpg');

let fontsOk = true;
for (const f of ['assets/fonts/fraunces-400.woff2', 'assets/fonts/fraunces-600.woff2'])
  if (!(await exists(pub(f)))) { fail(`self-hosted font missing: ${f}`); fontsOk = false; }
for (const p of pages)
  if (/fonts\.(googleapis|gstatic)\.com/.test(p.html)) {
    fail(`${p.path} — still loads fonts from Google; they are self-hosted now`); fontsOk = false;
  }
if (fontsOk) pass('fonts self-hosted — no third-party requests on any page');

if (highlights.status?.startsWith('DRAFT'))
  warn('data/highlights.json is still marked DRAFT — sign off on the picks and lines');
else pass('bookshelf highlights signed off');

const about = pages.find((p) => p.path === '/about');
if (/BLOCKED/.test(about?.html || '')) warn('About still carries a BLOCKED marker');
if (/INTERIM/.test(about?.html || ''))
  warn('About carries the interim Speaking block — remove it the day /speaking ships, do not run both');

/* -------------------------------------------------------------------------- */

console.log(`\n${'─'.repeat(60)}`);
console.log(fails ? `\x1b[31m${fails} FAIL\x1b[0m, ${warns} warn` : `\x1b[32mAll checks passed\x1b[0m — ${warns} warn`);
console.log(`${'─'.repeat(60)}\n`);
process.exit(fails ? 1 : 0);

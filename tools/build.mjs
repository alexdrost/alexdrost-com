#!/usr/bin/env node
/**
 * alexdrost.com — build step
 *
 *   node tools/build.mjs           regenerate bookshelf tables, JSON-LD, sitemap
 *   node tools/build.mjs --sync    same, but first verify every highlight against
 *                                  the live catalog at bookshelf.drost.us/books.json
 *
 * There is NO framework and NO build step on Cloudflare. This script runs
 * LOCALLY and its output is committed — Cloudflare just serves ./public as
 * static assets. It exists for three reasons:
 *
 *   1. The Bookshelf highlights stay data-driven (data/highlights.json) and can
 *      be fed from the upstream catalog rather than hand-maintained in HTML.
 *   2. One canonical Person block (data/schema.json) is injected into every
 *      page, so "the sameAs array is identical on every property" is true by
 *      construction instead of by discipline.
 *   3. sitemap.xml is generated from data/site.json, so it CANNOT drift out of
 *      sync with the routes that exist. Forgetting the sitemap is the single
 *      most common failure in an incremental build.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SYNC = process.argv.includes('--sync');

const PUBLIC = 'public';
const pub = (p) => join(PUBLIC, p);

const read = async (p) => readFile(join(ROOT, p), 'utf8');
const readJson = async (p) => JSON.parse(await read(p));

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ok = (m) => console.log(`  ✓ ${m}`);
const warn = (m) => console.warn(`  ! ${m}`);

/* -------------------------------------------------------------------------- */
/* 1. Bookshelf                                                                */
/* -------------------------------------------------------------------------- */

async function fetchCatalog(url) {
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const books = Array.isArray(data) ? data : data.books;
    if (!Array.isArray(books)) throw new Error('no "books" array in payload');
    return new Map(books.map((b) => [String(b.id), b]));
  } catch (err) {
    warn(`catalog sync skipped — could not read ${url} (${err.message})`);
    return null;
  }
}

/** The ledger row. One component, used at two lengths. */
const rows = (books) =>
  books
    .map(
      (b, i) => `            <tr>
              <td class="idx">${String(i + 1).padStart(3, '0')}</td>
              <td class="ttl ttl--nw">${esc(b.title)}</td>
              <td class="who">${esc(b.author)}</td>
              <td class="note">${esc(b.why)}</td>
              <td class="yr">${esc(b.year)}</td>
            </tr>`
    )
    .join('\n');

const table = (books) => `        <table class="ledger">
          <thead>
            <tr><th></th><th>Title</th><th>Author</th><th>Why it stuck</th><th style="text-align:right">Pub.</th></tr>
          </thead>
          <tbody>
${rows(books)}
          </tbody>
        </table>`;

async function inject(file, marker, block) {
  const html = await read(file);
  const re = new RegExp(`(<!-- ${marker}:START[\\s\\S]*?-->)[\\s\\S]*?(<!-- ${marker}:END -->)`);
  if (!re.test(html)) throw new Error(`${marker} markers not found in ${file}`);
  await writeFile(join(ROOT, file), html.replace(re, `$1\n${block}\n        $2`));
}

async function buildBookshelf() {
  const data = await readJson('data/highlights.json');
  const books = data.books ?? [];
  const teaser = data.teaserCount ?? 4;

  if (books.length < 8 || books.length > 12) {
    warn(
      `highlights.json has ${books.length} books — the handoff specifies 8–12. ` +
        `This page is a curated teaser, not a copy of the full catalog.`
    );
  }

  if (SYNC) {
    const catalog = await fetchCatalog(data.source);
    if (catalog) {
      ok(`catalog loaded — ${catalog.size} entries`);
      for (const b of books) {
        const entry = catalog.get(String(b.id));
        if (!entry) { warn(`id ${b.id} ("${b.title}") is no longer in the upstream catalog`); continue; }
        if (entry.author && entry.author !== b.author)
          warn(`id ${b.id} author differs — local "${b.author}" vs catalog "${entry.author}"`);
        if (entry.yearPub && Number(entry.yearPub) !== Number(b.year))
          warn(`id ${b.id} ("${b.title}") year differs — local ${b.year} vs catalog ${entry.yearPub}`);
      }
      const empty = [...catalog.values()].filter((b) => !b.title).length;
      if (empty)
        warn(
          `${empty}/${catalog.size} upstream entries have an empty "title" field — ` +
            `titles are held locally in highlights.json until that is fixed upstream`
        );
    }
  }

  await inject(pub('bookshelf.html'), 'HIGHLIGHTS', table(books));
  await inject(pub('index.html'), 'TEASER', table(books.slice(0, teaser)));
  ok(`bookshelf tables — ${books.length} on /bookshelf, ${teaser} on /`);
}

/* -------------------------------------------------------------------------- */
/* 1b. Branch Out archive                                                      */
/* -------------------------------------------------------------------------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const month = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

const episodeTable = (eps, numberFrom) => `        <table class="ledger">
          <thead>
            <tr><th></th><th>Episode</th><th>Guest</th><th style="text-align:right">Aired</th></tr>
          </thead>
          <tbody>
${eps
  .map(
    (e, i) => `            <tr>
              <td class="idx">${String(numberFrom(e, i)).padStart(3, '0')}</td>
              <td class="ttl">${esc(e.title)}</td>
              <td class="who">${esc(e.guest)}</td>
              <td class="yr">${month(e.date)}</td>
            </tr>`
  )
  .join('\n')}
          </tbody>
        </table>`;

async function buildPodcast() {
  const data = await readJson('data/episodes.json');
  const eps = data.episodes ?? [];
  // Episode numbers run oldest-first, so #001 is the first interview.
  const num = new Map([...eps].reverse().map((e, i) => [e, i + 1]));
  const featured = (data.featured ?? []).map((t) => {
    const e = eps.find((x) => x.title === t);
    if (!e) throw new Error(`featured episode "${t}" is not in data/episodes.json`);
    return e;
  });
  await inject(pub('podcast.html'), 'FEATURED', episodeTable(featured, (e) => num.get(e)));
  await inject(pub('podcast.html'), 'ARCHIVE', episodeTable(eps, (e) => num.get(e)));
  ok(`podcast — ${featured.length} featured, ${eps.length} in the archive`);
}

/* -------------------------------------------------------------------------- */
/* 2. JSON-LD                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Pages other than the gated ones drop the fields that make a factual claim.
 * They keep the same @id, so the graph still resolves to a single entity —
 * the claims simply aren't asserted on pages that don't display them.
 */
async function buildSchema(site) {
  const { person, pageGated = {} } = await readJson('data/schema.json');

  for (const route of site.routes) {
    const block = { ...person };
    for (const [field, allowed] of Object.entries(pageGated))
      if (!allowed.includes(route.path)) delete block[field];

    const json = JSON.stringify(block, null, 2)
      .split('\n')
      .map((l, i) => (i === 0 ? l : '  ' + l))
      .join('\n');

    const script = `  <script type="application/ld+json">\n  ${json}\n  </script>`;

    const html = await read(pub(route.file));
    const re = /(<!-- SCHEMA:START[\s\S]*?-->)[\s\S]*?(<!-- SCHEMA:END -->)/;
    if (!re.test(html)) throw new Error(`SCHEMA markers not found in ${route.file}`);
    await writeFile(join(ROOT, pub(route.file)), html.replace(re, `$1\n${script}\n  $2`));
  }

  ok(
    `JSON-LD written to ${site.routes.length} pages ` +
      `(${person.sameAs.length} sameAs nodes; ${Object.keys(pageGated).length} page-gated fields)`
  );
}

/* -------------------------------------------------------------------------- */
/* 3. sitemap.xml                                                              */
/* -------------------------------------------------------------------------- */

async function buildSitemap(site) {
  const origin = site.origin.replace(/\/$/, '');
  const urls = site.routes
    .map((r) => `  <url><loc>${origin}${r.path === '/' ? '/' : r.path}</loc></url>`)
    .join('\n');

  await writeFile(
    join(ROOT, pub('sitemap.xml')),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  );
  ok(`sitemap.xml — ${site.routes.length} routes`);

  if (site.phaseB?.length)
    console.log(
      `    (${site.phaseB.length} Phase B routes intentionally absent: ` +
        site.phaseB.map((r) => r.path).join(', ') + ')'
    );
}

/* -------------------------------------------------------------------------- */

console.log(`\nbuild${SYNC ? ' --sync' : ''}\n`);
const site = await readJson('data/site.json');
await buildBookshelf();
await buildPodcast();
await buildSchema(site);
await buildSitemap(site);
console.log('\ndone. run `node tools/qa.mjs` before committing.\n');

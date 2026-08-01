#!/usr/bin/env node
/**
 * alexdrost.com — build step
 *
 *   node tools/build.mjs           regenerate bookshelf highlights + sitemap.xml
 *   node tools/build.mjs --sync    same, but first verify every highlight against
 *                                  the live catalog at bookshelf.drost.us/books.json
 *
 * There is NO framework and NO build step on Cloudflare. This script runs
 * LOCALLY and its output is committed — Cloudflare just serves ./public as
 * static assets. It exists for exactly two reasons:
 *
 *   1. The Bookshelf highlights stay data-driven (data/highlights.json) and can
 *      be fed from the upstream catalog rather than hand-maintained in HTML.
 *   2. sitemap.xml is generated from data/site.json, so it CANNOT drift out of
 *      sync with the routes that exist. Per the handoff, forgetting the sitemap
 *      is the single most common failure in an incremental build. Run this
 *      every time a page or a post ships.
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
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const ok = (m) => console.log(`  ✓ ${m}`);
const warn = (m) => console.warn(`  ! ${m}`);

/* -------------------------------------------------------------------------- */
/* 1. Bookshelf highlights                                                     */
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

async function buildBookshelf() {
  const data = await readJson('data/highlights.json');
  const books = data.books ?? [];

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
        if (!entry) {
          warn(`id ${b.id} ("${b.title}") is no longer in the upstream catalog`);
          continue;
        }
        if (entry.author && entry.author !== b.author) {
          warn(
            `id ${b.id} author differs — local "${b.author}" vs catalog "${entry.author}"`
          );
        }
        if (entry.yearPub && Number(entry.yearPub) !== Number(b.year)) {
          warn(
            `id ${b.id} ("${b.title}") year differs — local ${b.year} vs catalog ${entry.yearPub}`
          );
        }
      }
      const emptyTitles = [...catalog.values()].filter((b) => !b.title).length;
      if (emptyTitles) {
        warn(
          `${emptyTitles}/${catalog.size} upstream entries have an empty "title" field — ` +
            `titles are held locally in highlights.json until that is fixed upstream`
        );
      }
    }
  }

  const items = books
    .map(
      (b) => `        <li>
          <p class="book__title">${esc(b.title)}</p>
          <p class="book__meta">${esc(b.author)}${b.year ? ` &middot; ${esc(b.year)}` : ''}</p>
          <p class="book__why">${esc(b.why)}</p>
        </li>`
    )
    .join('\n');

  const block = `      <ul class="books">\n${items}\n      </ul>`;

  const file = pub('bookshelf.html');
  const html = await read(file);
  const re =
    /(<!-- HIGHLIGHTS:START[\s\S]*?-->)[\s\S]*?(<!-- HIGHLIGHTS:END -->)/;

  if (!re.test(html)) throw new Error(`markers not found in ${file}`);

  await writeFile(join(ROOT, file), html.replace(re, `$1\n${block}\n      $2`));
  ok(`${file} — ${books.length} highlights written`);

  return books.length;
}

/* -------------------------------------------------------------------------- */
/* 2. JSON-LD                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * One canonical Person block in data/schema.json, injected into every page.
 * This is what makes "the sameAs array is byte-identical on every property"
 * true by construction instead of by discipline.
 *
 * Pages other than the credentialed page drop the fields that make a factual
 * claim (hasCredential, alumniOf, worksFor). They keep the same @id, so the
 * graph still resolves to a single entity — the claims simply aren't asserted
 * on pages that don't display them.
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

    const script =
      `  <script type="application/ld+json">\n  ${json}\n  </script>`;

    const html = await read(pub(route.file));
    const re = /(<!-- SCHEMA:START[\s\S]*?-->)[\s\S]*?(<!-- SCHEMA:END -->)/;
    if (!re.test(html)) throw new Error(`SCHEMA markers not found in ${route.file}`);

    await writeFile(
      join(ROOT, pub(route.file)),
      html.replace(re, `$1\n${script}\n  $2`)
    );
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

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  await writeFile(join(ROOT, pub('sitemap.xml')), xml);
  ok(`sitemap.xml — ${site.routes.length} routes`);

  if (site.phaseB?.length) {
    console.log(
      `    (${site.phaseB.length} Phase B routes are intentionally absent: ` +
        site.phaseB.map((r) => r.path).join(', ') +
        ')'
    );
  }
}

/* -------------------------------------------------------------------------- */

console.log(`\nbuild${SYNC ? ' --sync' : ''}\n`);
const site = await readJson('data/site.json');
await buildBookshelf();
await buildSchema(site);
await buildSitemap(site);
console.log('\ndone. run `node tools/qa.mjs` before committing.\n');

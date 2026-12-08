import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import Parser from 'rss-parser';
import { splitTitle, stripHtml, tokens, isDuplicate, buildPostHtml, slugAge } from './lib.js';
import { wpClient, publicRecentTitles } from './wp.js';

// Minimal .env loader (no extra dependency). Real env vars win.
if (existsSync('.env')) {
  for (const line of (await readFile('.env', 'utf8')).split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const DRY = process.argv.includes('--dry');
const BASE = process.env.WP_BASE_URL || 'https://tamkuhisamachar.com';
const STATUS = process.env.WP_POST_STATUS || 'draft';
const hasCreds = process.env.WP_USER && process.env.WP_APP_PASSWORD && !process.env.WP_APP_PASSWORD.startsWith('xxxx');
const live = !DRY && hasCreds;
if (!DRY && !hasCreds) console.warn('! No WP credentials found -> running in dry-run mode.');
if (STATUS === 'publish') console.warn('! WP_POST_STATUS=publish: posts go LIVE without review.');

const cfg = JSON.parse(await readFile(new URL('../sources.json', import.meta.url), 'utf8'));
const parser = new Parser({ timeout: 20000, headers: { 'User-Agent': 'tamkuhi-autobot/1.0' } });
const report = { startedAt: new Date().toISOString(), mode: live ? `live:${STATUS}` : 'dry-run', sources: [], created: [], skipped: { duplicate: 0, stale: 0, overLimit: 0 }, errors: [] };

// 1) Known titles (for dedupe)
const wp = live ? wpClient({ baseUrl: BASE, user: process.env.WP_USER, appPassword: process.env.WP_APP_PASSWORD }) : null;
const known = (live ? await wp.recentTitles() : await publicRecentTitles(BASE)).map(tokens);

// 2) Fetch all sources (a failing source never stops the run)
const candidates = [];
for (const s of cfg.sources) {
  const t0 = Date.now();
  try {
    const feed = await parser.parseURL(s.url);
    let n = 0;
    for (const it of feed.items) {
      const { title, publisher } = splitTitle(it.title);
      if (!title || !it.link) continue;
      candidates.push({ title, publisher, link: it.link, summary: stripHtml(it.contentSnippet || ''), pubDate: it.isoDate || it.pubDate, category: s.category, source: s.name });
      n++;
    }
    report.sources.push({ name: s.name, ok: true, items: n, ms: Date.now() - t0 });
  } catch (e) {
    report.sources.push({ name: s.name, ok: false, items: 0, ms: Date.now() - t0, error: e.message });
    report.errors.push(`${s.name}: ${e.message}`);
  }
}

// 3) Newest first, filter, dedupe, cap
candidates.sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate));
for (const c of candidates) {
  if (report.created.length >= cfg.maxPerRun) { report.skipped.overLimit++; continue; }
  if (slugAge(c.pubDate) > cfg.maxAgeHours) { report.skipped.stale++; continue; }
  if (isDuplicate(c.title, known)) { report.skipped.duplicate++; continue; }
  known.push(tokens(c.title)); // also dedupes across sources within this run

  const post = { title: c.title, content: buildPostHtml(c), status: STATUS, categories: [c.category] };
  try {
    const res = live ? await wp.createPost(post) : { id: null, link: null };
    report.created.push({ title: c.title, publisher: c.publisher, source: c.source, category: c.category, wpId: res.id, pubDate: c.pubDate });
  } catch (e) {
    report.errors.push(`create "${c.title.slice(0, 40)}": ${e.message}`);
  }
}

report.finishedAt = new Date().toISOString();
await mkdir('reports', { recursive: true });
await writeFile('reports/last-run.json', JSON.stringify(report, null, 2), 'utf8');
console.log(`[${report.mode}] created=${report.created.length} dup=${report.skipped.duplicate} stale=${report.skipped.stale} errors=${report.errors.length}`);
for (const c of report.created) console.log(' +', c.title, `(${c.publisher})`);
// Exit explicitly: keep-alive sockets must not hang scheduled runs.
process.exit(report.sources.every((s) => !s.ok) ? 1 : 0);

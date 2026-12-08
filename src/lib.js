// Pure helpers (no network) so they are unit-testable.

const TAG_RE = /<[^>]*>/g;

export function stripHtml(s = '') {
  return s.replace(TAG_RE, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

// Google News titles look like "Headline - Publisher". Split them.
export function splitTitle(raw = '') {
  const t = stripHtml(raw);
  const i = t.lastIndexOf(' - ');
  if (i > 15) return { title: t.slice(0, i).trim(), publisher: t.slice(i + 3).trim() };
  return { title: t, publisher: '' };
}

// Normalised token set used for duplicate detection (Hindi + English safe).
export function tokens(title = '') {
  return new Set(
    title.toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1)
  );
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

export function isDuplicate(title, knownTokenSets, threshold = 0.7) {
  const t = tokens(title);
  return knownTokenSets.some((k) => jaccard(t, k) >= threshold);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Headline + attribution only. We never copy full articles (copyright).
export function buildPostHtml({ title, publisher, link, summary }) {
  const parts = [];
  if (summary && summary.toLowerCase() !== title.toLowerCase() && summary.length > 40) {
    parts.push(`<p>${esc(summary.slice(0, 280))}${summary.length > 280 ? '…' : ''}</p>`);
  }
  parts.push(
    `<p><em>स्रोत: <a href="${esc(link)}" target="_blank" rel="nofollow noopener noreferrer">${esc(publisher || 'मूल खबर')}</a></em></p>`,
    `<p><small>यह खबर स्वतः संकलित है और संपादकीय समीक्षा के बाद प्रकाशित की गई है।</small></p>`
  );
  return parts.join('\n');
}

export function slugAge(dateStr, now = Date.now()) {
  const t = Date.parse(dateStr);
  return Number.isNaN(t) ? Infinity : (now - t) / 36e5;
}

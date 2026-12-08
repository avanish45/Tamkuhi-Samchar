// Thin WordPress REST client (Application Password, Basic auth over HTTPS).

export function wpClient({ baseUrl, user, appPassword }) {
  const base = baseUrl.replace(/\/$/, '') + '/wp-json/wp/v2';
  const auth = 'Basic ' + Buffer.from(`${user}:${appPassword}`).toString('base64');
  const headers = { Authorization: auth, 'Content-Type': 'application/json', 'User-Agent': 'tamkuhi-autobot/1.0' };

  async function call(path, opts = {}) {
    const res = await fetch(base + path, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
    if (!res.ok) throw new Error(`WP ${opts.method || 'GET'} ${path} -> ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }

  return {
    // Titles of the latest posts in ANY status, for duplicate detection.
    async recentTitles(n = 100) {
      const posts = await call(`/posts?per_page=${n}&status=any&_fields=id,title&orderby=date&order=desc`);
      return posts.map((p) => p.title?.rendered || '');
    },
    async createPost({ title, content, status, categories }) {
      return call('/posts', { method: 'POST', body: JSON.stringify({ title, content, status, categories }) });
    },
  };
}

// Public (unauthenticated) title list: lets dry-run dedupe work without credentials.
export async function publicRecentTitles(baseUrl, n = 100) {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/wp-json/wp/v2/posts?per_page=${n}&_fields=title`, {
    headers: { 'User-Agent': 'tamkuhi-autobot/1.0' },
  });
  if (!res.ok) return [];
  return (await res.json()).map((p) => p.title?.rendered || '');
}

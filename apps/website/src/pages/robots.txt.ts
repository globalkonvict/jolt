// robots.txt.ts: allows every crawler and points at the sitemap.
//
// Why it exists: BUILD_BRIEF section 12 (SEO basics). The sitemap's address
// comes from the site address in product.json, through Astro's `site`.
// Talks to: Astro's `site` setting and the sitemap Starlight generates.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap-index.xml', site)}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });

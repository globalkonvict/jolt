// llms.txt.ts: a plain-text map of the site for language models, in the llms.txt format.
//
// Why it exists: BUILD_BRIEF section 12 (SEO basics, `llms.txt`). It lists every
// docs page with its description, so it never drifts from the pages themselves.
// Talks to: Starlight's docs collection, product.json and Astro's `site`.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import product from '../../../../product.json';

export const GET: APIRoute = async ({ site }) => {
  const pages = (await getCollection('docs')).sort((a, b) => a.id.localeCompare(b.id));
  const link = (id: string) => new URL(id === 'index' ? '/' : `/${id}/`, site).href;
  const lines = [
    `# ${product.name}`,
    '',
    `> ${product.description} Code runs as you type in the Node.js, Bun or Deno already installed, and each line's result appears beside it.`,
    '',
    '## Pages',
    '',
    `- [Download](${link('download')}): installers for macOS, Windows and Linux (coming soon).`,
    ...pages.map(
      (page) => `- [${page.data.title}](${link(page.id)}): ${page.data.description ?? ''}`,
    ),
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

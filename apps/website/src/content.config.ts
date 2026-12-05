// content.config.ts: the website's one content collection, Starlight's docs pages.
//
// Why it exists: Starlight reads its pages from `src/content/docs` through this
// collection. Some of those pages are copied from the repository before each
// build by `scripts/sync-docs.mjs` (ADR 0027).
// Talks to: Starlight's loader and schema.

import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { defineCollection } from 'astro:content';

export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
};

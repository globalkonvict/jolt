// astro.config.mjs: builds the website with Astro and Starlight.
//
// Why it exists: BUILD_BRIEF section 12 and ADR 0027. The site's address, name
// and description come from product.json, so a rename is one edit there. Fonts
// are the app's own files, loaded through Astro's Fonts API so the page does not
// shift when they arrive.
// Talks to: product.json, Starlight, the @fontsource packages and src/.

import starlight from '@astrojs/starlight';
import { defineConfig, fontProviders } from 'astro/config';
import product from '../../product.json' with { type: 'json' };

/**
 * A @fontsource file of the Latin subset.
 * @param {string} family the package name, such as `atkinson-hyperlegible-next`
 * @param {number} weight
 * @param {'normal' | 'italic'} style
 */
function variant(family, weight, style) {
  const file = `${family}-latin-${weight}-${style}.woff2`;
  return { weight, style, src: [`./node_modules/@fontsource/${family}/files/${file}`] };
}

export default defineConfig({
  site: product.websiteUrl,
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Atkinson Hyperlegible Next',
      cssVariable: '--font-ui',
      fallbacks: ['system-ui', 'sans-serif'],
      // `optional`: a font that is not ready at first paint is not swapped in later, so text
      // never reflows (BUILD_BRIEF section 12, no layout shift). The faces above the fold are
      // preloaded, so in practice they are ready.
      display: 'optional',
      options: {
        variants: [
          variant('atkinson-hyperlegible-next', 400, 'normal'),
          variant('atkinson-hyperlegible-next', 700, 'normal'),
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: 'Atkinson Hyperlegible Mono',
      cssVariable: '--font-code',
      fallbacks: ['ui-monospace', 'monospace'],
      display: 'optional',
      options: {
        variants: [
          variant('atkinson-hyperlegible-mono', 400, 'normal'),
          variant('atkinson-hyperlegible-mono', 400, 'italic'),
          variant('atkinson-hyperlegible-mono', 700, 'normal'),
        ],
      },
    },
  ],
  integrations: [
    starlight({
      title: product.name,
      description: product.description,
      customCss: ['./src/styles/starlight.css'],
      components: {
        Head: './src/components/Head.astro',
        Search: './src/components/Search.astro',
        MarkdownContent: './src/components/MarkdownContent.astro',
      },
      sidebar: [
        {
          label: product.name,
          items: [
            { label: 'Home', link: '/' },
            'features',
            { label: 'Download', link: '/download/' },
            'compare',
          ],
        },
        {
          label: 'User guide',
          items: [
            'docs',
            'docs/install',
            'docs/using',
            'docs/settings',
            'docs/shortcuts',
            'docs/troubleshooting',
            'docs/faq',
          ],
        },
        { label: 'Contributing', items: [{ autogenerate: { directory: 'contribute' } }] },
        {
          label: 'Project',
          items: ['changelog', 'roadmap', { label: 'Source code', link: product.repositoryUrl }],
        },
      ],
    }),
  ],
});

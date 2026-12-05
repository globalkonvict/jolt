---
status: accepted
date: 2026-12-05
decision-makers: orchestrator
---

# 0027: Website stack, and how the website shares the app instead of copying it

## Context and Problem Statement

BUILD_BRIEF section 12 asks for a website in `apps/website`, built with Astro and Starlight. The landing page must share the app's design tokens and show the real product. The changelog must be rendered from `CHANGELOG.md`. The site needs Lighthouse 95 or higher in all four categories, no layout shift, and content that works without JavaScript. Each of these is easy to meet with a second copy of something: the tokens, the fonts, the screenshots, or the docs. A second copy goes stale. This ADR records the versions used and how each piece is shared.

## Decision Drivers

- One copy of everything: tokens, fonts, screenshots, results, the changelog, references and contributor guides.
- Fast and stable pages: no web fonts that shift the layout, and images sized for the screen.
- No new runtime services. `pnpm verify --full` builds the site offline once packages are installed.
- Licences compatible with MIT distribution (BUILD_BRIEF section 9.3).

## Considered Options

- Astro with Starlight, sharing the app's files at build time
- Astro with Starlight, with copies of the tokens, screenshots and docs committed in `apps/website`
- A hand-written static site without Starlight

## Decision Outcome

Chosen option: "Astro with Starlight, sharing the app's files at build time", because the brief names both tools and sharing removes every copy that could drift.

The parts, with the versions checked on npm and in Context7 on 2026-12-05:

- **Astro 7.4.14 and Starlight 0.43.2** (both MIT). Astro needs Node.js 22.23.4 or newer, as `apps/website/package.json` `engines` says. The app's own build still needs only 22.12. CI uses Node.js 26 (`.node-version`).
- **Every website package is a dev dependency.** The site is static, so nothing runs on a server. Only the build output reaches a browser: HTML, CSS, images, and the small scripts Starlight and Pagefind (MIT) add.
- **Tokens:** `dark.json` and `light.json` from `apps/desktop/src/theme` are turned into CSS custom properties at build time (`src/lib/tokens.ts`), with the same `--color-*` and `--syntax-*` names the app uses. Starlight's own variables are mapped onto them in `src/styles/starlight.css`.
- **Fonts:** the same `@fontsource` packages as the app, loaded through Astro's Fonts API with the local provider. The faces used above the fold are preloaded, Astro generates fallback faces with matching metrics, and `font-display: optional` means a font that misses first paint is not swapped in later. Without `optional`, the bold title rewrapped when its font arrived (layout shift 0.035 on the landing page).
- **Screenshots:** imported from `docs/screenshots` and resized by Astro's image service into WebP at the sizes each page needs. The image service uses sharp (Apache-2.0), whose libvips binary is LGPL-3.0. libvips runs only during the build and is never shipped in the app or the website. `scripts/check-npm-licenses.mjs` lists it as a dev-only exception, per platform.
- **Results shown as text:** the landing page's listings use runs recorded from the real engine (`apps/desktop/src/ipc/fixtures/recordings.json`). They are turned into rows by the app's own run reducer and result formatter (`apps/desktop/src/state/run.ts`, `apps/desktop/src/results/rows.ts`), so the page shows exactly what the app shows.
- **Interactive demo:** `pnpm --filter website run demo` builds the desktop frontend in browser-preview mode into `public/demo/`, which the landing page opens in place of its first figure. Code with no recording says so; nothing is faked.
- **Markdown from the repository:** `scripts/sync-docs.mjs` copies the changelog, the roadmap, the settings and shortcuts references and the contributor guides into the content folder before each build. These copies are generated and ignored by git. The script turns each file's first heading into the page title. It rewrites relative links: to the page's website address when the target is on the site, otherwise to the file in the repository.
- **Starlight overrides, kept small:** `Head` adds the tokens, fonts and social image; `Search` adds the shortcut hint to the search button's name (WCAG 2.5.3); `MarkdownContent` makes code blocks focusable so a keyboard can scroll them. Each renders Starlight's own component unchanged and adds only that.
- **Checks:** `astro check` for types (`@astrojs/check`, MIT), Vitest for unit tests (already used by the app), Playwright with axe (the app's versions) for WCAG 2.2 AA on every kind of page in both schemes, content without JavaScript and the demo, and Lighthouse 13.7.0 (Apache-2.0) for the scores and zero layout shift. Both run against `dist` served with its real `_headers` (`scripts/serve-dist.mjs`), so a Content Security Policy that breaks a page fails a check.

### Consequences

- Good, because a token, font, screenshot, setting or changelog change appears on the website at the next build with no edit there.
- Good, because the website build fails if the app's result code changes in a way the landing page relies on. `pnpm verify` type-checks the website.
- Bad, because the website now depends on files in `apps/desktop` and `docs`. Moving those files means updating `src/lib/` and `scripts/sync-docs.mjs`.
- Bad, because building the website needs Node.js 22.23.4 or newer.
- Neutral, because relative links in synced files assume a GitHub-style address (`<repositoryUrl>/blob/main/<path>`). The deployment guide says so.

### Confirmation

`pnpm verify --full` builds the website (`full: website build`), runs the end-to-end tests (`full: website e2e (axe, no JS, demo)`), and runs Lighthouse on the landing page and one docs page (`full: lighthouse`). The licence check passes with only the libvips exception added.

## Pros and Cons of the Options

### Copies committed in `apps/website`

- Good, because the website builds on its own.
- Bad, because every copy must be updated by hand and will drift.

### A hand-written static site without Starlight

- Good, because it has fewer dependencies.
- Bad, because the brief names Starlight, and search, the sidebar, the table of contents and the accessible theme switch would all be written again.

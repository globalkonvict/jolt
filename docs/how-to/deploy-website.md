# How to deploy the website

The website in `apps/website` is a static site: `pnpm --filter website run build` writes plain files to `apps/website/dist`. This guide puts those files on Cloudflare Workers, as a Worker with static assets and no script. The site is live at <https://jolt.sarthakwarlock.workers.dev>. Nothing in the repository deploys by itself; the owner deploys by hand ([ADR 0027](../adr/0027-website-stack.md)).

## Before the first deploy

1. Set the real addresses in `product.json`. The site uses `websiteUrl` for canonical links, the sitemap and social images, `releasesUrl` for the download buttons, and `repositoryUrl` for source links. Links to repository files are written as `<repositoryUrl>/blob/main/<path>`, which suits GitHub. For another host, change `rewriteLink` in `apps/website/scripts/sync-docs.mjs`. `README.md` links to the user guide at the same address, so change it there too.
2. Build locally and check the result:

   ```sh
   pnpm install
   pnpm --filter website run build
   pnpm --filter website run e2e:site
   pnpm --filter website run lighthouse
   ```

   The build needs Node.js 22.23.4 or newer, because Astro does. Both checks serve `dist` with the headers from `apps/website/public/_headers`. The end-to-end tests check accessibility, the pages without JavaScript and the demo; Lighthouse fails if a score drops below 95 or anything shifts.

## Deploy with Wrangler

Build as in step 2 above, then upload `dist` with Wrangler, Cloudflare's command-line tool. It reads `apps/website/wrangler.jsonc`: the Worker's name (`jolt`), the folder to upload, and that unknown paths get the site's own `404.html`.

```sh
cd apps/website
WRANGLER_SEND_METRICS=false pnpm dlx wrangler@4.171.0 deploy
```

Wrangler asks you to log in the first time (`pnpm dlx wrangler@4.171.0 login`). It is not a dependency of the repository, because only the owner deploys. `WRANGLER_SEND_METRICS=false` turns off Wrangler's usage reports. The first deploy printed the address `https://jolt.<account>.workers.dev`, which is what `websiteUrl` in `product.json` holds; after changing `websiteUrl`, build and deploy again. A deploy with the same name replaces the live site, and `pnpm dlx wrangler@4.171.0 rollback` returns to the previous version.

To deploy from git instead, connect the repository under **Workers & Pages** in the Cloudflare dashboard, with `pnpm --filter website run build` as the build command and `cd apps/website && npx wrangler deploy` as the deploy command.

## Headers and caching

`apps/website/public/_headers` is copied into `dist`. Cloudflare applies it to every file it serves and does not serve the file itself:

- a Content Security Policy that allows only the site's own files. Starlight's small inline scripts and the search index's WebAssembly need `'unsafe-inline'` and `'wasm-unsafe-eval'`;
- `nosniff`, a strict referrer policy and no camera, microphone or location access;
- a one-year cache for `/_astro/*`, whose file names change whenever their content does.

## After a deploy

- Open the landing page and one docs page, and check that the theme follows your system and the demo opens from "Try it in this page".
- Check `/robots.txt`, `/sitemap-index.xml` and `/llms.txt`: each should show the address from `websiteUrl`.
- At the first release, nothing on the site needs editing. The download page reads `CHANGELOG.md` and drops "coming soon" once a version section exists ([How to cut a release](cut-a-release.md)).

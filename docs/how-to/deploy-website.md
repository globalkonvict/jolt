# How to deploy the website

The website in `apps/website` is a static site: `pnpm --filter website run build` writes plain files to `apps/website/dist`. This guide puts those files on Cloudflare Pages. Nothing in the repository deploys by itself; the owner does this once, by hand ([ADR 0027](../adr/0027-website-stack.md)).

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

## Option 1: Cloudflare builds from git

In the Cloudflare dashboard, go to **Workers & Pages**, then **Create**, then **Pages**, and connect the repository. Use these build settings:

| Setting                | Value                                                                |
| ---------------------- | -------------------------------------------------------------------- |
| Framework preset       | None                                                                 |
| Build command          | `pnpm --filter website run build`                                    |
| Build output directory | `apps/website/dist`                                                  |
| Root directory         | the repository root (leave empty)                                    |
| Environment variables  | `PNPM_VERSION` set to the version in `package.json` `packageManager` |

The build image reads the Node.js version from `.node-version` at the repository root. It installs the packages from `pnpm-lock.yaml` before the build command runs. The website build also builds the desktop frontend's browser-preview mode for the demo at `/demo/`. That needs only Node.js packages, not Rust.

## Option 2: upload a local build

Build as in step 2 above, then upload `dist` with Wrangler, Cloudflare's command-line tool. It reads `apps/website/wrangler.jsonc`:

```sh
cd apps/website
npx wrangler pages deploy
```

Wrangler asks you to log in the first time. It is not a dependency of the repository, because only the owner deploys.

## Headers and caching

`apps/website/public/_headers` is copied into `dist` and applied by Cloudflare Pages:

- a Content Security Policy that allows only the site's own files. Starlight's small inline scripts and the search index's WebAssembly need `'unsafe-inline'` and `'wasm-unsafe-eval'`;
- `nosniff`, a strict referrer policy and no camera, microphone or location access;
- a one-year cache for `/_astro/*`, whose file names change whenever their content does.

## After a deploy

- Open the landing page and one docs page, and check that the theme follows your system and the demo opens from "Try it in this page".
- Check `/robots.txt`, `/sitemap-index.xml` and `/llms.txt`: each should show the address from `websiteUrl`.
- At the first release, nothing on the site needs editing. The download page reads `CHANGELOG.md` and drops "coming soon" once a version section exists ([How to cut a release](cut-a-release.md)).

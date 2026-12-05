# Product

<!-- impeccable:product-schema 1 -->

Source of every fact below: the owner's written specification, `BUILD_BRIEF.md` (sections 1 to 3 and Appendix C). The owner instructed that Impeccable's discovery questions be answered from Appendix C instead of waiting for a live interview, so nothing here was confirmed in conversation; items marked "open" are undecided.

## Platform

web

The desktop app is a Tauri 2 shell around a web UI rendered by the operating system's webview (WKWebView on macOS, WebKitGTK on Linux, WebView2 on Windows). Its design language is web, not native platform chrome. The website is also web.

## Stack

Specified by the owner in `BUILD_BRIEF.md` section 4: Tauri 2 desktop shell; React, TypeScript and Vite frontend; CodeMirror 6 editor (not Monaco, for size); Rust core crates; website in Astro with Starlight. Styling is plain CSS with CSS Modules and design tokens as custom properties (ADR 0005); UI primitives are native elements plus WAI-ARIA patterns (ADR 0006).

## Users

Working JavaScript and TypeScript developers, and learners, who want to try an idea in seconds without creating a project. They live in editors and terminals and judge tools by speed and restraint.

## Product Purpose

Jolt (working name) is a desktop scratchpad where JavaScript or TypeScript runs as you type and each line's result appears beside it. Jobs it serves: test a snippet; explore a library's API; reproduce a bug; transform some data; compare how runtimes behave; teach or learn a language feature. Success is feedback that feels instant and results that are never wrong or stale.

## Positioning

Same category as other JavaScript playgrounds and inline-evaluation tools, with four deliberate differences:

- **Tiny install:** ships no JavaScript runtime and no browser engine; uses the OS webview and the runtimes already on the machine.
- **Fast feedback:** Rust does parsing, type stripping and instrumentation; a warm runtime process hides startup cost.
- **Runtime-agnostic:** Node.js, Bun and Deno are first-class and switchable per tab, with side-by-side runtime compare.
- **Readable and extendable:** a newcomer can understand the architecture in an afternoon and ship a change on day one.

## Operating Context

Used beside an editor and a terminal, in short bursts throughout a working day, often on a laptop screen and often in dark mode. The person types code on the left and reads results aligned to each line on the right; a console panel shows `console.*` output with its line. Every action is reachable by keyboard; a command palette and shortcuts reference exist. A `jolt run <file>` CLI prints the same results in a terminal.

## Capabilities and Constraints

- Two panes: editor left, results right, each result vertically aligned with the line that produced it. Value inspector with expandable trees, tables for arrays of objects, JSON tree, HTTP response viewer.
- Live mode (after a short debounce) and manual mode (Ctrl/Cmd+Enter). Stop button, timeout, flood protection.
- Multiple tabs with session restore; snippets as plain files; packages installed locally to the app; project mode; environment variables; settings stored as a readable file.
- Themes: dark, light and follow-system, designed together as equals. A theme is one JSON file of tokens plus syntax colours.
- Must look right in both WebKit-based and Chromium-based webviews.
- Offline-first, private by default: no telemetry, no accounts, no network calls except ones the user triggers.
- Fonts and icons are bundled, open-licensed and subset; the app makes no network request for assets.
- Open: final product name and domain (`docs/NAMING.md`).

## Brand Commitments

- **Feeling:** instant, calm, precise. A well-made instrument, not a dashboard. The code and its results are the interface; chrome recedes.
- **Signature element:** the alignment of each result with its line of code. Typography, spacing and motion all serve that relationship.
- **Voice:** plain, brief, technical where needed, never cute. Error messages say what happened and what to do.
- **Density:** high information density with generous line height in the editor; panels collapse; nothing modal unless it must be.
- **Avoid:** generic AI-product gradients and glows, glass effects, oversized rounded cards, emoji as icons, marketing illustration, anything that imitates another playground's look, decorative animation, and settings screens that look like admin-template forms.
- **Clean-room rule:** never copy another product's text, icons, screenshots, layout or marketing; comparison content is factual and logo-free.
- **Website:** same identity as the app; the first screen shows the product working; content over spectacle; fast above all.

## Evidence on Hand

Screenshots of the real app (`docs/screenshots/`, taken from runs recorded on real runtimes) and the gating budget numbers measured by `scripts/check-budgets.mjs` on a release build (`docs/PERFORMANCE.md`). There is no release, no user and no testimonial. Every number shown in the README or website must come from a script in the repository (`scripts/check-budgets.mjs`, or `scripts/measure` once it exists) and be labelled with machine and date. Never invent testimonials, user counts, logos or benchmark numbers.

## Product Principles

1. Results are never wrong or stale, and a crash in user code never takes down the app.
2. The user's machine is the platform: use what is installed; install anything else only with consent, locally and removably.
3. Smallest correct solution: fewer dependencies, abstractions and lines.
4. Measured claims only.
5. Extension points over plugin systems.

## Accessibility & Inclusion

WCAG 2.2 AA in both dark and light themes. Full keyboard operation, visible focus, screen-reader labels, and reduced-motion support. Motion is brief and functional; results appearing beside code must feel instant and must not shift layout.

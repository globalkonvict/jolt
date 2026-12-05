---
version: 1
slug: "src-pages-index-astro"
primary_target: "src/pages/index.astro"
related_targets: []
---

# Surface brief: website landing page

Scope: `apps/website/src/pages/index.astro`, the website's first page. Visitor mode: Persuade.

Audience and job: JavaScript and TypeScript developers who arrive from a link or a search and decide in seconds whether Jolt is worth a try. Action: try the real interface in the page, then download (coming soon) or read the docs. Proof: real screenshots and runs recorded on Node.js, Bun and Deno, rendered by the app's own result code; measured numbers labelled with machine, date and script. Constraints: Lighthouse 95+ in all four categories, no layout shift, content works without JavaScript, WCAG 2.2 AA, both themes, shares the app's tokens and fonts.

Discovery was answered from BUILD_BRIEF Appendix C and PRODUCT.md (unattended run, no live answers). The concept roll ran degraded (telemetry off): no challengers, no quality-bar boards; the dealt lead was taken because nobody could lock a card.

## Direction contract

THESIS: The landing page is the cover and first pages of Jolt's own technical report. A title page whose Figure 1 is the real app, then pages where each claim is a margin note set beside the listing that proves it. It refuses the split hero and the row of feature cards.

OWN-WORLD: The app's tokens and nothing else: ink-night and report-paper grounds, the panel step, hairline rules, one plum spot ink for focus, figure marks and change bars, no shadows. Atkinson Hyperlegible Next for prose, Mono for code, results and figures, tabular numerals, a 24px line grid. Report furniture: a running head, figure captions, a colophon.

STORY: In one line the visitor learns what Jolt is. They see it working on real output, believe the measured, labelled numbers and the plain scope, then try it in the page or go to the docs.

FIRST VIEWPORT: A running head rule (Jolt, Docs, Download, Source). The main column holds the offer as the title, a two-line abstract and the actions: "Try it in this page", the one solid control, and "Read the docs". Margin notes sit on the same baselines in the right column. Figure 1, the real workspace, spans both columns, starts above the fold, and has its caption below it.

FORM: Report cover with margin notes over a full-width figure; position 6 on the ordered list of 7 (the dealt lead). seed:529c66b866c48613

Signature interaction: "Try it in this page" turns Figure 1 into the running interface, in browser-preview mode, in the same box and at the same size, with no layout shift. Without JavaScript the action is a link to the demo page.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Amendments after the finish review (T-033, 2026-12-05)

- Body prose sits on 28px lines (1.75rem), not the 24px grid: 17px reading text needs the extra leading. Notes, listings, captions and results stay on 24px, so the shared-baseline rule holds where code and results meet.
- STORY's measured numbers wait for `scripts/measure` (M8). Until then the page makes no speed or size claim: the lede says what Jolt is, not how fast it is.
- M8: the numbers now exist. "How quick, measured" sets them as Table 2, read from `docs/measurements.json`, and its caption carries the machine, date, runtime and commit. The lede still states no speed; the table does.
- On narrow screens Figure 1 is the same recorded run set as a listing, because the screenshot is unreadable at phone width; the live demo opens as its own page there. Table 1 becomes one block per line with each answer labelled by runtime.
- Figures 2 and 3 run one per row, near capture size, so their text can be read.
- Parts open with a hairline rule across the sheet. Features moved from the running head to the footer, so the head is the contract's four items.

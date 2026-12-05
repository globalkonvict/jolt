# Screenshots

Screenshots of the real app, taken in browser-preview mode from recorded runs. They are used by the README and the website. Every value in them is real output from Node.js, Bun or Deno.

| File                            | What it shows                                                             |
| ------------------------------- | ------------------------------------------------------------------------- |
| `hero-{dark,light}@2x.png`      | The workspace at 1280×800, at twice the pixel density                     |
| `workspace-{theme}-{size}.png`  | The workspace at small (800×560), medium (1280×800) and large (1680×1050) |
| `inspector-{theme}-medium.png`  | A deep value open in the inspector                                        |
| `console-{theme}-medium.png`    | The console with every method, a group and a table                        |
| `errors-{theme}-medium.png`     | A thrown error at its line, in the column and the console bar             |
| `compare-{theme}-medium.png`    | The same code compared across Node.js, Bun and Deno                       |
| `benchmark-{theme}-medium.png`  | Two selections benchmarked against each other                             |
| `palette-{theme}-medium.png`    | The command palette                                                       |
| `settings-{theme}-medium.png`   | Settings                                                                  |
| `packages-{theme}-medium.png`   | The packages panel after an install                                       |
| `onboarding-{theme}-medium.png` | The first start when no runtime is found                                  |

To capture them again, run `pnpm screenshots` in `apps/desktop`. It starts its own preview server, writes each picture over the one of the same name and takes about ten seconds. The steps for each surface are in `apps/desktop/scripts/screenshots.mjs`.

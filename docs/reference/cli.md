# `jolt` command-line reference

The `jolt` binary runs a JavaScript or TypeScript file through the same engine as the desktop app and prints each line's result beside the code. It ships no runtime: it uses the Node.js, Bun or Deno already installed (minimum versions in [ADR 0009](../adr/0009-minimum-runtime-versions.md)).

## `jolt run <file>`

Transforms the file (TypeScript and JSX need no configuration), runs it in a fresh runtime process, and prints the listing:

```text
$ jolt run scratch.ts
scratch.ts · Node.js 26.9.0 (node) · 48 ms
1 │ const n: number = 21;
2 │ n * 2;                                          42
3 │ console.log("n is", n);                         log: n is 21
4 │ const items = [1, 2, 3].map((x) => x * n); //?  [ 21, 42, 63 ]
```

What is reported:

- the value of every top-level expression statement;
- every line that ends with the magic comment `//?` ([ADR 0014](../adr/0014-magic-comment.md)), at any depth, once per loop iteration up to 100 values (`… N more` after that);
- every `console.*` call, on its line;
- uncaught errors, on the line that threw, with the stack pointing at your file.

Output that belongs to no line (a library's `console.warn`, raw writes to stdout or stderr, an error without a position) is listed under `console:` after the code. A promise is shown settled once it settles.

Relative imports and `require` calls resolve against the file's folder. The CLI does not install packages, and the module runs from a temporary folder, so a package import (`import _ from "lodash"`) resolves only as the runtime itself resolves it from there, which usually means a "cannot find package" error. The desktop app installs and resolves packages.

| Option                        | Meaning                                                                                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `--runtime <node\|bun\|deno>` | Runtime to use. Default: the first supported one found, in the order Node.js, Bun, Deno.                                                  |
| `--timeout <ms>`              | Stop the run if it has not ended after this many milliseconds, timers included. Default: 5000.                                            |
| `--json`                      | Print every event as one JSON line, as it happens, instead of the listing. Events are described in the [protocol reference](protocol.md). |

The run ends when the program has nothing left to do, as `node file.js` would: pending timers and promises are waited for, within the timeout. Ctrl+C stops the run and everything it started.

Exit codes:

| Code | When                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 0    | The run finished without an uncaught error.                                                                                                |
| 1    | A syntax error, an uncaught error, a timeout, an output flood (more than 4 MiB in one second), a crash, or a problem starting the runtime. |
| 2    | The command line was wrong.                                                                                                                |
| 130  | Interrupted with Ctrl+C, or the reader of `--json` output went away (for example `jolt run --json file.ts \| head`).                       |

## `jolt runtimes [--json]`

Lists every Node.js, Bun and Deno install found: the `PATH`, the usual install folders of nvm, fnm, Volta, asdf, mise, n, Homebrew, Scoop, Chocolatey and the official installers, and, on macOS and Linux, the `PATH` of your login shell when something is still missing. Each is checked by running its version command.

```text
$ jolt runtimes
node  26.9.0    /opt/homebrew/Cellar/node/26.9.0/bin/node  (PATH, supported)
bun   1.4.2     /Users/me/.bun/bin/bun  (PATH, supported)
deno  2.9.8     /opt/homebrew/Cellar/deno/2.9.8/bin/deno  (PATH, supported)
```

Versions below the minimum are listed as `too old` with the version needed. Exit code 1 when no supported runtime is found. `--json` prints the same list as JSON.

## `jolt --help`, `jolt --version`

Print the usage summary or the version. `-h` and `help` also print the summary, and `-V` the version.

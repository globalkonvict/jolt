# Security policy

## Supported versions

Jolt has no release yet. Security fixes go to the `main` branch. Once releases start, the latest release gets fixes; older ones do not.

## How to report

Please report a vulnerability privately. Do not open a public issue, pull request or discussion about it.

- **While the repository is private:** write directly to its owner.
- **Once it is published:** the owner adds a private contact address here before the first public release (step 5 in [docs/HANDOFF.md](docs/HANDOFF.md)). If the code host offers private vulnerability reports, those work too.

Include what you found, the steps to reproduce it, the version or commit, your operating system and the runtime (Node.js, Bun or Deno) and its version. You will get an answer within 7 days saying whether the report is accepted and what happens next. Please give us 90 days to ship a fix before you disclose it publicly.

## What counts as a vulnerability

Jolt runs the code you type with your own permissions, in the Node.js, Bun or Deno already on your computer, as if you ran it in a terminal. It does not sandbox that code. So code you choose to run reading your files is expected, not a vulnerability.

These are vulnerabilities:

- output from user code (a value, a console message, an error) that runs as script or HTML in the window;
- the window loading anything that is not bundled with the app, or reaching the network;
- a way for the window to call a command, start a program, read or write a file, or open a link beyond what [docs/architecture/security.md](docs/architecture/security.md) allows;
- the Node.js download used without its SHA-256 checksum matching;
- a package name that reaches npm or Bun as a flag, path or URL;
- environment variable values written to logs or to files that other users can read.

The full security model, with every Tauri permission and command and why each exists, is [docs/architecture/security.md](docs/architecture/security.md).

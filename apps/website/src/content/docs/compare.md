---
title: How Jolt compares
description: Where Jolt fits next to REPLs, browser consoles, online playgrounds, editor extensions and other desktop scratchpads, including when another tool is better.
---

Jolt is one of several ways to try a piece of JavaScript quickly. This page says where each fits, including where another tool is the better choice. Facts about other tools come from their own websites, read on 5 December 2026. If one is out of date, please [open an issue](/contribute/).

## At a glance

| Tool                                               | Where your code runs                                                                       | Results                                     | TypeScript             | Cost                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- | ---------------------- | ----------------------------------------------- |
| Jolt                                               | The Node.js, Bun or Deno on your computer, chosen per tab                                  | Beside each line, as you type               | Yes, with JSX and TSX  | Free and open source (MIT)                      |
| A runtime's REPL (`node`, `bun repl`, `deno repl`) | The runtime you started                                                                    | Below each input, one input at a time       | Depends on the runtime | Comes with the runtime                          |
| A browser's developer console                      | The page in the browser tab                                                                | Below each input, one input at a time       | No                     | Comes with the browser                          |
| An online playground                               | A browser tab, or a server the playground runs                                             | Varies                                      | Varies                 | Varies                                          |
| Quokka.js                                          | Your system's Node.js by default, or Bun, inside VS Code, JetBrains IDEs or Sublime Text   | Beside your code in the editor, as you type | Yes                    | A free Community edition and a paid Pro edition |
| RunJS                                              | A desktop app for macOS, Windows and Linux, with built-in Node.js and browser environments | As you type                                 | Yes                    | A free download, with paid licences             |

## When another tool is the better choice

- **Your code needs the DOM or other browser APIs.** Jolt runs code in Node.js, Bun or Deno, never in a web page, so `document` and `window` do not exist. Use the browser's console or a playground. RunJS also has a browser environment. A browser pane is on Jolt's [roadmap](/roadmap/), not built.
- **You want results inside the editor you already use.** Quokka.js shows values next to your code in VS Code, JetBrains IDEs and Sublime Text. Jolt is a separate window.
- **You want to share a link to your code.** Online playgrounds do this. Jolt keeps everything on your computer and has no sharing service.
- **You need type checking.** Jolt removes TypeScript types and runs the code; it does not report type errors yet ([roadmap](/roadmap/)). Use your editor's TypeScript support.
- **You need an installer today.** Jolt has no release yet. See the [download page](/download/).

## Where Jolt is different

- **It runs in the runtime you already have.** Jolt ships no JavaScript runtime. It finds Node.js, Bun and Deno where version managers put them, and each tab can use a different one. If none is installed, it offers to download Node.js for itself only.
- **It compares runtimes.** One tab can run on up to three runtimes at once, and Jolt marks the lines where they answer differently.
- **Each run starts fresh.** Every run is a new process, so a variable from an earlier attempt never leaks into this one, unlike a REPL session. Stopping a run stops everything the code started.
- **It keeps to your computer.** No account, no telemetry, and no network use except what your code does, the packages you search for and install, and a Node.js download you start.
- **It is open source.** Jolt is MIT-licensed, and its [contributor guides](/contribute/) show how to add a runtime, a viewer, a theme, a setting or a command.

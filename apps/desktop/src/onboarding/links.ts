// links.ts: the install pages onboarding links to.
//
// Why it exists: the Rust `open_link` command opens only these pages
// (`apps/desktop/src-tauri/src/tools.rs`, `INSTALL_PAGES`); a test checks the
// two lists match.
// Talks to: nothing. Used by `Onboarding.tsx`.

/** Each runtime's own install instructions. */
export const INSTALL_PAGES = [
  { name: 'Node.js', url: 'https://nodejs.org/en/download' },
  { name: 'Bun', url: 'https://bun.sh/docs/installation' },
  { name: 'Deno', url: 'https://docs.deno.com/runtime/getting_started/installation/' },
] as const;

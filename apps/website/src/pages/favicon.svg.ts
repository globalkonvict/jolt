// favicon.svg.ts: serves the app's own icon as the website's favicon.
//
// Why it exists: the website and the app share one icon (ADR 0027); this
// endpoint writes it to `/favicon.svg` at build time instead of keeping a copy.
// Talks to: `apps/desktop/assets/app-icon.svg`.
import icon from '../../../desktop/assets/app-icon.svg?raw';

export function GET(): Response {
  return new Response(icon, { headers: { 'Content-Type': 'image/svg+xml' } });
}

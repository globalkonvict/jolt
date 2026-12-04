// errors.ts: errors an `Ipc` implementation can throw that the UI handles specially.
//
// Why it exists: the controller must recognise these without importing
// `preview.ts`, which would pull the recorded fixtures into the desktop build.
// Talks to: nothing.

/** Thrown by the browser preview when the code has no recording for the chosen runtime. */
export class NotRecorded extends Error {}

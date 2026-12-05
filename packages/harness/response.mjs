// response.mjs: previews of `fetch` responses, with their body read from a copy.
//
// Why it exists: BUILD_BRIEF section 3.3 asks for an HTTP response viewer
// (status, headers, body). A body can only be read once and only
// asynchronously, so the preview is sent at once with the body still being
// read, and again when it has been read from a clone (ADR 0024). The user's
// code can still read the original.
// Talks to: preview.mjs (the synchronous preview) and harness.mjs (the second send).

/** @typedef {import('@jolt/protocol').Preview} Preview */
/** @typedef {import('@jolt/protocol').ResponseBody} ResponseBody */

/** Bytes of a body read at most; a bigger body is shown cut short. */
const MAX_BODY_BYTES = 1024 * 1024;
/** Characters of a body shown at most, as for any string (preview.mjs `LIMITS`). */
const MAX_BODY_CHARS = 10_000;

/**
 * Whether a value is a `fetch` response. Every supported runtime has a global `Response`.
 * @param {unknown} value
 * @returns {value is Response}
 */
export function isResponse(value) {
  return typeof Response === 'function' && value instanceof Response;
}

/**
 * The preview of a response, with the body described by `body`.
 * @param {Response} response
 * @param {ResponseBody} body
 * @returns {Preview}
 */
export function responsePreview(response, body) {
  return {
    kind: 'response',
    status: response.status,
    statusText: clip(response.statusText),
    url: clip(response.url),
    headers: [...response.headers].map(([name, value]) => [clip(name), clip(value)]),
    body,
  };
}

/**
 * Previews are size-capped (BUILD_BRIEF section 6.3); a `data:` URL can be megabytes long.
 * @param {string} text
 */
function clip(text) {
  return text.length > MAX_BODY_CHARS ? `${text.slice(0, MAX_BODY_CHARS).toWellFormed()}…` : text;
}

/**
 * Reads up to `MAX_BODY_BYTES` of a copy of the body as text.
 * @param {Response} response
 * @returns {Promise<ResponseBody>}
 */
export async function readBody(response) {
  if (response.bodyUsed) return { state: 'notRead', reason: 'The code read the body first.' };
  // A body the code holds a reader for cannot be copied.
  if (response.body?.locked) return { state: 'notRead', reason: 'The code is reading the body.' };
  const type = response.headers.get('content-type') ?? '';
  if (type !== '' && !/^text\/|json|xml|javascript|urlencoded/i.test(type)) {
    return { state: 'notRead', reason: `The body is ${type}, not text.` };
  }
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  try {
    const reader = response.clone().body?.getReader();
    if (!reader) return { state: 'text', value: '', length: 0, complete: true };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      text += decoder.decode(value, { stream: true });
      if (bytes >= MAX_BODY_BYTES) {
        // Cancelling the copy leaves the original for the code to read. Not
        // awaited: a cancelled copy settles only once the original is cancelled too.
        reader.cancel().catch(() => {});
        return cut(text, false);
      }
    }
    return cut(text + decoder.decode(), true);
  } catch (error) {
    return { state: 'notRead', reason: `Reading the body failed: ${String(error)}` };
  }
}

/**
 * @param {string} text
 * @param {boolean} complete
 * @returns {ResponseBody}
 */
function cut(text, complete) {
  // A cut through an emoji leaves half of it, which JSON carries but Rust cannot read.
  const value = text.slice(0, MAX_BODY_CHARS).toWellFormed();
  return { state: 'text', value, length: text.length, complete };
}

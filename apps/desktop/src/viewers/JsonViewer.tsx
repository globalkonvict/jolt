// JsonViewer.tsx: a string holding JSON, shown as the ordinary value tree.
//
// Why it exists: the JSON viewer (BUILD_BRIEF section 3.3). The text is parsed
// and turned into `Preview` objects so `ValueTree` draws it: one tree, not two.
// Also used by the response viewer for JSON bodies.
// Talks to: `ValueTree`.

import type { Preview } from '@jolt/protocol';
import { useMemo } from 'react';
import { ValueTree } from '../inspector/ValueTree';
import type { ViewerProps } from './registry';

/** Turns parsed JSON into previews, with no handles (everything is already here). */
export function jsonToPreview(json: unknown): Preview {
  if (json === null) return { kind: 'null' };
  if (Array.isArray(json)) {
    return { kind: 'array', length: json.length, items: json.map(jsonToPreview), handle: null };
  }
  switch (typeof json) {
    case 'object':
      return {
        kind: 'object',
        constructor: 'Object',
        entries: Object.entries(json).map(([key, value]) => ({ key, value: jsonToPreview(value) })),
        handle: null,
      };
    case 'string':
      return { kind: 'string', value: json, length: json.length };
    case 'boolean':
      return { kind: 'boolean', value: json };
    default:
      return { kind: 'number', value: String(json) };
  }
}

/**
 * Parses text that is a JSON object or array; null for anything else.
 * @param text the text
 */
export function parseJsonContainer(text: string): Preview | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    return jsonToPreview(JSON.parse(trimmed));
  } catch {
    return null;
  }
}

/**
 * Whether the JSON viewer can show `value`: a string that parses as a JSON object or array.
 * @param value the value
 */
export function isJson(value: Preview): boolean {
  return value.kind === 'string' && parseJsonContainer(value.value) !== null;
}

/** The parsed text as a tree. */
export function JsonViewer({ value, expanded, onFetch, label }: ViewerProps) {
  const parsed = useMemo(
    () => (value.kind === 'string' ? parseJsonContainer(value.value) : null),
    [value],
  );
  if (!parsed) return null;
  return <ValueTree value={parsed} expanded={expanded} onFetch={onFetch} label={label} />;
}

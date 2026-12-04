// Runtime compare: the same code, and where the runtimes answer differently.
const runtime = typeof Deno !== 'undefined' ? 'deno' : typeof Bun !== 'undefined' ? 'bun' : 'node';
runtime;
[1, 2, 3].at(-1);
new Intl.NumberFormat('en', { notation: 'compact' }).format(1234567);
let message = '';
try {
  // @ts-expect-error: reading a property of null on purpose
  null.x;
} catch (error) {
  message = (error as Error).message;
}
message;
typeof structuredClone;
JSON.stringify({ b: 1, a: [undefined, () => 1] });

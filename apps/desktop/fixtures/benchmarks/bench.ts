// Benchmark mode: select two or more pieces of code (hold Cmd or Ctrl while you
// drag to add one), then choose Run > Benchmark selections.
const numbers = Array.from({ length: 10_000 }, (_, i) => i);

numbers.map((n) => n * 2);

const doubled: number[] = [];
for (const n of numbers) doubled.push(n * 2);
;__jolt.v(9, 1, __jolt.bench([() => {
numbers.map((n) => n * 2);
}, () => {
const doubled: number[] = [];
for (const n of numbers) doubled.push(n * 2);
}]), true);

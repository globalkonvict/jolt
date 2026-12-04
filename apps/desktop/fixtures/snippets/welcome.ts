// Results appear beside each line as you type.
const greeting: string = 'hello, world';
greeting.toUpperCase();

const point = { x: 3, y: 4, label: 'p1' };
Math.hypot(point.x, point.y);

const squares = [1, 2, 3, 4, 5].map((n) => n * n);
new Map([
  ['apples', 3],
  ['pears', 5],
]);

for (let i = 1; i <= 3; i++) {
  i * 10; //?
}

console.log(
  'sum of squares',
  squares.reduce((a, b) => a + b, 0),
);
await new Promise((resolve) => setTimeout(() => resolve('done'), 20));

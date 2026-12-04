// Viewers: a table, a JSON tree and an HTTP response, then the console's own methods.
const people = [
  { name: 'Ada', born: 1815, field: 'mathematics' },
  { name: 'Grace', born: 1906, field: 'compilers' },
  { name: 'Edsger', born: 1930, field: 'algorithms' },
];
people;

const json = '{"id":1,"tags":["a","b"],"owner":{"name":"Ada"}}';
json;

// What `await fetch(url)` returns, made here so the example needs no network.
const response = new Response(JSON.stringify({ id: 1, title: 'Write the docs', done: false }), {
  status: 200,
  statusText: 'OK',
  headers: { 'content-type': 'application/json', 'cache-control': 'no-cache' },
});
response;

console.table(people, ['name', 'born']);
console.group('Totals');
console.log('people', people.length);
console.count('seen');
console.count('seen');
console.groupEnd();
console.groupCollapsed('Details');
console.log('hidden until opened');
console.groupEnd();
console.assert(people.length === 4, 'expected four people');

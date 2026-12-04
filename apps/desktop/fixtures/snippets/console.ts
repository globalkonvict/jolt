// Every console method reports the line that called it.
console.log('plain log', 42, { ok: true });
console.info('info');
console.warn('careful: disk almost full');
console.error(new Error('something failed'));
console.group('request');
console.log('GET /users');
console.groupEnd();
console.count('clicks');
console.count('clicks');
console.assert(1 + 1 === 3, 'maths still works');
console.table([
  { id: 1, name: 'Ada' },
  { id: 2, name: 'Linus' },
]);

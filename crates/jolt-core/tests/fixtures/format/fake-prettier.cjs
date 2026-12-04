// Fake project formatter for tests: upper-cases stdin; fails when the input has FAIL.
// Why: proves format_with_project runs a project tool without installing Prettier.
// Talks to: crates/jolt-core/tests/format.rs, which copies it into a temp project.
const input = require('node:fs').readFileSync(0, 'utf8');
if (input.includes('FAIL')) {
  process.stderr.write('fake prettier: cannot format\n');
  process.exit(2);
}
process.stdout.write(input.toUpperCase());

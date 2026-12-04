#!/usr/bin/env node
// scripts/lint-commits.mjs — enforces Conventional Commits on commit subjects.
//
// Why it exists: BUILD_BRIEF section 9.4 requires Conventional Commits, enforced
// by a commit lint. This is a few lines of regex, so no dependency is needed.
// Talks to: git. Used two ways:
//   node scripts/lint-commits.mjs <message-file>   (the commit-msg hook)
//   node scripts/lint-commits.mjs                  (every non-merge commit on HEAD)

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Allowed commit types, as in the Conventional Commits spec and commitlint's defaults. */
export const TYPES = [
  'build',
  'chore',
  'ci',
  'docs',
  'feat',
  'fix',
  'perf',
  'refactor',
  'revert',
  'style',
  'test',
];

const MAX_SUBJECT = 100;
const PATTERN = new RegExp(`^(${TYPES.join('|')})(\\([a-z0-9][a-z0-9-]*\\))?!?: \\S`);
/** Prefixes git writes for commits that autosquash away; allowed only before they land. */
const AUTOSQUASH = /^(fixup|squash|amend)! /;

/**
 * Checks one commit subject line.
 * @param {string} subject
 * @param {{ beforeLanding?: boolean }} [options] beforeLanding: true in the
 *   commit-msg hook, where fixup!/squash!/amend! commits are still allowed.
 * @returns {string | null} A problem description, or null when the subject is fine.
 */
export function checkSubject(subject, { beforeLanding = false } = {}) {
  if (AUTOSQUASH.test(subject)) {
    return beforeLanding
      ? checkSubject(subject.replace(AUTOSQUASH, ''), { beforeLanding })
      : `"${subject}" is an autosquash commit; squash it before it lands`;
  }
  // `git revert` writes: Revert "<original subject>"
  const reverted = /^Revert "(.*)"$/.exec(subject);
  if (reverted) return checkSubject(reverted[1]);
  if (!PATTERN.test(subject)) {
    return `"${subject}" must look like "type(scope): summary" with type one of ${TYPES.join(', ')}`;
  }
  if (subject.length > MAX_SUBJECT) {
    return `"${subject.slice(0, 40)}…" is ${subject.length} characters; keep it under ${MAX_SUBJECT}`;
  }
  return null;
}

/**
 * Returns the first non-comment line of a commit message file.
 * @param {string} message
 */
export function subjectOf(message) {
  return (
    message
      .split('\n')
      .find((l) => l.trim() !== '' && !l.startsWith('#'))
      ?.trim() ?? ''
  );
}

function main() {
  const file = process.argv[2];
  const subjects = file
    ? [subjectOf(readFileSync(file, 'utf8'))]
    : execFileSync('git', ['log', '--no-merges', '--format=%s'], { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean);
  const problems = subjects
    .map((s) => checkSubject(s, { beforeLanding: Boolean(file) }))
    .filter(Boolean);
  for (const p of problems) console.error(`commit lint: ${p}`);
  if (problems.length > 0) {
    console.error('See https://www.conventionalcommits.org/en/v1.0.0/ for the format.');
    process.exit(1);
  }
  console.log(`commit lint: ${subjects.length} commit message(s) OK`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();

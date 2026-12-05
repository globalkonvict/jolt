# What this changes

<!-- One or two sentences, and the issue it closes if there is one ("Closes #12"). -->

## Why

<!-- The problem it solves. -->

## How it was checked

<!-- The tests you added or ran. Paste the last line of `pnpm verify`. -->

## Checklist

- [ ] `pnpm verify` ends with `VERIFY: PASS`.
- [ ] A test fails without this change and passes with it (for a fix or a feature).
- [ ] Docs are updated where behaviour changed; generated references rebuilt with `pnpm reference`.
- [ ] UI text is in `apps/desktop/src/strings.ts`.
- [ ] Commit messages follow Conventional Commits.
- [ ] A significant decision has an ADR in `docs/adr/`.

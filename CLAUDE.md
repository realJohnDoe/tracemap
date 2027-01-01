# CLAUDE.md

## Before pushing

Run `pnpm run check` (formatter, types, lint, tests, build), for docs-only changes too: the formatter covers Markdown. `pnpm run fmt` fixes what it reports. CI runs the same script, plus an install of the packed CLI.

## Commits and releases

Every merge to `main` is released by semantic-release from Conventional Commit messages (`feat:` is a minor, `fix:` or `perf:` a patch, a `BREAKING CHANGE:` footer a major; `docs:`, `chore:`, `test:` and `ci:` do not release). A `!` alone (`feat!:`) releases nothing, so always add the footer. PRs land as merge commits, so **each commit message** decides the release. The `PR title` check covers the title and every commit: each must be `type: subject` (or `type(scope): subject`) with one of the types above or `refactor:`, `build:`, `style:`, `revert:` (merges and `git revert`'s own messages are fine), and the strongest release among the commits must equal the title's. Write commits and the title in that form from the start (for example `docs: point links at the renamed repository`), and keep the title up to date if the PR's purpose changes. A change a CLI user can notice is `fix:` or `feat:` even when the work was a refactor; web-app and skill changes take the `web` or `skills` scope, which releases nothing. The check also fails a release that changes nothing the package ships, and a change under `packages/cli/src` or `packages/core/src` that releases nothing unless the PR body has a line `No release: <reason>`. Never edit the version in `packages/cli/package.json`; it is a placeholder.

## Design docs

Read `GLOSSARY.md` and the ADRs in `docs/adr/` before changing behaviour, and use the glossary's terms in code, issues and CLI flags.

## Agent skills

This repo is set up for [Matt Pocock's engineering skills](https://github.com/mattpocock/skills).

### Issue tracker

Issues live in GitHub Issues on `realJohnDoe/tracemap`. See `docs/agents/issue-tracker.md`.

### Triage labels

Before creating, labelling or ordering an issue, or opening a PR, follow the workshop plugin's `conventions` skill: it covers when to open a PR and adding trace maps to it with `tracemap-pr` (here, the working copy in `skills/tracemap-pr/`, linked into `.claude/skills/`). This repo's extra triage labels are in `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.

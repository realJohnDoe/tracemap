# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues in `realJohnDoe/tracemap`. Use `gh api` (REST): it works everywhere, while `gh issue` and `gh pr` need GraphQL, which cloud sessions refuse.

## Conventions

Label, order and structure every issue as the workshop plugin's `conventions` skill says, which also covers blocked-by edges and sub-issues.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Run `gh api repos/realJohnDoe/tracemap/issues/<number>` plus `gh api repos/realJohnDoe/tracemap/issues/<number>/comments`.
